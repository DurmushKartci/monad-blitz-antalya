"""Koordinasyon kaydının bu makinedeki yeri: tek tanım, her araç buradan okur.

Birleşim kapısı kurulurken yer depoya yazılır (`git config roku.stateDir`). Yazıldıktan sonra ortam değişkeni
onu değiştiremez: kapıyı boş bir kayda yönlendirip lane'i "kayıtsız" göstermek mümkün olmaz. Yazılmadıysa
`ROKU_PROJECT_STATE_DIR`, o da yoksa `~/.local/state/roku-project` kullanılır.
"""
from __future__ import annotations

import os
from pathlib import Path
import subprocess

DEFAULT = Path.home() / '.local/state/roku-project'


def wanted():
    """Ortamın gösterdiği yer; kapı kurulurken depoya bu yazılır."""
    return Path(os.environ.get('ROKU_PROJECT_STATE_DIR') or DEFAULT)


def state_base(root):
    try:
        done = subprocess.run(['git', '-C', str(root), 'config', '--get', 'roku.stateDir'], capture_output=True, text=True, timeout=10)
        if done.returncode == 0 and done.stdout.strip():
            return Path(done.stdout.strip())
    except (OSError, subprocess.SubprocessError):
        pass
    return wanted()
