"""Ekip görünümü: kim hangi görevde, hangi alanı tutuyor ve bu makinedeki kişinin aktarım durumu.

Yalnız okur. RokuOS kullanıcı, workspace ve kayıt kimlikleri bu özete girmez; başka bir
katkıcının aktarım durumu onun makinesinde durduğu için burada gösterilemez.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import sqlite3
import sys

from gorevler import ACTIVE, DONE, MARKER, LIMIT

MODES = ('shared', 'per-contributor', 'off')


def read_json(path):
    path = Path(path)
    if path.is_symlink() or not path.is_file() or path.stat().st_size > LIMIT:
        raise ValueError('okunamaz')
    return json.loads(path.read_text(encoding='utf-8'))


def people(root):
    try:
        rows = read_json(root / 'contributions/registry.json')['contributors']
        return [{'id': str(x['id']), 'name': str(x.get('name') or x['id']), 'github': x.get('github') or None}
                for x in rows if isinstance(x, dict) and x.get('id')]
    except (OSError, ValueError, KeyError, TypeError):
        return []


def tasks(root):
    folder = root / 'tasks'
    rows = []
    if folder.is_symlink() or not folder.is_dir():
        return rows
    for path in sorted(folder.glob('*.md')):
        try:
            if path.is_symlink() or path.stat().st_size > LIMIT:
                continue
            match = MARKER.match(path.read_text(encoding='utf-8'))
            meta = json.loads(match[1]) if match else None
            if not isinstance(meta, dict) or any(not isinstance(meta.get(k), str) for k in ('code', 'title', 'status')):
                continue
            owners = meta.get('managedBy')
            priority = meta.get('priority')
            rows.append({'code': meta['code'], 'title': meta['title'], 'status': meta['status'], 'size': meta.get('size') if meta.get('size') in ('kucuk', 'normal', 'buyuk') else 'normal',
                         'managedBy': [x for x in owners if isinstance(x, str)] if isinstance(owners, list) else [],
                         'priority': priority if type(priority) is int else None,
                         'path': path.relative_to(root).as_posix()})
        except (OSError, ValueError, UnicodeError):
            continue
    return rows


def lanes(root, project_id):
    """Bu makinedeki açık lane sahiplikleri. Kayıt yoksa oluşturulmaz."""
    import konum
    base = konum.state_base(root)
    path = base / str(project_id) / 'coordination.sqlite3'
    if not path.is_file():
        return []
    try:
        db = sqlite3.connect(f'file:{path}?mode=ro', uri=True, timeout=2)
        db.row_factory = sqlite3.Row
        try:
            columns = {row['name'] for row in db.execute('PRAGMA table_info(lanes)')}
            rows = []
            for row in db.execute("SELECT * FROM lanes WHERE state != 'released'"):
                workspace = Path(row['workspace'])
                rows.append({'lane': row['id'], 'task': row['task'], 'scopes': json.loads(row['scopes']),
                             'workspace': workspace.name,
                             'contributor': row['contributor'] if 'contributor' in columns else ''})
            return rows
        finally:
            db.close()
    except (sqlite3.Error, ValueError, TypeError):
        return []


def my_sync(root):
    """Seçili katkıcının aktarım durumu; katılım yoksa None."""
    marker = root / '.roku-local/active.json'
    if marker.is_symlink() or not marker.is_file():
        return None
    try:
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'core'))
        import contributions
        state = contributions.status(root)
    except Exception:  # özel bağ bozuksa pano yine açılır
        return None
    return {'contributor': state['contributor'], 'connection': state['connection'], 'waiting': state['waiting'],
            'totals': state['totals'],
            'tasks': {x['task']: {k: x[k] for k in ('state', 'reason', 'fields') if k in x} for x in state['tasks']}}


def team_summary(root):
    root = Path(root).resolve()
    try:
        config = read_json(root / '.roku/project.json')
    except (OSError, ValueError):
        config = {}
    mode = config.get('syncMode') if config.get('syncMode') in MODES else 'per-contributor'
    sync = my_sync(root)
    held = lanes(root, config.get('localProjectId', ''))
    by_task = {}
    for lane in held:
        by_task.setdefault(lane['task'], []).append(lane)
    listed = tasks(root)
    members = []
    for person in people(root):
        mine = [t for t in listed if person['id'] in t['managedBy']]
        members.append(dict(person, me=bool(sync and sync['contributor'] == person['id']),
                            active=[{'code': t['code'], 'title': t['title'], 'status': t['status']}
                                    for t in mine if t['status'] in ACTIVE],
                            open=sum(t['status'] not in DONE for t in mine),
                            done=sum(t['status'] in DONE for t in mine),
                            lanes=[x for x in held if x['contributor'] == person['id']]))
    rows = []
    for task in listed:
        if task['status'] in DONE:
            continue
        row = dict(task, lanes=by_task.get(task['code'], []))
        if sync and task['code'] in sync['tasks']:
            row['sync'] = sync['tasks'][task['code']]
        rows.append(row)
    rows.sort(key=lambda t: (t['status'] not in ACTIVE, t['priority'] is None, -(t['priority'] or 0), t['code']))
    return {'mode': mode,
            'me': {k: sync[k] for k in ('contributor', 'connection', 'waiting', 'totals')} if sync else None,
            'people': members, 'tasks': rows,
            'unowned': sum(not t['managedBy'] for t in rows)}
