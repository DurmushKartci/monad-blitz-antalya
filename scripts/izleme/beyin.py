"""Proje beyni: kararlar, araştırmalar ve diğer kayıtlar panoda salt okunur gösterilir.

Yalnız okur; agent çalışmaz. Dosyalar her istekte diskten okunur, panoda düzenlenemez.
"""
from __future__ import annotations

from pathlib import Path
import re
import subprocess
import time

from bilgi_grafi import IGNORED

LIMIT = 1024 * 1024
COMMENT = re.compile(r'<!--.*?-->', re.S)
DOCS = [
    ('Temel belgeler', ['PROJECT.md', 'STATUS.md', 'RULES.md', 'BACKLOG.md', 'SYSTEMS.md',
                        'design/DESIGN.md', 'marketing/STRATEGY.md']),
    ('Görevler', ['tasks/*.md']),
    ('Takipler', ['followups/*.md']),
    ("Brief'ler", ['orchestration/briefs/*.md']),
    ('Worker raporları', ['orchestration/runs/*.md']),
    ('Birleşim kayıtları', ['orchestration/integration/*.md']),
    ('Marketing', ['marketing/**/*.md']),
    ('Çıktılar', ['outputs/**/*.md']),
    ('Arşiv', ['archive/*.md']),
    ('Katkıcılar', ['contributions/people/*.md']),
]
_times = {}


def allowed(root, relative):
    """Yalnız proje içindeki, gizli ya da yok sayılan klasörde olmayan Markdown dosyaları okunur."""
    parts = Path(relative).parts
    if (not parts or Path(relative).is_absolute() or '..' in parts or Path(relative).suffix.lower() != '.md'
            or any(p.startswith('.') or p in IGNORED for p in parts)):
        return None
    path = root / relative
    try:
        if path.is_symlink() or not path.is_file() or path.stat().st_size > LIMIT:
            return None
        if not path.resolve().is_relative_to(root.resolve()):
            return None
    except OSError:
        return None
    return path


def commit_times(root):
    """Dosya yolu → son commit anı; tek Git çağrısı, bir dakika saklanır."""
    cached = _times.get(str(root))
    if cached and time.monotonic() - cached[0] < 60:
        return cached[1]
    times = {}
    try:
        out = subprocess.run(['git', '-C', str(root), '--no-optional-locks', 'log', '-n', '3000', '--format=%x00%ct',
                              '--name-only', '--', '*.md'], capture_output=True, text=True, timeout=15).stdout
        stamp = 0
        for line in out.splitlines():
            if line.startswith('\x00'):
                stamp = int(line[1:] or 0)
            elif line and line not in times:
                times[line] = stamp
    except (OSError, ValueError, subprocess.SubprocessError):
        pass
    _times[str(root)] = (time.monotonic(), times)
    return times


def plain(text):
    text = re.sub(r'!?\[([^\]]*)\]\([^)]*\)', r'\1', text)
    return ' '.join(re.sub(r'[*_`]+', '', text).split())


def describe(root, path, times):
    relative = path.relative_to(root).as_posix()
    text = COMMENT.sub('', path.read_text(encoding='utf-8', errors='replace'))
    title = re.search(r'^#\s+(.+)$', text, re.M)
    summary = ''
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith(('#', '|', '```', '---', '>')) or re.fullmatch(r'(\[[^\]]*\]\([^)]*\)[\s·|]*)+', line):
            continue
        summary = plain(line)[:200]
        break
    try:
        updated = times.get(relative) or int(path.stat().st_mtime)
    except OSError:
        updated = 0
    return {'path': relative, 'title': plain(title[1]) if title else path.stem, 'summary': summary,
            'updated': updated, 'committed': relative in times}, text


def field(text, label):
    found = re.search(rf'{label}:\s*([^·\n]+)', text)
    value = found[1].strip() if found else ''
    return '' if value.startswith('<') else value


def decisions(root, times):
    rows = []
    for path in (root / 'decisions').glob('*.md') if (root / 'decisions').is_dir() else []:
        if path.name == 'README.md' or not allowed(root, path.relative_to(root).as_posix()):
            continue
        item, text = describe(root, path, times)
        code = re.match(r'S-(\d+)', path.stem)
        item.update(code=code[0] if code else path.stem, number=int(code[1]) if code else 0,
                    title=re.sub(r'^S-\d+\S*\s*[—-]\s*', '', item['title']),
                    date=field(text, 'Tarih'), status=field(text, 'Durum'), source=field(text, 'Kaynak'),
                    task=field(text, 'Görev'))
        # Listede tarih satırı yerine kararın özü görünür: proje sahibinin sözü, yoksa sonuç.
        quote = re.search(r'^Proje sahibinin sözü aynen:\s*(.+)$', text, re.M)
        result = re.search(r'^Sonuç[^:\n]*:\s*(.+)$', text, re.M)
        item['summary'] = next((plain(m[1])[:200] for m in (quote, result) if m and '<' not in m[1]), '')
        rows.append(item)
    return sorted(rows, key=lambda r: (r['number'], r['path']), reverse=True)


def research(root, times):
    folder = root / 'research'
    rows = []
    if not folder.is_dir() or folder.is_symlink():
        return rows
    topics = {}
    index = folder / 'README.md'
    if index.is_file():
        for line in index.read_text(encoding='utf-8', errors='replace').splitlines():
            cells = [c.strip() for c in line.strip().strip('|').split('|')]
            link = re.search(r'\]\(([^)/]+)/', cells[0]) if len(cells) >= 3 else None
            if link:
                topics[link[1]] = {'question': plain(cells[1]), 'state': plain(cells[2])}
    for path in sorted(folder.rglob('*.md')):
        relative = path.relative_to(root).as_posix()
        if path == index or not allowed(root, relative):
            continue
        item, _ = describe(root, path, times)
        inside = path.relative_to(folder).parts
        topic = inside[0] if len(inside) > 1 else ''
        item.update(topic=topic, entry=path.name == 'README.md', **topics.get(topic, {}))
        rows.append(item)
    return sorted(rows, key=lambda r: (r['topic'] == '', r['topic'], not r['entry'], r['path']))


def documents(root, times):
    groups, seen = [], set()
    for label, patterns in DOCS:
        items = []
        for pattern in patterns:
            for path in sorted(root.glob(pattern)):
                relative = path.relative_to(root).as_posix()
                if path.name == 'README.md' or relative in seen or not allowed(root, relative):
                    continue
                seen.add(relative)
                items.append(describe(root, path, times)[0])
        if label != 'Temel belgeler':
            items.sort(key=lambda r: r['updated'], reverse=True)
        if items:
            groups.append({'group': label, 'items': items})
    return groups


def brain(root):
    root = Path(root).resolve()
    times = commit_times(root)
    return {'kararlar': decisions(root, times), 'arastirmalar': research(root, times), 'belgeler': documents(root, times)}


def document(root, relative):
    root = Path(root).resolve()
    path = allowed(root, relative or '')
    if path is None:
        return None
    item, text = describe(root, path, commit_times(root))
    if Path(relative).parts[0] == 'decisions' and path.name != 'README.md':
        code = re.match(r'S-\d+', path.stem)
        item.update(title=re.sub(r'^S-\d+\S*\s*[—-]\s*', '', item['title']),
                    decision={'code': code[0] if code else path.stem, 'date': field(text, 'Tarih'),
                              'status': field(text, 'Durum'), 'source': field(text, 'Kaynak'), 'task': field(text, 'Görev')})
    return dict(item, markdown=text)
