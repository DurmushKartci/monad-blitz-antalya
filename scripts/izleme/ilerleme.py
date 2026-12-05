"""İlerleme: açık planların ve aktif görevlerin ne kadarının bittiği.

Agent'ın beyanına değil, depodaki izlere bakar: brief açıldı mı, lane ayrıldı mı, teslim raporu var mı,
kabul kaydı açıldı mı, kapı kaydı alındı mı, görev kapandı mı. Worker'ın panoya yazdığı adım yalnız
bu izlerden ileriyse sayılır (2–3. adım). Yalnız okur.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import re
import sqlite3

from ekip import tasks as all_tasks
from gorevler import ACTIVE, DONE
import planlar

STEPS = 6
OPEN_PLANS = ('onay-bekliyor', 'onayli', 'uygulaniyor')
# Tamamlanan adım sayısına göre şu an olan şey.
LABELS = ('Brief bekleniyor', 'Worker bekleniyor', 'Çalışılıyor', 'İnceleniyor', 'Kapıda', 'Birleşmeye hazır', 'Birleşti')
LANE_TABLE = re.compile(r'<table\b[^>]*>\s*<thead>\s*<tr>\s*<th[^>]*>\s*Lane\s*</th>.*?</thead>\s*<tbody>(.*?)</tbody>', re.S | re.I)


def lanes(root):
    """Koordinasyon kaydındaki bütün lane'ler (kapatılmışlar dahil): görev, plan, çalışma alanı."""
    try:
        project = json.loads((Path(root) / '.roku/project.json').read_text(encoding='utf-8'))['localProjectId']
        import konum
        base = konum.state_base(root)
        path = base / str(project) / 'coordination.sqlite3'
        if not path.is_file():
            return []
        db = sqlite3.connect(f'file:{path}?mode=ro', uri=True, timeout=2)
        db.row_factory = sqlite3.Row
        try:
            names = {row[1] for row in db.execute('PRAGMA table_info(lanes)')}
            plan = 'plan' if 'plan' in names else "'' AS plan"
            return [dict(row) for row in db.execute(f'SELECT id, task, workspace, state, {plan} FROM lanes ORDER BY rowid')]
        finally:
            db.close()
    except (OSError, ValueError, KeyError, sqlite3.Error):
        return []


def has_record(folder, code):
    """Klasörde bu göreve ait kayıt var mı: dosya adı görev koduyla başlar (`TS1.md`, `TS1-ui.md`)."""
    try:
        return any(p.stem == code or p.stem.startswith(code + '-') for p in Path(folder).glob('*.md') if p.name != 'README.md')
    except OSError:
        return False


def gated(root, workspace):
    """Lane'in şu anki commit'i için geçen bir kapı kaydı var mı?"""
    if not workspace:
        return False
    try:
        import sys
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'core'))
        import kapi
        code, head = kapi.git(workspace, 'rev-parse', 'HEAD')
        return code == 0 and any(record.get('result') == 'passed' for record in kapi.gate_records(root, head))
    except Exception:
        return False


def task_step(root, task, lane, workers, questions):
    """Görevin tamamlanan adım sayısı (0–6): brief, çalışma, teslim, inceleme, kapı, birleşme."""
    code = task['code']
    if task['status'] in DONE:
        return STEPS
    step = 0
    if has_record(root / 'orchestration/briefs', code):
        step = 1
    reported = max((w.get('step') or 0 for w in workers if w.get('task') == code), default=0)
    if lane or reported >= 2:
        step = 2
    workspace = Path(lane['workspace']) if lane else None
    if reported >= 3 or has_record(root / 'orchestration/runs', code) or (workspace and has_record(workspace / 'orchestration/runs', code)):
        step = 3
    if (root / 'orchestration/integration' / f'{code}.md').is_file():
        step = 4
    if step == 4 and (gated(root, workspace) or any(q.get('kind') == 'birlesim' and q.get('ref') == code for q in questions)):
        step = 5
    return step


def planned_lanes(root, plan_id):
    """Planın iş kırılımı tablosunda yazılı lane sayısı; tablo yoksa ya da boşsa 0."""
    try:
        raw = (Path(root) / planlar.FOLDER / (plan_id + '.html')).read_text(encoding='utf-8')
    except (OSError, UnicodeDecodeError):
        return 0
    table = LANE_TABLE.search(re.sub(r'<!--.*?-->', '', raw, flags=re.S))
    if not table:
        return 0
    rows = re.findall(r'<tr\b[^>]*>(.*?)</tr>', table[1], re.S | re.I)
    return sum(1 for row in rows if planlar.text_of(row))


def progress(root, workers=(), questions=()):
    root = Path(root).resolve()
    tasks = {t['code']: t for t in all_tasks(root)}
    rows = lanes(root)
    lane_of = {}
    for row in rows:
        lane_of[row['task']] = row  # aynı görevin son lane'i geçerlidir

    def task_view(task):
        step = task_step(root, task, lane_of.get(task['code']), workers, questions)
        return {'code': task['code'], 'title': task['title'], 'status': task['status'], 'step': step, 'steps': STEPS,
                'percent': round(100 * step / STEPS), 'label': 'Engelli' if task['status'] == 'BLOCKED' else LABELS[step]}

    plans = []
    for plan in planlar.list_plans(root):
        if plan['status'] not in OPEN_PLANS:
            continue
        codes = []
        for row in rows:
            if row['plan'] == plan['id'] and row['task'] in tasks and row['task'] not in codes:
                codes.append(row['task'])
        views = [task_view(tasks[code]) for code in codes]
        total = max(planned_lanes(root, plan['id']), len(views))
        done = sum(v['step'] == STEPS for v in views)
        current = next((v for v in views if v['step'] < STEPS), None)
        # Biten lane'ler tam, süren lane kendi adımı kadar sayılır.
        earned = done + (current['step'] / STEPS if current else 0)
        waiting = plan['status'] == 'onay-bekliyor'
        plans.append({'id': plan['id'], 'title': plan['title'], 'status': plan['status'], 'total': total, 'done': done,
                      'percent': 0 if waiting or not total else min(100, round(100 * earned / total)),
                      'current': current, 'lanes': views,
                      'label': 'Onayını bekliyor' if waiting else 'Lane sayısı planda yazılı değil' if not total
                      else f"{current['code']}: {current['label']}" if current else 'Sıradaki lane bekleniyor' if done < total else 'Bütün lane\'ler birleşti'})
    active = [task_view(t) for t in tasks.values() if t['status'] in ACTIVE]
    return {'plans': plans, 'tasks': active}
