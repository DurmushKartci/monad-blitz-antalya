"""Git ağacı: dallar, commit geçmişi ve çalışma kopyasının durumu.

Pano bunu doğrudan Git'ten okur; agent çalışmaz. Yalnız okuma komutları kullanılır ve
`--no-optional-locks` ile depoya hiçbir şey yazılmaz.
"""
from __future__ import annotations

from pathlib import Path
import subprocess

SEP = '\x1f'
LIMITS = (150, 400, 1000)


def git(root, *args):
    result = subprocess.run(['git', '-C', str(root), '--no-optional-locks', *args],
                            capture_output=True, text=True, timeout=20)
    if result.returncode != 0:
        raise ValueError(result.stderr.strip()[:200] or 'git hatası')
    return result.stdout


def refs_of(decoration):
    """`HEAD -> main, tag: v1, origin/main` satırını ad ve türe ayırır."""
    refs = []
    for part in filter(None, (x.strip() for x in decoration.split(','))):
        if part.startswith('HEAD -> '):
            refs.append({'name': part[8:], 'kind': 'head'})
        elif part == 'HEAD':
            refs.append({'name': 'HEAD', 'kind': 'head'})
        elif part.startswith('tag: '):
            refs.append({'name': part[5:], 'kind': 'tag'})
        elif part.startswith('refs/stash'):
            continue
        else:
            refs.append({'name': part, 'kind': 'remote' if '/' in part and part.split('/')[0] in ('origin', 'upstream') else 'branch'})
    return refs


def commits(root, limit):
    out = git(root, 'log', '--branches', '--tags', '--remotes', 'HEAD', '--date-order', f'-n{limit + 1}',
              '--decorate=short', f'--format=%H{SEP}%P{SEP}%an{SEP}%ct{SEP}%D{SEP}%s')
    rows = []
    for line in out.splitlines():
        parts = line.split(SEP)
        if len(parts) != 6:
            continue
        rows.append({'hash': parts[0], 'parents': parts[1].split(), 'author': parts[2],
                     'time': int(parts[3] or 0), 'refs': refs_of(parts[4]), 'subject': parts[5]})
    return rows[:limit], len(rows) > limit


def branches(root, base):
    trees = {}
    current = {}
    first = True  # ilk kayıt ana çalışma kopyasıdır; ayrı bir ağaç sayılmaz
    for line in git(root, 'worktree', 'list', '--porcelain').splitlines() + ['']:
        if not line:
            if first:
                first = False
            elif current.get('branch'):
                trees[current['branch'].removeprefix('refs/heads/')] = Path(current.get('worktree', '')).name
            current = {}
            continue
        key, _, value = line.partition(' ')
        current[key] = value
    rows = []
    out = git(root, 'for-each-ref', '--sort=-committerdate', 'refs/heads',
              f'--format=%(refname:short){SEP}%(objectname:short){SEP}%(committerdate:unix){SEP}%(authorname){SEP}%(subject)')
    for line in out.splitlines()[:60]:
        parts = line.split(SEP)
        if len(parts) != 5:
            continue
        row = {'name': parts[0], 'short': parts[1], 'time': int(parts[2] or 0), 'author': parts[3],
               'subject': parts[4], 'worktree': trees.get(parts[0])}
        if base and parts[0] != base:
            try:
                behind, ahead = git(root, 'rev-list', '--left-right', '--count', f'{base}...{parts[0]}').split()
                row.update(ahead=int(ahead), behind=int(behind))
            except ValueError:
                pass
        rows.append(row)
    return rows


def tree(root, limit=LIMITS[0]):
    root = Path(root)
    limit = limit if limit in LIMITS else LIMITS[0]
    try:
        if git(root, 'rev-parse', '--is-inside-work-tree').strip() != 'true':
            raise ValueError('çalışma kopyası değil')
    except (OSError, ValueError, subprocess.SubprocessError):
        return {'repo': False}
    try:
        head = git(root, 'symbolic-ref', '--short', '-q', 'HEAD').strip()
    except ValueError:
        head = ''
    try:
        base = 'main' if git(root, 'for-each-ref', 'refs/heads/main').strip() else ''
        status = [x for x in git(root, 'status', '--porcelain').splitlines() if x]
        try:
            log, more = commits(root, limit)
        except ValueError:  # henüz commit yok
            log, more = [], False
        return {'repo': True, 'head': head or None, 'base': base or None, 'changes': len(status),
                'branches': branches(root, base) if log else [], 'commits': log, 'more': more, 'limit': limit}
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        return {'repo': True, 'error': str(exc)[:200], 'head': head or None, 'base': None, 'changes': 0,
                'branches': [], 'commits': [], 'more': False, 'limit': limit}
