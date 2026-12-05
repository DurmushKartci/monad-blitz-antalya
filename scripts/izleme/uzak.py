"""Panonun uzaktan erişim katmanı: alan adı, şifre, oturum çerezi ve deneme sınırı.

Pano varsayılan olarak yalnız bu makineden açılır. Proje sahibi bir tünelle (ör. Cloudflare Tunnel) kendi
alt alan adına bağlarsa tünelden gelen her istek burada tanımlanan şifreyle giriş ister. Ayar ve oturumlar
Git dışındadır (`.roku-local/izleme/`); şifrenin kendisi saklanmaz, yalnız tuzlu özeti saklanır.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import tempfile
import threading
import time

CONFIG, SESSIONS, ATTEMPTS, REVOKED = 'uzak.json', 'uzak-oturumlar.json', 'uzak-deneme.json', 'uzak-iptal.json'
COOKIE, PREVIEW_COOKIE = 'roku_pano', 'roku_onizleme'
SESSION_DAYS = 30
MIN_PASSWORD = 12
FREE_ATTEMPTS = 5          # bu kadar yanlış denemeden sonra bekleme başlar
MAX_LOCK = 3600
FORGET_AFTER = 3600     # son yanlış denemeden bu kadar sonra sayaç sıfırlanır
TOTAL_FAILS = 40        # bir saatte bütün adreslerden gelen yanlış deneme tavanı; aşılınca yeni giriş bir saat kapanır
TOTAL = '*'             # tavanın sayaç anahtarı (adres olamayacak bir ad)
_mutex = threading.RLock()
# (pano klasörü, belirteç özeti) → (bitiş, o anki gizli değer). Yalnız çalışan panonun belleğindedir. Modül farklı adlarla
# iki kez yüklense de (ör. `uzak` ve `scripts.izleme.uzak`) süreç içinde tek kayıt paylaşılır.
import sys as _sys
import types as _types
_sessions = _sys.modules.setdefault('roku_pano_oturumlari', _types.SimpleNamespace(data={})).data
FORWARD_HEADERS = ('Cf-Connecting-Ip', 'Cf-Ray', 'X-Forwarded-For', 'X-Forwarded-Host', 'X-Real-Ip', 'Forwarded')
HOST = re.compile(r'(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}')


def _read(path, default):
    try:
        data = json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return default
    return data if isinstance(data, type(default)) else default  # bozuk dosya yokmuş gibi davranılır


def _write(path, data):
    """Dosya baştan yalnız sahibinin okuyabileceği izinle yazılır ve tek adımda yerine konur."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temp = tempfile.mkstemp(prefix=path.name + '.', suffix='.tmp', dir=path.parent)  # mkstemp 0600 açar
    try:
        with os.fdopen(handle, 'w', encoding='utf-8') as stream:
            stream.write(json.dumps(data, ensure_ascii=False))
        os.replace(temp, path)
    except BaseException:
        try:
            os.unlink(temp)
        except OSError:
            pass
        raise


class locked:
    """Giriş kayıtları aynı anda tek yerden değişir: iş parçacıkları ve süreçler arasında."""

    def __init__(self, folder):
        self.folder = Path(folder)

    def __enter__(self):
        _mutex.acquire()
        self.folder.mkdir(parents=True, exist_ok=True)
        self.handle = (self.folder / 'uzak.lock').open('a')
        try:
            import fcntl
            fcntl.flock(self.handle, fcntl.LOCK_EX)
        except (ImportError, OSError):
            pass

    def __exit__(self, *_):
        self.handle.close()
        _mutex.release()


def clean_host(value):
    value = (value or '').strip().lower().rstrip('.')
    return value if HOST.fullmatch(value) else None


def load(folder):
    data = _read(Path(folder) / CONFIG, {})
    return data if isinstance(data, dict) else {}


def ready(config):
    """Uzak erişim ancak alan adı ve şifre birlikte tanımlıysa açıktır."""
    return bool(config.get('host') and config.get('password') and config.get('secret'))


def setup(folder, host, preview_host=None, access=None):
    host, preview = clean_host(host), clean_host(preview_host) if preview_host else None
    if not host or (preview_host and not preview) or preview == host:
        raise ValueError('Alan adı geçersiz. Örnek: pano.ornek.com; önizleme için ayrı bir alt alan adı (ör. onizleme.ornek.com).')
    with locked(folder):
        config = load(folder)
        config.update(host=host, previewHost=preview)
        if access is not None:
            config['access'] = bool(access)
        config.setdefault('secret', secrets.token_hex(32))
        _write(Path(folder) / CONFIG, config)
    return config


def disable(folder):
    for name in (CONFIG, SESSIONS, ATTEMPTS, REVOKED):
        try:
            (Path(folder) / name).unlink()
        except OSError:
            pass


def _digest(password, salt):
    if not hasattr(hashlib, 'scrypt'):
        raise ValueError('Bu Python kurulumunda scrypt yok (OpenSSL ile derlenmiş Python 3.11+ gerekir).')
    return hashlib.scrypt(password.encode('utf-8'), salt=bytes.fromhex(salt), n=2 ** 14, r=8, p=1, dklen=32).hex()


def set_password(folder, password):
    if not isinstance(password, str) or len(password) < MIN_PASSWORD:
        raise ValueError(f'Şifre en az {MIN_PASSWORD} karakter olmalı.')
    with locked(folder):
        config = load(folder)
        salt = secrets.token_hex(16)
        config['password'] = {'salt': salt, 'hash': _digest(password, salt)}
        config['signSalt'] = secrets.token_hex(16)   # imza anahtarı şifreden türetilir; şifre değişince eski imzalar düşer
        # Anahtarın kendisi saklanmaz; yalnız özeti saklanır. Pano yeniden başlayınca çerezdeki anahtar bununla tanınır.
        config['signCheck'] = _key_check(_digest('imza:' + password, config['signSalt']), config['signSalt'])
        # Şifre değişince her şey düşer: pano oturumları, önizleme geçişleri (yeni imza anahtarı) ve deneme sayaçları.
        config['secret'] = secrets.token_hex(32)
        _write(Path(folder) / CONFIG, config)
        _write(Path(folder) / ATTEMPTS, {})


def check_password(folder, password):
    """Verilen şifre kayıtlı şifre mi? Şifre tanımlı değilse False."""
    stored = load(folder).get('password')
    try:
        return bool(stored) and isinstance(password, str) and hmac.compare_digest(_digest(password, stored['salt']), stored['hash'])
    except (ValueError, KeyError, TypeError):
        return False


def unlock(folder):
    """Yanlış deneme beklemelerini siler; proje sahibi kendi bilgisayarından çalıştırır."""
    with locked(folder):
        _write(Path(folder) / ATTEMPTS, {})


def client_of(headers):
    """Deneme sayacının anahtarı: tünelin bildirdiği istemci adresi. Sayaç kişiye özeldir; biri yanlış
    deneyerek proje sahibini kilitleyemez."""
    value = (headers.get('Cf-Connecting-Ip') or (headers.get('X-Forwarded-For') or '').split(',')[0]).strip() if headers else ''
    return re.sub(r'[^0-9A-Fa-f:.]', '', value)[:64] or 'bilinmiyor'


def _attempt(folder, client):
    row = _read(Path(folder) / ATTEMPTS, {}).get(client)
    if not isinstance(row, dict) or time.time() - row.get('last', 0) > FORGET_AFTER:
        return {'fails': 0, 'until': 0, 'last': 0}
    return row


def locked_for(folder, client='bilinmiyor'):
    """Bu istemcinin (ya da toplam tavanın) yanlış denemelerinden sonra kalan bekleme süresi (saniye)."""
    until = max(_attempt(folder, client).get('until', 0), _attempt(folder, TOTAL).get('until', 0))
    return max(0, int(until - time.time()))


def sign_key(folder, password):
    """Cevap ve mesajları imzalayan anahtar. Şifreden türetilir ve diske yazılmaz: yalnız proje sahibi giriş
    yaptığında panonun belleğinde bulunur; şifreyi bilmeyen bir süreç geçerli imza üretemez."""
    salt = load(folder).get('signSalt')
    return bytes.fromhex(_digest('imza:' + password, salt)) if salt else None


def _key_check(key_hex, salt):
    return hashlib.sha256(bytes.fromhex(salt) + b'imza-ozeti:' + bytes.fromhex(key_hex)).hexdigest()


def cookie_name(kind, port):
    """Oturum çerezinin adı. Tarayıcı çerezi porta göre ayırmaz: aynı bilgisayarda iki projenin panosu aynı adı
    kullanırsa birine giriş diğerinin çerezini ezer. Yerel panoda ad bu yüzden portu taşır."""
    return COOKIE if kind == 'uzak' else f'{COOKIE}_{port}'


def session_cookie(folder, token, key):
    """Çerezin değeri: oturum belirteci, bitiş, imza anahtarı ve bunların anahtarla alınmış özeti.

    Anahtar çerezde durur ki pano yeniden başladığında proje sahibi yeniden şifre yazmasın: pano oturumu ve
    anahtarı çerezden geri kurar (`restore`). Diske yine anahtar yazılmaz; yalnız özeti durur."""
    if not key:
        return token
    expiry = str(int(time.time() + SESSION_DAYS * 86400))
    mac = hmac.new(key, f'{token}.{expiry}'.encode(), hashlib.sha256).hexdigest()
    return f'{token}.{expiry}.{key.hex()}.{mac}'


def _token_of(value):
    return (value or '').split('.', 1)[0]


def _token_hash(value):
    return hashlib.sha256(_token_of(value).encode()).hexdigest()


def restore(folder, value):
    """Pano yeniden başladıktan sonra çerezden oturumu geri kurar; imza anahtarını ya da None döndürür.

    Çerez ancak şifreden türeyen anahtarı taşıyorsa kabul edilir: anahtarın özeti kayıtlı özetle, çerezin özeti de
    anahtarla tutmalıdır. Şifre değişince özet de değişir, eski çerez düşer. Çıkış yapılmış belirteç geri kurulmaz."""
    try:
        token, expiry, key_hex, mac = (value or '').split('.')
        config = load(folder)
        salt, check = config.get('signSalt'), config.get('signCheck')
        if not (token and salt and check and config.get('password')) or int(expiry) <= time.time():
            return None
        key = bytes.fromhex(key_hex)
        if not hmac.compare_digest(_key_check(key_hex, salt), check):
            return None
        if not hmac.compare_digest(hmac.new(key, f'{token}.{expiry}'.encode(), hashlib.sha256).hexdigest(), mac):
            return None
        if _token_hash(value) in _read(Path(folder) / REVOKED, {}):
            return None
    except (ValueError, TypeError):
        return None
    _sessions[(str(Path(folder).resolve()), _token_hash(value))] = (int(expiry), config.get('secret'))
    return key


def sign(key, kind, record):
    fields = ('id', 'key', 'choice', 'note', 'at', 'kind', 'ref', 'commit', 'yama', 'ozet') if kind == 'cevap' else ('id', 'text', 'at')
    text = json.dumps([kind] + [str(record.get(name) or '') for name in fields], ensure_ascii=False)
    return hmac.new(key, text.encode('utf-8'), hashlib.sha256).hexdigest()


def login(folder, password, client='bilinmiyor', local=False):
    """Şifre doğruysa yeni oturum belirteci; değilse None. Yanlış denemeler o istemciyi katlanarak bekletir.

    Yerel giriş için alan adı gerekmez: şifre konduysa bilgisayarın kendisinden gelen yazma isteği de giriş ister."""
    with locked(folder):  # denetim ve sayaç tek adımdır: aynı anda gelen istekler sınırı aşamaz
        config = load(folder)
        if not (config.get('password') if local else ready(config)) or locked_for(folder, client):
            return None
        stored = config['password']
        try:
            good = isinstance(password, str) and hmac.compare_digest(_digest(password, stored['salt']), stored['hash'])
        except (ValueError, KeyError, TypeError):
            good = False
        now = time.time()
        attempts = {k: v for k, v in _read(Path(folder) / ATTEMPTS, {}).items()
                    if isinstance(v, dict) and now - v.get('last', 0) <= FORGET_AFTER}
        if not good:
            fails = _attempt(folder, client)['fails'] + 1
            wait = min(MAX_LOCK, 30 * 2 ** (fails - FREE_ATTEMPTS)) if fails >= FREE_ATTEMPTS else 0
            attempts[client] = {'fails': fails, 'until': now + wait, 'last': now}
            # Adres değiştirerek deneyen biri kişi başı sınıra takılmaz; toplam tavan onu durdurur. Bedeli: tavan
            # dolunca proje sahibi de bir saat yeni giriş yapamaz (açık oturumu sürer; kilit yerelden `uzak kilit-ac` ile açılır).
            total = attempts.get(TOTAL) if isinstance(attempts.get(TOTAL), dict) and now - attempts[TOTAL].get('since', 0) <= FORGET_AFTER else {'fails': 0, 'since': now}
            total = {'fails': total['fails'] + 1, 'since': total['since'], 'last': now, 'until': 0}
            if total['fails'] >= TOTAL_FAILS:
                total['until'] = total['since'] + FORGET_AFTER
            attempts[TOTAL] = total
            _write(Path(folder) / ATTEMPTS, dict(sorted(attempts.items(), key=lambda kv: kv[1]['last'])[-500:]))
            return None
        attempts.pop(client, None)
        _write(Path(folder) / ATTEMPTS, attempts)
        if config.get('signSalt') and not config.get('signCheck'):   # özet eklenmeden önce konmuş şifre: ilk girişte yazılır
            config['signCheck'] = _key_check(_digest('imza:' + password, config['signSalt']), config['signSalt'])
            _write(Path(folder) / CONFIG, config)
        token = secrets.token_urlsafe(32)
        # Oturumlar yalnız panonun belleğindedir: diske yazılmaz, bu yüzden dosyaya satır ekleyerek oturum üretilemez.
        # Pano yeniden başlayınca bellek boşalır; oturum, anahtarı taşıyan çerezden geri kurulur (`restore`).
        for key in [k for k, (expiry, _) in _sessions.items() if expiry <= now]:
            _sessions.pop(key, None)
        _sessions[(str(Path(folder).resolve()), hashlib.sha256(token.encode()).hexdigest())] = (now + SESSION_DAYS * 86400, config.get('secret'))
        return token


def valid_session(folder, token):
    if not token:
        return False
    expiry, secret = _sessions.get((str(Path(folder).resolve()), _token_hash(token)), (0, None))
    return expiry > time.time() and secret == load(folder).get('secret')   # şifre değişince gizli değer de değişir


def logout(folder, token):
    _sessions.pop((str(Path(folder).resolve()), _token_hash(token)), None)
    if _token_of(token):
        # Çıkış yapılmış çerez pano yeniden başlasa da geri kurulmaz: belirtecin özeti, ömrü dolana kadar burada durur.
        with locked(folder):
            now = time.time()
            rows = {k: v for k, v in _read(Path(folder) / REVOKED, {}).items() if isinstance(v, (int, float)) and v > now}
            rows[_token_hash(token)] = now + SESSION_DAYS * 86400
            _write(Path(folder) / REVOKED, rows)


def cookie_value(header, name):
    for part in (header or '').split(';'):
        key, _, value = part.strip().partition('=')
        if key == name:
            return value
    return None


def signed(config, ttl, purpose):
    """Kısa ömürlü imzalı değer: önizleme adresine geçişte ve onun çerezinde kullanılır."""
    expiry = str(int(time.time() + ttl))
    mac = hmac.new(bytes.fromhex(config['secret']), f'{purpose}.{expiry}'.encode(), hashlib.sha256).hexdigest()
    return f'{expiry}.{mac}'


def check_signed(config, value, purpose):
    try:
        expiry, mac = (value or '').split('.', 1)
        good = hmac.new(bytes.fromhex(config['secret']), f'{purpose}.{expiry}'.encode(), hashlib.sha256).hexdigest()
        return hmac.compare_digest(mac, good) and int(expiry) > time.time()
    except (ValueError, KeyError, TypeError):
        return False


def origin_of(headers, port, config):
    """İsteğin nereden geldiği: 'yerel', 'uzak' ya da None (reddedilir).

    Tünelden gelen istek, Host başlığı ne olursa olsun yönlendirme başlıklarından tanınır; böylece
    Cloudflare tüneli Host'u yerel adrese çevirecek biçimde ayarlansa bile giriş atlanamaz. Bu güvence
    yalnız yönlendirme başlığı ekleyen bir tünel için geçerlidir: Host'u yerel adrese çevirip hiçbir başlık
    eklemeyen bir aracı (düz ters vekil, ssh yönlendirmesi) yerel sayılır ve giriş istemez.
    """
    hosts = headers.get_all('Host', [])
    if len(hosts) != 1:
        return None
    forwarded = any(headers.get(name) for name in FORWARD_HEADERS)
    if hosts[0] in (f'127.0.0.1:{port}', f'localhost:{port}') and not forwarded:
        return 'yerel'
    return 'uzak'
