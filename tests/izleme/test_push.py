"""Telefona push bildirimi: VAPID imzası (RFC 6979 vektörü), abonelik sınırları, yeni iş algısı, PWA dosyaları. Ağ yok."""
import base64
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
import urllib.error
import uuid
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/izleme'))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/core'))
import push  # noqa: E402

APPLE = 'https://web.push.apple.com/QO2vGQ_abc'
FCM = 'https://fcm.googleapis.com/fcm/send/xyz'


class FakeReply:
    def __init__(self, status):
        self.status = status

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False


class FakeStore:
    def __init__(self, folder):
        self.folder, self.box = folder, {'questions': [], 'plans': [], 'trees': [], 'sync': []}

    def inbox(self):
        return self.box


class PushTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.folder = Path(self.tmp.name) / 'izleme'
        self.folder.mkdir()
        self.calls = []

    def opener(self, codes=None):
        codes = codes or {}

        def run(request, timeout):
            self.calls.append(request)
            code = codes.get(request.full_url, 201)
            if code >= 400:
                raise urllib.error.HTTPError(request.full_url, code, 'x', {}, None)
            return FakeReply(code)
        return run

    def test_signature_matches_rfc6979_vector_and_vapid_header_verifies(self):
        x = 0xC9AFA9D845BA75166B5C215767B1D6934E50C3DB36E89B127B8A622B120F6721
        self.assertEqual(push.sign(x, b'sample').hex().upper(),
                         'EFD48B2AACB6A8FD1140DD9CD45E81D69D2C877B56AAF991C34D0EA84EAF3716'
                         'F7CB1C942D657C41D436C7A1B6E29F65F3E900DBB9AFF4064DC4AB2F843ACDA8')
        header = push.vapid_header(self.folder, APPLE, 'https://pano.example.com')
        token, key = header[len('vapid t='):].split(', k=')
        head, body, sig = token.split('.')
        claims = json.loads(push.unb64url(body))
        self.assertEqual((claims['aud'], claims['sub']), ('https://web.push.apple.com', 'https://pano.example.com'))
        self.assertTrue(push.verify(push.unb64url(key), f'{head}.{body}'.encode(), push.unb64url(sig)))
        self.assertEqual(key, push.public_key(self.folder))  # anahtar bir kez üretilir, sonra aynı kalır
        self.assertEqual(oct(os.stat(self.folder / push.KEY_FILE).st_mode & 0o777), '0o600')

    def test_only_known_push_services_can_be_subscribed(self):
        for bad in ('http://fcm.googleapis.com/x', 'https://evil.test/x', 'https://fcm.googleapis.com:8443/x',
                    'https://u:p@fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.evil.test/x'):
            with self.assertRaises(ValueError, msg=bad):
                push.subscribe(self.folder, {'subscription': {'endpoint': bad}})
        push.subscribe(self.folder, {'subscription': {'endpoint': APPLE, 'keys': {'auth': 'gizli'}}, 'cihaz': 'iPhone'})
        push.subscribe(self.folder, {'subscription': {'endpoint': APPLE}})
        saved = json.loads((self.folder / push.STATE_FILE).read_text())
        self.assertEqual(len(saved['subscriptions']), 1)
        self.assertNotIn('keys', saved['subscriptions'][0])   # içerik gönderilmediği için anahtar saklanmaz

    def test_new_waiting_work_is_pushed_once_and_dead_subscriptions_drop(self):
        store = FakeStore(self.folder)
        store.box['questions'] = [{'id': 'Q1', 'key': 'k1', 'title': 'Eski soru', 'kind': 'karar'}]
        push.subscribe(self.folder, {'subscription': {'endpoint': APPLE}})
        push.subscribe(self.folder, {'subscription': {'endpoint': FCM}})
        self.assertIsNone(push.check(store, 'Deneme', 'mailto:x@y.z', self.opener()))   # ilk bakışta var olan yeni değil
        store.box['questions'].append({'id': 'Q2', 'key': 'k2', 'title': 'Giriş nasıl olsun?', 'kind': 'karar'})
        result = push.check(store, 'Deneme', 'mailto:x@y.z', self.opener({FCM: 410}))
        self.assertEqual(result, {'sent': 1, 'failed': 0, 'removed': 1})
        self.assertEqual(self.calls[0].data, b'')                     # içerik push servisinden geçmez
        self.assertTrue(self.calls[0].headers['Authorization'].startswith('vapid t='))
        self.assertEqual(push.summary(self.folder)['last']['body'], 'Giriş nasıl olsun?')
        self.assertEqual(push.summary(self.folder)['subscriptions'], 1)
        self.assertIsNone(push.check(store, 'Deneme', 'mailto:x@y.z', self.opener()))   # aynı iş ikinci kez bildirilmez

    def test_finished_tasks_and_plans_are_pushed_but_not_counted_on_first_look(self):
        store = FakeStore(self.folder)
        store.box['done'] = {'tasks': [{'code': 'G1', 'title': 'Eski iş'}], 'plans': []}
        push.subscribe(self.folder, {'subscription': {'endpoint': APPLE}})
        self.assertIsNone(push.check(store, 'Deneme', 'mailto:x@y.z', self.opener()))   # önceden bitenler yeni değil
        store.box['done']['tasks'].append({'code': 'G2', 'title': 'Giriş sayfası'})
        self.assertEqual(push.check(store, 'Deneme', 'mailto:x@y.z', self.opener())['sent'], 1)
        last = push.summary(self.folder)['last']
        self.assertEqual((last['title'], last['body'], last['url']), ('Deneme: görev tamamlandı', 'G2 · Giriş sayfası', '/'))
        store.box['done']['plans'].append({'id': 'P-3', 'title': 'Ödeme'})
        push.check(store, 'Deneme', 'mailto:x@y.z', self.opener())
        last = push.summary(self.folder)['last']
        self.assertEqual((last['title'], last['url']), ('Deneme: plan tamamlandı', '/planlar'))
        self.assertIsNone(push.check(store, 'Deneme', 'mailto:x@y.z', self.opener()))   # bir kez bildirilir
        # Yeni bekleyen iş ile biten iş aynı anda gelirse bekleyen iş bildirilir: proje sahibinden bir şey isteniyor.
        store.box['questions'].append({'id': 'Q9', 'key': 'k', 'title': 'Hangisi?', 'kind': 'karar'})
        store.box['done']['tasks'].append({'code': 'G3', 'title': 'Üçüncü'})
        push.check(store, 'Deneme', 'mailto:x@y.z', self.opener())
        self.assertEqual(push.summary(self.folder)['last']['url'], '/bekleyenler')

    def test_icon_is_a_valid_png_and_manifest_installs(self):
        data = push.icon_png(192)
        self.assertTrue(data.startswith(b'\x89PNG\r\n\x1a\n'))
        self.assertEqual(int.from_bytes(data[16:20], 'big'), 192)
        manifest = push.manifest('Deneme')
        self.assertEqual((manifest['display'], manifest['start_url']), ('standalone', '/bekleyenler'))
        self.assertEqual({i['sizes'] for i in manifest['icons']}, {'192x192', '512x512'})


if __name__ == '__main__':
    unittest.main()
