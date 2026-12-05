"""Telefona push bildirimi: pano PWA olarak kurulur, proje sahibi bildirimi açınca telefon abone olur; panoda yeni bir
bekleyen iş belirince sunucu telefonun push servisine (Apple, Google, Mozilla, Microsoft) boş bir uyarı yollar.
Telefonun service worker'ı ayrıntıyı panodan kendi oturumuyla çeker ve gösterir; bildirim içeriği push servisinden geçmez.

Standart kütüphaneyle: VAPID imzası (ES256, P-256 ECDSA, RFC 6979 belirlenimci nonce) burada yazılıdır. Anahtar ve
abonelikler Git dışında, yalnız sahibinin okuyabileceği dosyalardadır (`.roku-local/izleme/`).
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import threading
import time
import urllib.error
import urllib.request
from urllib.parse import urlsplit

import uzak

KEY_FILE, STATE_FILE = 'push-anahtar.json', 'push.json'
MAX_SUBSCRIPTIONS = 10
TTL = 6 * 3600
# Abonelik adresi yalnız bilinen push servislerinden olabilir: pano isteğe bağlı bir adrese istek atmaz.
PUSH_HOSTS = ('fcm.googleapis.com', 'web.push.apple.com', 'updates.push.services.mozilla.com', 'push.services.mozilla.com')
PUSH_SUFFIXES = ('.push.apple.com', '.notify.windows.com')
_mutex = threading.RLock()

# ---- P-256 ----------------------------------------------------------------------------------
P = 2 ** 256 - 2 ** 224 + 2 ** 192 + 2 ** 96 - 1
A = P - 3
B = 0x5AC635D8AA3A93E7B3EBBD55769886BC651D06B0CC53B0F63BCE3C3E27D2604B
N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
G = (0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296,
     0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5)


def _add(p1, p2):
    if p1 is None:
        return p2
    if p2 is None:
        return p1
    (x1, y1), (x2, y2) = p1, p2
    if x1 == x2 and (y1 + y2) % P == 0:
        return None
    if p1 == p2:
        slope = (3 * x1 * x1 + A) * pow(2 * y1, -1, P) % P
    else:
        slope = (y2 - y1) * pow(x2 - x1, -1, P) % P
    x3 = (slope * slope - x1 - x2) % P
    return x3, (slope * (x1 - x3) - y1) % P


def _mul(k, point=G):
    result, addend = None, point
    while k:
        if k & 1:
            result = _add(result, addend)
        addend = _add(addend, addend)
        k >>= 1
    return result


def _on_curve(point):
    x, y = point
    return (y * y - (x * x * x + A * x + B)) % P == 0


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode('ascii')


def unb64url(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + '=' * (-len(text) % 4))


def public_bytes(secret: int) -> bytes:
    x, y = _mul(secret)
    return b'\x04' + x.to_bytes(32, 'big') + y.to_bytes(32, 'big')


def _nonce(secret: int, digest: bytes) -> int:
    """RFC 6979 3.2: aynı anahtar ve ileti hep aynı k'yi verir; rastgele sayı üretecine güvenilmez."""
    x, h = secret.to_bytes(32, 'big'), (int.from_bytes(digest, 'big') % N).to_bytes(32, 'big')
    v, k = b'\x01' * 32, b'\x00' * 32
    k = hmac.new(k, v + b'\x00' + x + h, hashlib.sha256).digest()
    v = hmac.new(k, v, hashlib.sha256).digest()
    k = hmac.new(k, v + b'\x01' + x + h, hashlib.sha256).digest()
    v = hmac.new(k, v, hashlib.sha256).digest()
    while True:
        v = hmac.new(k, v, hashlib.sha256).digest()
        candidate = int.from_bytes(v, 'big')
        if 1 <= candidate < N:
            return candidate
        k = hmac.new(k, v + b'\x00', hashlib.sha256).digest()
        v = hmac.new(k, v, hashlib.sha256).digest()


def sign(secret: int, message: bytes) -> bytes:
    """ES256 imzası: r ve s yan yana, 64 bayt (JWT biçimi)."""
    digest = hashlib.sha256(message).digest()
    z = int.from_bytes(digest, 'big')
    k = _nonce(secret, digest)
    r = _mul(k)[0] % N
    s = pow(k, -1, N) * (z + r * secret) % N
    if not r or not s:
        raise ValueError('İmza üretilemedi')
    return r.to_bytes(32, 'big') + s.to_bytes(32, 'big')


def verify(public: bytes, message: bytes, signature: bytes) -> bool:
    if len(public) != 65 or public[0] != 4 or len(signature) != 64:
        return False
    point = (int.from_bytes(public[1:33], 'big'), int.from_bytes(public[33:], 'big'))
    r, s = int.from_bytes(signature[:32], 'big'), int.from_bytes(signature[32:], 'big')
    if not (_on_curve(point) and 0 < r < N and 0 < s < N):
        return False
    w = pow(s, -1, N)
    z = int.from_bytes(hashlib.sha256(message).digest(), 'big')
    found = _add(_mul(z * w % N), _mul(r * w % N, point))
    return found is not None and found[0] % N == r


# ---- Anahtar ve abonelikler ------------------------------------------------------------------

def _key(folder) -> int:
    with _mutex:
        data = uzak._read(folder / KEY_FILE, {})
        try:
            secret = int(data['private'], 16)
            if 0 < secret < N:
                return secret
        except (KeyError, TypeError, ValueError):
            pass
        secret = secrets.randbelow(N - 1) + 1
        uzak._write(folder / KEY_FILE, {'private': format(secret, '064x')})
        return secret


def public_key(folder) -> str:
    return b64url(public_bytes(_key(folder)))


def _state(folder):
    data = uzak._read(folder / STATE_FILE, {})
    data.setdefault('subscriptions', [])
    return data


def allowed_endpoint(endpoint) -> bool:
    if not isinstance(endpoint, str) or len(endpoint) > 1024:
        return False
    parts = urlsplit(endpoint)
    host = (parts.hostname or '').lower()
    return (parts.scheme == 'https' and parts.port in (None, 443) and not parts.username and not parts.password
            and (host in PUSH_HOSTS or host.endswith(PUSH_SUFFIXES)))


def subscribe(folder, payload):
    """Tarayıcının PushSubscription.toJSON() çıktısını kaydeder; aynı adres bir kez tutulur."""
    sub = payload.get('subscription') if isinstance(payload, dict) else None
    if not isinstance(sub, dict) or not allowed_endpoint(sub.get('endpoint')):
        raise ValueError('Geçersiz abonelik: adres bilinen bir push servisinin https adresi olmalı')
    with _mutex:
        data = _state(folder)
        rows = [s for s in data['subscriptions'] if s['endpoint'] != sub['endpoint']]
        label = payload.get('cihaz') if isinstance(payload.get('cihaz'), str) else ''
        rows.append({'endpoint': sub['endpoint'], 'cihaz': label[:60], 'at': int(time.time())})
        data['subscriptions'] = rows[-MAX_SUBSCRIPTIONS:]
        uzak._write(folder / STATE_FILE, data)
        return {'ok': True, 'subscriptions': len(data['subscriptions'])}


def unsubscribe(folder, endpoint):
    with _mutex:
        data = _state(folder)
        before = len(data['subscriptions'])
        data['subscriptions'] = [s for s in data['subscriptions'] if s['endpoint'] != endpoint]
        uzak._write(folder / STATE_FILE, data)
        return {'ok': True, 'removed': before - len(data['subscriptions'])}


def summary(folder):
    data = _state(folder)
    return {'publicKey': public_key(folder), 'subscriptions': len(data['subscriptions']), 'last': data.get('last')}


# ---- Gönderme -------------------------------------------------------------------------------

def vapid_header(folder, endpoint, subject, at=None) -> str:
    parts = urlsplit(endpoint)
    secret = _key(folder)
    claims = {'aud': f'{parts.scheme}://{parts.netloc}', 'exp': int(at or time.time()) + 12 * 3600, 'sub': subject}
    head = b64url(json.dumps({'typ': 'JWT', 'alg': 'ES256'}, separators=(',', ':')).encode())
    body = b64url(json.dumps(claims, separators=(',', ':')).encode())
    token = f'{head}.{body}'
    return f'vapid t={token}.{b64url(sign(secret, token.encode()))}, k={b64url(public_bytes(secret))}'


def _send_one(folder, endpoint, subject, opener):
    request = urllib.request.Request(endpoint, data=b'', method='POST', headers={
        'TTL': str(TTL), 'Urgency': 'high', 'Authorization': vapid_header(folder, endpoint, subject), 'Content-Length': '0'})
    try:
        with opener(request, timeout=10) as reply:
            return reply.status
    except urllib.error.HTTPError as error:
        return error.code
    except (OSError, ValueError):
        return 0


def send(folder, title, body, url='/bekleyenler', subject='mailto:pano@roku-project.invalid', opener=None):
    """Bütün abonelere boş push gönderir; servis aboneliği silindi derse (404/410) abonelik düşer."""
    with _mutex:
        data = _state(folder)
        data['last'] = {'title': title[:120], 'body': body[:240], 'url': url, 'at': int(time.time())}
        uzak._write(folder / STATE_FILE, data)
        endpoints = [s['endpoint'] for s in data['subscriptions']]
    opener = opener or urllib.request.urlopen
    results = {e: _send_one(folder, e, subject, opener) for e in endpoints if allowed_endpoint(e)}
    gone = [e for e, code in results.items() if code in (404, 410)]
    for endpoint in gone:
        unsubscribe(folder, endpoint)
    return {'sent': sum(1 for c in results.values() if 200 <= c < 300), 'failed': len(results) - len(gone) - sum(1 for c in results.values() if 200 <= c < 300),
            'removed': len(gone)}


def inbox_items(box):
    """pano.js ile aynı anahtarlar: aynı iş hem masaüstünde hem telefonda aynı iş sayılır."""
    out = []
    for q in box.get('questions', []):
        title = ('Plan onayı: ' if q.get('kind') == 'plan' else 'Birleşim onayı: ' if q.get('kind') == 'birlesim' else '') + str(q.get('title', ''))
        out.append((f"q:{q.get('id')}:{q.get('key')}", title))
    out += [(f"p:{p.get('id')}", 'Onay bekleyen plan: ' + str(p.get('title', ''))) for p in box.get('plans', [])]
    out += [(f"t:{t.get('name')}", 'Çalışma ağacı kararı: ' + str(t.get('name', ''))) for t in box.get('trees', [])]
    out += [(f"s:{x.get('kind')}:{x.get('task', '')}", str(x.get('text', ''))) for x in box.get('sync', [])]
    return out


def done_items(box):
    """Biten görevler ve tamamlanan planlar; pano.js ile aynı anahtarlar."""
    done = box.get('done') or {}
    return ([(f"d:t:{t.get('code')}", f"{t.get('code')} · {t.get('title', '')}") for t in done.get('tasks', [])]
            + [(f"d:p:{p.get('id')}", 'Plan: ' + str(p.get('title', ''))) for p in done.get('plans', [])])


def check(store, project_name, subject, opener=None):
    """Bir kez bakar: yeni bekleyen iş, biten görev ya da tamamlanan plan varsa bildirir. İlk bakış var olanları yeni
    saymaz. Yöneticinin turunu bitirmesi bildirilmez; proje sahibini bekleyen bir şey ya da sonuç bildirilir."""
    folder = store.folder
    box = store.inbox()
    items, finished = inbox_items(box), done_items(box)
    with _mutex:
        data = _state(folder)
        first, first_done = 'seen' not in data, 'doneSeen' not in data
        seen, seen_done = set(data.get('seen', [])), set(data.get('doneSeen', []))
        fresh = [] if first else [i for i in items if i[0] not in seen]
        fresh_done = [] if first_done else [i for i in finished if i[0] not in seen_done]
        data['seen'], data['doneSeen'] = [i[0] for i in items], [i[0] for i in finished]
        uzak._write(folder / STATE_FILE, data)
        subscribed = bool(data['subscriptions'])
    if not subscribed or not (fresh or fresh_done):
        return None
    if fresh:   # bekleyen iş önce gelir: proje sahibinden bir şey isteniyor
        title = f'{project_name}: seni bekleyen ' + ('yeni bir iş' if len(fresh) == 1 else f'{len(fresh)} yeni iş')
        body = fresh[0][1] + (f' ve {len(fresh) - 1} iş daha' if len(fresh) > 1 else '')
        return send(folder, title, body, '/bekleyenler', subject, opener)
    plan_only = all(i[0].startswith('d:p:') for i in fresh_done)
    title = f'{project_name}: ' + ('plan tamamlandı' if plan_only else 'görev tamamlandı') if len(fresh_done) == 1 \
        else f'{project_name}: {len(fresh_done)} iş tamamlandı'
    body = fresh_done[0][1] + (f' ve {len(fresh_done) - 1} iş daha' if len(fresh_done) > 1 else '')
    return send(folder, title, body, '/planlar' if plan_only else '/', subject, opener)


def watch(store, name_of, subject_of, stop, every=10.0):
    """Pano sunucusunun yanında çalışan bekçi; hata pano işini durdurmaz."""
    while not stop.wait(every):
        try:
            check(store, name_of(), subject_of())
        except Exception:
            pass


# ---- Uygulama simgesi -----------------------------------------------------------------------
SHELL, AMBER, LINE = (0x20, 0x20, 0x20), (0xF2, 0xA5, 0x16), (0xF4, 0xF4, 0xF4)
_icons = {}


def icon_png(size: int) -> bytes:
    """Kurulan uygulamanın simgesi: panonun kabuk rengi üstünde, sekme simgesindeki amber nokta. Tam dolu kare;
    telefon kendi maskesini uygular (maskable)."""
    import struct
    import zlib
    if size not in _icons:
        center, ring, dot = (size - 1) / 2, size * 0.30, size * 0.22
        rows = bytearray()
        for y in range(size):
            rows.append(0)
            for x in range(size):
                d = ((x - center) ** 2 + (y - center) ** 2) ** 0.5
                ring_cover = max(0.0, min(1.0, ring + 0.5 - d)) - max(0.0, min(1.0, ring - size * 0.025 + 0.5 - d))
                dot_cover = max(0.0, min(1.0, dot + 0.5 - d))
                pixel = SHELL
                for color, cover in ((LINE, ring_cover * 0.35), (AMBER, dot_cover)):
                    pixel = tuple(round(a + (b - a) * cover) for a, b in zip(pixel, color))
                rows += bytes(pixel)

        def chunk(kind, data):
            return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xFFFFFFFF)
        _icons[size] = (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
                        + chunk(b'IDAT', zlib.compress(bytes(rows), 9)) + chunk(b'IEND', b''))
    return _icons[size]


ICON_SIZES = (180, 192, 512)


def manifest(name):
    return {'name': f'{name} · Pano', 'short_name': name[:12] or 'Pano', 'start_url': '/bekleyenler', 'scope': '/',
            'display': 'standalone', 'background_color': '#202020', 'theme_color': '#202020', 'lang': 'tr',
            'icons': [{'src': f'/ikon/{s}.png', 'sizes': f'{s}x{s}', 'type': 'image/png', 'purpose': 'any maskable'}
                      for s in (192, 512)]}
