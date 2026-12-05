"""Maliyet görünümü: hook'un yazdığı oturum günlüğünden görev ve rol başına oturum, süre ve token.

Yalnız ölçüleni gösterir. Token, aracın oturum dökümünden okunabildiyse vardır; okunamadıysa
alan boş kalır ve öyle gösterilir. Tahmin üretilmez.
"""
from __future__ import annotations

from datetime import datetime
import json
from pathlib import Path

LIMIT = 20 * 1024 * 1024
KEYS = ('input', 'output', 'cacheRead', 'cacheWrite')


def events(root):
    path = Path(root) / '.roku-local/izleme/oturumlar.jsonl'
    rows = []
    try:
        if path.is_symlink() or not path.is_file() or path.stat().st_size > LIMIT:
            return rows
        for line in path.read_text(encoding='utf-8', errors='replace').splitlines():
            try:
                row = json.loads(line)
                row['time'] = datetime.fromisoformat(row['at']).timestamp()
            except (ValueError, KeyError, TypeError):
                continue
            if isinstance(row, dict) and row.get('session'):
                rows.append(row)
    except OSError:
        pass
    return rows


def sessions(root):
    """Oturum başına özet. Alt agent'ın her çağrısı ana oturumun içinde ayrı satır olarak sayılır.

    Süre, çalışılan aralıkların toplamıdır: oturumda mesajdan duruşa, alt agent'ta başlangıçtan duruşa.
    Aralık çıkarılamayan eski kayıtta ilk ve son olay arası alınır.
    """
    found = {}
    for row in sorted(events(root), key=lambda r: r['time']):
        key = (row['session'], row.get('agent') or '', row.get('agentId') or '')
        item = found.setdefault(key, {'session': row['session'][:8], 'agent': row.get('agent'), 'role': row.get('role'),
                                      'provider': row.get('provider'), 'model': None, 'lane': None, 'task': None, 'tree': None,
                                      'start': row['time'], 'end': row['time'], 'turns': 0, 'tokens': None,
                                      'active': 0, 'open': None, 'paired': False})
        item['end'] = max(item['end'], row['time'])
        for field in ('model', 'lane', 'task', 'tree'):
            # Ana oturum bir göreve yalnız lane ağacında çalışıyorsa bağlanır; alt agent'ın görevi ona bulaşmaz.
            if field != 'task' or row.get('agent') or row.get('lane') or row.get('tree'):
                item[field] = item[field] or row.get(field)
        name = row.get('event')
        if row.get('agent') and name in ('SubagentStart', 'SubagentStop'):
            item['role'] = 'alt agent'
        if name in ('UserPromptSubmit', 'SubagentStart'):
            item['paired'] = True
            if item['open'] is None:
                item['open'] = row['time']
        if name in ('Stop', 'SubagentStop'):
            item['turns'] += 1
            if item['open'] is not None:
                item['active'] += row['time'] - item['open']
                item['open'] = None
            if isinstance(row.get('tokens'), dict):
                item['tokens'] = {k: int(row['tokens'].get(k) or 0) for k in KEYS}  # döküm birikimlidir: son değer geçerli
    for item in found.values():
        item['seconds'] = round(item.pop('active') if item.pop('paired') else item['end'] - item['start'])
        item['running'] = item.pop('open') is not None
    return sorted(found.values(), key=lambda s: s['start'], reverse=True)


def add(total, tokens):
    if tokens:
        for key in KEYS:
            total[key] = (total[key] or 0) + tokens[key]


def cost(root, titles=None):
    rows = sessions(root)
    groups = {}
    overall = {'sessions': len(rows), 'seconds': 0, 'measured': 0, **{k: None for k in KEYS}}
    for item in rows:
        # Alt agent görevine yazılır; göreve bağlanamayan çağrı yönetici satırında kalır.
        key = item['task'] or ('yönetici' if item['role'] in ('yönetici', 'alt agent') else 'görevsiz')
        group = groups.setdefault(key, {'task': item['task'], 'label': key, 'sessions': 0, 'turns': 0, 'seconds': 0, 'measured': 0,
                                        'roles': {}, 'last': 0, **{k: None for k in KEYS}})
        group['sessions'] += 1
        group['turns'] += item['turns']
        group['seconds'] += item['seconds']
        group['last'] = max(group['last'], item['end'])
        role = item['agent'] or item['role'] or 'bilinmiyor'
        group['roles'][role] = group['roles'].get(role, 0) + 1
        overall['seconds'] += item['seconds']
        if item['tokens']:
            group['measured'] += 1
            overall['measured'] += 1
            add(group, item['tokens'])
            add(overall, item['tokens'])
    for group in groups.values():
        if titles and group['task'] in titles:
            group.update(title=titles[group['task']]['title'], size=titles[group['task']]['size'])
    return {'total': overall, 'tasks': sorted(groups.values(), key=lambda g: g['last'], reverse=True), 'sessions': rows[:100]}
