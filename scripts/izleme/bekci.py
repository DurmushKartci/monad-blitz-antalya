"""Bekçi: proje sahibinin panodan yazdığı mesajları yönetici oturumuna iletir.

Proje sahibi panonun Yönetici sohbetinden yazar; mesaj kuyruğa düşer. Bu süreç kuyruğu izler, her mesajda
yöneticiyi aynı oturumdan devam ettirir ve cevabı panoya yazar. Pano açılırken bekçiyi kendisi başlatır
(`--panoyla`); pano kapanınca bekçi elindeki turu bitirip çıkar. Bilgisayarın başındaki yönetici oturumu panoyu
dinliyorsa (`izleme.py dinle`) ya da turu sürüyorsa bekçi mesajı almaz: mesaj o oturuma gider. Bekçi yalnız
masada panoyu dinleyen bir yönetici yokken yedek olarak kendi oturumunu açar. Yönetici başında kimse olmadan çalıştığı için izin
sormaz. Mesaj metni komut satırına değil standart girdiye verilir; süreç listesinde görünmez.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import shutil
import subprocess
import threading
import time

BEAT = 5
PANO_GRACE = 30   # saniye: panoyla başlayan bekçi, pano bu kadar süre kapalı kalırsa çıkar (yeniden başlatma bunu aşmaz)
EFFORTS = ('low', 'medium', 'high', 'xhigh', 'max')
PREFACE = ('(Bu mesaj proje sahibinden, panonun Yönetici sohbetinden geldi; cevabın panoda gösterilir. Ondan karar '
           'gerekiyorsa her zamanki gibi panoya soru ekle. Bilgisayarda açık başka bir yönetici oturumu olabilir: '
           'süren işi panodaki durumdan oku, başlamış bir işi ikinci kez başlatma. Bu turda `izleme.py dinle` başlatma; '
           'sonraki mesajı yine bekçi getirir.)\n\n')


def seen_manager(store):
    """Yöneticinin en son gerçekte çalıştığı Claude modeli ve effort'u (hook dökümden yazar); yoksa (None, None)."""
    try:
        row = json.loads(store.path('kimlikler.json').read_text(encoding='utf-8'))['yönetici']
        model, effort = str(row.get('model') or ''), row.get('effort')
        return (model if model.startswith('claude') else None), (effort if effort in EFFORTS else None)
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return None, None


def available(root):
    """Pano bekçiyi kendiliğinden başlatabilir mi? `claude` komutu ve Claude yönetici modeli gerekir."""
    return bool(shutil.which('claude')) and default_model(root) is not None


def default_model(root):
    try:
        models = json.loads((Path(root) / 'orchestration/policies/models.json').read_text(encoding='utf-8'))['managerModels']
        return next(m for m in models if str(m).startswith('claude'))
    except (OSError, ValueError, KeyError, StopIteration):
        return None


def run_claude(root, message, model, session, limit=None, effort=None):
    """Yöneticiyi bir tur çalıştırır. (tamam mı, cevap, oturum kimliği, maliyet, tur hiç başlamadı mı) döndürür."""
    binary = shutil.which('claude')
    if not binary:
        return False, 'Bu makinede `claude` komutu bulunamadı; bekçi yöneticiyi başlatamıyor.', session, None, False
    command = [binary, '-p', '--output-format', 'json', '--permission-mode', 'bypassPermissions']
    if model:
        command += ['--model', model]
    if effort:
        command += ['--effort', effort]
    if session:
        command += ['--resume', session]
    # Arka plandaki alt agent'lar tur bitince kesilmesin: yönetici işi bitene kadar süreç yaşar.
    # ROKU_BEKCI: hook ve `dinle` komutu bu turun bekçiden geldiğini bilir; burada pano dinlenmez.
    env = dict(os.environ, CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS='0', ROKU_BEKCI='1')
    try:
        done = subprocess.run(command, input=PREFACE + message, capture_output=True, text=True, cwd=str(root), env=env, timeout=limit)
    except subprocess.TimeoutExpired:
        return False, f'Yönetici {limit / 3600:.1f} saat içinde bitirmedi; oturum durduruldu. İş yarım kalmış olabilir.', session, None, False
    try:
        data = json.loads(done.stdout)
        if not isinstance(data, dict):
            raise ValueError
        reply = str(data.get('result') or '').strip() or '(Yönetici metin yazmadan bitirdi.)'
        return not data.get('is_error') and done.returncode == 0, reply, data.get('session_id') or session, data.get('total_cost_usd'), False
    except ValueError:
        # Araç tur sonucu yazmadan çıktı: oturum hiç başlamadı (ör. sürdürülecek oturum bulunamadı).
        tail = (done.stderr or done.stdout or '').strip()[-1500:]
        return False, f'Yönetici oturumu çalışmadı (çıkış kodu {done.returncode}).\n{tail}', session, None, True


def process(store, model=None, runner=run_claude, limit=None):
    """Sıradaki mesajı işler; mesaj yoksa False döner."""
    if store.manager_busy() or store.listening():
        # Bilgisayardaki yönetici turunun ortasında ya da panoyu dinliyor: mesaj ona gider, ikinci yönetici açılmaz.
        return False
    row = store.claim_message()
    if row is None:
        return False
    import kapi
    if kapi.owner_key(store.root) and kapi.verified(store.root, 'mesaj', row) is not True:
        # Proje sahibi şifre koyduysa yalnız panonun imzaladığı mesaj onun sözüdür.
        store.finish_message(row['id'], 'hata', 'Bu mesaj doğrulanamadı (panonun imzası yok ya da proje sahibi panoya giriş yapmamış); yöneticiye iletilmedi.')
        return True
    state = store.path('bekci-oturum.json')
    try:
        session = json.loads(state.read_text(encoding='utf-8')).get('session')
    except (OSError, ValueError):
        session = None
    ok, reply, new_session, cost, unstarted = runner(store.root, row['text'], model, session, limit)
    if not ok and session and unstarted:
        # Eski oturum hiç açılamadıysa (silinmiş, bozulmuş) bir kez yeni oturumla denenir. Tur başlayıp
        # yarıda kesildiyse yeniden denenmez: yarım iş iki kez yapılmaz.
        ok, reply, new_session, cost, _ = runner(store.root, row['text'], model, None, limit)
    if new_session:
        state.write_text(json.dumps({'session': new_session}), encoding='utf-8')
    store.finish_message(row['id'], 'bitti' if ok else 'hata', reply, cost)
    return True


def recover(store):
    """Bekçi mesaj işlerken kesildiyse o mesaj yeniden çalıştırılmaz; yarım iş iki kez yapılmasın."""
    for row in store.messages():
        if row['status'] == 'isleniyor':
            store.finish_message(row['id'], 'hata', 'Bekçi bu mesajı işlerken kesildi. Yönetici işi yarıda bırakmış olabilir; '
                                                    'durumu panodan kontrol et ve gerekiyorsa mesajı yeniden gönder.')


def main(store, model=None, once=False, runner=run_claude, limit=None, effort=None, alive=None):
    """`alive` verilirse (panoyla başlatıldı) pano kapalı kaldığında bekçi boştayken çıkar."""
    if runner is run_claude:
        asked_model, asked_effort = model, effort

        def runner(root, message, model, session, limit=None):
            # Açıkça verilmediyse yönetici en son hangi model ve effort'la çalıştıysa bekçi de onu kullanır.
            seen_model, seen_effort = seen_manager(store)
            return run_claude(root, message, asked_model or seen_model or model, session, limit, asked_effort or seen_effort)
    marker = store.path('bekci.json')
    try:
        other = json.loads(marker.read_text(encoding='utf-8'))
        if time.time() - other['at'] <= 4 * BEAT and other['pid'] != os.getpid():
            raise SystemExit('Bu proje için bir bekçi zaten çalışıyor.')
    except (OSError, ValueError, KeyError, TypeError):
        pass
    store.folder.mkdir(parents=True, exist_ok=True)
    model = model or default_model(store.root)
    stop = threading.Event()

    def beat():
        while not stop.is_set():
            marker.write_text(json.dumps({'pid': os.getpid(), 'at': time.time(), 'model': model}), encoding='utf-8')
            stop.wait(BEAT)

    threading.Thread(target=beat, daemon=True).start()
    try:
        import signal

        def leave(*_):
            raise KeyboardInterrupt
        signal.signal(signal.SIGTERM, leave)  # durdurulunca izini silsin
    except ValueError:
        pass  # ana iş parçacığı değilse (test) sinyal kurulmaz
    gone = None
    try:
        recover(store)
        while True:
            if not process(store, model, runner, limit):
                if once:
                    return
                if alive is not None:
                    if alive():
                        gone = None
                    else:
                        gone = gone or time.time()
                        if time.time() - gone > PANO_GRACE:
                            return
                time.sleep(2)
    except KeyboardInterrupt:
        pass
    finally:
        stop.set()
        try:
            marker.unlink()
        except OSError:
            pass
