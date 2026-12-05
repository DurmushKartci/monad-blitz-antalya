"""Test kaydı: komut çalışır, çıkış kodu korunur, sonuç sabit biçimde yazılır."""
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
import uuid
from unittest.mock import patch

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE / 'scripts/core'))
import hook
import test_kaydi


class TestRecordTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve() / 'proje'
        (self.root / '.roku').mkdir(parents=True)
        (self.root / '.roku/project.json').write_text(json.dumps({'localProjectId': str(uuid.uuid4())}))
        env = patch.dict(os.environ, {'ROKU_PROJECT_STATE_DIR': str(Path(self.tmp.name) / 'state')})
        env.start()
        self.addCleanup(env.stop)

    def record(self, purpose, command, root=None):
        root = root or self.root
        with patch('sys.stdout', new_callable=io.StringIO) as out:
            record, code = test_kaydi.run(root, purpose, [command], cwd=root)
        return record, code, out.getvalue()

    def script(self, name, body):
        path = self.root / name
        path.write_text(body)
        return f'{sys.executable} {path}'

    def test_passing_and_failing_runs_are_recorded_with_real_exit_code_and_counts(self):
        (self.root / 'test_ornek.py').write_text(
            'import unittest\nclass T(unittest.TestCase):\n'
            '    def test_ok(self): pass\n    def test_bad(self): self.assertEqual(1, 2)\n'
            '    @unittest.skip("x")\n    def test_skip(self): pass\n')
        record, code, out = self.record('Örnek testler düşen testi yakalıyor', f'{sys.executable} -m unittest test_ornek')
        self.assertEqual((code, record['result'], record['exitCode'], record['runner']), (1, 'failed', 1, 'unittest'))
        self.assertEqual(record['counts'], {'total': 3, 'passed': 1, 'failed': 1, 'errors': 0, 'skipped': 1})
        self.assertEqual(record['failures'], ['test_bad'])
        self.assertIn('FAILED (failures=1, skipped=1)', out)
        self.assertIn('FAILED', record['tail'])
        self.assertEqual((record['role'], record['lane'], record['schema'], record['cwd']), ('yönetici', None, 1, '.'))
        saved = json.loads((self.root / 'orchestration/testler' / (record['id'] + '.json')).read_text())
        self.assertEqual(saved, record)
        ok, code, _ = self.record('Geçen test geçti sayılıyor', f'{sys.executable} -m unittest test_ornek.T.test_ok')
        self.assertEqual((code, ok['result'], ok['counts']['passed'], ok['failures']), (0, 'passed', 1, []))
        # Tanınmayan çıktı: sonuç yine çıkış kodundan gelir, sayılar boş kalır.
        other, code, _ = self.record('Betik başarıyla bitiyor', self.script('ok.py', 'print("tamam")'))
        self.assertEqual((code, other['result'], other['counts'], other['runner']), (0, 'passed', None, 'other'))
        listed = test_kaydi.records(self.root)
        self.assertEqual(len(listed), 3)
        self.assertEqual(sorted(r['id'] for r in listed), sorted([record['id'], ok['id'], other['id']]))
        self.assertTrue(all(r['merged'] for r in listed))

    def test_purpose_is_required_and_records_are_never_overwritten_or_misread(self):
        for purpose in ('', 'test', None):
            with self.assertRaises(ValueError):
                test_kaydi.run(self.root, purpose, ['true'], cwd=self.root)
        with self.assertRaises(ValueError):
            test_kaydi.run(self.root, 'Geçerli bir amaç cümlesi', [], cwd=self.root)
        self.assertFalse((self.root / 'orchestration/testler').exists())
        folder = self.root / 'orchestration/testler'
        folder.mkdir(parents=True)
        (folder / 'bozuk.json').write_text('{bozuk')
        (folder / 'baska.json').write_text(json.dumps({'schema': 9, 'id': 'x'}))
        (folder / 'README.md').write_text('# Test kayıtları\n')
        self.assertEqual(test_kaydi.records(self.root), [])

    def test_lane_records_show_up_before_merge(self):
        tree = self.root / '.worktrees/lane-odeme'
        (tree / '.roku').mkdir(parents=True)
        (tree / '.roku/project.json').write_text((self.root / '.roku/project.json').read_text())
        record, _, _ = self.record('Lane içindeki betik çalışıyor', f'{sys.executable} -c "print(1)"', tree)
        self.assertEqual((record['role'], record['lane']), ('worker', 'lane-odeme'))
        listed = test_kaydi.records(self.root)
        self.assertEqual([(r['id'], r['merged'], r['tree']) for r in listed], [(record['id'], False, 'lane-odeme')])

    def test_gate_run_is_recorded_in_the_main_root_and_leaves_the_lane_clean(self):
        tree = self.root / '.worktrees/lane-odeme'
        (tree / '.roku').mkdir(parents=True)
        (tree / '.roku/project.json').write_text((self.root / '.roku/project.json').read_text())
        with patch('os.getcwd', return_value=str(tree)), patch('sys.stdout', new_callable=io.StringIO), patch('sys.stderr', new_callable=io.StringIO):
            code = test_kaydi.main(['--kapi', '--amac', 'Kapı: araç testleri geçiyor', '--', f'{sys.executable} -c "print(1)"'])
        self.assertEqual(code, 0)
        self.assertFalse((tree / 'orchestration/testler').exists())
        listed = test_kaydi.records(self.root)
        self.assertEqual([(r['gate'], r['merged'], r['lane'], r['role']) for r in listed], [(True, True, 'lane-odeme', 'yönetici')])

    def test_a_running_test_is_visible_live_and_disappears_when_done(self):
        import threading
        import time
        flag = self.root / 'bitir'
        command = self.script('yavas.py', f'import pathlib, sys, time\nprint("hazir", flush=True)\n'
                                          f'end = time.time() + 10\nwhile not pathlib.Path({str(flag)!r}).exists() and time.time() < end: time.sleep(0.05)\n')
        flag.touch()
        self.record('Yavaş koşu daha önce geçti', command)   # aynı komutun geçen koşusu tahmini verir
        flag.unlink(missing_ok=True)
        done = {}
        worker = threading.Thread(target=lambda: done.update(result=self.record('Kapı: yavaş koşu sürüyor', command)))
        with patch.object(test_kaydi, 'context', return_value={'role': 'yönetici', 'lane': 'lane-x', 'task': 'G1', 'contributor': None,
                                                               'branch': 'lane/g1', 'commit': 'abc1234', 'dirty': False}):
            worker.start()
            deadline, rows = time.time() + 10, []
            while not rows and time.time() < deadline:
                rows = test_kaydi.running(self.root)
                time.sleep(0.05)
            flag.touch()
            worker.join(15)
        self.assertEqual([(r['purpose'], r['task'], r['lane'], r['commit']) for r in rows], [('Kapı: yavaş koşu sürüyor', 'G1', 'lane-x', 'abc1234')])
        self.assertIsNotNone(rows[0]['expectedSec'])
        self.assertEqual(done['result'][1], 0)
        self.assertEqual(test_kaydi.running(self.root), [])
        self.assertEqual(list((self.root / test_kaydi.LIVE).glob('*.json')), [])
        dead = self.root / test_kaydi.LIVE / 'olu.json'   # sahibi ölmüş koşunun izi panoda kalmaz
        dead.write_text(json.dumps({'id': 'olu', 'owner': 2 ** 22 + 12345, 'purpose': 'x'}))
        self.assertEqual(test_kaydi.running(self.root), [])
        self.assertFalse(dead.exists())

    def test_progress_is_measured_from_the_output_of_common_runners(self):
        unittest_dots = test_kaydi.Progress(10)
        self.assertEqual(unittest_dots.view('....F.'), {'done': 6, 'total': 10, 'percent': 60})   # satır sonu gelmeden sayılır
        verbose = test_kaydi.Progress(4)
        for line in ('test_a (m.T.test_a) ... ok', 'test_b (m.T.test_b) ... FAIL', 'gürültü satırı'):
            verbose.line(line)
        self.assertEqual(verbose.view(), {'done': 2, 'total': 4, 'percent': 50})
        pytest = test_kaydi.Progress()
        pytest.line('tests/test_x.py ....                                   [ 37%]')
        self.assertEqual(pytest.view()['percent'], 37)                 # pytest yüzdesini kendi verir; toplam gerekmez
        unknown = test_kaydi.Progress()
        unknown.line('--- PASS: TestA (0.00s)')
        self.assertEqual(unknown.view(), {'done': 1, 'total': None, 'percent': None})   # toplam yoksa yüzde uydurulmaz
        grown = test_kaydi.Progress(2)
        self.assertEqual(grown.view('.....')['percent'], 99)          # test eklenmiş: bitmeden %100 denmez

    def test_a_running_unittest_shows_measured_progress_with_the_last_total(self):
        import threading
        import time
        flag = self.root / 'devam'
        tests = self.root / 'yavas_testler'
        tests.mkdir()
        (tests / 'test_yavas.py').write_text(
            'import pathlib, time, unittest\n'
            'class T(unittest.TestCase):\n'
            + ''.join(f'    def test_{i}(self): pass\n' for i in range(3))
            + f'    def test_9_bekle(self):\n        end = time.time() + 10\n'
              f'        while not pathlib.Path({str(flag)!r}).exists() and time.time() < end: time.sleep(0.05)\n')
        command = f'{sys.executable} -m unittest discover -s {tests}'
        flag.touch()
        self.record('Yavaş takım daha önce geçti', command)            # toplam (4 test) bu kayıttan gelir
        flag.unlink()
        worker = threading.Thread(target=lambda: self.record('Yavaş takım koşuyor', command))
        worker.start()
        deadline, rows = time.time() + 10, []
        while time.time() < deadline:
            rows = test_kaydi.running(self.root)
            if rows and rows[0].get('done'):
                break
            time.sleep(0.05)
        flag.touch()
        worker.join(15)
        self.assertEqual((rows[0]['done'], rows[0]['total'], rows[0]['percent']), (3, 4, 75))

    def test_old_records_are_pruned_but_the_last_run_of_each_command_stays(self):
        from datetime import datetime, timedelta, timezone
        folder = self.root / 'orchestration/testler'
        folder.mkdir(parents=True, exist_ok=True)
        ago = lambda days: (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
        for name, command, at in (('a', 'pytest a', ago(45)), ('b', 'pytest a', ago(0)), ('c', 'pytest eski', ago(45)),
                                  ('d', 'pytest b', ago(45)), ('e', 'pytest b', ago(40)), ('f', 'pytest a', ago(10))):
            (folder / (name + '.json')).write_text(json.dumps({'id': name, 'command': command, 'startedAt': at}))
        self.assertEqual(sorted(test_kaydi.prune(self.root, 30)), ['a.json', 'd.json'])
        # Kalanlar: her komutun en son kaydı (eski de olsa) ve son 30 günün kayıtları.
        self.assertEqual(sorted(p.name for p in folder.glob('*.json')), ['b.json', 'c.json', 'e.json', 'f.json'])

    def test_output_formats_of_common_runners_are_read(self):
        cases = {
            'pytest': ('FAILED tests/test_a.py::test_x - assert 1 == 2\n===== 1 failed, 10 passed, 2 skipped in 0.42s =====\n',
                       {'total': 13, 'passed': 10, 'failed': 1, 'errors': 0, 'skipped': 2}, ['tests/test_a.py::test_x']),
            'jest': ('Tests:       1 failed, 2 skipped, 10 passed, 13 total\n',
                     {'total': 13, 'passed': 10, 'failed': 1, 'errors': 0, 'skipped': 2}, []),
            'vitest': (' Tests  2 failed | 10 passed (12)\n', {'total': 12, 'passed': 10, 'failed': 2, 'errors': 0, 'skipped': 0}, []),
            'cargo': ('test a::b ... FAILED\ntest result: FAILED. 4 passed; 1 failed; 2 ignored; 0 measured\n',
                      {'total': 7, 'passed': 4, 'failed': 1, 'errors': 0, 'skipped': 2}, ['a::b']),
            'node': ('✔ ekler (0.5ms)\n✖ siler (1.2ms)\nℹ tests 15\nℹ suites 0\nℹ pass 14\nℹ fail 1\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\n',
                     {'total': 15, 'passed': 14, 'failed': 1, 'errors': 0, 'skipped': 0}, ['siler']),
            'go': ('--- PASS: TestA (0.00s)\n--- FAIL: TestB (0.00s)\nFAIL\tpkg/x\t0.01s\n',
                   {'total': 2, 'passed': 1, 'failed': 1, 'errors': 0, 'skipped': 0}, ['TestB']),
        }
        for runner, (output, counts, failures) in cases.items():
            self.assertEqual(test_kaydi.parse(output), (runner, counts, failures), runner)
        self.assertEqual(test_kaydi.parse('rastgele çıktı\n'), (None, None, []))

    def test_hook_stops_unrecorded_test_commands_and_names_the_right_form(self):
        def deny(command):
            event = {'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'tool_input': {'command': command}, 'cwd': str(self.root)}
            with patch('sys.stdin', io.StringIO(json.dumps(event))), patch('sys.stdout', new_callable=io.StringIO) as out:
                hook.main(['claude'])
            return json.loads(out.getvalue())['hookSpecificOutput']['permissionDecisionReason'] if out.getvalue() else None
        for command in ('python3 -m unittest discover -s tests', 'cd apps/web && npm test', 'pytest -q tests/', 'npx vitest run',
                        'CI=1 pnpm test 2>&1 | tail -20', 'go test ./...', 'cargo test', 'python -m pytest', 'yarn test:unit',
                        'npx playwright test', 'make test', 'bash -c "pytest -q"', "sh -c 'cd web && npm test'"):
            reason = deny(command)
            self.assertIsNotNone(reason, command)
            self.assertIn('test_kaydi.py --amac', reason)
        self.assertIn('-- npm test', deny('cd apps/web && npm test'))
        for command in ('python3 scripts/core/test_kaydi.py --amac "giriş formu" -- python3 -m unittest',
                        'ROKU_TEST_KAYDI=kapali python3 -m unittest', 'npm run build', 'cat tests/test_a.py', 'git commit -m "pytest ekle"',
                        'ls tests', 'npm install vitest', 'python3 -m unittesting', 'echo go test', 'make build', 'npx playwright install',
                        'bash -c "ls tests"'):
            self.assertIsNone(deny(command), command)


if __name__ == '__main__':
    unittest.main()
