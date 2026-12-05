"""İstek üzerine hesaplanan, yalnız göreli kimlikler içeren Markdown grafiği."""
from __future__ import annotations

from collections import deque
from datetime import datetime
import os
from pathlib import Path
import re
import stat
from urllib.parse import unquote, urlsplit
from zoneinfo import ZoneInfo

LIMIT = 1024 * 1024
IGNORED = {'.git', 'node_modules', '.worktrees', '.roku-local', '__pycache__', '.venv',
           '.next', '.playwright-mcp'}  # web/tasarım araçlarının çalışma dizinleri
COPIES = {('.agents', 'skills'), ('.claude', 'skills')}


def project_ignores(root):
    """Projenin .roku/project.json içindeki validateIgnore dizin desenleri; yoksa boş."""
    try:
        import json
        value = json.loads((Path(root) / '.roku/project.json').read_text(encoding='utf-8')).get('validateIgnore', [])
        return [x.strip('/') for x in value if isinstance(x, str) and x.strip('/')] if isinstance(value, list) else []
    except (OSError, ValueError, AttributeError):
        return []


PRODUCT_ROOT = 'apps'


def is_ignored(parts, patterns=()):
    """Dizin yolu (göreli parçalar) taranmayacaksa True: ortak küme, ürün içi veya proje deseni."""
    from fnmatch import fnmatchcase
    if any(p in IGNORED or p.startswith('.roku-bootstrap-') for p in parts):
        return True
    # apps/<uygulama>/ kendi düzenini kullanır; yalnız uygulamanın kök README'si taranır.
    if len(parts) >= 3 and parts[0] == PRODUCT_ROOT:
        return True
    return any(fnmatchcase('/'.join(parts[:n]), pattern) for n in range(1, len(parts) + 1) for pattern in patterns)
def inline_links(text):
    """Eski inline regex semantiğini geri izlemesiz, O(n) sürede uygula."""
    size = len(text)
    closing, stop = [size] * (size + 1), [size] * (size + 1)
    # Hedefin ve isteğe bağlı başlığın sonunu her aday için O(1)'de bul.
    for i in range(size - 1, -1, -1):
        closing[i] = i if text[i] == ')' else closing[i + 1]
        stop[i] = i if text[i] == ')' or text[i].isspace() else stop[i + 1]
    links, label, i = [], None, 0
    while i < size:
        char = text[i]
        if char == '[' and label is None and (i == 0 or text[i - 1] != '!'):
            label = i
        elif char == '\n':
            label = None
        elif char == ']':
            if label is not None and text[i + 1:i + 2] == '(':
                start = i + 2
                end = stop[start]
                close = closing[end]
                if end > start and close < size:
                    links.append(text[start:end])
                    i = close + 1
                    label = None
                    continue
            label = None
        i += 1
    return links


def markdown_links(text):
    """Validate ile aynı inline link kuralı; fenced kod hiçbir kenar üretmez."""
    lines, fence = [], None
    for line in text.splitlines():
        marker = re.match(r'^\s{0,3}(`{3,}|~{3,})', line)
        if fence:
            if marker and marker[1][0] == fence[0] and len(marker[1]) >= len(fence):
                fence = None
        elif marker:
            fence = marker[1]
        else:
            lines.append(line)
    return inline_links('\n'.join(lines))


def build_graph(root, copies=False):
    root = Path(root).resolve()
    paths, excluded = [], 0
    patterns = project_ignores(root)

    def excluded_path(path):
        parts = path.relative_to(root).parts
        folder = parts if path.is_dir() else parts[:-1]
        product_file = (len(folder) == 2 and folder[0] == PRODUCT_ROOT and not path.is_dir()
                        and path.name != 'README.md')
        return (is_ignored(folder, patterns) or product_file
                or (not copies and parts[:2] in COPIES))

    for folder, dirs, names in os.walk(root, followlinks=False):
        base = Path(folder).relative_to(root).parts
        dirs[:] = sorted(d for d in dirs if not is_ignored(base + (d,), patterns))
        for name in sorted(names):
            path = Path(folder) / name
            if path.suffix != '.md':
                continue
            if len(base) == 2 and base[0] == PRODUCT_ROOT and name != 'README.md':
                continue  # uygulama kökündeki diğer belgeler ürünündür
            if not copies and path.relative_to(root).parts[:2] in COPIES:
                excluded += 1
            else:
                try:
                    resolved = path.resolve()
                except (OSError, ValueError, RuntimeError):
                    continue
                if resolved.is_relative_to(root) and not excluded_path(resolved):
                    paths.append(path)
    nodes, edges, seen, external = {}, [], set(), 0
    issues = []

    def node(path):
        identifier = path.relative_to(root).as_posix()
        if identifier not in nodes:
            kind = ('kırık' if not path.exists() else 'dizin' if path.is_dir()
                    else 'md' if path.suffix == '.md' else 'dosya')
            nodes[identifier] = {'id': identifier, 'type': kind, 'in': 0, 'out': 0,
                                 'reachable': False, 'orphan': False, 'deadEnd': False,
                                 'group': identifier.split('/')[0] if '/' in identifier else 'kök',
                                 'title': path.name, 'extension': path.suffix}
        return nodes[identifier]

    for path in sorted(paths):
        source = node(path)
        # Symlink aliases retain their existing semantics; confinement race: F9.
        try:
            if not stat.S_ISREG(os.lstat(path.resolve()).st_mode):
                source['special'] = True
                continue
            fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK)
            try:
                if not stat.S_ISREG(os.fstat(fd).st_mode):
                    source['special'] = True
                    continue
                # Bounded read protects against growth after the type check.
                with os.fdopen(fd, 'rb', closefd=False) as stream:
                    raw = stream.read(LIMIT + 1)
            finally:
                os.close(fd)
        except OSError:
            source['unreadable'] = True
            continue
        if len(raw) > LIMIT:
            source['large'] = True
            continue
        content = raw.decode('utf-8', errors='replace')
        heading = re.search(r'^# (.+)$', content, re.M)
        if heading:
            source['title'] = heading[1].strip()
        for target in markdown_links(content):
            try:
                parsed = urlsplit(target.strip('<>'))
                if parsed.scheme or parsed.netloc:
                    external += 1
                    continue
                if not parsed.path:
                    continue
                linked = (path.parent / unquote(parsed.path)).resolve()
                if not linked.is_relative_to(root):
                    issues.append({"source": source["id"], "reason": "Proje dışına çıkan link"})
                    external += 1
                    continue
                if excluded_path(linked):
                    # Dışlama düğüm kapsamıdır; geçersiz hedefleri gizlemez.
                    if not linked.exists():
                        issues.append({"source": source["id"], "reason": "Kırık link: " + linked.relative_to(root).as_posix()})
                    continue
                if linked.is_dir() and (linked / 'README.md').is_file():
                    linked = (linked / 'README.md').resolve()
                    if not linked.is_relative_to(root):
                        issues.append({"source": source["id"], "reason": "Proje dışına çıkan link"})
                        external += 1
                        continue
                    if excluded_path(linked):
                        continue
                destination = node(linked)
            except (ValueError, OSError, RuntimeError):
                issues.append({"source": source["id"], "reason": "Çözülemeyen link"})
                continue
            key = (source['id'], destination['id'])
            if key not in seen:
                seen.add(key)
                edges.append({'source': key[0], 'target': key[1], 'broken': destination['type'] == 'kırık'})
                source['out'] += 1
                destination['in'] += 1
    outgoing = {key: [] for key in nodes}
    for edge in edges:
        outgoing[edge['source']].append(edge['target'])
    queue = deque(['README.md'] if nodes.get('README.md', {}).get('type') == 'md' else [])
    while queue:
        current = nodes[queue.popleft()]
        if current['reachable']:
            continue
        current['reachable'] = True
        queue.extend(outgoing[current['id']])
    values = sorted(nodes.values(), key=lambda n: n['id'])
    for item in values:
        item['orphan'] = item['in'] == 0 and item['id'] != 'README.md'
        item['deadEnd'] = item['type'] == 'md' and item['out'] == 0
    stats = {'md': sum(n['type'] == 'md' for n in values), 'nodes': len(values), 'edges': len(edges),
             'reachable': sum(n['reachable'] for n in values),
             'unreachable': sum(not n['reachable'] for n in values),
             'orphans': sum(n['orphan'] for n in values), 'deadEnds': sum(n['deadEnd'] for n in values),
             'broken': sum(e['broken'] for e in edges), 'external': external, 'excludedCopies': excluded}
    return {'generatedAt': datetime.now(ZoneInfo('Europe/Istanbul')).isoformat(), 'root': root.name,
            'nodes': values, 'edges': edges, 'stats': stats, 'issues': issues}
