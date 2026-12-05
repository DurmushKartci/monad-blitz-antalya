#!/usr/bin/env python3
"""İki makine arasında mesaj ve başarılı Git push bildirimi."""
import argparse
import getpass
import json
import math
import os
import re
from pathlib import Path
import ssl
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, build_opener, HTTPSHandler, HTTPRedirectHandler, ProxyHandler


class Hata(Exception):
    def __init__(self, kod, mesaj):
        self.kod, self.mesaj = kod, mesaj


def dizin():
    # Sentetik testlerde XDG_CONFIG_HOME geçici dizine yönlendirilir.
    return Path(os.environ.get("XDG_CONFIG_HOME", str(Path.home() / ".config"))) / "gunes-payi"


def atomik_yaz(yol, metin):
    yol.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd, gecici = tempfile.mkstemp(dir=yol.parent, prefix=".tunel-")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as dosya:
            os.fchmod(dosya.fileno(), 0o600)
            dosya.write(metin)
            dosya.flush()
            os.fsync(dosya.fileno())
        os.replace(gecici, yol)
    finally:
        if os.path.exists(gecici):
            os.unlink(gecici)


def ayarlar():
    veri = {}
    yol = dizin() / "tunel.env"
    if yol.exists():
        try:
            for satir in yol.read_text(encoding="utf-8").splitlines():
                if satir.strip() and not satir.lstrip().startswith("#"):
                    anahtar, deger = satir.split("=", 1)
                    veri[anahtar.strip()] = deger.strip()
        except (OSError, ValueError, UnicodeError):
            raise Hata(2, "Ayar dosyası okunamadı; kur komutunu çalıştırın.")
    for ad in ("TUNEL_URL", "TUNEL_TOKEN", "TUNEL_BEN", "TUNEL_CA"):
        if ad in os.environ:
            veri[ad] = os.environ[ad]
    veri.setdefault("TUNEL_CA", str(Path(__file__).with_name("roku-vds.crt")))
    if any(not veri.get(a) for a in ("TUNEL_URL", "TUNEL_TOKEN", "TUNEL_BEN")):
        raise Hata(2, "Ayar eksik; önce kur komutunu çalıştırın.")
    url = urlsplit(veri["TUNEL_URL"])
    if (url.scheme not in ("http", "https") or not url.hostname or url.username
            or url.password or url.query or url.fragment or url.path not in ("", "/")):
        raise Hata(2, "TUNEL_URL geçerli bir sunucu kök adresi olmalı.")
    if url.scheme == "http" and url.hostname not in ("127.0.0.1", "localhost", "::1"):
        raise Hata(2, "Düz HTTP yalnız localhost testleri için kullanılabilir.")
    if any("\n" in v or "\r" in v for v in veri.values()):
        raise Hata(2, "Ayarlar tek satır olmalı.")
    return veri


class YonlendirmeYok(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None  # Authorization farklı adrese taşınmaz.


def istek(ayar, yol, veri=None, timeout=65):
    try:
        baglam = None
        if urlsplit(ayar["TUNEL_URL"]).scheme == "https":
            baglam = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
            baglam.minimum_version = ssl.TLSVersion.TLSv1_2
            baglam.hostname_checks_common_name = False
            try:
                baglam.load_verify_locations(cafile=ayar["TUNEL_CA"])
            except (OSError, ssl.SSLError):
                raise Hata(2, "CA sertifikası eksik veya geçersiz; TUNEL_CA ayarını kontrol edin.")
        ham = None if veri is None else json.dumps(veri, ensure_ascii=False).encode("utf-8")
        req = Request(ayar["TUNEL_URL"].rstrip("/") + yol, data=ham,
                      headers={"Authorization": "Bearer " + ayar["TUNEL_TOKEN"],
                               "Content-Type": "application/json"})
        opener = build_opener(ProxyHandler({}), YonlendirmeYok(), HTTPSHandler(context=baglam))
        with opener.open(req, timeout=timeout) as cevap:
            return json.load(cevap)
    except HTTPError as e:
        raise Hata(4 if e.code in (401, 403) else 3,
                   "Yetki reddedildi (401/403); belirteci kontrol edin." if e.code in (401, 403)
                   else "Sunucu isteği reddetti.")
    except (URLError, OSError, ValueError):
        raise Hata(3, "Bağlantı kurulamadı; adresi, ağı, saati ve sertifikayı kontrol edin.")


def gonder(ayar, kime, metin, tur="not", commit=None):
    veri = dict(kimden=ayar["TUNEL_BEN"], kime=kime, tur=tur, metin=metin)
    if commit is not None:
        veri["commit"] = commit
    return istek(ayar, "/v1/mesaj", veri)


def yaz(kayitlar, token):
    for k in kayitlar:
        # Terminal kontrol karakterleri etkisizleştirilir; kendi belirteci asla basılmaz.
        metin = f'[{k["id"]}] {k["at"]} {k["kimden"]} → {k["kime"]} ({k["tur"]}): {k["metin"]}'
        metin = metin.replace(token, "[gizli]")
        print("".join(c if c.isprintable() else " " for c in metin), flush=True)


def dinle(ayar, sure):
    yol = dizin() / "tunel.son"
    try:
        sonra = int(yol.read_text().strip()) if yol.exists() else 0
        if sonra < 0:
            raise ValueError()
    except (OSError, ValueError):
        raise Hata(2, "Son mesaj dosyası geçersiz.")
    bitis = None if sure is None else time.monotonic() + sure
    gecikme = 1
    while True:
        kalan = None if bitis is None else bitis - time.monotonic()
        if kalan is not None and kalan <= 0:
            return 0
        bekle = 55 if kalan is None else min(55, kalan)
        try:
            kayitlar = istek(ayar, "/v1/mesaj?" + urlencode(dict(
                kime=ayar["TUNEL_BEN"], sonra=sonra, bekle=bekle)),
                timeout=65 if kalan is None else max(0.001, min(65, kalan)))
            gecikme = 1
            if kayitlar:
                yaz(kayitlar, ayar["TUNEL_TOKEN"])
                atomik_yaz(yol, str(max(k["id"] for k in kayitlar)) + "\n")
                return 0
        except Hata as e:
            if e.kod != 3:
                raise
            print("Hata: bağlantı kesildi; yeniden deneniyor.", file=sys.stderr, flush=True)
            kalan = gecikme if bitis is None else min(gecikme, max(0, bitis - time.monotonic()))
            time.sleep(kalan)
            gecikme = min(gecikme * 2, 30)


def git(*args):
    sonuc = subprocess.run(["git", *args], capture_output=True, text=True)
    return sonuc.stdout.strip() if sonuc.returncode == 0 else None


def push(argumanlar):
    # Yapılandırma push'tan önce doğrulanır; git çıktısı URL içindeki sırları sızdıramaz.
    ayar = ayarlar()
    bas = git("rev-parse", "HEAD")
    dal = git("branch", "--show-current") or "ayrık HEAD"
    sonuc = subprocess.run(["git", "push", "--porcelain", *argumanlar],
                           capture_output=True, text=True)
    if sonuc.returncode:
        # Git hata ayrıntısını koru; URL kullanıcı bilgisi ve tünel belirteci gizli kalır.
        hata = re.sub(r"([a-zA-Z][a-zA-Z0-9+.-]*://)[^\s/]*@", r"\1[gizli]@",
                      sonuc.stderr).replace(ayar["TUNEL_TOKEN"], "[gizli]")
        if hata.strip():
            print(hata.rstrip(), file=sys.stderr)
        print("Hata: git push başarısız; bildirim gönderilmedi.", file=sys.stderr)
        return sonuc.returncode
    # Porcelain çıktısı gerçek hedefin aralığını verir; upstream farklı olabilir.
    # Birden çok ref veya yeni dal varsa güvenilir tek aralık yoktur: son üç commit.
    satirlar = [s.split("\t") for s in sonuc.stdout.splitlines() if "\t" in s]
    aralik = None
    if len(satirlar) == 1 and len(satirlar[0]) >= 3:
        aday = satirlar[0][2].split(" ", 1)[0]
        if ".." in aday and all(c in "0123456789abcdef." for c in aday):
            aralik = aday.replace("...", "..")
    basliklar = git("log", "--format=%s", *([aralik] if aralik else ["-3"]))
    if not basliklar:
        basliklar = git("log", "-3", "--format=%s") or "Commit başlığı alınamadı"
    sha = (bas or "bilinmiyor")[:12]
    metin = f"Push tamamlandı; dal: {dal}; commit: {sha}\n{basliklar}"
    gonder(ayar, "herkes", metin[:4000], "push", sha)
    print("Push tamamlandı; bildirim gönderildi.")
    return 0


def pozitif(deger):
    try:
        sayi = float(deger)
        if not math.isfinite(sayi) or sayi < 0:
            raise ValueError()
        return sayi
    except ValueError:
        raise argparse.ArgumentTypeError("Süre sonlu ve negatif olmayan bir sayı olmalı")


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    try:
        if argv and argv[0] == "push":
            return push(argv[1:])
        p = argparse.ArgumentParser(description=__doc__)
        alt = p.add_subparsers(dest="komut", required=True)
        kur = alt.add_parser("kur")
        kur.add_argument("--url", required=True)
        kur.add_argument("--ben", required=True)
        kur.add_argument("--ca")
        kur.add_argument("--token-stdin", action="store_true")
        gon = alt.add_parser("gonder")
        gon.add_argument("--kime", required=True)
        gon.add_argument("--metin", required=True)
        gon.add_argument("--tur", choices=("push", "not", "soru", "cevap"), default="not")
        din = alt.add_parser("dinle")
        din.add_argument("--sure", type=pozitif)
        son = alt.add_parser("son")
        son.add_argument("-n", type=int, default=10)
        alt.add_parser("saglik")
        alt.add_parser("push", help="git push argümanları")
        a = p.parse_args(argv)
        if a.komut == "kur":
            token = sys.stdin.readline().strip() if a.token_stdin else getpass.getpass("Tünel belirteci: ")
            degerler = dict(TUNEL_URL=a.url, TUNEL_BEN=a.ben, TUNEL_TOKEN=token,
                            TUNEL_CA=str(Path(a.ca).expanduser().resolve()) if a.ca else
                            str(Path(__file__).with_name("roku-vds.crt")))
            if any(not v or "\n" in v or "\r" in v for v in degerler.values()):
                raise Hata(2, "Kurulum alanları boş olamaz ve tek satır olmalı.")
            atomik_yaz(dizin() / "tunel.env", "".join(f"{k}={v}\n" for k, v in degerler.items()))
        ayar = ayarlar()
        if a.komut in ("kur", "saglik"):
            istek(ayar, "/v1/saglik")
            print("Tünel sağlıklı.")
        elif a.komut == "gonder":
            gonder(ayar, a.kime, a.metin, a.tur)
            print("Mesaj gönderildi.")
        elif a.komut == "dinle":
            return dinle(ayar, a.sure)
        elif a.komut == "son":
            if a.n < 1:
                raise Hata(2, "Mesaj sayısı pozitif olmalı.")
            kayitlar = istek(ayar, "/v1/mesaj?" + urlencode(dict(kime=ayar["TUNEL_BEN"], sonra=0)))
            yaz(kayitlar[-a.n:], ayar["TUNEL_TOKEN"])
        return 0
    except Hata as e:
        print("Hata: " + e.mesaj, file=sys.stderr)
        return e.kod
    except (OSError, ValueError, EOFError):
        print("Hata: yerel ayarlar veya komut okunamadı.", file=sys.stderr)
        return 2
    except KeyboardInterrupt:
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
