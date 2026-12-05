"""Panonun Toplantılar sayfası: raporlar, dökümler, kareler ve toplantıda kullanılan dosyalar; salt okunur."""
from __future__ import annotations

import html
import json
from pathlib import Path
import re

import planlar

MEETING = re.compile(r'T-\d{8}-[a-z0-9-]{1,40}')
FRAME_DIR, FRAME = re.compile(r'kareler(-\d+)?'), re.compile(r'kare-(\d{4,6})\.jpg')
FILE = re.compile(r'[a-z0-9][a-z0-9._-]{0,120}')
IMAGES = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif'}
FILL = 'data-doldur'
HEADER = re.compile(r'<header\b[^>]*\bdata-toplanti\b[^>]*>(.*?)</header>', re.S | re.I)
COMMENTS = re.compile(r'<!--.*?-->', re.S)
ROW, CELL = re.compile(r'<tr\b([^>]*)>(.*?)</tr>', re.S | re.I), re.compile(r'<td\b[^>]*>(.*?)</td>', re.S | re.I)
LIMIT = 2 * 1024 * 1024


def enabled(root):
    return (Path(root) / 'meetings/README.md').is_file()


def _text(path):
    try:
        return path.read_text(encoding='utf-8') if path.stat().st_size <= LIMIT else ''
    except OSError:
        return ''


def _stamp(digits):
    return f'{digits[:-4]}:{digits[-4:-2]}:{digits[-2:]}' if len(digits) > 4 else f'{digits[:2]}:{digits[2:]}'


def _frames(root, meeting):
    """Kareler: depodaki kopyalar (raporda kullanılanlar) ve bu makinedeki çalışma klasörü; aynı kare bir kez sayılır."""
    seen, out = set(), []
    for base in (Path(root) / 'meetings' / meeting, Path(root) / '.roku-local/meetings' / meeting):
        for folder in sorted(base.glob('kareler*')) if base.is_dir() else []:
            if not folder.is_dir() or not FRAME_DIR.fullmatch(folder.name):
                continue
            part = int(folder.name.split('-')[1]) if '-' in folder.name else 1
            for path in folder.iterdir():
                found = FRAME.fullmatch(path.name)
                if found and (folder.name, path.name) not in seen:
                    seen.add((folder.name, path.name))
                    out.append({'bolum': part, 'zaman': _stamp(found[1]), 'url': f'/toplanti-dosya/{meeting}/kare/{folder.name}/{path.name}'})
    return sorted(out, key=lambda x: (x['bolum'], len(x['zaman']), x['zaman']))


def _files(root, meeting):
    folder, out = Path(root) / 'meetings' / meeting / 'ekler', []
    for path in sorted(folder.iterdir()) if folder.is_dir() else []:
        if path.is_file() and not path.is_symlink() and path.name != 'README.md' and FILE.fullmatch(path.name):
            out.append({'ad': path.name, 'gorsel': path.suffix.lower() in IMAGES, 'boyut': path.stat().st_size,
                        'url': f'/toplanti-dosya/{meeting}/ek/{path.name}'})
    return out


def _tasks(text):
    found = re.search(r'<section\b[^>]*\bid="gorevler"[^>]*>(.*?)</section>', text, re.S | re.I)
    body = found.group(1).split('<tbody', 1)[1] if found and '<tbody' in found.group(1) else ''
    return [[planlar.text_of(cell) for cell in CELL.findall(row.group(2))] for row in ROW.finditer(body) if FILL not in row.group(1)]


def _summary(root, folder):
    index = _text(folder / 'README.md')
    raw = COMMENTS.sub('', _text(folder / 'rapor.html'))
    title = next((line[2:].strip() for line in index.splitlines() if line.startswith('# ')), folder.name)
    facts = {}
    for part in next((line for line in index.splitlines() if line.startswith('Kimlik:')), '').split(' · '):
        if ':' in part:
            key, value = part.split(':', 1)
            facts[key.strip()] = value.strip()
    tasks = _tasks(raw)
    synced = (Path(root) / '.roku-local/meetings' / folder.name / 'rokuos.json').is_file()
    return raw, {'kimlik': folder.name, 'baslik': title, 'tarih': facts.get('Tarih', ''), 'tur': facts.get('Tür', ''),
                 'sure': facts.get('Süre', ''), 'kaynak': facts.get('Kaynak', '').replace('`', ''),
                 'rapor': 'taslak' if FILL in raw or not raw else 'tamam', 'gorev': len(tasks),
                 'acilmamisGorev': sum(1 for cells in tasks if len(cells) == 5 and not cells[4]),
                 'kare': len(_frames(root, folder.name)), 'dosya': len(_files(root, folder.name)), 'rokuos': synced}


def meetings(root):
    root = Path(root)
    if not enabled(root):
        return {'modul': False, 'items': []}
    items = [_summary(root, folder)[1] for folder in sorted((root / 'meetings').glob('T-*'), reverse=True)
             if MEETING.fullmatch(folder.name) and (folder / 'rapor.html').is_file()]
    return {'modul': True, 'items': items}


def meeting(root, name):
    root = Path(root)
    folder = root / 'meetings' / (name or '-')
    if not MEETING.fullmatch(name or '') or not (folder / 'rapor.html').is_file():
        return None
    raw, item = _summary(root, folder)
    head = HEADER.search(raw)
    lead = re.search(r'<p\b([^>]*)>(.*?)</p>', head.group(1), re.S | re.I) if head else None
    # Rapor gövdesini agent yazar ve dış metinden (döküm, ek) etkilenmiş olabilir: plan sayfalarının izin listesinden geçer.
    body, dropped = planlar.clean(HEADER.sub('', raw, count=1))
    try:
        voices = json.loads(_text(folder / 'kisiler.json') or '{}')
        speakers = [{'ses': number, 'kimlik': str(row.get('kimlik', '')), 'ad': str(row.get('ad', '')), 'guven': str(row.get('guven', '')),
                     'dayanak': str(row.get('dayanak', ''))} for number, row in sorted(voices.items()) if isinstance(row, dict)]
    except ValueError:
        speakers = []
    return dict(item, yol=f'meetings/{name}/rapor.html', ozet='' if not lead or FILL in lead.group(1) else planlar.text_of(lead.group(2)),
                html=body, atilan=dropped, konusanlar=speakers, dokumMetni=_text(folder / 'dokum.md'), kareler=_frames(root, name), dosyalar=_files(root, name))


def served(root, parts):
    """`/toplanti-dosya/<kimlik>/kare/<klasör>/<dosya>` ya da `…/ek/<dosya>` → (yol, içerik türü, indirilecek ad); yoksa None."""
    root = Path(root)
    if len(parts) < 3 or not MEETING.fullmatch(parts[0]):
        return None
    if parts[1] == 'kare' and len(parts) == 4 and FRAME_DIR.fullmatch(parts[2]) and FRAME.fullmatch(parts[3]):
        base = root / 'meetings' / parts[0]     # raporda kullanılan karenin depodaki kopyası; yoksa bu makinedeki çalışma klasörü
        if not (base / parts[2] / parts[3]).is_file():
            base = root / '.roku-local/meetings' / parts[0]
        path = base / parts[2] / parts[3]
    elif parts[1] == 'ek' and len(parts) == 3 and FILE.fullmatch(parts[2]) and parts[2] != 'README.md':
        base, path = root / 'meetings' / parts[0] / 'ekler', root / 'meetings' / parts[0] / 'ekler' / parts[2]
    else:
        return None
    try:
        if path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(base.resolve()):
            return None
    except OSError:
        return None
    kind = IMAGES.get(path.suffix.lower())
    return (path, kind, None) if kind else (path, 'application/octet-stream', path.name)
