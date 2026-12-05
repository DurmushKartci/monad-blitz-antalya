"""RP9: dosya grafı sözleşmesi, kapsam ve sınırlı okuma."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/core'))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/izleme'))
from bilgi_grafi import build_graph, LIMIT, markdown_links


class GraphTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve()
        files = {
            'README.md': '# Giriş\n[a](a.md) [alt](alt/) [py](tool.py) [yok](yok.md) '
                         '[web](https://example.com) [mail](mailto:a@example.com) '
                         '[dış](../x.md) [çapa](#başlık) [encoded](not%20bir.md#çapa) '
                         '[dizin](bos/)\n![resim](image.png)\n```md\n[kod](kod.md)\n```\n'
                         '~~~md\n[kod2](kod2.md)\n~~~\n',
            'a.md': '# A\n[b](b.md#b) [b tekrar](b.md)',
            'b.md': '# B', 'alt/README.md': '# Alt', 'tool.py': 'pass',
            'not bir.md': '# Kodlu yol', 'yetim.md': '# Yetim',
            'c.md': '[d](d.md)', 'd.md': '[c](c.md)',
            '.agents/skills/kopya.md': '# Kopya\n[b](../../b.md)',
            '.claude/skills/kopya.md': '# Kopya',
            '.git/gizli.md': '# Gizli', 'node_modules/gizli.md': '# Gizli',
            '.worktrees/gizli.md': '# Gizli', '.roku-local/gizli.md': '# Gizli',
            '__pycache__/gizli.md': '# Gizli', '.venv/gizli.md': '# Gizli',
            'buyuk.md': 'x' * (LIMIT + 1) + '[taranmamalı](hayalet.md)',
        }
        for path, content in files.items():
            p = self.root / path
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(content, encoding='utf-8')
        (self.root / 'bos').mkdir()

    def test_exact_stats_and_flags(self):
        graph = build_graph(self.root)
        self.assertEqual(graph['stats'], {'md': 9, 'nodes': 12, 'edges': 9,
                         'reachable': 8, 'unreachable': 4, 'orphans': 2,
                         'deadEnds': 5, 'broken': 1, 'external': 3, 'excludedCopies': 2})
        nodes = {n['id']: n for n in graph['nodes']}
        self.assertEqual(nodes['README.md']['title'], 'Giriş')
        self.assertFalse(nodes['README.md']['orphan'])
        self.assertTrue(nodes['b.md']['deadEnd'])
        self.assertTrue(nodes['yetim.md']['orphan'])
        self.assertFalse(nodes['c.md']['reachable'])
        self.assertFalse(nodes['c.md']['orphan'])
        self.assertEqual(nodes['alt/README.md']['group'], 'alt')
        self.assertEqual(nodes['tool.py']['type'], 'dosya')
        self.assertEqual(nodes['tool.py']['extension'], '.py')
        self.assertEqual(nodes['bos']['type'], 'dizin')
        self.assertEqual(nodes['yok.md']['type'], 'kırık')
        self.assertTrue(nodes['buyuk.md']['large'])
        self.assertNotIn('hayalet.md', nodes)
        self.assertEqual(nodes['a.md']['out'], 1)  # Aynı yönlü ilişki tek kenar.
        self.assertEqual(nodes['b.md']['in'], 1)
        self.assertEqual([e for e in graph['edges'] if e['broken']],
                         [{'source': 'README.md', 'target': 'yok.md', 'broken': True}])
        for n in ['image.png', 'kod.md', 'kod2.md']:
            self.assertNotIn(n, nodes)
        self.assertTrue(nodes['not bir.md']['reachable'])
        self.assertNotIn(str(self.root), json.dumps(graph))
        self.assertTrue(all(not Path(n['id']).is_absolute() for n in graph['nodes']))

    def test_copies_opt_in(self):
        graph = build_graph(self.root, True)
        self.assertEqual(graph['stats'], {'md': 11, 'nodes': 14, 'edges': 10,
                         'reachable': 8, 'unreachable': 6, 'orphans': 4,
                         'deadEnds': 6, 'broken': 1, 'external': 3, 'excludedCopies': 0})
        self.assertTrue(any(n['id'] == '.agents/skills/kopya.md' for n in graph['nodes']))

    def test_excluded_targets_and_symlink_escape(self):
        with tempfile.TemporaryDirectory() as outside:
            secret = Path(outside) / 'dis.md'
            secret.write_text('# Dış başlık', encoding='utf-8')
            (self.root / 'escape.md').symlink_to(secret)
            (self.root / 'gizli-takma.md').symlink_to(self.root / '.git/gizli.md')
            (self.root / 'safe').mkdir()
            (self.root / 'safe/README.md').symlink_to(self.root / '.git/gizli.md')
            (self.root / 'README.md').write_text('[dış](escape.md) [gizli](.git/gizli.md) '
                                               '[kopya](.agents/skills/kopya.md) [dizin](safe)', encoding='utf-8')
            graph = build_graph(self.root)
            self.assertEqual(graph['stats']['external'], 1)
            self.assertFalse(any(n['id'] in ['escape.md', 'gizli-takma.md', '.git/gizli.md', '.agents/skills/kopya.md']
                                 for n in graph['nodes']))
            self.assertNotIn(outside, json.dumps(graph))
            self.assertNotIn('Dış başlık', json.dumps(graph, ensure_ascii=False))

    def test_empty_root(self):
        with tempfile.TemporaryDirectory() as root:
            graph = build_graph(root)
            self.assertEqual(graph['nodes'], [])
            self.assertEqual(graph['stats']['reachable'], 0)
            (Path(root) / 'a.md').write_text('[kök](README.md)', encoding='utf-8')
            self.assertEqual(build_graph(root)['stats']['reachable'], 0)

    def test_fences_titles_images_and_url_parser(self):
        self.assertEqual(markdown_links('![x](img) [a](a.md "başlık")\n'
                         '````md\n[x](x.md)\n```\n[y](y.md)\n````\n[b](b.md)\n'
                         '~~~\n[z](z.md)'), ['a.md', 'b.md'])

    def test_unclosed_brackets_linear_time(self):
        text = '[' * 100_000
        started = time.perf_counter()
        links = markdown_links(text)
        elapsed = time.perf_counter() - started
        self.assertEqual(links, [])
        self.assertLess(elapsed, 0.2)  # One run; generous relative to linear scan.

    def test_inline_link_semantics(self):
        self.assertEqual(markdown_links(
            '![image](img) ![[nested](a.md) [outer[inner](b.md) '
            '[bad]( ) [ok](c.md "title") [empty]() [last](d.md)\n'
            '[multi](e.md "title\ncontinued") [anchor](#part) '
            '[encoded](not%20bir.md#part)'),
            ['a.md', 'b.md', 'c.md', 'd.md', 'e.md', '#part', 'not%20bir.md#part'])

    def test_fifo_is_special_without_blocking(self):
        if not hasattr(os, 'mkfifo'):
            print('FIFO platform kontrolü: os.mkfifo yok; FIFO senaryosu uygulanamaz.',
                  file=sys.stderr)
            return
        os.mkfifo(self.root / 'x.md')
        command = [sys.executable, '-c',
                   'import json, sys; from bilgi_grafi import build_graph; '
                   'print(json.dumps(build_graph(sys.argv[1])))', str(self.root)]
        result = subprocess.run(command, cwd=Path(__file__).resolve().parents[2] / 'scripts/izleme',
                                capture_output=True, text=True, check=True, timeout=1)
        node = next(n for n in json.loads(result.stdout)['nodes'] if n['id'] == 'x.md')
        self.assertTrue(node['special'])
        self.assertEqual(node['out'], 0)
        self.assertEqual(node['title'], 'x.md')

    def test_opened_fd_type_rechecked_after_fifo_swap(self):
        if not hasattr(os, 'mkfifo'):
            print('FIFO platform kontrolü: os.mkfifo yok; açılış yarışı uygulanamaz.',
                  file=sys.stderr)
            return
        target = self.root / 'swap.md'
        target.write_text('# Okunmamalı')
        real_open = os.open

        def swap_open(path, flags):
            if path == target:
                target.unlink()
                os.mkfifo(target)
                self.assertTrue(flags & os.O_NONBLOCK)
            return real_open(path, flags)

        with patch('bilgi_grafi.os.open', side_effect=swap_open):
            graph = build_graph(self.root)
        node = next(n for n in graph['nodes'] if n['id'] == 'swap.md')
        self.assertTrue(node['special'])
        self.assertEqual(node['title'], 'swap.md')
        self.assertEqual(node['out'], 0)

    def test_cli_json_and_explicit_root(self):
        command = [sys.executable, str(Path(__file__).resolve().parents[2] / 'scripts/izleme/izleme.py'),
                   '--root', str(self.root), 'graf']
        result = subprocess.run(command, capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(result.stdout)['stats'], build_graph(self.root)['stats'])
        result = subprocess.run(command + ['--kopyalar'], capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(result.stdout)['stats']['excludedCopies'], 0)
        self.assertNotIn(str(self.root), result.stdout)


if __name__ == '__main__':
    unittest.main()
