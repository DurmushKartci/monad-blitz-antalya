"""Yönetici sohbetine eklenen dosyalar.

Yönetici dosyayı yolundan okur; bu yüzden mesaja dosyanın **yolu** girer. Pano bilgisayarın kendisinden açıldıysa
dosya zaten o bilgisayardadır: kopyalanmaz, aslının yolu bulunur. Tarayıcı güvenlik gereği sürüklenen dosyanın
yolunu sayfaya vermez; pano dosyayı adı, boyutu ve değişiklik zamanıyla arar (Spotlight ve sık kullanılan klasörler).
Bulunamazsa ya da pano uzaktan açıldıysa dosyanın kendisi yüklenir ve Git dışındaki `yuklemeler/` klasörüne yazılır.
"""
from __future__ import annotations

import os
from pathlib import Path
import re
import shutil
import subprocess
import time
from uuid import uuid4

UPLOADS = 'yuklemeler'
MAX_BYTES = 25 * 1024 * 1024     # yüklenen tek dosyanın üst sınırı; yolu aktarılan yerel dosyada sınır yoktur
MAX_FILES = 10                   # tek mesaja eklenebilecek dosya
KEEP_DAYS = 30                   # yüklenen kopya bu kadar gün sonra silinir
COMMON = ('Desktop', 'Downloads', 'Documents', 'Pictures', 'Movies')


def safe_name(name):
    """Yüklenen dosyanın diske yazılacak adı: yol parçası taşımaz, boş olmaz."""
    name = re.sub(r'[\x00-\x1f/\\:]', '_', os.path.basename(str(name or '').replace('\\', '/'))).strip('. ')[:120]
    return name or 'dosya'


def _matches(path, size, modified):
    try:
        stat = path.stat()
    except OSError:
        return False
    # Tarayıcı değişiklik zamanını milisaniye olarak verir; dosya sistemi daha ince tutabilir.
    return path.is_file() and stat.st_size == size and abs(int(stat.st_mtime * 1000) - modified) <= 1


def locate(root, name, size, modified):
    """Bu bilgisayarda adı, boyutu ve değişiklik zamanı tutan dosyanın yolu; tek aday yoksa None."""
    if not isinstance(name, str) or type(size) is not int or type(modified) is not int or not name or '/' in name or '\0' in name:
        return None
    found, home = [], Path.home()
    for folder in [Path(root)] + [home / d for d in COMMON] + [home]:
        candidate = folder / name
        if _matches(candidate, size, modified):
            found.append(candidate.resolve())
    if not found and shutil.which('mdfind'):
        try:
            out = subprocess.run(['mdfind', '-name', name], capture_output=True, text=True, timeout=4).stdout
        except (OSError, subprocess.SubprocessError):
            out = ''
        for line in out.splitlines()[:400]:
            candidate = Path(line)
            if candidate.name == name and _matches(candidate, size, modified):
                found.append(candidate.resolve())
    unique = sorted(set(found))
    return str(unique[0]) if len(unique) == 1 else None   # iki aday varsa hangisi olduğu bilinmez: dosya yüklenir


def save(folder, name, data):
    """Yüklenen dosyayı Git dışı klasöre yazar; eski yüklemeleri temizler."""
    if not data:
        raise ValueError('Boş dosya')
    if len(data) > MAX_BYTES:
        raise ValueError(f'Dosya en çok {MAX_BYTES // (1024 * 1024)} MB olabilir')
    base = Path(folder) / UPLOADS
    base.mkdir(parents=True, exist_ok=True)
    limit = time.time() - KEEP_DAYS * 86400
    for old in base.iterdir():
        try:
            if old.is_dir() and old.stat().st_mtime < limit:
                shutil.rmtree(old)
        except OSError:
            pass
    identifier = uuid4().hex
    target = base / identifier / safe_name(name)
    target.parent.mkdir(mode=0o700)
    target.write_bytes(data)
    return {'id': identifier, 'name': target.name, 'size': len(data)}


def resolve(folder, items, local):
    """Mesajla gelen ek listesini doğrular: yüklenmiş dosyanın kimliği ya da (yalnız yerelde) bu bilgisayardaki yol."""
    if items in (None, []):
        return []
    if not isinstance(items, list) or len(items) > MAX_FILES:
        raise ValueError(f'Bir mesaja en çok {MAX_FILES} dosya eklenebilir')
    files = []
    for item in items:
        if not isinstance(item, dict):
            raise ValueError('Ek biçimi tanınmadı')
        if isinstance(item.get('id'), str) and re.fullmatch(r'[0-9a-f]{32}', item['id']):
            inside = [p for p in (Path(folder) / UPLOADS / item['id']).glob('*') if p.is_file()]
            if len(inside) != 1:
                raise ValueError('Yüklenen dosya bulunamadı; yeniden ekle')
            path, kind = inside[0], 'yukleme'
        elif local and isinstance(item.get('path'), str) and os.path.isabs(item['path']) and '\n' not in item['path']:
            path, kind = Path(item['path']), 'yol'
            if not path.is_file():
                raise ValueError(f'Dosya bulunamadı: {path.name}')
        else:
            raise ValueError('Ek biçimi tanınmadı')
        files.append({'name': path.name, 'path': str(path), 'size': path.stat().st_size, 'kind': kind})
    return files


def human(size):
    for unit in ('B', 'KB', 'MB', 'GB'):
        if size < 1024 or unit == 'GB':
            return f'{size:.0f} {unit}' if unit == 'B' else f'{size:.1f} {unit}'
        size /= 1024


def compose(text, files):
    """Yöneticiye giden metin: mesajın sonuna eklerin yolları yazılır; imza bu metnin tamamını kapsar."""
    if not files:
        return text
    lines = [f'- {f["path"]} ({human(f["size"])})' for f in files]
    head = 'Ekli dosyalar (panonun çalıştığı bilgisayarda; yolundan oku):'
    return (text + '\n\n' if text else '') + head + '\n' + '\n'.join(lines)
