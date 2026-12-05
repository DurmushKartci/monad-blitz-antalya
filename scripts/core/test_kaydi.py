#!/usr/bin/env python3
"""Testi çalıştırır ve sonucunu sabit biçimli bir kayda yazar.

    python3 scripts/core/test_kaydi.py --amac "Giriş formu doğrulaması" [--gorev G1] -- <test komutu>

Komutun çıktısı olduğu gibi akar ve çıkış kodu aynen döner; kayıt `orchestration/testler/`
altında tek bir JSON dosyasıdır ve pano onu kendisi okur.
"""
from __future__ import annotations

import argparse
import codecs
from datetime import datetime
import json
import os
from pathlib import Path
import re
import secrets
import select
import shlex
import sqlite3
import subprocess
import sys
import time
from zoneinfo import ZoneInfo

FOLDER = 'orchestration/testler'
SCHEMA = 1
TAIL_LINES, TAIL_BYTES = 40, 4000
LIVE = '.roku-local/izleme/kosan-testler'   # koşu sürerken panonun okuduğu iz; koşu bitince silinir
LIVE_LINES, LIVE_EVERY = 12, 1.5
ANSI = re.compile(r'\x1b\[[0-9;?]*[A-Za-z]')
# Kayıtsız çalıştırılmaması gereken, kesin tanınan test komutları.
JS = r'(?:npx\s+|pnpm\s+(?:exec\s+)?|yarn\s+|bunx\s+)?'
RUNNERS = [
    ('unittest', re.compile(r'^(?:uv\s+run\s+)?python[0-9.]*\s+(?:-\S+\s+)*-m\s+unittest\b')),
    ('pytest', re.compile(r'^(?:(?:uv\s+run\s+)?python[0-9.]*\s+(?:-\S+\s+)*-m\s+pytest|(?:\S*/)?pytest|uv\s+run\s+pytest|poetry\s+run\s+pytest)\b')),
    ('vitest', re.compile(r'^' + JS + r'vitest\b')),
    ('jest', re.compile(r'^' + JS + r'jest\b')),
    ('npm', re.compile(r'^(?:npm|pnpm|yarn|bun)\s+(?:(?:--prefix|--filter|-C|--cwd|-w|--workspace)(?:\s+|=)\S+\s+|-\S+\s+)*(?:run\s+)?(?:test(?::[\w:-]+)?|t)(?![\w:-])')),
    ('playwright', re.compile(r'^' + JS + r'playwright\s+test\b')),
    ('node', re.compile(r'^node\s+(?:-\S+\s+)*--test\b')),
    ('make', re.compile(r'^make\s+(?:-\S+\s+)*(?:test|check)(?![\w-])')),
    ('go', re.compile(r'^go\s+test\b')),
    ('cargo', re.compile(r'^cargo\s+test\b')),
    ('deno', re.compile(r'^deno\s+test\b')),
    ('gradle', re.compile(r'^(?:\./)?gradlew?\s+(?:\S+\s+)*?(?:\S*:)?test\b')),
    ('maven', re.compile(r'^(?:\./)?mvnw?\s+(?:\S+\s+)*?(?:test|verify)\b')),
    ('xcodebuild', re.compile(r'^xcodebuild\s+(?:\S+\s+)*?test\b')),
    ('swift', re.compile(r'^swift\s+test\b')),
    ('flutter', re.compile(r'^(?:flutter|dart)\s+test\b')),
    ('dotnet', re.compile(r'^dotnet\s+test\b')),
    ('rspec', re.compile(r'^(?:bundle\s+exec\s+)?rspec\b')),
]
DRY = re.compile(r'\s--(?:collect-only|co|help|version|list|listTests)\b')
HEREDOC = re.compile(r'<<-?\s*(["\']?)(\w+)\1[^\n]*\n.*?\n[ \t]*\2[ \t]*(?=\n|$)', re.S)
QUOTED = re.compile(r'"(?:[^"\\]|\\.)*"|\'[^\']*\'', re.S)
SEPARATOR = re.compile(r'\|\||&&|[;|\n]')
LEAD = re.compile(r'^(?:[A-Za-z_][A-Za-z0-9_]*=\S*|env|time|command|nohup|exec|if|then|do|else|elif|while|until|!|timeout\s+\S+)\s+|^[({]\s*')


def split_shell(command):
    """Komutu alt komutlara böler; tırnak içindeki ayraç ve heredoc gövdesi komut sayılmaz."""
    command = HEREDOC.sub(lambda m: '<<' + m[2], command[:65536])   # aşırı uzun komutun başı yeter
    masked = QUOTED.sub(lambda m: m[0][0] + 'x' * (len(m[0]) - 2) + m[0][-1] if len(m[0]) >= 2 else m[0], command)
    parts, start = [], 0
    for match in SEPARATOR.finditer(masked):
        parts.append(command[start:match.start()])
        start = match.end()
    parts.append(command[start:])
    return [part.strip() for part in parts if part.strip()]


def strip_lead(part):
    """Komutun önündeki atama, sarmalayıcı ve kabuk anahtar sözcüklerini atar (`if`, `!`, `(`, `timeout 60`…)."""
    while True:
        shorter = LEAD.sub('', part, count=1)
        if shorter == part:
            return part
        part = shorter


def runner_of(command):
    """Komut tanınan bir test koşucusuysa adı, değilse None."""
    text = command.strip()
    for name, pattern in RUNNERS:
        if pattern.search(text):
            return name
    return None


def bare_test(command):
    """Kayıtsız çalıştırılan test komutunu bulur; `test_kaydi.py` üzerinden gelen komut sayılmaz."""
    recorded = re.search(r'\btest_kaydi\.py\b', command)
    if recorded:
        command = command[:recorded.start()]   # kayıt komutunun kendi argümanları (amaç metni, `--` sonrası) taranmaz
    else:
        # Kabuğun içinde çalıştırılan komut da aynı komuttur: `bash -c "pytest"`.
        for inner in re.findall(r"""\b(?:ba|z|da)?sh\s+(?:-[a-z]+\s+)*-[a-z]*c\s+(?:"([^"]*)"|'([^']*)')""", command):
            found = bare_test(inner[0] or inner[1])
            if found:
                return found
    for part in split_shell(command):
        part = strip_lead(part)
        if runner_of(part) and not DRY.search(part):
            return part
    return None


def count(pattern, text, flags=0):
    found = re.search(pattern, text, flags)
    return int(found[1]) if found else 0


def parse(output):
    """Çıktıdan koşucuyu, sayıları ve düşen testleri okur; tanınmazsa sayılar None kalır."""
    text = ANSI.sub('', output)
    counts, failures, runner = None, [], None
    ran = re.search(r'^Ran (\d+) tests? in [\d.]+s', text, re.M)
    if ran:
        runner = 'unittest'
        tail = text[ran.end():]
        failed, errors = count(r'failures=(\d+)', tail), count(r'errors=(\d+)', tail)
        skipped = count(r'skipped=(\d+)', tail)
        total = int(ran[1])
        counts = {'total': total, 'passed': max(total - failed - errors - skipped, 0), 'failed': failed,
                  'errors': errors, 'skipped': skipped}
        failures = re.findall(r'^(?:FAIL|ERROR): (\S+)', text, re.M)
    elif re.search(r'^=+ .*\b(?:passed|failed|error|errors|no tests ran)\b.* in [\d.]+s', text, re.M):
        runner = 'pytest'
        line = re.findall(r'^=+ (.*) in [\d.]+s.*=+\s*$', text, re.M)[-1]
        part = lambda word: count(rf'(\d+) {word}', line)
        counts = {'passed': part('passed'), 'failed': part('failed'), 'errors': part('errors?'), 'skipped': part('skipped')}
        counts['total'] = sum(counts.values())
        failures = re.findall(r'^(?:FAILED|ERROR) (\S+)', text, re.M)
    elif re.search(r'^\s*Tests:?\s+.*\d+ (?:passed|failed)', text, re.M):
        line = re.findall(r'^\s*Tests:?\s+(.*)$', text, re.M)[-1]
        runner = 'vitest' if '|' in line or re.search(r'\(\d+\)\s*$', line) else 'jest'
        part = lambda word: count(rf'(\d+) {word}', line)
        counts = {'passed': part('passed'), 'failed': part('failed'), 'errors': 0, 'skipped': part('skipped') + part('todo')}
        total = re.search(r'(\d+) total|\((\d+)\)\s*$', line)
        counts['total'] = int(total[1] or total[2]) if total else sum(counts.values())
        failures = re.findall(r'^\s*(?:●|×|✕|FAIL)\s+(.+?)\s*$', text, re.M)
    elif re.search(r'^(?:ℹ|#) tests \d+\s*$', text, re.M) and re.search(r'^(?:ℹ|#) pass \d+\s*$', text, re.M):
        runner = 'node'                                  # `node --test`: özet satırları (spec ya da TAP raporu)
        part = lambda word: count(rf'^(?:ℹ|#) {word} (\d+)\s*$', text, re.M)
        counts = {'total': part('tests'), 'passed': part('pass'), 'failed': part('fail'), 'errors': part('cancelled'),
                  'skipped': part('skipped') + part('todo')}
        failures = re.findall(r'^\s*(?:✖|not ok \d+ -)\s+(.+?)(?:\s+\([\d.]+ms\))?\s*$', text, re.M)
    elif re.search(r'^test result: ', text, re.M):
        runner = 'cargo'
        lines = re.findall(r'^test result: .*$', text, re.M)
        part = lambda word: sum(count(rf'(\d+) {word}', line) for line in lines)
        counts = {'passed': part('passed'), 'failed': part('failed'), 'errors': 0, 'skipped': part('ignored')}
        counts['total'] = sum(counts.values())
        failures = re.findall(r'^test (\S+) \.\.\. FAILED', text, re.M)
    elif re.search(r'^(?:ok|FAIL|---)\s+\S+', text, re.M) and re.search(r'^(?:ok\s+\S+\s+[\d.]+s|FAIL\s+\S+|--- (?:PASS|FAIL))', text, re.M):
        runner = 'go'
        failures = re.findall(r'^--- FAIL: (\S+)', text, re.M)
        passed = len(re.findall(r'^--- PASS: ', text, re.M))
        if passed or failures:
            skipped = len(re.findall(r'^--- SKIP: ', text, re.M))
            counts = {'total': passed + len(failures) + skipped, 'passed': passed, 'failed': len(failures),
                      'errors': 0, 'skipped': skipped}
    unique = list(dict.fromkeys(failures))
    return runner, counts, unique[:20]


# Koşu sürerken biten testi sayan izler. Her biri bir testin bittiğini söyleyen satırdır; pytest kendi yüzdesini basar.
DONE_LINE = re.compile(r"(?:\.\.\. (?:ok|FAIL|ERROR|skipped|expected failure|unexpected success)\b"   # unittest -v
                       r"|^--- (?:PASS|FAIL|SKIP): "                                                     # go test -v
                       r"|^test \S+ \.\.\. (?:ok|FAILED|ignored)\b"                                    # cargo
                       r"|^\s*(?:✔|✖) .+\(\d"                                                          # node --test (spec)
                       r"|^(?:not )?ok \d+ - )", re.M)                                                   # TAP
DOTS = re.compile(r"^[.FEsxu]+$")                                                                       # unittest varsayılanı
PYTEST_PCT = re.compile(r"\[\s*(\d{1,3})%\]")


class Progress:
    """Çıktıdan ölçülen ilerleme: biten test sayısı ve (biliniyorsa) yüzde. Toplam, aynı komutun son kaydındaki test
    sayısıdır; bilinmiyorsa ve koşucu yüzdesini kendi basmıyorsa yüzde verilmez, pano süre tahminine döner."""

    def __init__(self, total=None):
        self.total, self.done, self.percent = total, 0, None

    def line(self, text):
        text = ANSI.sub('', text).rstrip('\n')
        found = PYTEST_PCT.findall(text)
        if found:
            self.percent = min(100, int(found[-1]))
        if DOTS.match(text.strip()):
            self.done += len(text.strip())
        elif DONE_LINE.search(text):
            self.done += 1

    def view(self, partial=''):
        partial = ANSI.sub('', partial).strip()
        done = self.done + (len(partial) if partial and DOTS.match(partial) else 0)
        percent = self.percent
        if percent is None and self.total and done:
            percent = min(99, round(done / self.total * 100))   # son koşudan bu yana test eklenmiş olabilir: bitmeden 100 denmez
        return {'done': done or None, 'total': self.total, 'percent': percent}


def last_total(root, command):
    """Aynı komutun son kayıttaki test sayısı; yoksa None."""
    try:
        for record in records(root):
            if record.get('command') == command and isinstance(record.get('counts'), dict) and record['counts'].get('total'):
                return int(record['counts']['total'])
    except Exception:
        pass
    return None


def git(cwd, *args):
    try:
        return subprocess.run(['git', '-C', str(cwd), '--no-optional-locks', *args], capture_output=True, text=True,
                              timeout=10).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ''


def find_root(cwd):
    here = Path(cwd).resolve()
    for folder in (here, *here.parents):
        if (folder / '.roku/project.json').is_file():
            return folder
    return None


def context(root):
    """Kaydın kimin, nerede ve hangi kod üzerinde alındığı."""
    main = root.parent.parent if root.parent.name == '.worktrees' and (root.parent.parent / '.roku/project.json').is_file() else root
    lane = task = None
    if main != root:
        lane = root.name
        try:
            project = json.loads((main / '.roku/project.json').read_text(encoding='utf-8'))['localProjectId']
            sys.path.insert(0, str(Path(__file__).resolve().parent))
            import konum
            base = konum.state_base(main)
            db = sqlite3.connect(f'file:{base / str(project) / "coordination.sqlite3"}?mode=ro', uri=True, timeout=2)
            try:
                for row in db.execute("SELECT id, task, workspace FROM lanes WHERE state != 'released'"):
                    if Path(row[2]).resolve() == root:
                        lane, task = row[0], row[1]
            finally:
                db.close()
        except (OSError, ValueError, KeyError, sqlite3.Error):
            pass
    try:
        contributor = json.loads((main / '.roku-local/active.json').read_text(encoding='utf-8'))['contributorId']
    except (OSError, ValueError, KeyError):
        contributor = None
    return {'role': 'worker' if main != root else 'yönetici', 'lane': lane, 'task': task, 'contributor': contributor,
            'branch': git(root, 'symbolic-ref', '--short', '-q', 'HEAD') or None,
            'commit': git(root, 'rev-parse', '--short', 'HEAD') or None,
            'dirty': bool(git(root, 'status', '--porcelain', '--untracked-files=no'))}


def run(root, purpose, command, task=None, cwd=None, diagnostic=False, gate=False):
    """Komutu çalıştırır, çıktısını akıtır, kaydı yazar ve (kayıt, çıkış kodu) döndürür."""
    purpose = ' '.join((purpose or '').split())
    if len(purpose) < 8:
        raise ValueError('Amaç gerekli: bu testin neyi kanıtladığını bir cümleyle yaz (--amac).')
    if not command:
        raise ValueError('Çalıştırılacak test komutu gerekli: `--` işaretinden sonra yaz.')
    cwd = Path(cwd or os.getcwd()).resolve()
    zone = ZoneInfo('Europe/Istanbul')
    started, clock = datetime.now(zone), time.monotonic()
    shown = command[0] if len(command) == 1 else shlex.join(command)
    stamp = started.strftime('%Y%m%d-%H%M%S')
    ident = f'{stamp}-{secrets.token_hex(2)}'
    where = context(root)
    live = Live(root, {'id': ident, 'purpose': purpose[:300], 'command': shown[:600], 'startedAt': started.isoformat(timespec='seconds'),
                       'gate': bool(gate), 'task': task or where.get('task'), 'lane': where.get('lane'),
                       'role': 'yönetici' if gate else where.get('role'), 'branch': where.get('branch'), 'commit': where.get('commit')})
    lines, partial = [], ''
    main = root.parent.parent if root.parent.name == '.worktrees' and (root.parent.parent / '.roku/project.json').is_file() else root
    progress = Progress(last_total(main, shown[:600]))
    try:
        # Çıktı satır değil parça parça okunur: unittest noktaları satır sonu basmadan yazar, ilerleme o noktalardan sayılır.
        process = subprocess.Popen(shown, shell=True, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                   env=dict(os.environ, PYTHONUNBUFFERED='1'))
        live.update(lines, process.pid, force=True, progress=progress.view())
        decoder = codecs.getincrementaldecoder('utf-8')('replace')
        with process.stdout:
            while True:
                # Çıktı kesilse de iz tazelenir: hızlı biten testlerin sayısı uzun süren bir testin arkasında kalmasın.
                if not select.select([process.stdout], [], [], LIVE_EVERY)[0]:
                    live.update(lines, process.pid, progress=progress.view(partial), partial=partial)
                    continue
                chunk = os.read(process.stdout.fileno(), 65536)
                piece = decoder.decode(chunk, final=not chunk)
                if piece:
                    sys.stdout.write(piece)
                    sys.stdout.flush()
                    *complete, partial = (partial + piece).split('\n')
                    for text in complete:
                        lines.append(text + '\n')
                        progress.line(text)
                    live.update(lines, process.pid, progress=progress.view(partial), partial=partial)
                if not chunk:
                    break
        if partial:
            lines.append(partial)
            progress.line(partial)
        code = process.wait()
    except KeyboardInterrupt:
        process.terminate()
        code = 130
    finally:
        live.close()
    output = ''.join(lines)
    runner, counts, failures = parse(output)
    tail = ANSI.sub('', ''.join(lines[-TAIL_LINES:]))[-TAIL_BYTES:]
    record = {'schema': SCHEMA, 'id': ident, 'purpose': purpose[:300], 'command': shown[:600],
              'cwd': cwd.relative_to(root).as_posix() if cwd.is_relative_to(root) else '.',
              'startedAt': started.isoformat(timespec='seconds'),
              'durationSec': round(time.monotonic() - clock, 2), 'exitCode': code,
              'result': 'passed' if code == 0 else 'failed',
              'runner': runner or runner_of(shown) or 'other', 'counts': counts, 'failures': failures, 'tail': tail,
              **where}
    if diagnostic:
        record['diagnostic'] = True
    if task:
        record['task'] = task
    if gate:
        # Kapı koşusunun kaydı lane ağacına değil ana köke yazılır: ağaç temiz kalır ve temizlenebilir, kayıt da
        # birleşen dalın dışında, test edilen commit kimliğiyle `main`'de durur.
        record.update(gate=True, role='yönetici')  # kapıyı yönetici çalıştırır, lane ağacının içinden de olsa
        try:  # ürün kodunun özeti: aynı ürün ağacı için alınmış geçen kayıt kapıda yeniden kullanılır (K48)
            sys.path.insert(0, str(Path(__file__).resolve().parent))
            import kapi
            tree = kapi.product_tree(root, 'HEAD')
            if tree:
                record['productTree'] = tree
        except Exception:
            pass
        if root.parent.name == '.worktrees' and (root.parent.parent / '.roku/project.json').is_file():
            root = root.parent.parent
    folder = root / FOLDER
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / (record['id'] + '.json')).open('x', encoding='utf-8') as stream:
        json.dump(record, stream, ensure_ascii=False, indent=2)
        stream.write('\n')
    return record, code


class Live:
    """Koşu sürerken panoya giden iz: amaç, komut, satır sayısı ve çıktının son satırları. Pano canlı gösterir;
    koşu bitince dosya silinir, kalıcı kanıt yine `orchestration/testler/` kaydıdır. İz yazılamazsa test etkilenmez."""

    def __init__(self, root, head):
        main = root.parent.parent if root.parent.name == '.worktrees' and (root.parent.parent / '.roku/project.json').is_file() else root
        self.path, self.head, self.last = main / LIVE / (head['id'] + '.json'), head, 0.0

    def update(self, lines, pid, force=False, progress=None, partial=''):
        if not force and time.monotonic() - self.last < LIVE_EVERY:
            return
        self.last = time.monotonic()
        tail = ANSI.sub('', ''.join(lines[-LIVE_LINES:]) + partial)[-1500:]
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            temp = self.path.with_suffix(f'.{os.getpid()}.tmp')
            with os.fdopen(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w', encoding='utf-8') as stream:
                json.dump(dict(self.head, pid=pid, owner=os.getpid(), lines=len(lines), tail=tail, **(progress or {}),
                               at=datetime.now(ZoneInfo('Europe/Istanbul')).isoformat(timespec='seconds')), stream, ensure_ascii=False)
            os.replace(temp, self.path)
        except OSError:
            pass

    def close(self):
        try:
            self.path.unlink()
        except OSError:
            pass


def running(root):
    """Şu an koşan testler; sahibi ölmüş iz silinir. Her birine aynı komutun son geçen koşusunun süresi eklenir."""
    folder = Path(root).resolve() / LIVE
    if not folder.is_dir() or folder.is_symlink():
        return []
    out = []
    for path in folder.glob('*.json'):
        try:
            if path.is_symlink() or path.stat().st_size > 64 * 1024:
                continue
            row = json.loads(path.read_text(encoding='utf-8'))
            os.kill(int(row['owner']), 0)
        except ProcessLookupError:
            try:
                path.unlink()
            except OSError:
                pass
            continue
        except (OSError, ValueError, KeyError, TypeError):
            continue
        if isinstance(row, dict) and isinstance(row.get('id'), str):
            out.append({k: row.get(k) for k in ('id', 'purpose', 'command', 'startedAt', 'gate', 'task', 'lane', 'role',
                                                'branch', 'commit', 'lines', 'tail', 'at', 'done', 'total', 'percent')})
    if out:
        past = {}
        for record in records(root):
            if record.get('result') == 'passed':
                past.setdefault(record['command'], record.get('durationSec'))
        for row in out:
            row['expectedSec'] = past.get(row['command'])
    return sorted(out, key=lambda r: r.get('startedAt') or '')


def read(path):
    """Geçerli bir kaydı döndürür; bozuk ya da başka biçimli dosya için None."""
    try:
        if path.is_symlink() or path.stat().st_size > 256 * 1024:
            return None
        data = json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None
    if (not isinstance(data, dict) or data.get('schema') != SCHEMA or data.get('result') not in ('passed', 'failed')
            or any(not isinstance(data.get(k), str) for k in ('id', 'purpose', 'command', 'startedAt'))):
        return None
    return data


def records(root):
    """Ana kökteki ve henüz birleşmemiş lane ağaçlarındaki kayıtlar; en yeni en üstte."""
    root = Path(root).resolve()
    found = {}
    places = [(root, None)]
    trees = root / '.worktrees'
    if trees.is_dir() and not trees.is_symlink():
        places += [(p, p.name) for p in sorted(trees.iterdir()) if p.is_dir() and not p.is_symlink()]
    for base, tree in places:
        folder = base / FOLDER
        if not folder.is_dir() or folder.is_symlink():
            continue
        for path in folder.glob('*.json'):
            record = read(path)
            if record and record['id'] not in found:
                found[record['id']] = dict(record, merged=tree is None, tree=tree)
    return sorted(found.values(), key=lambda r: (r['startedAt'], r['id']), reverse=True)


def prune(root, days):
    """Eski test kayıtlarını siler: `days` günden eski olanlar gider; her komutun en son kaydı ve son `days` gün kalır.

    Kayıt bir kanıttır ama sonsuza dek değil: birleşmiş işin kapı kaydı Git geçmişinde durur, klasör okunur kalır."""
    from datetime import datetime, timedelta, timezone
    folder = Path(root) / FOLDER
    limit = datetime.now(timezone.utc) - timedelta(days=days)
    rows = []
    for path in sorted(folder.glob('*.json')):
        try:
            record = json.loads(path.read_text(encoding='utf-8'))
            rows.append((path, str(record.get('command')), datetime.fromisoformat(str(record.get('startedAt')))))
        except (OSError, ValueError, TypeError):
            continue
    latest = {}
    for path, command, at in rows:
        if command not in latest or at >= latest[command][1]:
            latest[command] = (path, at)
    keep = {path for path, _ in latest.values()}
    removed = []
    for path, _, at in rows:
        if path not in keep and (at if at.tzinfo else at.replace(tzinfo=timezone.utc)) < limit:
            path.unlink()
            removed.append(path.name)
    return removed


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    command = []
    if '--' in argv:
        cut = argv.index('--')
        argv, command = argv[:cut], argv[cut + 1:]
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--amac', help='Bu testin neyi kanıtladığı, tek cümle.')
    parser.add_argument('--gorev', help='İlgili görev kodu; lane içinde kendiliğinden bulunur.')
    parser.add_argument('--liste', action='store_true', help='Kayıtları yaz; test çalıştırma.')
    parser.add_argument('--teshis', action='store_true',
                        help='Düşmesi beklenen ya da yalnız teşhis için yapılan koşu: kaydedilir ama proje sahibinin gelen kutusuna düşmez.')
    parser.add_argument('--kapi', action='store_true',
                        help='Yöneticinin birleşim öncesi kapı koşusu: kayıt lane ağacına değil ana köke yazılır.')
    parser.add_argument('--temizle', type=int, metavar='GÜN', nargs='?', const=30,
                        help='Bu kadar günden eski kayıtları sil (varsayılan 30); her komutun en son kaydı kalır. Test çalıştırmaz.')
    args = parser.parse_args(argv)
    root = find_root(os.getcwd())
    try:
        if root is None:
            raise ValueError('Roku Project kökü bulunamadı.')
        if args.temizle is not None:
            if root.parent.name == '.worktrees':
                raise ValueError('Temizlik ana kökte, yönetici tarafından yapılır.')
            if args.temizle < 7:
                raise ValueError('En az 7 günlük kayıt saklanır.')
            removed = prune(root, args.temizle)
            print(json.dumps({'silinen': len(removed), 'gun': args.temizle}, ensure_ascii=False))
            return 0
        if args.liste:
            main_root = root.parent.parent if root.parent.name == '.worktrees' else root
            print(json.dumps({'records': records(main_root)}, ensure_ascii=False, indent=2))
            return 0
        record, code = run(root, args.amac, command, args.gorev, diagnostic=args.teshis, gate=args.kapi)
        counts = record['counts']
        summary = (f"{counts['passed']} geçti, {counts['failed'] + counts['errors']} düştü, {counts['skipped']} atlandı"
                   if counts else 'sayılar okunamadı')
        print(f"\n[test kaydı] {'GEÇTİ' if code == 0 else 'DÜŞTÜ'} · {summary} · {record['durationSec']} sn · "
              f"{FOLDER}/{record['id']}.json", file=sys.stderr)
        return code
    except (OSError, ValueError) as exc:
        print(json.dumps({'ok': False, 'error': str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main())
