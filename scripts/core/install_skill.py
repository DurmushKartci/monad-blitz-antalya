#!/usr/bin/env python3
"""Install the maintained Roku Project entrypoint in both provider skill roots."""
from pathlib import Path
import json


def install():
    target = Path(__file__).resolve().parents[2] / "skills/roku-project"
    links = [Path.home() / p / "skills/roku-project" for p in (".codex", ".claude")]
    for link in links:
        if (link.exists() or link.is_symlink()) and not (link.is_symlink() and link.resolve() == target):
            raise ValueError(f"Mevcut skill'in üzerine yazılmaz: {link}")
    for link in links:
        link.parent.mkdir(parents=True, exist_ok=True)
        if not link.is_symlink():
            link.symlink_to(target, target_is_directory=True)
    return [str(link) for link in links]


if __name__ == "__main__":
    print(json.dumps({"installed": install()}, ensure_ascii=False, indent=2))
