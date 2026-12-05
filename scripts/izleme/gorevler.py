"""Görev dosyalarından önbelleksiz, göreli yollu izleme özeti."""
import json
import os
from pathlib import Path
import re
import stat

LIMIT = 1024 * 1024
ACTIVE = {'IN_PROGRESS', 'BLOCKED', 'REVIEW', 'IN_REVIEW', 'PAUSED', 'ON_HOLD', 'WAITING'}
QUEUED = {'BACKLOG', 'TODO'}
DONE = {'COMPLETED', 'DONE'}
MARKER = re.compile(r'\A<!-- roku-task (\{[^\n]+\}) -->\n')
BLOCK = re.compile(r'<!-- rokuos:start -->\n(.*?)\n<!-- rokuos:end -->', re.S)


def short_description(content):
    block = BLOCK.search(content)
    if not block:
        return ''
    scope = re.search(r'^## Kapsam\s*\n(.*?)(?=^#{1,2}\s|\Z)', block[1], re.M | re.S)
    if not scope:
        return ''
    item = re.search(r'^\s*[-*+]\s+(.+)$', scope[1], re.M)
    return ' '.join(item[1].split())[:160] if item else ''


def task_summary(root):
    root = Path(root).resolve()
    folder = root / 'tasks'
    active, queued, completed = [], [], 0
    # Görev kökü ve dosya symlink'leri dışarıdaki içeriği API'ye taşıyamaz.
    if folder.is_symlink():
        return {'aktif': [], 'sirada': [], 'bitti': 0}
    for path in sorted(folder.glob('*.md')):
        if path.is_symlink():
            continue
        try:
            fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK)
            try:
                if not stat.S_ISREG(os.fstat(fd).st_mode):
                    continue
                with os.fdopen(fd, 'rb', closefd=False) as stream:
                    raw = stream.read(LIMIT + 1)
            finally:
                os.close(fd)
            if len(raw) > LIMIT:
                continue
            content = raw.decode('utf-8')
            match = MARKER.match(content)
            if not match:
                continue
            meta = json.loads(match[1])
            if not isinstance(meta, dict):
                continue
            if any(not isinstance(meta.get(key), str) for key in ('code', 'title', 'status')):
                continue
            priority = meta.get('priority')
            owners = meta.get('managedBy')
            if ((priority is not None and type(priority) is not int)
                    or not isinstance(owners, list) or any(not isinstance(x, str) for x in owners)):
                continue
            row = {key: meta[key] for key in ('code', 'title', 'status', 'managedBy')}
            row.update(priority=priority, summary=short_description(content), size=meta.get('size') if meta.get('size') in ('kucuk', 'normal', 'buyuk') else 'normal',
                       path=path.relative_to(root).as_posix())
            if row['status'] in ACTIVE:
                active.append(row)
            elif row['status'] in QUEUED:
                queued.append(row)
            elif row['status'] in DONE:
                completed += 1
        except (OSError, ValueError, UnicodeError):
            continue
    def order(row):
        return (row['priority'] is None, -(row['priority'] or 0), row['code'], row['path'])
    return {'aktif': sorted(active, key=order), 'sirada': sorted(queued, key=order)[:5], 'bitti': completed}
