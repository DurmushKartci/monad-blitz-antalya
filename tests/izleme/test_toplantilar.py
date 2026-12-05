import json
from pathlib import Path
import re
import shutil
import sys
import tempfile
import unittest

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE / 'scripts/izleme'))
import toplantilar  # noqa: E402

INDEX = '''# CRM notları

Kimlik: T-20261107-crm-notlari · Tarih: 2026-11-07 · Tür: Video · Süre: 12:54 · Kaynak: `kayit/` (depoda değil)

Kaynağı [rapor.html](rapor.html), tam döküm [dokum.md](dokum.md).
'''
REPORT = '''<!-- kurallar: <figure data-kare="mm:ss"> data-doldur -->
<header data-toplanti data-kimlik="T-20261107-crm-notlari" data-tarih="2026-11-07" data-tur="video">
<h1>CRM notları</h1>
<p>Deneme notları ekran paylaşımıyla geçildi.</p>
</header>
<section id="ozet"><h2>Özet</h2><div data-kartlar><div data-kart><b>12:54</b><span>süre</span></div></div>
<p data-doldur>Henüz yazılmadı</p></section>
<section id="konular"><h2>Konular</h2><h3>Mail</h3>
<figure data-kare="01:05"><figcaption>Mail ekranı</figcaption></figure>
<script>alert(1)</script><p onclick="x()">Bağlantı <a href="javascript:alert(1)">kötü</a></p></section>
<section id="gorevler"><h2>Görevler</h2><table><thead><tr><th>İş</th></tr></thead><tbody>
<tr><td>Mail bağlantısına bak</td><td>Durmuş</td><td></td><td>[01:40]</td><td>TASK-1</td></tr>
<tr><td>Proforma tuşu</td><td>Emin</td><td></td><td>[00:05]</td><td></td></tr>
<tr data-doldur><td>Yapılacak somut iş</td><td></td><td></td><td></td><td></td></tr>
</tbody></table></section>
<section id="saglik"><h2>Toplantı nasıl geçti</h2><table data-saglik><tbody><tr><td>Hava ve ton</td><td>İyi</td><td>[02:00]</td></tr></tbody></table></section>
'''


class MeetingPageCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / 'proje'
        self.name = 'T-20261107-crm-notlari'
        folder = self.root / 'meetings' / self.name
        (folder / 'ekler').mkdir(parents=True)
        (self.root / 'meetings/README.md').write_text('# Toplantılar\n')
        (folder / 'README.md').write_text(INDEX)
        (folder / 'rapor.html').write_text(REPORT)
        (folder / 'dokum.md').write_text('# Döküm\n\n**[00:00]** Merhaba.\n')
        (folder / 'ekler/README.md').write_text('# Ekler\n')
        (folder / 'ekler/01.png').write_bytes(b'png')
        (folder / 'ekler/notlar.docx').write_bytes(b'docx')
        frames = self.root / '.roku-local/meetings' / self.name / 'kareler'
        frames.mkdir(parents=True)
        for name in ('kare-0105.jpg', 'kare-0000.jpg', 'kare-10205.jpg', 'gizli.txt'):
            (frames / name).write_bytes(b'jpg')
        (self.root / 'sir.txt').write_text('sır')

    def tearDown(self):
        self.tmp.cleanup()

    def test_list_and_detail_describe_the_meeting(self):
        listed = toplantilar.meetings(self.root)
        self.assertTrue(listed['modul'])
        self.assertEqual(listed['items'], [{'kimlik': self.name, 'baslik': 'CRM notları', 'tarih': '2026-11-07', 'tur': 'Video',
                                            'sure': '12:54', 'kaynak': 'kayit/ (depoda değil)', 'rapor': 'taslak', 'gorev': 2,
                                            'acilmamisGorev': 1, 'kare': 3, 'dosya': 2, 'rokuos': False}])
        detail = toplantilar.meeting(self.root, self.name)
        self.assertEqual([frame['zaman'] for frame in detail['kareler']], ['00:00', '01:05', '1:02:05'])
        self.assertEqual([(item['ad'], item['gorsel']) for item in detail['dosyalar']], [('01.png', True), ('notlar.docx', False)])
        # Gövde plan sayfalarının izin listesinden geçer: betik, olay niteliği ve tehlikeli bağlantı sayfaya ulaşmaz.
        body = detail['html']
        for gone in ('<script', 'alert(1)', 'onclick', 'javascript:', '<!--', '<header', '<h1>'):
            self.assertNotIn(gone, body)
        self.assertEqual(detail['atilan'], 1)
        self.assertIn('<figure data-kare="01:05"><figcaption>Mail ekranı</figcaption></figure>', body)
        self.assertIn('<table data-saglik="">', body)
        self.assertIn('data-kartlar', body)
        self.assertEqual(detail['ozet'], 'Deneme notları ekran paylaşımıyla geçildi.')
        self.assertIn('Merhaba.', detail['dokumMetni'])
        json.dumps(detail)
        report = self.root / 'meetings' / self.name / 'rapor.html'
        report.write_text(re.sub(r'<tr data-doldur>.*?</tr>', '', report.read_text()).replace(' data-doldur>', '>'))
        (self.root / '.roku-local/meetings' / self.name / 'rokuos.json').write_text('{}')
        item = toplantilar.meetings(self.root)['items'][0]
        self.assertEqual((item['rapor'], item['rokuos'], item['gorev']), ('tamam', True, 2))
        # Raporda kullanılan karenin depodaki kopyası, çalışma klasörü olmayan makinede de sunulur ve iki kez sayılmaz.
        kept = self.root / 'meetings' / self.name / 'kareler'
        kept.mkdir()
        (kept / 'kare-0105.jpg').write_bytes(b'depo')
        (kept / 'README.md').write_text('# Kareler\n')
        self.assertEqual(len(toplantilar.meeting(self.root, self.name)['kareler']), 3)
        self.assertEqual(toplantilar.served(self.root, [self.name, 'kare', 'kareler', 'kare-0105.jpg'])[0].read_bytes(), b'depo')
        shutil.rmtree(self.root / '.roku-local')
        self.assertEqual([x['zaman'] for x in toplantilar.meeting(self.root, self.name)['kareler']], ['01:05'])

    def test_module_off_and_unknown_meeting(self):
        (self.root / 'meetings/README.md').unlink()
        self.assertEqual(toplantilar.meetings(self.root), {'modul': False, 'items': []})
        for name in ('T-yok', '../..', '', 'T-20261107-crm-notlari/../x'):
            self.assertIsNone(toplantilar.meeting(self.root, name), name)

    def test_only_frames_and_attachments_are_served(self):
        frame = toplantilar.served(self.root, [self.name, 'kare', 'kareler', 'kare-0105.jpg'])
        self.assertEqual((frame[0].name, frame[1], frame[2]), ('kare-0105.jpg', 'image/jpeg', None))
        image = toplantilar.served(self.root, [self.name, 'ek', '01.png'])
        self.assertEqual((image[1], image[2]), ('image/png', None))
        document = toplantilar.served(self.root, [self.name, 'ek', 'notlar.docx'])
        self.assertEqual((document[1], document[2]), ('application/octet-stream', 'notlar.docx'))  # tarayıcıda açılmaz, indirilir
        outside = self.root / 'meetings' / self.name / 'ekler/baglanti.png'
        outside.symlink_to(self.root / 'sir.txt')
        for parts in ([self.name, 'kare', 'kareler', 'gizli.txt'], [self.name, 'kare', '..', 'kare-0105.jpg'],
                      [self.name, 'ek', '..'], [self.name, 'ek', 'README.md'], [self.name, 'ek', 'baglanti.png'],
                      [self.name, 'ek', 'yok.png'], ['T-baska', 'ek', '01.png'], [self.name, 'rapor', 'README.md'],
                      [self.name, 'kare', 'kareler', '..', '..', 'sir.txt'], [self.name]):
            self.assertIsNone(toplantilar.served(self.root, parts), parts)


if __name__ == '__main__':
    unittest.main()
