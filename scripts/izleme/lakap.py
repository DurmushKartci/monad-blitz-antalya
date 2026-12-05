"""Worker lakapları: her worker'a görevine, işin boyutuna, sağlayıcısına, modeline ve effort'una göre kendiliğinden
verilen kısa, eğlenceli bir ad (Novi, Zarex, Lumira gibi).

Lakap yalnız görünen addır; worker'ın kimliği (`worker` alanı, hook eşleşmesi, lane adı) değişmez. Aynı girdi her
zaman aynı lakabı verir; panonun her sayfası ve her yenileme aynı adı gösterir.

Ad nasıl kurulur:
- **Sağlayıcı ilk heceyi seçer:** Claude yumuşak (l, m, n, v), Codex keskin (k, z, t, x) seslerle başlar.
- **Effort hece sayısını seçer:** low ve medium iki, high ve üstü üç hece.
- **Boyut son heceyi seçer:** küçük iş sevimli (-pi, -mi), normal iş akıcı (-na, -ra), büyük iş güçlü (-lux, -rex) biter.
- **Görev, model ve worker adı** aynı aile içinde hangi hecelerin geleceğini belirler.
Sık kullanılan gerçek adlar ve kötü anlama gelebilecek sözcükler atlanır; o zaman sıradaki aday alınır.
"""
from __future__ import annotations

import hashlib

START = {
    'claude': ('No', 'Lu', 'Mi', 'Ve', 'Ri', 'Lo', 'Ny', 'Sel', 'Lys', 'Vel', 'Mo', 'Nim'),
    'codex': ('Ko', 'Zi', 'Ty', 'Dax', 'Kai', 'Za', 'Dex', 'Ox', 'Ky', 'Tez', 'Zu', 'Tri'),
    'diger': ('Pi', 'Ju', 'Fe', 'Wo', 'Ya', 'Qui', 'Bri', 'Fi'),
}
MIDDLE = ('va', 'li', 'ro', 'me', 'ny', 'si', 'ta', 'zo', 'ri', 'lu', 'mi', 'no')
END = {
    'kucuk': ('pi', 'mi', 'li', 'bo', 'ni', 'zu', 'vi', 'po'),
    'normal': ('na', 'ra', 'va', 'la', 'ka', 'sa', 'lo', 'ne'),
    'buyuk': ('lux', 'rex', 'nox', 'dor', 'zan', 'tor', 'vex', 'ron'),
}
THREE = {'high', 'xhigh', 'max', 'yuksek'}
# Çok yaygın gerçek adlar ve sakıncalı sözcükler: üretilen ad bunlardan biriyse ya da biriyle başlıyorsa atlanır.
TAKEN = {'luna', 'mira', 'nora', 'sara', 'lola', 'rina', 'mina', 'lina', 'nina', 'dora', 'zara', 'kara', 'lisa', 'rosa',
         'vera', 'mila', 'lena', 'tina', 'dana', 'mona', 'nova', 'vina', 'kina', 'tara', 'zana', 'mima', 'rana', 'lara',
         'riva', 'mola', 'kala', 'dala', 'tala', 'kana', 'kasa', 'masa', 'tana', 'tasa', 'vana', 'nana', 'momo', 'kiki',
         'toto', 'mimi', 'lili', 'nini', 'zizi', 'didi', 'titi', 'koko', 'lulu', 'vivi', 'pipi', 'popo', 'bobo', 'kaka',
         # gündelik Türkçe sözcükler: lakap bir eşyaya ya da sıfata benzemesin
         'kilo', 'kisa', 'kola', 'koni', 'moka', 'zina', 'kira', 'tava', 'dava', 'dama', 'dami', 'koka', 'sila', 'kale',
         'veda', 'kova', 'kara', 'zira', 'dana', 'kira', 'tane', 'zane', 'kane', 'mine', 'nane', 'lane', 'kilim', 'zilo',
         'kazan', 'kador', 'kotor', 'tora', 'nota', 'mira', 'lira', 'liva', 'rota', 'kina', 'zona', 'kona', 'kosa'}
RUDE = ('sik', 'bok', 'got', 'pic', 'yar', 'amc', 'orosp', 'kahp', 'pezev', 'ibne', 'gay', 'meme', 'dick', 'cock', 'cum',
        'fuck', 'shit', 'nazi', 'kill', 'dead', 'olu', 'oldu')


def provider_of(model: str) -> str:
    name = (model or '').lower()
    if 'claude' in name or any(k in name for k in ('opus', 'sonnet', 'haiku', 'fable')):
        return 'claude'
    if 'gpt' in name or 'codex' in name or name.startswith('o'):
        return 'codex'
    return 'diger'


def _ok(name: str) -> bool:
    low = name.lower()
    return 3 <= len(low) <= 9 and low not in TAKEN and not any(low.startswith(t) for t in TAKEN if len(t) >= 4 and len(low) <= len(t) + 1) \
        and not any(bad in low for bad in RUDE)


def candidates(task: str, size: str, model: str, effort: str, worker: str = ''):
    """Aynı girdi için sıralı aday lakaplar; ilk uygun olan kullanılır."""
    family, ending = START[provider_of(model)], END.get(size if size in END else 'normal')
    three = (effort or '').lower() in THREE
    for salt in range(64):
        digest = hashlib.sha256(f'{task}|{worker}|{model}|{effort}|{size}|{salt}'.encode()).digest()
        parts = [family[digest[0] % len(family)]]
        if three:
            parts.append(MIDDLE[digest[1] % len(MIDDLE)])
        parts.append(ending[digest[2] % len(ending)])
        name = ''.join(parts)
        low = [x.lower() for x in parts]
        if any(a == b or a[-1] == b[0] for a, b in zip(low, low[1:])):
            continue  # hece tekrarı ya da aynı harf yan yana gelmesin (Lolo, Dexxa)
        if _ok(name):
            yield name


def lakap(task: str, size: str, model: str, effort: str, worker: str = '', taken=()) -> str:
    used = {t.lower() for t in taken}
    for name in candidates(task, size, model, effort, worker):
        if name.lower() not in used:
            return name
    return worker or task  # uygun aday kalmazsa teknik ad görünür


def assign(workers, sizes):
    """Panodaki worker satırlarına lakap ekler; aynı anda görünen iki worker aynı lakabı almaz."""
    used = []
    for row in workers:
        row['lakap'] = lakap(row.get('task', ''), sizes.get(row.get('task'), 'normal'), row.get('model', ''),
                             row.get('effort', ''), row.get('worker', ''), used)
        used.append(row['lakap'])
    return workers
