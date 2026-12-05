#!/usr/bin/env python3
"""Kilitli JSONL depolu, uzun yoklamalı mesaj sunucusu (Python 3.10+)."""
import argparse
import hmac
import json
import math
import os
from pathlib import Path
import ssl
import sys
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit


class Depo:
    def __init__(self, yol):
        self.yol = Path(yol)
        self.kosul = threading.Condition()
        self.kayitlar = []
        if self.yol.exists():
            with self.yol.open("rb+") as dosya:
                while True:
                    bas = dosya.tell()
                    satir = dosya.readline()
                    if not satir:
                        break
                    try:
                        kayit = json.loads(satir)
                    except (ValueError, UnicodeError):
                        if satir.endswith(b"\n"):
                            raise
                        dosya.truncate(bas)
                        print("Uyarı: mesaj günlüğünün yarım son satırı atlandı.", file=sys.stderr)
                        break
                    if type(kayit.get("id")) is not int or kayit["id"] <= self.son:
                        raise ValueError("Geçersiz mesaj günlüğü")
                    self.kayitlar.append(kayit)
                    if not satir.endswith(b"\n"):
                        dosya.write(b"\n")

    @property
    def son(self):
        return self.kayitlar[-1]["id"] if self.kayitlar else 0

    def ekle(self, veri):
        with self.kosul:
            kayit = dict(veri, id=self.son + 1,
                         at=datetime.now(timezone.utc).isoformat())
            self.yol.parent.mkdir(parents=True, exist_ok=True)
            with self.yol.open("a", encoding="utf-8") as dosya:
                dosya.write(json.dumps(kayit, ensure_ascii=False) + "\n")
                dosya.flush()
                os.fsync(dosya.fileno())
            self.kayitlar.append(kayit)
            self.kosul.notify_all()
            return kayit

    def al(self, kime, sonra, bekle):
        bitis = time.monotonic() + bekle
        with self.kosul:
            while True:
                sonuc = [k for k in self.kayitlar if k["id"] > sonra
                         and k["kime"] in (kime, "herkes")]
                kalan = bitis - time.monotonic()
                if sonuc or kalan <= 0:
                    return sonuc
                self.kosul.wait(kalan)


class Sunucu(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, adres, veri, token, sertifika=None, anahtar=None):
        if not token or "\n" in token or "\r" in token:
            raise ValueError("TUNEL_TOKEN gerekli")
        if bool(sertifika) != bool(anahtar):
            raise ValueError("Sertifika ve anahtar birlikte gerekli")
        if not sertifika and adres[0] not in ("127.0.0.1", "localhost", "::1"):
            raise ValueError("Düz HTTP yalnız localhost üzerinde kullanılabilir")
        self.depo = Depo(veri)
        self.token = token
        super().__init__(adres, Isleyici)
        try:
            if sertifika:
                baglam = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                baglam.minimum_version = ssl.TLSVersion.TLSv1_2
                baglam.load_cert_chain(sertifika, anahtar)
                self.socket = baglam.wrap_socket(
                    self.socket, server_side=True, do_handshake_on_connect=False)
        except Exception:
            self.server_close()
            raise


class Isleyici(BaseHTTPRequestHandler):
    timeout = 10

    def setup(self):
        super().setup()  # Soket zaman sınırı el sıkışmasından önce uygulanır.
        self.tls_hatasi = False
        if isinstance(self.connection, ssl.SSLSocket):
            try:
                self.connection.do_handshake()
            except OSError:
                self.tls_hatasi = True
                self.connection.close()

    def handle(self):
        if not self.tls_hatasi:
            super().handle()

    # Her cevap bağlantıyı kapatır; reddedilen gövde sonraki isteğe taşınmaz.
    def log_message(self, *args):
        pass

    def cevap(self, durum, veri):
        govde = json.dumps(veri, ensure_ascii=False).encode("utf-8")
        self.send_response(durum)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(govde)))
        self.end_headers()
        try:
            self.wfile.write(govde)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def istek(self):
        url = urlsplit(self.path)
        if url.path not in ("/v1/saglik", "/v1/mesaj"):
            return self.cevap(404, {"hata": "Yol bulunamadı"})
        if url.path != "/v1/saglik":
            verilen = self.headers.get("Authorization", "").encode("utf-8")
            beklenen = ("Bearer " + self.server.token).encode("utf-8")
            if not hmac.compare_digest(verilen, beklenen):
                return self.cevap(401, {"hata": "Yetki gerekli"})
        if self.command not in (("GET",) if url.path == "/v1/saglik" else ("GET", "POST")):
            return self.cevap(405, {"hata": "Yöntem desteklenmiyor"})
        if url.path == "/v1/saglik":
            return self.cevap(200, {"ok": True})
        if self.command == "GET":
            try:
                sorgu = parse_qs(url.query, strict_parsing=True)
                kime = sorgu["kime"][0]
                sonra = int(sorgu.get("sonra", ["0"])[0])
                bekle = float(sorgu.get("bekle", ["0"])[0])
                if not kime.strip() or sonra < 0 or not math.isfinite(bekle) or bekle < 0:
                    raise ValueError()
            except (KeyError, ValueError):
                return self.cevap(400, {"hata": "Geçersiz sorgu"})
            return self.cevap(200, self.server.depo.al(kime, sonra, min(bekle, 55)))
        try:
            if self.headers.get("Transfer-Encoding"):
                raise ValueError()
            uzunluk = int(self.headers.get("Content-Length", "-1"))
            if uzunluk < 0:
                raise ValueError()
            if uzunluk > 16384:
                return self.cevap(413, {"hata": "Gövde çok büyük"})
            self.connection.settimeout(10)
            ham = self.rfile.read(uzunluk)
            if len(ham) != uzunluk:
                raise ValueError()
            veri = json.loads(ham)
            if not isinstance(veri, dict):
                raise ValueError()
            alanlar = ("kimden", "kime", "tur", "metin")
            if any(not isinstance(veri.get(a), str) or not veri[a].strip() for a in alanlar):
                raise ValueError()
            if set(veri) - set((*alanlar, "commit")):
                raise ValueError()
            if veri["tur"] not in ("push", "not", "soru", "cevap") or len(veri["metin"]) > 4000:
                raise ValueError()
            if "commit" in veri and not isinstance(veri["commit"], str):
                raise ValueError()
        except (ValueError, UnicodeError, OSError):
            return self.cevap(400, {"hata": "Geçersiz mesaj"})
        try:
            kayit = self.server.depo.ekle(veri)
        except OSError:
            return self.cevap(500, {"hata": "Mesaj kaydedilemedi"})
        self.cevap(201, kayit)

    do_GET = do_POST = do_PUT = do_DELETE = do_PATCH = do_HEAD = do_OPTIONS = istek

    def __getattr__(self, ad):
        # BaseHTTPRequestHandler aksi halde bilinmeyen yönteme 501 verir.
        if ad.startswith("do_"):
            return self.istek
        raise AttributeError(ad)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=4790)
    p.add_argument("--veri", required=True)
    p.add_argument("--sertifika")
    p.add_argument("--anahtar")
    a = p.parse_args()
    try:
        with Sunucu((a.host, a.port), a.veri, os.environ.get("TUNEL_TOKEN"),
                    a.sertifika, a.anahtar) as sunucu:
            sunucu.serve_forever()
    except KeyboardInterrupt:
        return 0
    except (OSError, ValueError):
        print("Hata: sunucu ayarlarını, veri dosyasını ve TLS dosyalarını kontrol edin.")
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
