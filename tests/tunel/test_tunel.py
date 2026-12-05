"""Yalnız geçici dosyalar ve loopback üzerinde tünel sözleşmesi."""
import concurrent.futures
import contextlib
import io
import importlib.util
import json
import os
from pathlib import Path
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from unittest import mock
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
CLIENT = ROOT / "scripts/tunel/tunel.py"
spec = importlib.util.spec_from_file_location("tunel_sunucu", ROOT / "scripts/tunel/sunucu.py")
sunucu = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sunucu)
client_spec = importlib.util.spec_from_file_location("tunel_istemci", CLIENT)
istemci = importlib.util.module_from_spec(client_spec)
client_spec.loader.exec_module(istemci)
TOKEN = "sentetik-test-belirteci"


class TunelTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.yol = Path(self.tmp.name)
        self.server = sunucu.Sunucu(("127.0.0.1", 0), self.yol / "mesaj.jsonl", TOKEN)
        self.baslat(self.server)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        self.env = dict(os.environ)
        for k in list(self.env):
            if k.startswith("TUNEL_"):
                del self.env[k]
        self.env["XDG_CONFIG_HOME"] = str(self.yol / "config")
        self.config = self.yol / "config/gunes-payi"
        self.config.mkdir(parents=True)
        (self.config / "tunel.env").write_text(
            f"TUNEL_URL={self.url}\nTUNEL_TOKEN={TOKEN}\nTUNEL_BEN=alici\n", encoding="utf-8")

    def baslat(self, server):
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        def kapat():
            server.shutdown()
            server.server_close()
            thread.join(2)
            self.assertFalse(thread.is_alive())
        self.addCleanup(kapat)

    def req(self, yol="/v1/mesaj?kime=alici", veri=None, token=TOKEN, method=None):
        headers = {} if token is None else {"Authorization": "Bearer " + token}
        ham = json.dumps(veri).encode() if veri is not None else None
        with urlopen(Request(self.url + yol, data=ham, headers=headers, method=method), timeout=3) as r:
            return r.status, json.load(r)

    def gonder(self, **kw):
        return self.req("/v1/mesaj", dict(kimden="gonderen", kime="alici", tur="not", metin="Merhaba", **kw))[1]

    def cli(self, *args, env=None, cwd=None, input=None):
        return subprocess.run([sys.executable, str(CLIENT), *args], env=env or self.env,
                              cwd=cwd, input=input, capture_output=True, text=True, timeout=6)

    def test_yetki_ve_saglik(self):
        for token in (None, "yanlis"):
            with self.assertRaises(HTTPError) as cm:
                self.req(token=token)
            self.assertEqual(cm.exception.code, 401)
        self.assertEqual(self.req("/v1/saglik", token=None), (200, {"ok": True}))
        env = dict(self.env, TUNEL_TOKEN="yanlis")
        self.assertEqual(self.cli("gonder", "--kime", "x", "--metin", "x", env=env).returncode, 4)

    def test_gonder_al_sonra_herkes(self):
        ilk = self.gonder()
        ikinci = self.req("/v1/mesaj", dict(kimden="gonderen", kime="herkes", tur="push", metin="Yeni commit", commit="abc"))[1]
        self.req("/v1/mesaj", dict(kimden="gonderen", kime="baskasi", tur="soru", metin="Özel"))
        self.assertEqual(ilk["id"], 1)
        self.assertIn("+00:00", ilk["at"])
        self.assertEqual(self.req()[1], [ilk, ikinci])
        self.assertEqual(self.req("/v1/mesaj?kime=alici&sonra=1")[1], [ikinci])
        self.assertEqual(self.req("/v1/mesaj?kime=diger")[1], [ikinci])
        depo = sunucu.Depo(self.yol / "mesaj.jsonl")
        self.assertEqual(depo.son, 3)
        self.assertEqual(depo.ekle(dict(kimden="x", kime="x", tur="not", metin="x"))["id"], 4)

    def test_long_poll_erken_doner(self):
        with concurrent.futures.ThreadPoolExecutor() as pool:
            bas = time.monotonic()
            future = pool.submit(self.req, "/v1/mesaj?kime=alici&bekle=2")
            time.sleep(0.15)
            self.assertFalse(future.done())
            mesaj = self.gonder()
            self.assertEqual(future.result(timeout=1)[1], [mesaj])
            self.assertLess(time.monotonic() - bas, 1.5)

    def test_eszamanli_yazma(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            ids = list(pool.map(lambda _: self.gonder()["id"], range(12)))
        self.assertEqual(sorted(ids), list(range(1, 13)))
        self.assertEqual(sunucu.Depo(self.yol / "mesaj.jsonl").son, 12)

    def test_boyut_yol_yontem_json(self):
        for yol, method, ham, kod in [
            ("/bilinmiyor", "GET", None, 404),
            ("/v1/mesaj", "DELETE", None, 405),
            ("/v1/mesaj", "TRACE", None, 405),
            ("/v1/mesaj", "BILINMEYEN", None, 405),
            ("/v1/saglik", "POST", b"{}", 405),
            ("/v1/mesaj", "POST", b"{", 400),
            ("/v1/mesaj", "POST", b"x" * 16385, 413),
            ("/v1/mesaj", "POST", b"[]", 400),
            ("/v1/mesaj?kime=x&bekle=nan", "GET", None, 400),
        ]:
            with self.subTest(yol=yol, kod=kod):
                req = Request(self.url + yol, data=ham, method=method,
                              headers={"Authorization": "Bearer " + TOKEN})
                with self.assertRaises(HTTPError) as cm:
                    urlopen(req, timeout=3)
                self.assertEqual(cm.exception.code, kod)
                cm.exception.close()
        for alan, deger in (("metin", "x" * 4001), ("tur", "yanlis"), ("kime", "")):
            veri = dict(kimden="x", kime="x", tur="not", metin="x")
            veri[alan] = deger
            with self.assertRaises(HTTPError) as cm:
                self.req("/v1/mesaj", veri)
            self.assertEqual(cm.exception.code, 400)
        self.assertEqual(self.req("/v1/mesaj", dict(kimden="x", kime="x", tur="not", metin="x" * 4000))[0], 201)

    def test_dinle_sure_mesajsiz(self):
        bas = time.monotonic()
        r = self.cli("dinle", "--sure", "0.25")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(r.stdout, "")
        self.assertLess(time.monotonic() - bas, 1.5)
        self.assertFalse((self.config / "tunel.son").exists())

    def test_dinle_mesajla_cikar_son_degistirmez(self):
        proc = subprocess.Popen([sys.executable, str(CLIENT), "dinle", "--sure", "3"],
                                env=self.env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        try:
            time.sleep(0.15)
            self.assertIsNone(proc.poll())
            self.gonder()
            out, err = proc.communicate(timeout=2)
            self.assertEqual(proc.returncode, 0, err)
            self.assertIn("Merhaba", out)
            self.assertEqual((self.config / "tunel.son").read_text().strip(), "1")
            self.assertEqual(self.cli("dinle", "--sure", "0.1").stdout, "")
            self.assertIn("Merhaba", self.cli("son", "-n", "1").stdout)
            self.assertEqual((self.config / "tunel.son").read_text().strip(), "1")
        finally:
            if proc.poll() is None:
                proc.kill()
            proc.communicate()

    def test_kur_izin_ve_sir(self):
        (self.config / "tunel.env").unlink()
        r = self.cli("kur", "--url", self.url, "--ben", "alici", "--token-stdin", input=TOKEN + "\n")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertNotIn(TOKEN, r.stdout + r.stderr)
        self.assertEqual((self.config / "tunel.env").stat().st_mode & 0o777, 0o600)
        self.gonder()
        self.assertEqual(self.cli("gonder", "--kime", "alici", "--metin", TOKEN).returncode, 0)
        self.assertNotIn(TOKEN, self.cli("son").stdout)
        env = dict(self.env, XDG_CONFIG_HOME=str(self.yol / "bos"))
        self.assertEqual(self.cli("saglik", env=env).returncode, 2)

    def test_push_basarisiz_mesaj_yok(self):
        repo = self.yol / "git"
        repo.mkdir()
        subprocess.run(["git", "init", "-q", str(repo)], check=True, capture_output=True)
        git = subprocess.run(["git", "push"], cwd=repo, capture_output=True, text=True)
        r = self.cli("push", cwd=repo)
        self.assertEqual(r.returncode, git.returncode)
        self.assertIn(git.stderr.strip(), r.stderr)
        self.assertEqual(self.server.depo.kayitlar, [])

    def test_push_basarili_aralik(self):
        repo, uzak = self.yol / "git", self.yol / "uzak.git"
        subprocess.run(["git", "init", "-q", "--bare", str(uzak)], check=True, capture_output=True)
        subprocess.run(["git", "init", "-q", "-b", "main", str(repo)], check=True, capture_output=True)
        def git(*args):
            return subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True, text=True)
        git("config", "user.name", "Sentetik Test")
        git("config", "user.email", "test@example.invalid")
        git("commit", "--allow-empty", "-qm", "İlk sentetik commit")
        git("remote", "add", "origin", str(uzak))
        git("push", "-u", "origin", "main")
        git("commit", "--allow-empty", "-qm", "İkinci sentetik commit")
        r = self.cli("push", "origin", "main", cwd=repo)
        self.assertEqual(r.returncode, 0, r.stderr)
        mesaj = self.server.depo.kayitlar[0]
        self.assertEqual((mesaj["tur"], mesaj["kime"]), ("push", "herkes"))
        self.assertIn("İkinci sentetik commit", mesaj["metin"])
        self.assertNotIn("İlk sentetik commit", mesaj["metin"])
        self.assertEqual(mesaj["commit"], git("rev-parse", "HEAD").stdout.strip()[:12])

    def sertifika(self, ad):
        self.assertIsNotNone(shutil.which("openssl"), "TLS testi openssl gerektirir; atlanamaz")
        crt, key = self.yol / (ad + ".crt"), self.yol / (ad + ".key")
        r = subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
                            "-days", "1", "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1",
                            "-keyout", str(key), "-out", str(crt)], capture_output=True)
        self.assertEqual(r.returncode, 0, "openssl IP SAN sertifikası üretemedi")
        return crt, key

    def test_tls_bos_baglanti_kilitlemez(self):
        crt, key = self.sertifika("bos")
        server = sunucu.Sunucu(("127.0.0.1", 0), self.yol / "bos.jsonl", TOKEN, str(crt), str(key))
        with mock.patch.object(sunucu.Isleyici, "timeout", 1), mock.patch.object(server, "handle_error") as hata:
            self.baslat(server)
            with socket.create_connection(server.server_address, timeout=3) as bos:
                baglam = ssl.create_default_context(cafile=str(crt))
                bas = time.monotonic()
                with urlopen(f"https://127.0.0.1:{server.server_port}/v1/saglik",
                             context=baglam, timeout=3) as cevap:
                    self.assertEqual(json.load(cevap), {"ok": True})
                self.assertLess(time.monotonic() - bas, 3)
                self.assertEqual(bos.recv(1), b"")
            hata.assert_not_called()

    def test_push_hata_url_sirlarini_maskeler(self):
        ham = "fatal: https://kullanici:parola@example.invalid/repo erişilemedi\n" + TOKEN
        sonuc = subprocess.CompletedProcess([], 128, "", ham)
        cikti = io.StringIO()
        with mock.patch.object(istemci, "ayarlar", return_value={"TUNEL_TOKEN": TOKEN}), \
                mock.patch.object(istemci, "git", return_value="abc"), \
                mock.patch.object(istemci.subprocess, "run", return_value=sonuc), \
                mock.patch.object(istemci, "gonder") as gonder, contextlib.redirect_stderr(cikti):
            self.assertEqual(istemci.push([]), 128)
        self.assertIn("https://[gizli]@example.invalid/repo erişilemedi", cikti.getvalue())
        self.assertNotIn("kullanici", cikti.getvalue())
        self.assertNotIn("parola", cikti.getvalue())
        self.assertNotIn(TOKEN, cikti.getvalue())
        gonder.assert_not_called()

    def test_jsonl_yarim_son_satirdan_kurtarma(self):
        kayit = self.gonder()
        yol = self.yol / "mesaj.jsonl"
        with yol.open("ab") as dosya:
            dosya.write(b'{"metin":"yarim \xc3')
        uyari = io.StringIO()
        with contextlib.redirect_stderr(uyari):
            depo = sunucu.Depo(yol)
        self.assertIn("yarım son satırı", uyari.getvalue())
        self.assertEqual(depo.kayitlar, [kayit])
        self.assertEqual(depo.ekle(dict(kime="alici", metin="yeni"))["id"], 2)
        self.assertEqual(sunucu.Depo(yol).son, 2)
        yol.write_text('{bozuk}\n' + json.dumps(kayit) + '\n')
        with self.assertRaises(ValueError):
            sunucu.Depo(yol)
        yol.write_text(json.dumps(kayit))
        depo = sunucu.Depo(yol)
        depo.ekle(dict(kime="alici", metin="yeni"))
        self.assertEqual(sunucu.Depo(yol).son, 2)

    def test_tls_sabitleme(self):
        crt, key = self.sertifika("dogru")
        baska, _ = self.sertifika("baska")
        server = sunucu.Sunucu(("127.0.0.1", 0), self.yol / "tls.jsonl", TOKEN, str(crt), str(key))
        self.baslat(server)
        env = dict(self.env, TUNEL_URL=f"https://127.0.0.1:{server.server_port}", TUNEL_CA=str(crt))
        r = self.cli("gonder", "--kime", "alici", "--metin", "TLS", env=env)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(len(server.depo.kayitlar), 1)
        env["TUNEL_CA"] = str(baska)
        self.assertEqual(self.cli("saglik", env=env).returncode, 3)
        env["TUNEL_CA"] = str(self.yol / "yok.crt")
        self.assertEqual(self.cli("saglik", env=env).returncode, 2)
        # CA doğru olsa da IP SAN'da bulunmayan isim reddedilmeli.
        env.update(TUNEL_CA=str(crt), TUNEL_URL=f"https://localhost:{server.server_port}")
        self.assertEqual(self.cli("saglik", env=env).returncode, 3)


if __name__ == "__main__":
    unittest.main()
