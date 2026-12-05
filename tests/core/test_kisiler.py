import io
import json
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
import uuid

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE / 'scripts/core'))
import kisiler  # noqa: E402
import roku_project as project  # noqa: E402


class PeopleCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / 'proje'
        for folder in ('people', 'contributions', '.roku'):
            (self.root / folder).mkdir(parents=True)
        # Dizin burada yazılır: test, içinde gerçek kişi bulunan bir projede de aynı sonucu verir.
        (self.root / 'people/README.md').write_text(f'# Kişiler\n\n{kisiler.START}\nHenüz kişi yok.\n{kisiler.END}\n\n[Proje](../README.md)\n')
        project.write_json(self.root / '.roku/project.json', {'schemaVersion': 2, 'name': 'Deneme', 'localProjectId': str(uuid.uuid4())})
        project.write_json(self.root / 'contributions/registry.json', {'schemaVersion': 1, 'contributors': [
            {'id': 'durmus', 'name': 'Durmuş Kartcı', 'github': None}]})

    def tearDown(self):
        self.tmp.cleanup()

    def test_team_is_always_listed_and_customers_are_added(self):
        self.assertEqual([(x['id'], x['kind'], x.get('implicit')) for x in kisiler.everyone(self.root)], [('durmus', 'ekip', True)])
        sevva = kisiler.add(self.root, 'Sevva Öztapacı', 'musteri', 'Aida Tours', 'Satış', ['Seva', 'Sevva Öztapacı'])
        self.assertEqual((sevva['id'], sevva['aliases'], sevva['verified']), ('sevva-oztapaci', ['Seva'], True))
        emin = kisiler.add(self.root, 'Emin Kartcı', 'dis', verified=False)
        self.assertFalse(emin['verified'])
        self.assertEqual([x['id'] for x in kisiler.everyone(self.root)], ['durmus', 'sevva-oztapaci', 'emin-kartci'])
        index = (self.root / 'people/README.md').read_text()
        self.assertIn('| Durmuş Kartcı | Ekip |  |  | doğrulandı |', index)
        self.assertIn('| [Sevva Öztapacı](sevva-oztapaci.md) | Müşteri | Aida Tours | Satış | doğrulandı |', index)
        self.assertIn('| [Emin Kartcı](emin-kartci.md) | Dış |  |  | doğrulanmadı |', index)
        self.assertNotIn('Henüz kişi yok.', index)
        page = (self.root / 'people/sevva-oztapaci.md').read_text()
        self.assertIn('Tür: Müşteri · Kurum: Aida Tours · Rol: Satış · Durum: doğrulandı', page)
        self.assertIn('Adın yazılışları: Seva.', page)
        self.assertIn('[Kişiler](README.md)', page)

    def test_same_name_is_not_added_twice_and_search_finds_spellings(self):
        kisiler.add(self.root, 'Sevva Öztapacı', 'musteri', aliases=['Seva'])
        for name in ('sevva oztapaci', 'SEVVA ÖZTAPACI', 'Seva', 'Durmuş Kartcı'):
            with self.assertRaisesRegex(ValueError, 'rehberde var'):
                kisiler.add(self.root, name, 'musteri')
        self.assertEqual([(x['id'], x['eslesme']) for x in kisiler.find(self.root, 'seva')], [('sevva-oztapaci', 'tam')])
        self.assertEqual([(x['id'], x['eslesme']) for x in kisiler.find(self.root, 'Sevva')], [('sevva-oztapaci', 'benzer')])
        self.assertEqual([(x['id'], x['eslesme']) for x in kisiler.find(self.root, 'Durmuş')], [('durmus', 'benzer')])
        self.assertEqual(kisiler.find(self.root, 'Murat'), [])
        # Aynı adı taşıyan ikinci kişi ayrı kimlik alır (ör. soyadı farklı yazılmış iki ayrı kişi değilse birleştirilir).
        other = kisiler.add(self.root, 'Sevva Öztapaci Yılmaz', 'dis')
        self.assertEqual(other['id'], 'sevva-oztapaci-yilmaz')

    def test_contact_details_and_markup_are_refused(self):
        for bad in ({'name': 'Ali ali@ornek.com'}, {'name': 'Ali', 'role': '0532 111 22 33'}, {'name': 'Ali', 'org': 'https://ornek.com'},
                    {'name': 'Ali | Veli'}, {'name': 'Ali', 'aliases': ['<b>Ali</b>']}, {'name': ''}):
            with self.assertRaises(ValueError, msg=bad):
                kisiler.add(self.root, bad['name'], 'dis', bad.get('org', ''), bad.get('role', ''), bad.get('aliases', ()))
        with self.assertRaises(ValueError):
            kisiler.add(self.root, 'Ali', 'ortak')
        self.assertEqual(kisiler.load(self.root)['people'], [])

    def test_team_member_gets_a_record_on_first_edit(self):
        edited = kisiler.edit(self.root, 'durmus', role='Proje sahibi', aliases=['durmuş', 'Durmus'])
        self.assertEqual((edited['kind'], edited['contributor'], edited['role'], edited['aliases']), ('ekip', 'durmus', 'Proje sahibi', ['Durmus', 'durmuş']))
        self.assertTrue((self.root / 'people/durmus.md').is_file())
        self.assertIn('| [Durmuş Kartcı](durmus.md) | Ekip |  | Proje sahibi | doğrulandı |', (self.root / 'people/README.md').read_text())
        with self.assertRaisesRegex(ValueError, 'türü değişmez'):
            kisiler.edit(self.root, 'durmus', kind='musteri')
        renamed = kisiler.edit(self.root, 'durmus', name='Durmuş K. Kartcı')
        self.assertIn('Durmuş Kartcı', renamed['aliases'])
        with self.assertRaisesRegex(ValueError, 'böyle bir kişi yok'):
            kisiler.edit(self.root, 'yok', role='x')

    def test_merge_moves_names_and_forget_removes_the_page(self):
        kisiler.add(self.root, 'Sevva Öztapacı', 'musteri', 'Aida Tours')
        kisiler.add(self.root, 'Seva Hanım', 'dis', role='Satış', aliases=['Seva'], verified=False)
        (self.root / 'people/sevva-oztapaci.md').write_text((self.root / 'people/sevva-oztapaci.md').read_text().replace(
            f'{kisiler.START}\n', f'{kisiler.START}\n## Toplantılar\n- korunur\n'))
        merged = kisiler.merge(self.root, 'seva-hanim', 'sevva-oztapaci')
        self.assertEqual((merged['kalan']['aliases'], merged['kalan']['role'], merged['kalan']['org']), (['Seva', 'Seva Hanım'], 'Satış', 'Aida Tours'))
        self.assertFalse((self.root / 'people/seva-hanim.md').exists())
        self.assertIn('- korunur', (self.root / 'people/sevva-oztapaci.md').read_text())   # işaretli bölüm yeniden üretimde kaybolmaz
        with self.assertRaisesRegex(ValueError, 'Ekip üyesi'):
            kisiler.merge(self.root, 'durmus', 'sevva-oztapaci')
        kisiler.merge(self.root, 'sevva-oztapaci', 'durmus')      # müşteri sanılan kişi aslında ekip üyesiymiş
        self.assertEqual([x['id'] for x in kisiler.everyone(self.root)], ['durmus'])
        gone = kisiler.forget(self.root, 'durmus')
        self.assertIn('Git geçmişinde durur', gone['not'])
        self.assertIn('ekip sicilinde kalır', gone['not'])
        self.assertFalse((self.root / 'people/durmus.md').exists())
        self.assertEqual([(x['id'], x.get('implicit')) for x in kisiler.everyone(self.root)], [('durmus', True)])

    def test_rokuos_link_is_private_and_forgotten_with_the_person(self):
        kisiler.add(self.root, 'Sevva Öztapacı', 'musteri')
        workspace, record = str(uuid.uuid4()), str(uuid.uuid4())
        self.assertEqual(kisiler.link(self.root, 'sevva-oztapaci', workspace, record)['personId'], record)
        self.assertEqual(kisiler.links(self.root), {'sevva-oztapaci': {'workspaceId': workspace, 'personId': record}})
        self.assertNotIn(record, (self.root / 'people/registry.json').read_text() + (self.root / 'people/sevva-oztapaci.md').read_text())
        for bad in (('yok', workspace, record), ('sevva-oztapaci', 'uuid-degil', record)):
            with self.assertRaises(ValueError):
                kisiler.link(self.root, *bad)
        kisiler.forget(self.root, 'sevva-oztapaci')
        self.assertEqual(kisiler.links(self.root), {})

    def test_rokuos_transfer_lists_people_and_institutions_still_unbound(self):
        kisiler.add(self.root, 'Sevva Öztapacı', 'musteri', 'Aida Tours')
        kisiler.add(self.root, 'Murat Kaya', 'dis')
        self.assertEqual(kisiler.unbound(self.root), {'kisiler': ['durmus', 'sevva-oztapaci', 'murat-kaya'], 'kurumlar': ['Aida Tours']})
        workspace = str(uuid.uuid4())
        for person in ('durmus', 'sevva-oztapaci'):
            kisiler.link(self.root, person, workspace, str(uuid.uuid4()))
        with self.assertRaises(ValueError):
            kisiler.link_org(self.root, 'Bilinmeyen Kurum', workspace, str(uuid.uuid4()))
        record = str(uuid.uuid4())
        self.assertEqual(kisiler.link_org(self.root, 'AIDA tours', workspace, record)['institutionId'], record)   # yazılış farkı aynı kurumdur
        self.assertEqual(kisiler.unbound(self.root), {'kisiler': ['murat-kaya'], 'kurumlar': []})
        self.assertEqual(kisiler.unbound(self.root, {'sevva-oztapaci'}), {'kisiler': [], 'kurumlar': []})
        self.assertNotIn(record, (self.root / 'people/registry.json').read_text())

    def test_command_line(self):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out):
            code = kisiler.main(['--root', str(self.root), 'ekle', '--ad', 'Murat Bey', '--tur', 'musteri', '--kurum', 'Aida Tours', '--dogrulanmadi'])
        self.assertEqual((code, json.loads(out.getvalue())['verified']), (0, False))
        out = io.StringIO()
        with redirect_stdout(out):
            kisiler.main(['--root', str(self.root), 'duzenle', 'murat-bey', '--dogrulandi', '--yazilis', 'Murat'])
        self.assertEqual((json.loads(out.getvalue())['verified'], json.loads(out.getvalue())['aliases']), (True, ['Murat']))
        with redirect_stderr(err):
            code = kisiler.main(['--root', str(self.root), 'unut', 'yok'])
        self.assertEqual(code, 2)
        self.assertIn('böyle bir kişi yok', json.loads(err.getvalue())['hata'])


if __name__ == '__main__':
    unittest.main()
