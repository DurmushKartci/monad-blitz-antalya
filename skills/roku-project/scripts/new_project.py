#!/usr/bin/env python3
"""Installed skill entrypoint; resolve symlinks back to the template repository's initializer."""
from pathlib import Path
import runpy
import sys

if __name__ == "__main__":
    script = Path(__file__).resolve().parents[4] / "araclar/init.py"
    if not script.is_file():
        sys.exit("Yeni proje yalnız Roku Project şablon deposundan başlatılır; bu kopyada başlatıcı yok.")
    runpy.run_path(str(script), run_name="__main__")
