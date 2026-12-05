#!/usr/bin/env python3
"""Birleşim kapısı: bir lane'in işi `main`'e girmeden önce kanıtı arar.

Denetim komutun nasıl yazıldığına değil sonuca bakar. Git'in kendi hook'ları (`pre-merge-commit`,
`reference-transaction`) `main` her değiştiğinde bu betiği çağırır; `git merge`, hızlı ileri sarma,
`cherry-pick`, `pull`, `rebase` ve `--squash` aynı yerden geçer. Agent'ın araç çağrısındaki erken uyarı da
([hook.py](hook.py)) aynı işlevi kullanır.

Aranan kanıt: lane'in son commit'i için alınmış ve hepsi geçmiş kapı kayıtları (en az biri gerçek test), normal
işte kararı yazılmış kabul kaydı ve son commit'ten sonra çalışmış ayrı bir inceleme oturumu. Proje sahibinin
panodaki "Birleştir" cevabı yalnız proje bunu istediyse aranır (`.roku/project.json` → `mergeApproval`).

Kapının genişliğini işin riski belirler (K48). Proje `.roku/project.json` içinde kapı haritası (`gate`) tanımladıysa
kademeyi değişen dosyaların ölçümü verir: tek modül → o modülün komutu; ortak parça → değişen ve ona bağlı modüller ile
tam tip kontrolü; kimlik, yetki, veri taşıma, bağımlılık, altyapı ya da haritada olmayan ürün kodu → tam tarama. Aynı
ürün ağacı için geçmiş bir kapı kaydı varsa komut yeniden koşulmaz. Harita yoksa kapı bugünkü gibi en az bir gerçek
test ister.

    python3 scripts/core/kapi.py kur            # Git hook'larını kurar; oturum başında kendiliğinden çalışır
    python3 scripts/core/kapi.py denetle lane/<kod>
    python3 scripts/core/kapi.py kademe lane/<kod>   # kapının genişliği ve koşulacak komutlar
"""
from __future__ import annotations

from fnmatch import fnmatchcase
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys

MARK = '# roku-project kapı'
OVERRIDE = 'ROKU_BIRLESIM'
HOOKS = {
    'pre-merge-commit': 'exec python3 "$root/scripts/core/kapi.py" merge\n',
    # Her ref güncellemesinde çağrılır; yalnız `main` değişirken ve henüz geri alınabilirken betiğe gidilir.
    'reference-transaction': ('[ "$1" = prepared ] || exit 0\ninput=$(cat)\ncase "$input" in *" refs/heads/main"*) ;; *) exit 0 ;; esac\n'
                              'printf \'%s\\n\' "$input" | exec python3 "$root/scripts/core/kapi.py" ref\n'),
}
HEAD = ('#!/bin/sh\n' + MARK + ' (scripts/core/kapi.py kur ile yazılır; elle düzenlenmez)\n'
        'root=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")\n'
        '[ -f "$root/scripts/core/kapi.py" ] || exit 0\ncommand -v python3 >/dev/null 2>&1 || exit 0\n')


def git(root, *args, data=None):
    done = subprocess.run(['git', '-C', str(root), *args], capture_output=True, input=data, timeout=20)
    return done.returncode, done.stdout.decode('utf-8', 'replace').strip()


def main_root(start):
    """Ana çalışma ağacının kökü; lane ağacından çağrılsa da aynı yeri verir."""
    code, common = git(start, 'rev-parse', '--path-format=absolute', '--git-common-dir')
    return Path(common).parent if code == 0 and common else None


def state_dir(root):
    """Koordinasyon kaydının yeri. Kapı kurulurken depoya yazılır (`git config roku.stateDir`); sonradan verilen bir
    ortam değişkeni kapıyı başka (boş) bir kayda yönlendiremez."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import konum
    return konum.state_base(root)


def lane_rows(root):
    try:
        project = json.loads((root / '.roku/project.json').read_text(encoding='utf-8'))['localProjectId']
        base = state_dir(root)
        db = sqlite3.connect(f'file:{base / str(project) / "coordination.sqlite3"}?mode=ro', uri=True, timeout=2)
        try:
            return [tuple(row) for row in db.execute('SELECT id, task, workspace FROM lanes ORDER BY rowid')]
        finally:
            db.close()
    except (OSError, ValueError, KeyError, sqlite3.Error):
        return None


def lane_of(root, branch):
    """Dalın görevi ve (duruyorsa) çalışma ağacı; bu projenin lane'i değilse (None, None)."""
    rows = lane_rows(root)
    if not rows:
        return None, None
    workspace = current = None
    for line in git(root, 'worktree', 'list', '--porcelain')[1].splitlines():
        if line.startswith('worktree '):
            current = line[9:]
        elif line == 'branch refs/heads/' + branch:
            workspace = current
    wanted, name = (os.path.realpath(workspace) if workspace else None), branch.replace('/', '-', 1)
    task = next((t for i, t, w in reversed(rows) if w and wanted and os.path.realpath(w) == wanted), None) \
        or next((t for i, t, w in reversed(rows) if i == name or (w and Path(w).name == name)), None)  # ağacı silinmiş lane
    return task, workspace


def lane_like(root, branch):
    """Dal bir lane mi? Adı `lane/` ile başlıyorsa ya da `.worktrees/` altındaki bir ağaçta açıksa öyledir; adı
    sonradan değiştirilmiş ya da koordinasyona hiç kaydedilmemiş lane de kapıdan geçer."""
    if branch.startswith('lane/'):
        return True
    current, trees = None, os.path.realpath(str(Path(root) / '.worktrees')) + os.sep
    for line in git(root, 'worktree', 'list', '--porcelain')[1].splitlines():
        if line.startswith('worktree '):
            current = line[9:]
        elif line == 'branch refs/heads/' + branch and current:
            return os.path.realpath(current).startswith(trees)
    return False


def branch_of(root, task):
    """Görevin açık lane dalı (son kayıt) ve ağacı; yoksa (None, None)."""
    rows = lane_rows(root) or []
    workspace = next((w for i, t, w in reversed(rows) if t == task and w and Path(w).is_dir()), None)
    if not workspace:
        return None, None
    code, branch = git(workspace, 'symbolic-ref', '--short', '-q', 'HEAD')
    return (branch, workspace) if code == 0 and branch else (None, None)


def reviewers(root, task, workspace=None, after=None):
    """Bu görev için oturum günlüğündeki bağımsız inceleme oturumları (inceleyici ya da tasarım hakemi).

    Bir oturum ancak şunları taşıyorsa sayılır: dökümü gerçekten var (elle borulanan olay değil), işi yazan
    oturumlardan ayrı, ve `after` verildiyse (lane'in son commit'inin yazar tarihi) ondan sonra iz bırakmış;
    kod değişince inceleme de yenilenir, rebase yazar tarihini değiştirmediği için incelemeyi bozmaz.
    """
    from datetime import datetime
    rows = []
    try:
        for line in (Path(root) / '.roku-local/izleme/oturumlar.jsonl').read_text(encoding='utf-8').splitlines():
            try:
                row = json.loads(line)
            except ValueError:
                continue
            if isinstance(row, dict) and row.get('task') == task:
                rows.append(row)
    except OSError:
        pass
    writers = {row.get('session') for row in rows if row.get('role') == 'worker' and not row.get('agentId')}
    found = {}
    for row in rows:
        if row.get('role') not in ('inceleyici', 'tasarım hakemi') or not row.get('transcript'):
            continue
        if not row.get('agentId') and row.get('session') in writers:
            continue
        if after:
            try:
                if datetime.fromisoformat(str(row.get('at'))) < datetime.fromisoformat(after):
                    continue
            except (ValueError, TypeError):
                continue
        found.setdefault((row.get('session'), row.get('agentId')), str(row.get('model') or row.get('provider') or 'model bilinmiyor'))
    return list(found.values())


def sessions(root, task):
    """Bu görevde çalışmış oturumların günlükteki modeli: `{'worker': ['gpt-…'], 'inceleyici': […]}`.

    Kabul kaydına yazılan model buradan okunur; yönetici "hangi modelle çalıştı, doğrulanamadı" demek zorunda kalmaz."""
    found = {}
    try:
        for line in (Path(root) / '.roku-local/izleme/oturumlar.jsonl').read_text(encoding='utf-8').splitlines():
            try:
                row = json.loads(line)
            except ValueError:
                continue
            if isinstance(row, dict) and row.get('task') == task and row.get('model') and row.get('role'):
                models = found.setdefault(str(row['role']), [])
                if str(row['model']) not in models:
                    models.append(str(row['model']))
    except OSError:
        pass
    return found


def gate_records(root, head):
    """Bu commit için alınmış kapı kayıtları: komut başına son kayıt."""
    latest = {}
    folder = Path(root) / 'orchestration/testler'
    if folder.is_dir():
        for path in sorted(folder.glob('*.json')):
            try:
                record = json.loads(path.read_text(encoding='utf-8'))
            except (OSError, ValueError):
                continue
            if isinstance(record, dict) and record.get('gate') and not record.get('diagnostic') and head and isinstance(record.get('commit'), str) \
                    and len(record['commit']) >= 7 and head.startswith(record['commit']):
                key = record.get('command')
                if key not in latest or str(record.get('startedAt')) >= str(latest[key].get('startedAt')):
                    latest[key] = record
    return list(latest.values())


TRIVIAL = ('echo', 'printf', 'true', ':', 'cat', 'sleep', 'yes', 'print', 'cd', 'export', 'set')


def real_test(record):
    """Kayıt gerçek bir test koşusu mu? Çıktı basan ya da hiçbir şey yapmayan komut test saymaz.

    Komut parçalarına bakılır: `cd apps/web && npm test` testtir; `echo 'Ran 3 tests'` değildir.
    """
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import test_kaydi
    parts = [test_kaydi.strip_lead(part) for part in test_kaydi.split_shell(str(record.get('command') or ''))]
    working = [part for part in parts if part and Path(part.split()[0]).name not in TRIVIAL]
    if not working:
        return False
    if any(test_kaydi.DRY.search(' ' + part) or re.search(r'\s-h(?:\s|$)', part) for part in working):
        return False                                   # yardım, sürüm ya da yalnız listeleme: hiçbir test koşmaz
    if isinstance(record.get('counts'), dict):
        return bool(record['counts'].get('total'))     # sayı okunabiliyorsa en az bir test koşmuş olmalı
    return record.get('runner') not in (None, 'other') or any(test_kaydi.runner_of(part) for part in working)


def summary(root, task):
    """Birleşim sorusuna yazılan kanıt özeti: proje sahibi neyi onayladığını aynı ekranda görür."""
    root = Path(root)
    branch, workspace = branch_of(root, task)
    if not branch:
        return None
    head = git(root, 'rev-parse', 'refs/heads/' + branch)[1]
    lines, facts = [], {'commit': head, 'yama': ''}
    try:
        sys.path.insert(0, str(root / 'scripts/core'))
        from roku_project import measure_job, patch_id
        facts['yama'] = patch_id(root, 'refs/heads/' + branch)
        job = measure_job(root, workspace, own=task)
        lines.append(f"Değişiklik: {job['files']} dosya, {job['lines']} satır · ölçüm: {'küçük' if job['size'] == 'kucuk' else 'normal'}"
                     + (f" ({'; '.join(job['reasons'][:2])})" if job['reasons'] else ''))
        if job.get('sensitive'):
            lines.append('Hassas yol: ' + ', '.join(job['sensitive'][:5]))
    except Exception:
        lines.append('Değişiklik ölçülemedi.')
    records = gate_records(root, head)
    for record in records[:4]:
        counts = record.get('counts') if isinstance(record.get('counts'), dict) else None
        shown = f"{counts.get('passed', 0)} geçti, {counts.get('failed', 0) + counts.get('errors', 0)} düştü" if counts else 'sayı yok'
        lines.append(f"Kapı: {str(record.get('command'))[:70]} → {'geçti' if record.get('result') == 'passed' else 'DÜŞTÜ'} ({shown})"
                     + ('' if real_test(record) else ' · test koşusu değil'))
    if not records:
        lines.append('Kapı: EKSİK — bu commit için kapı kaydı yok.')
    elif not any(real_test(record) for record in records):
        lines.append('Kapı: EKSİK — kayıtların hiçbiri gerçek bir test koşusu değil.')
    people = reviewers(root, task, workspace, git(root, 'show', '-s', '--format=%aI', 'refs/heads/' + branch)[1])
    lines.append('Bağımsız inceleme oturumu: ' + (', '.join(people[:3]) if people else 'EKSİK — son commit\'ten sonra inceleme yok'))
    lines.append(f'Commit: {head[:9]} ({branch})')
    return dict(facts, text='\n'.join(lines))



def owner_key(root):
    """Proje sahibi panoya şifre koyduysa True: o zaman cevap ve mesaj ancak panonun imzasıyla geçerlidir."""
    try:
        return bool(json.loads((root / '.roku-local/izleme/uzak.json').read_text(encoding='utf-8')).get('password'))
    except (OSError, ValueError, AttributeError):
        return False


def verified(root, kind, record):
    """Kaydı çalışan panoya doğrulatır: True, False (imza tutmuyor) ya da None (pano kapalı ya da giriş yapılmamış).

    İmza anahtarı diskte durmaz; yalnız proje sahibi giriş yaptığında panonun belleğinde bulunur. Bu yüzden
    dosyaya elle eklenen ya da panonun yazma adresine şifresiz atılan kayıt doğrulanamaz.
    """
    import urllib.error
    import urllib.request
    try:
        port = json.loads((root / '.roku-local/izleme/sunucu.json').read_text(encoding='utf-8'))['port']
        body = json.dumps({'kind': kind, 'record': record}).encode('utf-8')
        request = urllib.request.Request(f'http://127.0.0.1:{int(port)}/api/dogrula', data=body, method='POST',
                                         headers={'Content-Type': 'application/json', 'Origin': f'http://127.0.0.1:{int(port)}'})
        with urllib.request.urlopen(request, timeout=3) as response:
            return json.loads(response.read()).get('ok')
    except (OSError, ValueError, KeyError, TypeError, urllib.error.URLError):
        return None


def answers(root, kind, ref):
    """Bu göreve (ya da plana) panodan verilmiş cevaplar, sırasıyla; bozuk satır atlanır."""
    found = []
    try:
        for line in (root / '.roku-local/izleme/cevaplar.jsonl').read_text(encoding='utf-8').splitlines():
            try:
                row = json.loads(line)
            except ValueError:
                continue
            if isinstance(row, dict) and row.get('kind') == kind and row.get('ref') == ref:
                found.append(row)
    except OSError:
        pass
    return found


def approval(root, kind, ref, wanted, commit=None, patch=None, digest=None):
    """Son cevap istenen cevap mı, (şifre konduysa) gerçekten panodan mı geldi, bu koda mı verildi? Eksikse nedeni.

    Onay, sorulduğu andaki commit'e ve değişikliğin yama kimliğine bağlıdır: sonradan kod değişirse geçersizdir
    (rebase yama kimliğini değiştirmez, o yüzden rebase onayı bozmaz)."""
    rows = answers(root, kind, ref)
    if not rows or rows[-1].get('choice') != wanted:
        return 'yok'
    last = rows[-1]
    if owner_key(root):
        if not last.get('sig'):
            return 'imzasiz'                           # şifre konmadan önce verilmiş cevap
        state = verified(root, 'cevap', last)
        if state is None:
            return 'dogrulanamadi'
        if not state:
            return 'sahte'
    if commit is not None and not ((last.get('commit') and last['commit'] == commit) or (last.get('yama') and patch and last['yama'] == patch)):
        return 'eski'
    if digest is not None and last.get('ozet') and last['ozet'] != digest:
        return 'eski'                                  # özeti olmayan onay önceki sürümde verilmiştir; geçerlidir
    return None


def plan_approval(root, identifier):
    """Plan proje sahibince panodan, şu anki içeriğiyle onaylanmış mı? Eksikse kısa neden."""
    sys.path.insert(0, str(Path(root) / 'scripts/izleme'))
    import planlar
    try:
        raw = (Path(root) / planlar.FOLDER / (identifier + '.html')).read_text(encoding='utf-8')
    except OSError:
        return 'Plan bulunamadı.'
    problem = approval(root, 'plan', identifier, 'Onayla', digest=planlar.digest(raw))
    return {None: None, 'yok': 'Bu plan panodan onaylanmamış. Onaya sun (`plan onaya-sun <kod>`) ve cevabı bekle.',
            'eski': 'Plan onaydan sonra değişmiş (kapsam, yaklaşım ya da iş kırılımı); değişen planı yeniden onaya sun.',
            'sahte': 'Kayıtlı plan onayı panonun imzasını taşımıyor; yeniden onaya sun.',
            'imzasiz': 'Plan, pano şifresi konmadan önce onaylanmış; şifreli panoda yeniden onaya sun (`plan onaya-sun <kod>`).',
            'dogrulanamadi': 'Plan onayı doğrulanamadı: pano kapalı ya da proje sahibi panoya giriş yapmamış.'}[problem]


def merge_approval(root):
    """Birleşim proje sahibinin panodaki onayını da bekler mi? Varsayılan hayır: kanıt tamsa birleşir, proje sahibi
    plan ve kapsam kararlarında sorulur. Proje isterse `.roku/project.json` içinde `"mergeApproval": true` yazar."""
    try:
        return json.loads((Path(root) / '.roku/project.json').read_text(encoding='utf-8')).get('mergeApproval') is True
    except (OSError, ValueError, AttributeError):
        return False


def evidence(root, branch, owner=True):
    """Lane birleşimi için eksik kanıtın açıklaması; eksik yoksa ya da dal bir lane değilse None.

    `owner=False` proje sahibinin onayını aramaz: onay sorusu açılmadan önce geri kalan kanıtın tam olduğu böyle sınanır."""
    root = Path(root)
    task, workspace = lane_of(root, branch)
    if not task:
        if lane_like(root, branch):
            return (f'`{branch}` bir lane dalı ama koordinasyon kaydında görevi yok; kanıt aranamıyor. Lane\'i görevine bağla: '
                    '`python3 scripts/coordination/coordinate.py claim --lane … --task <KOD> --workspace …`.')
        return None
    head = git(root, 'rev-parse', 'refs/heads/' + branch)[1]
    missing, small, patch = [], False, ''
    try:
        sys.path.insert(0, str(root / 'scripts/core'))
        from roku_project import find_task, measure_job, patch_id
        patch = patch_id(root, 'refs/heads/' + branch)
        _, meta, body = find_task(root, task)
        # Küçük olduğunu görev dosyası değil ölçüm söyler: kapı lane'i şimdi, kendisi ölçer. Dosyadaki boyut ve kabul
        # satırı beyandır; elle yazılması bir şey kazandırmaz. Ağacı silinmiş lane ölçülemez, küçük sayılmaz.
        if meta.get('size') == 'kucuk' and workspace:
            job = measure_job(root, workspace, own=task, untracked=False)
            small = job['size'] == 'kucuk'
            if not small:
                missing.append('küçük iş ölçümü artık küçük demiyor (' + '; '.join(job['reasons'][:3]) + '); iş normal yoldan geçer')
    except Exception:
        pass
    if not small and owner and merge_approval(root):
        problem = approval(root, 'birlesim', task, 'Birleştir', head, patch)
        ask = f'`soru ekle --id B-{task} --tur birlesim --bag {task} …`'
        if problem == 'yok':
            missing.append(f'proje sahibinin panodaki birleşim onayı ({ask})')
        elif problem == 'eski':
            missing.append(f'bu koda verilmiş birleşim onayı (onay başka bir commit için verilmiş ya da sonradan kod değişmiş; yeniden sor: {ask})')
        elif problem == 'dogrulanamadi':
            missing.append('doğrulanabilir birleşim onayı (pano kapalı ya da proje sahibi panoya giriş yapmamış; panoyu aç ve ondan giriş yapmasını iste)')
        elif problem == 'sahte':
            missing.append(f'panodan verilmiş birleşim onayı (kayıtlı cevap panonun imzasını taşımıyor; yeniden sor: {ask})')
        elif problem == 'imzasiz':
            missing.append(f'imzalı birleşim onayı (onay pano şifresi konmadan önce verilmiş; yeniden sor: {ask})')
    records = gate_records(root, head)
    plan = tier(root, 'refs/heads/' + branch)
    if plan is not None and plan['commands']:
        # Kademeli kapı: istenen her komutun bu commit için ya da aynı ürün ağacı için geçmiş bir kaydı olmalı.
        tree = product_tree(root, 'refs/heads/' + branch)
        reused = [r for r in reusable_records(root, tree) if not any(r.get('id') == x.get('id') for x in records)]
        lacking = [c for c in plan['commands'] if not any(_same(r.get('command'), c) and r.get('result') == 'passed' and not r.get('dirty')
                                                           for r in records + reused)]
        if lacking:
            missing.append(f"kademe {plan['level']} ({plan['name']}) kapısının istediği koşu: "
                           + '; '.join(f'`test_kaydi.py --kapi --amac "…" -- {c}`' for c in lacking)
                           + f" — neden: {' '.join(plan['reasons'])[:300]}")
        records = records + [r for r in reused if any(_same(r.get('command'), c) for c in plan['commands'])]
    bad = [r for r in records if r.get('result') != 'passed' or r.get('dirty')]
    if not records:
        missing.append(f'bu commit ({head[:9] or "?"}) için kapı kaydı (lane ağacında `test_kaydi.py --kapi --amac "…" -- <komut>`)')
    elif bad:
        missing.append('geçen ve temiz ağaçta alınmış kapı kaydı (düşen ya da kaydedilmemiş değişiklikle alınan: '
                       + ', '.join(str(r.get('id')) for r in bad[:3]) + ')')
    elif not any(real_test(r) for r in records):
        missing.append('gerçek bir test koşusu içeren kapı kaydı (kayıtlardaki komutların hiçbiri test saymıyor; kapı ürünün testlerini, '
                       'ürünün testi yoksa proje araçlarının testlerini çalıştırır)')
    if not small:
        places = [root] + ([Path(workspace)] if workspace else [])
        text = next(((p / 'orchestration/integration' / f'{task}.md').read_text(encoding='utf-8', errors='replace') for p in places
                     if (p / 'orchestration/integration' / f'{task}.md').is_file()), None)
        if text is None:
            missing.append(f'kabul kaydı (orchestration/integration/{task}.md)')
        elif 'MERGE-OK' not in text or re.search(r'^Bağımsız inceleyen.*<doldur>', text, re.M):
            missing.append(f'kabul kaydında bağımsız incelemenin kararı (orchestration/integration/{task}.md içinde inceleyen ve `MERGE-OK`)')
        if not reviewers(root, task, workspace, git(root, 'show', '-s', '--format=%aI', 'refs/heads/' + branch)[1]):
            # Yazan kendi işini kabul edemez: kararı yazan satır yetmez, ayrı bir inceleme oturumunun izi aranır.
            missing.append('bağımsız inceleme oturumu (oturum günlüğünde bu görevin son commit\'inden sonra çalışmış, yazandan ayrı bir inceleyici oturumu yok). Codex inceleyicisi lane '
                           f'içinde `ROKU_ROL=inceleyici` ile başlatılır; Claude `verifier` alt agent\'ından önce satırı açılır: '
                           f'`izleme.py calisan --worker inceleyici-{task.lower()} --ajan verifier --task {task} --model "<model>" --effort <effort> --step 2 --durum calisiyor`')
    if not missing:
        return None
    return (f'{task} birleşimi için eksik: ' + '; '.join(missing) + '. Bunlar tamamlanınca aynı komut çalışır. Kanıtsız birleşim '
            'yalnız proje sahibinin açık isteğiyle olur; yolu hook protokolünde yazar (orchestration/protocols/hooks.md).')


# Tam taramayı her zaman tetikleyen yollar: kimlik, yetki, ödeme, sır, veri taşıma, bağımlılık ve altyapı. Proje
# `gate.full` ile genişletir, daraltamaz.
FULL_SCAN = [
    "*auth*", "*login*", "*password*", "*parola*", "*permission*", "*yetki*", "*session*", "*oturum*", "*payment*", "*billing*", "*odeme*",
    "*.env*", "*secret*", "*credential*", "*.pem", "*.key",
    "*migration*", "*.sql", "*schema.prisma",
    "package.json", "*/package.json", "*lock.json", "*.lock", "*lock.yaml", "requirements*.txt", "*/requirements*.txt",
    "pyproject.toml", "*/pyproject.toml", "Cargo.toml", "*/Cargo.toml", "go.mod", "*/go.mod", "go.sum", "*/go.sum", "Gemfile*",
    ".github/*", "Dockerfile*", "*/Dockerfile*", "docker-compose*", "*.tf", "deploy/*", "infra/*", "vercel.json", "*/vercel.json",
]


def gate_map(root):
    """Projenin kapı haritası; tanımlı değilse None (kapı en az bir gerçek test ister)."""
    try:
        data = json.loads((Path(root) / '.roku/project.json').read_text(encoding='utf-8')).get('gate')
    except (OSError, ValueError, AttributeError):
        return None
    return data if isinstance(data, dict) and isinstance(data.get('modules'), dict) and data['modules'] else None


def gate_map_errors(data):
    """`validate` için kapı haritasının biçim hataları."""
    if data is None:
        return []
    if not isinstance(data, dict) or not isinstance(data.get('modules'), dict) or not data['modules']:
        return ['gate: en az bir modül içeren `modules` nesnesi gerekli.']
    errors = []
    if not isinstance(data.get('fullTest'), str) or not data['fullTest'].strip():
        errors.append('gate.fullTest: tam tarama komutu gerekli (riskli değişiklik ve haritada olmayan kod bununla geçer).')
    names = set(data['modules'])
    for name, module in data['modules'].items():
        if not isinstance(module, dict) or not isinstance(module.get('paths'), list) or not module['paths'] \
                or not all(isinstance(x, str) and x.strip('/') and '..' not in x.split('/') for x in module['paths']):
            errors.append(f'gate.modules.{name}: `paths` proje içi göreli yolların listesi olmalı.')
        if not isinstance(module.get('test') if isinstance(module, dict) else None, str) or not module['test'].strip():
            errors.append(f'gate.modules.{name}: `test` komutu gerekli.')
        deps = module.get('dependsOn', []) if isinstance(module, dict) else []
        if not isinstance(deps, list) or set(deps) - names:
            errors.append(f'gate.modules.{name}: `dependsOn` yalnız tanımlı modül adlarını içerir.')
    for key in ('full', 'shared'):
        if not isinstance(data.get(key, []), list) or not all(isinstance(x, str) and x.strip() for x in data.get(key, [])):
            errors.append(f'gate.{key}: yol deseni listesi olmalı.')
    if 'typecheck' in data and (not isinstance(data['typecheck'], str) or not data['typecheck'].strip()):
        errors.append('gate.typecheck: komut metni olmalı.')
    return errors


def _under(path, prefix):
    prefix = prefix.strip('/')
    return path == prefix or path.startswith(prefix + '/')


def changed_files(root, ref):
    """`main` ile ayrıldığı yerden bu yana `ref`'te değişen dosyalar; kayıt klasörleri sayılmaz."""
    base = git(root, 'merge-base', 'refs/heads/main', ref)[1]
    names = git(root, 'diff', '--name-only', '--no-renames', f'{base}..{ref}')[1].splitlines() if base else []
    records = ('orchestration/testler/', 'orchestration/briefs/', 'orchestration/runs/', 'orchestration/integration/', 'tasks/')
    return [n for n in names if n and not n.startswith(records)]


def product_tree(root, ref):
    """Ürün kodunun içerik özeti: ürün klasörleri ve kapı haritasındaki yollar. Aynı özet = aynı ürün kodu."""
    data = gate_map(root) or {}
    paths = list(product_dirs(root)) + [x for m in data.get('modules', {}).values() for x in m.get('paths', [])] + list(data.get('shared', []))
    paths = sorted({x.strip('/') for x in paths if isinstance(x, str) and x.strip('/')})
    code, listing = git(root, 'ls-tree', '-r', ref, '--', *paths)
    return hashlib.sha256(listing.encode()).hexdigest()[:20] if code == 0 else None


def tier(root, ref):
    """Kapının genişliği: değişen dosyaların ölçümü. Harita yoksa None.

    Dönen `commands` kapının koşması gereken komutlardır; boşsa ürün kodu değişmemiştir (proje araçlarının testi yeter)."""
    data = gate_map(root)
    if data is None:
        return None
    files = changed_files(root, ref)
    modules = data['modules']
    owned = {}
    for path in files:
        best = max(((name, prefix) for name, m in modules.items() for prefix in m['paths'] if _under(path, prefix)),
                   key=lambda x: len(x[1].strip('/')), default=None)
        if best:
            owned[path] = best[0]
    triggers = FULL_SCAN + list(data.get('full', []))
    product = [f for f in files if f in owned or any(_under(f, d) for d in product_dirs(root))
               or any(_under(f, s) for s in data.get('shared', [])) or any(fnmatchcase(f.lower(), t.lower()) for t in triggers)]
    reasons = []
    risky = sorted({f for f in product for t in triggers if fnmatchcase(f.lower(), t.lower())})
    if risky:
        reasons.append('Riskli yola dokunuldu (kimlik, yetki, veri taşıma, bağımlılık ya da altyapı): ' + ', '.join(risky[:6]))
    shared_paths = [f for f in product if f not in owned and any(_under(f, s) for s in data.get('shared', []))]
    unknown = [f for f in product if f not in owned and f not in shared_paths and f not in risky]
    if unknown:
        reasons.append('Kapı haritasında modülü olmayan ürün kodu: ' + ', '.join(unknown[:6]))
    touched = sorted(set(owned.values()))
    if reasons:
        commands = [data['fullTest']] + ([data['typecheck']] if data.get('typecheck') else [])
        return {'level': 3, 'name': 'tam tarama', 'reasons': reasons, 'modules': touched, 'commands': commands, 'files': len(files)}
    if not product:
        return {'level': 0, 'name': 'ürün değişmedi', 'reasons': ['Ürün kodu değişmedi.'], 'modules': [], 'commands': [], 'files': len(files)}
    dependents = {name: {other for other, m in modules.items() if name in m.get('dependsOn', [])} for name in modules}
    common = [name for name in touched if dependents[name]]
    if common or shared_paths:
        wanted, queue = set(touched), list(touched)
        if shared_paths:
            wanted = set(modules)                 # ortak yolun bağımlısı bilinmez: bütün modüller
        while queue:
            for other in dependents[queue.pop()]:
                if other not in wanted:
                    wanted.add(other)
                    queue.append(other)
        why = ('Ortak modüle dokunuldu: ' + ', '.join(common)) if common else ('Ortak yola dokunuldu: ' + ', '.join(shared_paths[:6]))
        commands = [modules[n]['test'] for n in sorted(wanted)] + ([data['typecheck']] if data.get('typecheck') else [])
        return {'level': 2, 'name': 'ortak parça', 'reasons': [why], 'modules': sorted(wanted), 'commands': list(dict.fromkeys(commands)), 'files': len(files)}
    commands = list(dict.fromkeys(modules[n]['test'] for n in touched))
    return {'level': 1, 'name': 'tek modül' if len(touched) == 1 else 'birkaç modül', 'reasons': ['Yalnız modül içi değişiklik: ' + ', '.join(touched)],
            'modules': touched, 'commands': commands, 'files': len(files)}


def _same(a, b):
    return ' '.join(str(a or '').split()) == ' '.join(str(b or '').split())


def reusable_records(root, tree):
    """Aynı ürün ağacı için alınmış, geçmiş ve temiz kapı kayıtları: o kod zaten sınandı, yeniden koşulmaz."""
    found = []
    folder = Path(root) / 'orchestration/testler'
    if tree and folder.is_dir():
        for path in sorted(folder.glob('*.json')):
            try:
                record = json.loads(path.read_text(encoding='utf-8'))
            except (OSError, ValueError):
                continue
            if isinstance(record, dict) and record.get('gate') and not record.get('diagnostic') and record.get('productTree') == tree \
                    and record.get('result') == 'passed' and not record.get('dirty'):
                found.append(record)
    return found


PRODUCT = ('apps', 'design', 'marketing', 'research')


def product_dirs(root):
    """Ürünün yaşadığı klasörler. Projede başka bir yerde de ürün varsa `.roku/project.json` içinde `productPaths` ile eklenir."""
    try:
        extra = json.loads((Path(root) / '.roku/project.json').read_text(encoding='utf-8')).get('productPaths') or []
    except (OSError, ValueError, AttributeError):
        extra = []
    clean = [str(p).strip('/') for p in extra if isinstance(p, str) and re.fullmatch(r'[A-Za-z0-9._-]+(?:/[A-Za-z0-9._-]+)*', str(p).strip('/'))]
    return tuple(dict.fromkeys(PRODUCT + tuple(clean)))


def fetched_mains(root):
    """Gerçekten uzak depodan çekilmiş `main` uçları: ref'in son hareketi fetch/pull/clone olmalı; elle yazılmış uzak ref sayılmaz."""
    found = []
    for row in git(root, 'for-each-ref', '--format=%(refname) %(objectname)', 'refs/remotes/*/main')[1].splitlines():
        ref, commit = row.rsplit(' ', 1)
        if git(root, 'reflog', 'show', '--format=%gs', '-1', ref)[1].startswith(('fetch', 'pull', 'clone', 'update by push')):
            found.append(commit)
    return found


def current_main(root, old):
    """`reference-transaction` eski değeri vermediyse (`update-ref`) ref'in şu anki yeri."""
    if set(old) <= {'0'}:
        known, old = git(root, 'rev-parse', '--verify', '-q', 'refs/heads/main')
        return old if known == 0 and old else None
    return old


def stray(root, old, new, branches):
    """`main`'e lane dışından giren ürün değişikliği; yoksa None.

    Ürün `main`'e yalnız kanıtlı bir lane ile girer. Dalın adı ya da nerede açıldığı fark etmez: bakılan şey, `main`'e
    giren değişikliğin ürün klasörlerine dokunup dokunmadığı ve o dosyaların içeri giren bir lane'e ait olup olmadığıdır.
    """
    old = current_main(root, old)
    if not old or set(new) <= {'0'} or not git(root, 'rev-list', '-1', f'{old}..{new}')[1]:
        return None
    if any(git(root, 'merge-base', '--is-ancestor', new, remote)[0] == 0 for remote in fetched_mains(root)):
        return None                                    # uzak depodaki `main` buraya çekiliyor; kapı orada geçilmiştir
    changed = {}
    for row in git(root, 'diff', '--no-renames', '--numstat', old, new, '--', *product_dirs(root))[1].splitlines():
        added, deleted, path = (row.split('\t', 2) + ['', ''])[:3]
        changed[path] = (int(added) if added.isdigit() else 999) + (int(deleted) if deleted.isdigit() else 999)
    for branch in branches:
        tip = git(root, 'rev-parse', 'refs/heads/' + branch)[1]
        base = git(root, 'merge-base', old, tip)[1]
        for path in git(root, 'diff', '--no-renames', '--name-only', base, tip)[1].splitlines():
            changed.pop(path, None)
    try:  # şablonun yönettiği dosyalar (çekirdek ve indeksler) ürün değildir: şablon güncellemesi lane gerektirmez
        manifest = json.loads((Path(root) / '.roku/cekirdek.json').read_text(encoding='utf-8'))
        for path in list(manifest.get('files') or {}) + list(manifest.get('projectFiles') or []):
            changed.pop(path, None)
    except (OSError, ValueError, AttributeError):
        pass
    if not changed or (len(changed) == 1 and sum(changed.values()) <= 2):
        return None                                    # tek satırlık yapılandırma ya da yazım düzeltmesi yöneticinin istisnasıdır
    shown = ', '.join(sorted(changed)[:5]) + (f' (+{len(changed) - 5})' if len(changed) > 5 else '')
    return (f'Ürün değişikliği `main`\'e yalnız kanıtlı bir lane ile girer; bu değişiklik bir lane\'e ait değil: {shown}. İşi bir lane '
            'ağacında yap (`git worktree add .worktrees/lane-<kod> -b lane/<kod> main`, `claim`), kanıtını tamamla ve onu birleştir. '
            f'Proje sahibi açıkça istediyse (ör. var olan kodun içeri alınması) komutun başına `{OVERRIDE}=sahip-istedi` yaz.')


def patch_ids(root, span):
    """Aralıktaki (birleşim olmayan) commit'lerin yama kimlikleri: {commit: kimlik}."""
    log = subprocess.run(['git', '-C', str(root), 'log', '--no-merges', '--no-renames', '-p', '--format=commit %H', span], capture_output=True).stdout
    out = git(root, 'patch-id', '--stable', data=log)[1]
    return {row.split()[1]: row.split()[0] for row in out.splitlines() if len(row.split()) == 2}


def entering(root, old, new):
    """`main` `old`'dan `new`'e giderken işi içeri giren lane dalları: birleşim, hızlı ileri sarma, taşınan ya da ezilen commit.

    Yalnız `main`'e **yeni giren** commit'lere bakılır; maliyet geçmişin uzunluğuna değil o commit'lere bağlıdır.
    """
    code, listing = git(root, 'for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/heads/')
    found = []
    if set(old) <= {'0'}:
        # Eski değer verilmemiş (ör. `update-ref`): hook çalışırken ref henüz eski yerindedir.
        known, old = git(root, 'rev-parse', '--verify', '-q', 'refs/heads/main')
        if known != 0 or not old:
            return found
    if code != 0 or set(new) <= {'0'}:
        return found
    added = set(git(root, 'rev-list', f'{old}..{new}')[1].split())
    if not added:
        return found                                   # `main` geri gitti ya da yerinde: içeri giren bir şey yok
    lanes = [(branch, tip) for branch, tip in (line.rsplit(' ', 1) for line in listing.splitlines())
             if branch != 'main' and (lane_like(root, branch) or lane_of(root, branch)[0])]
    # Birleşim başka yerde yapıldıysa (PR) `git pull` onu yalnız buraya getirir. Bunu yalnız gerçekten uzak depodan
    # çekilmiş bir `main` gösterir: ref'in son hareketi fetch/pull/clone olmalı. Elle yazılmış bir uzak ref
    # (`git update-ref refs/remotes/x/main …`) bu istisnayı açmaz.
    elsewhere = fetched_mains(root)
    added_ids = squashed = None
    for branch, tip in lanes:
        inside = lambda commit, tip=tip: git(root, 'merge-base', '--is-ancestor', tip, commit)[0] == 0
        if inside(old):
            continue                                   # zaten birleşmiş
        if any(inside(remote) for remote in elsewhere):
            continue                                   # birleşim başka yerde yapılmış (PR); `git pull` onu yalnız buraya getiriyor
        base = git(root, 'merge-base', old, tip)[1]
        own = set(git(root, 'rev-list', f'{base}..{tip}')[1].split())
        for other, below in lanes:                     # başka bir lane'in üstüne kurulmuşsa onun commit'leri bu lane'in değildir
            if below != tip and git(root, 'merge-base', '--is-ancestor', below, tip)[0] == 0:
                own -= set(git(root, 'rev-list', f'{base}..{below}')[1].split())
        if not own:
            continue
        if own & added:
            found.append(branch)                       # birleşim ya da (lane'in ara commit'ine de olsa) hızlı ileri sarma
            continue
        if added_ids is None:
            added_ids = set(patch_ids(root, f'{old}..{new}').values())
        if added_ids & {value for commit, value in patch_ids(root, f'{base}..{tip}').items() if commit in own}:
            found.append(branch)                       # commit'lerin biri ya da hepsi taşınmış (cherry-pick, rebase)
            continue
        if squashed is None:
            squashed = git(root, 'patch-id', '--stable', data=subprocess.run(
                ['git', '-C', str(root), 'diff', '--no-renames', f'{old}..{new}'], capture_output=True).stdout)[1].split()[:1]
        whole = git(root, 'patch-id', '--stable', data=subprocess.run(
            ['git', '-C', str(root), 'diff', '--no-renames', f'{base}..{tip}'], capture_output=True).stdout)[1].split()[:1]
        if squashed and squashed == whole:
            found.append(branch)                       # bütün iş tek commit'e ezilmiş (`merge --squash`)
    return found


def undo_hint(root, how):
    """Engelden sonra depo hangi durumda kaldıysa onun geri alma komutu."""
    code, folder = git(os.getcwd(), 'rev-parse', '--path-format=absolute', '--git-dir')
    folder = Path(folder) if code == 0 and folder else Path(root) / '.git'
    if (folder / 'rebase-merge').exists() or (folder / 'rebase-apply').exists():
        return 'Yarım kalan işlemi geri al: `git rebase --abort`.\n'
    if (folder / 'CHERRY_PICK_HEAD').exists():
        return 'Yarım kalan işlemi geri al: `git cherry-pick --abort`.\n'
    if how == 'merge' or (folder / 'MERGE_HEAD').exists():
        return 'Yarım kalan birleşimi geri al: `git merge --abort`.\n'
    return 'Çalışma ağacı değiştiyse geri al: `git reset --merge`.\n'


def decide(root, branches, how, extra=()):
    """Hook'un kararı: çıkış kodu. Kapı bilerek geçildiyse panoya olay yazılır."""
    reasons = [reason for reason in (evidence(root, branch) for branch in branches) if reason] + [r for r in extra if r]
    if not reasons:
        return 0
    if os.environ.get(OVERRIDE, '').strip() == 'sahip-istedi':
        try:
            subprocess.run([sys.executable, str(root / 'scripts/izleme/izleme.py'), 'olay',
                            'Birleşim kapısı atlandı (' + (', '.join(branches) or 'lane dışı ürün değişikliği') + '): yönetici "sahip sohbette istedi" diyerek birleştirdi'],
                           cwd=str(root), capture_output=True, timeout=20, env=dict(os.environ, ROKU_IZLEME_SUNUCU='kapali'))
        except (OSError, subprocess.SubprocessError):
            pass
        return 0
    sys.stderr.write('\n[Roku Project] Birleşim kapısı: ' + '\n'.join(reasons) + '\n'
                     + undo_hint(root, how))
    return 1


def install(root):
    """Git hook'larını yazar. Başkasına ait aynı adlı hook'un üzerine yazmaz; durumu döndürür."""
    root = Path(root)
    code, folder = git(root, 'rev-parse', '--path-format=absolute', '--git-path', 'hooks')
    if code != 0 or not folder:
        return {'ok': False, 'neden': 'Git deposu değil'}
    folder, written, foreign = Path(folder), [], []
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import konum
    if not git(root, 'config', '--get', 'roku.stateDir')[1]:
        git(root, 'config', 'roku.stateDir', str(konum.wanted().resolve()))   # bir kez yazılır; sonradan ortam değişkeniyle değişmez
    folder.mkdir(parents=True, exist_ok=True)
    for name, body in HOOKS.items():
        path, text = folder / name, HEAD + body
        try:
            current = path.read_text(encoding='utf-8')
        except (OSError, UnicodeDecodeError):
            current = None
        if current is not None and MARK not in current:
            foreign.append(name)        # projenin kendi hook'u var: dokunulmaz, kapı yalnız erken uyarıyla çalışır
            continue
        if current != text or not os.access(path, os.X_OK):
            path.write_text(text, encoding='utf-8')
            path.chmod(0o755)
            written.append(name)
    return {'ok': not foreign, 'yazilan': written, 'baskasinin': foreign, 'klasor': str(folder)}


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    command = argv[0] if argv else ''
    # Git, hook'u çalıştırırken kendi deposunu ve dizinini ortamla bildirir; bunlar kalırsa lane ağacında çalıştırılan
    # `git` komutları yanlış dizine bakar (ör. küçük iş ölçümü lane'i kirli görür).
    for name in ('GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE', 'GIT_PREFIX', 'GIT_COMMON_DIR'):
        os.environ.pop(name, None)
    try:
        root = main_root(os.getcwd())
        if root is None or not (root / '.roku/project.json').is_file():
            return 0
        if command == 'kur':
            print(json.dumps(install(root), ensure_ascii=False))
            return 0
        if command == 'denetle' and len(argv) > 1:
            reason = evidence(root, argv[1])
            print(reason or 'eksik yok')
            ran = sessions(root, lane_of(root, argv[1])[0])
            if ran:
                print('Oturum günlüğündeki modeller: ' + '; '.join(f"{role}: {', '.join(models)}" for role, models in sorted(ran.items())))
            return 1 if reason else 0
        if command == 'kademe' and len(argv) > 1:
            ref = argv[1] if argv[1].startswith('refs/') else 'refs/heads/' + argv[1]
            plan = tier(root, ref)
            if plan is None:
                print(json.dumps({'kademe': None, 'neden': 'Kapı haritası yok (`.roku/project.json` → `gate`); kapı en az bir gerçek test ister.'},
                                 ensure_ascii=False, indent=2))
            else:
                print(json.dumps(dict(plan, urunAgaci=product_tree(root, ref)), ensure_ascii=False, indent=2))
            return 0
        if command == 'merge':
            code, common = git(os.getcwd(), 'rev-parse', '--path-format=absolute', '--git-dir')
            if git(os.getcwd(), 'symbolic-ref', '--short', '-q', 'HEAD')[1] != 'main':
                return 0
            # Git birleştirilen commit'leri ortamda bildirir (GITHEAD_<sha>); birleşim yarıda durduysa MERGE_HEAD'de de yazar.
            heads = [key[8:] for key in os.environ if key.startswith('GITHEAD_')]
            try:
                heads += (Path(common) / 'MERGE_HEAD').read_text(encoding='utf-8').split()
            except OSError:
                pass
            names = {tip: name for name, tip in (line.rsplit(' ', 1) for line in git(
                root, 'for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/heads/')[1].splitlines())}
            return decide(root, [names[h] for h in heads if h in names and names[h] != 'main'], 'merge')
        if command == 'ref':
            for line in sys.stdin.read().splitlines():
                parts = line.split()
                if len(parts) == 3 and parts[2] == 'refs/heads/main':
                    branches = entering(root, parts[0], parts[1])
                    return decide(root, branches, 'ref', [stray(root, parts[0], parts[1], branches)])
        return 0
    except Exception as error:  # kapının kendi hatası işi durdurmaz; kaydedilir ve panoda görünür
        try:
            sys.path.insert(0, str(Path(__file__).resolve().parent))
            import hook
            hook.fault(main_root(os.getcwd()), 'birleşim kapısı', error)
        except Exception:
            pass
        return 0


if __name__ == '__main__':
    sys.exit(main())
