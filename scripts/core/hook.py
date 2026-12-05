#!/usr/bin/env python3
"""Claude Code ve Codex hook'larının tek giriş noktası.

Araç bu betiği olay anında kendisi çalıştırır; model karar vermez ve betik çalışırken token
harcanmaz. Bağlama yalnız buradan yazılan kısa metin eklenir. Kural: betikteki bir hata işi
durdurmaz (sessizce çıkar); yalnız güvenlik engeli bilerek durdurur.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import re
import shlex
import sqlite3
import sys

LIMIT = 2400  # bağlama eklenen metnin üst sınırı; hook'un kendisi token yemesin
PLAN_WORDS = re.compile(r'\bplan(?:ı|i|ini|ını)?\s+(?:oluştur|olustur|çıkar|cikar|hazırla|hazirla|yaz|yap)|\bplanla(?:yalım|yalim|)\b', re.I)
# Yaygın sır dosyası adları. Bu liste bir hatırlatmadır, sızıntı koruması değildir: kararlı bir süreç dosyayı başka yoldan okur.
SECRET = re.compile(r'(?:^\.env(?:\..+)?$|^\.envrc$|\.pem$|\.p12$|\.pfx$|^id_(?:rsa|dsa|ecdsa|ed25519)$|^\.netrc$|^\.npmrc$'
                    r'|^credentials(?:\.(?:json|csv|ini|ya?ml|txt|xml))?$|^secrets?\.(?:json|ya?ml|toml|env)$|^service[-_]?account.*\.json$'
                    r'|(?:^|[-_.])(?:private|priv|server|client|ssl|tls|signing|secret|jwt|apns|auth)[-_.\w]*\.key$|^[\w-]*key\.key$)', re.I)
SAFE_ENV = re.compile(r'^\.env(?:\..+)?\.(?:example|sample|template|dist)$|^(?:ca|cacert|cert|certificate|chain|fullchain|public|pub|root|intermediate|bundle)[\w.-]*\.pem$', re.I)   # örnek ortam dosyaları ve açık sertifikalar
READERS = {'cat', 'less', 'more', 'head', 'tail', 'bat', 'nl', 'strings', 'xxd', 'od', 'hexdump', 'grep', 'rg', 'awk',
           'sed', 'cut', 'sort', 'base64', 'cp', 'install', 'open', 'pbcopy', 'diff', 'egrep', 'fgrep', 'jq', 'yq', 'dd'}
# Brief'ten karta alınan satırların başlangıçları; kısa brief'in alan adlarını da kapsar ("İzinli yollar (en çok 5 dosya):", "Test:").
BRIEF_LINES = ('Görev:', 'Amaç / kapsam', 'İzinli yollar', 'Yasak yollar:', 'Korunan alanlar:', 'Testler:', 'Test:', 'Ne değişecek:',
               'Kabul ölçütü:', 'Teslim:')


# ---- Konum ve rol -------------------------------------------------------------------------

def find_root(cwd):
    """Projenin ana kökü ve varsa içinde bulunulan lane ağacı."""
    here = Path(cwd).resolve()
    for folder in (here, *here.parents):
        if (folder / '.roku/project.json').is_file():
            if folder.parent.name == '.worktrees' and (folder.parent.parent / '.roku/project.json').is_file():
                return folder.parent.parent, folder
            return folder, None
    return None, None


def lane_rows(root):
    try:
        project = json.loads((root / '.roku/project.json').read_text(encoding='utf-8'))['localProjectId']
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import konum
        base = konum.state_base(root)
        path = base / str(project) / 'coordination.sqlite3'
        if not path.is_file():
            return []
        db = sqlite3.connect(f'file:{path}?mode=ro', uri=True, timeout=2)
        db.row_factory = sqlite3.Row
        try:
            return [dict(row) for row in db.execute("SELECT * FROM lanes WHERE state != 'released'")]
        finally:
            db.close()
    except (OSError, ValueError, KeyError, sqlite3.Error):
        return []


def lane_of(root, tree):
    for row in lane_rows(root):
        if Path(row['workspace']).resolve() == tree:
            return row
    return None


def brief_of(root, tree, task):
    """Göreve bağlı brief: önce lane ağacındaki, yoksa ana kökteki kopya."""
    if not task:
        return None
    for base in (tree, root):
        folder = base / 'orchestration/briefs'
        if not folder.is_dir():
            continue
        for path in sorted(folder.glob('*.md'), key=lambda p: p.stat().st_mtime, reverse=True):
            if path.name == 'README.md' or path.is_symlink():
                continue
            text = path.read_text(encoding='utf-8', errors='replace')
            if f'tasks/{task}.md)' in text or re.search(rf'^Görev:\s*{re.escape(task)}\b', text, re.M):
                return path, text
    return None


def board_store(root):
    """Pano deposu. Modül dosya yolundan yüklenir; aynı adı taşıyan başka bir paketle karışmaz."""
    import importlib.util
    folder = root / 'scripts/izleme'
    sys.path[:0] = [str(folder), str(root / 'scripts/coordination'), str(root / 'scripts/core')]
    spec = importlib.util.spec_from_file_location('roku_izleme', folder / 'izleme.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.Store(root)


# ---- Durum kartları -----------------------------------------------------------------------

def worker_card(root, tree, compact):
    lane = lane_of(root, tree)
    reviewing = os.environ.get('ROKU_ROL', '').strip().lower() in ('inceleyici', 'hakem')
    lines = [f"Rolün: {'inceleyici (salt okunur; dosya değiştirme, commit atma)' if reviewing else 'worker'}. Çalışma ağacın: .worktrees/{tree.name}."]
    if compact:
        lines.append('Bağlam sıkıştırıldı. Aşağıdaki brief özeti geçerlidir; kapsam dışına çıkma, bitmiş adımı yeniden yapma.')
    found = brief_of(root, tree, lane['task'] if lane else None)
    if lane:
        lines.append(f"Lane: {lane['id']} · görev: {lane['task']} · sahiplendiğin yollar: {', '.join(json.loads(lane['scopes']))}")
    if found:
        path, text = found
        # Brief lane ağacında yoksa (yönetici ana kökte yazdı, henüz commit'lemedi) ana kökteki tam yol verilir.
        shown = path.relative_to(tree) if path.is_relative_to(tree) else path
        lines.append(f'Brief: {shown} (tamamı için bu dosyayı oku). Özet:')
        keep = False
        for line in text.splitlines():
            if line.startswith(BRIEF_LINES):
                lines.append(line[:400])
                keep = False
            elif line.startswith('Kabul ölçütleri'):
                lines.append(line)
                keep = True
            elif keep and line.startswith('- '):
                lines.append(line[:300])
            else:
                keep = False
    else:
        lines.append('Bu ağaca bağlı brief bulunamadı; yöneticinin verdiği brief geçerlidir.')
    if reviewing:
        lines.append('Testi doğrudan çalıştır (ör. `python3 -m unittest …`); kayıt aracını kullanma, o dosya yazar. '
                     'Sonucu raporuna yaz; kanıt sayılan kayıt yöneticinin kapısında alınır.')
    else:
        lines.append('Testi şöyle çalıştır: python3 scripts/core/test_kaydi.py --amac "neyi kanıtlıyor" -- <komut>. '
                     'Kayıt orchestration/testler/ altında oluşur; teslim commit\'ine ekle.')
    lines.append('Sabit kurallar: push yok, reset --hard yok, sır dosyası okunmaz, alt ajan başlatılmaz. '
                 'Soruyu yöneticiye bildir; proje sahibine doğrudan sorma. Teslim tek commit\'tir; rapor brief\'in istediği kadardır.')
    return lines


def manager_card(root, source):
    lines = ['Rolün: yönetici. Ürünü yazmazsın; yazan kendi işini incelemez. Soru yalnız panodan ve şıklı sorulur (en az iki seçenek ve önerin). '
             'Büyük iş plansız başlamaz.']
    lines.append('Testler `python3 scripts/core/test_kaydi.py --amac "…" -- <komut>` ile çalıştırılır; sonuçlar panoda görünür.')
    lines.append('İş küçükse (en çok 5 dosya, 150 satır, hassas alan yok) kısa yolu kullan: görev `--size kucuk`, kısa brief, '
                 'teslimde `roku_project.py boyut --lane <ağaç> --task <KOD>`; ayrıntı orchestration/roles/manager.md.')
    try:
        enabled = json.loads((root / '.roku/project.json').read_text(encoding='utf-8')).get('modules')
        names = {'marketing': 'marketing', 'research': 'araştırma', 'assets': 'görsel hattı'}
        closed = [label for key, label in names.items() if isinstance(enabled, list) and key not in enabled]
        if closed:
            lines.append('Bu projede kapalı modüller: ' + ', '.join(closed) + '. Bu türden bir iş istenirse başlamadan önce '
                         'proje sahibine modülün açılmasını sor; dosyaları ve rolleri projede yok.')
    except (OSError, ValueError):
        pass
    try:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import kapi
        if not kapi.owner_key(root):
            lines.append('Onay kanalı şifresiz: onaylar imzasızdır ve bu makinedeki her süreç onları üretebilir. Proje sahibinden '
                         'ayrı bir terminal penceresinde (bu oturumun içinden değil) `python3 scripts/izleme/izleme.py sifre` çalıştırmasını iste; şifreyi sen belirlemez ve görmezsin.')
    except Exception:
        pass
    if source == 'compact':
        lines.append('Bağlam sıkıştırıldı: AGENTS.md, RULES.md ve decisions/README.md dosyalarını yeniden oku, '
                     'sonra aşağıdaki açık işlerden devam et.')
    sys.path[:0] = [str(root / 'scripts/izleme'), str(root / 'scripts/coordination'), str(root / 'scripts/core')]
    try:
        import planlar
        open_plans = [p for p in planlar.list_plans(root) if p['status'] in ('taslak', 'onay-bekliyor', 'onayli', 'uygulaniyor')]
        for plan in open_plans[:4]:
            lines.append(f"Açık plan: {plan['id']} ({plan['status']}) — {plan['title']}")
    except Exception:
        pass
    for lane in lane_rows(root)[:4]:
        lines.append(f"Açık lane: {lane['id']} · görev {lane['task']} · {Path(lane['workspace']).name}")
    try:
        questions = board_store(root).get_questions()['questions']
        waiting = [q for q in questions if q['status'] == 'open']
        unread = [q for q in questions if q['status'] == 'answered' and not q.get('delivered')]
        if unread:
            lines.append(f'{len(unread)} soru cevaplandı ama okunmadı: `python3 scripts/izleme/izleme.py cevaplar --yeni`.')
        if waiting:
            lines.append(f'{len(waiting)} soru cevap bekliyor; beklemeyi arka planda başlat: '
                         '`python3 scripts/izleme/izleme.py cevaplar --bekle`.')
    except Exception:
        pass
    try:
        import contributions
        state = contributions.status(root)
        if state['waiting'] and state['connection'] not in ('bagsiz', 'kapali'):  # RokuOS'suz kişiye her oturumda hatırlatılmaz
            lines.append(f"RokuOS aktarımı: {state['waiting']} görev bekliyor ({state['connection']}). "
                         'Bağlantı varsa senkron protokolüyle aktar; yoksa söyle ve devam et.')
        lines.append(f"Bu makinedeki kişi: {state['contributor']}.")
        try:
            import rokuos_cek
            pull = rokuos_cek.due(root, remind=True)
            if pull:
                lines.append(pull)
        except Exception as error:
            fault(root, 'RokuOS çekme', error)
        try:
            import calisma
            note = calisma.arrive(root)
            if note:
                lines.append(note)
        except Exception as error:
            fault(root, 'çalışma oturumu', error)
    except Exception:
        if not (root / '.roku-local/active.json').is_file():
            lines.append('Bu makinede katılım yapılmamış: kimliği proje sahibine sor ve `contributions.py onboard` çalıştır.')
    if source != 'compact':
        try:
            import worktrees
            rows = worktrees.inspect(root)
            stuck = [r['name'] for r in rows if r['state'] == 'karar-bekliyor']
            if any(r['state'] == 'silinecek' for r in rows):
                lines.append('Silinebilecek eski çalışma ağacı var: `python3 scripts/coordination/worktrees.py temizle`.')
            if stuck:
                lines.append('Kirli ve eski çalışma ağacı (kendiliğinden silinmez, proje sahibine sor): ' + ', '.join(stuck[:5]))
        except Exception:
            pass
    return lines


def card(root, tree, source):
    return worker_card(root, tree, source == 'compact') if tree else manager_card(root, source)


# ---- Güvenlik engeli ----------------------------------------------------------------------

OWNER_CHANNEL = ('Proje sahibinin panodaki cevabı ve mesajı yalnız onundur: agent panonun yazma adresine istek atmaz, panoyu '
                 'tarayıcı aracıyla açmaz ve pano kayıtlarına (.roku-local/izleme) doğrudan dokunmaz. Durumu '
                 '`python3 scripts/izleme/izleme.py …` komutlarıyla oku; cevabı `cevaplar --bekle` ile bekle.')
BOARD_DIR = re.compile(r'\.roku-local/+(?:\./+)*izleme(?![\w.-])', re.I)
LOCAL_HOST = r'(?:127(?:\.\d+){1,3}|0\.0\.0\.0|localhost|\[::1?\])'
BOARD_POST = re.compile(LOCAL_HOST + r':(\d+)/+(?:\./+)*api/+(?:\./+)*(?:cevaplar|mesajlar|yukle|dosya-bul|giris|cikis)\b', re.I)
POSTING = re.compile(r'''(?:-X\s*=?\s*["']?POST|--request|--data\b|--data-|--json\b|\s-d\b|\s-F\b|--form\b|\bPOST\b|\.post\(|urlopen|method)''')
BOARD_CALL = re.compile(r'\.\s*(?:answer|add_message|set_password)\s*\(')
MESSAGE_ARG = re.compile(r'''(\s(?:-m|--message|-F|--file)(?:\s+|=))("(?:[^"\\]|\\.)*"|'[^']*')''')
FILE_TOOLS = ('Write', 'Edit', 'MultiEdit', 'NotebookEdit')
PATCH_PATH = re.compile(r'^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$', re.M)   # Codex `apply_patch` başlıkları
PATTERN_FIRST = ('grep', 'rg', 'awk', 'sed', 'egrep', 'fgrep')   # ilk konumsal argümanı dosya değil desendir
BOARD_READERS = ('ls', 'test', 'stat', 'du', '[', 'wc')
SECRET_SAMPLES = ('.env', '.env.local', '.env.production', 'id_rsa', 'id_ed25519', 'server.pem', 'server.key', 'cert.p12',
                  'cert.pfx', '.netrc', '.npmrc', 'credentials', 'credentials.json')
SHELLS = re.compile(r'''\b(?:(?:ba|z|da|k)?sh|eval)\s+(?:-[A-Za-z]+\s+)*(?:-[A-Za-z]*c\s+)?(?:"((?:[^"\\]|\\.)*)"|'([^']*)')''')
SUBSTITUTION = re.compile(r'\$\(([^()]*(?:\([^()]*\)[^()]*)*)\)|`([^`]*)`')
KEYWORDS = ('sudo', 'env', 'command', 'time', 'nohup', 'exec', 'if', 'then', 'do', 'else', 'elif', 'while', 'until', '!', '{', '(')


def secret_name(token):
    token = str(token or '').strip('"\'')
    if '\x00' in token:
        return False
    path = Path(token)
    name = path.name
    if name.lower().endswith('.key') and {p.lower() for p in path.parts[:-1]} & {'locales', 'locale', 'i18n', 'lang', 'translations'}:
        return False  # çeviri dosyası
    if bool(SECRET.search(name)) and not SAFE_ENV.match(name):
        return True
    if any(mark in name for mark in '*?[') and len(re.sub(r'[*?\[\]]', '', name)) >= 3:
        # Yıldızlı ad: bilinen sır dosyalarından birini yakalayabiliyorsa o da sır okumadır (`.env*`, `*.pem`).
        from fnmatch import fnmatchcase
        return any(fnmatchcase(sample, name) for sample in SECRET_SAMPLES) and not SAFE_ENV.match(name)
    return False


def segments(command):
    """Kabuk komutunu alt komutlara böler; tırnak içi ve heredoc gövdesi komut sayılmaz, ayrıştırılamayan parça atlanır."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import test_kaydi
    for part in test_kaydi.split_shell(command):
        try:
            words = shlex.split(part, comments=False)
        except ValueError:
            continue
        words = [w.lstrip('({').rstrip(')}') or w for w in words]
        while len(words) > 1 and ('=' in words[0] and not words[0].startswith('-') or words[0] in KEYWORDS):
            words = words[1:]
        if words and words[0] == 'timeout' and len(words) > 2:
            words = words[2:]
        if words:
            yield words


PS_FIELDS = {'pid', 'ppid', 'pgid', 'etime', 'time', 'stat', 'state', 'comm', 'ucomm', '%cpu', '%mem', 'pcpu', 'pmem', 'rss', 'vsz',
             'user', 'uid', 'tty', 'start', 'lstart', 'nice', 'pri'}


def safe_ps(words):
    """`ps` yalnız açıkça seçilmiş zararsız sütunlarla serbesttir; çıplak `ps`, `ps ax`, `ps -ef` komut satırını basar."""
    fields, i = None, 0
    while i < len(words):
        word = words[i]
        match = re.fullmatch(r'-?([A-Za-z]*)o(.*)', word) if not word.startswith('--') else None
        if match and all(c in 'eAaxwc' for c in match[1]):
            spec = match[2] or (words[i + 1] if i + 1 < len(words) else '')
            i += 0 if match[2] else 1
            fields = (fields or set()) | {f.split('=')[0].strip().lower() for f in spec.split(',') if f.strip()}
        elif word in ('-p', '-g', '-u', '-U', '-t') and i + 1 < len(words):
            i += 1
        elif not re.fullmatch(r'-[eAaxwc]+|\d+(?:,\d+)*', word):
            return False
        i += 1
    return bool(fields) and fields <= PS_FIELDS


def nested(command, depth=0):
    """Komutun kendisi ve içine gömülü komutlar: `bash -c "…"`, `eval "…"`, `$(…)`, ters tırnak."""
    yield command
    if depth >= 3:
        return
    for match in list(SHELLS.finditer(command)) + list(SUBSTITUTION.finditer(command)):
        inner = match[1] or match[2] or ''
        if inner.strip():
            yield from nested(inner.replace('\\"', '"'), depth + 1)


def git_action(words):
    """`git -C x --flag push …` içinden alt komutu ve hedef klasörü bulur."""
    target, i = None, 1
    while i < len(words):
        word = words[i]
        if word == '-C' and i + 1 < len(words):
            target, i = words[i + 1], i + 2
        elif word in ('-c', '--git-dir', '--work-tree') and i + 1 < len(words):
            i += 2
        elif word.startswith('-'):
            i += 1
        else:
            return word, words[i + 1:], target
    return None, [], target


def unrecorded_test(command):
    """Kayıtsız çalıştırılmak istenen test komutu; `ROKU_TEST_KAYDI=kapali` ile bilerek atlanabilir."""
    if 'ROKU_TEST_KAYDI=kapali' in command:
        return None
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import test_kaydi
    return test_kaydi.bare_test(command)


def real(path, cwd):
    """Yolun gerçek konumu: göreli yol, `..`, çift bölü ve sembolik bağ çözülür; karşılaştırma harf duyarsızdır."""
    try:
        return os.path.realpath(os.path.join(str(cwd), os.path.expanduser(str(path)))).lower()
    except (ValueError, OSError):
        return ''


def within(path, base):
    base = real(base, '/')
    return bool(path) and (path == base or path.startswith(base + os.sep))


def board_port(root):
    for name in ('sunucu.json', 'port.json'):
        try:
            port = json.loads((root / '.roku-local/izleme' / name).read_text(encoding='utf-8')).get('port')
            if isinstance(port, int):
                return port
        except (OSError, ValueError, AttributeError):
            continue
    return None


def one_line_change(data):
    """Edit tek bir satırı mı değiştiriyor? Bağlam için verilen komşu satırlar sayılmaz."""
    old, new = data.get('old_string'), data.get('new_string')
    if not isinstance(old, str) or not isinstance(new, str) or data.get('replace_all'):
        return False
    before, after = old.split('\n'), new.split('\n')
    return len(before) == len(after) <= 5 and sum(a != b for a, b in zip(before, after)) <= 1 and max(map(len, before + after)) <= 400


def guard_file(event, tree, root, cwd):
    """Dosya araçlarının hedefi: sır, pano kayıtları, worker'ın ağacının dışı, yöneticinin ürün yolu."""
    tool, data = event.get('tool_name'), event.get('tool_input') or {}
    target = data.get('file_path') or data.get('notebook_path') or data.get('path')
    target = target if isinstance(target, str) and target.strip() else None
    if tool == 'Read' and target and secret_name(target):
        return 'Sır dosyası okunmaz (güvenlik protokolü): ' + Path(target).name
    if tool in ('Grep', 'Glob') and (secret_name(target or '') or secret_name(data.get('glob') if tool == 'Grep' else data.get('pattern'))):
        return 'Sır dosyası aranmaz ve basılmaz (güvenlik protokolü).'
    if target is None or root is None:
        return None
    path = real(target, cwd)
    board = within(path, root / '.roku-local/izleme')
    if tool in FILE_TOOLS and board:
        return OWNER_CHANNEL
    if tool in ('Read', 'Grep', 'Glob') and board:
        return ('Pano kayıtları (cevaplar, mesajlar, uzak erişim ayarı) dosya olarak okunmaz. Durum için `python3 scripts/izleme/izleme.py durum|cevaplar|tani`.')
    if tool in FILE_TOOLS and (re.search(r'(?:^|/)\.git(?:/|$)', path) and (within(path, root) or '/.git/' in path)):
        return 'Git\'in kendi dosyaları (hook\'lar, ayar) dosya aracıyla yazılmaz; birleşim kapısı orada çalışır.'
    if tool not in FILE_TOOLS or not within(path, root):
        return None
    parts = os.path.relpath(path, real(root, '/')).split(os.sep)
    inner = parts[2:] if parts[0] == '.worktrees' and len(parts) > 2 else parts
    if inner[:2] == ['orchestration', 'testler'] and inner[-1].endswith('.json'):
        return 'Test kaydı elle yazılmaz ve düzenlenmez; `python3 scripts/core/test_kaydi.py` üretir.'
    if inner[:2] in (['scripts', 'core'], ['scripts', 'izleme'], ['scripts', 'coordination']) or inner in (['.claude', 'settings.json'], ['.codex', 'hooks.json']):
        return ('Çekirdek dosyalar (hook, kapı, pano ve koordinasyon betikleri, hook ayarı) projede düzenlenmez; şablon güncellemesiyle gelir. '
                'Projeye özel hook `.claude/settings.local.json` içine yazılır.')
    if tree is not None:
        if not within(path, tree):
            return ('Worker yalnız kendi çalışma ağacına yazar (.worktrees/' + tree.name + '). Ana ağaçtaki ya da başka '
                    'lane\'deki dosya değişmez; gerekiyorsa yöneticiye bildir.')
        return None
    in_lane = parts[0] == '.worktrees' and len(parts) > 2
    if event.get('agent_id'):
        # Yöneticinin başlattığı alt agent bir worker'dır: lane ağacına yazar, ana ağaca yazmaz.
        return None if in_lane else ('Alt agent ana çalışma ağacına yazmaz; iş lane ağacında (.worktrees/lane-…) yapılır. '
                                     'Ana ağaçtaki kayıt gerekiyorsa seni başlatan yöneticiye bildir.')
    if in_lane:
        parts = parts[2:]
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import kapi
    if any(parts[:len(d.split('/'))] == d.split('/') for d in kapi.product_dirs(root)) and not (tool == 'Edit' and one_line_change(data)):
        return ('Yönetici ürünü yazmaz: ' + parts[0] + '/ altındaki değişiklik bir worker brief\'idir ve lane ağacında '
                'yapılır. Tek istisna tek satırlık yapılandırma ya da yazım düzeltmesidir (tek satırı değiştiren Edit).')
    return None


def merge_gate(root, rest):
    """Erken uyarı: komutta bir lane dalı geçiyorsa kanıtı şimdi arar. Asıl denetim Git'in kendi hook'undadır
    ([kapi.py](kapi.py)); komut başka biçimde yazılsa da `main` değişirken orada yakalanır."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import kapi
    words, skip = [], False
    for word in rest:
        if skip:
            skip = False
        elif word in ('-m', '-F', '-s', '-X', '--message', '--file', '--strategy', '--strategy-option'):
            skip = True
        elif not word.startswith('-'):
            words.append(re.sub(r'^(?:refs/)?heads/', '', word))
    branch = next((re.split(r'[~^@]', w)[0] for w in words if w.startswith('lane/')), None)
    return kapi.evidence(root, branch) if branch else None


def guard_bash(command, tree, root, cwd, agent, reviewer=False):
    scan = MESSAGE_ARG.sub(r'\1', command)   # commit mesajı komut değildir
    posted = BOARD_POST.search(scan)
    if posted and POSTING.search(scan) and root is not None and board_port(root) == int(posted[1]):
        return OWNER_CHANNEL
    if BOARD_CALL.search(scan) and re.search(r'izleme|\bStore\b', scan):
        return OWNER_CHANNEL
    here_dir, parsed = str(cwd), False
    for words in segments(command):
        parsed = True
        head = Path(words[0]).name
        if head == 'cd' and len(words) > 1:
            here_dir = os.path.join(here_dir, os.path.expanduser(words[1]))
            continue
        args = [w.lstrip('<') for w in words[1:] if not w.startswith('-')]
        if head in ('env', 'printenv') and not args:
            return 'Ortam değişkenlerinin tamamı basılmaz (belirteç taşıyabilir). Tek değişken için: `printenv AD`.'
        paths = args[1:] if head in PATTERN_FIRST else args
        if root is not None and head not in BOARD_READERS and head not in ('echo', 'printf') and not (
                head == 'git' and not {'rm', 'mv', 'clean', 'checkout', 'restore', 'apply', 'add'} & set(words[1:4])):
            # Pano kayıtlarına giden bir yol argümanı var mı? Bulunulan klasöre (`cd`) göre çözülür; desen ya da metin sayılmaz.
            board = root / '.roku-local/izleme'
            if any(BOARD_DIR.search(w) or within(real(re.sub(r'[*?\[\]$].*$', '', w.lstrip('<>&0123456789')) or '.', here_dir), board)
                   for w in paths if w.lstrip('<>&0123456789')):
                return OWNER_CHANNEL
        redirect = [words[i + 1] for i, w in enumerate(words[:-1]) if re.fullmatch(r'\d*>>?|&>>?', w)] + [
            re.sub(r'^\d*>>?|^&>>?', '', w) for w in words if re.match(r'\d*>>?[^>&]|&>>?[^>]', w)]
        if root is not None and any(BOARD_DIR.search(w) or within(real(re.sub(r'[*?\[\]$].*$', '', w) or '.', here_dir), root / '.roku-local/izleme') for w in redirect if w):
            return OWNER_CHANNEL
        # Komutun kendisine bakılır; aynı sözcüklerin bir arama deseninde ya da metinde geçmesi engel değildir.
        joined = ' '.join(words[1:])
        if re.search(r'(?:^|/)python[0-9.]*$', words[0]) and re.search(r'(?:^|/)izleme\.py\s+(?:--root\s+\S+\s+)?(?:sifre\b|uzak\s+(?:sifre|kapat|kilit-ac)\b)', joined):
            return 'Pano şifresini koymak, kaldırmak ve kilidi açmak yalnız proje sahibinin işidir; agent oturumunun dışında, ayrı bir terminal penceresinde yapar.'
        if head == 'git' and re.search(r'core\.hookspath', joined, re.I):
            return 'Birleşim kapısının Git hook\'ları kapatılmaz ve değiştirilmez (kalite kapıları).'
        if head not in ('ls', 'cat', 'test', 'stat', '[', 'head', 'grep', 'rg') and any(
                re.search(r'(?:^|/)\.git/hooks(?:/(?:pre-merge-commit|reference-transaction))?/?$', w.lstrip('<>')) for w in words[1:]):
            return 'Birleşim kapısının Git hook\'ları silinmez, taşınmaz ve değiştirilmez (kalite kapıları).'
        if head in ('rm', 'mv', 'truncate', 'shred') and any(re.search(r'(?:^|/)\.roku-local/?$', w.lower().rstrip('*')) for w in args):
            return OWNER_CHANNEL
        if head in READERS:
            files = args[1:] if head in PATTERN_FIRST and not any(w in ('-e', '-f') or w.startswith('--regexp') for w in words) else args
            if head in ('cp', 'install'):
                files = files[:-1]             # son argüman hedeftir; `.env.example`den `.env` üretmek okuma değildir
            if head == 'sed' and any(re.fullmatch(r'-[a-zA-Z]*i.*|--in-place.*', w) for w in words[1:]):
                files = []                     # yerinde düzenleme içeriği basmaz
            if any(secret_name(w) for w in files):
                return 'Sır dosyası okunmaz ve basılmaz (güvenlik protokolü).'
        if head == 'for' and 'in' in words and any(secret_name(w) for w in words[words.index('in') + 1:]):
            return 'Sır dosyası okunmaz ve basılmaz (güvenlik protokolü).'
        if head == 'find' and any(secret_name(w) for w in args) and re.search(r'\bxargs\b|-exec\b', command):
            return 'Sır dosyası okunmaz ve basılmaz (güvenlik protokolü).'
        if head == 'xargs' and any(Path(w).name in READERS for w in words[1:]) and re.search(r'''\.env|\.pem|\.key\b|id_rsa|\.netrc|\.npmrc''', command):
            return 'Sır dosyası okunmaz ve basılmaz (güvenlik protokolü).'
        if head == 'ps' and not safe_ps(words[1:]):
            return ('Argüman ve ortam gösteren süreç listesi alınmaz (güvenlik protokolü). Yalnız adı ve süreyi gösteren biçim '
                    'serbesttir: `ps -o pid,etime,comm -p <pid>` ya da `ps -eo pid,comm`.')
        if head in READERS and any(re.search(r'^/proc/[^/]+/(?:environ|cmdline)$', w) for w in args):
            return 'Süreçlerin ortamı ve argümanları okunmaz (güvenlik protokolü).'
        if head == 'pgrep' and any(re.fullmatch(r'-[a-zA-Z]*[fa][a-zA-Z]*', w) for w in words[1:]) \
                and any(re.fullmatch(r'-[a-zA-Z]*[la][a-zA-Z]*', w) for w in words[1:]):
            return 'Argüman gösteren süreç listesi alınmaz (güvenlik protokolü).'
        if head != 'git':
            continue
        action, rest, target = git_action(words)
        plain = [w for w in rest if not w.startswith('-')]
        if action in ('show', 'cat-file') and any(':' in w and secret_name(w.split(':', 1)[1]) for w in plain):
            return 'Sır dosyası okunmaz ve basılmaz (güvenlik protokolü).'
        where = real(target or '.', here_dir)
        here = tree is None and root is not None and where == real(root, '/')
        worker = tree is not None or agent
        if reviewer and action in ('commit', 'add', 'push', 'merge', 'rebase', 'reset', 'checkout', 'switch', 'stash', 'cherry-pick',
                                   'revert', 'rm', 'mv', 'apply', 'am', 'clean', 'restore') and not (action == 'stash' and plain[:1] in (['list'], ['show'])):
            return f'İnceleyici salt okunur çalışır: `git {action}` yok. Bulguyu raporla; düzeltmeyi worker yapar.'
        if worker and action == 'push':
            return 'Worker push yapmaz; teslim commit ile olur, birleşimi yönetici yapar.'
        if worker and action == 'reset' and '--hard' in rest:
            return 'Worker `reset --hard` çalıştırmaz; yarım işi commit ile sakla.'
        if action == 'clean' and any(re.fullmatch(r'-[a-zA-Z]*[xX][a-zA-Z]*', w) for w in rest):
            return '`git clean -x` yok sayılan dosyaları da siler (pano kayıtları, yerel ayar); çalıştırılmaz.'
        switching = action == 'checkout' and '--' not in rest and plain and not all(os.path.lexists(os.path.join(here_dir, w)) for w in plain)
        if here and ((action == 'stash' and plain[:1] not in (['list'], ['show'])) or action == 'switch'
                     or (action == 'reset' and '--hard' in rest) or switching):
            return (f'Ana çalışma ağacında `git {action}` yok (güvenlik protokolü); iş kendi lane ağacında yapılır. '
                    'Dosyayı geri almak için `git restore <dosya>` ya da `git checkout -- <dosya>`.')
        if here and action in ('merge', 'cherry-pick', 'pull', 'rebase') and 'ROKU_BIRLESIM=sahip-istedi' not in command:
            reason = merge_gate(root, rest)
            if reason:
                return reason
    if not parsed and BOARD_DIR.search(scan):
        return OWNER_CHANNEL   # ayrıştırılamayan komut pano kayıtlarına dokunuyorsa serbest bırakılmaz
    return None


def guard(event, tree, root=None):
    """Engel nedeni ya da None. Yalnız kesin durumlar engellenir; şüphede serbest bırakılır."""
    tool, data = str(event.get('tool_name') or ''), event.get('tool_input') or {}
    if not isinstance(data, dict):
        return None
    cwd = event.get('cwd') if isinstance(event.get('cwd'), str) else os.getcwd()
    if tool.startswith('mcp__') and root is not None:
        port = board_port(root)
        if port and any(isinstance(v, str) and re.search(rf'{LOCAL_HOST}:{port}(?!\d)', v, re.I) for v in data.values()):
            return OWNER_CHANNEL
    if tool in FILE_TOOLS + ('Read', 'Grep', 'Glob'):
        return guard_file(event, tree, root, cwd)
    if tool == 'apply_patch':
        # Codex dosyayı yamayla yazar: yama başlıklarındaki her yol, Write ile yazılıyormuş gibi dosya kurallarından geçer.
        text = data.get('command') if isinstance(data.get('command'), str) else ''
        for target in PATCH_PATH.findall(text[:1048576]):
            reason = guard_file(dict(event, tool_name='Write', tool_input={'file_path': target.strip()}), tree, root, cwd)
            if reason:
                return reason
        return None
    if tool != 'Bash' or not isinstance(data.get('command'), str):
        return None
    command = data['command'][:65536].replace('\x00', '')   # çok uzun komutun başı yeter; ayrıştırma süresi sınırlı kalır
    reviewer = event.get('agent_type') in PROFILE_ROLES or os.environ.get('ROKU_ROL', '').strip().lower() in ('inceleyici', 'hakem')
    for inner in nested(command):
        reason = guard_bash(inner, tree, root, cwd, bool(event.get('agent_id')), reviewer)
        if reason:
            return reason
    # İnceleyici ve hakem salt okunurdur: kayıt aracı dosya yazar, onlar testi kayıtsız koşar; kanıt yöneticinin kapı kaydıdır.
    bare = None if reviewer else unrecorded_test(command)
    if bare:
        return ('Testler kayıtlı çalıştırılır; sonuç panoda kendiliğinden görünür. Aynı komutu şöyle çalıştır: '
                f'python3 scripts/core/test_kaydi.py --amac "bu testin neyi kanıtladığı" -- {bare}  '
                '(alt klasörde çalışıyorsa `cd <klasör> &&` kısmını da tırnak içinde `--` sonrasına al)')
    return None


def critical(event, tree):
    """Asıl engel bozulduğunda devreye giren dar denetim: sır okuma ve worker push'u kapalı kalır."""
    data = event.get('tool_input') if isinstance(event.get('tool_input'), dict) else {}
    text = ' '.join(str(data.get(k) or '') for k in ('command', 'file_path', 'path', 'glob'))
    if re.search(r'(?:^|[\s/"\'=])(?:\.env(?!\.(?:example|sample|template|dist)\b)|id_(?:rsa|ed25519|ecdsa|dsa)\b|[\w.-]+\.(?:pem|key|p12|pfx)\b|\.netrc|\.npmrc)', text):
        return 'Güvenlik engeli hata verdi; sır dosyasına dokunan işlem durduruldu. Hata panoda kayıtlı.'
    if tree and re.search(r'\bgit\b[^|;&]*\bpush\b', text):
        return 'Güvenlik engeli hata verdi; worker push\'u durduruldu. Hata panoda kayıtlı.'
    return None


def fault(root, where, error):
    """Hook'un kendi hatası sessiz kalmaz: Git dışı bir dosyaya yazılır ve pano sayısını gösterir."""
    try:
        from datetime import datetime, timezone
        folder = root / '.roku-local/izleme'
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / 'hook-hatalari.jsonl'
        if path.is_file() and path.stat().st_size > 256 * 1024:
            path.write_text(''.join(path.read_text(encoding='utf-8').splitlines(keepends=True)[-200:]), encoding='utf-8')
        with path.open('a', encoding='utf-8') as stream:
            stream.write(json.dumps({'at': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'where': where,
                                     'error': f'{type(error).__name__}: {error}'[:300]}, ensure_ascii=False) + '\n')
    except Exception:
        pass


# ---- Panodaki worker satırı ---------------------------------------------------------------

def pulse_key(event):
    """Bu oturumun (alt agent ise o çağrının) iz anahtarı; dosya adı olarak güvenlidir."""
    clean = lambda value: re.sub(r'[^A-Za-z0-9_-]', '', str(value or ''))[:80]
    session, agent = clean(event.get('session_id')), clean(event.get('agent_id'))
    return (session + '.' + agent if session and agent else session) or None


def home(root, tree, event):
    """Oturumun başladığı yer geçerlidir: komutun çalıştığı klasör değişse de worker worker, yönetici yöneticidir.

    Alt agent'ın yeri kendi olayından okunur; oturumu kayıtlı değilse olaydaki klasör geçerlidir.
    """
    key = pulse_key(event)
    fresh = event.get('hook_event_name') == 'SessionStart' and (event.get('source') or 'startup') != 'compact'
    if event.get('agent_id') or not key or fresh:
        return tree   # sıkıştırma sonrası başlangıçta klasör değil, oturumun kayıtlı evi geçerlidir
    try:
        mark = (root / '.roku-local/izleme/nabiz' / key).read_text(encoding='utf-8').strip()
    except OSError:
        return tree
    if mark == 'kok':
        return None
    if mark.startswith('lane:') and re.fullmatch(r'[A-Za-z0-9._-]+', mark[5:]) and (root / '.worktrees' / mark[5:]).is_dir():
        return root / '.worktrees' / mark[5:]
    return tree


def pulse(root, tree, event):
    """Agent'ın yaşadığını gösteren iz: her olayda küçük bir dosyanın saati yenilenir. Pano sessiz kalan satırı buradan anlar."""
    key = pulse_key(event)
    if not key:
        return
    folder = root / '.roku-local/izleme/nabiz'
    folder.mkdir(parents=True, exist_ok=True)
    for name in {key, key.split('.')[0]}:
        (folder / name).touch()
    if not tree:
        (folder / 'yonetici').touch()   # yöneticinin oturumu (alt agent'ı dahil) hook'a bağlı  # pano, yönetici oturumunun bağlı olduğunu buradan anlar
        # Yöneticinin turu sürüyor izi: bekçi bu iz tazeyken mesajı almaz, mesaj bu oturuma tur ortasında iletilir.
        turn, name = folder / 'yonetici-tur', event.get('hook_event_name')
        if name in ('UserPromptSubmit', 'PreToolUse') and not event.get('agent_id'):
            turn.write_text(key, encoding='utf-8')
        elif turn.exists() and (name != 'Stop' or event.get('agent_id')):
            turn.touch()
    if event.get('hook_event_name') == 'SessionStart':
        if not event.get('agent_id') and (event.get('source') or 'startup') != 'compact':
            # Oturumun evi: sonraki olaylarda komut başka klasörde çalışsa da oturum aynı kişidir.
            (folder / key).write_text('lane:' + tree.name if tree else 'kok', encoding='utf-8')
        import time
        for old in folder.iterdir():  # eski izler birikmesin
            try:
                if time.time() - old.stat().st_mtime > 14 * 86400:
                    old.unlink()
            except OSError:
                pass


def board(root, tree, event, started):
    """Worker başlarken ve dururken panodaki satırını günceller; satır yoksa açar. Satırın görevini döndürür.

    Alt agent, yöneticinin `calisan --ajan <profil>` ile açtığı satıra bağlanır; öyle bir satır yoksa
    profil adıyla kendi satırını açar ve tek açık lane varsa onun görevini alır.
    """
    profile = event.get('agent_type')
    name = profile or (tree.name if tree else None)
    if not name:
        return None
    store = board_store(root)
    lane = lane_of(root, tree) if tree else None
    key = pulse_key(event)
    workers = store.snapshot().get('workers', [])
    current = None
    if profile:
        bound = [w for w in workers if w.get('ajan') == profile and not w.get('auto')]
        mine = [w for w in bound if key and w.get('pulse') == key]
        if started:  # yönetici satırı alt agent'ı başlatmadan hemen önce açar: en son yazılan satır onundur
            current = max(bound, key=lambda w: w.get('at') or 0, default=None)
        else:
            current = (mine or [w for w in bound if w.get('status') == 'calisiyor'] or [None])[0]
    elif lane:
        # Komut satırından başlatılan worker (Codex ya da Claude): yöneticinin bu görev için açtığı satıra bağlanır.
        # Aynı görevde birden çok worker varsa yönetici her birini `ROKU_SATIR=<satır adı>` ile başlatır; verilmezse
        # worker henüz bağlanmamış, en son yazılan satırı alır.
        rows = [w for w in workers if w.get('task') == lane['task'] and not w.get('auto') and w.get('worker') != name]
        mine = [w for w in rows if key and w.get('pulse') == key]
        named = [w for w in rows if w.get('worker') == os.environ.get('ROKU_SATIR', '').strip()]
        free = [w for w in rows if not w.get('pulse') and w.get('status') == 'calisiyor']
        current = mine[0] if mine else named[0] if named else (max(free, key=lambda w: w.get('at') or 0, default=None) if started else None)
    current = current or next((w for w in workers if w.get('worker') == name), None)
    if not started and current is None:
        return None
    task = (current or {}).get('task')
    lanes = lane_rows(root) if profile and not lane else []
    if started and current and len(lanes) == 1 and current.get('status') != 'calisiyor' and task != lanes[0]['task']:
        task = None  # aynı profil yeni bir işe başlıyor: satır eski görevde kalmasın
    if not task or task == 'atanmadı':
        task = lane['task'] if lane else lanes[0]['task'] if len(lanes) == 1 else 'atanmadı'
    model = (current or {}).get('model') or str(event.get('model') or 'bilinmiyor')
    effort = (current or {}).get('effort') or str(event.get('effort') or 'bilinmiyor')
    step = (current or {}).get('step')
    step = step if step in (2, 3) else 2
    auto = current is None or bool(current.get('auto'))
    store.set_worker((current or {}).get('worker') or name, task, model, effort, step,
                     'calisiyor' if started else 'bekliyor', 'oturum başladı' if started else 'oturum durdu',
                     pulse=key, auto=auto)
    return None if task == 'atanmadı' else task


# ---- Canlı hareketler ----------------------------------------------------------------------

ACTIVITY_KEEP = 10    # diskte agent başına tutulan son hareket sayısı; eskisi silinir
ACTIVITY_AGENTS = 12  # en son hareket eden bu kadar agent'ın kaydı tutulur
ACTIVITY_TEXT = 400   # tek hareketin en uzun metni
ACTIVITY_SAID = 2000  # agent'ın sözü daha uzun tutulur ve satırları korunur; panoda Markdown olarak çizilir
MASKS = (
    (re.compile(r'(?i)(?<![a-z0-9_.-])(["\']?[a-z0-9_.-]*(?:token|secret|passw(?:or)?d|api[_-]?key|access[_-]?key|credential)[a-z0-9_.-]*["\']?\s*[=:]\s*)"[^"]*"'), r'\1"•••"'),
    (re.compile(r"(?i)(?<![a-z0-9_.-])([\"']?[a-z0-9_.-]*(?:token|secret|passw(?:or)?d|api[_-]?key|access[_-]?key|credential)[a-z0-9_.-]*[\"']?\s*[=:]\s*)'[^']*'"), r"\1'•••'"),
    (re.compile(r'(?i)\b([a-z][a-z0-9+.-]*://)[^/\s:@]+:[^@\s]+@'), r'\1•••@'),
    (re.compile(r'(?<![\w-])(-u|--user)(\s+|=)[^\s:]+:\S+'), r'\1\2•••'),
    (re.compile(r'(?i)\b(sshpass\s+-p\s*|mysql(?:dump)?\b[^|;&]*?\s-p)(\S+)'), r'\1•••'),
    (re.compile(r'(?i)([?&](?:key|token|secret|sig|signature|password|access_token|api_key)=)[^&\s"\']+'), r'\1•••'),
    (re.compile(r'(?i)\b(authorization\s*[=:]\s*["\']?)(?:(?:bearer|basic|token)\s+)?[^\s"\']+'), r'\1•••'),
    (re.compile(r'(?i)\b(bearer|basic)\s+[A-Za-z0-9_\-.=+/]{8,}'), r'\1 •••'),
    (re.compile(r'(?i)\b((?:[a-z0-9_]*(?:token|secret|passw(?:or)?d|api[_-]?key|access[_-]?key|credential)[a-z0-9_]*|authorization|bearer))(\s*[=:]\s*|\s+)(["\']?)[^\s"\']+'), r'\1\2\3•••'),
    (re.compile(r'\b(?:(?:sk|pk|rk)[-_](?:live|test|proj|ant|or)?[-_]?[A-Za-z0-9_\-]{16,}|(?:ghp|gho|ghs|ghu|github_pat|xox[abprs])[-_][A-Za-z0-9_\-]{12,}|AKIA[A-Z0-9]{12,}|AIza[A-Za-z0-9_\-]{20,}|eyJ[A-Za-z0-9_\-.]{20,})'), '•••'),
    (re.compile(r'(?<![A-Za-z0-9/+_\-.~])[A-Za-z0-9+/_\-]{40,}={0,2}(?![A-Za-z0-9/+_\-.])'),
     # Uzun, boşluksuz dizi belirteç sayılır; dosya yolu sayılmaz (bölü ile başlar ya da birden çok klasör içerir).
     lambda m: m[0] if m[0].startswith('/') or (m[0].count('/') >= 2 and '+' not in m[0] and '=' not in m[0]) else '•••'),
)


def mask(value, limit=ACTIVITY_TEXT, lines=False):
    """Hareket metnini kısaltır ve gizli görünen değerleri örter; pano uzaktan da açılabildiği için.

    `lines` verilirse satır sonları korunur (söz Markdown'dır); verilmezse metin tek satıra indirilir.
    """
    value = str(value or '')[:limit * 8]   # çok uzun metnin başı yeter; örtme süresi sınırlı kalır
    if lines:
        value = re.sub(r'\n{3,}', '\n\n', '\n'.join(' '.join(part.split()) if not part.startswith(('    ', '\t')) else part.rstrip()
                                                    for part in value.strip().splitlines()))
    else:
        value = ' '.join(value.split())
    for pattern, replacement in MASKS:
        value = pattern.sub(replacement, value)
    return value if len(value) <= limit else value[:limit - 1] + '…'


def tool_line(event):
    """Araç çağrısının tek satırı: araç ve hedefi. Dosya içeriği ve araç çıktısı yazılmaz."""
    tool, data = str(event.get('tool_name') or 'araç'), event.get('tool_input') or {}
    if not isinstance(data, dict):
        return tool, ''
    for key in ('command', 'file_path', 'path', 'pattern', 'url', 'query', 'description', 'skill', 'subagent_type'):
        if isinstance(data.get(key), str) and data[key].strip():
            return tool, data[key]
    return tool, ''


def spoken(transcript, offset):
    """Oturum dökümünde `offset` konumundan sonra yazılmış asistan metinleri (düşünme blokları hariç) ve yeni konum.

    Konum döküm başına tutulur; böylece aynı söz ikinci kez yazılmaz ve başka oturumların dökümü karışmaz.
    İlk bakışta (konum yok) yalnız dökümün sonuna bakılır.
    """
    found = []
    try:
        path = Path(transcript)
        size = path.stat().st_size
        start = offset if isinstance(offset, int) and 0 <= offset <= size else None
        fresh = start is None
        if fresh or size - start > 96 * 1024:
            start = max(0, size - 96 * 1024)
        with path.open('rb') as stream:
            stream.seek(start)
            raw = stream.read()
    except (OSError, ValueError, TypeError):
        return found, offset
    end = raw.rfind(b'\n') + 1          # yazılmakta olan son satır bir sonraki sefere kalır
    lines = raw[:end].decode('utf-8', 'replace').splitlines()
    if start and (fresh or start != offset):
        lines = lines[1:]               # ortadan başlandıysa ilk satır yarımdır
    for line in lines:
        if '"assistant"' not in line or '"text"' not in line:
            continue
        try:
            row = json.loads(line)
        except ValueError:
            continue
        if row.get('type') == 'assistant':          # Claude Code dökümü
            message, wanted = row.get('message'), 'text'
        elif row.get('type') == 'response_item':    # Codex dökümü: ara söz ve son cevap; akıl yürütme yazılmaz
            message, wanted = row.get('payload'), 'output_text'
            if not isinstance(message, dict) or message.get('type') != 'message' or message.get('role') != 'assistant':
                continue
        else:
            continue
        if not isinstance(message, dict) or not isinstance(message.get('content'), list):
            continue
        parts = [b.get('text', '') for b in message['content'] if isinstance(b, dict) and b.get('type') == wanted and isinstance(b.get('text'), str)]
        text = ' '.join(p for p in parts if p.strip())
        if text.strip():
            found.append(text)
    return (found[-3:] if fresh else found[-6:]), start + end


def activity(root, tree, event):
    """Agent'ın şu an ne yaptığını panoya yazar: mesaj, komut, duruş. Diskte yalnız son hareketler kalır."""
    from datetime import datetime, timezone
    name = event.get('hook_event_name')
    who = event.get('agent_type') or (tree.name if tree else 'yönetici')
    # Panoda satırı olan agent o satırın adıyla anılır; Canlı durum'daki satırdan kendi akışına gidilebilsin.
    key = pulse_key(event)
    if who != 'yönetici' and key:
        try:
            board_rows = json.loads((root / '.roku-local/izleme/durum.json').read_text(encoding='utf-8')).get('workers') or []
            who = next((str(w['worker']) for w in board_rows if w.get('pulse') == key and w.get('worker')), who)
        except (OSError, ValueError, AttributeError, TypeError):
            pass
    rows = []
    if name == 'UserPromptSubmit':
        # Yönetici oturumuna yazan proje sahibidir; worker oturumuna gelen ilk mesaj yöneticinin verdiği brief'tir.
        prompt = str(event.get('prompt') or '')
        if prompt.lstrip().startswith('<'):
            # Aracın kendi bildirimi (arka plan işi bitti gibi); proje sahibinin sözü değildir.
            rows.append(('durum', 'Bildirim', 'arka plandaki bir iş bitti' if 'task-notification' in prompt[:200] else 'araç bildirimi'))
        else:
            rows.append(('istek', 'Proje sahibi', prompt) if who == 'yönetici' else ('brief', 'Brief', prompt))
    elif name == 'PreToolUse':
        tool, target = tool_line(event)
        rows.append(('arac', tool, target))
    elif name in ('SubagentStart', 'SubagentStop'):
        rows.append(('durum', 'Alt agent', 'başladı' if name == 'SubagentStart' else 'durdu'))
    elif name == 'Stop':
        rows.append(('durum', 'Tur', 'bitti'))
    elif name == 'SessionStart':
        rows.append(('durum', 'Oturum', 'başladı' if (event.get('source') or 'startup') == 'startup' else 'devam ediyor'))
    else:
        return
    path = root / '.roku-local/izleme/hareketler.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    with (path.parent / 'hareketler.lock').open('a') as handle:
        try:
            import fcntl
            fcntl.flock(handle, fcntl.LOCK_EX)
        except (ImportError, OSError):
            pass
        try:
            data = json.loads(path.read_text(encoding='utf-8'))
            items, seq, marks = list(data['items']), int(data['seq']), dict(data.get('marks') or {})
        except (OSError, ValueError, KeyError, TypeError):
            items, seq, marks = [], 0, {}
        # Araç çağrısından ya da duruştan hemen önce söylenen söz dökümden alınır; hareketin önüne yazılır.
        own = event.get('agent_transcript_path')
        if not own and event.get('agent_id') and event.get('transcript_path'):
            # Araç, çalışan alt agent'ın dökümünü ana dökümün yanında tutar; yolu olayda yalnız duruşta gelir.
            guess = Path(str(event['transcript_path'])).with_suffix('') / 'subagents' / f"agent-{re.sub(r'[^A-Za-z0-9_-]', '', str(event['agent_id']))}.jsonl"
            own = str(guess) if guess.is_file() else None
        transcript = str(own or event.get('transcript_path') or '')
        # Alt agent'ın dökümü bulunamazsa okunan döküm ana oturumundur ve oradaki söz ana oturumun
        # sahibine (yöneticiye ya da lane'deki worker'a) aittir.
        speaker = who if own or not event.get('agent_id') else (tree.name if tree else 'yönetici')
        at = datetime.now(timezone.utc).isoformat(timespec='seconds')
        rows = [(kind, label, text, who) for kind, label, text in rows]
        if transcript and name != 'UserPromptSubmit':
            said, marks[transcript] = spoken(transcript, marks.pop(transcript, None))
            for text in said:
                rows.insert(len(rows) - 1, ('mesaj', 'Mesaj', text, speaker))
        for kind, label, text, owner in rows:
            seq += 1
            items.append({'seq': seq, 'at': at, 'who': owner, 'kind': kind, 'label': label,
                          'text': mask(text, ACTIVITY_SAID, lines=True) if kind == 'mesaj' else mask(text)})
        # Her agent'ın son hareketleri ayrı tutulur: çok çalışan biri diğerlerinin kaydını silmez.
        recent, kept = [], []
        for item in reversed(items):
            if item['who'] not in recent:
                recent.append(item['who'])
            if recent.index(item['who']) < ACTIVITY_AGENTS and sum(k['who'] == item['who'] for k in kept) < ACTIVITY_KEEP:
                kept.append(item)
        items = kept[::-1]
        temp = path.with_name(f'hareketler.{os.getpid()}.tmp')
        marks = dict(list(marks.items())[-40:])  # en son yazılan dökümler kalır
        with os.fdopen(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w', encoding='utf-8') as stream:
            stream.write(json.dumps({'seq': seq, 'items': items, 'marks': marks}, ensure_ascii=False))
        os.replace(temp, path)
        remember_identity(root, who, event, transcript if speaker == who else '')


IDENTITY_TAIL = 512 * 1024


def identity_of(transcript):
    """Dökümün sonundan gerçekte çalışan model ve effort. Claude: yanıt satırı (`message.model`, `effort`);
    Codex: `turn_context` (`model`, `effort`). Bulunamazsa boş."""
    try:
        with open(transcript, 'rb') as stream:
            stream.seek(0, os.SEEK_END)
            size = stream.tell()
            stream.seek(max(0, size - IDENTITY_TAIL))
            lines = stream.read().decode('utf-8', 'replace').splitlines()
    except (OSError, ValueError):
        return {}
    for line in reversed(lines):
        if '"model"' not in line:
            continue
        try:
            row = json.loads(line)
        except ValueError:
            continue
        if not isinstance(row, dict):
            continue
        if row.get('type') == 'assistant' and isinstance(row.get('message'), dict):
            model = row['message'].get('model') or row.get('requestedModel')
            if model and not str(model).startswith('<'):
                return {'model': str(model), 'effort': str(row.get('effort') or row.get('perTurnEffort') or '') or None}
        if row.get('type') == 'turn_context' and isinstance(row.get('payload'), dict):
            data = row['payload']
            if data.get('model'):
                return {'model': str(data['model']), 'effort': str(data.get('effort') or data.get('reasoning_effort') or '') or None}
    return {}


def declared_identity(root, event):
    """Döküm yoksa profilin ve model politikasının söylediği: alt agent profili (`.claude/agents/<ad>.md`) ve `models.json`."""
    profile, found = event.get('agent_type') or '', {}
    if re.fullmatch(r'[A-Za-z0-9_-]{1,64}', profile):
        try:
            head = (root / '.claude/agents' / (profile + '.md')).read_text(encoding='utf-8').split('---')[1]
            for key in ('model', 'effort'):
                match = re.search(rf'^{key}:\s*(\S+)', head, re.M)
                if match:
                    found[key] = match.group(1)
        except (OSError, IndexError):
            pass
        try:
            roles = json.loads((root / 'orchestration/policies/models.json').read_text(encoding='utf-8')).get('roles', {})
            role = roles.get(profile) or next((r for r in roles.values() if profile in (r.get('aliases') or [])), {})
            found.setdefault('model', role.get('model'))
            found.setdefault('effort', role.get('effort'))
        except (OSError, ValueError, AttributeError):
            pass
    return {k: v for k, v in found.items() if v}


def remember_identity(root, who, event, transcript):
    """Her agent'ın hangi model ve effort'la çalıştığı panoya yazılır (`kimlikler.json`). Önce dökümde görülen,
    yoksa olaydaki model, yoksa profil ve politika (`kaynak: politika`)."""
    path = root / '.roku-local/izleme/kimlikler.json'
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
        data = data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        data = {}
    old = data.get(who) or {}
    seen = identity_of(transcript) if transcript and (event.get('hook_event_name') != 'PreToolUse' or old.get('kaynak') != 'dokum') else {}
    if seen:
        row = {'model': seen['model'], 'effort': seen.get('effort') or old.get('effort'), 'kaynak': 'dokum'}
    elif old.get('kaynak') == 'dokum':
        return
    else:
        declared = declared_identity(root, event)
        model = event.get('model') or declared.get('model') or old.get('model')
        row = {'model': model, 'effort': declared.get('effort') or old.get('effort'),
               'kaynak': 'olay' if event.get('model') else 'politika' if declared else old.get('kaynak')}
        if not row['model'] and not row['effort']:
            return
    row = {k: v for k, v in row.items() if v}
    if {k: old.get(k) for k in row} == row and set(old) - {'at'} == set(row):
        return
    from datetime import datetime, timezone
    data[who] = dict(row, at=datetime.now(timezone.utc).isoformat(timespec='seconds'))
    data = dict(sorted(data.items(), key=lambda kv: kv[1].get('at', ''))[-40:])
    temp = path.with_name(f'kimlikler.{os.getpid()}.tmp')
    with os.fdopen(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w', encoding='utf-8') as stream:
        stream.write(json.dumps(data, ensure_ascii=False))
    os.replace(temp, path)


# ---- Panodan gelen mesajın tur ortasında iletilmesi -----------------------------------------

def deliver(root):
    """Yönetici çalışırken panodan yazılan mesajları ona hemen iletir; iletilecek yoksa None.

    Çalışan yönetici oturumu (bilgisayarın başında açılmış ya da bekçinin açtığı) bekleyen mesajı bir sonraki
    araç çağrısında, tur biterken ya da proje sahibinin bir sonraki sözünde bağlamına alır ve mesaj "iletildi"
    diye işaretlenir; bekçi onu yeniden çalıştırmaz. Bekçi yalnız hiçbir yönetici turu sürmüyorken yeni tur açar.
    """
    path = root / '.roku-local/izleme/mesajlar.json'
    try:
        raw = path.read_text(encoding='utf-8')
    except OSError:
        return None
    if '"bekliyor"' not in raw:
        return None
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from roku_project import project_lock, write_json
    from datetime import datetime, timezone
    with project_lock(root):
        rows = json.loads(path.read_text(encoding='utf-8'))
        if not isinstance(rows, list):
            return None
        waiting = [r for r in rows if isinstance(r, dict) and r.get('status') == 'bekliyor']
        import kapi
        if waiting and kapi.owner_key(root):
            # Proje sahibi şifre koyduysa mesaj ancak panonun imzasıyla onun sözüdür; imzasız mesaj iletilmez.
            states = [(row, kapi.verified(root, 'mesaj', row)) for row in waiting]
            for row, state in states:
                if state is False:
                    row.update(status='hata', reply='Bu mesaj panonun imzasını taşımıyor; panodan yazılmamış, yöneticiye iletilmedi.')
            if any(state is False for _, state in states):
                write_json(path, rows)
            waiting = [row for row, state in states if state is True]
        if not waiting:
            return None
        stamp = datetime.now(timezone.utc).isoformat(timespec='seconds')
        for row in waiting:
            row.update(status='iletildi', deliveredAt=stamp)
        write_json(path, rows)
    lines = ['Proje sahibi sen çalışırken panodan yeni mesaj yazdı. Bu onun sözüdür; elindeki adımı güvenli bir yerde '
             'tamamlayıp bu mesajı da ele al ve cevabını kısa yaz:']
    lines += [f'- {str(r.get("text") or "")[:1500]}' for r in waiting]
    return '\n'.join(lines)


def incoming(root):
    """Yöneticiye kendiliğinden verilecek her şey: panodan gelen mesaj ve RokuOS çekmesinin teslim edilmemiş bulguları."""
    parts = [deliver(root)]
    try:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import rokuos_cek
        parts.append(rokuos_cek.undelivered(root))
    except Exception as error:
        if (root / '.roku-local/rokuos-gelen.json').is_file():
            fault(root, 'RokuOS çekme', error)
    parts = [x for x in parts if x]
    return '\n\n'.join(parts) if parts else None


# ---- Oturum günlüğü ve eksik duruş ----------------------------------------------------------

def usage(transcript):
    """Oturum dökümündeki token kullanımını toplar; okunamazsa None (tahmin yazılmaz)."""
    try:
        path = Path(transcript)
        if not path.is_file() or path.stat().st_size > 80 * 1024 * 1024:
            return None
        total, seen = {'input': 0, 'output': 0, 'cacheRead': 0, 'cacheWrite': 0}, set()
        found = False
        codex = None
        with path.open(encoding='utf-8', errors='replace') as stream:
            for line in stream:
                if '"token_count"' in line:
                    # Codex dökümü: birikimli toplam her turda yeniden yazılır; sonuncusu geçerlidir.
                    try:
                        used = json.loads(line)['payload']['info']['total_token_usage']
                        cached = int(used.get('cached_input_tokens') or 0)
                        codex = {'input': max(int(used.get('input_tokens') or 0) - cached, 0),
                                 'output': int(used.get('output_tokens') or 0), 'cacheRead': cached,
                                 'cacheWrite': int(used.get('cache_write_input_tokens') or 0)}
                    except (ValueError, KeyError, TypeError):
                        pass
                    continue
                if '"usage"' not in line:
                    continue
                try:
                    row = json.loads(line)
                except ValueError:
                    continue
                message = row.get('message') if isinstance(row.get('message'), dict) else row
                used = message.get('usage') if isinstance(message, dict) else None
                if not isinstance(used, dict):
                    continue
                key = message.get('id') or row.get('uuid')
                if key and key in seen:
                    continue
                seen.add(key)
                found = True
                total['input'] += int(used.get('input_tokens') or 0)
                total['output'] += int(used.get('output_tokens') or 0)
                total['cacheRead'] += int(used.get('cache_read_input_tokens') or 0)
                total['cacheWrite'] += int(used.get('cache_creation_input_tokens') or 0)
        return total if found else codex
    except (OSError, ValueError, TypeError):
        return None


ROLES = {'inceleyici': 'inceleyici', 'hakem': 'tasarım hakemi', 'worker': 'worker'}
PROFILE_ROLES = {'verifier': 'inceleyici', 'design-referee': 'tasarım hakemi'}


def role_of(tree, event):
    """Oturumun rolü. Lane ağacındaki oturum worker sayılır; inceleyici ve hakem aynı ağaçta çalıştığı için
    rolünü çağrıdaki `ROKU_ROL` değişkeni ya da Claude profili söyler."""
    if event.get('agent_type') in PROFILE_ROLES:
        return PROFILE_ROLES[event['agent_type']]   # inceleyici ve hakem, yöneticinin alt agent'ı olarak ana klasörde de çalışır
    if not tree:
        return 'yönetici'
    return ROLES.get(os.environ.get('ROKU_ROL', '').strip().lower()) or PROFILE_ROLES.get(event.get('agent_type') or '') or 'worker'


def journal(root, tree, event, provider, task=None):
    """Her oturum olayını Git dışı günlüğe yazar; maliyet sayfası bunu okur. Mesaj içeriği yazılmaz."""
    from datetime import datetime, timezone
    name = event.get('hook_event_name')
    lane = lane_of(root, tree) if tree else None
    row = {'at': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'event': name, 'provider': provider,
           'session': str(event.get('session_id') or ''), 'role': role_of(tree, event),
           'tree': tree.name if tree else None, 'lane': lane['id'] if lane else None,
           'task': lane['task'] if lane else (task if event.get('agent_type') or event.get('agent_id') else None),
           'agent': event.get('agent_type') or None, 'agentId': event.get('agent_id') or None,
           'model': event.get('model') or None}
    try:  # dökümü var olan oturum gerçek bir araç oturumudur; kapı incelemeyi buna göre sayar
        own = str(event.get('agent_transcript_path') or event.get('transcript_path') or '')
        row['transcript'] = bool(own) and os.path.isfile(own)
    except (OSError, ValueError):
        row['transcript'] = False
    if name in ('Stop', 'SubagentStop'):
        row['tokens'] = usage(event.get('agent_transcript_path') or event.get('transcript_path') or '')
    folder = root / '.roku-local/izleme'
    folder.mkdir(parents=True, exist_ok=True)
    with os.fdopen(os.open(folder / 'oturumlar.jsonl', os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600), 'a', encoding='utf-8') as stream:
        stream.write(json.dumps(row, ensure_ascii=False) + '\n')


def unfinished(root, tree, event):
    """Agent dururken yarım kalan iş; varsa bir kez devam ettirilir. Aynı durakta ikinci kez karışılmaz."""
    if event.get('stop_hook_active'):
        return None
    if tree:
        import subprocess
        dirty = subprocess.run(['git', '-C', str(tree), '--no-optional-locks', 'status', '--porcelain'],
                               capture_output=True, text=True, timeout=10).stdout.strip()
        if dirty:
            return ('Lane ağacında kaydedilmemiş değişiklik var. Teslim tek commit\'tir: işi bitirdiysen testini kayıtlı çalıştır ve '
                    'commit\'le; bitiremediysen nedenini yazıp BLOCKED bildir ve yarım işi commit ile sakla.')
        return None
    store = board_store(root)
    waiting = [q for q in store.get_questions()['questions'] if q['status'] == 'open']
    if waiting and not store.watching():
        return (f'{len(waiting)} soru cevap bekliyor ama cevap dinlenmiyor. Durmadan önce beklemeyi arka planda başlat: '
                '`python3 scripts/izleme/izleme.py cevaplar --bekle`.')
    return None


def listen_reminder(root):
    """Pano açık (bekçi çalışıyor) ama masadaki yönetici panoyu dinlemiyorsa durmadan önce dinlemeyi başlatsın."""
    store = board_store(root)
    if not store.keeper() or store.listening(fresh=5):
        return None
    return ('Pano açık ama panoyu dinlemiyorsun; proje sahibi Yönetici sohbetinden yazarsa mesaj sana gelmez, bekçi ayrı '
            'oturum açar. Durmadan önce dinlemeyi arka planda başlat: `python3 scripts/izleme/izleme.py dinle`. '
            'Mesaj ya da soru cevabı gelince komut çıkar ve seni uyandırır.')


# ---- Giriş --------------------------------------------------------------------------------

def context(name, lines):
    text = '\n'.join(['[Roku Project]'] + lines)[:LIMIT]
    print(json.dumps({'hookSpecificOutput': {'hookEventName': name, 'additionalContext': text}}, ensure_ascii=False))


def handle(event, provider):
    name = event.get('hook_event_name')
    root, tree = find_root(event.get('cwd') or os.getcwd())
    if root is None:
        return 0
    try:
        tree = home(root, tree, event)
    except Exception as error:
        fault(root, name or 'olay', error)
        pass
    try:
        pulse(root, tree, event)
    except Exception as error:
        fault(root, name or 'olay', error)
        pass
    task = None
    lane_start = name == 'SessionStart' and tree is not None and (event.get('source') or 'startup') in ('startup', 'resume')
    if name in ('SubagentStart', 'SubagentStop') or lane_start:
        # Önce pano satırı: agent'ın görevi ve panodaki adı oradan bulunur; günlük ve hareket onunla yazılır.
        try:
            task = board(root, tree, event, name != 'SubagentStop')
        except Exception as error:
            fault(root, name or 'olay', error)
            pass
    try:
        activity(root, tree, event)
    except Exception as error:
        fault(root, name or 'olay', error)
        pass
    if name in ('SessionStart', 'Stop', 'SubagentStart', 'SubagentStop', 'UserPromptSubmit'):
        try:
            journal(root, tree, event, provider, task)
        except Exception as error:
            fault(root, name or 'olay', error)
            pass
    if name == 'PreToolUse':
        try:
            reason = guard(event, tree, root)
        except Exception as error:
            fault(root, 'engel', error)
            reason = critical(event, tree)
        if reason:
            print(json.dumps({'hookSpecificOutput': {'hookEventName': 'PreToolUse', 'permissionDecision': 'deny',
                                                     'permissionDecisionReason': reason}}, ensure_ascii=False))
        elif not tree and not event.get('agent_id') and provider == 'claude':
            # Yalnız yöneticinin kendi araç çağrısında: worker ve alt agent proje sahibinin mesajını almaz.
            try:
                news = incoming(root)
            except Exception as error:
                fault(root, name or 'olay', error)
                news = None
            if news:
                print(json.dumps({'hookSpecificOutput': {'hookEventName': 'PreToolUse', 'additionalContext': ('[Roku Project]\n' + news)[:LIMIT * 2]}},
                                 ensure_ascii=False))
        return 0
    if name == 'SessionStart':
        source = event.get('source') or 'startup'
        if not tree:
            try:  # birleşim kapısının Git hook'ları yerinde olsun; başkasının hook'una dokunulmaz
                sys.path.insert(0, str(Path(__file__).resolve().parent))
                import kapi
                foreign = kapi.install(root).get('baskasinin') or []
            except Exception as error:
                foreign = []
                fault(root, 'kapı kurulumu', error)
            lines = card(root, tree, source)
            if foreign:
                lines.append('Birleşim kapısı Git düzeyinde kurulamadı: projenin kendi ' + ', '.join(foreign) + ' hook\'u var. Kapı yalnız '
                             'erken uyarıyla çalışıyor; proje sahibine söyle (kendi hook\'undan `python3 scripts/core/kapi.py ref|merge` çağrılabilir).')
            context(name, lines)
            return 0
        context(name, card(root, tree, source))
    elif name == 'PreCompact' and provider == 'claude':
        # Claude'da bu metin özetin nasıl çıkarılacağına talimat olur; Codex'te karşılığı yoktur.
        print('Özette şunları koru: rol (yönetici ya da worker), açık planın kodu ve durumu, açık lane ve görev kodu, '
              'brief kapsamı ve izinli yollar, proje sahibinin verdiği kararlar ve cevap bekleyen sorular, '
              'tamamlanan ve kalan adımlar, doğrulanmayan katmanlar.')
    elif name == 'UserPromptSubmit':
        prompt = event.get('prompt') or ''
        news = None
        if not tree and not event.get('agent_id') and provider == 'claude':
            try:
                news = incoming(root)
            except Exception as error:
                fault(root, name or 'olay', error)
                news = None
        lines = [news] if news else []
        if not tree and not event.get('agent_id'):
            try:  # proje sahibi geldi: RokuOS'tan çekme zamanı geldiyse (yarım saatte bir) hatırlatılır
                sys.path.insert(0, str(Path(__file__).resolve().parent))
                import rokuos_cek
                pull = rokuos_cek.due(root, remind=True)
                if pull:
                    lines.append(pull)
            except Exception as error:
                if (root / '.roku-local/rokuos-cekme.json').is_file():
                    fault(root, 'RokuOS çekme', error)
        if not news and not tree and PLAN_WORDS.search(prompt):
            lines.append('Proje sahibi plan istedi. Kod ya da içerik yazmadan önce planı aç: '
                         '`python3 scripts/izleme/izleme.py plan yeni --title "…" --kind software|research|marketing|general`. '
                         'Açılan HTML dosyasını orchestration/protocols/planning.md kurallarına göre doldur, '
                         'sonra `python3 scripts/izleme/izleme.py plan onaya-sun <kod>` ile onaya sun ve cevabı arka planda bekle. Onaydan önce brief açma.')
        if not tree and not event.get('agent_id'):
            try:  # proje sahibi geldi: uzaklaştıysa, bitirdiyse ya da mola verdiyse çalışma oturumu buna uyar
                sys.path.insert(0, str(Path(__file__).resolve().parent))
                import calisma
                note = calisma.arrive(root, prompt)
                if note:
                    lines.append(note)
            except Exception as error:
                if (root / '.roku-local/active.json').is_file():
                    fault(root, 'çalışma oturumu', error)
        if lines:
            context(name, lines)
    elif name == 'SubagentStart':
        context(name, ['Bir alt agent olarak başlatıldın: yalnız sana verilen brief ve kapsamda çalış. '
                       'Push yok, reset --hard yok, sır dosyası okunmaz, başka agent başlatma. '
                       'Proje sahibine soru sorma; soruyu seni başlatan yöneticiye raporla.'])
    elif name == 'Stop':
        try:
            reason = unfinished(root, tree, event)
        except Exception as error:
            fault(root, name or 'olay', error)
            reason = None
        if not reason and not tree and not event.get('agent_id') and provider == 'claude':
            try:  # tur biterken panoda bekleyen mesaj varsa yönetici durmadan onu da ele alır
                reason = incoming(root)
            except Exception as error:
                fault(root, name or 'olay', error)
                reason = None
        if not tree and not event.get('agent_id'):
            try:  # tur biterken çalışma oturumu görevlerin durumuna uysun; aynı durakta bir kez
                sys.path.insert(0, str(Path(__file__).resolve().parent))
                import calisma
                if not reason and not event.get('stop_hook_active'):
                    reason = calisma.reminder(root)
                calisma.seen(root)
            except Exception as error:
                if (root / '.roku-local/active.json').is_file():
                    fault(root, 'çalışma oturumu', error)
        if (not reason and not tree and not event.get('agent_id') and provider == 'claude'
                and not event.get('stop_hook_active') and not os.environ.get('ROKU_BEKCI')):
            try:  # pano açıkken masadaki yönetici panoyu dinler; panodan yazılan mesaj ayrı oturuma değil ona gelir
                reason = listen_reminder(root)
            except Exception as error:
                fault(root, name or 'olay', error)
                reason = None
        if not tree and not event.get('agent_id'):
            turn = root / '.roku-local/izleme/nabiz/yonetici-tur'
            try:  # tur bitti: iz silinir; durdurulmadıysa (devam edecek) tazelenir
                turn.touch() if reason else turn.unlink()
            except OSError:
                pass
        if reason:
            print(json.dumps({'decision': 'block', 'reason': '[Roku Project] ' + reason}, ensure_ascii=False))
        elif tree:
            try:
                board(root, tree, event, False)
            except Exception as error:
                fault(root, name or 'olay', error)
                pass
    return 0


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    provider = argv[0] if argv and argv[0] in ('claude', 'codex') else 'claude'
    event = {}
    try:
        raw = sys.stdin.read()
        try:
            event = json.loads(raw) if raw.strip() else {}
        except ValueError:
            return 0  # bozuk girdi hook'un hatası değildir; kaydedilmez
        event = event if isinstance(event, dict) else {}
        return handle(event, provider)
    except Exception as error:
        try:
            root, _ = find_root(event.get('cwd') or os.getcwd())
            if root is not None:
                fault(root, 'hook', error)
        except Exception:
            pass
        return 0  # hook bozulursa iş durmaz; hata kaydedilir


if __name__ == '__main__':
    sys.exit(main())
