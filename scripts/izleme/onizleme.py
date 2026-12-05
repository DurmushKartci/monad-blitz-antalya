"""Arayüz önizlemesi: yapılmakta olan arayüzü, iş sürerken panodan göstermek için.

Proje `.roku/project.json` içinde ya bir klasör (`preview.dir`, içinde `index.html` olan statik çıktı) ya da
bu makinede çalışan bir geliştirme sunucusunun adresini (`preview.url`) gösterir. Klasör kipinde ana ağaç ve
bütün lane ağaçları taranır; varsayılan olarak içeriği en son değişen ağaç sunulur. Yalnız okur.
"""
from __future__ import annotations

import json
import mimetypes
import os
from pathlib import Path
import re
import socket
import subprocess
import time
from urllib.parse import unquote, urlsplit

SKIP = {'node_modules', '__pycache__'}
SECRET_SUFFIXES = ('.pem', '.key', '.p12', '.pfx')
MAX_FILES = 4000
MAIN = 'ana'


def clean_dir(value):
    """Proje içi göreli klasör; mutlak yol, `..` ve gizli klasör kabul edilmez."""
    if not isinstance(value, str) or not value.strip():
        return None
    parts = Path(value.strip().strip('/')).parts
    if not parts or Path(value.strip()).is_absolute() or any(p in ('..', '.') or p.startswith('.') for p in parts):
        return None
    return '/'.join(parts)


def clean_url(value):
    """Yalnız bu makinedeki bir http adresi (127.0.0.1 ya da localhost, portuyla)."""
    if not isinstance(value, str):
        return None
    try:
        parts = urlsplit(value.strip())
        port = parts.port
    except ValueError:
        return None
    if parts.scheme != 'http' or parts.hostname not in ('127.0.0.1', 'localhost') or not port:
        return None
    return f'http://{parts.hostname}:{port}{parts.path or "/"}'


def config(root):
    try:
        raw = json.loads((Path(root) / '.roku/project.json').read_text(encoding='utf-8')).get('preview')
    except (OSError, ValueError):
        return None
    if not isinstance(raw, dict):
        return None
    if clean_dir(raw.get('dir')):
        return {'dir': clean_dir(raw['dir'])}
    if clean_url(raw.get('url')):
        return {'url': clean_url(raw['url'])}
    return None


def trees(root):
    root = Path(root)
    found = [(MAIN, root)]
    try:
        found += [(p.name, p) for p in sorted((root / '.worktrees').iterdir()) if p.is_dir() and not p.is_symlink()]
    except OSError:
        pass
    return found


def stamp(folder):
    """Klasörün son değişme zamanı ve dosya sayısı; bağımlılık ve gizli klasörler sayılmaz."""
    newest, count = 0.0, 0
    for base, dirs, names in os.walk(folder):
        dirs[:] = [d for d in dirs if d not in SKIP and not d.startswith('.')]
        for name in names:
            if name.startswith('.'):
                continue
            try:
                newest = max(newest, (Path(base) / name).stat().st_mtime)
            except OSError:
                continue
            count += 1
            if count >= MAX_FILES:
                return newest, count
    return newest, count


def sources(root, rel):
    rows = []
    for name, tree in trees(root):
        folder = tree / rel
        if (folder / 'index.html').is_file():
            newest, count = stamp(folder)
            rows.append({'name': name, 'stamp': newest, 'files': count})
    return rows


def summary(root, base=None):
    """Önizleme sayfasının durumu. `base`, dosyaları sunan ayrı sunucunun adresidir."""
    found = config(root)
    if not found:
        return {'configured': False}
    if 'url' in found:
        return {'configured': True, 'kind': 'url', 'url': found['url']}
    rows = sources(root, found['dir'])
    newest = max(rows, key=lambda r: r['stamp'])['name'] if rows else None
    return {'configured': True, 'kind': 'dir', 'dir': found['dir'], 'trees': rows, 'newest': newest, 'base': base}


def resolve(root, request_path):
    """İstek yolunu dosyaya çevirir: `/@<ağaç>/yol` o ağaçtan, önek yoksa en son değişen ağaçtan.

    (dosya, içerik türü) ya da None. Önizleme klasörünün dışına, gizli dosyaya ve anahtar dosyasına çıkılmaz.
    """
    found = config(root)
    if not found or 'dir' not in found:
        return None
    parts = [p for p in unquote(urlsplit(request_path).path).split('/') if p]
    wanted = None
    if parts and parts[0].startswith('@'):
        wanted, parts = parts[0][1:], parts[1:]
    if any(p in ('..', '.') or p.startswith('.') or '\\' in p or '\0' in p for p in parts):
        return None
    available = dict(trees(root))
    if wanted is None:
        rows = sources(root, found['dir'])
        wanted = max(rows, key=lambda r: r['stamp'])['name'] if rows else None
    if wanted not in available:
        return None
    base = (available[wanted] / found['dir']).resolve()
    target = base.joinpath(*parts).resolve() if parts else base
    if target.is_dir():
        target = target / 'index.html'
    if target != base and base not in target.parents:
        return None
    if not target.is_file() or target.name.lower().endswith(SECRET_SUFFIXES):
        return None
    kind = mimetypes.guess_type(target.name)[0] or 'application/octet-stream'
    if kind.startswith('text/') or kind in ('application/javascript', 'application/json'):
        kind += '; charset=utf-8'
    return target, kind


# ---- Açık kapılar: projenin bu makinede dinleyen portları ------------------------------------

PORTS_FILE = 'kapilar.json'
_detected = {}


def declared(folder):
    """Agent'ların açıklamasıyla kaydettiği kapılar (`kapi ekle`)."""
    try:
        rows = json.loads((Path(folder) / PORTS_FILE).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return []
    return [r for r in rows if isinstance(r, dict) and isinstance(r.get('port'), int)] if isinstance(rows, list) else []


def declare(folder, port, name, note='', tree=''):
    if type(port) is not int or not 1024 <= port <= 65535:
        raise ValueError('Port 1024–65535 arasında bir sayı olmalı.')
    name, note, tree = (' '.join(str(v or '').split())[:limit] for v, limit in ((name, 60), (note, 200), (tree, 60)))
    if not name:
        raise ValueError('Kapının bir adı olmalı (ör. "Web").')
    import uzak
    with uzak.locked(folder):
        rows = [r for r in declared(folder) if r['port'] != port]
        rows.append({'port': port, 'name': name, 'note': note, 'tree': tree, 'at': time.time()})
        _save(folder, rows)


def forget(folder, port):
    import uzak
    with uzak.locked(folder):
        rows = declared(folder)
        kept = [r for r in rows if r['port'] != port]
        _save(folder, kept)
    return len(rows) != len(kept)


def _save(folder, rows):
    import uzak
    uzak._write(Path(folder) / PORTS_FILE, sorted(rows, key=lambda r: r['port']))


def listening(port):
    with socket.socket() as probe:
        probe.settimeout(0.2)
        return probe.connect_ex(('127.0.0.1', port)) == 0


def detect(root):
    """Çalışma klasörü bu projenin içinde olan süreçlerin dinlediği portlar: {port: ağaç adı}.

    Yalnız süreç numarası, port ve çalışma klasörü okunur; komut satırı ve argümanlar okunmaz.
    `lsof` yoksa ya da çalışmazsa boş döner; kayıtlı kapılar yine görünür. Sonuç beş saniye saklanır.
    """
    root = Path(root).resolve()
    cached = _detected.get(root)
    if cached and time.monotonic() - cached[0] < 5:
        return cached[1]
    found = {}
    try:
        out = subprocess.run(['lsof', '-nP', '-iTCP', '-sTCP:LISTEN', '-Fpn'], capture_output=True, text=True, timeout=4).stdout
        by_pid, pid = {}, None
        for line in out.splitlines():
            if line.startswith('p'):
                pid = line[1:]
            elif line.startswith('n') and pid:
                match = re.search(r':(\d+)$', line)
                if match:
                    by_pid.setdefault(pid, set()).add(int(match[1]))
        if by_pid:
            out = subprocess.run(['lsof', '-a', '-d', 'cwd', '-Fn', '-p', ','.join(by_pid)], capture_output=True, text=True, timeout=4).stdout
            pid = None
            for line in out.splitlines():
                if line.startswith('p'):
                    pid = line[1:]
                elif line.startswith('n') and pid in by_pid:
                    cwd = Path(line[1:])
                    if cwd == root or root in cwd.parents:
                        parts = cwd.relative_to(root).parts
                        tree = parts[1] if len(parts) > 1 and parts[0] == '.worktrees' else MAIN
                        for port in by_pid[pid]:
                            found[port] = tree
    except (OSError, subprocess.SubprocessError, ValueError):
        found = {}
    _detected[root] = (time.monotonic(), found)
    return found


def ports(root, folder, board_port=None, preview_port=None):
    """Projenin kapıları tek listede: pano, kayıtlı kapılar, kendiliğinden bulunanlar, statik önizleme."""
    rows, seen = [], set()
    known = declared(folder)
    live = detect(root)

    def add(port, name, note, tree, source, is_open):
        if port in seen:
            return
        seen.add(port)
        rows.append({'port': port, 'url': f'http://127.0.0.1:{port}/', 'name': name, 'note': note, 'tree': tree,
                     'source': source, 'open': is_open})

    for row in known:
        add(row['port'], row['name'], row.get('note', ''), row.get('tree') or live.get(row['port'], ''), 'kayitli',
            row['port'] in live or listening(row['port']))
    found = config(root) or {}
    if board_port:
        add(board_port, 'Pano', 'Bu sayfa: proje panosu.', MAIN, 'pano', True)
    if preview_port and 'dir' in found:
        add(preview_port, 'Statik önizleme', f"{found['dir']} klasörü; içeriği en son değişen ağaç sunulur.", '', 'statik', True)
    for port, tree in sorted(live.items()):
        if port != preview_port:
            add(port, 'Adsız kapı', 'Bu projenin klasöründen açılmış; açıklaması kaydedilmemiş.', tree, 'bulundu', True)
    return sorted(rows, key=lambda r: (r['source'] != 'pano', not r['open'], r['port']))
