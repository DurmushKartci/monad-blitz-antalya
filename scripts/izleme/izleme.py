#!/usr/bin/env python3
"""Yerel durum ve soru panosu; Python 3.11+, yalnız standart kütüphane."""
from __future__ import annotations

import argparse
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import signal
import socket
import threading
import subprocess
import sys
import time
import urllib.request
from uuid import uuid4
from urllib.parse import urlsplit, parse_qs

from zoneinfo import ZoneInfo

from bilgi_grafi import build_graph
from gorevler import task_summary
import planlar
from ekip import team_summary
import git_agaci
import beyin
import toplantilar
import rehber
import maliyet
import onizleme
import ilerleme
import uzak
import ekler
import push
import lakap
from ekip import tasks as all_tasks

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'coordination'))
import worktrees

SWEEP_EVERY = 6 * 3600
QUESTION_KINDS = ('karar', 'plan', 'birlesim')
PLAN_ANSWERS = {'Onayla': 'onayli', 'Değişiklik iste': 'taslak'}

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'core'))
from roku_project import ROOT, project_lock, read_json, write_json, write_text
import test_kaydi

SILENT_AFTER = 600  # saniye: "çalışıyor" görünen satır bu kadar süredir iz bırakmadıysa panoda sessiz görünür
STATUSES = {'calisiyor', 'bekliyor', 'revize', 'bitti', 'hata', 'sirada', 'durdu'}
STATIC = Path(__file__).with_name('static')
LIMIT = 64 * 1024
ASSETS = {'pano.css': 'text/css; charset=utf-8', 'pano.js': 'text/javascript; charset=utf-8', 'onest.woff2': 'font/woff2',
          'plan.css': 'text/css; charset=utf-8', 'plan.js': 'text/javascript; charset=utf-8',
          'md.js': 'text/javascript; charset=utf-8',
          **{name + '.js': 'text/javascript; charset=utf-8' for name in (
              'bekleyenler', 'belge', 'beyin', 'durum', 'ekip', 'giris', 'git', 'graf', 'maliyet', 'onizleme', 'kisiler', 'planlar', 'sorular', 'testler', 'toplantilar', 'sohbet')}}  # sayfaların kendi betikleri; sohbet her sayfada
PAGES = {'/': 'durum.html', '/sorular': 'sorular.html', '/graf': 'graf.html', '/planlar': 'planlar.html', '/ekip': 'ekip.html', '/git': 'git.html', '/kararlar': 'beyin.html', '/arastirmalar': 'beyin.html',
         '/belgeler': 'beyin.html', '/testler': 'testler.html', '/toplantilar': 'toplantilar.html', '/kisiler': 'kisiler.html', '/bekleyenler': 'bekleyenler.html', '/maliyet': 'maliyet.html', '/onizleme': 'onizleme.html', '/yonetici': 'yonetici.html'}
LOGOS = {'logo.svg': 'image/svg+xml', 'logo.png': 'image/png', 'logo.webp': 'image/webp', 'logo.jpg': 'image/jpeg'}
LOGO_LIMIT = 1024 * 1024
PUSH_ICONS = {f'/ikon/{size}.png': size for size in push.ICON_SIZES}
WATCH_FRESH = 5  # saniye: bekleyen agent bu süre içinde iz bırakmadıysa dinlemiyor sayılır
LISTEN_GRACE = 90  # saniye: masadaki yönetici panoyu bu kadar önce dinliyorduysa bekçi mesajı almaz; ona bırakır
DEFAULT_PORT = 4590
# Tarayıcı sesi sayfada bir tıklama olmadan çalmaz (her sayfa yüklemesinde yeniden kilitlenir); o zaman sesi pano
# bilgisayarda çalar. Yalnız bu bilgisayardaki panonun isteğiyle; uzaktaki telefon bilgisayarı öttüremez.
SOUND_FILES = {'bekleyen': ('/System/Library/Sounds/Glass.aiff', '/usr/share/sounds/freedesktop/stereo/message-new-instant.oga'),
               'tamam': ('/System/Library/Sounds/Hero.aiff', '/usr/share/sounds/freedesktop/stereo/complete.oga')}
SOUND_GAP = 3.0
_sound_at = [0.0]


def push_subject(store):
    """VAPID iletişim adresi: panonun uzak alan adı (kişisel e-posta kullanılmaz)."""
    host = uzak.load(store.folder).get('host')
    return f'https://{host}' if host else 'mailto:pano@roku-project.invalid'


def play_sound(name):
    """Sistem sesini arka planda çalar; çok sık istek ve oynatıcısız makine sessizce geçilir."""
    if name not in SOUND_FILES:
        raise ValueError('Bilinmeyen ses')
    if os.environ.get('ROKU_PANO_SES') == 'kapali':
        return {'ok': False, 'reason': 'kapali'}
    now = time.monotonic()
    if now - _sound_at[0] < SOUND_GAP:
        return {'ok': False, 'reason': 'yakin'}
    import shutil
    player = shutil.which('afplay') or shutil.which('paplay')
    path = next((x for x in SOUND_FILES[name] if Path(x).is_file()), None)
    if not player or not path:
        return {'ok': False, 'reason': 'oynatici-yok'}
    _sound_at[0] = now
    subprocess.Popen([player, path], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                     start_new_session=True)
    return {'ok': True}


UPLOAD_DEADLINE = 600   # saniye: tek dosya yüklemesinin en uzun süresi
MESSAGE_LIMIT = 8000   # proje sahibinin panodan yazdığı tek mesajın üst sınırı (karakter)
IMAGE_LIMIT = 8 * 1024 * 1024   # panoya konan tek görüntünün üst sınırı
IMAGE_KEEP = 20                  # saklanan görüntü sayısı; eskisi silinir
IMAGE_TYPES = {'png': 'image/png', 'jpg': 'image/jpeg', 'webp': 'image/webp'}
MANAGER_GAP = 120      # saniye: yönetici komutu ile ondan önceki son hook izi arasında bundan fazlası varsa oturum bağlı değildir
TURN_FRESH = 600       # saniye: yönetici turu izi bu süre yenilenmediyse tur kesilmiş sayılır
KEEPER_FRESH = 20      # saniye: bekçi bu süre içinde iz bırakmadıysa çalışmıyor sayılır


def resolve_root(explicit=None):
    if explicit is not None:
        return Path(explicit).resolve(), '--root'
    if os.environ.get('ROKU_IZLEME_ROOT'):
        return Path(os.environ['ROKU_IZLEME_ROOT']).resolve(), 'ROKU_IZLEME_ROOT'
    try:
        common = subprocess.run(
            ['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'],
            cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
        # Linked worktree .git'i bir dosyadır; normal repo bir dizin kullanır.
        if (ROOT / '.git').is_file():
            return Path(common).resolve().parent, 'linked worktree: git-common-dir üst dizini'
    except (OSError, subprocess.CalledProcessError) as exc:
        return ROOT, f'ROOT (git çağrısı başarısız: {type(exc).__name__})'
    return ROOT, 'ROOT (linked worktree değil)'


def now():
    return datetime.now(ZoneInfo('Europe/Istanbul')).isoformat()


def text(value, label, required=False):
    if not isinstance(value, str) or (required and not value.strip()):
        raise ValueError(f'{label}: boş olmayan metin gerekli' if required else f'{label}: metin gerekli')
    return value.strip()


class QuestionChanged(ValueError):
    pass


class Store:
    def __init__(self, root):
        self.root = Path(root).resolve()
        self.folder = self.root / '.roku-local/izleme'
        self.mutex = threading.RLock()

    def path(self, name):
        return self.folder / name

    def read(self, name, default):
        """Git dışı kayıt dosyası; yoksa ya da bozuksa varsayılan döner, pano çökmez."""
        path = self.path(name)
        try:
            data = read_json(path) if path.exists() else default
        except (OSError, ValueError):
            return default
        return data if isinstance(data, type(default)) else default

    sign_key = None   # yalnız çalışan panonun belleğinde; proje sahibi giriş yapınca dolar

    def owner_lock(self):
        """Onay kanalının durumu: 'yok' (şifre konmamış), 'kilitli' (şifre var, bu pano açıldığından beri giriş yok), 'acik'."""
        if not uzak.load(self.folder).get('password'):
            return 'yok'
        return 'acik' if self.sign_key else 'kilitli'

    def verify(self, kind, record):
        """Kaydın imzası bu panonun anahtarıyla tutuyor mu? Anahtar yoksa None."""
        if not self.sign_key or not isinstance(record, dict) or kind not in ('cevap', 'mesaj'):
            return None
        import hmac
        return hmac.compare_digest(str(record.get('sig') or ''), uzak.sign(self.sign_key, kind, record))

    def records(self):
        """Verilmiş cevaplar; yarım yazılmış ya da bozuk satır atlanır, pano onun yüzünden düşmez."""
        rows = []
        try:
            for line in self.path('cevaplar.jsonl').read_text(encoding='utf-8').splitlines():
                try:
                    row = json.loads(line)
                except ValueError:
                    continue
                if isinstance(row, dict):
                    rows.append(row)
        except OSError:
            pass
        return rows

    def questions(self):
        questions = self.read('sorular.json', [])
        # Günlük önce yazılır. Kesintiden sonra soru görünümü günlükten uzlaştırılır.
        for answer in self.records():
            for q in questions:
                if q['id'] == answer['id'] and q['status'] == 'open' and q.get('key') and q['key'] == answer.get('key'):
                    q.update(status='answered', answer=answer)
        return questions

    def project(self):
        try:
            data = read_json(self.root / '.roku/project.json')
        except (OSError, ValueError):
            data = {}
        return {'name': data.get('name') or self.root.name, 'kind': data.get('kind') or '', 'modules': data.get('modules') or [],
                'localProjectId': data.get('localProjectId') or '', 'logo': self.logo() is not None}

    def logo(self):
        """Projenin logosu: design/assets/logo.{svg,png,webp,jpg}; yoksa None."""
        folder = self.root / 'design/assets'
        for name, content_type in LOGOS.items():
            path = folder / name
            try:
                if path.is_file() and not path.is_symlink() and path.stat().st_size <= LOGO_LIMIT:
                    return path, content_type
            except OSError:
                continue
        return None

    def cursor(self):
        return self.read('cevap-imleci.json', {'offset': 0})['offset']

    def watching(self):
        """Bir agent şu an `cevaplar --bekle` ile cevap bekliyor mu?"""
        try:
            return time.time() - read_json(self.path('izleyici.json'))['at'] <= WATCH_FRESH
        except (OSError, ValueError, KeyError, TypeError):
            return False

    def listening(self, fresh=LISTEN_GRACE):
        """Masadaki yönetici panoyu `dinle` ile dinliyor mu, ya da az önce dinliyordu ve mesajı işliyor mu?

        Dinleyici mesajı alınca çıkar; yönetici işi bitirip dinlemeyi yeniden başlatana kadar bekçi araya girmez.
        Oturum kapandıysa iz doksan saniyede eskir ve mesajı bekçi alır."""
        try:
            return time.time() - read_json(self.path('dinleyici.json'))['at'] <= fresh
        except (OSError, ValueError, KeyError, TypeError):
            return False

    def take_messages(self):
        """Bekleyen pano mesajlarını dinleyen yöneticiye verir: "iletildi" yapar ve döndürür.

        Proje sahibi şifre koyduysa yalnız panonun imzaladığı mesaj onun sözüdür; imzasız mesaj iletilmez,
        doğrulanamayan (pano kapalı) mesaj sırada kalır."""
        import kapi
        with self.mutex, project_lock(self.root):
            rows = self.messages()
            waiting = [r for r in rows if r.get('status') == 'bekliyor']
            if not waiting:
                return []
            if kapi.owner_key(self.root):
                kept = []
                for row in waiting:
                    state = kapi.verified(self.root, 'mesaj', row)
                    if state is False:
                        row.update(status='hata', reply='Bu mesaj panonun imzasını taşımıyor; panodan yazılmamış, yöneticiye iletilmedi.')
                    elif state is True:
                        kept.append(row)
                waiting = kept
            for row in waiting:
                row.update(status='iletildi', deliveredAt=now())
            write_json(self.path('mesajlar.json'), rows)
            return [{'id': r['id'], 'at': r.get('at'), 'text': r.get('text', '')} for r in waiting]

    def snapshot(self):
        with self.mutex, project_lock(self.root):
            data = self.read('durum.json', {'workers': [], 'events': [], 'updatedAt': None})
            done = self.done_tasks()
            seen = self.read('kimlikler.json', {})
            seen = seen if isinstance(seen, dict) else {}
            data['workers'] = lakap.assign([self.settled(self.with_silence(self.known(w, seen)), done)
                                            for w in data.get('workers', [])], self.task_sizes())
            moves = self.read('hareketler.json', {}).get('items') or []
            try:  # en son hareketin yaşı (saniye): kenar çubuğu "çalışıyor" bilgisini buradan verir
                idle = max(0, int(time.time() - datetime.fromisoformat(moves[-1]['at']).timestamp())) if moves else None
            except (ValueError, KeyError, TypeError):
                idle = None
            data.update(lastMoveAgo=idle, keeper=self.keeper(), managerLinked=self.manager_linked(), ownerLock=self.owner_lock())
            try:  # hook'un son bir gündeki kendi hataları; sıfırdan büyükse engel ya da kayıt eksik çalışıyor olabilir
                day = datetime.now(ZoneInfo('UTC')) - timedelta(days=1)
                data['hookErrors'] = sum(1 for line in self.path('hook-hatalari.jsonl').read_text(encoding='utf-8').splitlines()
                                         if datetime.fromisoformat(json.loads(line)['at']) >= day)
            except (OSError, ValueError, KeyError, TypeError):
                data['hookErrors'] = 0
            return {**data, 'events': data['events'][-15:], 'watching': self.watching(),
                    'openQuestions': sum(q['status'] == 'open' for q in self.questions()), 'serverNow': now()}

    def task_sizes(self):
        try:
            return {task['code']: task['size'] for task in all_tasks(self.root)}
        except Exception:
            return {}

    def done_tasks(self):
        try:
            from gorevler import DONE
            return {task['code'] for task in all_tasks(self.root) if task.get('status') in DONE}
        except Exception:
            return set()

    @staticmethod
    def known(worker, seen):
        """Satırda "bilinmiyor" kalan model ya da effort, hook'un agent'ın dökümünde gördüğüyle doldurulur."""
        row = seen.get(worker.get('worker')) if isinstance(worker.get('worker'), str) else None
        if not isinstance(row, dict):
            return worker
        fill = {k: row[k] for k in ('model', 'effort') if row.get(k) and worker.get(k) in (None, '', 'bilinmiyor')}
        return {**worker, **fill} if fill else worker

    def settled(self, worker, done):
        """Bekleyen ya da durmuş satır, işi kapandıysa ya da ağacı silindiyse "bitti" görünür.

        Kayıt değiştirilmez; yalnız gösterim. Görevi biten ya da ağacı kaldırılmış bir worker'ı kimse beklemiyordur.
        """
        if worker.get('status') not in ('bekliyor', 'durdu'):
            return worker
        name = str(worker.get('worker') or '')
        gone = name.startswith('lane-') and not (self.root / '.worktrees' / name).is_dir()
        if worker.get('task') in done or gone:
            return {**worker, 'status': 'bitti'}
        if worker.get('status') == 'bekliyor' and worker.get('event') == 'oturum durdu':
            # Oturumu kapanmış agent kimseyi beklemiyor; "Bekliyor" yanlış okunuyordu. Teslim ettiyse sıra yöneticide,
            # etmediyse oturum kapandı (alt agent ve inceleyici sonucunu çağırana döndürür).
            return {**worker, 'status': 'teslim' if worker.get('step') == 3 else 'kapandi'}
        return worker

    def with_silence(self, worker):
        """`calisiyor` satırı uzun süredir iz bırakmadıysa kaç dakikadır sessiz olduğunu ekler.

        Durum değiştirilmez: uzun süren tek bir komut da sessiz görünür; karar okuyana kalır.
        """
        if worker.get('status') != 'calisiyor' or not worker.get('pulse'):
            return worker
        folder, key = self.path('nabiz'), str(worker['pulse'])
        for name in (key, key.split('.')[0]):  # önce çağrının kendi izi, yoksa oturumunki
            try:
                quiet = time.time() - (folder / name).stat().st_mtime
            except OSError:
                continue
            return {**worker, 'silentMinutes': int(quiet // 60)} if quiet >= SILENT_AFTER else worker
        return worker

    def get_questions(self):
        with self.mutex, project_lock(self.root):
            questions, cursor = self.questions(), self.cursor()
            order = {(a['id'], a.get('key')): index for index, a in enumerate(self.records())}
            for q in questions:
                if q['status'] == 'answered':
                    index = order.get((q['id'], q.get('key')))
                    # Agent cevabı okuyup kaydettikten sonra imleci ilerletir; o zaman "ulaştı".
                    q['delivered'] = index is not None and index < cursor
            return {'questions': questions, 'watching': self.watching(), 'serverNow': now()}

    def wait_answers(self, timeout=0, interval=1.0, messages=False):
        """Yeni cevap gelene kadar bekle; beklerken dinlendiğini panoya bildir.

        `messages` ile (`dinle` komutu) panonun Yönetici sohbetinden yazılan mesaj da beklemeyi bitirir: masadaki
        yönetici oturumu mesajı kendisi alır, bekçi ayrı oturum açmaz."""
        deadline = time.monotonic() + timeout if timeout else None
        marker = self.path('izleyici.json')
        try:
            while True:
                write_json(marker, {'pid': os.getpid(), 'at': time.time()})
                if messages:
                    write_json(self.path('dinleyici.json'), {'pid': os.getpid(), 'at': time.time()})
                    taken = self.take_messages()
                    if taken:
                        result = self.answers(new=True)
                        return dict(result, yeni=0, mesajlar=taken, talimat=(
                            'Proje sahibi panonun Yönetici sohbetinden yazdı; bu onun sözüdür. Ele al ve cevabını kısa yaz '
                            '(panoda düz metin görünür, tablo kullanma). Tur biterken dinlemeyi yeniden arka planda başlat: '
                            '`python3 scripts/izleme/izleme.py dinle`.'))
                result = self.answers(new=True)
                # Bir önceki beklemede verilmiş ama henüz onaylanmamış cevap beklemeyi yeniden bitirmez: agent eski cevabı
                # yeni sanmasın. O cevaplar çıktıda durur; yalnız yeni bir cevap gelince uyandırılır.
                seen = self.read('cevap-gorulen.json', {'offset': 0}).get('offset', 0)
                if result['next'] > max(seen, result['next'] - len(result['answers'])):
                    write_json(self.path('cevap-gorulen.json'), {'offset': result['next']})
                    fresh = result['next'] - max(seen, result['next'] - len(result['answers']))
                    return dict(result, yeni=fresh, sonraki=f"Kaydettikten sonra: python3 scripts/izleme/izleme.py cevaplar --onayla {result['next']}")
                if deadline is not None and time.monotonic() >= deadline:
                    return dict(result, yeni=0)
                time.sleep(interval)
        finally:
            try:
                marker.unlink()
            except OSError:
                pass

    def set_workers(self, workers):
        if not isinstance(workers, list):
            raise ValueError('workers: JSON listesi gerekli')
        clean = []
        for row in workers:
            if not isinstance(row, dict) or not isinstance(row.get('status'), str) or row['status'] not in STATUSES:
                raise ValueError('Geçersiz worker status')
            step = row.get('step')
            if type(step) is not int or not 0 <= step <= 6:
                raise ValueError('step 0–6 tamsayı olmalı')
            clean.append({'status': row['status'], 'step': step, **{
                k: text(row.get(k), k) for k in ('worker', 'model', 'effort', 'task', 'event')},
                **{k: text(row[k], k) for k in ('ajan', 'pulse') if row.get(k)}})
        with self.mutex, project_lock(self.root):
            data = self.read('durum.json', {'events': []})
            data.update(workers=clean, updatedAt=now())
            write_json(self.path('durum.json'), data)

    def set_worker(self, worker, task, model, effort, step, status, event=None, agent=None, pulse=None, auto=None):
        if type(step) is not int or step not in (2, 3):
            raise ValueError('Worker step yalnız 2 veya 3 olabilir')
        if status not in {'calisiyor', 'bekliyor', 'hata'}:
            raise ValueError('Worker durum yalnız calisiyor/bekliyor/hata olabilir')
        row = {'worker': text(worker, 'worker', True), 'task': text(task, 'task', True),
               'model': text(model, 'model', True), 'effort': text(effort, 'effort', True),
               'step': step, 'status': status, 'at': time.time()}
        if agent:
            row['ajan'] = text(agent, 'ajan', True)
        if pulse:
            row['pulse'] = text(pulse, 'pulse', True)
        if event is not None:
            event = text(event, 'olay', True)
        with self.mutex, project_lock(self.root):
            data = self.read('durum.json', {'workers': [], 'events': []})
            if auto is None:
                # Yönetici bir satır açıyor: hook aynı iş için kendi satırını açmışsa (profil adıyla ya da lane ağacının
                # adıyla) o satır bununla birleşir; panoda iki satır kalmaz.
                same = lambda w: w.get('auto') and w['worker'] != row['worker'] and (
                    (agent and w['worker'] == agent) or (not agent and w.get('task') == row['task'] and w.get('status') == 'calisiyor'))
                for old in [w for w in data['workers'] if same(w)][:1]:
                    data['workers'].remove(old)
                    if old.get('status') == 'calisiyor':
                        row.setdefault('pulse', old.get('pulse') or '')
            existing = next((w for w in data['workers'] if w['worker'] == row['worker']), None)
            if auto is not None and (existing is None or existing.get('auto')):
                row['auto'] = bool(auto)
            row = {k: v for k, v in row.items() if v != ''}
            row['event'] = event if event is not None else (existing or {}).get('event', '')
            if existing is None:
                data['workers'].append(row)
            else:
                existing.update(row)
            at = now()
            if event is not None:
                data['events'] = (data['events'] + [{'text': f"{row['worker']}: {event}", 'at': at}])[-200:]
            data['updatedAt'] = at
            write_json(self.path('durum.json'), data)

    def worktrees(self):
        """Lane ağaçlarının durumu; Git çağrıları pahalı olduğu için bir dakika saklanır."""
        cached = getattr(self, '_worktrees', None)
        if cached and time.monotonic() - cached[0] < 60:
            return cached[1]
        try:
            data = {'worktrees': worktrees.inspect(worktrees.main_root(self.root), sizes=True),
                    'idleDays': worktrees.idle_days(self.root), 'mergedHours': worktrees.MERGED_HOURS}
        except Exception:
            data = {'worktrees': [], 'idleDays': worktrees.IDLE_DAYS, 'mergedHours': worktrees.MERGED_HOURS}
        self._worktrees = (time.monotonic(), data)
        return data

    def inbox(self):
        """Proje sahibinin kendisinin yapabileceği, gerçekten onu bekleyen işler: sorular ve onaylar, onay bekleyen planlar,
        karar bekleyen ağaçlar, aktarım sorunları. Düşen testler burada değildir: onları agent düzeltir, Testler sayfasında görünür."""
        questions = [q for q in self.get_questions()['questions'] if q['status'] == 'open']
        asked = {q.get('ref') for q in questions if q.get('kind') == 'plan'}
        every = planlar.list_plans(self.root)
        plans = [p for p in every if p['status'] == 'onay-bekliyor' and p['id'] not in asked]
        trees = [t for t in self.worktrees()['worktrees'] if t['state'] == 'karar-bekliyor']
        sync = []
        try:
            team = team_summary(self.root)
            if team['me'] and team['me']['connection'] == 'baska-hesap':
                sync.append({'kind': 'baska-hesap', 'text': 'Açık RokuOS hesabı bu kişinin bağlı hesabı değil; görevler aktarılmıyor.'})
            for task in team['tasks']:
                if task.get('sync', {}).get('state') == 'catisma':
                    sync.append({'kind': 'catisma', 'text': f"{task['code']}: repo ile RokuOS aynı alanı farklı değiştirmiş.", 'task': task['code']})
        except Exception:
            pass
        # Biten görevler ve tamamlanan planlar bekleyen iş değildir (sayıya girmez); yalnız bildirim için verilir.
        done = {'tasks': [], 'plans': [{'id': p['id'], 'title': p['title']} for p in every if p['status'] == 'tamamlandi']}
        try:
            from gorevler import DONE
            done['tasks'] = [{'code': t['code'], 'title': t['title']} for t in all_tasks(self.root) if t.get('status') in DONE]
        except Exception:
            pass
        return {'questions': questions, 'plans': plans, 'trees': trees, 'sync': sync, 'done': done,
                'total': len(questions) + len(plans) + len(trees) + len(sync), 'watching': self.watching(),
                'ownerLock': self.owner_lock()}

    def event(self, message):
        message = text(message, 'olay', True)
        with self.mutex, project_lock(self.root):
            data = self.read('durum.json', {'workers': [], 'events': []})
            at = now()
            data.update(events=(data['events'] + [{'text': message, 'at': at}])[-200:], updatedAt=at)
            write_json(self.path('durum.json'), data)

    def add_question(self, identifier, title, context='', options=None, recommendation='', kind='karar', ref='', bound=None):
        if not re.fullmatch(r'(?![sS])[-A-Za-z0-9_]{1,64}', identifier):
            raise ValueError('S-öneki olmayan soru id gerekli (ör. Q1)')
        q = {'id': identifier, 'key': str(uuid4()), 'title': text(title, 'başlık', True), 'context': text(context, 'bağlam'),
             'options': [text(o, 'seçenek', True) for o in (options or [])],
             'recommendation': text(recommendation, 'öneri'), 'status': 'open', 'askedAt': now(),
             'kind': kind if kind in QUESTION_KINDS else 'karar', 'ref': text(ref, 'bağ')}
        # Onayın bağlandığı şey: birleşimde commit ve yama kimliği, planda içerik özeti. Cevaba ve imzaya aynen geçer.
        q.update({k: str(v) for k, v in (bound or {}).items() if k in ('commit', 'yama', 'ozet') and v})
        with self.mutex, project_lock(self.root):
            questions = self.questions()
            if any(old['id'] == identifier and old['status'] == 'open' for old in questions):
                raise ValueError('Bu id ile açık soru var')
            # Eski yanıtlar JSONL'de korunur; aynı id yeniden açılabilir.
            questions = [old for old in questions if old['id'] != identifier]
            q['askedAt'] = now()
            write_json(self.path('sorular.json'), questions + [q])

    def close_question(self, identifier, note=''):
        with self.mutex, project_lock(self.root):
            questions = self.questions()
            q = next((q for q in questions if q['id'] == identifier and q['status'] == 'open'), None)
            if q is None:
                raise ValueError('Açık soru bulunamadı')
            q.update(status='closed', closedAt=now(), closeNote=text(note, 'not'))
            write_json(self.path('sorular.json'), questions)

    def answer(self, payload, via=None):
        if not isinstance(payload, dict) or not isinstance(payload.get('answers'), list) or not payload['answers']:
            raise ValueError('Boş olmayan answers listesi gerekli')
        plans = []
        with self.mutex, project_lock(self.root):
            questions = self.questions()
            opened = {q['id']: q for q in questions if q['status'] == 'open'}
            saved, seen = [], set()
            for item in payload['answers']:
                if not isinstance(item, dict):
                    raise ValueError('Geçersiz cevap')
                identifier = text(item.get('id'), 'id', True)
                if identifier not in opened or identifier in seen:
                    raise ValueError('Soru açık değil, bilinmiyor veya cevap yineleniyor')
                seen.add(identifier)
                q = opened[identifier]
                if not q.get('key') or item.get('key') != q['key']:
                    raise QuestionChanged('soru değişti, sayfayı yenile')
                choice, note = text(item.get('choice', ''), 'choice'), text(item.get('note', ''), 'note')
                if not (choice or note) or (choice and choice not in q['options']):
                    raise ValueError('Boş cevap veya geçersiz seçenek')
                answer = {'id': identifier, 'key': q['key'], 'title': q['title'], 'choice': choice, 'note': note, 'at': now()}
                if via:
                    answer['via'] = via  # isteğin geldiği yol (yerel ya da uzak). İz içindir; kimlik değildir, taklit edilebilir
                if q.get('kind') and q.get('kind') != 'karar':
                    answer.update(kind=q['kind'], ref=q.get('ref', ''))
                answer.update({k: q[k] for k in ('commit', 'yama', 'ozet') if q.get(k)})
                if self.sign_key:
                    # İmza kaydın son hâline atılır: neye (hangi commit, hangi plan içeriği) cevap verildiği de imzalıdır.
                    answer['sig'] = uzak.sign(self.sign_key, 'cevap', answer)
                saved.append(answer)
                q.update(status='answered', answer=answer)
                if q.get('kind') == 'plan' and choice in PLAN_ANSWERS:
                    plans.append((q.get('ref', ''), PLAN_ANSWERS[choice]))
            records = self.records() + saved
            write_text(self.path('cevaplar.jsonl'), ''.join(json.dumps(a, ensure_ascii=False) + '\n' for a in records))
            write_json(self.path('sorular.json'), questions)
        # Plan onayı düğmeyle verilir: cevap kaydedildikten sonra planın durumu kendiliğinden değişir.
        for identifier, status in plans:
            try:
                set_plan_status(self.root, identifier, status)
            except ValueError:
                pass
        return {'saved': len(saved)}

    def answers(self, new=False):
        with self.mutex, project_lock(self.root):
            records = self.records()
            if not new:
                return records
            cursor = self.read('cevap-imleci.json', {'offset': 0})['offset']
            return {'answers': records[cursor:], 'next': len(records)}

    def activity(self, after=0):
        """Hook'un yazdığı son hareketler; `after` verilirse yalnız ondan sonrakiler."""
        data = self.read('hareketler.json', {'seq': 0, 'items': []})
        items = [i for i in data.get('items', []) if isinstance(i, dict) and i.get('seq', 0) > after]
        return {'seq': data.get('seq', 0), 'items': items, 'serverNow': now(), 'agents': self.identities()}

    def identities(self):
        """Her agent'ın model ve effort'u: hook'un dökümden gördüğü; yoksa yöneticinin `calisan` ile yazdığı satır."""
        seen = self.read('kimlikler.json', {})
        seen = seen if isinstance(seen, dict) else {}
        out = {}
        for row in self.read('durum.json', {}).get('workers') or []:   # ham satır: gösterimde doldurulan değer kaynak sayılmaz
            name = row.get('worker') if isinstance(row, dict) else None
            if name:
                out[name] = {k: row.get(k) for k in ('model', 'effort') if row.get(k) and row.get(k) != 'bilinmiyor'}
                out[name]['kaynak'] = 'satir'
        for name, row in seen.items():
            if isinstance(row, dict) and (row.get('kaynak') == 'dokum' or name not in out or not out[name].get('model')):
                out[name] = {**out.get(name, {}), **{k: row[k] for k in ('model', 'effort', 'kaynak') if row.get(k)}}
        return out

    def images(self):
        return self.read('goruntuler.json', [])

    def add_image(self, source, title, note=''):
        """Bir ekran görüntüsünü panoya koyar; proje sahibi isterse çağrılır. Dosya kopyalanır, kaynağa dokunulmaz."""
        source = Path(source)
        if source.is_symlink() or not source.is_file():
            raise ValueError('Görüntü dosyası bulunamadı.')
        if source.stat().st_size > IMAGE_LIMIT:
            raise ValueError(f'Görüntü en çok {IMAGE_LIMIT // (1024 * 1024)} MB olabilir.')
        raw = source.read_bytes()
        kind = ('png' if raw.startswith(b'\x89PNG\r\n\x1a\n') else 'jpg' if raw.startswith(b'\xff\xd8\xff')
                else 'webp' if raw[:4] == b'RIFF' and raw[8:12] == b'WEBP' else None)
        if kind is None:
            raise ValueError('Yalnız PNG, JPEG ve WebP görüntü konabilir.')
        row = {'id': uuid4().hex, 'type': kind, 'title': text(title, 'başlık', True)[:120], 'note': text(note, 'not')[:400],
               'bytes': len(raw), 'at': now()}
        folder = self.path('goruntuler')
        with self.mutex, project_lock(self.root):
            folder.mkdir(parents=True, exist_ok=True)
            (folder / f"{row['id']}.{kind}").write_bytes(raw)
            rows = self.images() + [row]
            for old in rows[:-IMAGE_KEEP]:
                try:
                    (folder / f"{old['id']}.{old['type']}").unlink()
                except OSError:
                    pass
            write_json(self.path('goruntuler.json'), rows[-IMAGE_KEEP:])
        return row

    def remove_image(self, identifier):
        with self.mutex, project_lock(self.root):
            rows = self.images()
            found = next((r for r in rows if r['id'] == identifier), None)
            if found is None:
                raise ValueError('Görüntü bulunamadı.')
            try:
                (self.path('goruntuler') / f"{found['id']}.{found['type']}").unlink()
            except OSError:
                pass
            write_json(self.path('goruntuler.json'), [r for r in rows if r['id'] != identifier])

    def image(self, identifier):
        found = next((r for r in self.images() if r['id'] == identifier), None)
        path = self.path('goruntuler') / f"{found['id']}.{found['type']}" if found else None
        return (path, IMAGE_TYPES[found['type']]) if path and path.is_file() and not path.is_symlink() else None

    def manager_linked(self):
        """Yönetici oturumu panoya bağlı mı? True, False ya da None (henüz bilinmiyor).

        Bağlı oturumda her araç çağrısından önce hook iz bırakır. Yönetici panoya komutla yazmış ama öncesinde
        hook izi yoksa oturumun hook'ları yüklü değildir: sözleri ve komutları panoda görünmez.
        """
        def stamp(name):
            try:
                return (self.path('nabiz') / name).stat().st_mtime
            except OSError:
                return None
        seen, wrote = stamp('yonetici'), stamp('yonetici-komut')
        if wrote is not None and (seen is None or wrote - seen > MANAGER_GAP):
            return False
        return True if seen is not None else None

    def manager_wrote(self):
        """Yöneticinin panoya komutla yazdığı an; lane ağacından çalışan worker'ın komutu sayılmaz."""
        try:
            here = Path.cwd().resolve()
            if here.parent.name == '.worktrees' or any(p.parent.name == '.worktrees' for p in here.parents):
                return
            folder = self.path('nabiz')
            folder.mkdir(parents=True, exist_ok=True)
            (folder / 'yonetici-komut').touch()
        except OSError:
            pass

    def manager_busy(self):
        """Bilgisayardaki yönetici oturumu turunun ortasında mı? Hook tur başında iz bırakır, tur bitince siler."""
        try:
            return time.time() - (self.path('nabiz') / 'yonetici-tur').stat().st_mtime <= TURN_FRESH
        except OSError:
            return False

    def keeper(self):
        """Bekçi süreç çalışıyor mu? Kendi dosyasına birkaç saniyede bir iz bırakır."""
        try:
            return time.time() - read_json(self.path('bekci.json'))['at'] <= KEEPER_FRESH
        except (OSError, ValueError, KeyError, TypeError):
            return False

    def messages(self):
        return self.read('mesajlar.json', [])

    def add_message(self, message, via=None, files=None):
        """Proje sahibinin yöneticiye yazdığı mesajı kuyruğa ekler; bekçi sırayla işler.

        Ek dosyalar mesaja yollarıyla girer (yönetici dosyayı yolundan okur); yollar metnin sonuna yazılır."""
        files = ekler.resolve(self.folder, files, local=via != 'uzak')
        message = ekler.compose(text(message if message is not None or not files else '', 'mesaj', not files), files)
        if len(message) > MESSAGE_LIMIT:
            raise ValueError(f'Mesaj en çok {MESSAGE_LIMIT} karakter olabilir')
        row = {'id': str(uuid4()), 'text': message, 'status': 'bekliyor', 'at': now(), **({'via': via} if via else {}),
               **({'files': [{k: f[k] for k in ('name', 'size', 'kind')} for f in files]} if files else {})}
        if self.sign_key:
            row['sig'] = uzak.sign(self.sign_key, 'mesaj', row)
        with self.mutex, project_lock(self.root):
            write_json(self.path('mesajlar.json'), (self.messages() + [row])[-200:])
        return {'id': row['id'], 'keeper': self.keeper()}

    def claim_message(self):
        """Sıradaki bekleyen mesajı işleniyor yapar ve döndürür; yoksa None."""
        with self.mutex, project_lock(self.root):
            rows = self.messages()
            row = next((r for r in rows if r['status'] == 'bekliyor'), None)
            if row is not None:
                row.update(status='isleniyor', startedAt=now())
                write_json(self.path('mesajlar.json'), rows)
            return row

    def finish_message(self, identifier, status, reply='', cost=None):
        with self.mutex, project_lock(self.root):
            rows = self.messages()
            for row in rows:
                if row['id'] == identifier:
                    row.update(status=status, reply=reply[-20000:], finishedAt=now(), cost=cost)
            write_json(self.path('mesajlar.json'), rows)

    def message_view(self):
        with self.mutex, project_lock(self.root):
            return {'messages': self.messages()[-50:], 'keeper': self.keeper(), 'managerLinked': self.manager_linked(), 'managerBusy': self.manager_busy(), 'limit': MESSAGE_LIMIT, 'serverNow': now()}

    def acknowledge(self, offset):
        with self.mutex, project_lock(self.root):
            cursor = self.read('cevap-imleci.json', {'offset': 0})['offset']
            if type(offset) is not int or not cursor <= offset <= len(self.records()):
                raise ValueError('Onay mevcut imleç ile kayıt sayısı arasında olmalı')
            write_json(self.path('cevap-imleci.json'), {'offset': offset})


def ensure_keeper(store):
    """Pano açıkken bekçi de çalışır: yoksa arka planda başlatılır. Başlatıldıysa True."""
    import bekci
    if store.keeper() or not bekci.available(store.root):
        return False
    with store.path('bekci.log').open('ab') as log:
        subprocess.Popen([sys.executable, str(Path(__file__).resolve()), '--root', str(store.root), 'bekci', '--panoyla'],
                         stdin=subprocess.DEVNULL, stdout=log, stderr=log, start_new_session=True)
    return True


def keep_keeper(store, stop):
    while not stop.is_set():
        try:
            ensure_keeper(store)
        except Exception:
            pass   # bekçi başlatılamazsa pano çalışmaya devam eder; sohbet kutusu durumu söyler
        stop.wait(KEEPER_FRESH)


def megabytes(kb):
    return f'{kb / 1024:.0f} MB' if kb else 'boyut bilinmiyor'


def sweep_worktrees(store):
    """Eski lane ağaçlarını siler ve her silmeyi olay günlüğüne yazar; hata panoyu durdurmaz."""
    try:
        result = worktrees.sweep(store.root)
    except Exception:
        return None
    for item in result['removed']:
        store.event(f"Eski çalışma ağacı silindi: {item['name']} ({megabytes(item['sizeKb'])})"
                    + ('; dalı da silindi' if item['branchDeleted'] else '; dalı korunuyor'))
    return result


def after_plan_change(store, status):
    """Plan kapanınca o planın ağaçları hemen silinir; pano kapalıyken de çalışır."""
    if status in worktrees.PLAN_DONE and os.environ.get('ROKU_AGAC_TEMIZLIGI') != 'kapali':
        result = sweep_worktrees(store)
        return [x['name'] for x in result['removed']] if result else []
    return []


def sweep_forever(store, stop):
    while not stop.is_set():
        sweep_worktrees(store)
        stop.wait(SWEEP_EVERY)


def make_server(root, port=4590):
    store = Store(root)

    class Handler(BaseHTTPRequestHandler):
        timeout = 5
        request_deadline = 10

        def handle_one_request(self):
            self.request_started = time.monotonic()
            super().handle_one_request()

        def log_message(self, *_):
            pass

        def reply(self, status, data, content_type='application/json; charset=utf-8', headers=()):
            body = data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False).encode('utf-8')
            self.send_response(status)
            self.send_header('Content-Type', content_type)
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            preview_host = uzak.load(store.folder).get('previewHost')
            frames = "'self' http://127.0.0.1:* http://localhost:*" + (f' https://{preview_host}' if preview_host else '')
            for name, value in headers:
                self.send_header(name, value)
            self.send_header('Content-Security-Policy', f"default-src 'self'; img-src 'self' data:; frame-src {frames}; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
            self.end_headers()
            if self.command != 'HEAD':
                self.wfile.write(body)

        def do_HEAD(self):
            """İzleme araçları için: aynı başlıklar, gövdesiz cevap."""
            self.do_GET()

        def gate(self, public=False):
            """İsteğin kaynağını belirler: 'yerel' ya da 'uzak'. İzin yoksa cevabı yazar ve None döner.

            Yerel istek bugünkü gibi girişsiz çalışır. Tünelden gelen istek ancak uzak erişim tanımlıysa,
            tanımlı alan adına geliyorsa ve geçerli oturum çerezi taşıyorsa kabul edilir.
            """
            config = uzak.load(store.folder)
            kind = uzak.origin_of(self.headers, self.server.server_port, config)
            if kind == 'uzak' and not (uzak.ready(config) and self.headers.get('Host') == config['host']):
                kind = None
            if kind is None:
                self.reply(421, {'error': 'Host reddedildi'})
                return None
            self.remote_config = config
            self.cookie = uzak.cookie_name(kind, self.server.server_port)
            if not store.sign_key:
                self.signed_in()   # pano yeniden başladıysa kilit, proje sahibinin çerezini taşıyan ilk istekte açılır
            if kind == 'uzak' and config.get('access') and not self.headers.get('Cf-Access-Jwt-Assertion'):
                # Kurulum denetimi: Access bu alan adında gerçekten devredeyse her isteğe bu başlığı ekler.
                self.reply(403, {'error': 'Bu alan adında Cloudflare Access devrede görünmüyor; pano Access olmadan açılmayacak biçimde ayarlı.'})
                return None
            if kind == 'uzak' and not public and not self.signed_in():
                if self.command == 'GET' and not urlsplit(self.path).path.startswith('/api/'):
                    self.reply(302, b'', 'text/plain; charset=utf-8', [('Location', '/giris')])
                else:
                    self.reply(401, {'error': 'Giriş gerekli'})
                return None
            return kind

        def signed_in(self, write=False):
            """Bu istek geçerli bir oturum taşıyor mu? Pano yeniden başladıysa oturumu ve imza anahtarını çerezden geri kurar.

            Yazma (`write`) ayrıca imza anahtarını ister: anahtarsız kaydedilen cevap sonradan geçersiz sayılırdı."""
            value = uzak.cookie_value(self.headers.get('Cookie'), self.cookie)
            if not value:
                return False
            if uzak.valid_session(store.folder, value) and (store.sign_key or not write):
                return True
            key = uzak.restore(store.folder, value)
            if key:
                store.sign_key = key
            return bool(key)

        def do_GET(self):
            route = urlsplit(self.path)
            kind = self.gate(public=route.path in ('/giris', '/api/oturum', '/manifest.webmanifest', '/sw.js') or route.path in PUSH_ICONS
                             or (route.path.startswith('/static/') and route.path[8:] in ASSETS))
            if kind is None:
                return
            if route.path == '/giris':
                self.reply(200, (STATIC / 'giris.html').read_bytes(), 'text/html; charset=utf-8')
            elif route.path == '/manifest.webmanifest':
                self.reply(200, json.dumps(push.manifest(store.project()['name']), ensure_ascii=False).encode(), 'application/manifest+json; charset=utf-8')
            elif route.path == '/sw.js':
                self.reply(200, (STATIC / 'sw.js').read_bytes(), 'text/javascript; charset=utf-8', [('Service-Worker-Allowed', '/')])
            elif route.path in PUSH_ICONS:
                self.reply(200, push.icon_png(PUSH_ICONS[route.path]), 'image/png')
            elif route.path == '/api/push':
                self.reply(200, push.summary(store.folder))
            elif route.path == '/api/push/son':
                self.reply(200, push.summary(store.folder).get('last') or {})
            elif route.path == '/api/oturum':
                self.reply(200, {'uzak': kind == 'uzak', 'kilit': store.owner_lock()})
            elif route.path == '/api/mesajlar':
                self.reply(200, store.message_view())
            elif route.path == '/api/goruntuler':
                self.reply(200, {'images': store.images()})
            elif route.path.startswith('/goruntu/') and re.fullmatch(r'[0-9a-f]{32}', route.path[9:]):
                found = store.image(route.path[9:])
                if found:
                    self.reply(200, found[0].read_bytes(), found[1])
                else:
                    self.reply(404, {'error': 'Görüntü bulunamadı'})
            elif route.path == '/api/ilerleme':
                self.reply(200, ilerleme.progress(store.root, store.snapshot().get('workers', []), store.get_questions()['questions']))
            elif route.path == '/api/hareketler':
                after = parse_qs(route.query).get('sonra', ['0'])[0]
                self.reply(200, store.activity(int(after) if after.isdigit() else 0))
            elif route.path == '/api/graf':
                self.reply(200, build_graph(store.root, parse_qs(route.query).get('kopyalar') == ['1']))
            elif route.path == '/api/gorevler':
                self.reply(200, task_summary(store.root))
            elif route.path == '/api/ekip':
                self.reply(200, team_summary(store.root))
            elif route.path == '/api/maliyet':
                titles = {t['code']: t for t in all_tasks(Path(store.root).resolve())}
                self.reply(200, maliyet.cost(store.root, titles))
            elif route.path == '/api/onizleme':
                preview = getattr(self.server, 'preview', None)
                data = onizleme.summary(store.root, f'http://127.0.0.1:{preview.server_port}' if preview else None)
                if kind == 'uzak' and data.get('configured'):
                    # Uzaktan bakışta dosyalar ikinci alan adından, kısa ömürlü imzalı geçişle açılır.
                    host = self.remote_config.get('previewHost')
                    data.update(remote=True, base=f'https://{host}' if host else None,
                                key=uzak.signed(self.remote_config, 60, 'onizleme-giris') if host else None)
                data['ports'] = onizleme.ports(store.root, store.folder, self.server.server_port, preview.server_port if preview else None)
                data['remote'] = kind == 'uzak'
                self.reply(200, data)
            elif route.path == '/api/bekleyenler':
                self.reply(200, store.inbox())
            elif route.path == '/api/testler':
                self.reply(200, {'records': test_kaydi.records(store.root)[:500], 'running': test_kaydi.running(store.root)})
            elif route.path == '/api/kisiler':
                self.reply(200, rehber.people(store.root))
            elif route.path.startswith('/api/kisi/'):
                found = rehber.person(store.root, route.path[len('/api/kisi/'):])
                self.reply(200 if found else 404, found or {'error': 'Kişi bulunamadı'})
            elif route.path == '/api/toplantilar':
                self.reply(200, toplantilar.meetings(store.root))
            elif route.path.startswith('/api/toplanti/'):
                found = toplantilar.meeting(store.root, route.path[len('/api/toplanti/'):])
                self.reply(200 if found else 404, found or {'error': 'Toplantı bulunamadı'})
            elif route.path.startswith('/toplanti-dosya/'):
                found = toplantilar.served(store.root, route.path[len('/toplanti-dosya/'):].split('/'))
                if found is None:
                    self.reply(404, {'error': 'Dosya bulunamadı'})
                else:
                    self.reply(200, found[0].read_bytes(), found[1],
                               (('Content-Disposition', 'attachment; filename="' + found[2] + '"'),) if found[2] else ())
            elif route.path == '/api/beyin':
                self.reply(200, beyin.brain(store.root))
            elif route.path == '/api/belge':
                found = beyin.document(store.root, parse_qs(route.query).get('yol', [''])[0])
                self.reply(200 if found else 404, found or {'error': 'Belge bulunamadı'})
            elif route.path == '/belge':
                self.reply(200, (STATIC / 'belge.html').read_bytes(), 'text/html; charset=utf-8')
            elif route.path == '/api/git':
                wanted = parse_qs(route.query).get('n', [''])[0]
                self.reply(200, git_agaci.tree(store.root, int(wanted) if wanted.isdigit() else git_agaci.LIMITS[0]))
            elif route.path == '/api/agaclar':
                self.reply(200, store.worktrees())
            elif route.path == '/api/proje':
                self.reply(200, store.project())
            elif route.path == '/logo':
                found = store.logo()
                if found is None:
                    self.reply(404, {'error': 'Logo yok'})
                else:
                    self.reply(200, found[0].read_bytes(), found[1])
            elif route.path.startswith('/static/') and route.path[8:] in ASSETS:
                self.reply(200, (STATIC / route.path[8:]).read_bytes(), ASSETS[route.path[8:]])
            elif route.path in PAGES:  # sorgu parametresi sayfayı değiştirmez (ör. /yonetici?kim=…)
                self.reply(200, (STATIC / PAGES[route.path]).read_bytes(), 'text/html; charset=utf-8')
            elif route.path == '/api/planlar':
                self.reply(200, {'plans': planlar.list_plans(store.root)})
            elif route.path.startswith('/api/plan/'):
                plan = planlar.find_plan(store.root, route.path[len('/api/plan/'):])
                if plan:  # plan onay bekliyorsa sayfa onayı kendisi alabilsin: açık onay sorusunun kimliği
                    ask = next((q for q in store.questions() if q.get('status') == 'open' and q.get('kind') == 'plan' and q.get('ref') == plan['id']), None)
                    plan['approval'] = {k: ask.get(k) for k in ('id', 'key', 'options', 'context')} if ask else None
                self.reply(200 if plan else 404, plan or {'error': 'Plan bulunamadı'})
            elif route.path.startswith('/plan/') and planlar.PLAN_ID.fullmatch(route.path[len('/plan/'):]):
                self.reply(200, (STATIC / 'plan.html').read_bytes(), 'text/html; charset=utf-8')
            elif self.path == '/api/durum':
                self.reply(200, {**store.snapshot(), 'tests': test_kaydi.running(store.root)})
            elif self.path == '/api/sorular':
                self.reply(200, store.get_questions())
            else:
                self.reply(404, {'error': 'Yol bulunamadı'})

        def do_POST(self):
            path = urlsplit(self.path).path
            kind = self.gate(public=path in ('/api/giris', '/api/dogrula'))
            if kind is None:
                return
            origins = self.headers.get_all('Origin', [])
            expected = [f'http://{self.headers["Host"]}'] if kind == 'yerel' else [f'https://{self.remote_config["host"]}']
            # Yazma isteği kaynağını göstermek zorundadır: tarayıcı panonun kendi sayfasından gönderir. Bu, başka bir
            # sitenin ya da özensiz bir betiğin isteğini keser; aynı bilgisayardaki kararlı bir süreci durdurmaz.
            if origins != expected:
                self.reply(403, {'error': 'Origin reddedildi'})
                return
            upload = path == '/api/yukle'
            if self.headers.get_content_type() != ('application/octet-stream' if upload else 'application/json'):
                self.reply(415, {'error': 'Content-Type ' + ('application/octet-stream' if upload else 'application/json') + ' gerekli'})
                return
            if path not in ('/api/cevaplar', '/api/mesajlar', '/api/yukle', '/api/dosya-bul', '/api/giris', '/api/cikis', '/api/dogrula', '/api/ses', '/api/push', '/api/push/dene') or (
                    path in ('/api/dogrula', '/api/ses', '/api/dosya-bul') and kind != 'yerel'):
                self.reply(404, {'error': 'Yol bulunamadı'})
                return
            if path in ('/api/cevaplar', '/api/mesajlar', '/api/yukle', '/api/dosya-bul', '/api/push', '/api/push/dene') and store.owner_lock() != 'yok' and not self.signed_in(write=True):
                # Proje sahibi şifre koyduysa cevap ve mesaj bilgisayarın kendisinden de giriş ister. İmza anahtarı
                # bellekte yoksa ve çerezden de kurulamıyorsa yazma reddedilir: imzasız, sonradan geçersiz sayılacak
                # bir onay hiç kaydedilmez. Tarayıcı girişi sayfadan ayrılmadan ister ve isteği yeniden gönderir.
                self.reply(401, {'error': 'Giriş gerekli', 'kilit': store.owner_lock()})
                return
            try:
                lengths = self.headers.get_all('Content-Length', [])
                if len(lengths) != 1 or self.headers.get('Transfer-Encoding'):
                    raise ValueError('Tek Content-Length gerekli; Transfer-Encoding desteklenmez')
                length = int(lengths[0])
                if length > (ekler.MAX_BYTES if upload else LIMIT):
                    self.reply(413, {'error': f'Dosya en çok {ekler.MAX_BYTES // (1024 * 1024)} MB olabilir' if upload else 'Gövde 64 KiB sınırını aşıyor'})
                    return
                if length <= 0:
                    raise ValueError('Boş gövde')
                # Dosya yüklemesi yavaş bağlantıda uzun sürebilir; diğer istekler kısa süre sınırında kalır.
                deadline = self.request_started + (UPLOAD_DEADLINE if upload else self.request_deadline)
                chunks, remaining = [], length
                while remaining:
                    budget = deadline - time.monotonic()
                    if budget <= 0:
                        raise TimeoutError('İstek süresi aşıldı')
                    self.connection.settimeout(min(self.timeout, budget))
                    chunk = self.rfile.read1(min(remaining, 65536 if upload else 8192))
                    if time.monotonic() >= deadline:
                        raise TimeoutError('İstek süresi aşıldı')
                    if not chunk:
                        break
                    chunks.append(chunk)
                    remaining -= len(chunk)
                body = b''.join(chunks)
                if len(body) != length:
                    raise ValueError('Eksik gövde')
                if upload:
                    from urllib.parse import unquote
                    self.reply(200, ekler.save(store.folder, unquote(self.headers.get('X-Dosya-Adi') or ''), body))
                    return
                payload = json.loads(body)
                if path == '/api/dosya-bul':
                    # Yalnız yerel pano: sürüklenen dosyanın bu bilgisayardaki yolu; kopyalamadan yolunu aktarmak için.
                    found = ekler.locate(store.root, payload.get('name'), payload.get('size'), payload.get('modified')) if isinstance(payload, dict) else None
                    self.reply(200, {'path': found})
                    return
                if path == '/api/giris':
                    client = uzak.client_of(self.headers)
                    secret = payload.get('password') if isinstance(payload, dict) else None
                    token = uzak.login(store.folder, secret, client, local=kind == 'yerel')
                    if not token:
                        wait = uzak.locked_for(store.folder, client)
                        self.reply(429 if wait else 401, {'error': f'Çok fazla yanlış deneme; {wait} saniye bekle' if wait else 'Şifre yanlış', 'wait': wait})
                        return
                    store.sign_key = uzak.sign_key(store.folder, secret)
                    secure = ' Secure;' if kind == 'uzak' else ''   # yerel pano http üzerindendir
                    value = uzak.session_cookie(store.folder, token, store.sign_key)
                    self.reply(200, {'ok': True}, headers=[('Set-Cookie', f'{self.cookie}={value}; Path=/; Max-Age={uzak.SESSION_DAYS * 86400}; HttpOnly;{secure} SameSite=Strict')])
                    return
                if path == '/api/push':
                    if isinstance(payload, dict) and isinstance(payload.get('kaldir'), str):
                        self.reply(200, push.unsubscribe(store.folder, payload['kaldir']))
                    else:
                        self.reply(200, push.subscribe(store.folder, payload))
                    return
                if path == '/api/push/dene':
                    name = store.project()['name']
                    self.reply(200, push.send(store.folder, f'{name}: bildirim denemesi', 'Telefon bildirimleri açık; yeni bir soru gelince burada görünecek.',
                                              '/bekleyenler', push_subject(store)))
                    return
                if path == '/api/ses':
                    self.reply(200, play_sound(payload.get('tur') if isinstance(payload, dict) else None))
                    return
                if path == '/api/dogrula':
                    ok = store.verify(payload.get('kind'), payload.get('record')) if isinstance(payload, dict) else None
                    self.reply(200, {'ok': ok})
                    return
                if path == '/api/cikis':
                    uzak.logout(store.folder, uzak.cookie_value(self.headers.get('Cookie'), self.cookie))
                    secure = ' Secure;' if kind == 'uzak' else ''
                    self.reply(200, {'ok': True}, headers=[('Set-Cookie', f'{self.cookie}=; Path=/; Max-Age=0; HttpOnly;{secure} SameSite=Strict')])
                    return
                if path == '/api/mesajlar':
                    result = store.add_message(payload.get('text') if isinstance(payload, dict) else None, via=kind,
                                               files=payload.get('files') if isinstance(payload, dict) else None)
                else:
                    result = store.answer(payload, via=kind)
            except QuestionChanged as exc:
                self.reply(409, {'error': str(exc)})
                return
            except TimeoutError:
                self.close_connection = True
                self.reply(408, {'error': 'İstek süresi aşıldı'})
                return
            except (ValueError, UnicodeError) as exc:
                self.reply(400, {'error': str(exc)})
                return
            except OSError:
                self.reply(500, {'error': 'Kayıt yazılamadı'})
                return
            self.reply(200, result)

    class Board(ThreadingHTTPServer):
        preview = None

        def server_close(self):
            if self.preview is not None:
                self.preview.server_close()
            super().server_close()

    server = Board(('127.0.0.1', port), Handler)
    server.store = store
    server.preview = make_preview_server(store.root, server.server_port)
    return server


def make_preview_server(root, board_port):
    """Önizleme dosyalarını ayrı bir adresten sunar.

    Ayrı adres bilerek seçildi: projenin sayfasındaki betik panonun adresinde çalışmaz, dolayısıyla
    proje sahibi adına soru cevaplayamaz ve pano verisini okuyamaz. Yalnız GET; yalnız önizleme klasörü.
    """
    root = Path(root).resolve()

    class Preview(BaseHTTPRequestHandler):
        timeout = 5

        def log_message(self, *_):
            pass

        def send(self, status, body, kind, headers=()):
            self.send_response(status)
            self.send_header('Content-Type', kind)
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            for name, value in headers:
                self.send_header(name, value)
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            folder = root / '.roku-local/izleme'
            config = uzak.load(folder)
            source = uzak.origin_of(self.headers, self.server.server_port, config)
            plain = 'text/plain; charset=utf-8'
            if source == 'uzak':
                # Tünelden gelen bakış yalnız tanımlı önizleme alan adına ve panodan alınmış geçişle açılır.
                if not (uzak.ready(config) and config.get('previewHost') and self.headers.get('Host') == config['previewHost']):
                    return self.send(404, b'', plain)
                route = urlsplit(self.path)
                if route.path == '/__gir':
                    query = parse_qs(route.query)
                    target = query.get('to', ['/'])[0]
                    # Hedef yalnız bu adresteki düz bir yoldur: başka adrese yönlendirme ve başlık ekleme denemeleri reddedilir.
                    if not uzak.check_signed(config, query.get('k', [''])[0], 'onizleme-giris') or not re.fullmatch(r'/(?![/\\])[A-Za-z0-9._~@%/+-]*', target):
                        return self.send(403, 'Geçiş süresi dolmuş; önizlemeyi panodan yeniden aç.'.encode(), plain)
                    cookie = f"{uzak.PREVIEW_COOKIE}={uzak.signed(config, 12 * 3600, 'onizleme')}; Path=/; Max-Age={12 * 3600}; HttpOnly; Secure; SameSite=Lax"
                    return self.send(302, b'', plain, [('Location', target), ('Set-Cookie', cookie)])
                if not uzak.check_signed(config, uzak.cookie_value(self.headers.get('Cookie'), uzak.PREVIEW_COOKIE), 'onizleme'):
                    return self.send(403, 'Önizleme panodan açılır.'.encode(), plain)
            found = None
            if source is not None:
                try:
                    found = onizleme.resolve(root, self.path)
                except (OSError, ValueError):
                    found = None
            if found:
                self.send(200, found[0].read_bytes(), found[1])
            else:
                self.send(404, 'Önizlemede böyle bir dosya yok.'.encode(), plain)

    for candidate in (board_port + 100 if board_port + 100 <= 65535 else 0, 0):
        try:
            return ThreadingHTTPServer(('127.0.0.1', candidate), Preview)
        except OSError:
            continue
    return None


def set_preview(root, folder=None, url=None, off=False):
    """Önizleme kaynağını `.roku/project.json` içine yazar ya da kaldırır."""
    root = Path(root).resolve()
    with project_lock(root):
        data = read_json(root / '.roku/project.json')
        if off:
            data.pop('preview', None)
        elif folder is not None:
            clean = onizleme.clean_dir(folder)
            # Klasör henüz yalnız bir lane ağacında olabilir; ana ağaçta ya da herhangi bir çalışma ağacında bulunması yeter.
            if not clean or not any((tree / clean).is_dir() for _, tree in onizleme.trees(root)):
                raise ValueError('Önizleme klasörü proje içinde (ana ağaçta ya da bir lane ağacında) var olan göreli bir klasör olmalı (ör. apps/site).')
            data['preview'] = {'dir': clean}
        elif url is not None:
            clean = onizleme.clean_url(url)
            if not clean:
                raise ValueError('Önizleme adresi bu makinede olmalı: http://127.0.0.1:<port> ya da http://localhost:<port>.')
            data['preview'] = {'url': clean}
        else:
            return data.get('preview')
        write_json(root / '.roku/project.json', data)
        return data.get('preview')


def server_url(store):
    """Bu projenin panosu çalışıyorsa adresini döndür; değilse None."""
    try:
        port = int(read_json(store.path('sunucu.json'))['port'])
        with urllib.request.urlopen(f'http://127.0.0.1:{port}/api/proje', timeout=1.5) as response:
            if json.load(response).get('localProjectId') == store.project()['localProjectId']:
                return f'http://127.0.0.1:{port}'
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return None


def port_free(port):
    """Port dinlenmiyorsa True. Yeni kapanmış bir bağlantının bekleme süresi portu dolu saydırmaz."""
    with socket.socket() as probe:
        probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            probe.bind(('127.0.0.1', port))
            return True
        except OSError:
            return False


def ensure_server(store, port=DEFAULT_PORT):
    """Pano kapalıysa arka planda aç; proje sahibi soruyu her zaman görebilmeli."""
    url = server_url(store)
    if url:
        return url
    store.folder.mkdir(parents=True, exist_ok=True)
    # Proje her açılışta aynı adreste durur: önce son kullanılan port denenir, doluysa sıradaki boş port.
    try:
        last = int(read_json(store.path('port.json'))['port'])
    except (OSError, ValueError, KeyError, TypeError):
        last = None
    candidates = ([last] if last and 1024 <= last <= 65535 else []) + [p for p in range(port, port + 20) if p != last]
    for candidate in candidates:
        if not port_free(candidate):
            continue
        with store.path('sunucu.log').open('ab') as log:
            subprocess.Popen([sys.executable, str(Path(__file__).resolve()), '--root', str(store.root),
                              'serve', '--port', str(candidate)],
                             stdin=subprocess.DEVNULL, stdout=log, stderr=log, start_new_session=True)
        for _ in range(50):
            time.sleep(0.1)
            url = server_url(store)
            if url:
                return url
        break
    raise ValueError('Pano başlatılamadı; `izleme.py serve` ile elle başlat.')


def stop_server(store):
    try:
        info = read_json(store.path('sunucu.json'))
    except (OSError, ValueError):
        return False
    if server_url(store) is None:
        return False
    os.kill(int(info['pid']), signal.SIGTERM)
    # Port boşalana kadar beklenir; hemen ardından gelen `ac` aynı adresi geri alır.
    for _ in range(50):
        if port_free(int(info['port'])):
            break
        time.sleep(0.1)
    return True


def slug_of(title):
    plain = title.lower().translate(str.maketrans('çğıöşüâîû', 'cgiosuaiu')).replace('i̇', 'i')
    return re.sub(r'-{2,}', '-', re.sub(r'[^a-z0-9]+', '-', plain)).strip('-')[:48].strip('-')


def new_plan(root, title, kind='general', slug=None):
    """Şablondan yeni plan açar ve indeksin en üstüne ekler; var olan planın üzerine yazmaz."""
    root = Path(root).resolve()
    title = ' '.join(title.split())
    slug = slug or slug_of(title)
    if not title or kind not in planlar.KINDS or not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', slug or ''):
        raise ValueError('Plan başlığı, türü veya kısa adı geçersiz.')
    folder, template = root / planlar.FOLDER, root / 'templates/PLAN.html'
    index = folder / 'README.md'
    for path in (folder, index, template):
        if path.is_symlink() or not path.exists():
            raise ValueError(f'Plan alanı eksik veya yönlendirilmiş: {path.relative_to(root)}')
    today = datetime.now(ZoneInfo('Europe/Istanbul')).date().isoformat()
    content = template.read_text(encoding='utf-8')
    def only(match):
        return match[0].replace(match[1], '') if kind in match[2].split() else ''
    content = re.sub(r'<section\b[^>]*?( data-only="([^"]*)")[^>]*>.*?</section>\n*', only, content, flags=re.S)
    safe = title.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    content = content.replace('{{TITLE}}', safe).replace('{{DATE}}', today).replace('{{KIND}}', kind)
    with project_lock(root):
        numbers = [int(p.stem.split('-')[1]) for p in folder.glob('P-*.html') if planlar.PLAN_ID.fullmatch(p.stem)]
        identifier = f'P-{max(numbers, default=0) + 1:02d}-{slug}'
        target = folder / (identifier + '.html')
        with target.open('x', encoding='utf-8') as stream:
            stream.write(content)
        lines = [line for line in index.read_text(encoding='utf-8').splitlines() if line.strip() != 'Henüz plan yok.']
        row = f'| [{identifier}]({target.name}) | {title.replace("|", "/")} | {kind} | {today} |'
        at = next((i for i, line in enumerate(lines) if line.startswith('|---')), None)
        if at is None:
            raise ValueError('plans/README.md içinde plan tablosu yok.')
        lines.insert(at + 1, row)
        write_text(index, '\n'.join(lines) + '\n')
    return {'id': identifier, 'dosya': f'{planlar.FOLDER}/{target.name}'}


def checked(store, result):
    """Proje sahibi şifre koyduysa cevapları çalışan panoya doğrulatır: imzasız (elle eklenmiş) cevap agent'a verilmez."""
    import kapi
    if isinstance(result, list):
        return checked(store, {'answers': result}).get('answers', result) if kapi.owner_key(store.root) else result
    if not kapi.owner_key(store.root) or not isinstance(result, dict) or not isinstance(result.get('answers'), list):
        return result
    kept, dropped, unknown = [], [], False
    for answer in result['answers']:
        # Şifre konmadan önce verilmiş cevap imzasızdır: kaybolmaz, "doğrulanmadı" diye verilir (onay sayılmaz).
        state = kapi.verified(store.root, 'cevap', answer) if answer.get('sig') else None
        if state is False:
            dropped.append(answer.get('id'))
        else:
            unknown = unknown or state is None
            kept.append(dict(answer, dogrulandi=bool(state)))
    result = dict(result, answers=kept)
    if dropped:
        result['reddedilen'] = dropped
        result['uyari'] = 'Bu cevaplar panonun imzasını taşımıyor; panodan verilmemiş, cevap sayma.'
    elif unknown:
        result['uyari'] = 'Cevaplar doğrulanamadı: pano kapalı ya da proje sahibi panoya giriş yapmamış. Onay sayılacak bir cevap için ondan giriş yapmasını iste.'
    return result


def set_plan_status(root, identifier, status):
    root = Path(root).resolve()
    if not planlar.PLAN_ID.fullmatch(identifier) or status not in planlar.STATUSES:
        raise ValueError('Plan kodu veya durumu geçersiz. Durumlar: ' + ', '.join(planlar.STATUSES))
    path = root / planlar.FOLDER / (identifier + '.html')
    with project_lock(root):
        if path.is_symlink() or not path.is_file():
            raise ValueError('Plan bulunamadı.')
        content, count = re.subn(r'(<header\b[^>]*\bdata-plan\b[^>]*\bdata-status=")[^"]*(")', lambda m: m[1] + status + m[2],
                                 path.read_text(encoding='utf-8'), count=1)
        if not count:
            raise ValueError('Planın başlık bloğunda data-status yok.')
        write_text(path, content)
    return {'id': identifier, 'durum': status}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path)
    subs = parser.add_subparsers(dest='command', required=True)
    serve = subs.add_parser('serve')
    serve.add_argument('--port', type=int, default=DEFAULT_PORT)
    subs.add_parser('ac', help='Pano kapalıysa arka planda aç ve adresini yaz.')
    subs.add_parser('dur', help='Bu projenin arka planda çalışan panosunu durdur.')
    status = subs.add_parser('durum')
    status.add_argument('--workers', type=Path, required=True)
    worker = subs.add_parser('calisan')
    for field in ('worker', 'task', 'model', 'effort'):
        worker.add_argument('--' + field, required=True)
    worker.add_argument('--step', type=int, choices=(2, 3), required=True)
    worker.add_argument('--durum', choices=('calisiyor', 'bekliyor', 'hata'), required=True)
    worker.add_argument('--olay')
    worker.add_argument('--ajan', help='Alt agent olarak başlatılan Claude profili (ör. designer); hook aynı satırı günceller.')
    event = subs.add_parser('olay')
    event.add_argument('message')
    question = subs.add_parser('soru').add_subparsers(dest='action', required=True)
    add = question.add_parser('ekle')
    add.add_argument('--id', required=True)
    add.add_argument('--baslik', required=True)
    add.add_argument('--baglam', default='')
    add.add_argument('--secenek', action='append', default=[], help='Cevap şıkkı; en az iki kez verilir.')
    add.add_argument('--oneri', default='')
    add.add_argument('--tur', choices=QUESTION_KINDS, default='karar', help='birlesim: birleşim onayı; plan: plan onayı.')
    add.add_argument('--bag', default='', help='İlgili görev ya da plan kodu.')
    close = question.add_parser('kapat')
    close.add_argument('--id', required=True)
    close.add_argument('--not', dest='note', default='')
    answers = subs.add_parser('cevaplar').add_mutually_exclusive_group(required=True)
    answers.add_argument('--yeni', action='store_true')
    answers.add_argument('--hepsi', action='store_true')
    answers.add_argument('--onayla', type=int, metavar='NEXT')
    answers.add_argument('--bekle', action='store_true',
                         help='Yeni cevap gelene kadar bekle, gelince yaz ve çık. Arka planda çalıştır.')
    subs.choices['cevaplar'].add_argument('--sure', type=float, default=0, metavar='SANİYE',
                                          help='--bekle için üst süre; 0 süresiz.')
    listen = subs.add_parser('dinle', help='Panoyu dinle: yeni soru cevabı ya da Yönetici sohbetinden mesaj gelince yaz ve çık. '
                                           'Masadaki yönetici tur biterken arka planda çalıştırır.')
    listen.add_argument('--sure', type=float, default=0, metavar='SANİYE', help='Üst süre; 0 süresiz.')
    plan = subs.add_parser('plan', help='Plan aç, listele veya durumunu değiştir.').add_subparsers(dest='action', required=True)
    fresh = plan.add_parser('yeni')
    fresh.add_argument('--title', required=True)
    fresh.add_argument('--kind', choices=planlar.KINDS, default='general')
    fresh.add_argument('--slug')
    export = plan.add_parser('disa-aktar', help='Planı pano olmadan, çift tıklayınca açılan tek bir HTML dosyası olarak yazar.')
    export.add_argument('id')
    export.add_argument('--cikti', help='Dosya yolu; verilmezse .roku-local/planlar/<kod>.html (Git dışı).')
    state = plan.add_parser('durum')
    state.add_argument('id')
    state.add_argument('status', choices=planlar.STATUSES)
    plan.add_parser('liste')
    check = plan.add_parser('denetle', help='Planı onaya sunmadan önce sınar: yer tutucu, çizilemeyen şema, panoda atılacak parça.')
    check.add_argument('id')
    submit = plan.add_parser('onaya-sun', help='Planı onay bekliyor yap ve panoda onay sorusunu aç.')
    submit.add_argument('id')
    preview = subs.add_parser('onizleme', help='Arayüz önizlemesinin kaynağını göster, ayarla ya da kapat.').add_mutually_exclusive_group()
    preview.add_argument('--dir', help='İçinde index.html olan statik klasör (ör. apps/site).')
    preview.add_argument('--url', help='Bu makinede çalışan geliştirme sunucusu (ör. http://127.0.0.1:3000).')
    preview.add_argument('--kapat', action='store_true')
    remote = subs.add_parser('uzak', help='Panonun uzaktan erişimi: alan adı, şifre, durum.').add_subparsers(dest='action', required=True)
    setup = remote.add_parser('kur', help='Tünelin bağlanacağı alan adlarını tanımla.')
    setup.add_argument('--host', required=True, help='Panonun alt alan adı (ör. pano.ornek.com).')
    setup.add_argument('--onizleme-host', help='Önizleme için ayrı alt alan adı (ör. onizleme.ornek.com).')
    setup.add_argument('--access-zorunlu', action='store_true',
                       help='Cloudflare Access başlığı taşımayan uzak isteği reddet (Access kurulmadan pano açılmasın).')
    remote.add_parser('sifre', help='Giriş şifresini belirle; proje sahibi kendi terminalinde çalıştırır.')
    subs.add_parser('tani', help='Panonun ve hook\'un son hatalarını yazar (agent pano kayıtlarını doğrudan okumaz).')
    subs.add_parser('sifre', help='Pano şifresini belirle (proje sahibi, kendi terminalinde): cevap ve mesaj bundan sonra giriş ister ve imzalanır.')
    remote.add_parser('durum')
    remote.add_parser('kilit-ac', help='Yanlış şifre denemelerinden kalan beklemeleri sil.')
    remote.add_parser('kapat', help='Uzak erişim ayarını ve açık oturumları sil.')
    keeper = subs.add_parser('bekci', help='Panodan yazılan mesajları yöneticiye ileten süreç; ön planda çalışır.')
    keeper.add_argument('--model', help='Yönetici modeli; verilmezse models.json içindeki ilk Claude modeli.')
    keeper.add_argument('--effort', choices=('low', 'medium', 'high', 'xhigh', 'max'), help='Yöneticinin effort düzeyi; verilmezse aracın varsayılanı.')
    keeper.add_argument('--panoyla', action='store_true', help='Pano başlatır: pano kapanınca bekçi elindeki turu bitirip çıkar.')
    keeper.add_argument('--bir-kez', action='store_true', help='Bekleyen mesajları işle ve çık.')
    keeper.add_argument('--sure', type=float, default=6.0, metavar='SAAT', help='Tek mesajın en uzun süresi; aşılırsa oturum durdurulur (varsayılan 6).')
    image = subs.add_parser('goruntu', help='Proje sahibi istediğinde panoya ekran görüntüsü koy.').add_subparsers(dest='action', required=True)
    image_add = image.add_parser('ekle')
    image_add.add_argument('--dosya', type=Path, required=True, help='PNG, JPEG ya da WebP dosyası.')
    image_add.add_argument('--baslik', required=True, help='Neyin görüntüsü olduğu.')
    image_add.add_argument('--not', dest='note', default='', help='Hangi genişlikte, hangi durumda çekildiği.')
    image.add_parser('sil').add_argument('--id', required=True)
    image.add_parser('liste')
    service = subs.add_parser('servis', help='Pano ve bekçiyi bilgisayar açılışında başlatan tanımları yaz.')
    service.add_argument('--tur', choices=('systemd', 'wsl'), default='systemd', help='systemd: Linux; wsl: Windows üzerinde WSL.')
    service.add_argument('--yaz', action='store_true', help='systemd dosyalarını kullanıcı klasörüne yaz (yalnız Linux).')
    service.add_argument('--bekci-yok', action='store_true', help='Yalnız pano; uzaktan mesaj istenmiyorsa.')
    door = subs.add_parser('kapi', help='Projenin açık portları: açıklamasıyla kaydet, sil, listele.').add_subparsers(dest='action', required=True)
    door_add = door.add_parser('ekle')
    door_add.add_argument('--port', type=int, required=True)
    door_add.add_argument('--ad', required=True, help='Kısa ad (ör. "Web", "API").')
    door_add.add_argument('--aciklama', default='', help='Ne olduğu ve ne için açıldığı.')
    door_add.add_argument('--agac', default='', help='Hangi çalışma ağacından açıldığı (ör. lane-ts2).')
    door.add_parser('sil').add_argument('--port', type=int, required=True)
    door.add_parser('liste')
    graph = subs.add_parser('graf')
    graph.add_argument('--kopyalar', action='store_true')
    subs.add_parser('gorevler')
    subs.add_parser('yol')
    args = parser.parse_args(argv)
    root, reason = resolve_root(args.root)
    store = Store(root)
    if args.command in ('calisan', 'durum', 'olay', 'soru', 'plan', 'onizleme', 'kapi', 'goruntu'):
        store.manager_wrote()
    try:
        if args.command == 'serve':
            server = make_server(root, args.port)
            print(f'http://127.0.0.1:{server.server_port}', flush=True)
            record = store.path('sunucu.json')
            write_json(record, {'port': server.server_port, 'pid': os.getpid(), 'startedAt': now(),
                                'previewPort': server.preview.server_port if server.preview else None})
            write_json(store.path('port.json'), {'port': server.server_port})
            signal.signal(signal.SIGTERM, lambda *_: threading.Thread(target=server.shutdown, daemon=True).start())
            if server.preview is not None:
                threading.Thread(target=server.preview.serve_forever, daemon=True).start()
            stop = threading.Event()
            if os.environ.get('ROKU_PANO_PUSH') != 'kapali':  # yeni bekleyen iş abone telefonlara bildirilir
                threading.Thread(target=push.watch, args=(store, lambda: store.project()['name'], lambda: push_subject(store), stop),
                                 daemon=True).start()
            if os.environ.get('ROKU_PANO_BEKCI') != 'kapali':  # panodan yazılan mesaj yöneticiye ulaşsın
                threading.Thread(target=keep_keeper, args=(store, stop), daemon=True).start()
            if os.environ.get('ROKU_AGAC_TEMIZLIGI') != 'kapali':
                threading.Thread(target=sweep_forever, args=(store, stop), daemon=True).start()
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
            finally:
                stop.set()
                server.server_close()
                try:
                    if read_json(record).get('pid') == os.getpid():
                        record.unlink()
                except (OSError, ValueError):
                    pass
        elif args.command == 'ac':
            print(ensure_server(store))
        elif args.command == 'dur':
            print('durduruldu' if stop_server(store) else 'çalışan pano yok')
        elif args.command == 'plan':
            # Plan proje sahibine gösterilmek için yazılır: pano kapalıysa açılır.
            auto = os.environ.get('ROKU_IZLEME_SUNUCU', '').lower() != 'kapali'
            if args.action == 'liste':
                result = {'plans': planlar.list_plans(store.root)}
            else:
                if args.action == 'yeni':
                    result = new_plan(store.root, args.title, args.kind, args.slug)
                elif args.action == 'denetle':
                    found = planlar.find_plan(store.root, args.id)
                    if not found:
                        raise ValueError('Plan bulunamadı.')
                    raw = (store.root / planlar.FOLDER / (args.id + '.html')).read_text(encoding='utf-8')
                    report = {'id': args.id, 'yerTutucu': planlar.unfilled(raw), 'cizilemeyenSema': planlar.diagram_errors(raw),
                              'panodaAtilanParca': found.get('dropped', 0), 'sema': len(planlar.SEMA.findall(raw))}
                    print(json.dumps(report, ensure_ascii=False))
                    sys.exit(1 if report['yerTutucu'] >= 2 or report['cizilemeyenSema'] or report['panodaAtilanParca'] else 0)
                elif args.action == 'disa-aktar':
                    found = planlar.find_plan(store.root, args.id)
                    if not found:
                        raise ValueError('Plan bulunamadı.')
                    target = Path(args.cikti).expanduser() if args.cikti else store.root / '.roku-local/planlar' / (args.id + '.html')
                    target = target if target.is_absolute() else Path.cwd() / target
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_text(planlar.standalone(found, STATIC), encoding='utf-8')
                    print(json.dumps({'id': args.id, 'dosya': str(target), 'ac': target.as_uri()}, ensure_ascii=False))
                    return 0
                elif args.action == 'onaya-sun':
                    found = planlar.find_plan(store.root, args.id)
                    if not found:
                        raise ValueError('Plan bulunamadı.')
                    raw = (store.root / planlar.FOLDER / (args.id + '.html')).read_text(encoding='utf-8')
                    if planlar.unfilled(raw) >= 2:
                        raise ValueError('Plan hâlâ şablonun yer tutucu cümlelerini taşıyor; doldurulmamış plan onaya sunulmaz.')
                    broken = planlar.diagram_errors(raw)
                    if broken:
                        raise ValueError('Planda çizilemeyen şema var; düzeltmeden onaya sunulmaz. ' + ' · '.join(broken[:5])
                                         + ' (Satır içinde alt satıra geçmek için gerçek satır sonu değil `\\n` yazılır.)')
                    result = set_plan_status(store.root, args.id, 'onay-bekliyor')
                    number = '-'.join(args.id.split('-')[:2])
                    # Yeniden onayda proje sahibi neyin değiştiğini aynı ekranda görür: bölüm özetleri her sunuşta saklanır,
                    # son onaylanan sunuşla karşılaştırılır.
                    import kapi
                    digest, parts = planlar.digest(raw), planlar.sections(raw)
                    seen = store.read('plan-bolumler.json', {})
                    seen = seen if isinstance(seen, dict) else {}
                    approved = next((a.get('ozet') for a in reversed(kapi.answers(store.root, 'plan', args.id)) if a.get('choice') == 'Onayla' and a.get('ozet')), None)
                    before = (seen.get(args.id) or {}).get(approved or '')
                    context = found['summary'] or 'Planın tamamı panoda.'
                    if isinstance(before, dict) and approved != digest:
                        changed = [name for name in parts if before.get(name) != parts[name]] + [name + ' (kaldırıldı)' for name in before if name not in parts]
                        context = ('Bu plan daha önce onaylandı; son onaydan beri değişen bölümler: ' + (', '.join(changed) or 'yalnız biçim')
                                   + '. Ayrıntı planın "Değişiklik günlüğü" bölümünde.\n\n' + context)
                    write_json(store.path('plan-bolumler.json'), dict(seen, **{args.id: dict(seen.get(args.id) or {}, **{digest: parts})}))
                    store.add_question(number, f"Plan onayı: {found['title']}", context,
                                       list(PLAN_ANSWERS), 'Onayla', 'plan', args.id, {'ozet': digest})
                    result.update(soru=number, sonraki='python3 scripts/izleme/izleme.py cevaplar --bekle  (arka planda çalıştır)')
                else:
                    if args.status in ('onayli', 'uygulaniyor'):
                        # Planı proje sahibi panodan onaylar; komut onayın yerine geçmez.
                        import kapi
                        problem = kapi.plan_approval(store.root, args.id)
                        if problem:
                            raise ValueError(problem + ' Onay gelince durum kendiliğinden `onayli` olur.')
                    result = set_plan_status(store.root, args.id, args.status)
                url = ensure_server(store) if auto else server_url(store)
                result['sayfa'] = f"{url}/plan/{result['id']}" if url else None
                if args.action == 'durum':
                    removed = after_plan_change(store, args.status)
                    if removed:
                        result['silinenAgaclar'] = removed
            print(json.dumps(result, ensure_ascii=False))
        elif args.command == 'onizleme':
            current = set_preview(store.root, args.dir, args.url, args.kapat)
            changed = bool(args.dir or args.url)
            auto = changed and os.environ.get('ROKU_IZLEME_SUNUCU', '').lower() != 'kapali'
            url = ensure_server(store) if auto else server_url(store)
            print(json.dumps({'onizleme': current, 'sayfa': f'{url}/onizleme' if url and current else None}, ensure_ascii=False))
        elif args.command == 'tani':
            def tail(name, lines):
                try:
                    return store.path(name).read_text(encoding='utf-8', errors='replace').splitlines()[-lines:]
                except OSError:
                    return []
            faults = []
            for line in tail('hook-hatalari.jsonl', 20):
                try:
                    faults.append(json.loads(line))
                except ValueError:
                    continue
            print(json.dumps({'pano': server_url(store), 'onayKanali': 'şifreli' if uzak.load(store.folder).get('password') else 'şifresiz',
                              'bekci': 'çalışıyor' if store.keeper() else 'çalışmıyor', 'yoneticiBagli': store.manager_linked(),
                              'hookHatalari': faults, 'sunucuGunlugu': tail('sunucu.log', 15)}, ensure_ascii=False, indent=1))
        elif args.command in ('uzak', 'sifre'):
            if args.command == 'sifre':
                args.action = 'sifre'
            if args.action == 'kur':
                uzak.setup(store.folder, args.host, args.onizleme_host, True if args.access_zorunlu else None)
            elif args.action == 'sifre':
                import getpass
                if not sys.stdin.isatty():
                    raise ValueError('Şifreyi proje sahibi kendi terminalinde belirler: agent oturumunun içinden (`!` ile de) değil, ayrı bir terminal penceresinde. Agent şifreyi görmez ve yazmaz.')
                first = getpass.getpass(f'Pano şifresi (en az {uzak.MIN_PASSWORD} karakter): ')
                if first != getpass.getpass('Yeniden: '):
                    raise ValueError('İki giriş aynı değil.')
                uzak.set_password(store.folder, first)
            elif args.action in ('kilit-ac', 'kapat'):
                # Korumayı gevşeten işlem de şifre koymak gibi yalnız proje sahibinindir: terminal ve (varsa) şifre ister.
                import getpass
                if not sys.stdin.isatty():
                    raise ValueError('Bu işlemi proje sahibi kendi terminalinde yapar: agent oturumunun içinden değil, ayrı bir terminal penceresinde. Agent uzak erişimi ve pano şifresini kapatamaz.')
                if uzak.load(store.folder).get('password') and not uzak.check_password(store.folder, getpass.getpass('Pano şifresi: ')):
                    raise ValueError('Şifre yanlış.')
                (uzak.unlock if args.action == 'kilit-ac' else uzak.disable)(store.folder)
            config = uzak.load(store.folder)
            running = server_url(store)
            print(json.dumps({
                'acik': uzak.ready(config), 'onayKanali': 'şifreli' if config.get('password') else 'şifresiz', 'access': bool(config.get('access')), 'host': config.get('host'), 'onizlemeHost': config.get('previewHost'),
                'sifre': 'tanımlı' if config.get('password') else 'yok', 'bekci': 'çalışıyor' if store.keeper() else 'çalışmıyor',
                'pano': running, 'onizlemePortu': store.read('sunucu.json', {}).get('previewPort') if running else None,
                'sonraki': None if uzak.ready(config) else ('python3 scripts/izleme/izleme.py uzak sifre  (proje sahibi kendi terminalinde)'
                                                            if config.get('host') else 'python3 scripts/izleme/izleme.py uzak kur --host <alan adı>')},
                ensure_ascii=False))
        elif args.command == 'goruntu':
            if args.action == 'ekle':
                row = store.add_image(args.dosya, args.baslik, args.note)
                url = server_url(store)
                print(json.dumps({'id': row['id'], 'sayfa': f'{url}/yonetici' if url else None}, ensure_ascii=False))
            elif args.action == 'sil':
                store.remove_image(args.id)
            else:
                print(json.dumps({'images': store.images()}, ensure_ascii=False))
        elif args.command == 'servis':
            import servis
            print(servis.render(store, args.tur, write=args.yaz, keeper=not args.bekci_yok))
        elif args.command == 'kapi':
            if args.action == 'ekle':
                onizleme.declare(store.folder, args.port, args.ad, args.aciklama, args.agac)
            elif args.action == 'sil' and not onizleme.forget(store.folder, args.port):
                raise ValueError('Bu port kayıtlı değil.')
            running = server_url(store)
            board = int(running.rsplit(':', 1)[1]) if running else None
            print(json.dumps({'kapilar': onizleme.ports(store.root, store.folder, board), 'sayfa': f'{running}/onizleme' if running else None},
                             ensure_ascii=False))
        elif args.command == 'bekci':
            import bekci
            bekci.main(store, args.model, once=args.bir_kez, limit=args.sure * 3600, effort=args.effort,
                       alive=(lambda: server_url(store) is not None) if args.panoyla else None)
        elif args.command == 'graf':
            print(json.dumps(build_graph(store.root, args.kopyalar), ensure_ascii=False))
        elif args.command == 'gorevler':
            print(json.dumps(task_summary(store.root), ensure_ascii=False))
        elif args.command == 'durum':
            store.set_workers(read_json(args.workers))
        elif args.command == 'calisan':
            store.set_worker(args.worker, args.task, args.model, args.effort, args.step, args.durum, args.olay, args.ajan)
            # Panoda görünen lakap: yönetici proje sahibine worker'ı bu adla anabilir.
            print(json.dumps({'worker': args.worker, 'lakap': next((w['lakap'] for w in store.snapshot()['workers'] if w['worker'] == args.worker), args.worker)}, ensure_ascii=False))
        elif args.command == 'olay':
            store.event(args.message)
        elif args.command == 'soru':
            if args.action == 'ekle':
                # Proje sahibi yazarak değil seçerek cevaplar: her soru en az iki seçenekle sorulur. Seçeneklerin hiçbiri
                # uymazsa sayfadaki not alanına kendi cevabını yazar; o alan her soruda vardır.
                if len({option.strip() for option in args.secenek if option.strip()}) < 2:
                    raise ValueError('Soru şıklı sorulur: en az iki `--secenek` ver (somut, birbirinden farklı cevaplar) ve önerdiğini '
                                     '`--oneri` ile işaretle. Proje sahibi seçeneklerin dışında bir cevabı not alanına yazabilir.')
                context, bound = args.baglam, None
                if args.tur == 'birlesim' and args.bag:
                    # Proje sahibi neyi onayladığını aynı ekranda görsün; onay da tam bu koda bağlansın.
                    import kapi
                    facts = kapi.summary(store.root, args.bag)
                    if facts is None:
                        raise ValueError(f'{args.bag} için açık bir lane bulunamadı; birleşim onayı lane dururken sorulur.')
                    if not kapi.merge_approval(store.root):
                        raise ValueError('Bu projede birleşim proje sahibinin onayını beklemez: kanıt tamsa birleştir '
                                         '(`python3 scripts/core/kapi.py denetle <dal>` eksiği söyler). Kapsam ya da karar sorusuysa `--tur karar` ile sor.')
                    gap = kapi.evidence(store.root, kapi.branch_of(store.root, args.bag)[0], owner=False)
                    if gap:
                        raise ValueError('Onay sorusu kanıt tamamlanınca açılır. ' + gap)
                    context = ((context + '\n\n') if context else '') + facts['text']
                    bound = facts
                store.add_question(args.id, args.baslik, context, args.secenek, args.oneri, args.tur, args.bag, bound)
                # Soru sorulduysa proje sahibi onu görebilmeli: pano kapalıysa açılır.
                auto = os.environ.get('ROKU_IZLEME_SUNUCU', '').lower() != 'kapali'
                url = ensure_server(store) if auto else server_url(store)
                print(json.dumps({'id': args.id, 'sayfa': f'{url}/sorular' if url else None,
                                  'sonraki': 'python3 scripts/izleme/izleme.py cevaplar --bekle  (arka planda çalıştır; cevap gelince çıkar)'},
                                 ensure_ascii=False))
            else:
                store.close_question(args.id, args.note)
        elif args.command == 'dinle':
            if os.environ.get('ROKU_BEKCI'):
                # Bekçinin açtığı tur arka plan işi bitene kadar kapanmaz; orada dinleme turu hiç bitirmez.
                raise ValueError('Bekçinin açtığı turda pano dinlenmez; mesajları bekçi getirir. Turunu bitir.')
            print(json.dumps(checked(store, store.wait_answers(args.sure, messages=True)), ensure_ascii=False), flush=True)
        elif args.command == 'cevaplar':
            if args.onayla is not None:
                store.acknowledge(args.onayla)
            elif args.bekle:
                print(json.dumps(checked(store, store.wait_answers(args.sure)), ensure_ascii=False), flush=True)
            else:
                print(json.dumps(checked(store, store.answers(args.yeni)), ensure_ascii=False))
        else:
            print(f'Kök: {root} · neden: {reason}', file=sys.stderr)
            print(json.dumps({name: str(store.path(name)) for name in
                              ('durum.json', 'sorular.json', 'cevaplar.jsonl', 'cevap-imleci.json')}, ensure_ascii=False))
    except (ValueError, OSError) as exc:
        parser.exit(2, f'Hata: {exc}\n')


if __name__ == '__main__':
    main()
