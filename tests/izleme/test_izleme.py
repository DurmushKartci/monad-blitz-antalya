"""Gerçek loopback HTTP sunucusu ve geçici proje ile RP7 sözleşmesi."""
from concurrent.futures import ThreadPoolExecutor
import http.client
import io
import json
import os
import socket
import time
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch
import urllib.parse
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/core'))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/izleme'))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from scripts.izleme import izleme
from roku_project import read_json, write_json


class IzlemeTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve()
        write_json(self.root / '.roku/project.json', {'localProjectId': str(uuid.uuid4())})
        self.env = patch.dict(os.environ, {'ROKU_PROJECT_STATE_DIR': str(self.root / 'locks'), 'ROKU_IZLEME_ROOT': '',
                                           'ROKU_IZLEME_SUNUCU': 'kapali'})
        self.env.start()
        self.addCleanup(self.env.stop)
        for name in ('GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL', 'GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE'):
            os.environ.pop(name, None)   # testler çalıştıran kabuğun Git ayarına bağlı olmasın (patch.dict çıkışta geri koyar)
        self.store = izleme.Store(self.root)
        self.server = izleme.make_server(self.root, 0)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={'poll_interval': .01}, daemon=True)
        self.thread.start()
        self.addCleanup(self.stop_server)
        self.port = self.server.server_port

    def stop_server(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()

    def request(self, method='GET', path='/api/durum', data=None, headers=None, raw=None):
        conn = http.client.HTTPConnection('127.0.0.1', self.port, timeout=5)
        body = raw if raw is not None else (json.dumps(data) if data is not None else None)
        # Pano sayfası gibi davranılır: yazma isteği kendi kökenini gösterir. `Origin: None` başlığı bilerek atlar.
        h = {'Content-Type': 'application/json', 'Origin': f'http://127.0.0.1:{self.port}'} if method == 'POST' else {}
        h.update(headers or {})
        h = {k: v for k, v in h.items() if v is not None}
        try:
            conn.request(method, path, body, h)
            response = conn.getresponse()
            return response.status, dict(response.getheaders()), response.read().decode('utf-8', 'replace')
        finally:
            conn.close()

    def fill_plan(self, path):
        """Şablonun yer tutucularını gerçek içerikle değiştirir; doldurulmamış plan onaya sunulamaz."""
        import planlar
        text = path.read_text(encoding='utf-8')
        for index, phrase in enumerate(planlar.PLACEHOLDERS):
            text = text.replace(phrase, ('Giriş e-posta ile yapılır', 'Sosyal giriş yok', 'Oturum çerezi kullanılır', 'Kullanıcı sayısı 100 altında', 'Giriş testi geçer',
                                         'Bugün giriş yok; bitince herkes e-postayla girer', 'Herkes aynı adresi paylaşıyor', 'Karar 1: sosyal giriş olsun mu')[index])
        path.write_text(text, encoding='utf-8')

    def question(self, identifier='Q1', title='Karar?'):
        self.store.add_question(identifier, title, 'Bağlam', ['A', 'B'], 'B')

    def post(self, answers, **kwargs):
        return self.request('POST', '/api/cevaplar', {'answers': answers}, **kwargs)

    def answer(self, identifier='Q1'):
        q = next((q for q in self.store.get_questions()['questions'] if q['id'] == identifier), {})
        return {'id': identifier, 'key': q.get('key'), 'choice': 'B', 'note': 'uygun'}

    def cli(self, *args):
        return subprocess.run([sys.executable, str(Path(izleme.__file__)), '--root', str(self.root), *args],
                              capture_output=True, text=True)

    def test_status_cli_and_http(self):
        workers = [{'status': 'calisiyor', 'worker': 'Roku', 'model': 'Sol', 'effort': 'medium',
                    'task': 'RP7', 'step': 2, 'event': 'Test'}]
        path = self.root / 'workers.json'
        write_json(path, workers)
        result = self.cli('durum', '--workers', str(path))
        self.assertEqual(result.returncode, 0, result.stderr)
        code, _, body = self.request()
        data = json.loads(body)
        self.assertEqual(code, 200)
        self.assertTrue(all(w.pop('lakap') for w in data['workers']))  # panoda görünen lakap; kayıtta tutulmaz
        self.assertEqual(data['workers'], workers)
        self.assertTrue(data['updatedAt'].endswith('+03:00'))
        self.assertIn('serverNow', data)

    def task_file(self, code, status, priority=50, description='## Kapsam\n- İlk kapsam maddesi.\n- İkinci madde.'):
        path = self.root / 'tasks' / (code + '.md')
        path.parent.mkdir(exist_ok=True)
        meta = {'code': code, 'title': 'Görev ' + code, 'status': status,
                'priority': priority, 'managedBy': ['tester']}
        path.write_text('<!-- roku-task ' + json.dumps(meta, ensure_ascii=False) + ' -->\n'
                        '# Görev\n<!-- rokuos:start -->\n' + description + '\n<!-- rokuos:end -->\n'
                        '## Kapsam\n- Yerel not özet olmamalı.\n', encoding='utf-8')
        return path

    def test_tasks_http_cli_priority_groups_and_freshness(self):
        for code, status, priority in [('A', 'IN_PROGRESS', 60), ('B', 'BLOCKED', 80),
                                       ('C', 'REVIEW', None), ('D', 'IN_REVIEW', 70),
                                       ('E', 'COMPLETED', 90), ('F', 'DONE', 1),
                                       ('G', 'CANCELLED', 99)]:
            self.task_file(code, status, priority)
        for i in range(7):
            self.task_file('Q' + str(i), 'TODO' if i % 2 else 'BACKLOG', i * 10)
        self.task_file('Q-null', 'TODO', None)
        code, headers, body = self.request(path='/api/gorevler')
        data = json.loads(body)
        self.assertEqual(code, 200)
        self.assertEqual(headers['Cache-Control'], 'no-store')
        self.assertEqual(set(data), {'aktif', 'sirada', 'bitti'})
        self.assertEqual([t['code'] for t in data['aktif']], ['B', 'D', 'A', 'C'])
        self.assertEqual([t['code'] for t in data['sirada']], ['Q6', 'Q5', 'Q4', 'Q3', 'Q2'])
        self.assertEqual(data['bitti'], 2)
        self.assertEqual(data['aktif'][0], {'code': 'B', 'title': 'Görev B', 'status': 'BLOCKED',
                         'priority': 80, 'managedBy': ['tester'], 'summary': 'İlk kapsam maddesi.',
                         'size': 'normal', 'path': 'tasks/B.md'})
        result = self.cli('gorevler')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), data)
        self.assertNotIn(str(self.root), body + result.stdout)
        self.task_file('B', 'COMPLETED')
        (self.root / 'tasks/A.md').unlink()
        fresh = json.loads(self.request(path='/api/gorevler')[2])
        self.assertEqual([t['code'] for t in fresh['aktif']], ['D', 'C'])
        self.assertEqual(fresh['bitti'], 3)
        self.assertEqual(self.request(path='/api/gorevler', headers={'Host': 'evil.example'})[0], 421)

    def test_tasks_scope_boundaries_unicode_and_invalid_files(self):
        self.task_file('LONG', 'IN_PROGRESS', description='## Kapsam\n- ' + 'İşçöğü ' * 40 + '\n## Kabul\n- Kabul değil.')
        self.task_file('EMPTY', 'IN_PROGRESS', description='## Kabul\n- Kapsam yok.')
        self.task_file('BOUNDARY', 'BLOCKED', description='## Kapsam\nHenüz madde yok.\n## Kabul\n- Kabul değil.')
        self.task_file('NEXT', 'WAITING', description='## Kapsam\n\n* Bekleyen iş.\n## Kabul\n- Kabul değil.')
        folder = self.root / 'tasks'
        (folder / 'broken.md').write_text('<!-- roku-task {invalid} -->\n')
        (folder / 'shape.md').write_text('<!-- roku-task {"code": []} -->\n')
        (folder / 'README.md').write_text('# İndeks\n')
        self.task_file('HUGE', 'IN_PROGRESS', description='x' * (1024 * 1024))
        outside = self.root / 'outside.md'
        outside.write_text(self.task_file('SECRET', 'IN_PROGRESS').read_text())
        (folder / 'SECRET.md').unlink()
        (folder / 'alias.md').symlink_to(outside)
        data = json.loads(self.request(path='/api/gorevler')[2])
        rows = {r['code']: r for r in data['aktif']}
        self.assertEqual(set(rows), {'LONG', 'EMPTY', 'BOUNDARY', 'NEXT'})
        self.assertEqual(rows['LONG']['summary'], ('İşçöğü ' * 40).strip()[:160])
        self.assertEqual(len(rows['LONG']['summary']), 160)
        self.assertEqual(rows['EMPTY']['summary'], '')
        self.assertEqual(rows['BOUNDARY']['summary'], '')
        self.assertEqual(rows['NEXT']['summary'], 'Bekleyen iş.')

    def test_tasks_empty_and_symlink_folder(self):
        expected = {'aktif': [], 'sirada': [], 'bitti': 0}
        self.assertEqual(json.loads(self.cli('gorevler').stdout), expected)
        outside = self.root / 'external-tasks'
        outside.mkdir()
        (self.root / 'tasks').symlink_to(outside, target_is_directory=True)
        self.assertEqual(json.loads(self.request(path='/api/gorevler')[2]), expected)

    def test_invalid_workers_no_write(self):
        row = {'status': 'calisiyor', 'worker': '', 'model': '', 'effort': '', 'task': '', 'event': '', 'step': 2}
        self.store.set_workers([row])
        original = self.store.path('durum.json').read_bytes()
        for field, value in [('step', -1), ('step', 7), ('step', True), ('step', 2.5), ('status', 'unknown')]:
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                self.store.set_workers([{**row, field: value}])
            self.assertEqual(self.store.path('durum.json').read_bytes(), original)
        bad = self.root / 'invalid.json'
        write_json(bad, [{**row, 'step': 7}])
        result = self.cli('durum', '--workers', str(bad))
        self.assertEqual(result.returncode, 2)
        self.assertIn('step', result.stderr)

    def test_worker_upsert_preserves_others_and_events(self):
        other = {'status': 'bitti', 'worker': 'reviewer', 'model': 'M', 'effort': 'low',
                 'task': 'RP6', 'step': 6, 'event': 'Kabul'}
        self.store.set_workers([other])
        args = ['calisan', '--worker', 'implementer', '--task', 'RP7', '--model', 'Sol',
                '--effort', 'medium', '--step', '2', '--durum', 'calisiyor']
        self.assertEqual(self.cli(*args, '--olay', 'revize 1/3').returncode, 0)
        data = read_json(self.store.path('durum.json'))
        self.assertEqual(data['workers'][0], other)
        self.assertEqual(data['events'][-1]['text'], 'implementer: revize 1/3')
        self.assertEqual(self.cli(*args).returncode, 0)
        after = read_json(self.store.path('durum.json'))
        strip = lambda rows: [{k: v for k, v in w.items() if k != 'at'} for w in rows]  # `at` her yazışta yenilenir
        self.assertEqual(strip(after['workers']), strip(data['workers']))
        self.assertEqual(after['events'], data['events'])
        self.store.set_worker('implementer', 'RP7', 'Sol', 'medium', 3, 'bekliyor', 'teslim')
        self.assertEqual({k: v for k, v in self.store.snapshot()['workers'][0].items() if k != 'lakap'}, other)
        self.assertEqual(self.store.snapshot()['workers'][1]['step'], 3)

    def test_a_waiting_row_reads_done_once_its_task_closed_or_its_tree_is_gone(self):
        (self.root / 'tasks').mkdir(exist_ok=True)
        (self.root / '.worktrees/lane-acik').mkdir(parents=True)
        self.store.set_worker('yazar-b1', 'B1', 'M', 'low', 3, 'bekliyor')
        self.store.set_worker('lane-gitti', 'B2', 'M', 'low', 2, 'bekliyor')
        self.store.set_worker('lane-acik', 'B3', 'M', 'low', 2, 'bekliyor')
        state = lambda: {w['worker']: w['status'] for w in self.store.snapshot()['workers']}
        self.assertEqual(state(), {'yazar-b1': 'bekliyor', 'lane-gitti': 'bitti', 'lane-acik': 'bekliyor'})
        with patch.object(izleme, 'all_tasks', return_value=[{'code': 'B1', 'status': 'COMPLETED'}, {'code': 'B3', 'status': 'IN_PROGRESS'}]):
            self.assertEqual(state(), {'yazar-b1': 'bitti', 'lane-gitti': 'bitti', 'lane-acik': 'bekliyor'})
        self.assertEqual(read_json(self.store.path('durum.json'))['workers'][0]['status'], 'bekliyor')   # kayıt değişmez

    def test_a_closed_session_is_not_shown_as_waiting_and_unknown_identity_is_filled(self):
        self.store.set_worker('teslimci', 'C1', 'gpt-6.1-sol', 'high', 3, 'bekliyor', 'oturum durdu')
        self.store.set_worker('fork', 'atanmadı', 'bilinmiyor', 'bilinmiyor', 2, 'bekliyor', 'oturum durdu', auto=True)
        self.store.set_worker('elle', 'C2', 'M', 'low', 2, 'bekliyor', 'yöneticiyi bekliyor')
        write_json(self.store.path('kimlikler.json'), {'fork': {'model': 'claude-opus-5-5', 'effort': 'medium', 'kaynak': 'dokum'},
                                                       'teslimci': {'model': 'baska', 'kaynak': 'olay'}})
        rows = {w['worker']: w for w in self.store.snapshot()['workers']}
        self.assertEqual({k: w['status'] for k, w in rows.items()}, {'teslimci': 'teslim', 'fork': 'kapandi', 'elle': 'bekliyor'})
        self.assertEqual((rows['fork']['model'], rows['fork']['effort']), ('claude-opus-5-5', 'medium'))
        self.assertEqual(rows['teslimci']['model'], 'gpt-6.1-sol')   # yöneticinin yazdığı bilinen model ezilmez
        self.assertEqual(read_json(self.store.path('durum.json'))['workers'][1]['model'], 'bilinmiyor')   # kayıt değişmez

    def test_worker_rejects_manager_states_without_write(self):
        self.store.event('önce')
        original = self.store.path('durum.json').read_bytes()
        for step in (0, 1, 4, 5, 6, True):
            with self.assertRaises(ValueError):
                self.store.set_worker('w', 'RP7', 'Sol', 'medium', step, 'calisiyor')
        for status in ('bitti', 'revize', 'sirada', 'durdu'):
            with self.assertRaises(ValueError):
                self.store.set_worker('w', 'RP7', 'Sol', 'medium', 2, status)
        for flag, value in [('--step', '4'), ('--durum', 'bitti')]:
            args = ['calisan', '--worker', 'w', '--task', 'RP7', '--model', 'Sol',
                    '--effort', 'medium', '--step', '2', '--durum', 'calisiyor']
            args[args.index(flag) + 1] = value
            result = self.cli(*args)
            self.assertEqual(result.returncode, 2)
            self.assertIn('invalid choice', result.stderr)
        self.assertEqual(self.store.path('durum.json').read_bytes(), original)

    def test_concurrent_worker_updates_keep_both_rows(self):
        def update(worker):
            return self.cli('calisan', '--worker', worker, '--task', 'RP7', '--model', 'Sol',
                            '--effort', 'medium', '--step', '2', '--durum', 'calisiyor').returncode
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(list(pool.map(update, ['a', 'b'])), [0, 0])
        self.assertEqual({w['worker'] for w in self.store.snapshot()['workers']}, {'a', 'b'})

    def test_root_precedence_worktree_and_shared_lock(self):
        repo = self.root / 'repo'
        repo.mkdir()
        def git(*args):
            return subprocess.run(['git', '-C', str(repo), *args], check=True,
                                  capture_output=True, text=True)
        git('init')
        write_json(repo / '.roku/project.json', {'localProjectId': str(uuid.uuid4())})
        git('add', '.')
        git('-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-m', 'init')
        lane = self.root / 'lane'
        git('worktree', 'add', '-b', 'lane', str(lane))
        with patch.object(izleme, 'ROOT', lane), patch.dict(os.environ, {'ROKU_IZLEME_ROOT': ''}):
            resolved, reason = izleme.resolve_root()
            self.assertEqual(resolved, repo)
            self.assertIn('linked worktree', reason)
            with patch.object(izleme, 'project_lock', wraps=izleme.project_lock) as lock:
                izleme.Store(resolved).set_worker('w', 'RP7', 'Sol', 'medium', 2, 'calisiyor')
                lock.assert_called_once_with(repo)
            self.assertTrue((repo / '.roku-local/izleme/durum.json').exists())
            self.assertFalse((lane / '.roku-local/izleme').exists())
            with patch.dict(os.environ, {'ROKU_IZLEME_ROOT': str(self.root)}):
                self.assertEqual(izleme.resolve_root(), (self.root, 'ROKU_IZLEME_ROOT'))
                self.assertEqual(izleme.resolve_root(repo), (repo, '--root'))
        with patch.object(izleme, 'ROOT', repo), patch.dict(os.environ, {'ROKU_IZLEME_ROOT': ''}):
            self.assertEqual(izleme.resolve_root(), (repo, 'ROOT (linked worktree değil)'))
            with patch.object(izleme.subprocess, 'run', side_effect=OSError('git yok')):
                self.assertEqual(izleme.resolve_root()[0], repo)
                self.assertIn('başarısız', izleme.resolve_root()[1])
        self.assertIn('--root', self.cli('yol').stderr)

    def test_events_limits(self):
        for i in range(205):
            self.store.event(str(i))
        stored = read_json(self.store.path('durum.json'))
        self.assertEqual(len(stored['events']), 200)
        events = json.loads(self.request()[2])['events']
        self.assertEqual(len(events), 15)
        self.assertEqual([e['text'] for e in events], [str(i) for i in range(190, 205)])

    def test_add_duplicate_close_and_reopen_cli(self):
        self.assertEqual(self.cli('soru', 'ekle', '--id', 'Q1', '--baslik', 'Karar', '--secenek', 'A', '--secenek', 'B').returncode, 0)
        # Şıksız ya da tek şıklı soru sorulmaz: proje sahibi yazarak değil seçerek cevaplar.
        for options in ([], ['--secenek', 'A'], ['--secenek', 'A', '--secenek', 'A ']):
            refused = self.cli('soru', 'ekle', '--id', 'Q9', '--baslik', 'Şıksız', *options)
            self.assertEqual(refused.returncode, 2)
            self.assertIn('en az iki', refused.stderr)
        self.assertEqual(self.cli('soru', 'ekle', '--id', 'Q1', '--baslik', 'Tekrar', '--secenek', 'A', '--secenek', 'B').returncode, 2)
        self.assertEqual(self.cli('soru', 'kapat', '--id', 'Q1', '--not', 'Sohbet cevabı').returncode, 0)
        self.assertEqual(self.store.get_questions()['questions'][0]['status'], 'closed')
        self.assertEqual(self.store.get_questions()['questions'][0]['closeNote'], 'Sohbet cevabı')
        self.question()
        self.assertEqual(self.store.get_questions()['questions'][0]['status'], 'open')
        with self.assertRaises(ValueError):
            self.question('S13')

    def test_post_persists_answer_and_removes_open(self):
        self.question()
        origin = f'http://127.0.0.1:{self.port}'
        code, _, body = self.post([self.answer()], headers={'Origin': origin})
        self.assertEqual((code, json.loads(body)), (200, {'saved': 1}))
        answer = json.loads(self.store.path('cevaplar.jsonl').read_text())
        self.assertEqual(set(answer), {'id', 'key', 'title', 'choice', 'note', 'at', 'via'})
        self.assertEqual(answer['via'], 'yerel')
        self.assertEqual(answer['title'], 'Karar?')
        question = json.loads(self.request(path='/api/sorular')[2])['questions'][0]
        self.assertEqual(question['status'], 'answered')
        self.assertEqual(read_json(self.store.path('sorular.json'))[0]['status'], 'answered')
        self.assertEqual(json.loads(self.request()[2])['openQuestions'], 0)

    def test_waiting_does_not_wake_again_for_an_answer_it_already_handed_over(self):
        self.question()
        self.post([self.answer()])
        first = json.loads(self.cli('cevaplar', '--bekle', '--sure', '5').stdout)
        self.assertEqual((len(first['answers']), first['yeni'], first['next']), (1, 1, 1))
        self.assertIn('--onayla 1', first['sonraki'])
        # Onaylanmadan yeniden beklenirse eski cevap beklemeyi bitirmez; süre dolunca çıktıda durur ama "yeni" sayılmaz.
        again = json.loads(self.cli('cevaplar', '--bekle', '--sure', '0.3').stdout)
        self.assertEqual((len(again['answers']), again['yeni']), (1, 0))
        self.question('Q2')
        self.post([self.answer('Q2')])
        third = json.loads(self.cli('cevaplar', '--bekle', '--sure', '5').stdout)
        self.assertEqual(([a['id'] for a in third['answers']], third['yeni']), (['Q1', 'Q2'], 1))

    def test_cursor_cli(self):
        self.question()
        self.post([self.answer()])
        self.assertEqual(len(json.loads(self.cli('cevaplar', '--hepsi').stdout)), 1)
        self.assertFalse(self.store.path('cevap-imleci.json').exists())
        first = json.loads(self.cli('cevaplar', '--yeni').stdout)
        self.assertEqual(len(first['answers']), 1)
        self.assertEqual(first['next'], 1)
        self.assertEqual(json.loads(self.cli('cevaplar', '--yeni').stdout), first)
        self.assertFalse(self.store.path('cevap-imleci.json').exists())
        self.assertEqual(self.cli('cevaplar', '--onayla', str(first['next'])).returncode, 0)
        self.assertEqual(json.loads(self.cli('cevaplar', '--yeni').stdout), {'answers': [], 'next': 1})
        for invalid in ('0', '-1', '2', 'abc'):
            self.assertEqual(self.cli('cevaplar', '--onayla', invalid).returncode, 2)
        self.assertEqual(read_json(self.store.path('cevap-imleci.json')), {'offset': 1})
        self.question('Q2')
        self.post([self.answer('Q2')])
        self.assertEqual([a['id'] for a in json.loads(self.cli('cevaplar', '--yeni').stdout)['answers']], ['Q2'])
        self.assertEqual(len(json.loads(self.cli('cevaplar', '--hepsi').stdout)), 2)

    def test_host_rebinding(self):
        for host in ['evil.test', f'evil.test:{self.port}', 'localhost', f'127.0.0.1:{self.port+1}']:
            self.assertIn(self.request(headers={'Host': host})[0], (421, 403))
        self.assertEqual(self.request(headers={'Host': f'localhost:{self.port}'})[0], 200)

    def test_remote_login_has_a_total_ceiling_and_can_require_access(self):
        import uzak
        folder = self.store.folder
        uzak.setup(folder, 'pano.ornek.com')
        uzak.set_password(folder, 'cok-gizli-bir-sifre')
        # Adres değiştirerek deneyen de durur: kişi başı sınıra takılmadan toplam tavana ulaşır.
        for index in range(uzak.TOTAL_FAILS):
            self.assertIsNone(uzak.login(folder, 'yanlis', f'10.0.{index // 250}.{index % 250}'))
        self.assertGreater(uzak.locked_for(folder, '192.0.2.9'), 3000)
        self.assertIsNone(uzak.login(folder, 'cok-gizli-bir-sifre', '192.0.2.9'))
        uzak.unlock(folder)
        token = uzak.login(folder, 'cok-gizli-bir-sifre', '192.0.2.9')
        self.assertTrue(token)
        # Access zorunluysa Access başlığı taşımayan uzak istek hiçbir sayfaya ulaşamaz; yerel kullanım değişmez.
        via = {'Host': 'pano.ornek.com', 'Cf-Ray': 'x', 'Cookie': f'{uzak.COOKIE}={token}'}
        self.assertEqual(self.request(path='/api/durum', headers=via)[0], 200)
        uzak.setup(folder, 'pano.ornek.com', access=True)
        self.assertEqual(self.request(path='/api/durum', headers=via)[0], 403)
        self.assertEqual(self.request(path='/giris', headers=via)[0], 403)
        self.assertEqual(self.request(path='/api/durum', headers=dict(via, **{'Cf-Access-Jwt-Assertion': 'x.y.z'}))[0], 200)
        self.assertEqual(self.request(path='/api/durum')[0], 200)
        # HEAD aynı başlıkları gövdesiz verir.
        status, headers, body = self.request('HEAD', '/')
        self.assertEqual((status, body), (200, ''))
        self.assertGreater(int(headers['Content-Length']), 1000)

    def test_with_an_owner_password_answers_need_login_and_carry_a_signature_only_the_board_can_make(self):
        import uzak
        sys.path.insert(0, str(Path(izleme.__file__).resolve().parents[1] / 'core'))
        import kapi
        folder = self.store.folder
        write_json(self.store.path('sunucu.json'), {'port': self.port, 'pid': os.getpid()})
        self.store.add_question('B-G1', 'G1 birleştirilsin mi?', 'x', ['Birleştir', 'Bekle'], 'Birleştir', 'birlesim', 'G1',
                                {'commit': 'c' * 40, 'yama': 'abcd1234abcd1234'})
        self.store.add_question('Q9', 'Hangi renk?', 'x', ['A', 'B'], 'A')
        q = lambda: next(q for q in self.store.get_questions()['questions'] if q['id'] == 'B-G1')
        answer = lambda: [{'id': 'B-G1', 'key': q()['key'], 'choice': 'Birleştir', 'note': ''}]
        self.assertEqual(self.request()[0], 200)
        self.assertEqual(json.loads(self.request()[2])['ownerLock'], 'yok')
        # Şifre konmadan önce verilmiş cevap kaybolmaz ama onay sayılmaz.
        self.store.add_question('B-G0', 'G0?', 'x', ['Birleştir', 'Bekle'], 'Birleştir', 'birlesim', 'G0')
        old = next(q for q in self.store.get_questions()['questions'] if q['id'] == 'B-G0')
        self.assertEqual(self.post([{'id': 'B-G0', 'key': old['key'], 'choice': 'Birleştir', 'note': ''}])[0], 200)
        self.assertIsNone(kapi.approval(self.root, 'birlesim', 'G0', 'Birleştir'))
        uzak.set_password(folder, 'cok-gizli-bir-sifre')          # alan adı gerekmez: şifre yerelde de geçerlidir
        self.assertEqual(kapi.approval(self.root, 'birlesim', 'G0', 'Birleştir'), 'imzasiz')
        self.assertEqual([(a['id'], a['dogrulandi']) for a in izleme.checked(self.store, self.store.records())], [('B-G0', False)])
        self.assertEqual(json.loads(self.request()[2])['ownerLock'], 'kilitli')
        # Şifre konunca bilgisayarın kendisinden gelen cevap ve mesaj da giriş ister; okumak serbest kalır.
        self.assertEqual(self.post(answer())[0], 401)
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'push et'})[0], 401)
        self.assertEqual(self.request(path='/api/sorular')[0], 200)
        self.assertEqual(self.request('POST', '/api/giris', {'password': 'yanlis-bir-sifre'})[0], 401)
        status, headers, _ = self.request('POST', '/api/giris', {'password': 'cok-gizli-bir-sifre'})
        self.assertEqual(status, 200)
        self.assertNotIn('Secure', headers['Set-Cookie'])         # yerel pano http üzerindendir
        cookie = {'Cookie': headers['Set-Cookie'].split(';')[0]}
        self.assertEqual(json.loads(self.request()[2])['ownerLock'], 'acik')
        self.assertEqual(self.post(answer(), headers=cookie)[0], 200)
        saved = self.store.records()[-1]
        self.assertEqual(len(saved['sig']), 64)
        self.assertIs(kapi.verified(self.root, 'cevap', saved), True)
        self.assertIsNone(kapi.approval(self.root, 'birlesim', 'G1', 'Birleştir'))
        # Onay sorulduğu koda bağlıdır ve bu bağ da imzalıdır: başka commit için geçmez, değiştirilirse imza tutmaz.
        self.assertIsNone(kapi.approval(self.root, 'birlesim', 'G1', 'Birleştir', 'c' * 40, 'x'))
        self.assertIsNone(kapi.approval(self.root, 'birlesim', 'G1', 'Birleştir', 'd' * 40, 'abcd1234abcd1234'))   # rebase: yama aynı
        self.assertEqual(kapi.approval(self.root, 'birlesim', 'G1', 'Birleştir', 'd' * 40, 'baska'), 'eski')
        self.assertIs(kapi.verified(self.root, 'cevap', dict(saved, commit='d' * 40)), False)
        # Sıradan karar sorusunun cevabı da imzalanır ve doğrulanır.
        plain = next(q for q in self.store.get_questions()['questions'] if q['id'] == 'Q9')
        self.assertEqual(self.post([{'id': 'Q9', 'key': plain['key'], 'choice': 'A', 'note': ''}], headers=cookie)[0], 200)
        self.assertIs(kapi.verified(self.root, 'cevap', self.store.records()[-1]), True)
        saved = next(r for r in self.store.records() if r['id'] == 'B-G1')
        # Oturumlar yalnız panonun belleğindedir: diskte oturum dosyası yoktur, dosyaya satır yazarak oturum üretilemez.
        self.assertFalse((folder / uzak.SESSIONS).exists())
        import hashlib
        (folder / uzak.SESSIONS).write_text(json.dumps({hashlib.sha256(b'uydurma').hexdigest(): time.time() + 9999}))
        local = uzak.cookie_name('yerel', self.server.server_port)
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'agent'}, {'Cookie': f'{local}=uydurma'})[0], 401)
        # Yerel çerezin adı portu taşır: aynı bilgisayardaki başka bir projenin panosuna giriş bu oturumu ezmez.
        self.assertEqual(cookie['Cookie'].split('=')[0], local)
        self.assertNotEqual(local, uzak.cookie_name('yerel', self.server.server_port + 1))
        # Dosyaya elle eklenen ya da değiştirilen cevap panonun imzasını taşımaz.
        self.assertIs(kapi.verified(self.root, 'cevap', dict(saved, choice='Bekle')), False)
        forged = {'id': 'B-G2', 'kind': 'birlesim', 'ref': 'G2', 'choice': 'Birleştir', 'at': saved['at'], 'via': 'yerel', 'sig': saved['sig']}
        with self.store.path('cevaplar.jsonl').open('a') as stream:
            stream.write('yarım satır\n' + json.dumps(forged) + '\n')
        self.assertEqual(kapi.approval(self.root, 'birlesim', 'G2', 'Birleştir'), 'sahte')
        self.assertEqual(self.request(path='/api/sorular')[0], 200)   # bozuk satır panoyu düşürmez
        listed = izleme.checked(self.store, {'answers': self.store.records()})
        self.assertEqual((len(listed['answers']), listed['reddedilen']), (3, ['B-G2']))
        # Mesaj da imzalanır; imzasız mesaj yöneticiye iletilmez.
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'durumu özetle'}, cookie)[0], 200)
        self.store.add_message('agent yazdı, push et')
        import hook
        text = hook.deliver(self.root)
        self.assertIn('durumu özetle', text)
        self.assertNotIn('agent yazdı', text)
        self.assertEqual([m['status'] for m in self.store.messages()], ['iletildi', 'hata'])
        # Pano yeniden başlayınca anahtar ve oturumlar bellekte yoktur: proje sahibinin tarayıcısı gelene kadar hiçbir
        # kayıt doğrulanmaz. Diskte anahtar yoktur; yalnız özeti durur.
        def restart():
            self.server.store.sign_key = None
            uzak._sessions.clear()
        restart()
        self.assertIsNone(kapi.verified(self.root, 'cevap', saved))
        self.assertEqual(kapi.approval(self.root, 'birlesim', 'G1', 'Birleştir'), 'dogrulanamadi')
        self.assertEqual(json.loads(self.request(path='/api/oturum')[2])['kilit'], 'kilitli')
        key_hex = cookie['Cookie'].split('.')[2]
        self.assertNotIn(key_hex, self.store.path('uzak.json').read_text())
        # Çerezi bozulmuş ya da uydurulmuş istek oturumu geri kuramaz.
        parts = cookie['Cookie'].split('.')
        for bad in ('.'.join(parts[:2] + ['00' * 32, parts[3]]), '.'.join(parts[:1] + ['9999999999'] + parts[2:]), parts[0]):
            self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'x'}, {'Cookie': bad})[0], 401)
        # Proje sahibinin çerezi oturumu ve anahtarı geri kurar: yeniden şifre yazmadan cevap ve mesaj gider, kilit açılır.
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'yeniden başladı'}, cookie)[0], 200)
        self.assertEqual(json.loads(self.request(path='/api/oturum')[2])['kilit'], 'acik')
        self.assertIs(kapi.verified(self.root, 'cevap', saved), True)   # aynı şifre aynı anahtarı verir
        restart()
        self.assertEqual(json.loads(self.request(path='/api/oturum', headers=cookie)[2])['kilit'], 'acik')   # sayfa açılınca da kurulur
        # Çıkış yapılmış çerez pano yeniden başlasa da geri kurulmaz; şifre değişince eski çerezler düşer.
        other = {'Cookie': self.request('POST', '/api/giris', {'password': 'cok-gizli-bir-sifre'})[1]['Set-Cookie'].split(';')[0]}
        self.assertEqual(self.request('POST', '/api/cikis', {}, other)[0], 200)
        restart()
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'x'}, other)[0], 401)
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'x'}, cookie)[0], 200)
        uzak.set_password(folder, 'bambaska-bir-sifre')
        restart()
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'x'}, cookie)[0], 401)

    def test_files_reach_the_manager_by_path_locally_and_by_upload_remotely(self):
        import ekler
        import tempfile
        import uzak
        folder = self.store.folder
        octet = {'Content-Type': 'application/octet-stream', 'X-Dosya-Adi': 'rapor%20son.txt'}
        with tempfile.TemporaryDirectory() as outside:
            real = Path(outside) / 'ekran.png'
            real.write_bytes(b'x' * 2048)
            stat = real.stat()
            # Yerelde dosya kopyalanmaz: yolu mesaja girer ve yöneticiye giden metnin parçasıdır.
            status, _, body = self.request('POST', '/api/mesajlar', {'text': 'şuna bak', 'files': [{'path': str(real)}]})
            self.assertEqual(status, 200)
            row = self.store.messages()[-1]
            self.assertIn(str(real), row['text'])
            self.assertTrue(row['text'].startswith('şuna bak'))
            self.assertEqual(row['files'], [{'name': 'ekran.png', 'size': 2048, 'kind': 'yol'}])
            self.assertFalse((folder / ekler.UPLOADS).exists())
            # Yalnız dosya da gönderilebilir; olmayan yol, göreli yol ve fazla dosya reddedilir.
            self.assertEqual(self.request('POST', '/api/mesajlar', {'text': '', 'files': [{'path': str(real)}]})[0], 200)
            self.assertEqual(self.request('POST', '/api/mesajlar', {'text': '', 'files': []})[0], 400)
            for bad in ([{'path': str(real) + '-yok'}], [{'path': 'ekran.png'}], [{'id': 'f' * 32}], [{'path': str(real)}] * (ekler.MAX_FILES + 1), 'x'):
                self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'x', 'files': bad})[0], 400, bad)
            # Sürüklenen dosyanın yolu adı, boyutu ve değişiklik zamanıyla bulunur; biri tutmazsa bulunmaz.
            wanted = {'name': 'ekran.png', 'size': 2048, 'modified': int(stat.st_mtime * 1000)}
            self.assertEqual(ekler.locate(outside, **wanted), str(real.resolve()))
            self.assertIsNone(ekler.locate(outside, **dict(wanted, size=2049)))
            self.assertIsNone(ekler.locate(outside, **dict(wanted, modified=wanted['modified'] + 5000)))
            self.assertIsNone(ekler.locate(outside, **dict(wanted, name='../ekran.png')))
            (self.root / 'not.txt').write_text('merhaba')
            at = int((self.root / 'not.txt').stat().st_mtime * 1000)
            status, _, body = self.request('POST', '/api/dosya-bul', {'name': 'not.txt', 'size': 7, 'modified': at})
            self.assertEqual((status, json.loads(body)['path']), (200, str((self.root / 'not.txt').resolve())))
            # Yükleme: dosya Git dışı klasöre yazılır, adı yol taşıyamaz, sınırı aşan ve boş gövde reddedilir.
            status, _, body = self.request('POST', '/api/yukle', headers=octet, raw=b'icerik')
            self.assertEqual(status, 200)
            saved = json.loads(body)
            self.assertEqual((saved['name'], saved['size']), ('rapor son.txt', 6))
            stored = folder / ekler.UPLOADS / saved['id'] / 'rapor son.txt'
            self.assertEqual(stored.read_bytes(), b'icerik')
            escape = json.loads(self.request('POST', '/api/yukle', headers=dict(octet, **{'X-Dosya-Adi': '..%2F..%2Fkacak.sh'}), raw=b'x')[2])
            self.assertEqual(escape['name'], 'kacak.sh')
            self.assertTrue((folder / ekler.UPLOADS / escape['id'] / 'kacak.sh').is_file())
            self.assertEqual(self.request('POST', '/api/yukle', headers=dict(octet, **{'Content-Length': str(ekler.MAX_BYTES + 1)}), raw=b'x')[0], 413)
            self.assertEqual(self.request('POST', '/api/yukle', {'x': 1})[0], 415)
            self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'yüklenen', 'files': [{'id': saved['id']}]})[0], 200)
            row = self.store.messages()[-1]
            self.assertIn(str(stored), row['text'])
            self.assertEqual(row['files'][0]['kind'], 'yukleme')
            # Uzaktan gelen istek bu bilgisayardaki bir yolu gösteremez ve yol arayamaz; yalnız yüklediği dosyayı ekler.
            uzak.setup(folder, 'pano.ornek.com')
            uzak.set_password(folder, 'cok-gizli-bir-sifre')
            origin = {'Host': 'pano.ornek.com', 'Cf-Ray': 'x', 'Origin': 'https://pano.ornek.com'}
            cookie = self.request('POST', '/api/giris', {'password': 'cok-gizli-bir-sifre'}, origin)[1]['Set-Cookie'].split(';')[0]
            remote = dict(origin, Cookie=cookie)
            self.assertEqual(self.request('POST', '/api/yukle', headers=dict(origin, **octet), raw=b'x')[0], 401)   # girişsiz
            self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'x', 'files': [{'path': '/etc/hosts'}]}, remote)[0], 400)
            self.assertEqual(self.request('POST', '/api/dosya-bul', wanted, remote)[0], 404)
            up = json.loads(self.request('POST', '/api/yukle', headers=dict(remote, **octet), raw=b'uzaktan')[2])
            self.assertEqual(self.request('POST', '/api/mesajlar', {'text': '', 'files': [{'id': up['id']}]}, remote)[0], 200)
            row = self.store.messages()[-1]
            self.assertEqual((row['via'], row['files'][0]['kind'], len(row['sig'])), ('uzak', 'yukleme', 64))
            self.assertTrue(row['text'].startswith('Ekli dosyalar'))
            uzak.disable(folder)

    def test_origin_rejected(self):
        self.question()
        # Köken göstermeyen istek de reddedilir: cevap yalnız panonun kendi sayfasından gelir.
        for origin in ['https://evil.test', 'null', f'http://localhost:{self.port}', None]:
            self.assertEqual(self.post([self.answer()], headers={'Origin': origin})[0], 403)
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'x'}, {'Origin': None})[0], 403)
        self.assertFalse(self.store.records())

    def test_sound_plays_on_this_computer_only_for_the_local_pano(self):
        from unittest.mock import patch
        izleme._sound_at[0] = 0.0
        with patch.object(izleme.subprocess, 'Popen') as popen, patch.dict(os.environ, {'ROKU_PANO_SES': ''}), \
                patch('shutil.which', return_value='/usr/bin/afplay'), patch.object(izleme.Path, 'is_file', return_value=True):
            code, _, body = self.request('POST', '/api/ses', {'tur': 'bekleyen'})
            self.assertEqual((code, json.loads(body)['ok']), (200, True))
            self.assertEqual(popen.call_args[0][0][1], izleme.SOUND_FILES['bekleyen'][0])
            # Üst üste gelen istek tek ses çalar; bilinmeyen ses ve başka köken reddedilir.
            self.assertEqual(json.loads(self.request('POST', '/api/ses', {'tur': 'tamam'})[2])['reason'], 'yakin')
            self.assertEqual(self.request('POST', '/api/ses', {'tur': 'rm -rf'})[0], 400)
            self.assertEqual(self.request('POST', '/api/ses', {'tur': 'bekleyen'}, {'Origin': 'https://evil.test'})[0], 403)
            self.assertEqual(popen.call_count, 1)

    def test_pwa_files_and_push_subscription_routes(self):
        code, headers, body = self.request(path='/manifest.webmanifest')
        self.assertEqual((code, headers['Content-Type'].split(';')[0]), (200, 'application/manifest+json'))
        self.assertEqual(json.loads(body)['display'], 'standalone')
        code, headers, body = self.request(path='/sw.js')
        self.assertEqual((code, headers['Service-Worker-Allowed']), (200, '/'))
        self.assertIn("addEventListener('push'", body)
        self.assertEqual(self.request(path='/ikon/512.png')[1]['Content-Type'], 'image/png')
        self.assertEqual(len(json.loads(self.request(path='/api/push')[2])['publicKey']), 87)   # 65 baytlık P-256 noktası
        self.assertEqual(self.request('POST', '/api/push', {'subscription': {'endpoint': 'https://evil.test/x'}})[0], 400)
        self.assertEqual(self.request('POST', '/api/push', {'subscription': {'endpoint': 'https://fcm.googleapis.com/fcm/send/a'}})[0], 200)
        from unittest.mock import patch
        with patch('urllib.request.urlopen') as opener:
            opener.return_value.__enter__.return_value.status = 201
            self.assertEqual(json.loads(self.request('POST', '/api/push/dene', {})[2])['sent'], 1)
        self.assertIn('denemesi', json.loads(self.request(path='/api/push/son')[2])['title'])
        self.assertEqual(json.loads(self.request('POST', '/api/push', {'kaldir': 'https://fcm.googleapis.com/fcm/send/a'})[2])['removed'], 1)

    def test_content_type_required(self):
        self.question()
        self.assertEqual(self.post([self.answer()], headers={'Content-Type': 'text/plain'})[0], 415)
        self.assertEqual(self.post([self.answer()], headers={'Content-Type': ''})[0], 415)
        self.assertFalse(self.store.records())

    def test_body_limit(self):
        self.assertEqual(self.request('POST', '/api/cevaplar', raw='x' * (izleme.LIMIT+1))[0], 413)
        self.assertEqual(self.request('POST', '/api/cevaplar', raw='x' * izleme.LIMIT)[0], 400)

    def test_closed_unknown_and_answered_rejected(self):
        self.question()
        self.store.close_question('Q1')
        self.assertEqual(self.post([self.answer()])[0], 400)
        self.assertEqual(self.post([self.answer('Q404')])[0], 400)
        self.question()
        self.assertEqual(self.post([self.answer()])[0], 200)
        self.assertEqual(self.post([self.answer()])[0], 400)
        self.assertEqual(len(self.store.records()), 1)

    def test_invalid_batch_is_all_or_nothing(self):
        self.question()
        for answers in [[], [self.answer(), self.answer('Q404')], [self.answer(), self.answer()],
                        [{**self.answer(), 'choice': '', 'note': ''}], [{**self.answer(), 'choice': 'C'}], [{**self.answer(), 'note': []}], [None]]:
            self.assertEqual(self.post(answers)[0], 400)
            self.assertFalse(self.store.records())
            self.assertEqual(self.store.get_questions()['questions'][0]['status'], 'open')
        self.assertEqual(self.request('POST', '/api/cevaplar', raw='[]')[0], 400)
        self.assertEqual(self.request('POST', '/api/cevaplar', raw='{')[0], 400)
        self.assertEqual(self.post([{**self.answer(), 'choice': '', 'note': 'Serbest cevap'}])[0], 200)

    def test_concurrent_answer_saved_once(self):
        self.question()
        with ThreadPoolExecutor(max_workers=2) as pool:
            codes = list(pool.map(lambda _: self.post([self.answer()])[0], range(2)))
        self.assertEqual(sorted(codes), [200, 400])
        self.assertEqual(len(self.store.records()), 1)

    def test_log_recovers_interrupted_question_write(self):
        self.question()
        with patch.object(izleme, 'write_json', side_effect=OSError('interrupted')):
            with self.assertRaises(OSError):
                self.store.answer({'answers': [self.answer()]})
        self.assertEqual(read_json(self.store.path('sorular.json'))[0]['status'], 'open')
        self.assertEqual(self.store.get_questions()['questions'][0]['status'], 'answered')
        self.assertEqual(self.post([self.answer()])[0], 400)
        self.question()
        self.assertEqual(self.store.get_questions()['questions'][0]['status'], 'open')

    def test_stale_key_cannot_answer_reopened_question(self):
        self.question()
        stale = self.answer()
        uuid.UUID(stale['key'])
        self.store.close_question('Q1')
        self.question(title='Başka karar?')
        fresh = self.answer()
        self.assertNotEqual(stale['key'], fresh['key'])
        for key in (stale['key'], None, ''):
            code, _, body = self.post([{**stale, 'key': key}])
            self.assertEqual(code, 409)
            self.assertEqual(json.loads(body)['error'], 'soru değişti, sayfayı yenile')
            self.assertEqual(self.store.get_questions()['questions'][0]['status'], 'open')
            self.assertFalse(self.store.records())
        self.assertEqual(self.post([fresh])[0], 200)
        self.assertEqual(self.store.records()[0]['key'], fresh['key'])

    def test_clock_rollback_and_legacy_log_do_not_close_new_question(self):
        self.question()
        stale = self.answer()
        self.assertEqual(self.post([stale])[0], 200)
        legacy = {**self.store.records()[0], 'at': '2099-01-01T00:00:00+03:00'}
        legacy.pop('key', None)
        with self.store.path('cevaplar.jsonl').open('a') as stream:
            stream.write(json.dumps(legacy) + '\n')
        with patch.object(izleme, 'now', return_value='2000-01-01T00:00:00+03:00'):
            self.question(title='Yeni soru')
        q = self.store.get_questions()['questions'][0]
        self.assertEqual(q['status'], 'open')
        self.assertNotEqual(q['key'], stale['key'])

    def test_partial_header_times_out(self):
        self.assertEqual(self.server.RequestHandlerClass.timeout, 5)
        self.server.RequestHandlerClass.timeout = .15
        with socket.create_connection(('127.0.0.1', self.port), timeout=2) as conn:
            started = time.monotonic()
            conn.sendall(b'GET /api/durum HTTP/1.1\r\nHost: 127.')
            self.assertEqual(conn.recv(4096), b'')
            self.assertLess(time.monotonic() - started, 1)

    def test_slow_body_has_absolute_deadline_and_closes(self):
        handler = self.server.RequestHandlerClass
        handler.timeout = .3
        handler.request_deadline = .35
        with socket.create_connection(('127.0.0.1', self.port), timeout=2) as conn:
            conn.sendall((f'POST /api/cevaplar HTTP/1.1\r\nHost: 127.0.0.1:{self.port}\r\nOrigin: http://127.0.0.1:{self.port}\r\n'
                          'Content-Type: application/json\r\nContent-Length: 100\r\n\r\n').encode())
            for _ in range(3):
                conn.sendall(b' ')
                time.sleep(.1)
            response = b''
            while chunk := conn.recv(4096):
                response += chunk
            self.assertIn(b' 408 ', response)
            self.assertFalse(self.store.records())

    def test_project_identity_logo_and_shared_assets(self):
        write_json(self.root / '.roku/project.json', {'localProjectId': str(uuid.uuid4()), 'name': 'Kargo Takip', 'kind': 'mixed'})
        info = json.loads(self.request(path='/api/proje')[2])
        self.assertEqual((info['name'], info['kind'], info['logo']), ('Kargo Takip', 'mixed', False))
        self.assertEqual(self.request(path='/logo')[0], 404)
        logo = self.root / 'design/assets/logo.svg'
        logo.parent.mkdir(parents=True)
        logo.write_text('<svg xmlns="http://www.w3.org/2000/svg"/>')
        code, headers, _ = self.request(path='/logo')
        self.assertEqual((code, headers['Content-Type']), (200, 'image/svg+xml'))
        self.assertTrue(json.loads(self.request(path='/api/proje')[2])['logo'])
        for name, kind in (('pano.css', 'text/css'), ('pano.js', 'text/javascript'), ('onest.woff2', 'font/woff2')):
            conn = http.client.HTTPConnection('127.0.0.1', self.port, timeout=5)
            conn.request('GET', '/static/' + name)
            response = conn.getresponse()
            self.assertEqual(response.status, 200, name)
            self.assertIn(kind, response.getheader('Content-Type'))
            self.assertTrue(response.read())
            conn.close()
        for path in ('/static/../izleme.py', '/static/durum.html', '/static/yok.css'):
            self.assertEqual(self.request(path=path)[0], 404, path)
        for route in ('/', '/sorular', '/graf'):
            html = self.request(path=route)[2]
            self.assertIn('/static/pano.css', html)
            self.assertIn('class="sidebar"', html)
            self.assertIn('id="ws-name"', html)
            self.assertIn('id="nav-inbox"', html)
            self.assertNotIn('class="nav__item" href="/sorular"', html)  # sorular gelen kutusundan açılır

    def test_answer_reaches_waiting_agent_and_delivery_is_reported(self):
        self.question('Q1')
        self.assertFalse(json.loads(self.request(path='/api/sorular')[2])['watching'])
        waiter = subprocess.Popen([sys.executable, str(Path(izleme.__file__)), '--root', str(self.root),
                                   'cevaplar', '--bekle', '--sure', '20'], stdout=subprocess.PIPE, text=True)
        try:
            for _ in range(100):
                if json.loads(self.request(path='/api/sorular')[2])['watching']:
                    break
                time.sleep(.05)
            self.assertTrue(json.loads(self.request(path='/api/durum')[2])['watching'])
            self.assertIsNone(waiter.poll())  # cevap yokken bekliyor
            self.assertEqual(self.post([self.answer('Q1')])[0], 200)
            out, _ = waiter.communicate(timeout=10)
        finally:
            if waiter.poll() is None:
                waiter.kill()
        result = json.loads(out)
        self.assertEqual([(a['id'], a['choice']) for a in result['answers']], [('Q1', 'B')])
        self.assertEqual(result['next'], 1)
        listed = json.loads(self.request(path='/api/sorular')[2])
        self.assertFalse(listed['watching'])  # bekleyen çıktı
        self.assertFalse(listed['questions'][0]['delivered'])  # okundu ama henüz işlenmedi
        self.assertEqual(self.cli('cevaplar', '--onayla', '1').returncode, 0)
        self.assertTrue(json.loads(self.request(path='/api/sorular')[2])['questions'][0]['delivered'])
        empty = self.cli('cevaplar', '--bekle', '--sure', '0.2')
        self.assertEqual(json.loads(empty.stdout), {'answers': [], 'next': 1, 'yeni': 0})

    def test_asking_a_question_opens_the_board_when_it_is_closed(self):
        other = Path(self.tmp.name) / 'ikinci'
        write_json(other / '.roku/project.json', {'localProjectId': str(uuid.uuid4()), 'name': 'İkinci'})
        env = {**os.environ, 'ROKU_IZLEME_SUNUCU': 'acik', 'ROKU_PANO_BEKCI': 'kapali'}
        run = lambda *args: subprocess.run([sys.executable, str(Path(izleme.__file__)), '--root', str(other), *args],
                                           capture_output=True, text=True, env=env)
        try:
            first = run('soru', 'ekle', '--id', 'Q1', '--baslik', 'Karar', '--secenek', 'A', '--secenek', 'B')
            self.assertEqual(first.returncode, 0, first.stderr)
            page = json.loads(first.stdout)['sayfa']
            self.assertTrue(page.endswith('/sorular'))
            port = int(page.split(':')[2].split('/')[0])
            conn = http.client.HTTPConnection('127.0.0.1', port, timeout=5)
            conn.request('GET', '/api/sorular')
            self.assertEqual([q['id'] for q in json.loads(conn.getresponse().read())['questions']], ['Q1'])
            conn.close()
            # İkinci soru yeni sunucu açmaz; aynı adresi verir.
            self.assertEqual(json.loads(run('soru', 'ekle', '--id', 'Q2', '--baslik', 'Karar 2', '--secenek', 'A', '--secenek', 'B').stdout)['sayfa'], page)
            self.assertEqual(run('ac').stdout.strip(), page[:-len('/sorular')])
        finally:
            self.assertEqual(run('dur').stdout.strip(), 'durduruldu')
        for _ in range(50):
            if not (other / '.roku-local/izleme/sunucu.json').exists():
                break
            time.sleep(.1)
        self.assertFalse((other / '.roku-local/izleme/sunucu.json').exists())
        self.assertEqual(run('dur').stdout.strip(), 'çalışan pano yok')

    def test_static_escape_and_no_interpolation(self):
        self.question(title='<script>alert(1)</script>')
        self.assertIn('<script>alert(1)</script>', self.request(path='/api/sorular')[2])
        for route in ['/', '/sorular']:
            code, headers, html = self.request(path=route)
            self.assertEqual(code, 200)
            self.assertNotIn('<script>alert(1)</script>', html)
            # Sayfada satır içi betik yoktur; pano yalnız kendi dosyalarındaki betiği çalıştırır.
            self.assertNotRegex(html, r'<script(?![^>]*\bsrc=)')
            self.assertIn("script-src 'self';", headers['Content-Security-Policy'])
            self.assertIn('const esc =', self.request(path='/static/' + ('durum' if route == '/' else 'sorular') + '.js')[2])
            self.assertEqual(headers['Cache-Control'], 'no-store')
            self.assertEqual(headers['X-Content-Type-Options'], 'nosniff')
            self.assertIn("default-src 'self'", headers['Content-Security-Policy'])
        html = self.request(path='/static/sorular.js')[2]
        for snippet in ['esc(q.id)', 'esc(q.title)', 'esc(q.context)', 'esc(o)', 'esc(q.recommendation)',
                        'esc(q.answer?.choice)', 'esc(q.answer.note)', "hist.map(doneCard).join('')", "card(q)"]:
            self.assertIn(snippet, html)
        self.assertNotIn('innerHTML=q.', html)
        self.assertIn('el.dataset.id===q.id', html)

    def test_status_page_has_active_tasks_section(self):
        html = self.request(path='/')[2] + self.request(path='/static/durum.js')[2]
        for snippet in ['id="tasks-h"', "get('/api/gorevler')", 'Aktif görev yok', 'textContent', 'Tamamlanan:', '<details id="tasks-next"']:
            self.assertIn(snippet, html)
        self.assertEqual(html.count('setInterval'), 1)
        self.assertNotIn('innerHTML=g.', html)
        self.assertNotIn('innerHTML=t.', html)

    def test_only_loopback_and_known_paths(self):
        self.assertEqual(self.server.server_address[0], '127.0.0.1')
        for path in ['/../izleme.py', '/api/../', '/.roku-local/izleme/cevaplar.jsonl']:
            self.assertEqual(self.request(path=path)[0], 404)
        self.assertEqual(self.cli('serve', '--host', '0.0.0.0').returncode, 2)

    def test_graph_fresh_http_security_and_page(self):
        (self.root / 'README.md').write_text('# Kök', encoding='utf-8')
        code, headers, body = self.request(path='/api/graf')
        self.assertEqual(code, 200)
        self.assertEqual(headers['Cache-Control'], 'no-store')
        self.assertEqual(json.loads(body)['stats']['md'], 1)
        (self.root / 'yeni.md').write_text('# Yeni', encoding='utf-8')
        self.assertEqual(json.loads(self.request(path='/api/graf')[2])['stats']['md'], 2)
        copies = self.root / '.agents/skills'
        copies.mkdir(parents=True)
        (copies / 'a.md').write_text('# Kopya', encoding='utf-8')
        self.assertEqual(json.loads(self.request(path='/api/graf')[2])['stats']['md'], 2)
        self.assertEqual(json.loads(self.request(path='/api/graf?kopyalar=1')[2])['stats']['md'], 3)
        self.assertNotIn(str(self.root), self.request(path='/api/graf')[2])
        for route in ['/api/graf', '/api/graf?kopyalar=1', '/graf']:
            self.assertEqual(self.request(path=route, headers={'Host': 'evil.example'})[0], 421)
        code, headers, html = self.request(path='/graf')
        self.assertEqual(code, 200)
        self.assertIn('text/html', headers['Content-Type'])
        self.assertIn("default-src 'self'", headers['Content-Security-Policy'])
        self.assertIn('Liste görünümü', html)
        self.assertNotIn('innerHTML', html)
        self.assertNotIn('setInterval', html)

    def plan_area(self):
        # Plan dizini testin kendi boş örneğidir: projenin gerçek dizini plan açıldıkça değişir ve test ona bağlı olamaz.
        skeleton = Path(izleme.__file__).resolve().parents[2]
        target = self.root / 'templates/PLAN.html'
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text((skeleton / 'templates/PLAN.html').read_text(encoding='utf-8'), encoding='utf-8')
        index = self.root / 'plans/README.md'
        index.parent.mkdir(parents=True, exist_ok=True)
        index.write_text('# Planlar\n\n| Plan | Başlık | Tür | Tarih |\n|---|---|---|---|\n\nHenüz plan yok.\n\n[Proje haritası](../README.md)\n', encoding='utf-8')

    def test_plans_are_created_listed_newest_first_and_shown(self):
        self.plan_area()
        first = self.cli('plan', 'yeni', '--title', 'Giriş akışı ve şifre', '--kind', 'software')
        self.assertEqual(first.returncode, 0, first.stderr)
        self.assertEqual(json.loads(first.stdout), {'id': 'P-01-giris-akisi-ve-sifre', 'dosya': 'plans/P-01-giris-akisi-ve-sifre.html', 'sayfa': None})
        second = json.loads(self.cli('plan', 'yeni', '--title', 'Pazar araştırması', '--kind', 'research').stdout)
        self.assertEqual(second['id'], 'P-02-pazar-arastirmasi')
        software = (self.root / 'plans/P-01-giris-akisi-ve-sifre.html').read_text()
        research = (self.root / 'plans/P-02-pazar-arastirmasi.html').read_text()
        # Türe uymayan bölümler çıkar; şablon işaretleri kalmaz.
        self.assertIn('id="ekranlar"', software)
        self.assertNotIn('id="yontem"', software)
        self.assertIn('id="yontem"', research)
        self.assertNotIn('id="ekranlar"', research)
        for content in (software, research):
            self.assertNotIn('{{', content)
            self.assertNotIn('data-only', content)
        rows = [line for line in (self.root / 'plans/README.md').read_text().splitlines() if line.startswith('| [P-')]
        self.assertEqual([row.split(']')[0][3:] for row in rows], ['P-02-pazar-arastirmasi', 'P-01-giris-akisi-ve-sifre'])
        self.assertNotIn('Henüz plan yok', (self.root / 'plans/README.md').read_text())
        # Planı komut değil proje sahibinin panodaki cevabı onaylar.
        self.assertNotEqual(self.cli('plan', 'durum', 'P-01-giris-akisi-ve-sifre', 'onayli').returncode, 0)
        self.assertNotEqual(self.cli('plan', 'durum', 'P-01-giris-akisi-ve-sifre', 'uygulaniyor').returncode, 0)
        # Doldurulmamış şablon onaya sunulmaz.
        unfilled = self.cli('plan', 'onaya-sun', 'P-01-giris-akisi-ve-sifre')
        self.assertNotEqual(unfilled.returncode, 0)
        self.assertIn('yer tutucu', unfilled.stderr)
        path = self.root / 'plans/P-01-giris-akisi-ve-sifre.html'
        self.fill_plan(path)
        # Çizilemeyen şemalı plan onaya sunulmaz; `plan denetle` nedenini söyler.
        path = self.root / 'plans/P-01-giris-akisi-ve-sifre.html'
        good = path.read_text()
        path.write_text(good.replace('K((Kullanıcı)) --> U1(Giriş yapar)', 'K((Kullanıcı\nikinci satır)) --> U1(Giriş yapar)'))
        broken = self.cli('plan', 'onaya-sun', 'P-01-giris-akisi-ve-sifre')
        self.assertEqual(broken.returncode, 2)
        self.assertIn('çizilemeyen şema', broken.stderr)
        report = self.cli('plan', 'denetle', 'P-01-giris-akisi-ve-sifre')
        self.assertEqual(report.returncode, 1)
        self.assertIn('Düğüm anlaşılamadı', json.loads(report.stdout)['cizilemeyenSema'][0])
        path.write_text(good)
        self.assertEqual(self.cli('plan', 'denetle', 'P-01-giris-akisi-ve-sifre').returncode, 0)
        self.assertEqual(self.cli('plan', 'onaya-sun', 'P-01-giris-akisi-ve-sifre').returncode, 0)
        q = next(q for q in self.store.get_questions()['questions'] if q['id'] == 'P-01')
        self.assertEqual(len(q['ozet']), 32)
        self.assertEqual(self.post([{'id': 'P-01', 'key': q['key'], 'choice': 'Onayla', 'note': ''}])[0], 200)
        # Onay planın içeriğine verilir: günlüğe satır eklemek, soruyu cevaplandı diye işaretlemek, görev kodunu yazmak onayı
        # bozmaz; kapsamı değiştirmek bozar.
        import planlar
        before = planlar.digest(path.read_text())
        path.write_text(path.read_text().replace('Panoda soruldu', 'Cevaplandı').replace('<th>Görev</th><th>Lane</th><th>Bağlı olduğu</th><th>Bitti ölçütü</th></tr></thead><tbody><tr><td></td>', '<th>Görev</th><th>Lane</th><th>Bağlı olduğu</th><th>Bitti ölçütü</th></tr></thead><tbody><tr><td>KT1</td>'))
        self.assertEqual(planlar.digest(path.read_text()), before)
        approved = path.read_text()
        path.write_text(approved.replace('2026-11-18: plan açıldı', 'plan açıldı; LT1 birleşti') if '2026-11-18: plan açıldı' in approved
                        else approved.replace('<h2>Değişiklik günlüğü</h2>', '<h2>Değişiklik günlüğü</h2><p>LT1 birleşti</p>'))
        self.assertEqual(self.cli('plan', 'durum', 'P-01-giris-akisi-ve-sifre', 'uygulaniyor').returncode, 0)
        path.write_text(path.read_text().replace('Giriş e-posta ile yapılır', 'Giriş e-posta ve ödeme bilgisiyle yapılır'))
        changed = self.cli('plan', 'durum', 'P-01-giris-akisi-ve-sifre', 'uygulaniyor')
        self.assertNotEqual(changed.returncode, 0)
        self.assertIn('onaydan sonra değişmiş', changed.stderr)
        path.write_text(path.read_text().replace('Giriş e-posta ve ödeme bilgisiyle yapılır', 'Giriş e-posta ile yapılır'))
        self.assertEqual(self.cli('plan', 'durum', 'P-01-giris-akisi-ve-sifre', 'uygulaniyor').returncode, 0)
        self.assertEqual(self.cli('plan', 'durum', 'P-01-giris-akisi-ve-sifre', 'onayli').returncode, 0)
        self.assertNotEqual(self.cli('plan', 'durum', 'P-09-yok', 'onayli').returncode, 0)
        listed = json.loads(self.request(path='/api/planlar')[2])['plans']
        self.assertEqual([p['id'] for p in listed], ['P-02-pazar-arastirmasi', 'P-01-giris-akisi-ve-sifre'])
        self.assertEqual((listed[1]['title'], listed[1]['status'], listed[1]['kind']), ('Giriş akışı ve şifre', 'onayli', 'software'))
        code, _, body = self.request(path='/api/plan/P-01-giris-akisi-ve-sifre')
        plan = json.loads(body)
        self.assertEqual(code, 200)
        self.assertIn('data-sema="ekran"', plan['html'])
        self.assertNotIn('data-plan', plan['html'])
        self.assertNotIn('<!--', plan['html'])
        for route in ('/planlar', '/plan/P-01-giris-akisi-ve-sifre', '/static/plan.js', '/static/plan.css'):
            self.assertEqual(self.request(path=route)[0], 200, route)
        for route in ('/api/plan/P-09-yok', '/api/plan/..%2f..%2fREADME', '/plan/README'):
            self.assertEqual(self.request(path=route)[0], 404, route)

    def test_plan_exports_as_one_file_that_opens_without_the_board(self):
        self.plan_area()
        plan = json.loads(self.cli('plan', 'yeni', '--title', 'Ödeme <akışı>', '--kind', 'software').stdout)['id']
        path = self.root / 'plans' / (plan + '.html')
        path.write_text(path.read_text().replace('Düz dille üç dört cümle', '</script><script>alert(1)</script> Düz dille'))
        done = json.loads(self.cli('plan', 'disa-aktar', plan).stdout)
        page = Path(done['dosya']).read_text()
        self.assertTrue(done['ac'].startswith('file://'))
        for part in ('window.ROKU_PLAN=', 'data:font/woff2;base64,', 'Yönetici özeti', 'Senin kararın gereken konular', 'data-kartlar', '<body class="tek">'):
            self.assertIn(part, page)
        for part in ('/static/', 'href="/planlar"', 'alert(1)</script>', 'class="plan__pager"'):
            self.assertNotIn(part, page)                     # dışarıya bağlanmaz; plan metni betik olarak çalışamaz
        self.assertEqual(page.count('<script>'), 2)
        self.assertNotEqual(self.cli('plan', 'disa-aktar', 'P-99-yok').returncode, 0)

    def test_plan_body_cannot_run_scripts_on_the_board(self):
        self.plan_area()
        path = self.root / 'plans/P-01-deneme.html'
        path.write_text('<header data-plan data-status="taslak" data-kind="general" data-created="2026-11-16"><h1>Deneme &amp; plan</h1><p>Özet</p></header>'
                        '<section><h2 onclick="alert(1)">Bölüm</h2><script>alert(2)</script><a href="javascript:alert(3)">x</a>'
                        '<iframe src="http://example.com"></iframe><img src="a.png" onerror=alert(4)></section>')
        plan = json.loads(self.request(path='/api/plan/P-01-deneme')[2])
        self.assertEqual((plan['title'], plan['summary']), ('Deneme & plan', 'Özet'))
        for bad in ('script', 'onclick', 'onerror', 'javascript:', 'iframe'):
            self.assertNotIn(bad, plan['html'])
        self.assertIn('<h2>Bölüm</h2>', plan['html'])

    def test_plan_filter_is_an_allow_list(self):
        import planlar
        attacks = ['<img/onerror=window.x=1 src=x>', '<img src="x"onerror=alert(1)>', '<a href="&#106;avascript:alert(1)">x</a>',
                   '<a href="java\tscript:alert(1)">x</a>', '<a href=" JaVaScRiPt:alert(1)">x</a>', '<svg onload=alert(1)><circle/></svg>',
                   '<math><mtext><script>alert(1)</script></mtext></math>', '<iframe srcdoc="<script>1</script>"></iframe>',
                   '<a href="data:text/html,<script>1</script>">d</a>', '<img src="data:image/svg+xml;base64,AAAA">',
                   '<scr<script>ipt>alert(1)</scr</script>ipt>', '<base href="//evil/"><meta http-equiv=refresh content="0;url=x">',
                   '<form action=/api/mesajlar><input name=x><button formaction=x>go</button></form>', '<object data=x></object><embed src=x>',
                   '<p style="position:fixed;inset:0">örtü</p>', '<div id="a b" onpointerenter=x>t</div>', '<a href="vbscript:x">v</a>',
                   '<details ontoggle=alert(1) open>d</details>', '<video src=x onerror=alert(1)></video>', '<a href="//evil.example">x</a>']
        for attack in attacks:
            out = planlar.sanitize(attack).lower()
            self.assertNotRegex(out, r'<(?:script|svg|math|iframe|object|embed|form|input|button|base|meta|video|style)\b', attack)
            self.assertNotRegex(out, r'\son[a-z]+\s*=|style\s*=|script:|data:text|svg\+xml|href="//', attack)
        # Planın kendi kullandığı yapı bozulmaz.
        self.assertEqual(planlar.sanitize('<pre data-sema="akis">A --> B</pre>'), '<pre data-sema="akis">A --&gt; B</pre>')
        self.assertEqual(planlar.sanitize('<table><tr><td colspan="2">x'), '<table><tr><td colspan="2">x</td></tr></table>')
        self.assertEqual(planlar.sanitize('<a href="https://x.y/?a=1&b=2">l</a>'), '<a href="https://x.y/?a=1&amp;b=2" rel="noopener noreferrer">l</a>')
        self.assertEqual(planlar.clean('<img src="gorsel/a.png" alt="a"><img src="/api/durum">'), ('', 2))  # pano proje dosyası sunmaz
        self.assertEqual(planlar.sanitize('<img src="data:image/png;base64,AAAA" alt="a">'), '<img src="data:image/png;base64,AAAA" alt="a">')
        # Panonun kendi id ve sınıfları plana kapalıdır; atılan blok sayılır ve geri kalanı yutmaz sanılmasın diye bildirilir.
        self.assertEqual(planlar.sanitize('<div id="plan-toc" class="btn actionbar uygulanmaz">x</div>'), '<div class="uygulanmaz">x</div>')
        self.assertEqual(planlar.clean('<p>önce</p><form><b>kapanmamış blok ve devamı'), ('<p>önce</p>', 1))
        import time
        started = time.monotonic()
        deep = planlar.sanitize('<b>' * 60000 + 'x' + '</i>' * 60000)
        self.assertLess(time.monotonic() - started, 5)
        self.assertEqual(deep.count('<b>'), planlar.DEPTH)

        template = (Path(izleme.__file__).resolve().parents[2] / 'templates/PLAN.html').read_text(encoding='utf-8')
        cleaned = planlar.sanitize(template)
        self.assertEqual((cleaned.count('<section'), cleaned.count('data-sema='), cleaned.count('<table')), (17, 7, 7))
        self.assertEqual(planlar.sanitize(cleaned), cleaned)

    def test_team_page_shows_people_tasks_lanes_and_only_local_sync_without_live_ids(self):
        sys.path.insert(0, str(Path(izleme.__file__).resolve().parents[1] / 'coordination'))
        import contributions, coordinate, roku_project
        config = read_json(self.root / '.roku/project.json')
        write_json(self.root / '.roku/project.json', dict(config, schemaVersion=2, name='Deneme', syncMode='shared'))
        write_json(self.root / 'contributions/registry.json', {'schemaVersion': 1, 'contributors': []})
        (self.root / 'contributions/people').mkdir()
        (self.root / 'tasks').mkdir()
        write_json(self.root / 'orchestration/policies/models.json', {'managerModels': ['m']})
        self.assertIsNone(json.loads(self.request(path='/api/ekip')[2])['me'])
        self.assertFalse((self.root / '.roku-local').exists())
        for name in ('PROJECT.md', 'STATUS.md'):
            (self.root / name).write_text('x')
        contributions.onboard(self.root, 'ayse', 'Ayşe')
        contributions.onboard(self.root, 'bob', 'Bob')
        roku_project.create_task(self.root, 'Ayşe işi', ['ayse'], 'T1', status='IN_PROGRESS')
        roku_project.create_task(self.root, 'Bob işi', ['bob'], 'T2', status='IN_PROGRESS')
        roku_project.create_task(self.root, 'Sahipsiz', [], 'T3')
        roku_project.create_task(self.root, 'Bitti', ['bob'], 'T4', status='COMPLETED')
        (self.root / 'src').mkdir()
        coordinate.register(self.root, 'yonetici', 'm')
        coordinate.claim(self.root, 'L1', 'yonetici', 'T2', self.root, ['src'])
        live = {'id': str(uuid.uuid4()), 'accountId': str(uuid.uuid4()),
                'workspaces': [{'id': str(uuid.uuid4()), 'name': 'Gizli şirket', 'available': True}]}
        workspace, project_id, category = live['workspaces'][0]['id'], str(uuid.uuid4()), str(uuid.uuid4())
        contributions.bind(self.root, workspace, project_id, [category], live,
                           {'workspaceId': workspace, 'project': {'id': project_id, 'kind': 'PROJECT', 'name': 'Deneme',
                                                                  'summary': contributions.project_marker(self.root)}})
        status, _, raw = self.request(path='/api/ekip')
        team = json.loads(raw)
        self.assertEqual(status, 200)
        for secret in (workspace, project_id, category, live['id'], live['accountId'], 'Gizli şirket'):
            self.assertNotIn(secret, raw)
        self.assertEqual((team['mode'], team['unowned']), ('shared', 1))
        self.assertEqual(team['me'], {'contributor': 'bob', 'connection': 'bagli', 'waiting': 2, 'totals': {'bekliyor': 2}})
        people = {p['id']: p for p in team['people']}
        self.assertEqual([(p['me'], p['open'], p['done']) for p in (people['ayse'], people['bob'])], [(False, 1, 0), (True, 1, 1)])
        self.assertEqual(people['bob']['lanes'][0]['scopes'], ['src'])
        tasks = {t['code']: t for t in team['tasks']}
        self.assertEqual(sorted(tasks), ['T1', 'T2', 'T3'])
        self.assertNotIn('sync', tasks['T1'])
        self.assertEqual(tasks['T2']['sync']['state'], 'bekliyor')
        self.assertEqual(tasks['T2']['lanes'][0]['contributor'], 'bob')
        page = self.request(path='/ekip')
        self.assertEqual(page[0], 200)
        self.assertIn('<h1 class="t-display">Ekip</h1>', page[2])

    def test_git_tree_is_read_straight_from_git_without_any_agent(self):
        self.assertEqual(json.loads(self.request(path='/api/git')[2]), {'repo': False})
        def git(*args, cwd=self.root):
            return subprocess.run(['git', '-C', str(cwd), '-c', 'user.name=Ayşe', '-c', 'user.email=a@example.com', *args],
                                  check=True, capture_output=True, text=True).stdout.strip()
        git('init', '-b', 'main')
        (self.root / '.gitignore').write_text('.roku-local/\nlocks/\n.worktrees/\n')
        empty = json.loads(self.request(path='/api/git')[2])
        self.assertEqual((empty['repo'], empty['commits'], empty['branches']), (True, [], []))
        git('add', '-A'); git('commit', '-m', 'ilk kayıt')
        git('worktree', 'add', '-b', 'lane/giris', str(self.root / '.worktrees/lane-giris'), 'main')
        lane = self.root / '.worktrees/lane-giris'
        (lane / 'giris.txt').write_text('x')
        git('add', '-A', cwd=lane); git('commit', '-m', 'giriş | <b>ekranı</b>', cwd=lane)
        (self.root / 'ana.txt').write_text('y')
        git('add', '-A'); git('commit', '-m', 'ana iş'); git('tag', 'v1')
        git('merge', '--no-ff', '-m', 'birleşim', 'lane/giris')
        git('branch', 'lane/yeni')
        (self.root / 'yarim.txt').write_text('z')
        status, _, raw = self.request(path='/api/git')
        tree = json.loads(raw)
        self.assertEqual((status, tree['head'], tree['base'], tree['changes'], tree['more']), (200, 'main', 'main', 1, False))
        self.assertEqual([c['subject'] for c in tree['commits']], ['birleşim', 'ana iş', 'giriş | <b>ekranı</b>', 'ilk kayıt'])
        merge = tree['commits'][0]
        self.assertEqual(len(merge['parents']), 2)
        self.assertIn({'name': 'main', 'kind': 'head'}, merge['refs'])
        self.assertIn({'name': 'v1', 'kind': 'tag'}, tree['commits'][1]['refs'])
        self.assertEqual(tree['commits'][0]['author'], 'Ayşe')
        branches = {b['name']: b for b in tree['branches']}
        self.assertEqual((branches['lane/giris']['ahead'], branches['lane/giris']['behind'], branches['lane/giris']['worktree']), (0, 2, 'lane-giris'))
        self.assertNotIn('ahead', branches['main'])
        self.assertIsNone(branches['main']['worktree'])
        self.assertEqual(json.loads(self.request(path='/api/git?n=999999')[2])['limit'], 150)
        # Okuma depoyu değiştirmez.
        self.assertEqual(git('status', '--porcelain'), '?? yarim.txt')
        page = self.request(path='/git')
        self.assertEqual(page[0], 200)
        self.assertIn('id="refresh"', page[2])

    def test_project_brain_is_listed_and_read_but_never_leaks_or_writes(self):
        files = {
            'PROJECT.md': '# Amaç\n\nKargo takibini kolaylaştırmak.\n',
            'decisions/README.md': '# Kararlar\n',
            'decisions/S-01-odeme.md': '<!-- roku-record type=decision id=S-01-odeme -->\n# S-01-odeme — Ödeme sağlayıcısı\n\n'
                                       'Tarih: 15 Kasım 2026 · Kaynak: sorular panosu\nDurum: kabul edildi · Görev: G2\n\n'
                                       'Proje sahibinin sözü aynen: “iyzico ile gidelim”\nYerine geçtiği karar: <bağlantı veya yok>\n',
            'decisions/S-02-mobil.md': '# S-02-mobil — Önce mobil\n\nTarih: <tarih> · Kaynak: <sohbet / sorular panosu>\nDurum: öneri · Görev: atanmadı\n',
            'research/README.md': '# Araştırma\n\n| Konu | Soru | Durum |\n|---|---|---|\n| [Ödeme](odeme/README.md) | Hangi sağlayıcı? | Sürüyor |\n',
            'research/odeme/README.md': '# Ödeme sağlayıcıları\n\nÜç sağlayıcı karşılaştırıldı.\n',
            'research/odeme/notlar.md': '# Notlar\n\nGörüşme notu.\n',
            'tasks/T1.md': '<!-- roku-task {"code": "T1"} -->\n# T1 — İş\n\nYöneten: ayse\n',
            'tasks/README.md': '# Görevler\n',
            '.roku-local/gizli.md': '# Gizli\n', '.env.md': '# sır\n', 'node_modules/x/README.md': '# paket\n',
        }
        for relative, content in files.items():
            path = self.root / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding='utf-8')
        outside = self.root.parent / 'disarida.md'
        outside.write_text('# Dışarıda\n')
        self.addCleanup(outside.unlink)
        os.symlink(outside, self.root / 'tasks/baglanti.md')
        before = sorted(p.as_posix() for p in self.root.rglob('*') if 'locks' not in p.parts)
        status, _, raw = self.request(path='/api/beyin')
        brain = json.loads(raw)
        self.assertEqual(status, 200)
        self.assertEqual([(d['code'], d['title'], d['status'], d['date'], d['task'], d['summary']) for d in brain['kararlar']],
                         [('S-02', 'Önce mobil', 'öneri', '', 'atanmadı', ''),
                          ('S-01', 'Ödeme sağlayıcısı', 'kabul edildi', '15 Kasım 2026', 'G2', '“iyzico ile gidelim”')])
        self.assertEqual([(a['topic'], a['path'], a['entry'], a.get('question')) for a in brain['arastirmalar']],
                         [('odeme', 'research/odeme/README.md', True, 'Hangi sağlayıcı?'), ('odeme', 'research/odeme/notlar.md', False, 'Hangi sağlayıcı?')])
        groups = {g['group']: [i['path'] for i in g['items']] for g in brain['belgeler']}
        self.assertEqual(groups, {'Temel belgeler': ['PROJECT.md'], 'Görevler': ['tasks/T1.md']})
        for hidden in ('gizli', 'sır', 'paket', 'Dışarıda', 'baglanti'):
            self.assertNotIn(hidden, raw)
        doc = json.loads(self.request(path='/api/belge?yol=decisions%2FS-01-odeme.md')[2])
        self.assertEqual((doc['title'], doc['decision']['code'], doc['decision']['status']), ('Ödeme sağlayıcısı', 'S-01', 'kabul edildi'))
        self.assertNotIn('roku-record', doc['markdown'])
        self.assertEqual(self.request(path='/api/belge?yol=orchestration%2Fyok.md')[0], 404)
        for bad in ('.roku-local/gizli.md', '../disarida.md', '/etc/hosts', 'tasks/baglanti.md', '.env.md', 'node_modules/x/README.md',
                    '.roku/project.json', 'tasks/../../disarida.md', ''):
            self.assertEqual(self.request(path='/api/belge?yol=' + urllib.parse.quote(bad, safe=''))[0], 404, bad)
        for page in ('/kararlar', '/arastirmalar', '/belgeler', '/belge?yol=PROJECT.md'):
            self.assertEqual(self.request(path=page)[0], 200, page)
        self.assertEqual(self.request(method='POST', path='/api/belge?yol=PROJECT.md', data={})[0], 404)
        self.assertEqual(sorted(p.as_posix() for p in self.root.rglob('*') if 'locks' not in p.parts), before)

    def test_board_keeps_the_same_address_across_restarts(self):
        store = izleme.Store(self.root)
        with socket.socket() as probe:
            probe.bind(('127.0.0.1', 0))
            free = probe.getsockname()[1]
        write_json(store.path('port.json'), {'port': free})
        first = izleme.ensure_server(store)
        self.addCleanup(izleme.stop_server, store)
        self.assertEqual(first, f'http://127.0.0.1:{free}')
        self.assertEqual(izleme.ensure_server(store), first)
        for _ in range(2):
            self.assertTrue(izleme.stop_server(store))
            self.assertEqual(izleme.ensure_server(store), first)
        self.assertEqual(read_json(store.path('port.json')), {'port': free})

    def test_inbox_gathers_what_waits_for_the_owner_and_plan_is_approved_with_one_answer(self):
        self.plan_area()
        self.assertEqual(json.loads(self.request(path='/api/bekleyenler')[2])['total'], 0)
        plan = json.loads(self.cli('plan', 'yeni', '--title', 'Ödeme akışı', '--kind', 'software').stdout)['id']
        self.cli('plan', 'durum', plan, 'onay-bekliyor')
        self.question('Q1', 'Hangi sağlayıcı?')
        self.store.add_question('B1', 'KT1 birleştirilsin mi?', 'Kapı geçti', ['Birleştir', 'Bekle'], 'Birleştir', 'birlesim', 'KT1')
        folder = self.root / 'orchestration/testler'
        folder.mkdir(parents=True)
        now = izleme.now()
        for name, result, command, at in (('a', 'failed', 'pytest a', now), ('b', 'passed', 'pytest b', now),
                                          ('c', 'failed', 'pytest b', '2026-01-01T10:00:00+03:00'), ('d', 'failed', 'pytest eski', '2026-01-01T10:00:00+03:00')):
            write_json(folder / (name + '.json'), {'schema': 1, 'id': name, 'purpose': 'Amaç ' + name, 'command': command, 'result': result,
                                                   'startedAt': at, 'failures': ['test_x']})
        box = json.loads(self.request(path='/api/bekleyenler')[2])
        self.assertEqual([p['id'] for p in box['plans']], [plan])  # onay sorusu açılmamış plan da görünür
        self.assertEqual(sorted(q['id'] for q in box['questions']), ['B1', 'Q1'])
        self.assertNotIn('failedTests', box)  # düşen testi agent düzeltir; proje sahibini beklemez
        self.assertEqual(box['total'], 3)
        self.fill_plan(self.root / 'plans' / (plan + '.html'))
        sent = json.loads(self.cli('plan', 'onaya-sun', plan).stdout)
        self.assertEqual(sent['soru'], 'P-01')
        box = json.loads(self.request(path='/api/bekleyenler')[2])
        self.assertEqual(box['plans'], [])
        ask = next(q for q in box['questions'] if q['id'] == 'P-01')
        shown = json.loads(self.request(path='/api/plan/' + plan)[2])['approval']       # plan sayfası onayı kendisi alabilir
        self.assertEqual((shown['id'], shown['key'], shown['options']), ('P-01', ask['key'], ['Onayla', 'Değişiklik iste']))
        self.assertEqual((ask['kind'], ask['ref'], ask['options']), ('plan', plan, ['Onayla', 'Değişiklik iste']))
        origin = {'Origin': f'http://127.0.0.1:{self.port}'}
        status, _, _ = self.request('POST', '/api/cevaplar', {'answers': [{'id': 'P-01', 'key': ask['key'], 'choice': 'Onayla', 'note': 'devam'}]}, origin)
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(self.request(path='/api/plan/' + plan)[2])['status'], 'onayli')
        self.assertIsNone(json.loads(self.request(path='/api/plan/' + plan)[2])['approval'])
        answer = self.store.answers(new=True)['answers'][-1]
        self.assertEqual((answer['kind'], answer['ref'], answer['choice']), ('plan', plan, 'Onayla'))
        self.assertEqual(self.request(path='/bekleyenler')[0], 200)
        self.assertNotIn('son onaydan beri', ask['context'])
        # Onaydan sonra değişen plan yeniden sunulunca soru neyin değiştiğini söyler.
        path = self.root / 'plans' / (plan + '.html')
        raw = path.read_text()
        cut = raw.index('</section>', raw.index('id="kisitlar"'))
        path.write_text(raw[:cut] + '<p>Yeni kısıt: yalnız kart ile ödeme.</p>' + raw[cut:])
        self.assertEqual(self.cli('plan', 'onaya-sun', plan).returncode, 0)
        again = next(q for q in json.loads(self.request(path='/api/bekleyenler')[2])['questions'] if q['id'] == 'P-01')
        self.assertIn('son onaydan beri değişen bölümler: Varsayımlar ve kısıtlar.', again['context'])

    def test_cost_page_reports_only_what_was_measured(self):
        empty = json.loads(self.request(path='/api/maliyet')[2])
        self.assertEqual((empty['total']['sessions'], empty['tasks']), (0, []))
        rows = [
            {'at': '2026-11-17T10:00:00+00:00', 'event': 'SessionStart', 'session': 'yonetici-1', 'role': 'yönetici', 'provider': 'claude', 'model': 'opus'},
            {'at': '2026-11-17T10:05:00+00:00', 'event': 'Stop', 'session': 'yonetici-1', 'role': 'yönetici', 'tokens': {'input': 100, 'output': 10, 'cacheRead': 1000, 'cacheWrite': 5}},
            {'at': '2026-11-17T10:09:00+00:00', 'event': 'Stop', 'session': 'yonetici-1', 'role': 'yönetici', 'tokens': {'input': 300, 'output': 40, 'cacheRead': 2000, 'cacheWrite': 5}},
            {'at': '2026-11-17T10:02:00+00:00', 'event': 'SessionStart', 'session': 'worker-1', 'role': 'worker', 'provider': 'codex', 'lane': 'lane-k1', 'task': 'K1', 'model': 'gpt'},
            {'at': '2026-11-17T10:04:30+00:00', 'event': 'Stop', 'session': 'worker-1', 'role': 'worker', 'lane': 'lane-k1', 'task': 'K1', 'tokens': None},
            {'at': '2026-11-17T10:06:00+00:00', 'event': 'SubagentStart', 'session': 'yonetici-1', 'role': 'yönetici', 'agent': 'verifier'},
            {'at': '2026-11-17T10:07:00+00:00', 'event': 'SubagentStop', 'session': 'yonetici-1', 'role': 'yönetici', 'agent': 'verifier', 'tokens': {'input': 50, 'output': 5}},
        ]
        path = self.root / '.roku-local/izleme/oturumlar.jsonl'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text('\n'.join(json.dumps(r, ensure_ascii=False) for r in rows) + '\nbozuk satır\n')
        cost = json.loads(self.request(path='/api/maliyet')[2])
        total = cost['total']
        # Döküm birikimlidir: yöneticinin iki duruşundan sonuncusu sayılır; ölçülemeyen oturum toplama girmez.
        self.assertEqual((total['sessions'], total['measured'], total['input'], total['output'], total['cacheRead']), (3, 2, 350, 45, 2000))
        tasks = {g['label']: g for g in cost['tasks']}
        self.assertEqual((tasks['K1']['sessions'], tasks['K1']['seconds'], tasks['K1']['input'], tasks['K1']['measured']), (1, 150, None, 0))
        self.assertEqual((tasks['yönetici']['sessions'], tasks['yönetici']['roles']), (2, {'yönetici': 1, 'verifier': 1}))
        self.assertEqual(self.request(path='/maliyet')[0], 200)
        self.assertEqual(self.request(path='/yonetici?kim=lane-k1&ajan=designer')[0], 200)

    def test_cost_counts_each_subagent_call_under_its_task_and_only_working_time(self):
        def at(minute):
            return f'2026-11-17T10:{minute:02d}:00+00:00'
        base = {'session': 'yonetici-1', 'role': 'yönetici', 'provider': 'claude'}
        rows = [
            dict(base, at=at(0), event='UserPromptSubmit'), dict(base, at=at(2), event='Stop'),
            # Proje sahibi 28 dakika sonra cevap verir; bekleme süreye girmez.
            dict(base, at=at(30), event='UserPromptSubmit'), dict(base, at=at(33), event='Stop', tokens={'input': 9, 'output': 1}),
            dict(base, at=at(3), event='SubagentStart', agent='designer', agentId='a1', task='T1'),
            dict(base, at=at(8), event='SubagentStop', agent='designer', agentId='a1', task='T1', tokens={'input': 100, 'output': 10}),
            dict(base, at=at(40), event='SubagentStart', agent='designer', agentId='a2', task='T2'),
            dict(base, at=at(44), event='SubagentStop', agent='designer', agentId='a2', task='T2', tokens={'input': 200, 'output': 20}),
            dict(base, at=at(50), event='SubagentStart', agent='verifier', agentId='a3'),
        ]
        path = self.root / '.roku-local/izleme/oturumlar.jsonl'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text('\n'.join(json.dumps(r, ensure_ascii=False) for r in rows) + '\n')
        cost = json.loads(self.request(path='/api/maliyet')[2])
        tasks = {g['label']: g for g in cost['tasks']}
        self.assertEqual((tasks['T1']['seconds'], tasks['T1']['input'], tasks['T1']['roles']), (300, 100, {'designer': 1}))
        self.assertEqual((tasks['T2']['seconds'], tasks['T2']['input']), (240, 200))
        # Görevi bilinmeyen çağrı yönetici satırında kalır; yöneticinin süresi iki çalışma aralığının toplamıdır.
        self.assertEqual((tasks['yönetici']['sessions'], tasks['yönetici']['seconds'], tasks['yönetici']['input']), (2, 300, 9))
        self.assertTrue(next(s for s in cost['sessions'] if s['agent'] == 'verifier')['running'])
        # Görevi olan bir satır ana oturuma yazılmış olsa bile (alt agent duruşu profilsiz geldiğinde) yönetici o göreve taşınmaz.
        with path.open('a') as stream:
            stream.write(json.dumps(dict(base, at=at(55), event='SubagentStop', task='T2'), ensure_ascii=False) + '\n')
        tasks = {g['label']: g for g in json.loads(self.request(path='/api/maliyet')[2])['tasks']}
        self.assertEqual(tasks['yönetici']['roles'].get('yönetici'), 1)

    def test_preview_serves_the_newest_tree_from_a_separate_origin(self):
        self.assertFalse(json.loads(self.request(path='/api/onizleme')[2])['configured'])
        self.assertEqual(self.request(path='/onizleme')[0], 200)
        preview = self.server.preview
        threading.Thread(target=preview.serve_forever, kwargs={'poll_interval': .01}, daemon=True).start()
        self.addCleanup(preview.shutdown)

        def fetch(path, host=None):
            conn = http.client.HTTPConnection('127.0.0.1', preview.server_port, timeout=5)
            try:
                conn.request('GET', path, headers={'Host': host} if host else {})
                response = conn.getresponse()
                return response.status, response.getheader('Content-Type'), response.read().decode()
            finally:
                conn.close()

        site, lane = self.root / 'apps/site', self.root / '.worktrees/lane-ui/apps/site'
        for folder, text in ((site, 'ana'), (lane, 'lane')):
            folder.mkdir(parents=True)
            (folder / 'index.html').write_text(f'<p>{text}</p>')
        (site / 'site.css').write_text('p{}')
        (site / 'gizli.key').write_text('x')
        (self.root / 'sir.txt').write_text('dışarıda')
        past = time.time() - 600
        for path in site.iterdir():
            os.utime(path, (past, past))
        self.assertEqual(fetch('/')[0], 404)  # kaynak tanımlanmadan hiçbir şey sunulmaz
        for bad in ('../apps', '/etc', '.roku', 'apps/yok'):
            self.assertEqual(self.cli('onizleme', '--dir', bad).returncode, 2)
        self.assertEqual(self.cli('onizleme', '--url', 'http://example.com:80').returncode, 2)
        self.assertEqual(self.cli('onizleme', '--dir', 'apps/site').returncode, 0)
        data = json.loads(self.request(path='/api/onizleme')[2])
        self.assertEqual((data['kind'], data['newest'], [t['name'] for t in data['trees']]), ('dir', 'lane-ui', ['ana', 'lane-ui']))
        self.assertEqual(data['base'], f'http://127.0.0.1:{preview.server_port}')
        self.assertNotEqual(preview.server_port, self.port)
        self.assertIn('lane', fetch('/')[2])  # önek yoksa en son değişen ağaç
        self.assertIn('ana', fetch('/@ana/')[2])
        self.assertEqual(fetch('/@ana/site.css')[:2], (200, 'text/css; charset=utf-8'))
        for path in ('/@ana/gizli.key', '/@ana/../../sir.txt', '/@ana/%2e%2e/%2e%2e/sir.txt', '/@yok/', '/@ana/.env'):
            self.assertEqual(fetch(path)[0], 404, path)
        self.assertEqual(fetch('/', host='evil.example')[0], 404)
        # Önizleme adresinden panoya cevap gönderilemez: kaynak başka sayılır.
        self.question()
        origin = {'Origin': f'http://127.0.0.1:{preview.server_port}'}
        self.assertEqual(self.post([self.answer()], headers=origin)[0], 403)
        self.assertEqual(self.cli('onizleme', '--url', 'http://localhost:3000/').returncode, 0)
        data = json.loads(self.request(path='/api/onizleme')[2])
        self.assertEqual((data['configured'], data['kind'], data['url']), (True, 'url', 'http://localhost:3000/'))
        self.assertEqual(self.cli('onizleme', '--kapat').returncode, 0)
        self.assertFalse(json.loads(self.request(path='/api/onizleme')[2])['configured'])

    def test_progress_is_derived_from_records_for_open_plans_and_active_tasks(self):
        import sqlite3
        root = self.root
        for folder in ('tasks', 'plans', 'orchestration/briefs', 'orchestration/runs', 'orchestration/integration'):
            (root / folder).mkdir(parents=True)

        def task(code, status):
            meta = json.dumps({'code': code, 'title': 'Görev ' + code, 'status': status, 'managedBy': ['a'], 'priority': 1})
            (root / f'tasks/{code}.md').write_text(f'<!-- roku-task {meta} -->\n')

        (root / 'plans/P-01-site.html').write_text(
            '<header data-plan data-status="uygulaniyor" data-kind="software" data-created="2026-11-18"><h1>Site</h1></header>'
            '<table><thead><tr><th>Lane</th><th>Kapsam</th></tr></thead><tbody><tr><td>ts1</td><td>a</td></tr>'
            '<tr><td>ts2</td><td>b</td></tr><tr><td>ts3</td><td>c</td></tr><tr><td></td><td></td></tr></tbody></table>')
        state = Path(os.environ['ROKU_PROJECT_STATE_DIR']) / read_json(root / '.roku/project.json')['localProjectId']
        state.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(state / 'coordination.sqlite3')
        db.execute('CREATE TABLE lanes(id TEXT, manager TEXT, task TEXT, workspace TEXT, scopes TEXT, state TEXT, plan TEXT)')
        for lane, code, lane_state in (('lane-ts1', 'TS1', 'released'), ('lane-ts2', 'TS2', 'active')):
            db.execute('INSERT INTO lanes VALUES(?,?,?,?,?,?,?)', (lane, 'm', code, str(root / '.worktrees' / lane), '[]', lane_state, 'P-01-site'))
        db.commit(); db.close()
        task('TS1', 'COMPLETED'); task('TS2', 'IN_PROGRESS'); task('K9', 'IN_PROGRESS')
        get = lambda: json.loads(self.request(path='/api/ilerleme')[2])
        plan = get()['plans'][0]
        # Üç lane'den biri birleşti; ikincisi yalnız ayrılmış (2/6): (1 + 2/6) / 3 = %44.
        self.assertEqual((plan['total'], plan['done'], plan['percent'], plan['label']), (3, 1, 44, 'TS2: Çalışılıyor'))
        tasks = {t['code']: t for t in get()['tasks']}
        self.assertEqual((tasks['K9']['step'], tasks['K9']['label']), (0, 'Brief bekleniyor'))
        (root / 'orchestration/briefs/K9.md').write_text('x')
        self.assertEqual(get()['tasks'][0]['code'] and {t['code']: t['step'] for t in get()['tasks']}['K9'], 1)
        # Worker'ın beyanı, teslim raporu, kabul kaydı ve birleşim sorusu çubuğu sırayla ilerletir.
        self.store.set_worker('w', 'TS2', 'm', 'high', 3, 'bekliyor', 'teslim')
        self.assertEqual(get()['plans'][0]['current']['step'], 3)
        (root / 'orchestration/integration/TS2.md').write_text('x')
        self.assertEqual(get()['plans'][0]['current']['label'], 'Kapıda')
        self.store.add_question('B-TS2', 'TS2 birleştirilsin mi?', '', ['Birleştir', 'Bekle'], 'Birleştir', 'birlesim', 'TS2')
        self.assertEqual((get()['plans'][0]['current']['step'], get()['plans'][0]['percent']), (5, 61))
        task('TS2', 'COMPLETED')
        plan = get()['plans'][0]
        self.assertEqual((plan['done'], plan['percent'], plan['label']), (2, 67, 'Sıradaki lane bekleniyor'))
        # Kapanan plan ve biten görev listeden düşer.
        (root / 'plans/P-01-site.html').write_text((root / 'plans/P-01-site.html').read_text().replace('uygulaniyor', 'tamamlandi'))
        self.assertEqual((get()['plans'], [t['code'] for t in get()['tasks']]), ([], ['K9']))

    def test_screenshots_are_shown_only_when_put_on_the_board_and_old_ones_are_dropped(self):
        self.assertEqual(json.loads(self.request(path='/api/goruntuler')[2]), {'images': []})
        png = self.root / 'ekran.png'
        png.write_bytes(b'\x89PNG\r\n\x1a\n' + b'0' * 64)
        (self.root / 'sahte.png').write_text('<script>alert(1)</script>')
        self.assertEqual(self.cli('goruntu', 'ekle', '--dosya', str(self.root / 'sahte.png'), '--baslik', 'x').returncode, 2)
        self.assertEqual(self.cli('goruntu', 'ekle', '--dosya', str(self.root / 'yok.png'), '--baslik', 'x').returncode, 2)
        done = self.cli('goruntu', 'ekle', '--dosya', str(png), '--baslik', 'Giriş ekranı', '--not', '390 genişlik')
        self.assertEqual(done.returncode, 0)
        identifier = json.loads(done.stdout)['id']
        rows = json.loads(self.request(path='/api/goruntuler')[2])['images']
        self.assertEqual([(r['title'], r['note'], r['type']) for r in rows], [('Giriş ekranı', '390 genişlik', 'png')])
        status, headers, _ = self.request(path='/goruntu/' + identifier)
        self.assertEqual((status, headers['Content-Type'], headers['X-Content-Type-Options']), (200, 'image/png', 'nosniff'))
        self.assertEqual(self.request(path='/goruntu/' + '0' * 32)[0], 404)
        self.assertEqual(self.request(path='/goruntu/../uzak.json')[0], 404)
        self.assertTrue(png.is_file())  # kaynak dosyaya dokunulmaz
        for n in range(izleme.IMAGE_KEEP):
            self.store.add_image(png, f'görüntü {n}')
        rows = self.store.images()
        self.assertEqual((len(rows), rows[0]['title']), (izleme.IMAGE_KEEP, 'görüntü 0'))
        self.assertEqual(len(list(self.store.path('goruntuler').iterdir())), izleme.IMAGE_KEEP)
        self.assertEqual(self.request(path='/goruntu/' + identifier)[0], 404)
        self.assertEqual(self.cli('goruntu', 'sil', '--id', rows[0]['id']).returncode, 0)
        self.assertEqual(len(self.store.images()), izleme.IMAGE_KEEP - 1)

    def test_startup_services_point_at_this_project_and_its_fixed_port(self):
        from scripts.izleme import servis
        write_json(self.store.path('port.json'), {'port': 4777})
        units = dict(servis.units(self.store))
        self.assertEqual(len(units), 2)
        board = next(v for k, v in units.items() if k.startswith('roku-pano-'))
        self.assertIn(f'--root "{self.root}" serve --port 4777', board)
        self.assertIn('Environment="PATH=', board)
        self.assertIn('Restart=on-failure', board)
        self.assertIn(' bekci', next(v for k, v in units.items() if k.startswith('roku-bekci-')))
        self.assertEqual(len(servis.units(self.store, keeper=False)), 1)
        text = self.cli('servis', '--tur', 'wsl').stdout
        for part in ('systemctl --user enable --now', 'enable-linger', 'systemd=true', 'schtasks'):
            self.assertIn(part, text)

    def test_status_tells_whether_an_agent_is_working(self):
        data = json.loads(self.request()[2])
        self.assertEqual((data['lastMoveAgo'], data['keeper']), (None, False))
        from datetime import datetime, timezone
        write_json(self.store.path('hareketler.json'), {'seq': 1, 'items': [{'seq': 1, 'at': datetime.now(timezone.utc).isoformat(), 'who': 'yönetici', 'kind': 'arac', 'label': 'Bash', 'text': 'ls'}]})
        self.assertLessEqual(json.loads(self.request()[2])['lastMoveAgo'], 5)

    def test_diagnostic_test_runs_are_recorded_but_do_not_wait_for_the_owner(self):
        import test_kaydi
        fail = [sys.executable, '-c', 'import sys; sys.exit(1)']
        with patch('sys.stdout'), patch('sys.stderr'):
            test_kaydi.run(self.root, 'Sayfa yokken sözleşme testleri kırmızı', fail, diagnostic=True)
        self.assertEqual([r.get('diagnostic') for r in json.loads(self.request(path='/api/testler')[2])['records']], [True])
        with patch('sys.stdout'), patch('sys.stderr'):
            test_kaydi.run(self.root, 'Kapı: bütün testler geçiyor', fail)
        self.assertEqual(json.loads(self.request(path='/api/bekleyenler')[2])['total'], 0)  # düşen test Testler sayfasındadır, bekleyenlerde değil
        self.assertEqual(len(json.loads(self.request(path='/api/testler')[2])['records']), 2)

    def test_open_ports_are_listed_with_their_descriptions(self):
        from scripts.izleme import onizleme
        ports = lambda: {p['port']: p for p in json.loads(self.request(path='/api/onizleme')[2])['ports']}
        self.assertEqual([(p['name'], p['source'], p['open']) for p in ports().values() if p['port'] == self.port], [('Pano', 'pano', True)])
        # Kayıtlı kapı açıklamasıyla görünür; dinleyen yoksa "kapalı" görünür.
        listener = socket.socket()
        listener.bind(('127.0.0.1', 0))
        listener.listen()
        self.addCleanup(listener.close)
        port = listener.getsockname()[1]
        self.assertEqual(self.cli('kapi', 'ekle', '--port', str(port), '--ad', 'Web', '--aciklama', 'Next.js geliştirme sunucusu', '--agac', 'lane-ui').returncode, 0)
        self.assertEqual(self.cli('kapi', 'ekle', '--port', '80', '--ad', 'x').returncode, 2)
        row = ports()[port]
        self.assertEqual((row['name'], row['note'], row['tree'], row['source'], row['open'], row['url']),
                         ('Web', 'Next.js geliştirme sunucusu', 'lane-ui', 'kayitli', True, f'http://127.0.0.1:{port}/'))
        listener.close()
        self.assertFalse(ports()[port]['open'])
        self.assertEqual(self.cli('kapi', 'sil', '--port', str(port)).returncode, 0)
        self.assertNotIn(port, ports())
        self.assertEqual(self.cli('kapi', 'sil', '--port', str(port)).returncode, 2)
        # Kendiliğinden bulma: yalnız çalışma klasörü bu projede olan süreçler; ağaç adıyla.
        lsof = {('-iTCP',): 'p11\nn*:3000\np22\nn127.0.0.1:4000\np33\nn[::1]:5000\n',
                ('-d',): f'p11\nfcwd\nn{self.root}/.worktrees/lane-ui/apps/web\np22\nfcwd\nn/baska/proje\np33\nfcwd\nn{self.root}\n'}

        def fake(command, **_):
            key = ('-iTCP',) if '-iTCP' in command else ('-d',)
            self.assertNotIn('-Fc', ' '.join(command))  # komut adı ve argüman okunmaz
            return subprocess.CompletedProcess(command, 0, lsof[key], '')

        onizleme._detected.clear()
        with patch.object(onizleme.subprocess, 'run', fake):
            self.assertEqual(onizleme.detect(self.root), {3000: 'lane-ui', 5000: 'ana'})
            onizleme.declare(self.store.folder, 3000, 'Web', 'Ana uygulama')
            rows = {p['port']: p for p in onizleme.ports(self.root, self.store.folder, self.port)}
        self.assertEqual((rows[3000]['source'], rows[3000]['tree'], rows[3000]['open']), ('kayitli', 'lane-ui', True))
        self.assertEqual((rows[5000]['source'], rows[5000]['name']), ('bulundu', 'Adsız kapı'))
        self.assertNotIn(4000, rows)
        onizleme._detected.clear()

    def remote(self, host='pano.ornek.com', preview='onizleme.ornek.com', password='cok-gizli-bir-sifre'):
        from scripts.izleme import uzak
        uzak.setup(self.store.folder, host, preview)
        uzak.set_password(self.store.folder, password)
        return uzak

    def test_remote_access_is_off_until_configured_and_then_needs_a_login(self):
        via = {'Host': 'pano.ornek.com', 'Cf-Ray': 'x'}
        # Ayar yokken tünelden gelen hiçbir istek kabul edilmez; yerel adres taklidi de işe yaramaz.
        self.assertEqual(self.request(path='/', headers=via)[0], 421)
        self.assertEqual(self.request(path='/api/durum', headers={'Cf-Connecting-Ip': '1.2.3.4'})[0], 421)
        self.assertEqual(self.cli('uzak', 'sifre').returncode, 2)  # şifreyi agent belirleyemez: terminal ister
        self.assertEqual(self.cli('uzak', 'kur', '--host', 'pano.ornek.com', '--onizleme-host', 'pano.ornek.com').returncode, 2)
        uzak = self.remote()
        self.assertEqual(self.request(path='/api/durum')[0], 200)  # yerel kullanım değişmez
        status, headers, _ = self.request(path='/', headers=via)
        self.assertEqual((status, headers['Location']), (302, '/giris'))
        self.assertEqual(self.request(path='/api/durum', headers=via)[0], 401)
        self.assertEqual(self.request(path='/giris', headers=via)[0], 200)
        self.assertEqual(self.request(path='/static/pano.css', headers=via)[0], 200)
        self.assertEqual(self.request(path='/api/durum', headers={'Host': 'baska.ornek.com'})[0], 421)
        self.assertEqual(self.request(path='/api/durum', headers={'Cf-Ray': 'x'})[0], 421)  # tünel Host'u yerele çevirse de
        origin = dict(via, Origin='https://pano.ornek.com')
        self.assertEqual(self.request('POST', '/api/giris', {'password': 'cok-gizli-bir-sifre'}, via)[0], 403)  # Origin yok
        self.assertEqual(self.request('POST', '/api/giris', {'password': 'yanlis'}, origin)[0], 401)
        status, headers, _ = self.request('POST', '/api/giris', {'password': 'cok-gizli-bir-sifre'}, origin)
        self.assertEqual(status, 200)
        cookie = headers['Set-Cookie']
        for flag in ('HttpOnly', 'Secure', 'SameSite=Strict'):
            self.assertIn(flag, cookie)
        signed = dict(origin, Cookie=cookie.split(';')[0])
        self.assertEqual(self.request(path='/api/durum', headers=signed)[0], 200)
        self.assertEqual(json.loads(self.request(path='/api/oturum', headers=signed)[2]), {'uzak': True, 'kilit': 'acik'})
        self.assertNotIn('cok-gizli', self.store.path('uzak.json').read_text())
        # Uzaktan yazılan mesaj kuyruğa düşer; başka kaynaktan gelen yazma reddedilir.
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'durum ne?'}, dict(signed, Origin='https://kotu.ornek.com'))[0], 403)
        status, _, body = self.request('POST', '/api/mesajlar', {'text': 'durum ne?'}, signed)
        self.assertEqual((status, json.loads(body)['keeper']), (200, False))
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'x' * 9000}, signed)[0], 400)
        view = json.loads(self.request(path='/api/mesajlar', headers=signed)[2])
        self.assertEqual([(m['text'], m['status']) for m in view['messages']], [('durum ne?', 'bekliyor')])
        self.assertEqual(self.request('POST', '/api/cikis', {}, signed)[0], 200)
        self.assertEqual(self.request(path='/api/durum', headers=signed)[0], 401)
        # Yanlış denemeler o istemciyi katlanarak bekletir; başkası proje sahibini kilitleyemez.
        attacker, owner = dict(origin, **{'Cf-Connecting-Ip': '6.6.6.6'}), dict(origin, **{'Cf-Connecting-Ip': '1.1.1.1'})
        for _ in range(uzak.FREE_ATTEMPTS):
            self.request('POST', '/api/giris', {'password': 'yanlis'}, attacker)
        self.assertEqual(self.request('POST', '/api/giris', {'password': 'cok-gizli-bir-sifre'}, attacker)[0], 429)
        self.assertEqual(self.request('POST', '/api/giris', {'password': 'cok-gizli-bir-sifre'}, owner)[0], 200)
        # Korumayı gevşeten komut terminal ister: agent'ın elinde çalışmaz.
        self.assertNotEqual(self.cli('uzak', 'kilit-ac').returncode, 0)
        uzak.unlock(self.store.folder)
        self.assertEqual(self.request('POST', '/api/giris', {'password': 'cok-gizli-bir-sifre'}, attacker)[0], 200)
        # Aynı anda gelen yanlış denemeler sayaçtan kaçamaz ve sunucuyu düşürmez.
        with ThreadPoolExecutor(12) as pool:
            codes = list(pool.map(lambda _: self.request('POST', '/api/giris', {'password': 'yanlis'}, attacker)[0], range(24)))
        self.assertEqual(set(codes) - {401, 429}, set())
        self.assertEqual(codes.count(401), uzak.FREE_ATTEMPTS - 1)  # beşinci yanlış denemede bekleme başlar
        # Bozuk kayıt dosyası panoyu düşürmez.
        self.store.path('mesajlar.json').write_text('{bozuk')
        self.assertEqual(self.request(path='/api/mesajlar')[0], 200)
        # Pano yeniden başladıysa açık uzak oturum çerezinden geri kurulur; çerezsiz istek giriş ister.
        again = self.request('POST', '/api/giris', {'password': 'cok-gizli-bir-sifre'}, origin)
        session = dict(origin, Cookie=again[1]['Set-Cookie'].split(';')[0])
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'durum?'}, session)[0], 200)
        self.server.store.sign_key = None
        uzak._sessions.clear()
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'durum?'}, origin)[0], 401)
        self.assertEqual(self.request(path='/api/durum', headers=session)[0], 200)
        self.assertEqual(self.request('POST', '/api/mesajlar', {'text': 'durum?'}, session)[0], 200)
        denied = self.cli('uzak', 'kapat')
        self.assertNotEqual(denied.returncode, 0)
        self.assertIn('kendi terminalinde', denied.stderr)
        self.assertTrue(uzak.load(self.store.folder).get('password'))
        uzak.disable(self.store.folder)
        self.assertEqual(self.request(path='/giris', headers=via)[0], 421)

    def test_remote_preview_opens_only_through_a_pass_from_the_board(self):
        uzak = self.remote()
        preview = self.server.preview
        threading.Thread(target=preview.serve_forever, kwargs={'poll_interval': .01}, daemon=True).start()
        self.addCleanup(preview.shutdown)
        site = self.root / 'apps/site'
        site.mkdir(parents=True)
        (site / 'index.html').write_text('<p>site</p>')
        self.assertEqual(self.cli('onizleme', '--dir', 'apps/site').returncode, 0)

        def fetch(path, headers):
            conn = http.client.HTTPConnection('127.0.0.1', preview.server_port, timeout=5)
            try:
                conn.request('GET', path, headers=headers)
                response = conn.getresponse()
                return response.status, dict(response.getheaders()), response.read().decode()
            finally:
                conn.close()

        via = {'Host': 'onizleme.ornek.com', 'Cf-Ray': 'x'}
        self.assertEqual(fetch('/', via)[0], 403)
        self.assertEqual(fetch('/', {'Host': 'pano.ornek.com', 'Cf-Ray': 'x'})[0], 404)
        self.assertEqual(fetch('/__gir?k=sahte&to=/', via)[0], 403)
        token = uzak.login(self.store.folder, 'cok-gizli-bir-sifre')
        board = {'Host': 'pano.ornek.com', 'Cf-Ray': 'x', 'Cookie': f'{uzak.COOKIE}={token}'}
        data = json.loads(self.request(path='/api/onizleme', headers=board)[2])
        self.assertEqual((data['remote'], data['base']), (True, 'https://onizleme.ornek.com'))
        for bad in ('//kotu.ornek.com', '/%5Ckotu.ornek.com', '/x%0d%0aSet-Cookie:%20a=b', 'https://kotu.ornek.com'):
            self.assertEqual(fetch('/__gir?k=' + data['key'] + '&to=' + bad, via)[0], 403, bad)
        status, headers, _ = fetch('/__gir?k=' + data['key'] + '&to=/', via)
        self.assertEqual((status, headers['Location']), (302, '/'))
        self.assertIn('site', fetch('/', dict(via, Cookie=headers['Set-Cookie'].split(';')[0]))[2])
        self.assertIn('site', fetch('/', {})[2])  # yerelde geçiş gerekmez
        # Şifre değişince eski önizleme geçişi de düşer.
        old = dict(via, Cookie=headers['Set-Cookie'].split(';')[0])
        uzak.set_password(self.store.folder, 'yepyeni-bir-sifre-2')
        self.assertEqual(fetch('/', old)[0], 403)

    def test_keeper_passes_messages_to_the_manager_in_one_session_and_never_reruns_a_cut_one(self):
        from scripts.izleme import bekci
        calls = []

        def runner(root, message, model, session, limit=None):
            calls.append((message, model, session))
            if session == 'bozuk':
                return False, 'oturum yok', session, None, True   # tur hiç başlamadı
            if message == 'yarıda kesilen':
                return False, 'API hatası', session, None, False  # tur başladı, yarıda kesildi
            return True, 'cevap: ' + message, 'oturum-1', 0.5, False

        self.assertFalse(bekci.process(self.store, 'opus', runner))
        self.store.add_message('ilk iş')
        self.store.add_message('ikinci iş')
        self.assertTrue(bekci.process(self.store, 'opus', runner))
        self.assertTrue(bekci.process(self.store, 'opus', runner))
        self.assertEqual(calls, [('ilk iş', 'opus', None), ('ikinci iş', 'opus', 'oturum-1')])
        rows = self.store.messages()
        self.assertEqual([(r['status'], r['reply'], r['cost']) for r in rows], [('bitti', 'cevap: ilk iş', 0.5), ('bitti', 'cevap: ikinci iş', 0.5)])
        # Başlayıp yarıda kesilen tur yeniden çalıştırılmaz: yarım iş iki kez yapılmaz.
        self.store.add_message('yarıda kesilen')
        before = len(calls)
        bekci.process(self.store, 'opus', runner)
        self.assertEqual((len(calls) - before, self.store.messages()[-1]['status']), (1, 'hata'))
        # Eski oturum hiç açılamıyorsa bir kez yeni oturumla denenir.
        self.store.path('bekci-oturum.json').write_text(json.dumps({'session': 'bozuk'}))
        self.store.add_message('üçüncü')
        bekci.process(self.store, None, runner)
        self.assertEqual(calls[-2:], [('üçüncü', None, 'bozuk'), ('üçüncü', None, None)])
        self.assertEqual(self.store.messages()[-1]['status'], 'bitti')
        # İşlenirken kesilen mesaj yeniden çalıştırılmaz; hata olarak işaretlenir.
        self.store.add_message('yarım')
        self.store.claim_message()
        before = len(calls)
        bekci.main(self.store, 'opus', once=True, runner=runner)
        self.assertEqual((len(calls), self.store.messages()[-1]['status']), (before, 'hata'))
        self.assertFalse(self.store.path('bekci.json').exists())
        # Mesaj komut satırına değil standart girdiye verilir.
        import inspect
        self.assertIn('input=PREFACE + message', inspect.getsource(bekci.run_claude))

    def test_keeper_leaves_the_message_to_a_manager_turn_at_the_desk_and_follows_the_board(self):
        from scripts.izleme import bekci
        calls = []
        runner = lambda root, message, model, session, limit=None: (calls.append(message) or (True, 'tamam', 's-1', None, False))
        turn = self.store.path('nabiz') / 'yonetici-tur'
        turn.parent.mkdir(parents=True, exist_ok=True)
        turn.write_text('m')
        self.store.add_message('durum ne')
        self.assertTrue(self.store.message_view()['managerBusy'])
        self.assertFalse(bekci.process(self.store, 'opus', runner))   # tur sürüyor: mesaj o oturuma hook ile gider
        self.assertEqual((calls, self.store.messages()[0]['status']), ([], 'bekliyor'))
        old = time.time() - izleme.TURN_FRESH - 5
        os.utime(turn, (old, old))                                     # iz bayat: tur kesilmiş, bekçi devralır
        self.assertTrue(bekci.process(self.store, 'opus', runner))
        self.assertEqual(calls, ['durum ne'])
        # Panoyla başlayan bekçi pano kapalı kalınca çıkar; yönetici en son hangi modelle çalıştıysa onu kullanır.
        write_json(self.store.path('kimlikler.json'), {'yönetici': {'model': 'claude-fable-5-2', 'effort': 'medium'}})
        self.assertEqual(bekci.seen_manager(self.store), ('claude-fable-5-2', 'medium'))
        with patch.object(bekci, 'PANO_GRACE', 0), patch.object(bekci.time, 'sleep', lambda *_: None):
            bekci.main(self.store, 'opus', runner=runner, alive=lambda: False)
        self.assertFalse(self.store.path('bekci.json').exists())
        with patch.object(bekci.shutil, 'which', lambda _: None):
            self.assertFalse(izleme.ensure_keeper(self.store))         # `claude` yoksa pano bekçi başlatmaz

    def test_the_desk_manager_listening_to_the_board_takes_the_message_instead_of_the_keeper(self):
        from scripts.izleme import bekci
        calls = []
        runner = lambda root, message, model, session, limit=None: (calls.append(message) or (True, 'tamam', 's-1', None, False))
        self.assertFalse(self.store.listening())
        self.assertEqual(self.store.wait_answers(0.05, interval=.01, messages=True)['yeni'], 0)   # sessiz: süre dolunca çıkar
        self.assertTrue(self.store.listening())            # az önce dinliyordu: bekçi araya girmez
        self.store.add_message('durum ne')
        self.assertFalse(bekci.process(self.store, 'opus', runner))
        self.assertEqual((calls, self.store.messages()[0]['status']), ([], 'bekliyor'))
        got = self.store.wait_answers(5, interval=.01, messages=True)   # dinleyici mesajı alır ve çıkar
        self.assertEqual([m['text'] for m in got['mesajlar']], ['durum ne'])
        self.assertIn('izleme.py dinle', got['talimat'])
        self.assertEqual(self.store.messages()[0]['status'], 'iletildi')
        self.assertFalse(self.store.listening(fresh=-1))
        # Masadaki oturum kapandı: iz eskiyince mesajı yedek olarak bekçi alır.
        old = time.time() - izleme.LISTEN_GRACE - 5
        write_json(self.store.path('dinleyici.json'), {'pid': 1, 'at': old})
        self.store.add_message('ikinci')
        self.assertTrue(bekci.process(self.store, 'opus', runner))
        self.assertEqual(calls, ['ikinci'])
        # Bekçinin açtığı turda dinleme başlamaz: o tur arka plan işi bitene kadar kapanmaz.
        with patch.dict(os.environ, {'ROKU_BEKCI': '1'}), patch('sys.stderr', new_callable=io.StringIO), self.assertRaises(SystemExit):
            izleme.main(['--root', str(self.root), 'dinle', '--sure', '0.01'])

    def test_finished_tasks_and_plans_are_listed_apart_from_waiting_work(self):
        self.task_file('G7', 'DONE')
        self.task_file('G8', 'IN_PROGRESS')
        box = self.store.inbox()
        self.assertEqual(box['total'], 0)                  # biten iş proje sahibini beklemez
        self.assertEqual(box['done']['tasks'], [{'code': 'G7', 'title': 'Görev G7'}])

    def test_keeper_runs_the_real_command_line_against_a_stand_in(self):
        """Sahte bir `claude` ikilisiyle: mesaj komut satırına değil standart girdiye gider, oturum sürdürülür."""
        from scripts.izleme import bekci
        fake = Path(self.tmp.name) / 'bin'
        fake.mkdir()
        log = Path(self.tmp.name) / 'cagrilar.jsonl'
        (fake / 'claude').write_text(
            f'#!{sys.executable}\nimport json, os, sys\n'
            f'open({str(log)!r}, "a").write(json.dumps({{"argv": sys.argv[1:], "stdin": sys.stdin.read(), '
            '"bg": os.environ.get("CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS")}) + "\\n")\n'
            'if "--resume" in sys.argv and sys.argv[sys.argv.index("--resume") + 1] == "yok":\n    sys.stderr.write("No conversation found"); sys.exit(1)\n'
            'print(json.dumps({"result": "tamam", "session_id": "s-1", "is_error": False, "total_cost_usd": 0.5}))\n')
        (fake / 'claude').chmod(0o755)
        with patch.dict(os.environ, {'PATH': f'{fake}{os.pathsep}{os.environ["PATH"]}'}):
            first = bekci.run_claude(self.root, 'gizli-olmayan mesaj', 'claude-opus-5-5', None, 60, 'high')
            second = bekci.run_claude(self.root, 'ikinci', None, 's-1', 60)
            missing = bekci.run_claude(self.root, 'üçüncü', None, 'yok', 60)
        self.assertEqual(first, (True, 'tamam', 's-1', 0.5, False))
        self.assertEqual(second[:3], (True, 'tamam', 's-1'))
        self.assertEqual((missing[0], missing[4]), (False, True))     # oturum hiç açılamadı: bir kez yeni oturumla denenebilir
        calls = [json.loads(line) for line in log.read_text().splitlines()]
        self.assertEqual(calls[0]['argv'], ['-p', '--output-format', 'json', '--permission-mode', 'bypassPermissions',
                                            '--model', 'claude-opus-5-5', '--effort', 'high'])
        self.assertEqual(calls[1]['argv'][-2:], ['--resume', 's-1'])
        self.assertTrue(all('mesaj' not in ' '.join(c['argv']) and c['bg'] == '0' for c in calls))
        self.assertTrue(calls[0]['stdin'].endswith('gizli-olmayan mesaj') and calls[0]['stdin'].startswith('(Bu mesaj proje sahibinden'))

    def test_event_and_paths_cli(self):
        self.assertEqual(self.cli('olay', 'Test olayı').returncode, 0)
        self.assertEqual(json.loads(self.request()[2])['events'][0]['text'], 'Test olayı')
        paths = json.loads(self.cli('yol').stdout)
        self.assertEqual(set(paths), {'durum.json', 'sorular.json', 'cevaplar.jsonl', 'cevap-imleci.json'})
        self.assertTrue(all(Path(p).is_absolute() and Path(p).parent == self.store.folder for p in paths.values()))


if __name__ == '__main__':
    unittest.main()
