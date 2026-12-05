"""Açılışta başlatma: pano ve bekçi için systemd kullanıcı servisleri; Windows'ta WSL üzerinden.

İskelet Linux ve macOS'ta çalışır (dosya kilidi ve süreç araçları POSIX'tir). Windows'ta proje WSL içinde
durur ve çalışır; Windows tarafı yalnız WSL'i oturum açılışında ayağa kaldırır. Bu modül dosyaları üretir;
servisleri etkinleştirmek proje sahibinin kendi çalıştıracağı komutlardır.
"""
from __future__ import annotations

import os
from pathlib import Path
import re
import shutil
import sys

UNIT = """[Unit]
Description={title}
After=network-online.target

[Service]
Type=simple
WorkingDirectory={root}
Environment="PATH={path}"
ExecStart={command}
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
"""


def slug(store):
    name = store.project()['name'].lower().translate(str.maketrans('çğıöşü', 'cgiosu'))
    return re.sub(r'[^a-z0-9]+', '-', name).strip('-')[:40] or 'proje'


def units(store, keeper=True):
    """(dosya adı, içerik) çiftleri. Pano her açılışta aynı portu kullanır: son kullandığı port."""
    root, python, script = store.root, sys.executable or shutil.which('python3') or 'python3', store.root / 'scripts/izleme/izleme.py'
    port = store.read('port.json', {}).get('port') or 4590
    name = slug(store)
    quote = lambda value: '"' + str(value).replace('%', '%%').replace('\\', '\\\\').replace('"', '\\"') + '"'  # systemd: boşluklu yol tırnak ister
    base = f'{quote(python)} {quote(script)} --root {quote(root)}'
    path = os.environ.get('PATH', '/usr/bin:/bin').replace('%', '%%').replace('"', '')
    found = [(f'roku-pano-{name}.service', UNIT.format(title=f'Roku Project panosu ({name})', root=root, path=path,
                                                        command=f'{base} serve --port {port}'))]
    if keeper:
        found.append((f'roku-bekci-{name}.service', UNIT.format(title=f'Roku Project bekçisi ({name})', root=root,
                                                                 path=path, command=f'{base} bekci')))
    return found


def render(store, kind='systemd', write=False, keeper=True):
    found = units(store, keeper)
    names = ' '.join(name for name, _ in found)
    lines = []
    if write:
        if not sys.platform.startswith('linux'):
            raise ValueError('--yaz yalnız Linux\'ta (ya da WSL içinde) çalışır; başka sistemde çıktıyı elle kullan.')
        folder = Path.home() / '.config/systemd/user'
        folder.mkdir(parents=True, exist_ok=True)
        for name, content in found:
            (folder / name).write_text(content, encoding='utf-8')
        lines.append(f'Yazıldı: {folder} altında {names}')
    else:
        for name, content in found:
            lines += [f'# ~/.config/systemd/user/{name}', content]
    lines += ['# Etkinleştirmek için (proje sahibi çalıştırır):',
              'systemctl --user daemon-reload',
              f'systemctl --user enable --now {names}',
              'loginctl enable-linger "$USER"    # oturum açık olmasa da çalışsın',
              '# Tünel kendi servisini kurar: sudo cloudflared service install']
    if kind == 'wsl':
        lines += ['',
                  '# Windows (WSL) — proje WSL içindeki Linux dosya sisteminde durmalı, /mnt/c altında değil.',
                  '# 1. WSL içinde systemd açık olmalı: /etc/wsl.conf içine',
                  '#      [boot]',
                  '#      systemd=true',
                  '#    yazıp Windows tarafında `wsl --shutdown` ile yeniden başlat; sonra yukarıdaki komutları WSL içinde çalıştır.',
                  '# 2. Windows oturum açılışında WSL\'i ayağa kaldır ve açık tut (PowerShell, bir kez):',
                  '#      schtasks /Create /TN "Roku Project WSL" /SC ONLOGON /TR "wsl.exe --exec sleep infinity"',
                  '# 3. Windows\'un uykuya geçmesini kapat (Ayarlar → Sistem → Güç); bilgisayar uyursa pano da durur.']
    return '\n'.join(lines)
