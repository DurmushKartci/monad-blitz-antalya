"""Kayıt şablonlarının gerçek hedef konumunda link/üstüne yazma sözleşmesi."""
from pathlib import Path
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import uuid

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/core'))
import roku_project as project
from scripts.izleme.bilgi_grafi import markdown_links


class RecordTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve()
        shutil.copytree(ROOT / 'templates', self.root / 'templates')
        project.write_json(self.root / '.roku/project.json', {'localProjectId': str(uuid.uuid4())})
        for folder, _ in project.RECORD_TYPES.values():
            project.write_text(self.root / folder / 'README.md', '# İndeks\n')
        project.write_text(self.root / 'tasks/RP1.md', '# Görev\n')
        self.env = patch.dict(os.environ, {'ROKU_PROJECT_STATE_DIR': str(self.root / 'runtime')})
        self.env.start()
        self.addCleanup(self.env.stop)

    def test_all_record_types_links_and_indexes(self):
        from urllib.parse import urlsplit
        for kind, (folder, template) in project.RECORD_TYPES.items():
            with self.subTest(kind=kind):
                identifier = 'S-01-ornek' if kind == 'decision' else 'RP1'
                result = project.new_record(self.root, kind, identifier, 'RP1')
                target = self.root / result['path']
                content = target.read_text()
                self.assertNotIn('{{', content)
                self.assertIn(f']({target.name})', (self.root / result['index']).read_text())
                # Each original link resolves to the same repository target after rendering.
                original = markdown_links((self.root / 'templates' / template).read_text())
                rendered = markdown_links(content)
                self.assertEqual([(self.root / 'templates' / urlsplit(t).path).resolve() for t in original],
                                 [(target.parent / urlsplit(t).path).resolve() for t in rendered[:-1]])
                self.assertEqual((target.parent / rendered[-1]).resolve(), self.root / 'tasks/RP1.md')
                before = target.read_bytes()
                index_before = (self.root / result['index']).read_bytes()
                with self.assertRaises(ValueError):
                    project.new_record(self.root, kind, identifier)
                self.assertEqual(target.read_bytes(), before)
                self.assertEqual((self.root / result['index']).read_bytes(), index_before)

    def test_test_folders_named_after_python_modules_are_reported(self):
        for name in ('site', 'odeme'):
            (self.root / 'tests' / name).mkdir(parents=True)
        self.assertEqual(project.shadowed_test_packages(self.root),
                         ["Test klasörü adı Python'un kendi modülüyle çakışıyor: tests/site (başka ad ver, ör. tests/site_testleri)"])
        self.assertEqual(project.shadowed_test_packages(self.root / 'yok'), [])

    def test_reject_traversal_missing_task_and_symlink(self):
        for identifier in ['../escape', '/tmp/escape', 'x/y', '.']:
            with self.assertRaises(ValueError):
                project.new_record(self.root, 'brief', identifier)
        with self.assertRaises(ValueError):
            project.new_record(self.root, 'run', 'R1', 'missing')
        outside = self.root / 'other'
        outside.mkdir()
        shutil.rmtree(self.root / 'archive')
        (self.root / 'archive').symlink_to(outside)
        with self.assertRaises(ValueError):
            project.new_record(self.root, 'archive', 'R1')
        self.assertEqual(list(outside.iterdir()), [])

    def test_cli_is_available_from_outside_repository(self):
        result = subprocess.run([sys.executable, str(ROOT / 'scripts/core/roku_project.py'),
                                 '--root', str(self.root), 'new-record', '--type', 'brief',
                                 '--id', 'RP1', '--task', 'RP1'], cwd=self.root, text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)['path'], 'orchestration/briefs/RP1.md')

    def test_failed_pipeline_cannot_pass_gate(self):
        result = subprocess.run(['bash', '-c', 'set -o pipefail; python3 -c "raise SystemExit(7)" 2>&1 | tail -3'],
                                text=True, capture_output=True)
        self.assertEqual(result.returncode, 7)
