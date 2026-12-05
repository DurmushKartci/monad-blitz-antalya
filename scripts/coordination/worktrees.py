#!/usr/bin/env python3
"""Eskiyen lane çalışma ağaçlarını bulur ve yalnız kayıpsız silinebilenleri siler.

Silinen şey diskteki çalışma kopyasıdır; commit'ler dalda kalır. Kaydedilmemiş değişiklik
taşıyan ağaç hiçbir koşulda kendiliğinden silinmez, yalnız raporlanır.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import time

FOLDER = '.worktrees'
MERGED_HOURS = 24      # ana dala girmiş, temiz ağaç bu kadar boşta kalınca silinir
IDLE_DAYS = 7          # ana dala girmemiş ama temiz ağaç için varsayılan; dalı korunur


def _konum():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'core'))
    import konum
    return konum


def git(cwd, *args, check=True):
    return subprocess.run(['git', '-C', str(cwd), '--no-optional-locks', *args], check=check,
                          capture_output=True, text=True, timeout=60)


def main_root(root):
    """Hangi ağaçtan çağrılırsa çağrılsın ana çalışma ağacının kökü."""
    common = git(root, 'rev-parse', '--path-format=absolute', '--git-common-dir').stdout.strip()
    return Path(common).resolve().parent


def idle_days(root):
    try:
        value = json.loads((root / '.roku/project.json').read_text(encoding='utf-8')).get('worktreeIdleDays', IDLE_DAYS)
    except (OSError, ValueError):
        return IDLE_DAYS
    return value if type(value) is int and 0 <= value <= 365 else IDLE_DAYS


PLAN_DONE = ('tamamlandi', 'iptal')


def plan_status(root, plan):
    """Planın durumu; plan dosyası yoksa ya da okunamıyorsa None (plan yokmuş gibi davranılır)."""
    try:
        text = (root / 'plans' / (plan + '.html')).read_text(encoding='utf-8')[:4000]
    except OSError:
        return None
    found = re.search(r'<header\b[^>]*\bdata-plan\b[^>]*\bdata-status="([^"]*)"', text)
    return found[1] if found else None


def lane_plans(root):
    """Çalışma alanı yolu → plan kodu; kapatılmış lane'ler de sayılır, çünkü ağaç plan bitene kadar durur."""
    try:
        project = json.loads((root / '.roku/project.json').read_text(encoding='utf-8'))['localProjectId']
        base = _konum().state_base(root)
        path = base / str(project) / 'coordination.sqlite3'
        if not path.is_file():
            return {}
        db = sqlite3.connect(f'file:{path}?mode=ro', uri=True, timeout=5)
        try:
            if 'plan' not in {row[1] for row in db.execute('PRAGMA table_info(lanes)')}:
                return {}
            return {str(Path(row[0]).resolve()): row[1]
                    for row in db.execute("SELECT workspace, plan FROM lanes WHERE plan != '' ORDER BY rowid")}
        finally:
            db.close()
    except (OSError, ValueError, KeyError, sqlite3.Error):
        return {}


def active_lanes(root):
    """Sahipliği bırakılmamış lane'lerin çalışma alanı yolları. Kayıt okunamazsa None: hiçbir şey silinmez."""
    try:
        project = json.loads((root / '.roku/project.json').read_text(encoding='utf-8'))['localProjectId']
    except (OSError, ValueError, KeyError):
        return None
    base = _konum().state_base(root)
    path = base / str(project) / 'coordination.sqlite3'
    if not path.is_file():
        return {}
    try:
        db = sqlite3.connect(f'file:{path}?mode=ro', uri=True, timeout=5)
        try:
            return {str(Path(row[1]).resolve()): row[0]
                    for row in db.execute("SELECT id, workspace FROM lanes WHERE state != 'released'")}
        finally:
            db.close()
    except sqlite3.Error:
        return None


def entries(root):
    """Ana ağacın `.worktrees/` klasörünün doğrudan altındaki bağlı ağaçlar; başka hiçbir yer."""
    folder = root / FOLDER
    result, current = [], {}
    for line in git(root, 'worktree', 'list', '--porcelain').stdout.splitlines() + ['']:
        if not line:
            if current.get('worktree'):
                path = Path(current['worktree'])
                if (not folder.is_symlink() and path.parent == folder.resolve() and path.is_dir()
                        and not path.is_symlink()):
                    result.append({'path': path, 'name': path.name, 'head': current.get('HEAD', ''),
                                   'branch': current.get('branch', '').removeprefix('refs/heads/'),
                                   'locked': 'locked' in current})
            current = {}
            continue
        key, _, value = line.partition(' ')
        current[key] = value
    return result


def last_activity(entry):
    """Son commit, checkout veya rebase anı. Temiz ağaçta başka iş izi yoktur."""
    times = []
    try:
        times.append(int(git(entry['path'], 'log', '-1', '--format=%ct', 'HEAD').stdout.strip() or 0))
        gitdir = Path(git(entry['path'], 'rev-parse', '--path-format=absolute', '--git-dir').stdout.strip())
        for name in ('logs/HEAD', 'HEAD'):
            if (gitdir / name).exists():
                times.append((gitdir / name).stat().st_mtime)
    except (OSError, ValueError, subprocess.SubprocessError):
        return None
    return max(times) if times else None


def size_kb(path):
    try:
        out = subprocess.run(['du', '-sk', str(path)], capture_output=True, text=True, timeout=30).stdout.split()
        return int(out[0]) if out else None
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def inspect(root, sizes=False, now=None):
    """Her ağaç için karar. `silinecek` dışındaki hiçbir durum silme yetkisi vermez."""
    now = time.time() if now is None else now
    lanes = active_lanes(root)
    plans = lane_plans(root)
    limit = idle_days(root)
    here = Path.cwd().resolve()
    has_main = git(root, 'rev-parse', '--verify', '--quiet', 'refs/heads/main', check=False).returncode == 0
    rows = []
    for entry in entries(root):
        path = entry['path']
        row = {'name': entry['name'], 'branch': entry['branch'] or None, 'path': f'{FOLDER}/{entry["name"]}'}
        try:
            dirty = bool(git(path, 'status', '--porcelain', '--untracked-files=normal').stdout.strip())
            merged = bool(has_main and entry['head'] and git(
                root, 'merge-base', '--is-ancestor', entry['head'], 'refs/heads/main', check=False).returncode == 0)
        except (OSError, subprocess.SubprocessError):
            rows.append(dict(row, state='okunamadi', reason='Git durumu okunamadı; dokunulmadı.'))
            continue
        private = path / '.roku-local'
        bound = private.is_dir() and any(x.suffix == '.json' for x in private.iterdir())
        seen = last_activity(entry)
        idle = None if seen is None else max(0, (now - seen) / 86400)
        plan = plans.get(str(path.resolve()))
        status = plan_status(root, plan) if plan else None
        open_plan = status is not None and status not in PLAN_DONE
        row.update(dirty=dirty, merged=merged, idleDays=None if idle is None else round(idle, 1),
                   plan=plan if status is not None else None)
        if sizes:
            row['sizeKb'] = size_kb(path)
        if here == path or path in here.parents:
            row.update(state='kullanimda', reason='Şu an bu ağacın içinde çalışılıyor.')
        elif lanes is None:
            row.update(state='okunamadi', reason='Lane sahiplik kaydı okunamadı; dokunulmadı.')
        elif str(path.resolve()) in lanes:
            row.update(state='kullanimda', reason=f'Lane sahipliği açık: {lanes[str(path.resolve())]}.')
        elif entry['locked']:
            row.update(state='kilitli', reason='Git ile kilitlenmiş; kilit açılmadan silinmez.')
        elif idle is None:
            row.update(state='okunamadi', reason='Son iş zamanı okunamadı; dokunulmadı.')
        elif bound:
            row.update(state='karar-bekliyor', reason='İçinde özel RokuOS eşlemesi var; kendiliğinden silinmez.')
        elif dirty:
            stale = limit and idle >= limit
            row.update(state='karar-bekliyor' if stale else 'kullanimda',
                       reason=('Kaydedilmemiş değişiklik var ve uzun süredir dokunulmadı; kendiliğinden silinmez.'
                               if stale else 'Kaydedilmemiş değişiklik var.'))
        elif not limit:
            row.update(state='kullanimda', reason='Bu projede kendiliğinden silme kapalı.')
        elif open_plan and idle < limit:
            # Plan sürerken ağaca geri dönülebilir; terk edilmiş plan için boşta kalma sınırı yedektir.
            row.update(state='kullanimda', reason=f'{plan} planı sürüyor; plan bitince silinir.',
                       removeInDays=round(limit - idle, 1))
        elif merged and status in PLAN_DONE:
            row.update(state='silinecek', reason=f'{plan} planı kapandı; ana dala girmiş ve temiz.')
        elif merged and idle * 24 >= MERGED_HOURS:
            row.update(state='silinecek', reason='Ana dala girmiş, temiz ve boşta.')
        elif not merged and idle >= limit:
            row.update(state='silinecek', reason=f'Temiz ve {limit} gündür boşta; dalı korunur.')
        else:
            left = (MERGED_HOURS / 24 - idle) if merged else (limit - idle)
            row.update(state='kullanimda', reason='Temiz; boşta kalırsa silinecek.', removeInDays=round(max(left, 0), 1))
        rows.append(row)
    return rows


def sweep(root, apply=True, now=None):
    """Kayıpsız silinebilen ağaçları kaldırır. `--force` hiçbir zaman kullanılmaz."""
    root = main_root(root)
    git(root, 'worktree', 'prune', check=False)
    removed, kept = [], []
    for row in inspect(root, now=now):
        if row['state'] != 'silinecek':
            kept.append(row)
            continue
        if not apply:
            kept.append(row)
            continue
        size = size_kb(root / row['path'])
        # Git kendi denetimini de yapar: değişiklik ya da izlenmeyen dosya varsa reddeder.
        result = git(root, 'worktree', 'remove', str(root / row['path']), check=False)
        if result.returncode != 0:
            kept.append(dict(row, state='okunamadi', reason='Git silmeyi reddetti: ' + result.stderr.strip()[:200]))
            continue
        item = {'name': row['name'], 'branch': row['branch'], 'sizeKb': size, 'branchDeleted': False}
        if row['merged'] and row['branch'] and row['branch'] != 'main':
            # -d yalnız tamamen birleşmiş dalı siler; birleşmemişse reddeder ve dal kalır.
            item['branchDeleted'] = git(root, 'branch', '-d', row['branch'], check=False).returncode == 0
        removed.append(item)
    return {'removed': removed, 'kept': kept, 'freedKb': sum(x['sizeKb'] or 0 for x in removed)}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[2])
    sub = parser.add_subparsers(dest='command', required=True)
    sub.add_parser('liste', help='Ağaçları, boyutlarını ve kararı yaz; hiçbir şey silme.')
    run = sub.add_parser('temizle', help='Kayıpsız silinebilen eski ağaçları sil.')
    run.add_argument('--dene', action='store_true', help='Yalnız ne silineceğini göster.')
    args = parser.parse_args(argv)
    try:
        if args.command == 'liste':
            result = {'worktrees': inspect(main_root(args.root), sizes=True)}
        else:
            result = sweep(args.root, apply=not args.dene)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        print(json.dumps({'ok': False, 'error': str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
