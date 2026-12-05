"""Eski lane ağaçlarının temizliği: yalnız kayıpsız silinebilen silinir."""
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
import uuid
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/coordination'))
import worktrees

DAY = 86400


class WorktreeSweepTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.repo = Path(self.tmp.name).resolve() / 'proje'
        self.repo.mkdir()
        self.project = str(uuid.uuid4())
        env = patch.dict(os.environ, {'ROKU_PROJECT_STATE_DIR': str(Path(self.tmp.name) / 'state')})
        env.start()
        self.addCleanup(env.stop)
        self.git('init', '-b', 'main')
        (self.repo / '.roku').mkdir()
        (self.repo / '.roku/project.json').write_text(json.dumps({'localProjectId': self.project}))
        (self.repo / '.gitignore').write_text('.worktrees/\nnode_modules/\n.roku-local/\n')
        self.commit(self.repo, 'init')

    def git(self, *args, cwd=None):
        return subprocess.run(['git', '-C', str(cwd or self.repo), '-c', 'user.name=T', '-c', 'user.email=t@example.com', *args],
                              check=True, capture_output=True, text=True).stdout.strip()

    def commit(self, cwd, message):
        self.git('add', '-A', cwd=cwd)
        self.git('commit', '-m', message, cwd=cwd)

    def lane(self, name, work=False):
        path = self.repo / '.worktrees' / name
        self.git('worktree', 'add', '-b', 'lane/' + name, str(path), 'main')
        if work:
            (path / (name + '.txt')).write_text('iş')
            self.commit(path, 'iş ' + name)
        return path

    def states(self, later=0):
        return {row['name']: row['state'] for row in worktrees.inspect(self.repo, now=time.time() + later)}

    def test_only_clean_idle_trees_are_removed_and_work_is_never_lost(self):
        merged = self.lane('merged', work=True)
        self.git('merge', '--no-ff', '-m', 'birleşim', 'lane/merged')
        (merged / 'node_modules').mkdir()
        (merged / 'node_modules/big.bin').write_bytes(b'0' * 300000)
        unmerged = self.lane('unmerged', work=True)
        dirty = self.lane('dirty')
        (dirty / 'yarim.txt').write_text('kaydedilmedi')
        locked = self.lane('locked')
        self.git('worktree', 'lock', str(locked))
        bound = self.lane('bound')
        (bound / '.roku-local').mkdir()
        (bound / '.roku-local/ayse.json').write_text('{}')
        outside = Path(self.tmp.name).resolve() / 'disarida'
        self.git('worktree', 'add', '-b', 'disarida', str(outside), 'main')

        # Yeni açılmış ağaçlara dokunulmaz.
        self.assertEqual(set(self.states().values()), {'kullanimda', 'kilitli', 'karar-bekliyor'})
        self.assertEqual(worktrees.sweep(self.repo)['removed'], [])
        # İki gün sonra yalnız ana dala girmiş temiz ağaç silinebilir.
        self.assertEqual(self.states(2 * DAY), {'merged': 'silinecek', 'unmerged': 'kullanimda', 'dirty': 'kullanimda',
                                                'locked': 'kilitli', 'bound': 'karar-bekliyor'})
        self.assertEqual(worktrees.sweep(self.repo, apply=False, now=time.time() + 2 * DAY)['removed'], [])
        self.assertTrue(merged.is_dir())
        result = worktrees.sweep(self.repo, now=time.time() + 2 * DAY)
        self.assertEqual([(x['name'], x['branchDeleted']) for x in result['removed']], [('merged', True)])
        self.assertGreater(result['freedKb'], 200)
        self.assertFalse(merged.exists())
        self.assertTrue((self.repo / 'merged.txt').is_file())
        # Yönetici lane kapatırken de aynı temizlik çalışır; silinecek bir şey yoksa boş döner.
        import coordinate
        self.assertEqual(coordinate.swept(self.repo), [])
        # Sekiz gün sonra birleşmemiş temiz ağaç silinir ama dalı ve commit'i kalır; kirli ağaç yalnız raporlanır.
        result = worktrees.sweep(self.repo, now=time.time() + 8 * DAY)
        self.assertEqual([(x['name'], x['branchDeleted']) for x in result['removed']], [('unmerged', False)])
        self.assertFalse(unmerged.exists())
        self.assertIn('iş unmerged', self.git('log', '-1', '--format=%s', 'lane/unmerged'))
        kept = {row['name']: row['state'] for row in result['kept']}
        self.assertEqual(kept, {'dirty': 'karar-bekliyor', 'locked': 'kilitli', 'bound': 'karar-bekliyor'})
        self.assertEqual((dirty / 'yarim.txt').read_text(), 'kaydedilmedi')
        self.assertTrue(outside.is_dir())

    def test_trees_of_a_plan_stay_until_the_plan_is_closed(self):
        import coordinate
        (self.repo / 'plans').mkdir()
        plan = self.repo / 'plans/P-01-odeme.html'
        plan.write_text('<header data-plan data-status="uygulaniyor" data-kind="software" data-created="2026-11-17"><h1>Ödeme</h1></header>')
        (self.repo / 'tasks').mkdir()
        (self.repo / 'tasks/T1.md').write_text('<!-- roku-task {"code": "T1"} -->\n')
        (self.repo / 'orchestration/policies').mkdir(parents=True)
        (self.repo / 'orchestration/policies/models.json').write_text('{"managerModels": ["m"]}')
        self.commit(self.repo, 'plan')
        first = self.lane('first', work=True)
        self.git('merge', '--no-ff', '-m', 'birleşim', 'lane/first')
        loose = self.lane('loose', work=True)
        self.git('merge', '--no-ff', '-m', 'birleşim 2', 'lane/loose')
        coordinate.register(self.repo, 'm1', 'm')
        with self.assertRaises(ValueError):
            coordinate.claim(self.repo, 'L1', 'm1', 'T1', first, ['first.txt'], plan='P-09-yok')
        # Plana bağlı lane ancak proje sahibinin panodan, planın şu anki içeriğine verdiği onayla açılır.
        with self.assertRaisesRegex(ValueError, 'panodan onaylanmamış'):
            coordinate.claim(self.repo, 'L1', 'm1', 'T1', first, ['first.txt'], plan='P-01-odeme')
        import planlar
        board = self.repo / '.roku-local/izleme'
        board.mkdir(parents=True, exist_ok=True)
        (board / 'cevaplar.jsonl').write_text(json.dumps({'id': 'P-01', 'kind': 'plan', 'ref': 'P-01-odeme', 'choice': 'Onayla',
                                                           'ozet': planlar.digest(plan.read_text())}) + '\n')
        coordinate.claim(self.repo, 'L1', 'm1', 'T1', first, ['first.txt'], plan='P-01-odeme')
        coordinate.release(self.repo, 'L1', 'm1')
        # Lane kapandı ve birleşti, ama planı sürüyor: ağaç durur. Plansız ağaç bir gün sonra silinir.
        rows = {row['name']: row for row in worktrees.inspect(self.repo, now=time.time() + 2 * DAY)}
        self.assertEqual((rows['first']['state'], rows['first']['plan'], rows['loose']['state']), ('kullanimda', 'P-01-odeme', 'silinecek'))
        self.assertIn('plan bitince', rows['first']['reason'])
        # Terk edilmiş plan diski tutamaz: boşta kalma sınırı yedektir.
        self.assertEqual(self.states(8 * DAY)['first'], 'silinecek')
        # Plan kapanınca beklemeden silinir.
        plan.write_text(plan.read_text().replace('uygulaniyor', 'tamamlandi'))
        result = worktrees.sweep(self.repo)
        self.assertEqual([(x['name'], x['branchDeleted']) for x in result['removed']], [('first', True)])
        self.assertTrue(loose.is_dir())
        self.assertTrue((self.repo / 'first.txt').is_file())

    def test_active_lane_current_directory_and_unreadable_registry_block_removal(self):
        active = self.lane('active')
        here = self.lane('here')
        folder = Path(os.environ['ROKU_PROJECT_STATE_DIR']) / self.project
        folder.mkdir(parents=True)
        db = sqlite3.connect(folder / 'coordination.sqlite3')
        db.execute('CREATE TABLE lanes(id TEXT, manager TEXT, task TEXT, workspace TEXT, scopes TEXT, state TEXT)')
        db.execute('INSERT INTO lanes VALUES(?,?,?,?,?,?)', ('lane-active', 'm', 'T1', str(active), '[]', 'active'))
        db.commit()
        db.close()
        old = os.getcwd()
        os.chdir(here)
        self.addCleanup(os.chdir, old)
        rows = {row['name']: row for row in worktrees.inspect(self.repo, now=time.time() + 30 * DAY)}
        self.assertEqual((rows['active']['state'], rows['here']['state']), ('kullanimda', 'kullanimda'))
        self.assertIn('lane-active', rows['active']['reason'])
        self.assertEqual(worktrees.sweep(self.repo, now=time.time() + 30 * DAY)['removed'], [])
        os.chdir(old)
        (folder / 'coordination.sqlite3').write_bytes(b'bozuk')
        self.assertEqual(set(self.states(30 * DAY).values()), {'okunamadi'})
        (self.repo / '.roku/project.json').write_text(json.dumps({'localProjectId': self.project, 'worktreeIdleDays': 0}))
        (folder / 'coordination.sqlite3').unlink()
        self.assertEqual(set(self.states(30 * DAY).values()), {'kullanimda'})


if __name__ == '__main__':
    unittest.main()
