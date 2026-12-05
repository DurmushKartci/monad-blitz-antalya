"""Hook betiği: role göre durum kartı, plan tetikleyicisi, güvenlik engeli ve pano satırı."""
import io
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import time
import unittest
import uuid
from unittest.mock import patch

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE / 'scripts/core'))
import hook
from roku_project import write_json


class HookTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve() / 'proje'
        self.project = str(uuid.uuid4())
        for folder in ('.roku', 'scripts', 'plans', 'tasks', 'orchestration/briefs', '.worktrees/lane-odeme/.roku'):
            (self.root / folder).mkdir(parents=True)
        for name in ('core', 'izleme', 'coordination'):
            os.symlink(BASE / 'scripts' / name, self.root / 'scripts' / name)
        config = json.dumps({'localProjectId': self.project, 'name': 'Deneme', 'syncMode': 'per-contributor', 'mergeApproval': True})
        (self.root / '.roku/project.json').write_text(config)
        self.tree = self.root / '.worktrees/lane-odeme'
        (self.tree / '.roku/project.json').write_text(config)
        env = patch.dict(os.environ, {'ROKU_PROJECT_STATE_DIR': str(Path(self.tmp.name) / 'state'),
                                      'ROKU_IZLEME_SUNUCU': 'kapali', 'ROKU_IZLEME_ROOT': str(self.root)})
        env.start()
        self.addCleanup(env.stop)
        # Hook kendi hatasını kaydeder; bilerek bozulan test dışında hiçbir testte kayıt oluşmamalıdır.
        faults = self.root / '.roku-local/izleme/hook-hatalari.jsonl'
        self.addCleanup(lambda: self.assertTrue('broken_guard' in self._testMethodName or not faults.exists(),
                                                faults.read_text() if faults.exists() else ''))

    def run_hook(self, event, cwd=None, provider='claude'):
        payload = dict(event, cwd=str(cwd or self.root))
        with patch('sys.stdin', io.StringIO(json.dumps(payload))), patch('sys.stdout', new_callable=io.StringIO) as out:
            code = hook.main([provider])
        self.assertEqual(code, 0)
        return out.getvalue()

    def added(self, output):
        return json.loads(output)['hookSpecificOutput']['additionalContext']

    def lane(self):
        folder = Path(os.environ['ROKU_PROJECT_STATE_DIR']) / self.project
        folder.mkdir(parents=True)
        db = sqlite3.connect(folder / 'coordination.sqlite3')
        db.execute('CREATE TABLE lanes(id TEXT, manager TEXT, task TEXT, workspace TEXT, scopes TEXT, state TEXT)')
        db.execute('INSERT INTO lanes VALUES(?,?,?,?,?,?)', ('lane-odeme', 'm', 'G2', str(self.tree), '["src/odeme"]', 'active'))
        db.commit()
        db.close()
        (self.root / 'orchestration/briefs/G2-odeme.md').write_text(
            '# Lane brief\n\nGörev: G2 — ödeme sağlayıcısını bağla\nModel / effort: gizli\n'
            'İzinli yollar: src/odeme\nYasak yollar: BACKLOG.md\nTestler: python3 -m unittest\n'
            'Kabul ölçütleri:\n- Ödeme başarılı döner\n- Hata durumu kullanıcıya gösterilir\n\nTeslim: tek commit\n')

    def test_manager_and_worker_get_different_cards_and_compaction_reinjects_them(self):
        (self.root / 'plans/P-01-odeme.html').write_text(
            '<header data-plan data-status="uygulaniyor" data-kind="software" data-created="2026-11-17"><h1>Ödeme akışı</h1></header>')
        self.lane()
        manager = self.added(self.run_hook({'hook_event_name': 'SessionStart', 'source': 'startup'}))
        self.assertIn('Rolün: yönetici', manager)
        self.assertIn('Açık plan: P-01-odeme (uygulaniyor) — Ödeme akışı', manager)
        self.assertIn('Açık lane: lane-odeme · görev G2', manager)
        self.assertIn('katılım yapılmamış', manager)
        self.assertNotIn('Bağlam sıkıştırıldı', manager)
        self.assertIn('AGENTS.md, RULES.md', self.added(self.run_hook({'hook_event_name': 'SessionStart', 'source': 'compact'})))
        worker = self.added(self.run_hook({'hook_event_name': 'SessionStart', 'source': 'compact'}, self.tree / '.roku'))
        self.assertIn('Rolün: worker', worker)
        self.assertNotIn('yönetici.', worker.split('\n')[1])
        for line in ('Görev: G2 — ödeme sağlayıcısını bağla', 'İzinli yollar: src/odeme', '- Hata durumu kullanıcıya gösterilir',
                     'brief özeti geçerlidir', 'sahiplendiğin yollar: src/odeme'):
            self.assertIn(line, worker)
        self.assertNotIn('gizli', worker)
        self.assertLessEqual(len(worker), hook.LIMIT)
        self.assertIn('Özette şunları koru', self.run_hook({'hook_event_name': 'PreCompact', 'trigger': 'auto'}))
        self.assertEqual(self.run_hook({'hook_event_name': 'PreCompact', 'trigger': 'auto'}, provider='codex'), '')

    def test_worker_card_reads_the_short_brief_too(self):
        self.lane()
        (self.root / 'orchestration/briefs/G2-odeme.md').write_text(
            '# Kısa brief — küçük iş\n\nGörev: G2 — ödeme metnini düzelt\nİzinli yollar (en çok 5 dosya): src/odeme/metin.py\n'
            'Ne değişecek: "Öde" → "Ödemeyi tamamla"\nTest: uygulanmaz\nKabul ölçütü: düğme yeni metni gösterir\n\nTeslim: tek commit\n')
        card = self.added(self.run_hook({'hook_event_name': 'SessionStart', 'source': 'compact', 'session_id': 'w'}, self.tree))
        for part in ('İzinli yollar (en çok 5 dosya): src/odeme/metin.py', 'Ne değişecek:', 'Kabul ölçütü: düğme yeni metni gösterir',
                     str(self.root / 'orchestration/briefs/G2-odeme.md')):
            self.assertIn(part, card)

    def test_plan_request_is_detected_only_for_the_manager(self):
        for prompt in ('şimdi bunun için plan oluştur', 'Ödeme için bir PLAN OLUŞTUR lütfen', 'planı çıkar', 'önce planlayalım'):
            text = self.added(self.run_hook({'hook_event_name': 'UserPromptSubmit', 'prompt': prompt}))
            self.assertIn('izleme.py plan yeni', text, prompt)
        for prompt in ('planlar sayfası güzel olmuş', 'uçak planörü nedir', 'testleri çalıştır'):
            self.assertEqual(self.run_hook({'hook_event_name': 'UserPromptSubmit', 'prompt': prompt}), '', prompt)
        self.assertEqual(self.run_hook({'hook_event_name': 'UserPromptSubmit', 'prompt': 'plan oluştur'}, self.tree), '')

    def deny(self, tool, data, cwd=None):
        out = self.run_hook({'hook_event_name': 'PreToolUse', 'tool_name': tool, 'tool_input': data}, cwd)
        return json.loads(out)['hookSpecificOutput']['permissionDecisionReason'] if out else None

    def test_guard_blocks_only_the_certain_cases(self):
        bash = lambda command, cwd=None: self.deny('Bash', {'command': command}, cwd)
        for command in ('git push', 'git push origin main', 'cd src && git -c x=y push -u origin lane/x', 'git reset --hard HEAD~1'):
            self.assertIsNotNone(bash(command, self.tree), command)
            if 'push' in command:
                self.assertIsNone(bash(command), command)  # yönetici push'u proje sahibinin yetkisine bağlıdır, hook karışmaz
        for command in ('git stash', 'git switch main', 'git reset --hard'):
            self.assertIsNotNone(bash(command), command)
        for command in ('cat .env', 'FOO=1 cat config/.env.production | head', 'grep KEY ~/.ssh/id_rsa', 'ps aux', 'ps -ef | grep node',
                        'echo ok; base64 server.pem'):
            self.assertIsNotNone(bash(command), command)
            self.assertIsNotNone(bash(command, self.tree), command)
        for command in ('git status', 'git -C .worktrees/lane-odeme stash', 'git reset --soft HEAD~1', 'git commit -m "push notları"',
                        'cat .env.example', 'ls -la .env', 'docker run --env-file .env app', 'python3 -m venv .venv', 'ps -o pid,etime -p 123', 'ps -eo pid,comm', 'echo "git push"',
                        'cat README.md', 'git log --oneline | head', 'bozuk "tırnak'):
            self.assertIsNone(bash(command), command)
        self.assertIsNone(bash('git stash', self.tree))
        self.assertIsNotNone(self.deny('Read', {'file_path': '/x/proje/.env.local'}))
        self.assertIsNone(self.deny('Read', {'file_path': '/x/proje/.env.example'}))
        self.assertIsNone(self.deny('Read', {'file_path': '/x/proje/README.md'}))
        self.assertIsNone(self.deny('Edit', {'file_path': '/x/proje/.env'}))

    def test_agents_cannot_write_into_the_owners_channel(self):
        def denied(tool, data, cwd=None):
            out = self.run_hook({'hook_event_name': 'PreToolUse', 'tool_name': tool, 'tool_input': data, 'session_id': 'm'}, cwd)
            return bool(out) and json.loads(out)['hookSpecificOutput'].get('permissionDecision') == 'deny'
        port = 4590
        (self.root / '.roku-local/izleme').mkdir(parents=True, exist_ok=True)
        (self.root / '.roku-local/izleme/port.json').write_text('{"port": 4590}')
        for command in (f"curl -s -X POST http://127.0.0.1:{port}/api/cevaplar -H 'Content-Type: application/json' -d '{{}}'",
                        f'curl http://127.0.0.1:{port}/api/mesajlar -d @m.json',
                        "echo '{}' >> .roku-local/izleme/cevaplar.jsonl",
                        'python3 -c "import izleme; izleme.Store(\'.\').answer({})"',
                        'cat .roku-local/izleme/uzak.json'):
            self.assertTrue(denied('Bash', {'command': command}), command)
            self.assertTrue(denied('Bash', {'command': command}, self.tree), command)
        self.assertTrue(denied('Write', {'file_path': str(self.root / '.roku-local/izleme/sorular.json'), 'content': '[]'}))
        self.assertTrue(denied('Edit', {'file_path': '.roku-local/izleme/mesajlar.json', 'old_string': 'a', 'new_string': 'b'}))
        self.assertTrue(denied('Read', {'file_path': str(self.root / '.roku-local/izleme/uzak.json')}))
        # Kendi yolları açık kalır: cevabı beklemek, soru eklemek, durumu okumak.
        for command in ('python3 scripts/izleme/izleme.py cevaplar --bekle', 'python3 scripts/izleme/izleme.py soru ekle --id S-1 --baslik "x?"',
                        f'curl -s http://127.0.0.1:{port}/api/durum', 'python3 scripts/izleme/izleme.py uzak durum'):
            self.assertFalse(denied('Bash', {'command': command}), command)
        self.assertFalse(denied('Write', {'file_path': str(self.root / 'decisions/D1.md'), 'content': 'x'}))
        # Şifreyi koymak, kaldırmak ve kilidi açmak proje sahibinindir.
        for command in ('python3 scripts/izleme/izleme.py uzak kapat', 'python3 scripts/izleme/izleme.py sifre',
                        'python3 scripts/izleme/izleme.py uzak kilit-ac', 'cd x && python3 scripts/izleme/izleme.py uzak sifre'):
            self.assertTrue(denied('Bash', {'command': command}), command)

    def deny(self, tool, data, cwd=None, **extra):
        out = self.run_hook(dict({'hook_event_name': 'PreToolUse', 'tool_name': tool, 'tool_input': data, 'session_id': 'm'}, **extra), cwd)
        return json.loads(out)['hookSpecificOutput'].get('permissionDecisionReason') if out else None

    def test_owner_channel_rule_does_not_block_ordinary_work(self):
        for command in ('git commit -m "fix: cevaplar.jsonl okunurken imleç kayması"', 'grep -rn "/api/mesajlar" scripts/izleme/static/',
                        'curl -s http://127.0.0.1:4590/api/mesajlar', 'cat data/sorular.json', 'sed -n 1,20p docs/api/giris.md',
                        'node -e "survey.answer(1)"', 'curl -X POST https://api.example.com/api/mesajlar -d x', 'bash -c "ls"', 'echo $(date)'):
            self.assertIsNone(self.deny('Bash', {'command': command}), command)
        self.assertIsNone(self.deny('Write', {'file_path': str(self.root / '.roku-local/izleme-notlari.md'), 'content': 'x'}))
        # Yazım oyunları aynı yere çıkar: büyük harf, çift bölü, sembolik bağ, yıldız, değişken.
        os.symlink(self.root / '.roku-local', Path(self.tmp.name) / 'kisayol')
        (self.root / '.roku-local/izleme').mkdir(parents=True, exist_ok=True)
        for path in (self.root / '.roku-local/IZLEME/sorular.json', str(self.root) + '/.roku-local//izleme/./x.json', Path(self.tmp.name) / 'kisayol/izleme/sorular.json'):
            self.assertIsNotNone(self.deny('Write', {'file_path': str(path), 'content': '[]'}), path)
        for command in ('echo x >> .roku-local/izleme/cevaplar.j*', 'f=cevaplar; echo x >> .roku-local/izleme/$f.jsonl', 'rm -rf .roku-local',
                        "python3 -c \"import izleme; izleme.Store('.').answer ({})\"", 'cat .roku-local//izleme/uzak*'):
            self.assertIsNotNone(self.deny('Bash', {'command': command}), command)
        (self.root / '.roku-local/izleme/port.json').write_text('{"port": 4590}')
        self.assertIsNotNone(self.deny('mcp__playwright__browser_navigate', {'url': 'http://127.0.0.1:4590/sorular'}))
        self.assertIsNone(self.deny('mcp__playwright__browser_navigate', {'url': 'http://127.0.0.1:4690/'}))  # önizleme ve ürün serbest

    def test_guard_sees_through_wrappers_and_globs(self):
        (self.root / '.roku-local/izleme').mkdir(parents=True, exist_ok=True)
        (self.root / '.roku-local/izleme/port.json').write_text('{"port": 4590}')
        for command in ('cat .env*', 'bash -c "cat .env"', 'echo $(cat .env)', 'echo `cat id_rsa`', 'eval "cat .env.local"', 'cat *.pem',
                        'ps -A -o pid,command', 'ps axo pid,args', 'ps', 'ps ax', 'ps -A', 'ps -fp 1', 'cat /proc/1/environ', 'cat config/secrets.yaml',
                        'cat .envrc', 'curl -X POST http://0.0.0.0:4590/api/./cevaplar -d {}', 'git -c core.hooksPath=/dev/null merge lane/x', 'pgrep -fl node', 'git checkout main', 'git -C . stash', 'git clean -fdx',
                        'sh -c "git stash"'):
            self.assertIsNotNone(self.deny('Bash', {'command': command}), command)
        self.assertIsNotNone(self.deny('Bash', {'command': 'sh -c "git push"'}, self.tree))
        self.assertIsNotNone(self.deny('Grep', {'pattern': 'KEY', 'path': str(self.root / '.env')}))
        for command in ('cat .env.example', 'grep -r foo *', 'ls *.py', 'git clean -fd', 'git checkout -- apps/a.py', 'ps -o pid,comm', 'pgrep -f node',
                        'git -C .worktrees/lane-odeme checkout lane/odeme'):
            self.assertIsNone(self.deny('Bash', {'command': command}), command)

    def test_roles_are_enforced_on_file_writes(self):
        # Worker yalnız kendi ağacına yazar.
        self.assertIsNone(self.deny('Write', {'file_path': str(self.tree / 'apps/web/a.py'), 'content': 'x'}, self.tree))
        self.assertIsNone(self.deny('Write', {'file_path': '/tmp/roku-deneme.txt', 'content': 'x'}, self.tree))
        for path in (str(self.root / 'apps/web/a.py'), '../../BACKLOG.md'):
            self.assertIn('kendi çalışma ağacına', self.deny('Write', {'file_path': path, 'content': 'x'}, self.tree))
        # Yönetici ürünü yazmaz; tek satırlık düzeltme ve yönetim kayıtları serbesttir.
        for path in (self.root / 'apps/web/a.py', self.tree / 'apps/web/a.py', self.root / 'research/bulgu.md'):
            self.assertIn('Yönetici ürünü yazmaz', self.deny('Write', {'file_path': str(path), 'content': 'x'}))
        self.assertIn('Yönetici ürünü yazmaz', self.deny('Edit', {'file_path': str(self.root / 'apps/a.py'), 'old_string': 'a\nb', 'new_string': 'c'}))
        self.assertIsNone(self.deny('Edit', {'file_path': str(self.root / 'apps/a.py'), 'old_string': 'PORT = 1', 'new_string': 'PORT = 2'}))
        self.assertIsNone(self.deny('Write', {'file_path': str(self.root / 'decisions/D1.md'), 'content': 'x'}))
        # Yöneticinin başlattığı alt agent lane ağacına yazar.
        self.assertIsNone(self.deny('Write', {'file_path': str(self.tree / 'apps/web/a.py'), 'content': 'x'}, agent_id='a1', agent_type='implementer'))

    def test_everyday_commands_are_not_mistaken_for_secret_reads_or_board_writes(self):
        (self.root / '.roku-local/izleme').mkdir(parents=True, exist_ok=True)
        (self.root / '.roku-local/izleme/port.json').write_text('{"port": 4590}')
        heredoc = "cat > apps/web/README.md <<'EOF'\n# Kurulum\ncp .env.example .env\nnpm test\ngit stash\nEOF"
        for command in ('grep -rn "credentials" src/', 'rg credentials', 'grep -rn ".env" .', 'grep -rn "id_rsa" docs', 'cat src/auth/credentials.ts',
                        'head -20 src/lib/credentials.py', 'cat locales/tr.key', 'cp .env.example .env', 'cp .env.example .env.local',
                        "sed -i '' 's/^PORT=.*/PORT=3001/' .env.local", 'source .env && npm run dev', heredoc,
                        'git commit -m "docs: kurulum\n\ncp .env.example .env\ngit stash\nnpm test"',
                        'git commit -m "fix: .roku-local/izleme yolunu belgele"', 'ls .roku-local/izleme/nabiz | wc -l',
                        "curl -X POST http://localhost:3000/api/giris -d '{}'", 'curl -X POST localhost:8000/api/mesajlar --data {}',
                        'git stash list', 'git stash show -p', 'npm run test-utils:build', 'pytest --collect-only',
                        'python3 scripts/core/test_kaydi.py --amac "birim; pytest ile doğrulama" -- pytest -q',
                        'python3 scripts/core/test_kaydi.py --amac "web testleri geçiyor" -- bash -c "cd apps/web && npm test"',
                        'cd .worktrees/lane-odeme && git stash', 'cd .worktrees/lane-odeme && git checkout lane/odeme'):
            self.assertIsNone(self.deny('Bash', {'command': command}), command)
        # Kayıtsız test worker ve yöneticide kayıt aracına yönlendirilir; salt okunur inceleyici testi doğrudan koşar.
        for command in ('python3 -m unittest discover -s tests', 'pytest -q'):
            self.assertIn('kayıtlı çalıştırılır', self.deny('Bash', {'command': command}), command)
            self.assertIn('kayıtlı çalıştırılır', self.deny('Bash', {'command': command}, self.tree, session_id='w'), command)
            self.assertIsNone(self.deny('Bash', {'command': command}, agent_id='v1', agent_type='verifier'), command)
            with patch.dict(os.environ, {'ROKU_ROL': 'inceleyici'}):
                self.assertIsNone(self.deny('Bash', {'command': command}, self.tree, session_id='r'), command)
        (self.root / 'a.py').write_text('x')
        self.assertIsNone(self.deny('Bash', {'command': 'git checkout a.py'}))          # dosyayı geri almak dal değiştirmek değildir
        self.assertIsNone(self.deny('Bash', {'command': 'git stash'}, self.tree, session_id='y'))
        for command in ('cat sunum.key', 'cat docs/public.key', 'echo A=1 | tee .env'):
            self.assertIsNone(self.deny('Bash', {'command': command}), command)
        for path in ('apps/web/src/credentials.ts', 'docs/credentials.md', 'locales/tr.key', 'Sunum.key'):
            self.assertIsNone(self.deny('Read', {'file_path': str(self.root / path)}), path)
        # Sıradan kabuk yazımıyla sır okuma yine görülür.
        for command in ('if [ -f .env ]; then cat .env; fi', 'for f in .env*; do cat "$f"; done', '(cat .env)', '{ cat .env; }', '! cat .env',
                        'cat <.env', 'git show HEAD:.env', 'find . -name ".env*" | xargs cat', 'cat credentials.json', 'diff .env.example .env',
                        'cp .env /tmp/kopya', 'timeout 5 cat .env', 'cat config/server.key'):
            self.assertIsNotNone(self.deny('Bash', {'command': command}), command)
        self.assertIsNotNone(self.deny('Grep', {'pattern': 'KEY', 'glob': '.env*'}))
        for command in ('.venv/bin/pytest', 'uv run python -m pytest', 'timeout 60 pytest', 'npm --prefix apps/web test', 'npm t', 'if npm test; then echo ok; fi'):
            self.assertIn('test_kaydi.py', self.deny('Bash', {'command': command}), command)
        # Bozuk ve tuhaf girdi engeli düşürmez.
        for data in ({'command': 'git -C "a\x00b" stash'}, {'command': 'echo "kapanmamış'}, {'command': ''}, {'command': 'x' * 300000}):
            self.deny('Bash', data)
        for data in ({'file_path': 5}, {'file_path': ['a']}, {'file_path': 'a\x00b'}):
            self.deny('Read', data)
            self.deny('Write', data)

    def test_a_subagent_worker_is_held_to_worker_rules(self):
        sub = {'agent_id': 'a1', 'agent_type': 'implementer'}
        self.assertIn('push yapmaz', self.deny('Bash', {'command': 'git push'}, **sub))
        self.assertIn('reset --hard', self.deny('Bash', {'command': 'git -C .worktrees/lane-odeme reset --hard'}, **sub))
        self.assertIn('ana çalışma ağacına yazmaz', self.deny('Write', {'file_path': str(self.root / 'src/a.ts'), 'content': 'x'}, **sub))
        self.assertIsNone(self.deny('Write', {'file_path': str(self.tree / 'src/a.ts'), 'content': 'x'}, **sub))
        self.assertIsNone(self.deny('Bash', {'command': 'git -C .worktrees/lane-odeme commit -m iş'}, **sub))

    def test_role_survives_compaction_and_a_subagent_keeps_the_manager_linked(self):
        self.lane()
        self.run_hook({'session_id': 'm-2', 'hook_event_name': 'SessionStart', 'source': 'startup'})
        # Yönetici lane klasörüne geçmişken bağlam sıkıştırılır: kart yine yöneticinindir.
        card = self.added(self.run_hook({'session_id': 'm-2', 'hook_event_name': 'SessionStart', 'source': 'compact'}, self.tree))
        self.assertIn('Rolün: yönetici', card)
        import time
        store = hook.board_store(self.root)
        marker = self.root / '.roku-local/izleme/nabiz/yonetici'
        os.utime(marker, (time.time() - 900, time.time() - 900))
        self.run_hook({'session_id': 'm-2', 'agent_id': 'a1', 'agent_type': 'implementer', 'hook_event_name': 'PreToolUse',
                       'tool_name': 'Bash', 'tool_input': {'command': 'ls'}})
        with patch('pathlib.Path.cwd', return_value=self.root):
            store.manager_wrote()
        self.assertIs(store.snapshot()['managerLinked'], True)

    def approve(self, lane, task='G5', choice='Birleştir', prefix=''):
        """Panodan verilmiş birleşim cevabının kaydı: lane'in şu anki commit'ine bağlıdır."""
        import subprocess
        head = subprocess.run(['git', '-C', str(lane), 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
        folder = self.root / '.roku-local/izleme'
        folder.mkdir(parents=True, exist_ok=True)
        (folder / 'cevaplar.jsonl').write_text(prefix + json.dumps({'id': 'B-' + task, 'kind': 'birlesim', 'ref': task, 'choice': choice, 'commit': head}) + '\n')

    def reviewed(self, task='G5'):
        """Oturum günlüğünde bu görev için ayrı bir inceleyici oturumu."""
        folder = self.root / '.roku-local/izleme'
        folder.mkdir(parents=True, exist_ok=True)
        with (folder / 'oturumlar.jsonl').open('a') as stream:
            from datetime import datetime, timedelta, timezone
            at = (datetime.now(timezone.utc) + timedelta(seconds=2)).isoformat(timespec='seconds')
            stream.write(json.dumps({'event': 'Stop', 'role': 'inceleyici', 'task': task, 'session': 'r-1', 'model': 'gpt-x', 'at': at, 'transcript': True}) + '\n')

    def real_command(self):
        """Gerçekten bir test koşan komut; test dosyası lane ağacının dışında durur."""
        folder = Path(self.tmp.name) / 'gercek'
        folder.mkdir(exist_ok=True)
        (folder / 'test_ok.py').write_text('import unittest\nclass T(unittest.TestCase):\n    def test_ok(self):\n        self.assertTrue(True)\n')
        return f'python3 -m unittest discover -s {folder}'

    def test_git_itself_refuses_a_lane_that_enters_main_without_evidence(self):
        """Kapı komutun yazımına değil sonuca bakar: Git'in kendi hook'u `main` değişirken çalışır."""
        import subprocess
        import kapi, test_kaydi
        env = dict(os.environ, GIT_AUTHOR_NAME='T', GIT_AUTHOR_EMAIL='t@example.com', GIT_COMMITTER_NAME='T', GIT_COMMITTER_EMAIL='t@example.com')
        def git(*args, cwd=self.root, ok=True, extra=None):
            done = subprocess.run(['git', '-C', str(cwd), *args], capture_output=True, text=True, env=dict(env, **(extra or {})))
            if ok:
                self.assertEqual(done.returncode, 0, done.stderr)
            return done
        git('init', '-q', '-b', 'main')
        (self.root / '.gitignore').write_text('.roku-local/\n.worktrees/\nscripts\n')
        git('add', '.roku', '.gitignore')
        git('commit', '-q', '-m', 'ilk')
        lane = self.root / '.worktrees/lane-x'
        git('worktree', 'add', '-q', '-b', 'lane/x', str(lane))
        (lane / 'a.txt').write_text('x\n')
        git('add', 'a.txt', cwd=lane)
        git('commit', '-q', '-m', 'iş', cwd=lane)
        self.lane()
        db = sqlite3.connect(Path(os.environ['ROKU_PROJECT_STATE_DIR']) / self.project / 'coordination.sqlite3')
        db.execute('INSERT INTO lanes VALUES(?,?,?,?,?,?)', ('lane-x', 'm', 'G5', str(lane), '["a.txt"]', 'active'))
        db.commit()
        db.close()
        self.assertEqual(kapi.install(self.root)['yazilan'], ['pre-merge-commit', 'reference-transaction'])
        self.assertEqual(kapi.install(self.root)['yazilan'], [])
        start = git('rev-parse', 'main').stdout.strip()
        attempts = (['merge', '--no-ff', '--no-edit', 'refs/heads/lane/x'], ['merge', '--no-edit', 'lane/x~0'], ['merge', '--ff-only', 'lane/x'],
                    ['cherry-pick', 'lane/x'], ['pull', '--no-edit', '.', 'lane/x'], ['update-ref', 'refs/heads/main', 'refs/heads/lane/x'])
        for attempt in attempts:
            done = git(*attempt, ok=False)
            self.assertNotEqual(done.returncode, 0, attempt)
            self.assertEqual(git('rev-parse', 'main').stdout.strip(), start, attempt)
            git('merge', '--abort', ok=False)
            git('cherry-pick', '--abort', ok=False)
            git('reset', '-q', '--hard', start)
        self.assertIn('G5 birleşimi için eksik', git('merge', '--no-ff', '--no-edit', 'lane/x', ok=False).stderr)
        git('merge', '--abort', ok=False)
        # Ezilmiş birleşim de aynı kapıdan geçer.
        git('merge', '--squash', 'lane/x')
        self.assertNotEqual(git('commit', '-q', '-m', 'ezilmiş', ok=False).returncode, 0)
        git('reset', '-q', '--hard', start)
        # Lane'le ilgisi olmayan yönetim commit'i ve lane'in kendi commit'leri serbesttir.
        (self.root / 'not.md').write_text('x')
        git('add', 'not.md')
        git('commit', '-q', '-m', 'yönetim kaydı')
        (lane / 'b.txt').write_text('y\n')
        git('add', 'b.txt', cwd=lane)
        git('commit', '-q', '-m', 'ikinci', cwd=lane)
        # Kanıt tamamlanınca aynı komut geçer: onay, kararı yazılmış kabul kaydı, gerçek test içeren kapı kaydı.
        git('rebase', '-q', 'main', cwd=lane)
        folder = self.root / '.roku-local/izleme'
        folder.mkdir(parents=True, exist_ok=True)
        from datetime import datetime, timedelta, timezone
        at = (datetime.now(timezone.utc) + timedelta(seconds=5)).isoformat(timespec='seconds')
        self.approve(lane)
        (self.root / 'orchestration/integration').mkdir(parents=True)
        record = self.root / 'orchestration/integration/G5.md'
        record.write_text('# G5\nBağımsız inceleyen / model / effort / oturum / karar: <doldur>\n')
        with patch('sys.stdout', new_callable=io.StringIO):
            test_kaydi.run(lane, 'Kapı: içi boş komut', ['true'], cwd=lane, gate=True)
        reason = kapi.evidence(self.root, 'lane/x')
        self.assertIn('gerçek bir test koşusu', reason)
        self.assertIn('incelemenin kararı', reason)
        self.assertIn('bağımsız inceleme oturumu', reason)     # kararı yazan satır yetmez; ayrı oturumun izi aranır
        self.reviewed()
        record.write_text('# G5\nBağımsız inceleyen / model / effort / oturum / karar: Roku / gpt / high / s1 / MERGE-OK\n')
        with patch('sys.stdout', new_callable=io.StringIO):
            test_kaydi.run(lane, 'Kapı: araç testleri', [self.real_command()], cwd=lane, gate=True)
        self.assertIsNone(kapi.evidence(self.root, 'lane/x'))
        git('merge', '--no-ff', '--no-edit', 'lane/x')
        self.assertTrue((self.root / 'b.txt').is_file())
        # Sahip sohbette istediyse kapı bilerek geçilir ve panoda görünür.
        (lane / 'c.txt').write_text('z\n')
        git('add', 'c.txt', cwd=lane)
        git('commit', '-q', '-m', 'üçüncü', cwd=lane)
        self.assertNotEqual(git('merge', '--no-ff', '--no-edit', 'lane/x', ok=False).returncode, 0)
        git('merge', '--abort', ok=False)
        git('merge', '--no-ff', '--no-edit', 'lane/x', extra={'ROKU_BIRLESIM': 'sahip-istedi'})
        self.assertIn('Birleşim kapısı atlandı', json.dumps(hook.board_store(self.root).snapshot()['events'], ensure_ascii=False))
        # Projenin kendi hook'unun üzerine yazılmaz.
        hooks = Path(git('rev-parse', '--path-format=absolute', '--git-path', 'hooks').stdout.strip())
        (hooks / 'pre-merge-commit').write_text('#!/bin/sh\nexit 0\n')
        self.assertEqual(kapi.install(self.root)['baskasinin'], ['pre-merge-commit'])

    def test_reviewers_cannot_change_the_repository(self):
        sub = {'agent_id': 'v1', 'agent_type': 'verifier'}
        for command in ('git commit -am düzeltme', 'git -C .worktrees/lane-odeme add -A', 'git checkout -- a.py', 'git stash'):
            self.assertIn('salt okunur', self.deny('Bash', {'command': command}, **sub), command)
        for command in ('git show HEAD', 'git diff main...lane/odeme', 'git log --oneline -5', 'git status --short'):
            self.assertIsNone(self.deny('Bash', {'command': command}, **sub), command)
        with patch.dict(os.environ, {'ROKU_ROL': 'inceleyici'}):
            self.assertIn('salt okunur', self.deny('Bash', {'command': 'git commit -m x'}, self.tree))
        self.assertIsNone(self.deny('Bash', {'command': 'git commit -m x'}, self.tree))   # worker commit atar

    def test_a_broken_guard_is_logged_and_stays_closed_for_secrets(self):
        with patch.object(hook, 'guard', side_effect=RuntimeError('bozuk')):
            self.assertIn('Güvenlik engeli hata verdi', self.deny('Bash', {'command': 'cat .env'}))
            self.assertIn('Güvenlik engeli hata verdi', self.deny('Bash', {'command': 'git push'}, self.tree))
            self.assertIsNone(self.deny('Bash', {'command': 'ls'}))
        rows = [json.loads(line) for line in (self.root / '.roku-local/izleme/hook-hatalari.jsonl').read_text().splitlines()]
        self.assertEqual({(r['where'], r['error']) for r in rows}, {('engel', 'RuntimeError: bozuk')})
        self.assertEqual(hook.board_store(self.root).snapshot()['hookErrors'], 3)

    def test_a_lane_is_not_merged_without_approval_gate_and_acceptance(self):
        import subprocess
        import test_kaydi
        git = lambda *args, cwd=self.root: subprocess.run(['git', '-C', str(cwd), '-c', 'user.name=T', '-c', 'user.email=t@example.com', *args],
                                                          check=True, capture_output=True, text=True).stdout.strip()
        git('init', '-q', '-b', 'main')
        git('add', '.roku')
        git('commit', '-q', '-m', 'ilk')
        lane = self.root / '.worktrees/lane-x'
        git('worktree', 'add', '-q', '-b', 'lane/x', str(lane))
        (lane / 'a.txt').write_text('x')
        git('add', 'a.txt', cwd=lane)
        git('commit', '-q', '-m', 'iş', cwd=lane)
        git('branch', 'deneme/y')
        self.lane()
        db = sqlite3.connect(Path(os.environ['ROKU_PROJECT_STATE_DIR']) / self.project / 'coordination.sqlite3')
        db.execute('INSERT INTO lanes VALUES(?,?,?,?,?,?)', ('lane-x', 'm', 'G5', str(lane), '["a.txt"]', 'released'))
        db.commit()
        db.close()
        merge = {'command': 'git merge --no-ff lane/x'}
        reason = self.deny('Bash', merge)
        for part in ('G5 birleşimi için eksik', 'birleşim onayı', 'kapı kaydı', 'kabul kaydı'):
            self.assertIn(part, reason)
        self.assertIsNone(self.deny('Bash', {'command': 'git merge --no-ff deneme/y'}))      # lane olmayan dala karışılmaz
        self.assertIsNone(self.deny('Bash', {'command': 'ROKU_BIRLESIM=sahip-istedi git merge --no-ff lane/x'}))
        folder = self.root / '.roku-local/izleme'
        folder.mkdir(parents=True, exist_ok=True)
        self.approve(lane, choice='Bekle')
        self.assertIn('birleşim onayı', self.deny('Bash', merge))
        self.approve(lane, prefix='bozuk satır\n')
        self.reviewed()
        (self.root / 'orchestration/integration').mkdir(parents=True)
        (self.root / 'orchestration/integration/G5.md').write_text('# Kabul\nBağımsız inceleyen / karar: Roku / MERGE-OK\n')
        self.assertNotIn('birleşim onayı', self.deny('Bash', merge))
        with patch('sys.stdout', new_callable=io.StringIO):
            test_kaydi.run(lane, 'Kapı: betik çalışıyor', [self.real_command()], cwd=lane, gate=True)
        self.assertIsNone(self.deny('Bash', merge))
        self.assertIsNone(self.deny('Bash', {'command': 'git merge --no-ff -m "lane/x birleşimi" lane/x'}))
        # Alt agent da aynı kapıdan geçer; mesajdaki `lane/` sözcüğü dal sanılmaz.
        self.assertIsNone(self.deny('Bash', {'command': 'git merge --no-ff -m "lane/yok notu" deneme/y'}))
        # Aynı commit için sonradan düşen ya da kirli ağaçta alınan kapı kaydı geçişi kapatır.
        with patch('sys.stdout', new_callable=io.StringIO):
            test_kaydi.run(lane, 'Kapı: ikinci kontrol', [f'{sys.executable} -c "raise SystemExit(1)"'], cwd=lane, gate=True)
        self.assertIn('geçen ve temiz', self.deny('Bash', merge))
        self.assertIn('geçen ve temiz', self.deny('Bash', merge, agent_id='a1', agent_type='implementer'))
        for path in (self.root / 'orchestration/testler').glob('*.json'):
            if json.loads(path.read_text())['result'] == 'failed':
                path.unlink()
        self.assertIsNone(self.deny('Bash', merge))
        # Kapıdan ve onaydan sonra kod değişirse ikisi de eskimiştir.
        import time
        time.sleep(1.1)
        (lane / 'a.txt').write_text('y')
        git('commit', '-q', '-am', 'değişti', cwd=lane)
        reason = self.deny('Bash', merge)
        self.assertIn('kapı kaydı', reason)
        # Ağacı silinmiş lane de kapıdan geçer.
        git('worktree', 'remove', '--force', str(lane))
        self.assertIn('G5 birleşimi için eksik', self.deny('Bash', merge))

    def test_worker_row_follows_the_session_without_the_agent(self):
        self.lane()
        store = hook.board_store(self.root)
        self.run_hook({'hook_event_name': 'SessionStart', 'source': 'startup', 'model': 'gpt-x'}, self.tree, 'codex')
        row = store.snapshot()['workers'][0]
        self.assertEqual((row['worker'], row['task'], row['status'], row['model'], row['step']), ('lane-odeme', 'G2', 'calisiyor', 'gpt-x', 2))
        store.set_worker('lane-odeme', 'G2', 'gpt-x', 'high', 3, 'calisiyor', 'teslim hazırlanıyor')
        self.assertEqual(self.run_hook({'hook_event_name': 'Stop'}, self.tree, 'codex'), '')
        row = store.snapshot()['workers'][0]
        self.assertEqual((row['status'], row['step'], row['effort']), ('teslim', 3, 'high'))
        # Yöneticinin durması worker satırı açmaz; alt agent kendi türüyle izlenir.
        self.run_hook({'hook_event_name': 'Stop'})
        self.assertEqual(len(store.snapshot()['workers']), 1)
        text = self.added(self.run_hook({'hook_event_name': 'SubagentStart', 'agent_type': 'ui-implementer'}))
        self.assertIn('alt agent', text)
        self.run_hook({'hook_event_name': 'SubagentStop', 'agent_type': 'ui-implementer'})
        rows = {w['worker']: w['status'] for w in store.snapshot()['workers']}
        self.assertEqual(rows, {'lane-odeme': 'teslim', 'ui-implementer': 'kapandi'})

    def test_subagent_joins_the_managers_row_and_is_journaled_under_its_task(self):
        self.lane()
        store = hook.board_store(self.root)
        # Yönetici satırı profile bağlayarak açar; hook aynı satırı günceller, ikinci satır açmaz.
        store.set_worker('tasarimci-g2', 'G2', 'sonnet', 'high', 2, 'calisiyor', 'başlatıldı', agent='designer')
        start = {'hook_event_name': 'SubagentStart', 'agent_type': 'designer', 'agent_id': 'a1', 'session_id': 's-1'}
        self.run_hook(start)
        rows = store.snapshot()['workers']
        self.assertEqual([(w['worker'], w['task'], w['model'], w['status'], w['pulse']) for w in rows],
                         [('tasarimci-g2', 'G2', 'sonnet', 'calisiyor', 's-1.a1')])
        self.run_hook(dict(start, hook_event_name='SubagentStop'))
        self.assertEqual([(w['worker'], w['status']) for w in store.snapshot()['workers']], [('tasarimci-g2', 'kapandi')])
        # Satır açılmamışsa hook kendi satırını açar ve tek açık lane'in görevini alır.
        other = {'hook_event_name': 'SubagentStart', 'agent_type': 'design-referee', 'agent_id': 'a2', 'session_id': 's-1'}
        self.run_hook(other)
        rows = {w['worker']: w for w in store.snapshot()['workers']}
        self.assertEqual((rows['design-referee']['task'], rows['design-referee']['auto']), ('G2', True))
        # Aynı profil yeni bir işe başlarsa satırı eski görevde kalmaz.
        import sqlite3
        db = sqlite3.connect(Path(os.environ['ROKU_PROJECT_STATE_DIR']) / self.project / 'coordination.sqlite3')
        db.execute("UPDATE lanes SET task='G3'")
        db.commit(); db.close()
        self.run_hook(dict(start, agent_id='a9'))
        self.assertEqual([w['task'] for w in store.snapshot()['workers'] if w['worker'] == 'tasarimci-g2'], ['G3'])
        self.run_hook(dict(start, agent_id='a9', hook_event_name='SubagentStop'))
        db = sqlite3.connect(Path(os.environ['ROKU_PROJECT_STATE_DIR']) / self.project / 'coordination.sqlite3')
        db.execute("UPDATE lanes SET task='G2'")
        db.commit(); db.close()
        # Yönetici sonradan adını koyarsa hook satırı onunla birleşir.
        store.set_worker('hakem-g2', 'G2', 'opus', 'high', 2, 'calisiyor', None, agent='design-referee')
        rows = {w['worker']: w for w in store.snapshot()['workers']}
        self.assertEqual((set(rows), rows['hakem-g2']['pulse']), ({'tasarimci-g2', 'hakem-g2'}, 's-1.a2'))
        journal = [json.loads(line) for line in (self.root / '.roku-local/izleme/oturumlar.jsonl').read_text().splitlines()]
        self.assertEqual([(r['event'], r['agent'], r['agentId'], r['task']) for r in journal if r['agentId'] != 'a9'],
                         [('SubagentStart', 'designer', 'a1', 'G2'), ('SubagentStop', 'designer', 'a1', 'G2'),
                          ('SubagentStart', 'design-referee', 'a2', 'G2')])

    def test_every_event_leaves_a_pulse_and_a_quiet_running_row_is_marked_silent(self):
        self.lane()
        store = hook.board_store(self.root)
        self.run_hook({'hook_event_name': 'SessionStart', 'source': 'startup', 'session_id': 's-9'}, self.tree, 'codex')
        mark = self.root / '.roku-local/izleme/nabiz/s-9'
        self.assertTrue(mark.is_file())
        self.assertNotIn('silentMinutes', store.snapshot()['workers'][0])
        old = mark.stat().st_mtime - 1800
        os.utime(mark, (old, old))
        self.assertEqual(store.snapshot()['workers'][0]['silentMinutes'], 30)
        # Araç çağrısı izi yeniler; satır yeniden canlı görünür. Durmuş satır sessiz sayılmaz.
        self.run_hook({'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'tool_input': {'command': 'ls'}, 'session_id': 's-9'}, self.tree)
        self.assertNotIn('silentMinutes', store.snapshot()['workers'][0])
        os.utime(mark, (old, old))
        self.run_hook({'hook_event_name': 'Stop', 'session_id': 's-9'}, self.tree, 'codex')
        os.utime(mark, (old, old))
        self.assertNotIn('silentMinutes', store.snapshot()['workers'][0])

    def test_reviewer_sessions_are_journaled_with_their_own_role(self):
        self.lane()
        self.run_hook({'hook_event_name': 'SessionStart', 'source': 'startup', 'session_id': 'w'}, self.tree, 'codex')
        with patch.dict(os.environ, {'ROKU_ROL': 'inceleyici'}):
            self.run_hook({'hook_event_name': 'SessionStart', 'source': 'startup', 'session_id': 'r'}, self.tree, 'codex')
        with patch.dict(os.environ, {'ROKU_ROL': 'uydurma'}):
            self.run_hook({'hook_event_name': 'SessionStart', 'source': 'startup', 'session_id': 'x'}, self.tree, 'codex')
        self.run_hook({'hook_event_name': 'SessionStart', 'source': 'startup', 'session_id': 'h', 'agent_type': 'design-referee'}, self.tree)
        with patch.dict(os.environ, {'ROKU_ROL': 'inceleyici'}):
            self.run_hook({'hook_event_name': 'SessionStart', 'source': 'startup', 'session_id': 'm'})
        rows = [json.loads(line) for line in (self.root / '.roku-local/izleme/oturumlar.jsonl').read_text().splitlines()]
        self.assertEqual({r['session']: r['role'] for r in rows},
                         {'w': 'worker', 'r': 'inceleyici', 'x': 'worker', 'h': 'tasarım hakemi', 'm': 'yönetici'})

    def test_command_line_worker_joins_the_row_the_manager_opened_for_its_task(self):
        self.lane()
        store = hook.board_store(self.root)
        store.set_worker('test-g2', 'G2', 'gpt-x', 'high', 2, 'calisiyor', 'başlatıldı')
        base = {'session_id': 'c-1'}
        self.run_hook(dict(base, hook_event_name='SessionStart', source='startup', model='gpt-x'), self.tree, 'codex')
        self.assertEqual([(w['worker'], w['pulse']) for w in store.snapshot()['workers']], [('test-g2', 'c-1')])
        self.run_hook(dict(base, hook_event_name='UserPromptSubmit', prompt='# Lane brief\nGörev: G2'), self.tree, 'codex')
        self.run_hook(dict(base, hook_event_name='PreToolUse', tool_name='Bash', tool_input={'command': 'ls'}), self.tree, 'codex')
        items = store.activity()['items']
        self.run_hook({'session_id': 'm', 'hook_event_name': 'UserPromptSubmit', 'prompt': '<task-notification><task-id>x</task-id></task-notification>'})
        self.assertEqual([(i['kind'], i['label']) for i in store.activity()['items'] if i['who'] == 'yönetici'], [('durum', 'Bildirim')])
        items = store.activity()['items']
        items = [i for i in items if i['who'] != 'yönetici']
        # Worker'a gelen ilk mesaj brief'tir, proje sahibinin sözü değil; hareketler panodaki satır adıyla yazılır.
        self.assertEqual([(i['who'], i['kind'], i['label']) for i in items][-2:], [('test-g2', 'brief', 'Brief'), ('test-g2', 'arac', 'Bash')])
        self.run_hook(dict(base, hook_event_name='Stop'), self.tree, 'codex')
        self.assertEqual([(w['worker'], w['status']) for w in store.snapshot()['workers']], [('test-g2', 'kapandi')])
        # Sıra tersse (önce oturum, sonra yöneticinin satırı) hook satırı yöneticininkiyle birleşir.
        self.run_hook({'session_id': 'c-2', 'hook_event_name': 'SessionStart', 'source': 'startup'}, self.tree, 'codex')
        self.assertEqual({w['worker'] for w in store.snapshot()['workers']}, {'test-g2', 'lane-odeme'})
        store.set_worker('yazar-g2', 'G2', 'gpt-x', 'high', 2, 'calisiyor', None)
        rows = {w['worker']: w for w in store.snapshot()['workers']}
        self.assertEqual((set(rows), rows['yazar-g2']['pulse']), ({'test-g2', 'yazar-g2'}, 'c-2'))

    def test_a_message_written_while_the_manager_works_reaches_it_at_the_next_tool_call(self):
        self.lane()
        store = hook.board_store(self.root)
        call = {'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'tool_input': {'command': 'ls'}, 'session_id': 'm'}
        import time
        store.path('bekci.json').parent.mkdir(parents=True, exist_ok=True)
        store.path('bekci.json').write_text(json.dumps({'pid': 1, 'at': time.time()}))
        store.add_message('ilk iş')
        store.claim_message()                                # bekçi turu açtı; yönetici çalışıyor
        store.add_message('bana bir port aç')
        self.assertEqual(self.run_hook(call, self.tree), '')  # worker proje sahibinin mesajını almaz
        self.assertEqual(self.run_hook(dict(call, agent_id='a1', agent_type='designer')), '')
        text = self.added(self.run_hook(call))
        self.assertIn('bana bir port aç', text)
        self.assertEqual([m['status'] for m in store.messages()], ['isleniyor', 'iletildi'])
        self.assertEqual(self.run_hook(call), '')            # aynı mesaj ikinci kez iletilmez
        self.assertIsNone(store.claim_message())             # bekçi de onu yeniden çalıştırmaz
        # Engellenen komutta mesaj iletilmez; bir sonraki çağrıya kalır.
        store.add_message('ikinci')
        denied = json.loads(self.run_hook(dict(call, tool_input={'command': 'cat .env'})))
        self.assertEqual(denied['hookSpecificOutput']['permissionDecision'], 'deny')
        self.assertEqual(store.messages()[-1]['status'], 'bekliyor')

    def test_without_a_keeper_the_message_reaches_the_manager_at_the_desk(self):
        store = hook.board_store(self.root)
        call = {'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'tool_input': {'command': 'ls'}, 'session_id': 'm'}
        store.add_message('durumu özetle')
        self.assertEqual(self.run_hook(call, self.tree), '')  # worker almaz
        self.assertIn('durumu özetle', self.added(self.run_hook(call)))
        self.assertEqual([m['status'] for m in store.messages()], ['iletildi'])
        # Tur biterken bekleyen mesaj yöneticiyi durdurmaz; proje sahibinin bir sonraki sözünde de eklenir.
        store.add_message('bir de testleri çalıştır')
        stopped = json.loads(self.run_hook({'hook_event_name': 'Stop', 'session_id': 'm'}))
        self.assertEqual(stopped['decision'], 'block')
        self.assertIn('testleri çalıştır', stopped['reason'])
        store.add_message('üçüncü')
        self.assertIn('üçüncü', self.added(self.run_hook({'hook_event_name': 'UserPromptSubmit', 'session_id': 'm', 'prompt': 'selam'})))
        self.assertEqual({m['status'] for m in store.messages()}, {'iletildi'})

    def test_with_the_board_open_the_desk_manager_is_asked_to_listen_before_stopping(self):
        store = hook.board_store(self.root)
        self.assertEqual(self.run_hook({'hook_event_name': 'Stop', 'session_id': 'm'}), '')   # pano kapalı: istenmez
        write_json(store.path('bekci.json'), {'pid': 1, 'at': time.time()})
        stopped = json.loads(self.run_hook({'hook_event_name': 'Stop', 'session_id': 'm'}))
        self.assertIn('izleme.py dinle', stopped['reason'])
        self.assertEqual(self.run_hook({'hook_event_name': 'Stop', 'session_id': 'm', 'stop_hook_active': True}), '')
        write_json(store.path('dinleyici.json'), {'pid': 1, 'at': time.time()})
        self.assertEqual(self.run_hook({'hook_event_name': 'Stop', 'session_id': 'm'}), '')   # dinliyor
        write_json(store.path('dinleyici.json'), {'pid': 1, 'at': time.time() - 60})
        with patch.dict(os.environ, {'ROKU_BEKCI': '1'}):
            self.assertEqual(self.run_hook({'hook_event_name': 'Stop', 'session_id': 'm'}), '')   # bekçinin turu dinlemez
        self.assertEqual(self.run_hook({'hook_event_name': 'Stop', 'session_id': 'w'}, self.tree), '')   # worker dinlemez

    def test_the_manager_turn_leaves_a_trace_the_keeper_can_read(self):
        store = hook.board_store(self.root)
        self.assertFalse(store.manager_busy())
        self.run_hook({'hook_event_name': 'UserPromptSubmit', 'session_id': 'm', 'prompt': 'selam'})
        self.assertTrue(store.manager_busy())                # tur başladı: bekçi mesajı almaz
        self.run_hook({'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'tool_input': {'command': 'ls'}, 'session_id': 'm', 'agent_id': 'a1'})
        self.assertTrue(store.manager_busy())
        store.add_message('bekleyen')
        self.run_hook({'hook_event_name': 'Stop', 'session_id': 'm'})   # bekleyen mesaj turu sürdürür
        self.assertTrue(store.manager_busy())
        self.run_hook({'hook_event_name': 'Stop', 'session_id': 'm', 'agent_id': 'a1'})
        self.assertTrue(store.manager_busy())                # alt agent'ın durması turu bitirmez
        self.run_hook({'hook_event_name': 'Stop', 'session_id': 'm'})
        self.assertFalse(store.manager_busy())               # tur bitti: bekçi yeni mesajı alabilir

    def test_a_session_keeps_its_role_when_a_command_runs_elsewhere(self):
        self.lane()
        store = hook.board_store(self.root)
        store.set_worker('yazar-g2', 'G2', 'gpt-x', 'high', 2, 'calisiyor', None)
        self.run_hook({'session_id': 'c-9', 'hook_event_name': 'SessionStart', 'source': 'startup'}, self.tree, 'codex')
        call = {'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'tool_input': {'command': 'git push'}}
        # Lane'de başlayan oturum ana klasörde komut çalıştırsa da worker'dır: adı ve engeli değişmez.
        denied = json.loads(self.run_hook(dict(call, session_id='c-9'), self.root, 'codex'))
        self.assertEqual(denied['hookSpecificOutput']['permissionDecision'], 'deny')
        self.assertEqual(store.activity()['items'][-1]['who'], 'yazar-g2')
        self.assertFalse((self.root / '.roku-local/izleme/nabiz/yonetici').exists())
        # Ana klasörde başlayan oturum lane klasöründe komut çalıştırsa da yöneticidir.
        self.run_hook({'session_id': 'm-1', 'hook_event_name': 'SessionStart', 'source': 'startup'})
        self.run_hook(dict(call, session_id='m-1', tool_input={'command': 'ls'}), self.tree)
        self.assertEqual(store.activity()['items'][-1]['who'], 'yönetici')
        self.assertEqual({w['worker'] for w in store.snapshot()['workers']}, {'yazar-g2'})

    def test_parallel_workers_of_one_task_bind_to_the_row_they_are_named_for(self):
        self.lane()
        store = hook.board_store(self.root)
        store.set_worker('g2-guvenlik', 'G2', 'gpt-x', 'high', 2, 'calisiyor', None)
        store.set_worker('g2-mobil', 'G2', 'gpt-x', 'high', 2, 'calisiyor', None)
        with patch.dict(os.environ, {'ROKU_SATIR': 'g2-guvenlik'}):
            self.run_hook({'session_id': 'c-a', 'hook_event_name': 'SessionStart', 'source': 'startup'}, self.tree, 'codex')
        rows = {w['worker']: w.get('pulse') for w in store.snapshot()['workers']}
        self.assertEqual(rows, {'g2-guvenlik': 'c-a', 'g2-mobil': None})

    def test_the_board_tells_when_the_managers_session_is_not_linked(self):
        import time
        store = hook.board_store(self.root)
        self.assertIsNone(store.snapshot()['managerLinked'])
        with patch('pathlib.Path.cwd', return_value=self.tree):
            store.manager_wrote()                              # worker'ın komutu yönetici sayılmaz
        self.assertIsNone(store.snapshot()['managerLinked'])
        # Test takımı bir lane ağacının içinden de koşulur (kapı); "yöneticinin komutu" ana kökten çalışmış gibi sınanır.
        with patch('pathlib.Path.cwd', return_value=self.root):
            store.manager_wrote()                              # hook izi olmadan panoya yazıldı
        self.assertIs(store.snapshot()['managerLinked'], False)
        self.run_hook({'session_id': 'm', 'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'tool_input': {'command': 'ls'}})
        with patch('pathlib.Path.cwd', return_value=self.root):
            store.manager_wrote()
        self.assertIs(store.snapshot()['managerLinked'], True)
        marker = self.root / '.roku-local/izleme/nabiz/yonetici'
        os.utime(marker, (time.time() - 900, time.time() - 900))
        self.assertIs(store.snapshot()['managerLinked'], False)

    def test_a_workers_moves_carry_its_board_name(self):
        self.lane()
        store = hook.board_store(self.root)
        store.set_worker('tasarimci-g2', 'G2', 'sonnet', 'high', 2, 'calisiyor', 'başlatıldı', agent='designer')
        sub = {'agent_type': 'designer', 'agent_id': 'a1', 'session_id': 's-1'}
        self.run_hook(dict(sub, hook_event_name='SubagentStart'))
        self.run_hook(dict(sub, hook_event_name='PreToolUse', tool_name='Read', tool_input={'file_path': 'x.md'}))
        self.assertEqual({i['who'] for i in store.activity()['items']}, {'tasarimci-g2'})

    def test_codex_workers_interim_words_are_read_from_their_transcript(self):
        self.lane()
        rollout = Path(self.tmp.name) / 'rollout.jsonl'
        rollout.write_text('\n'.join(json.dumps(r, ensure_ascii=False) for r in [
            {'type': 'response_item', 'payload': {'type': 'message', 'role': 'developer', 'content': [{'type': 'input_text', 'text': 'sistem talimatı'}]}},
            {'type': 'response_item', 'payload': {'type': 'reasoning', 'summary': [], 'encrypted_content': 'x'}},
            {'type': 'response_item', 'payload': {'type': 'message', 'role': 'assistant', 'phase': 'commentary',
                                                 'content': [{'type': 'output_text', 'text': 'Önce sözleşmedeki ölçüleri paketle karşılaştırıyorum.'}]}},
        ]) + '\n')
        self.run_hook({'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'tool_input': {'command': 'git show'},
                       'session_id': 'c1', 'transcript_path': str(rollout)}, self.tree, 'codex')
        items = hook.board_store(self.root).activity()['items']
        self.assertEqual([(i['who'], i['kind'], i['text']) for i in items],
                         [('lane-odeme', 'mesaj', 'Önce sözleşmedeki ölçüleri paketle karşılaştırıyorum.'), ('lane-odeme', 'arac', 'git show')])

    def test_live_activity_keeps_only_the_last_moves_and_hides_secrets(self):
        transcript = Path(self.tmp.name) / 'dokum.jsonl'
        transcript.write_text('\n'.join(json.dumps(r, ensure_ascii=False) for r in [
            {'type': 'assistant', 'uuid': 'a1', 'message': {'role': 'assistant', 'content': [
                {'type': 'thinking', 'thinking': 'iç düşünce'}, {'type': 'text', 'text': 'Önce testleri çalıştırıyorum.'}]}},
            {'type': 'user', 'uuid': 'u0', 'message': {'role': 'user', 'content': 'gizli istek metni'}},
        ]) + '\n')
        base = {'session_id': 's-1', 'transcript_path': str(transcript)}
        self.run_hook(dict(base, hook_event_name='UserPromptSubmit', prompt='Sayacı düzelt'))
        self.run_hook(dict(base, hook_event_name='PreToolUse', tool_name='Bash', tool_input={
            'command': 'curl -H "Authorization: Bearer abc123def456" https://x.test && API_KEY=supersecretvalue ./calis ghp_abcdefghijklmnopqrstuvwxyz0123'}))
        self.run_hook(dict(base, hook_event_name='PreToolUse', tool_name='Write', tool_input={'file_path': 'src/sayac.py', 'content': 'DOSYA İÇERİĞİ'}))
        store = hook.board_store(self.root)
        items = store.activity()['items']
        self.assertEqual([(i['kind'], i['label']) for i in items], [('istek', 'Proje sahibi'), ('mesaj', 'Mesaj'), ('arac', 'Bash'), ('arac', 'Write')])
        self.assertEqual((items[1]['text'], items[3]['text'], items[0]['who']), ('Önce testleri çalıştırıyorum.', 'src/sayac.py', 'yönetici'))
        raw = (self.root / '.roku-local/izleme/hareketler.json').read_text()
        for secret in ('abc123def456', 'supersecretvalue', 'ghp_abcdefghij', 'DOSYA İÇERİĞİ', 'iç düşünce', 'gizli istek metni'):
            self.assertNotIn(secret, raw)
        self.assertIn('curl -H', items[2]['text'])
        # Aynı söz ikinci kez yazılmaz; diskte yalnız son on hareket kalır, sıra numarası kesintisiz artar.
        for n in range(15):
            self.run_hook(dict(base, hook_event_name='PreToolUse', tool_name='Read', tool_input={'file_path': f'dosya-{n}.md'}))
        view = store.activity()
        self.assertEqual((len(view['items']), view['seq'], view['items'][-1]['text']), (10, 19, 'dosya-14.md'))
        self.assertEqual(sum(i['kind'] == 'mesaj' for i in view['items']), 0)
        self.assertEqual([i['seq'] for i in store.activity(after=17)['items']], [18, 19])
        # Her agent'ın son on hareketi ayrı tutulur; alt agent çalışırken ana dökümden okunan söz yöneticiye yazılır.
        with transcript.open('a') as stream:
            stream.write(json.dumps({'type': 'assistant', 'uuid': 'a9', 'message': {'content': [{'type': 'text', 'text': 'Tasarımcıyı başlatıyorum.'}]}}, ensure_ascii=False) + '\n')
        sub = dict(base, agent_type='designer', agent_id='x1')
        self.run_hook(dict(sub, hook_event_name='SubagentStart'))
        for n in range(12):
            self.run_hook(dict(sub, hook_event_name='PreToolUse', tool_name='Read', tool_input={'file_path': f'tasarim-{n}.md'}))
        items = store.activity()['items']
        self.assertEqual({w: sum(i['who'] == w for i in items) for w in ('yönetici', 'designer')}, {'yönetici': 10, 'designer': 10})
        self.assertEqual([i['who'] for i in items if i['text'] == 'Tasarımcıyı başlatıyorum.'], ['yönetici'])
        # Çalışan alt agent'ın kendi dökümü ana dökümün yanındadır; ara sözleri oradan, kendi adıyla gelir.
        side = transcript.with_suffix('') / 'subagents'
        side.mkdir(parents=True)
        (side / 'agent-x1.jsonl').write_text(json.dumps({'type': 'assistant', 'uuid': 's1', 'message': {'content': [
            {'type': 'thinking', 'thinking': 'gizli düşünce'}, {'type': 'text', 'text': 'Paketin renk kurallarını okuyorum.'}]}}, ensure_ascii=False) + '\n')
        self.run_hook(dict(sub, hook_event_name='PreToolUse', tool_name='Read', tool_input={'file_path': 'renk.md'}))
        items = store.activity()['items']
        self.assertEqual([i['who'] for i in items if i['text'] == 'Paketin renk kurallarını okuyorum.'], ['designer'])
        self.assertNotIn('gizli düşünce', (self.root / '.roku-local/izleme/hareketler.json').read_text())
        self.assertEqual(hook.mask('uzun bir komut ' * 100)[-1], '…')
        said = hook.mask('## Başlık\n\n- bir   madde\n- TOKEN=abcdef123456\n\n\n\nson', hook.ACTIVITY_SAID, lines=True)
        self.assertEqual(said, '## Başlık\n\n- bir madde\n- TOKEN=•••\n\nson')  # söz satırlarını korur, sır yine örtülür
        plain = 'codex exec --skip-git-repo-check -m gpt --dangerously-bypass-hook-trust; pkill -f skeleton-server-process'
        self.assertEqual(hook.mask(plain), plain)  # sıradan bayrak ve kelimeler belirteç sanılmaz
        for token in ('sk-ant-abcdefghijklmnop1234', 'sk_live_abcdefghijklmnop', 'ghp_abcdefghijklmnop1234'):
            self.assertNotIn(token, hook.mask('x ' + token))
        long_path = 'D=/Users/kisi/Downloads/figma-landing-motion-story; ls apps/site/bilesenler/kahraman/klipler/demo'
        self.assertEqual(hook.mask(long_path), long_path)  # uzun dosya yolu belirteç sanılmaz
        self.assertNotIn('A1b2', hook.mask('x ' + 'A1b2C3d4' * 6))
        for leaky in ('psql postgres://admin:hunter2pass@db.test/x', 'git clone https://kisi:hunter2pass@github.com/a/b', 'curl -u admin:hunter2pass https://x.test',
                      'curl -d \'{"password":"hunter2pass"}\' https://x.test', 'PASSWORD="benim hunter2pass uzun sifrem" ./calis',
                      'mysql -u root -phunter2pass db', 'sshpass -p hunter2pass ssh x', 'curl https://x.test/a?token=hunter2pass&b=1'):
            self.assertNotIn('hunter2pass', hook.mask(leaky), leaky)
        # Birden çok oturumun uzun dökümleri sırayla yazarken eski söz yeniden gelmez.
        others = []
        for n in range(2):
            path = Path(self.tmp.name) / f'uzun-{n}.jsonl'
            path.write_text(''.join(json.dumps({'type': 'assistant', 'uuid': f'{n}-{i}', 'message': {'content': [{'type': 'text', 'text': f'söz {n}-{i}'}]}}, ensure_ascii=False) + '\n' for i in range(80)))
            others.append({'session_id': f'o{n}', 'transcript_path': str(path)})
        for other in others:  # ilk bakış: yalnız dökümün sonu
            self.run_hook(dict(other, hook_event_name='PreToolUse', tool_name='Read', tool_input={'file_path': 'a'}))
        before = store.activity()['seq']
        for _ in range(5):
            for other in others:
                self.run_hook(dict(other, hook_event_name='PreToolUse', tool_name='Read', tool_input={'file_path': 'a'}))
        self.assertEqual(store.activity()['seq'] - before, 10)

    def test_unfinished_stop_is_called_out_once_and_sessions_are_journaled(self):
        import subprocess
        self.lane()
        store = hook.board_store(self.root)
        self.assertEqual(self.run_hook({'hook_event_name': 'Stop', 'session_id': 's1'}), '')
        store.add_question('Q1', 'Hangi sağlayıcı?', 'Bağlam', ['A', 'B'], 'A')
        out = json.loads(self.run_hook({'hook_event_name': 'Stop', 'session_id': 's1'}))
        self.assertEqual(out['decision'], 'block')
        self.assertIn('cevaplar --bekle', out['reason'])
        # Aynı durakta ikinci kez karışılmaz: döngü olmaz.
        self.assertEqual(self.run_hook({'hook_event_name': 'Stop', 'session_id': 's1', 'stop_hook_active': True}), '')
        git = lambda *a: subprocess.run(['git', '-C', str(self.tree), '-c', 'user.name=T', '-c', 'user.email=t@example.com', *a],
                                        check=True, capture_output=True, text=True)
        git('init', '-b', 'lane')
        (self.tree / '.gitignore').write_text('.roku/\n')
        git('add', '-A'); git('commit', '-m', 'ilk')
        self.assertEqual(self.run_hook({'hook_event_name': 'Stop', 'session_id': 'w1'}, self.tree), '')
        (self.tree / 'yarim.txt').write_text('x')
        out = json.loads(self.run_hook({'hook_event_name': 'Stop', 'session_id': 'w1'}, self.tree))
        self.assertIn('kaydedilmemiş değişiklik', out['reason'])
        self.assertEqual(self.run_hook({'hook_event_name': 'Stop', 'session_id': 'w1', 'stop_hook_active': True}, self.tree), '')
        # Günlük: mesaj içeriği yok; token dökümden okunur, okunamazsa boş kalır.
        transcript = Path(self.tmp.name) / 'dokum.jsonl'
        transcript.write_text('\n'.join(json.dumps(x) for x in [
            {'type': 'user', 'message': {'content': 'gizli istek'}},
            {'type': 'assistant', 'message': {'id': 'm1', 'usage': {'input_tokens': 100, 'output_tokens': 20, 'cache_read_input_tokens': 900}}},
            {'type': 'assistant', 'message': {'id': 'm1', 'usage': {'input_tokens': 100, 'output_tokens': 20}}},
            {'type': 'assistant', 'message': {'id': 'm2', 'usage': {'input_tokens': 50, 'output_tokens': 5, 'cache_creation_input_tokens': 7}}}]))
        self.run_hook({'hook_event_name': 'UserPromptSubmit', 'session_id': 's2', 'prompt': 'gizli istek'})
        self.run_hook({'hook_event_name': 'Stop', 'session_id': 's2', 'stop_hook_active': True, 'transcript_path': str(transcript)})
        raw = (self.root / '.roku-local/izleme/oturumlar.jsonl').read_text()
        rows = [json.loads(line) for line in raw.splitlines()]
        self.assertNotIn('gizli', raw)
        last = rows[-1]
        self.assertEqual((last['event'], last['session'], last['role'], last['tokens']),
                         ('Stop', 's2', 'yönetici', {'input': 150, 'output': 25, 'cacheRead': 900, 'cacheWrite': 7}))
        codex = Path(self.tmp.name) / 'rollout.jsonl'
        codex.write_text('\n'.join(json.dumps({'type': 'event_msg', 'payload': {'type': 'token_count', 'info': {'total_token_usage': u}}}) for u in [
            {'input_tokens': 1000, 'cached_input_tokens': 600, 'output_tokens': 10},
            {'input_tokens': 5000, 'cached_input_tokens': 4200, 'cache_write_input_tokens': 3, 'output_tokens': 90}]))
        self.assertEqual(hook.usage(str(codex)), {'input': 800, 'output': 90, 'cacheRead': 4200, 'cacheWrite': 3})
        self.assertIsNone(hook.usage(str(Path(self.tmp.name) / 'yok.jsonl')))
        worker = [r for r in rows if r['session'] == 'w1'][0]
        self.assertEqual((worker['role'], worker['lane'], worker['task'], worker['tokens']), ('worker', 'lane-odeme', 'G2', None))

    def test_broken_input_or_foreign_folder_never_stops_work(self):
        with patch('sys.stdin', io.StringIO('{bozuk')), patch('sys.stdout', new_callable=io.StringIO) as out:
            self.assertEqual(hook.main(['claude']), 0)
        self.assertEqual(out.getvalue(), '')
        self.assertEqual(self.run_hook({'hook_event_name': 'SessionStart'}, Path(self.tmp.name)), '')
        self.assertEqual(self.run_hook({'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'tool_input': {'command': 'git push'}},
                                       Path(self.tmp.name)), '')

    def test_shipped_settings_point_at_this_script_for_both_providers(self):
        claude = json.loads((BASE / '.claude/settings.json').read_text())['hooks']
        codex = json.loads((BASE / '.codex/hooks.json').read_text())['hooks']
        self.assertEqual(set(claude), {'SessionStart', 'PreCompact', 'UserPromptSubmit', 'PreToolUse', 'SubagentStart', 'SubagentStop', 'Stop'})
        self.assertEqual(set(codex), set(claude) - {'PreCompact'})
        for hooks, provider in ((claude, 'claude'), (codex, 'codex')):
            for groups in hooks.values():
                self.assertTrue(groups[0]['hooks'][0]['command'].endswith(f'scripts/core/hook.py" {provider}'))

    def test_model_and_effort_are_read_from_transcripts_and_shown_per_agent(self):
        claude = Path(self.tmp.name) / 'claude.jsonl'
        claude.write_text('\n'.join(json.dumps(r) for r in (
            {'type': 'user', 'message': {'content': 'x'}},
            {'type': 'assistant', 'message': {'model': 'claude-opus-5-5', 'content': []}, 'effort': 'xhigh'},
            {'type': 'assistant', 'message': {'model': '<synthetic>', 'content': []}})) + '\n')
        codex = Path(self.tmp.name) / 'codex.jsonl'
        codex.write_text(json.dumps({'type': 'turn_context', 'payload': {'model': 'gpt-6.1-sol', 'effort': 'high'}}) + '\n')
        self.assertEqual(hook.identity_of(str(claude)), {'model': 'claude-opus-5-5', 'effort': 'xhigh'})
        self.assertEqual(hook.identity_of(str(codex)), {'model': 'gpt-6.1-sol', 'effort': 'high'})
        self.run_hook({'hook_event_name': 'Stop', 'transcript_path': str(claude)})
        self.run_hook({'hook_event_name': 'Stop', 'transcript_path': str(codex)}, self.tree / '.roku')
        # Dökümü olmayan alt agent profilinden ve model politikasından bilinir; panoda "politika" diye işaretlenir.
        (self.root / '.claude/agents').mkdir(parents=True)
        (self.root / '.claude/agents/verifier.md').write_text('---\nname: verifier\nmodel: claude-sonnet-5-5\n---\n')
        (self.root / 'orchestration/policies').mkdir(parents=True)
        (self.root / 'orchestration/policies/models.json').write_text(json.dumps({'roles': {'verifier': {'effort': 'medium'}}}))
        self.run_hook({'hook_event_name': 'SubagentStart', 'agent_type': 'verifier', 'agent_id': 'a1'})
        sys.path.insert(0, str(BASE / 'scripts/izleme'))
        import importlib.util  # tam keşifte `izleme` adı test paketine çıkar; betik dosyasından yüklenir
        spec = importlib.util.spec_from_file_location('pano_izleme', BASE / 'scripts/izleme/izleme.py')
        izleme = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(izleme)
        agents = izleme.Store(self.root).activity()['agents']
        self.assertEqual((agents['yönetici']['model'], agents['yönetici']['effort'], agents['yönetici']['kaynak']), ('claude-opus-5-5', 'xhigh', 'dokum'))
        self.assertEqual((agents['lane-odeme']['model'], agents['lane-odeme']['effort']), ('gpt-6.1-sol', 'high'))
        self.assertEqual((agents['verifier']['model'], agents['verifier']['effort'], agents['verifier']['kaynak']), ('claude-sonnet-5-5', 'medium', 'politika'))


if __name__ == '__main__':
    unittest.main()
