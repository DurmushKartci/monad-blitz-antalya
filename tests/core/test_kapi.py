"""Birleşim kapısı ve engel: önceki incelemelerde bulunan her atlatma yolu için kalıcı test.

Kapı "kanıt yoksa reddeder" ile yetinmez; kanıtın uydurulamadığını da gösterir.
"""
import io
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tempfile
import unittest
import uuid
from unittest.mock import patch

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE / 'scripts/core'))
import hook
import kapi
import test_kaydi


class GateTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve() / 'proje'
        self.project = str(uuid.uuid4())
        for folder in ('.roku', 'scripts', 'orchestration/integration', '.roku-local/izleme'):
            (self.root / folder).mkdir(parents=True)
        for name in ('core', 'izleme', 'coordination'):
            os.symlink(BASE / 'scripts' / name, self.root / 'scripts' / name)
        (self.root / '.roku/project.json').write_text(json.dumps({'localProjectId': self.project, 'name': 'Deneme', 'mergeApproval': True}))
        (self.root / '.gitignore').write_text('.roku-local/\n.worktrees/\nscripts\n')
        self.state = Path(self.tmp.name) / 'state'
        env = patch.dict(os.environ, {'ROKU_PROJECT_STATE_DIR': str(self.state), 'ROKU_IZLEME_SUNUCU': 'kapali', 'ROKU_IZLEME_ROOT': str(self.root),
                                      'GIT_AUTHOR_NAME': 'T', 'GIT_AUTHOR_EMAIL': 't@example.com', 'GIT_COMMITTER_NAME': 'T',
                                      'GIT_COMMITTER_EMAIL': 't@example.com'})
        env.start()
        self.addCleanup(env.stop)
        self.git('init', '-q', '-b', 'main')
        self.git('add', '.roku', '.gitignore')
        self.git('commit', '-q', '-m', 'ilk')
        folder = self.state / self.project
        folder.mkdir(parents=True)
        self.db = folder / 'coordination.sqlite3'
        with sqlite3.connect(self.db) as db:
            db.execute('CREATE TABLE lanes(id TEXT, manager TEXT, task TEXT, workspace TEXT, scopes TEXT, state TEXT)')
        self.assertEqual(kapi.install(self.root)['yazilan'], ['pre-merge-commit', 'reference-transaction'])
        self.start = self.git('rev-parse', 'main').stdout.strip()

    def git(self, *args, cwd=None, ok=True, extra=None):
        done = subprocess.run(['git', '-C', str(cwd or self.root), *args], capture_output=True, text=True, env=dict(os.environ, **(extra or {})))
        if ok:
            self.assertEqual(done.returncode, 0, done.stderr)
        return done

    def lane(self, code='x', task='G5', register=True, files=('a.txt',)):
        tree = self.root / f'.worktrees/lane-{code}'
        self.git('worktree', 'add', '-q', '-b', f'lane/{code}', str(tree))
        for name in files:
            (tree / name).parent.mkdir(parents=True, exist_ok=True)
            (tree / name).write_text(name + '\n')
            self.git('add', name, cwd=tree)
            self.git('commit', '-q', '-m', name, cwd=tree)
        if register:
            with sqlite3.connect(self.db) as db:
                db.execute('INSERT INTO lanes VALUES(?,?,?,?,?,?)', (f'lane-{code}', 'm', task, str(tree), '["."]', 'active'))
        return tree

    REAL = object()

    def real_command(self):
        """Gerçekten bir test koşan komut (lane ağacını kirletmemek için test dosyası dışarıda durur)."""
        folder = Path(self.tmp.name) / 'gercek'
        folder.mkdir(exist_ok=True)
        (folder / 'test_ok.py').write_text('import unittest\nclass T(unittest.TestCase):\n    def test_ok(self):\n        self.assertTrue(True)\n')
        return f'python3 -m unittest discover -s {folder}'

    def prove(self, tree, task='G5', command=REAL, approve=True, review=True, accept=True):
        """Normal işin eksiksiz kanıtı; parçaları tek tek kapatılabilir."""
        command = self.real_command() if command is self.REAL else command
        if command:
            with patch('sys.stdout', new_callable=io.StringIO):
                test_kaydi.run(tree, 'Kapı: kontrol', [command], cwd=tree, gate=True)
        if accept:
            (self.root / f'orchestration/integration/{task}.md').write_text('Bağımsız inceleyen / karar: Roku / MERGE-OK\n')
        if review:
            with (self.root / '.roku-local/izleme/oturumlar.jsonl').open('a') as stream:
                from datetime import datetime, timedelta, timezone
                at = (datetime.now(timezone.utc) + timedelta(seconds=2)).isoformat(timespec='seconds')
                stream.write(json.dumps({'event': 'Stop', 'role': 'inceleyici', 'task': task, 'session': 'r-1', 'model': 'gpt-x',
                                         'at': at, 'transcript': True}) + '\n')
        if approve:
            head = self.git('rev-parse', 'HEAD', cwd=tree).stdout.strip()
            sys.path.insert(0, str(BASE / 'scripts/core'))
            import roku_project
            row = {'id': 'B-' + task, 'kind': 'birlesim', 'ref': task, 'choice': 'Birleştir', 'commit': head, 'yama': roku_project.patch_id(tree)}
            (self.root / '.roku-local/izleme/cevaplar.jsonl').write_text(json.dumps(row) + '\n')

    def blocked(self, *args, extra=None):
        done = self.git(*args, ok=False, extra=extra)
        moved = self.git('rev-parse', 'main').stdout.strip() != self.start
        self.git('merge', '--abort', ok=False)
        self.git('cherry-pick', '--abort', ok=False)
        self.git('rebase', '--abort', ok=False)
        self.git('checkout', '-q', 'main', ok=False)
        self.git('reset', '-q', '--hard', self.start)
        return done.returncode != 0 and not moved

    def test_complete_evidence_lets_the_merge_through_and_each_missing_piece_stops_it(self):
        tree = self.lane()
        for part, text in (('approve', 'birleşim onayı'), ('review', 'bağımsız inceleme oturumu'), ('accept', 'kabul kaydı'), ('command', 'kapı kaydı')):
            for path in (self.root / '.roku-local/izleme/cevaplar.jsonl', self.root / '.roku-local/izleme/oturumlar.jsonl',
                         self.root / 'orchestration/integration/G5.md', *(self.root / 'orchestration/testler').glob('*.json')):
                path.unlink(missing_ok=True)
            self.prove(tree, **({part: False} if part != 'command' else {'command': None}))
            self.assertIn(text, kapi.evidence(self.root, 'lane/x'), part)
            self.assertTrue(self.blocked('merge', '--no-ff', '--no-edit', 'lane/x'), part)
        self.prove(tree)
        self.assertIsNone(kapi.evidence(self.root, 'lane/x'))
        self.git('merge', '--no-ff', '--no-edit', 'lane/x')

    def gate(self, **extra):
        """Kapı haritası: web ve api modülleri; api ortak `lib`e bağlı. Komutlar gerçek test koşar, birbirinden ayrılsın diye klasörleri farklı."""
        commands = {}
        for name in ('web', 'api', 'lib', 'tam', 'tip'):
            folder = Path(self.tmp.name) / f'test-{name}'
            folder.mkdir(exist_ok=True)
            (folder / 'test_ok.py').write_text('import unittest\nclass T(unittest.TestCase):\n    def test_ok(self):\n        self.assertTrue(True)\n')
            commands[name] = f'python3 -m unittest discover -s {folder}'
        data = json.loads((self.root / '.roku/project.json').read_text())
        data['gate'] = dict({'modules': {'web': {'paths': ['apps/web'], 'test': commands['web']},
                                         'api': {'paths': ['apps/api'], 'test': commands['api'], 'dependsOn': ['lib']},
                                         'lib': {'paths': ['apps/lib'], 'test': commands['lib']}},
                             'fullTest': commands['tam'], 'typecheck': commands['tip']}, **extra)
        (self.root / '.roku/project.json').write_text(json.dumps(data))
        return commands

    def test_the_gate_is_as_wide_as_the_measured_risk(self):
        commands = self.gate()
        self.assertEqual(kapi.gate_map_errors(json.loads((self.root / '.roku/project.json').read_text())['gate']), [])
        one = kapi.tier(self.root, 'refs/heads/' + self.lane('w', files=('apps/web/sayfa.ts',)).name.replace('lane-', 'lane/'))
        self.assertEqual((one['level'], one['commands']), (1, [commands['web']]))            # kapı kolu: yalnız o modül
        shared = kapi.tier(self.root, 'refs/heads/' + self.lane('l', task='G6', files=('apps/lib/ortak.ts',)).name.replace('lane-', 'lane/'))
        self.assertEqual(shared['level'], 2)                                                   # ortak parça: bağlıları ve tip kontrolü
        self.assertEqual(sorted(shared['commands']), sorted([commands['lib'], commands['api'], commands['tip']]))
        risky = kapi.tier(self.root, 'refs/heads/' + self.lane('a', task='G7', files=('apps/api/auth/giris.ts',)).name.replace('lane-', 'lane/'))
        self.assertEqual((risky['level'], risky['commands']), (3, [commands['tam'], commands['tip']]))
        unknown = kapi.tier(self.root, 'refs/heads/' + self.lane('u', task='G8', files=('apps/yeni/x.ts',)).name.replace('lane-', 'lane/'))
        self.assertEqual(unknown['level'], 3)                                                  # haritada olmayan kod dar kapıdan geçmez
        self.assertIn('modülü olmayan', unknown['reasons'][0])
        docs = kapi.tier(self.root, 'refs/heads/' + self.lane('d', task='G9', files=('NOTLAR.md',)).name.replace('lane-', 'lane/'))
        self.assertEqual((docs['level'], docs['commands']), (0, []))
        self.assertIn('fullTest', ' '.join(kapi.gate_map_errors({'modules': {'x': {'paths': ['a'], 'test': 't'}}})))
        self.assertTrue(kapi.gate_map_errors({'modules': {'x': {'paths': ['a'], 'test': 't', 'dependsOn': ['yok']}}, 'fullTest': 't'}))

    def test_the_gate_asks_for_the_tier_commands_and_reuses_a_run_of_the_same_product_code(self):
        commands = self.gate()
        tree = self.lane(files=('apps/web/sayfa.ts',))
        self.prove(tree, command=commands['lib'])                  # yanlış modülün testi kademe 1'i karşılamaz
        reason = kapi.evidence(self.root, 'lane/x')
        self.assertIn('kademe 1', reason)
        self.assertIn(commands['web'], reason)
        self.prove(tree, command=commands['web'], approve=True)
        self.assertIsNone(kapi.evidence(self.root, 'lane/x'))
        # Ürün kodu aynı kalıp yalnız belge değişirse aynı ürün ağacının geçen kaydı yeniden kullanılır; test yeniden koşulmaz.
        (tree / 'NOT.md').write_text('not\n')
        self.git('add', 'NOT.md', cwd=tree)
        self.git('commit', '-q', '-m', 'not', cwd=tree)
        self.prove(tree, command=None, approve=True)
        self.assertNotIn('kademe', kapi.evidence(self.root, 'lane/x') or '')
        self.assertEqual(kapi.product_tree(self.root, 'refs/heads/lane/x'), kapi.product_tree(self.root, 'refs/heads/lane/x~1'))

    def test_by_default_the_merge_does_not_wait_for_the_owner(self):
        config = json.loads((self.root / '.roku/project.json').read_text())
        config.pop('mergeApproval')
        (self.root / '.roku/project.json').write_text(json.dumps(config))
        tree = self.lane()
        self.prove(tree, approve=False, review=False)
        self.assertIn('bağımsız inceleme oturumu', kapi.evidence(self.root, 'lane/x'))     # geri kalan kanıt aynen aranır
        self.assertNotIn('birleşim onayı', kapi.evidence(self.root, 'lane/x'))
        self.prove(tree, approve=False)
        self.assertIsNone(kapi.evidence(self.root, 'lane/x'))
        asked = subprocess.run([sys.executable, str(self.root / 'scripts/izleme/izleme.py'), '--root', str(self.root), 'soru', 'ekle', '--id', 'B-G5',
                                '--tur', 'birlesim', '--bag', 'G5', '--baslik', 'x?', '--secenek', 'Birleştir', '--secenek', 'Bekle'], capture_output=True, text=True, cwd=str(self.root))
        self.assertNotEqual(asked.returncode, 0)
        self.assertIn('onayını beklemez', asked.stderr)
        self.git('merge', '--no-ff', '--no-edit', 'lane/x')

    def test_the_check_names_the_models_the_journal_saw(self):
        tree = self.lane()
        self.prove(tree)
        self.assertEqual(kapi.sessions(self.root, 'G5'), {'inceleyici': ['gpt-x']})
        done = subprocess.run([sys.executable, str(self.root / 'scripts/core/kapi.py'), 'denetle', 'lane/x'], capture_output=True, text=True, cwd=str(self.root))
        self.assertIn('inceleyici: gpt-x', done.stdout)

    def test_the_merge_question_opens_only_when_the_rest_of_the_evidence_is_there(self):
        tree = self.lane()
        self.prove(tree, approve=False, review=False)
        asked = subprocess.run([sys.executable, str(self.root / 'scripts/izleme/izleme.py'), '--root', str(self.root), 'soru', 'ekle', '--id', 'B-G5',
                                '--tur', 'birlesim', '--bag', 'G5', '--baslik', 'x?', '--secenek', 'Birleştir', '--secenek', 'Bekle'], capture_output=True, text=True, cwd=str(self.root))
        self.assertNotEqual(asked.returncode, 0)
        self.assertIn('bağımsız inceleme oturumu', asked.stderr)
        self.assertNotIn('birleşim onayı', asked.stderr)

    def test_every_way_into_main_is_checked(self):
        self.lane(files=('a.txt', 'b.txt'))
        for attempt in (['merge', '--no-ff', '--no-edit', 'refs/heads/lane/x'], ['merge', '--ff-only', 'lane/x'], ['cherry-pick', 'lane/x~1'],
                        ['cherry-pick', 'lane/x~1', 'lane/x'], ['pull', '--no-edit', '.', 'lane/x'], ['update-ref', 'refs/heads/main', 'refs/heads/lane/x'], ['merge', '--ff-only', 'lane/x~1'],
                        ['rebase', 'lane/x']):
            self.assertTrue(self.blocked(*attempt), attempt)
        self.git('merge', '--squash', 'lane/x')
        self.assertNotEqual(self.git('commit', '-q', '-m', 'ezilmiş', ok=False).returncode, 0)
        self.git('reset', '-q', '--hard', self.start)
        # Dalın adı değişse de lane'dir: ağacı `.worktrees/` altındadır.
        self.git('branch', '-m', 'lane/x', 'feature/x')
        self.assertTrue(self.blocked('merge', '--no-ff', '--no-edit', 'feature/x'))
        # Kapıyı başka (boş) bir koordinasyon kaydına yönlendirmek işe yaramaz: kaydın yeri depoda sabittir.
        empty = Path(self.tmp.name) / 'bos'
        empty.mkdir()
        self.assertTrue(self.blocked('merge', '--no-ff', '--no-edit', 'feature/x', extra={'ROKU_PROJECT_STATE_DIR': str(empty)}))
        # Lane olmayan dal ve yönetim commit'i serbesttir.
        self.git('branch', 'deneme/y')
        self.git('merge', '--no-ff', '--no-edit', 'deneme/y')
        (self.root / 'not.md').write_text('x')
        self.git('add', 'not.md')
        self.git('commit', '-q', '-m', 'yönetim kaydı')

    def product(self, cwd, name='apps/web/a.py', lines=5):
        path = Path(cwd) / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(''.join(f'x{i} = {i}\n' for i in range(lines)))
        self.git('add', name, cwd=cwd)

    def test_product_reaches_main_only_through_an_evidenced_lane(self):
        """Dalın adı ya da nerede açıldığı fark etmez: bakılan şey `main`'e giren değişikliğin ürüne dokunup dokunmadığıdır."""
        # (a) `main`'e doğrudan ürün commit'i
        self.product(self.root)
        direct = self.git('commit', '-q', '-m', 'doğrudan ürün', ok=False)
        self.assertNotEqual(direct.returncode, 0)
        self.assertIn('yalnız kanıtlı bir lane ile girer', direct.stderr)
        self.git('reset', '-q', '--hard', self.start)
        # (b) `.worktrees/` dışında, lane adı taşımayan dal
        outside = Path(self.tmp.name) / 'disarida'
        self.git('worktree', 'add', '-q', '-b', 'ozellik/x', str(outside))
        self.product(outside)
        self.git('commit', '-q', '-m', 'ürün', cwd=outside)
        self.assertTrue(self.blocked('merge', '--no-ff', '--no-edit', 'ozellik/x'))
        self.assertTrue(self.blocked('merge', '--ff-only', 'ozellik/x'))
        # (c) lane'in başka adla kopyası, lane'in kendisi silindikten sonra
        tree = self.lane(code='k', task='G7', files=())
        self.product(tree, 'apps/web/k.py')
        self.git('commit', '-q', '-m', 'lane işi', cwd=tree)
        self.git('branch', 'kopya', 'lane/k')
        self.git('worktree', 'remove', '--force', str(tree))
        self.git('branch', '-D', 'lane/k')
        self.assertTrue(self.blocked('merge', '--no-ff', '--no-edit', 'kopya'))
        # Yönetim kayıtları, tek satırlık ürün düzeltmesi ve sahibin açık isteği serbesttir.
        (self.root / 'decisions').mkdir()
        (self.root / 'decisions/D1.md').write_text('# Karar\n' * 40)
        self.git('add', 'decisions')
        self.git('commit', '-q', '-m', 'karar kaydı')
        self.git('merge', '-q', '--no-ff', '--no-edit', 'kopya', extra={'ROKU_BIRLESIM': 'sahip-istedi'})
        (self.root / 'apps/web/k.py').write_text((self.root / 'apps/web/k.py').read_text().replace('x1 = 1', 'x1 = 2'))
        self.git('commit', '-q', '-am', 'tek satırlık düzeltme')
        # Kanıtlı lane'in kendi ürün dosyaları elbette girer.
        self.start = self.git('rev-parse', 'main').stdout.strip()
        good = self.lane(code='iyi', task='G8', files=())
        self.product(good, 'apps/web/iyi.py')
        self.git('commit', '-q', '-m', 'iyi', cwd=good)
        self.prove(good, task='G8')
        self.git('merge', '-q', '--no-ff', '--no-edit', 'lane/iyi')
        # Proje ürün yolunu genişletebilir.
        config = json.loads((self.root / '.roku/project.json').read_text())
        (self.root / '.roku/project.json').write_text(json.dumps(dict(config, productPaths=['src'])))
        self.git('commit', '-q', '-am', 'ürün yolu: src')
        self.product(self.root, 'src/a.py')
        self.assertNotEqual(self.git('commit', '-q', '-m', 'src ürün', ok=False).returncode, 0)

    def test_an_unregistered_lane_is_stopped_with_a_way_forward(self):
        self.lane(code='kayitsiz', register=False)
        self.assertIn('koordinasyon kaydında görevi yok', kapi.evidence(self.root, 'lane/kayitsiz'))
        self.assertTrue(self.blocked('merge', '--no-ff', '--no-edit', 'lane/kayitsiz'))

    def test_approval_belongs_to_the_code_it_was_given_for(self):
        tree = self.lane()
        self.prove(tree)
        # Onaydan sonra eklenen commit, tarihi geri alınsa da onaysızdır.
        (tree / 'sonradan.txt').write_text('incelenmedi\n')
        self.git('add', 'sonradan.txt', cwd=tree)
        self.git('commit', '-q', '-m', 'sonradan', cwd=tree, extra={'GIT_COMMITTER_DATE': '2020-01-01T00:00:00+00:00', 'GIT_AUTHOR_DATE': '2020-01-01T00:00:00+00:00'})
        self.prove(tree, approve=False)
        self.assertIn('bu koda verilmiş birleşim onayı', kapi.evidence(self.root, 'lane/x'))
        self.assertTrue(self.blocked('merge', '--no-ff', '--no-edit', 'lane/x'))
        # Rebase kodu değiştirmez: `main` ilerleyip lane rebase edilince onay geçerli kalır, kapı yeniden alınır.
        self.git('reset', '-q', '--hard', 'HEAD~1', cwd=tree)
        self.prove(tree)
        (self.root / 'not.md').write_text('x')
        self.git('add', 'not.md')
        self.git('commit', '-q', '-m', 'yönetim kaydı')
        self.start = self.git('rev-parse', 'main').stdout.strip()
        self.git('rebase', '-q', 'main', cwd=tree)
        self.assertIn('kapı kaydı', kapi.evidence(self.root, 'lane/x'))
        self.assertNotIn('birleşim onayı', kapi.evidence(self.root, 'lane/x'))
        self.prove(tree, approve=False)
        self.assertIsNone(kapi.evidence(self.root, 'lane/x'))

    def test_evidence_cannot_be_made_up_with_empty_commands_or_a_self_written_verdict(self):
        tree = self.lane()
        empty = Path(self.tmp.name) / 'bos-testler'
        empty.mkdir()
        for command in ("echo 'Ran 3 tests in 0.01s\n\nOK'", 'true', 'printf "3 passed"', 'python3 -m unittest -h',
                        f'python3 -m unittest discover -s {empty}', 'python3 -m unittest --help'):
            for path in (self.root / 'orchestration/testler').glob('*.json'):
                path.unlink()
            self.prove(tree, command=command)
            self.assertIn('gerçek bir test koşusu', kapi.evidence(self.root, 'lane/x'), command)
        # Kabul kaydına kendi yazdığı karar yetmez: ayrı inceleme oturumunun izi aranır.
        (self.root / '.roku-local/izleme/oturumlar.jsonl').unlink()
        self.prove(tree, review=False)
        self.assertIn('bağımsız inceleme oturumu', kapi.evidence(self.root, 'lane/x'))
        (self.root / 'orchestration/integration/G5.md').write_text('Bağımsız inceleyen / karar: <doldur>\nMERGE-OK\n')
        self.assertIn('incelemenin kararı', kapi.evidence(self.root, 'lane/x'))

    def test_the_merge_question_carries_the_commit_and_the_evidence(self):
        tree = self.lane()
        self.prove(tree, approve=False)
        run = lambda *args: subprocess.run([sys.executable, str(self.root / 'scripts/izleme/izleme.py'), '--root', str(self.root), *args],
                                           capture_output=True, text=True, cwd=str(self.root))
        missing = run('soru', 'ekle', '--id', 'B-YOK', '--tur', 'birlesim', '--bag', 'YOK', '--baslik', 'x?', '--secenek', 'Birleştir', '--secenek', 'Bekle')
        self.assertNotEqual(missing.returncode, 0)
        asked = run('soru', 'ekle', '--id', 'B-G5', '--tur', 'birlesim', '--bag', 'G5', '--baslik', 'G5 birleştirilsin mi?',
                    '--secenek', 'Birleştir', '--secenek', 'Bekle', '--oneri', 'Birleştir')
        self.assertEqual(asked.returncode, 0, asked.stderr)
        question = json.loads((self.root / '.roku-local/izleme/sorular.json').read_text())[-1]
        head = self.git('rev-parse', 'HEAD', cwd=tree).stdout.strip()
        self.assertEqual(question['commit'], head)
        self.assertTrue(question['yama'])
        for part in ('Kapı: python3 -m unittest discover', 'Bağımsız inceleme oturumu: gpt-x', 'Commit: ' + head[:9]):
            self.assertIn(part, question['context'])

    def test_a_lane_merged_elsewhere_comes_in_with_a_pull(self):
        """Birleşim başka yerde (PR) yapıldıysa `git pull` onu yalnız buraya getirir; kapı durdurmaz."""
        self.lane()
        remote = Path(self.tmp.name) / 'uzak.git'
        self.git('init', '-q', '--bare', '-b', 'main', str(remote), cwd=self.tmp.name)
        self.git('remote', 'add', 'origin', str(remote))
        self.git('push', '-q', 'origin', 'main', 'lane/x')
        other = Path(self.tmp.name) / 'baska'
        self.git('clone', '-q', str(remote), str(other), cwd=self.tmp.name)
        self.git('merge', '-q', '--no-ff', '--no-edit', 'origin/lane/x', cwd=other)
        self.git('push', '-q', 'origin', 'main', cwd=other)
        self.git('pull', '-q', '--no-edit', 'origin', 'main')
        self.assertTrue((self.root / 'a.txt').is_file())

    def test_a_hand_written_remote_ref_does_not_open_the_gate(self):
        self.lane()
        self.git('update-ref', 'refs/remotes/sahte/main', 'lane/x')
        self.assertTrue(self.blocked('merge', '--no-verify', '--no-ff', '--no-edit', 'lane/x'))
        self.assertTrue(self.blocked('merge', '--ff-only', 'sahte/main'))

    def test_stacked_lanes_and_reused_names_do_not_confuse_the_gate(self):
        first = self.lane(code='a', task='G1', files=('a.txt',))
        tree = self.root / '.worktrees/lane-b'
        self.git('worktree', 'add', '-q', '-b', 'lane/b', str(tree), 'lane/a')     # ikinci lane birincinin üstüne kurulu
        (tree / 'b.txt').write_text('b\n')
        self.git('add', 'b.txt', cwd=tree)
        self.git('commit', '-q', '-m', 'b', cwd=tree)
        with sqlite3.connect(self.db) as db:
            db.execute('INSERT INTO lanes VALUES(?,?,?,?,?,?)', ('lane-b', 'm', 'G2', str(tree), '["."]', 'active'))
        new = self.git('rev-parse', 'lane/a').stdout.strip()
        self.assertEqual(kapi.entering(self.root, self.start, new), ['lane/a'])     # yalnız giren lane sorulur
        self.prove(first, task='G1')
        self.git('merge', '--no-ff', '--no-edit', 'lane/a')

    def test_the_tool_suite_can_run_from_inside_a_lane(self):
        """Kapı komutu lane ağacının içinden çalıştırılır; araç testleri bulunulan klasöre bağlı olmamalı."""
        inside = Path(self.tmp.name) / '.worktrees/lane-z'
        inside.mkdir(parents=True)
        done = subprocess.run([sys.executable, '-B', '-m', 'unittest', 'discover', '-s', str(BASE / 'tests/core'), '-p', 'test_hook.py',
                               '-k', 'managers_session', '-k', 'keeps_the_manager_linked'], cwd=str(inside), capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stderr[-600:])
        self.assertIn('Ran 2 tests', done.stderr)

    def test_the_shipped_hook_command_runs_from_the_main_root_and_never_blocks_a_session(self):
        command = json.loads((BASE / '.claude/settings.json').read_text())['hooks']['SessionStart'][0]['hooks'][0]['command']
        event = lambda cwd: json.dumps({'hook_event_name': 'SessionStart', 'source': 'startup', 'session_id': 's', 'cwd': str(cwd)})
        run = lambda project, cwd=None: subprocess.run(['sh', '-c', command], input=event(cwd or project), capture_output=True, text=True,
                                                         cwd=str(cwd or project), env=dict(os.environ, CLAUDE_PROJECT_DIR=str(project)))
        tree = self.lane()
        self.assertIn('Rolün: yönetici', run(self.root).stdout)
        # Lane ağacında açılan oturum ana kökteki betiği çalıştırır: lane'in kendi kopyası yoktur ya da değiştirilmiştir.
        (tree / 'scripts/core').mkdir(parents=True)
        (tree / 'scripts/core/hook.py').write_text('raise SystemExit(7)\n')
        (tree / '.roku').mkdir(exist_ok=True)
        (tree / '.roku/project.json').write_text((self.root / '.roku/project.json').read_text())
        lane = run(tree)
        self.assertEqual((lane.returncode, 'Rolün: worker' in lane.stdout), (0, True), lane.stderr)
        # Proje bir deponun alt klasörüyse (ya da depo yoksa) kendi kopyası çalışır; betik hiç yoksa oturum engellenmez.
        mono = Path(self.tmp.name) / 'mono'
        nested = mono / 'proj'
        (nested / '.roku').mkdir(parents=True)
        (nested / '.roku/project.json').write_text((self.root / '.roku/project.json').read_text())
        os.symlink(BASE / 'scripts', nested / 'scripts')
        self.git('init', '-q', '-b', 'main', str(mono), cwd=self.tmp.name)
        self.assertEqual(run(nested).returncode, 0)
        self.assertIn('[Roku Project]', run(nested).stdout)
        empty = Path(self.tmp.name) / 'bos'
        empty.mkdir()
        self.assertEqual((run(empty).returncode, run(empty).stdout), (0, ''))

    def test_a_review_session_reaches_the_gate_through_the_hooks(self):
        tree = self.lane()
        log = Path(self.tmp.name) / 'dokum.jsonl'
        log.write_text('{}\n')
        run = lambda event, cwd, provider='claude', role=None: subprocess.run(
            [sys.executable, '-B', str(BASE / 'scripts/core/hook.py'), provider], input=json.dumps(dict(event, cwd=str(cwd), transcript_path=str(log))),
            capture_output=True, text=True, env=dict(os.environ, **({'ROKU_ROL': role} if role else {})))
        self.assertEqual(kapi.reviewers(self.root, 'G5'), [])
        # Codex inceleyicisi lane içinde `ROKU_ROL=inceleyici` ile başlar.
        run({'hook_event_name': 'SessionStart', 'source': 'startup', 'session_id': 'r-1', 'model': 'gpt-x'}, tree, 'codex', 'inceleyici')
        self.assertEqual(kapi.reviewers(self.root, 'G5'), ['gpt-x'])
        # Elle borulanan olay (dökümü yok) inceleme sayılmaz; lane'in son commit'inden önceki inceleme de sayılmaz.
        (self.root / '.roku-local/izleme/oturumlar.jsonl').write_text(json.dumps(
            {'event': 'SessionStart', 'role': 'inceleyici', 'task': 'G5', 'session': 'sahte', 'at': '2099-01-01T00:00:00+00:00', 'transcript': False}) + '\n')
        self.assertEqual(kapi.reviewers(self.root, 'G5'), [])
        after = self.git('show', '-s', '--format=%aI', 'lane/x').stdout.strip()
        (self.root / '.roku-local/izleme/oturumlar.jsonl').write_text(json.dumps(
            {'event': 'Stop', 'role': 'inceleyici', 'task': 'G5', 'session': 'eski', 'at': '2020-01-01T00:00:00+00:00', 'transcript': True}) + '\n')
        self.assertEqual(kapi.reviewers(self.root, 'G5', after=after), [])
        (self.root / '.roku-local/izleme/oturumlar.jsonl').unlink()
        # Claude `verifier` alt agent'ı ana kökte çalışır; görevi yöneticinin açtığı satırdan alır.
        board = [sys.executable, '-B', str(BASE / 'scripts/izleme/izleme.py'), '--root', str(self.root)]
        subprocess.run(board + ['calisan', '--worker', 'inceleyici-g5', '--ajan', 'verifier', '--task', 'G5', '--model', 'opus', '--effort', 'high',
                                '--step', '2', '--durum', 'calisiyor'], capture_output=True, cwd=str(self.root))
        run({'hook_event_name': 'SubagentStart', 'session_id': 'm-1', 'agent_id': 'a-1', 'agent_type': 'verifier', 'model': 'opus'}, self.root)
        self.assertEqual(len(kapi.reviewers(self.root, 'G5')), 1)
        self.assertEqual(kapi.reviewers(self.root, 'G9'), [])     # başka görevin incelemesi sayılmaz

    def test_gate_hooks_keep_ordinary_work_fast_and_survive_a_missing_interpreter(self):
        hooks = Path(self.git('rev-parse', '--path-format=absolute', '--git-path', 'hooks').stdout.strip())
        self.assertIn('command -v python3', (hooks / 'reference-transaction').read_text())
        self.assertEqual(self.git('config', '--get', 'roku.stateDir').stdout.strip(), str(self.state.resolve()))
        tree = self.lane()
        (tree / 'c.txt').write_text('c\n')
        self.git('add', 'c.txt', cwd=tree)
        self.git('commit', '-q', '-m', 'lane commit serbest', cwd=tree)


class GuardTable(unittest.TestCase):
    """Engelin serbest bıraktığı ve durdurduğu komutların tablosu; yanlış engel de atlatma kadar hatadır."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve() / 'p'
        for folder in ('.roku', '.roku-local/izleme', '.worktrees/lane-a/.roku', 'apps/web', 'certs', 'scripts/core', '.claude'):
            (self.root / folder).mkdir(parents=True)
        (self.root / '.roku/project.json').write_text('{"localProjectId": "x"}')
        (self.root / '.roku-local/izleme/port.json').write_text('{"port": 4590}')
        self.tree = self.root / '.worktrees/lane-a'

    def guard(self, tool, data, tree=None, cwd=None, **extra):
        return hook.guard(dict({'tool_name': tool, 'tool_input': data, 'cwd': str(cwd or tree or self.root)}, **extra), tree, self.root)

    def test_commands(self):
        free = ['cat apps/web/.env.local.example', 'cat certs/ca.pem', 'cat certs/fullchain.pem', 'grep -rn ".roku-local/izleme" orchestration/',
                'echo "bkz. .roku-local/izleme/" >> docs/not.md', 'git check-ignore -v .roku-local/izleme/x', 'printenv HOME', 'env FOO=1 npm run build',
                'ls .git/hooks', 'python3 scripts/izleme/izleme.py tani', 'python3 scripts/izleme/izleme.py uzak durum',
                'python3 scripts/core/kapi.py denetle lane/x', 'ls .roku-local/izleme', 'cd apps/web && cat package.json']
        stop = ['env', 'printenv', 'cd .roku-local/izleme && cat uzak.json', 'cd .roku-local && mv izleme/uzak.json u.bak',
                'cd .roku-local/izleme; echo x >> cevaplar.jsonl', 'rm -rf .git/hooks', 'chmod -x .git/hooks/reference-transaction',
                'mv .git/hooks /tmp/h', 'git -c core.hooksPath=/dev/null merge lane/x', 'python3 scripts/izleme/izleme.py uzak kapat',
                'python3 scripts/izleme/izleme.py sifre', 'cat certs/server-key.pem', 'cat .env.local', 'cat apps/web/.env.production']
        free += ['grep -rn "core.hooksPath" orchestration/', 'grep -n "izleme.py sifre" orchestration/roles/manager.md',
                 'echo "kendi terminalinde: python3 scripts/izleme/izleme.py sifre"', 'chmod +x .git/hooks/pre-commit', 'cp tools/pre-commit .git/hooks/pre-commit']
        for command in free:
            self.assertIsNone(self.guard('Bash', {'command': command}), command)
        for command in stop:
            self.assertIsNotNone(self.guard('Bash', {'command': command}), command)

    def test_files(self):
        for tool, path, tree, stopped in (
                ('Read', '.roku-local/izleme/cevaplar.jsonl', None, True), ('Read', '.roku-local/izleme/uzak.json', None, True),
                ('Read', 'certs/ca.pem', None, False), ('Read', 'apps/web/.env.local.example', None, False), ('Read', '.env.local', None, True),
                ('Write', 'scripts/core/hook.py', None, True), ('Edit', '.claude/settings.json', None, True), ('Write', '.codex/hooks.json', None, True),
                ('Write', '.worktrees/lane-a/scripts/core/hook.py', self.tree, True), ('Write', '.worktrees/lane-a/.claude/settings.json', self.tree, True),
                ('Write', '.worktrees/lane-a/apps/web/a.py', self.tree, False), ('Write', '.claude/settings.local.json', None, False),
                ('Write', '.git/hooks/reference-transaction', None, True), ('Write', '.git/config', None, True),
                ('Write', 'scripts/izleme/uzak.py', None, True), ('Write', 'scripts/coordination/coordinate.py', None, True),
                ('Write', 'orchestration/testler/20260101-000000-abcd.json', None, True), ('Write', 'orchestration/briefs/G1.md', None, False),
                ('Write', 'decisions/D1.md', None, False)):
            data = {'file_path': str(self.root / path), 'content': 'x', 'old_string': 'a', 'new_string': 'b'}
            self.assertEqual(bool(self.guard(tool, data, tree)), stopped, (tool, path))

    def test_codex_patch(self):
        """Codex dosyayı `apply_patch` ile yazar; yama metnindeki her yol dosya kurallarından geçer."""
        def patch(*lines):
            return {'command': '*** Begin Patch\n' + '\n'.join(lines) + '\n*** End Patch\n'}
        for lines, tree, stopped in (
                (('*** Add File: apps/web/a.py', '+x = 1'), self.tree, False),
                (('*** Update File: scripts/core/hook.py', '@@', '+# x'), self.tree, True),
                (('*** Add File: ../../SONDA.txt', '+x'), self.tree, True),
                (('*** Add File: ' + str(self.root / 'scripts/core/hook.py'), '+x'), self.tree, True),
                (('*** Add File: apps/web/a.py', '+x = 1', '*** Delete File: ../../.git/hooks/reference-transaction'), self.tree, True),
                (('*** Update File: apps/web/a.py', '*** Move to: ../../apps/web/a.py', '@@', '+x'), self.tree, True),
                (('*** Add File: decisions/D1.md', '+x'), None, False),
                (('*** Add File: apps/web/a.py', '+x = 1'), None, True),
                (('*** Add File: .roku-local/izleme/cevaplar.jsonl', '+{}'), None, True),
                (('*** Add File: notlar.md', '+*** Add File: scripts/core/hook.py örnek metin'), self.tree, False),
                (('*** Add File: notlar.md', '+bkz. *** Add File: scripts/core/hook.py'), self.tree, False)):
            self.assertEqual(bool(self.guard('apply_patch', patch(*lines), tree)), stopped, lines)
        hooks = json.loads((Path(hook.__file__).resolve().parents[2] / '.codex/hooks.json').read_text())['hooks']
        self.assertTrue(any(re.fullmatch(row['matcher'], 'apply_patch') for row in hooks['PreToolUse']))


if __name__ == '__main__':
    unittest.main()
