from pathlib import Path
import sys
import unittest

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE / 'scripts/izleme'))
import lakap  # noqa: E402

MODELS = ('claude-sonnet-5-5', 'claude-opus-5-5', 'gpt-6.1-sol', 'gpt-6-astra')
EFFORTS = ('low', 'medium', 'high', 'xhigh')
SIZES = ('kucuk', 'normal', 'buyuk')


class NicknameCase(unittest.TestCase):
    def names(self):
        for n in range(40):
            for model in MODELS:
                for effort in EFFORTS:
                    for size in SIZES:
                        yield f'T{n}', size, model, effort, lakap.lakap(f'T{n}', size, model, effort, 'implementer')

    def test_same_input_same_name_and_shape_follows_the_inputs(self):
        self.assertEqual(lakap.lakap('GG1', 'normal', 'gpt-6.1-sol', 'medium', 'w'), lakap.lakap('GG1', 'normal', 'gpt-6.1-sol', 'medium', 'w'))
        for task, size, model, effort, name in self.names():
            self.assertTrue(name[0].isupper() and name.isalpha() and 3 <= len(name) <= 9, name)
            self.assertTrue(name.startswith(lakap.START[lakap.provider_of(model)]), (name, model))   # sağlayıcı ilk heceyi seçer
            self.assertTrue(name.lower().endswith(lakap.END[size]), (name, size))                  # boyut son heceyi seçer

    def test_no_common_names_words_or_rude_parts(self):
        for *_, name in self.names():
            low = name.lower()
            self.assertNotIn(low, lakap.TAKEN)
            self.assertFalse(any(bad in low for bad in lakap.RUDE), name)

    def test_workers_shown_together_get_different_names(self):
        rows = [{'worker': f'w{i}', 'task': 'KT1', 'model': 'gpt-6.1-sol', 'effort': 'low'} for i in range(12)]
        lakap.assign(rows, {'KT1': 'kucuk'})
        self.assertEqual(len({r['lakap'] for r in rows}), 12)


if __name__ == '__main__':
    unittest.main()
