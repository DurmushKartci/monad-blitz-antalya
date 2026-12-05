from pathlib import Path
import sys
import tempfile
import unittest
import uuid

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE / 'scripts/izleme'))
sys.path.insert(0, str(BASE / 'scripts/core'))
import kisiler  # noqa: E402
import rehber  # noqa: E402
import roku_project as project  # noqa: E402


class DirectoryPageCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / 'proje'
        for folder in ('people', 'contributions', '.roku'):
            (self.root / folder).mkdir(parents=True)
        (self.root / 'people/README.md').write_text(f'# Kişiler\n\n{kisiler.START}\nHenüz kişi yok.\n{kisiler.END}\n')
        project.write_json(self.root / '.roku/project.json', {'schemaVersion': 2, 'name': 'Deneme', 'localProjectId': str(uuid.uuid4())})
        project.write_json(self.root / 'contributions/registry.json', {'schemaVersion': 1, 'contributors': [
            {'id': 'durmus', 'name': 'Durmuş Kartcı', 'github': None}]})

    def tearDown(self):
        self.tmp.cleanup()

    def test_list_counts_and_person_page(self):
        kisiler.add(self.root, 'Sevva Öztapacı', 'musteri', 'Aida Tours', 'Satış', ['Seva'])
        kisiler.add(self.root, 'Murat Bey', 'musteri', verified=False)
        listed = rehber.people(self.root)
        self.assertEqual((listed['sayilar'], listed['dogrulanmadi']), ({'ekip': 1, 'musteri': 2, 'dis': 0}, 1))
        self.assertEqual([row['ad'] for row in listed['kisiler']], ['Durmuş Kartcı', 'Murat Bey', 'Sevva Öztapacı'])
        page = self.root / 'people/sevva-oztapaci.md'
        page.write_text(page.read_text().replace(f'{kisiler.START}\n', f'{kisiler.START}\n## Toplantılar\n\n- 7 Kasım: mail bağlama sorununu anlattı.\n'))
        found = rehber.person(self.root, 'sevva-oztapaci')
        self.assertEqual((found['kurum'], found['rol'], found['yazilislar'], found['dogrulandi']), ('Aida Tours', 'Satış', ['Seva'], True))
        self.assertIn('mail bağlama sorununu anlattı', found['notlar'])
        team = rehber.person(self.root, 'durmus')     # rehbere yazılmamış ekip üyesi de açılır
        self.assertEqual((team['ekipUyesi'], team['notlar']), ('durmus', ''))
        for bad in ('yok', '../registry', '', 'Sevva'):
            self.assertIsNone(rehber.person(self.root, bad), bad)

    def test_broken_directory_is_reported_not_raised(self):
        (self.root / 'people/registry.json').write_text('{"schemaVersion": 9}')
        self.assertIn('Geçersiz', rehber.people(self.root)['hata'])
        self.assertIsNone(rehber.person(self.root, 'durmus'))


if __name__ == '__main__':
    unittest.main()
