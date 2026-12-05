"""RokuOS çalışma oturumu planı: açma, güncelleme, kapanma, sahibin oturumu, erteleme ve hook satırı. Canlı veri yok."""
from datetime import datetime, timedelta, timezone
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
import calisma  # noqa: E402
import hook  # noqa: E402
import roku_project as p  # noqa: E402

WS = str(uuid.uuid4())


class WorkSessionTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve() / 'proje'
        for folder in ('tasks', 'contributions', '.roku', '.roku-local', 'scripts'):
            (self.root / folder).mkdir(parents=True)
        for name in ('core', 'izleme', 'coordination'):
            os.symlink(BASE / 'scripts' / name, self.root / 'scripts' / name)
        (self.root / 'tasks/README.md').write_text('# Görevler\n', encoding='utf-8')
        (self.root / 'BACKLOG.md').write_text('# Backlog\n', encoding='utf-8')
        self.project = str(uuid.uuid4())
        p.write_json(self.root / '.roku/project.json', {'schemaVersion': 2, 'name': 'Deneme', 'kind': 'software',
                                                       'localProjectId': self.project, 'syncMode': 'per-contributor'})
        p.write_json(self.root / 'contributions/registry.json', {'schemaVersion': 1, 'contributors': [
            {'id': 'durmus', 'name': 'Durmuş', 'github': None}]})
        p.write_json(self.root / '.roku-local/active.json', {'contributorId': 'durmus'})
        self.live = {}
        for code, status in (('A1', 'IN_PROGRESS'), ('A2', 'BACKLOG'), ('A3', 'IN_PROGRESS')):
            made = p.create_task(self.root, 'Görev ' + code, ['durmus'], code=code, status=status)
            if code != 'A3':  # A3 henüz RokuOS'a aktarılmadı
                self.live[code] = str(uuid.uuid4())
        bindings = {m['id']: {'id': self.live[m['code']], 'code': 'T-' + m['code'][1], 'version': 1, 'snapshot': {}}
                    for _, m, _ in p.task_files(self.root) if m['code'] in self.live}
        self.binding = {'repoProjectId': self.project, 'contributorId': 'durmus', 'extraTasks': {}, 'taskBindings': bindings,
                        'rokuos': {'state': 'BOUND', 'workspaceId': WS, 'projectId': str(uuid.uuid4()), 'categoryIds': []}}
        p.write_json(self.root / '.roku-local/durmus.json', self.binding)
        env = patch.dict(os.environ, {'ROKU_PROJECT_STATE_DIR': str(Path(self.tmp.name) / 'state'),
                                      'ROKU_IZLEME_SUNUCU': 'kapali', 'ROKU_IZLEME_ROOT': str(self.root)})
        env.start()
        self.addCleanup(env.stop)

    def status(self, code, status):
        path, meta, body = p.find_task(self.root, code)
        p.render_task(path, dict(meta, status=status, revision=meta['revision'] + 1),
                      p.REMOTE_BLOCK.search(body).group(1), p.task_notes(body))

    def session(self, tasks, state='ACTIVE', version=2):
        return {'data': {'id': str(uuid.uuid4()) if not hasattr(self, 'sid') else self.sid, 'code': 'CO-9', 'state': state,
                         'version': version, 'startedAt': '2026-11-21T10:00:00Z',
                         'activeTasks': [{'taskId': t, 'workspaceId': WS} for t in tasks], 'heldTaskIds': []}}

    def test_session_opens_for_synced_work_updates_and_finishes_when_work_is_done(self):
        first = calisma.plan(self.root)
        self.assertEqual(first['action'], 'START')
        self.assertEqual(first['activateTaskIds'], [self.live['A1']])
        self.assertEqual(first['unsynced'], ['A3'])  # aktarılmamış görev oturuma eklenemez
        self.assertEqual(first['clientMutationId'], calisma.plan(self.root)['clientMutationId'])  # tekrar denemede aynı kimlik
        self.sid = str(uuid.uuid4())
        saved = calisma.record(self.root, self.session([self.live['A1']]), opened=True)
        self.assertTrue(saved['session']['owned'])
        self.assertEqual(calisma.plan(self.root)['action'], 'NONE')
        self.status('A2', 'IN_PROGRESS')
        update = calisma.plan(self.root)
        self.assertEqual(update['action'], 'UPDATE')
        self.assertEqual([x['task'] for x in update['activate']], ['A2'])
        calisma.record(self.root, self.session([self.live['A1'], self.live['A2']], version=3))
        self.status('A1', 'COMPLETED')
        self.status('A2', 'PAUSED')
        self.status('A3', 'COMPLETED')
        done = calisma.plan(self.root)
        self.assertEqual((done['action'], done['why']), ('FINISH', 'is-bitti'))  # güncelleme ve kapanış tek adımda
        self.assertEqual([(x['task'], x['status']) for x in done['taskStatus']], [('A1', 'COMPLETED')])
        self.assertEqual([x['task'] for x in done['deactivate']], ['A2'])
        self.assertIn({'task': 'A1', 'kind': 'PROGRESS', 'progress': 100, 'note': 'bitti: ne teslim edildi, kanıtı'}, done['taskUpdates'])
        self.assertEqual([u['task'] for u in first['taskUpdates']], ['A1'])  # başlayan görev İlerleme'ye de yazılır
        self.assertNotEqual(done['clientMutationId'], first['clientMutationId'])
        closed = calisma.record(self.root, {'data': dict(self.session([])['data'], state='FINISHED')})
        self.assertTrue(closed['closed'])
        self.assertEqual(calisma.plan(self.root)['action'], 'NONE')

    def test_owner_session_is_used_but_never_closed_from_the_project(self):
        self.sid = str(uuid.uuid4())
        other = str(uuid.uuid4())  # proje sahibinin başka projedeki görevi
        calisma.record(self.root, self.session([other, self.live['A1']]))  # WORK_SESSION_ALREADY_ACTIVE: --acti yok
        self.status('A1', 'COMPLETED')
        self.status('A3', 'BACKLOG')
        step = calisma.plan(self.root)
        self.assertEqual(step['action'], 'RELEASE')
        self.assertEqual(step['taskStatus'][0]['status'], 'COMPLETED')
        left = calisma.record(self.root, self.session([other]))
        self.assertTrue(left['closed'])  # yalnız yerel bağ bırakılır; oturum açık kalır
        self.assertEqual(calisma.plan(self.root)['action'], 'NONE')

    def test_owner_away_finish_and_pause_words(self):
        self.sid = str(uuid.uuid4())
        calisma.record(self.root, self.session([self.live['A1']]), opened=True)
        state = calisma.load(self.root)
        state['lastSeen'] = (datetime.now(timezone.utc) - timedelta(minutes=45)).isoformat()
        calisma.store(self.root, state)
        line = calisma.arrive(self.root, 'devam edelim')
        self.assertIn('uzaktaydı', line)
        away = calisma.plan(self.root)
        self.assertEqual((away['action'], away['why']), ('FINISH', 'uzaklasti'))
        calisma.record(self.root, {'data': None})
        self.assertEqual(calisma.plan(self.root)['action'], 'START')  # çalışma sürüyor: yeni oturum şimdi açılır
        calisma.record(self.root, self.session([self.live['A1']]), opened=True)
        self.assertIsNone(calisma.arrive(self.root, 'şu butonu düzelt'))
        self.assertIn('mola verdiğini', calisma.arrive(self.root, 'molaya çıkıyorum, sonra bakarız'))
        self.assertEqual(calisma.plan(self.root)['action'], 'PAUSE')
        calisma.record(self.root, self.session([self.live['A1']], state='BREAK'))
        self.assertEqual(calisma.plan(self.root)['action'], 'NONE')
        calisma.arrive(self.root, 'döndüm')
        self.assertEqual(calisma.plan(self.root)['action'], 'RESUME')
        calisma.record(self.root, self.session([self.live['A1']]))
        calisma.arrive(self.root, 'Tamam, bugünlük bu kadar')
        asked = calisma.plan(self.root)
        self.assertEqual((asked['action'], asked['why']), ('FINISH', 'sahip-istedi'))

    def test_postponed_plan_is_not_repeated_and_unbound_project_stays_quiet(self):
        self.assertIn('açık değil', calisma.reminder(self.root))
        calisma.postpone(self.root, 'RokuOS erişimi yok')
        self.assertIsNone(calisma.reminder(self.root))
        self.status('A2', 'IN_PROGRESS')
        self.assertIsNotNone(calisma.reminder(self.root))  # görevler değişti: plan yeniden gelir
        p.write_json(self.root / '.roku-local/durmus.json', dict(self.binding, rokuos={'state': 'UNBOUND'}))
        self.assertEqual(calisma.plan(self.root)['reason'], 'bagsiz')
        self.assertIsNone(calisma.arrive(self.root, 'bugünlük bu kadar'))

    def run_hook(self, event):
        payload = dict(event, cwd=str(self.root))
        with patch('sys.stdin', io.StringIO(json.dumps(payload))), patch('sys.stdout', new_callable=io.StringIO) as out:
            self.assertEqual(hook.main(['claude']), 0)
        return out.getvalue()

    def test_manager_turn_end_asks_once_and_worker_is_not_asked(self):
        out = json.loads(self.run_hook({'hook_event_name': 'Stop'}))
        self.assertEqual(out['decision'], 'block')
        self.assertIn('calisma.py plan', out['reason'])
        self.assertEqual(self.run_hook({'hook_event_name': 'Stop', 'stop_hook_active': True}), '')
        self.assertEqual(self.run_hook({'hook_event_name': 'Stop', 'agent_id': 'alt'}), '')
        prompt = json.loads(self.run_hook({'hook_event_name': 'UserPromptSubmit', 'prompt': 'devam'}))
        self.assertIn('çalışma oturumu', prompt['hookSpecificOutput']['additionalContext'])
        faults = self.root / '.roku-local/izleme/hook-hatalari.jsonl'
        self.assertFalse(faults.exists(), faults.read_text() if faults.exists() else '')


if __name__ == '__main__':
    unittest.main()
