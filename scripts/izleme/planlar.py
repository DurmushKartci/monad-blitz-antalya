"""Planlar: `plans/<kod>.html` dosyalarını okur, listeler ve panoda gösterilecek gövdeyi hazırlar.

Bir plan, kabuğu olmayan yalın bir HTML parçasıdır. Başındaki `<header data-plan …>`
bloğu kimliği taşır (durum, tür, tarih, başlık, özet); geri kalanı gövdedir.
"""
from __future__ import annotations

from datetime import datetime
import html
import json
from html.parser import HTMLParser
from pathlib import Path
import re
from zoneinfo import ZoneInfo

FOLDER = 'plans'
PLAN_ID = re.compile(r'P-[0-9]{2,}-[a-z0-9]+(?:-[a-z0-9]+)*')
STATUSES = ('taslak', 'onay-bekliyor', 'onayli', 'uygulaniyor', 'tamamlandi', 'iptal')
KINDS = ('software', 'research', 'marketing', 'general')
LIMIT = 2 * 1024 * 1024
HEADER = re.compile(r'<header\b([^>]*\bdata-plan\b[^>]*)>(.*?)</header>', re.S | re.I)
ATTRIBUTE = re.compile(r'data-([a-z]+)\s*=\s*"([^"]*)"', re.I)
COMMENTS = re.compile(r'<!--.*?-->', re.S)
# Plan gövdesi panoda çizilir ve içeriğini agent yazar; dış metinden etkilenmiş olabilir. Bu yüzden kara liste
# değil izin listesi uygulanır: aşağıda adı geçmeyen etiket ve nitelik sayfaya ulaşmaz.
TAGS = frozenset('section article div span p br hr h1 h2 h3 h4 h5 h6 ul ol li dl dt dd table thead tbody tfoot tr th td '
                 'caption colgroup col pre code kbd samp strong b em i u s mark small sub sup blockquote q cite abbr '
                 'details summary a img figure figcaption time del ins'.split())
VOID = frozenset(('br', 'hr', 'img', 'col'))
SKIPPED = frozenset('script style iframe object embed template noscript svg math textarea select title frame frameset '
                    'applet audio video canvas form'.split())  # içeriğiyle birlikte atılır
ATTRIBUTES = {'*': {'class', 'title', 'lang', 'dir'}, 'td': {'colspan', 'rowspan'}, 'th': {'colspan', 'rowspan', 'scope'},
              'a': {'href'}, 'img': {'src', 'alt', 'width', 'height'}, 'ol': {'start'}, 'details': {'open'},
              'time': {'datetime'}, 'col': {'span'}, 'colgroup': {'span'}}
DATA_NAME = re.compile(r'data-[a-z0-9]+(?:-[a-z0-9]+)*')
CLASSES = frozenset(('uygulanmaz',))  # planın kullanabileceği sınıflar; panonun kendi bileşen sınıfları ve id'leri plana kapalıdır
DEPTH = 200
SCHEME = re.compile(r'[a-z][a-z0-9+.-]*:')
IMAGE_DATA = re.compile(r'data:image/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]+')


def text_of(fragment):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', fragment)).split())


def safe_url(value, image):
    """Bağlantı ya da görsel adresi güvenliyse kendisi, değilse None. Şema, boşluk ve denetim karakterleri atıldıktan sonra okunur."""
    probe = re.sub(r'[\x00-\x20\x7f-\x9f\u200b-\u200f\u2028\u2029\ufeff]', '', value).lower()
    if not probe or probe.startswith(('//', '\\', '/\\')):
        return None
    if image:  # pano proje dosyası sunmaz: görsel yalnız gövdeye gömülü olabilir
        return value.strip() if IMAGE_DATA.fullmatch(probe) else None
    if SCHEME.match(probe):
        return value.strip() if probe.startswith(('http://', 'https://', 'mailto:')) else None
    return value.strip()


class _Cleaner(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.open, self.skip, self.dropped = [], [], [], 0

    def handle_starttag(self, tag, attrs):
        if self.skip:
            if tag in SKIPPED:
                self.skip.append(tag)
            return
        if tag in SKIPPED:
            self.skip.append(tag)
            self.dropped += 1
            return
        if tag not in TAGS:
            return  # bilinmeyen etiket atılır, içindeki metin kalır
        if len(self.open) >= DEPTH:
            self.dropped += 1
            return  # aşırı iç içe yapı çizilmez; metni kalır
        kept, seen = [], set()
        allowed = ATTRIBUTES['*'] | ATTRIBUTES.get(tag, set())
        for name, value in attrs:
            name, value = name.lower(), '' if value is None else value
            if name in seen or not (name in allowed or DATA_NAME.fullmatch(name)):
                continue
            if name in ('href', 'src'):
                value = safe_url(value, name == 'src')
                if value is None:
                    continue
            elif name == 'class':
                value = ' '.join(part for part in value.split() if part in CLASSES)
                if not value:
                    continue
            elif name in ('colspan', 'rowspan', 'span', 'start', 'width', 'height') and not re.fullmatch(r'[0-9]{1,4}', value):
                continue
            seen.add(name)
            kept.append(f' {name}="{html.escape(value, quote=True)}"')
        if tag == 'a' and 'href' in seen:
            kept.append(' rel="noopener noreferrer"')
        if tag == 'img' and 'src' not in seen:
            self.dropped += 1
            return  # gömülü olmayan görsel panoda gösterilemez
        self.out.append(f"<{tag}{''.join(kept)}>")
        if tag not in VOID:
            self.open.append(tag)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag in SKIPPED and self.skip:
            self.skip.pop()
        elif tag in TAGS and tag not in VOID and not self.skip and self.open and self.open[-1] == tag:
            self.open.pop()
            self.out.append(f'</{tag}>')

    def handle_endtag(self, tag):
        if self.skip:
            if tag == self.skip[-1]:
                self.skip.pop()
            return
        if tag in self.open:  # kapanmamış iç etiketler de kapatılır; karşılığı olmayan kapanış atılır
            while self.open:
                last = self.open.pop()
                self.out.append(f'</{last}>')
                if last == tag:
                    break

    def handle_data(self, data):
        if not self.skip:
            self.out.append(html.escape(data, quote=False))


def clean(body):
    """Ayıklanmış gövde ve içeriğiyle birlikte atılan parça sayısı (betik, form, SVG, kapanmamış blok…).

    Sayı panoda gösterilir: proje sahibi gördüğünü onaylar, dosyada görmediği bir parça kaldıysa bunu bilmelidir.
    """
    cleaner = _Cleaner()
    cleaner.feed(COMMENTS.sub('', body))
    cleaner.close()
    cleaner.out.extend(f'</{tag}>' for tag in reversed(cleaner.open))
    return ''.join(cleaner.out).strip(), cleaner.dropped


def sanitize(body):
    return clean(body)[0]


PLACEHOLDERS = ('Ölçülebilir sonuç', 'Makul ama bilerek yapılmayacak şey ve nedeni', 'Seçilen yaklaşım ve gerekçesi.',
                'Varsayım: doğru çıkmazsa plan değişir', 'Bittiğini neyle anlayacağız: gözlenebilir, sınanabilir ölçüt',
                'Düz dille üç dört cümle: bugün ne oluyor', 'Kullanıcının bugün yaşadığı şey', 'Karar 1: sorunun kendisi')


def digest(raw):
    """Planın onaylanan içeriğinin özeti. Defter tutma dışarıda kalır: durum niteliği, "Değişiklik günlüğü",
    "Senin kararın gereken konular" (eski planlarda "Açık sorular") bölümü ve onaydan sonra doldurulan "Görevler" tablosu. Planı ilerletmek, soruyu cevaplandı diye
    işaretlemek, açılan görevin kodunu yazmak onayı bozmaz; kapsamı, yaklaşımı ya da lane kırılımını değiştirmek bozar."""
    import hashlib
    head = HEADER.search(raw)
    body = COMMENTS.sub('', raw[:head.start()] + raw[head.end():] if head else raw)
    body = re.sub(r'<section\b[^>]*>\s*<h2[^>]*>\s*(?:Değişiklik günlüğü|Açık sorular|Senin kararın)[^<]*</h2>.*?</section>', '', body, flags=re.S)
    body = re.sub(r'<h3[^>]*>\s*Görevler\s*</h3>\s*<table\b.*?</table>', '', body, flags=re.S)
    return hashlib.sha256(' '.join(text_of(COMMENTS.sub('', body)).split()).encode('utf-8')).hexdigest()[:32]


def sections(raw):
    """Planın onaya giren bölümleri ve her birinin özeti: `{başlık: özet}`. Yeniden onayda neyin değiştiğini söylemek içindir."""
    import hashlib
    found = {}
    for block in re.findall(r'<section\b[^>]*>.*?</section>', COMMENTS.sub('', raw), flags=re.S):
        title = re.search(r'<h2[^>]*>(.*?)</h2>', block, flags=re.S)
        name = ' '.join(text_of(title.group(1)).split()) if title else ''
        if not name or name.startswith(('Değişiklik günlüğü', 'Açık sorular', 'Senin kararın')):
            continue
        block = re.sub(r'<h3[^>]*>\s*Görevler\s*</h3>\s*<table\b.*?</table>', '', block, flags=re.S)
        found[name] = hashlib.sha256(' '.join(text_of(block).split()).encode('utf-8')).hexdigest()[:16]
    head = HEADER.search(raw)
    if head:
        found['Başlık ve özet'] = hashlib.sha256(' '.join(text_of(head.group(2)).split()).encode('utf-8')).hexdigest()[:16]
    return found


SEMA = re.compile(r'<pre\b[^>]*\bdata-sema\s*=\s*"([^"]*)"[^>]*>(.*?)</pre>', re.S | re.I)
SEMA_NODE = re.compile(r'^([\w.]+)(?:\(\((.+)\)\)|\[(.+)\]|\((.+)\)|\{(.+)\})?$')
SEMA_ARROW = re.compile(r'\s*(?:-->|-\.->|---)(?:\|[^|]*\|)?\s*')


def diagram_errors(raw):
    """Plandaki şemaların çizilemeyecek satırları: `["3. şema (akis): Düğüm anlaşılamadı: …"]`.

    Çizimi tarayıcıdaki `plan.js` yapar; buradaki kurallar onun satır kurallarının aynısıdır. Yönetici panoyu
    açamadığı için şemanın çizilebildiği onaya sunulmadan önce burada sınanır."""
    problems = []
    for index, (kind, inner) in enumerate(SEMA.findall(COMMENTS.sub('', raw)), 1):
        kind = kind.strip().lower()
        lines = [line.strip() for line in html.unescape(inner).split('\n')]
        lines = [line for line in lines if line and not line.startswith('#')]
        bad, seen = None, 0
        if kind == 'akis':
            for line in lines:
                if re.fullmatch(r'yon\s+(?:LR|TB)', line, re.I):
                    continue
                group = re.fullmatch(r'grup\s+.+?:\s*(.+)', line, re.I)
                tokens = group[1].split(',') if group else SEMA_ARROW.split(line)
                wrong = next((token for token in tokens if not SEMA_NODE.fullmatch(token.strip())), None)
                if wrong is not None:
                    bad = 'Düğüm anlaşılamadı: ' + wrong.strip()
                    break
                seen += 1
            bad = bad or (None if seen else 'Şemada düğüm yok.')
        elif kind == 'sira':
            for line in lines:
                if re.match(r'katilimci:\s*.+', line, re.I):
                    continue
                if re.match(r'not:\s*.+', line, re.I) or re.fullmatch(r'.+?\s*(?:-->|->)\s*.+?:\s*.+', line):
                    seen += 1
                    continue
                bad = 'Satır anlaşılamadı: ' + line
                break
            bad = bad or (None if seen else 'Şemada mesaj yok.')
        elif kind == 'zaman':
            spans = []
            for line in lines:
                if re.match(r'birim:\s*.+', line, re.I) or re.match(r'bolum\s+.+', line, re.I):
                    continue
                found = re.fullmatch(r'.+?:\s*(\d+)(?:\s*-\s*(\d+))?\s*\*?', line)
                if not found:
                    bad = 'Satır anlaşılamadı: ' + line
                    break
                spans.append((int(found[1]), int(found[2] or found[1])))
            if not bad and not spans:
                bad = 'Zaman planında satır yok.'
            if not bad and not 1 <= max(b for _, b in spans) - min(a for a, _ in spans) + 1 <= 400:
                bad = 'Zaman aralığı çizilemeyecek kadar geniş (en çok 400 birim).'
        elif kind == 'ekran':
            for line in lines:
                if re.fullmatch(r'ekran\s+.+', line, re.I):
                    continue
                row = re.fullmatch(r'\d+:\s*(.+)', line)
                if not row:
                    bad = 'Satır anlaşılamadı: ' + line
                    break
                if not re.search(r'\[[^\]]*?\s+\d+\]', row[1]):
                    bad = 'Kutu yok: ' + line
                    break
                seen += 1
            bad = bad or (None if seen else 'Taslakta ekran yok.')
        else:
            bad = 'Bilinmeyen şema türü: ' + kind
        if bad:
            problems.append(f'{index}. şema ({kind}): {bad[:160]}')
    return problems


def unfilled(raw):
    """Şablonun yer tutucu cümlelerinden kaçı hâlâ planda duruyor."""
    words = text_of(COMMENTS.sub('', raw))
    return sum(phrase in words for phrase in PLACEHOLDERS)


def standalone(plan, static):
    """Planın pano olmadan, çift tıklayınca açılan tek dosyalık hâli: stil, yazı tipi ve şema çizimi dosyanın içindedir.

    Gövde panodaki aynı izin listesinden geçmiş hâliyle gömülür; dosya hiçbir yere bağlanmaz."""
    import base64
    static = Path(static)
    font = base64.b64encode((static / 'onest.woff2').read_bytes()).decode('ascii')
    css = (static / 'pano.css').read_text(encoding='utf-8').replace('url("/static/onest.woff2")', f'url("data:font/woff2;base64,{font}")')
    css += (static / 'plan.css').read_text(encoding='utf-8')
    page = (static / 'plan.html').read_text(encoding='utf-8')
    inner = page[page.index('<div class="plan">'):page.index('</main>')]
    inner = re.sub(r'<p class="crumb">.*?</p>', '<p class="crumb">Plan · dışa aktarım</p>', inner, flags=re.S)
    inner = re.sub(r'<nav class="plan__pager".*?</nav>', '', inner, flags=re.S).replace('<a class="btn btn--sm" href="/planlar">Tüm planlar</a>', '')
    data = json.dumps(plan, ensure_ascii=False).replace('<', '\\u003c').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
    script = (static / 'plan.js').read_text(encoding='utf-8').replace('</script', '<\\/script')
    return ('<!doctype html>\n<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            f'<link rel="icon" href="data:,"><title>Plan</title><style>{css}</style></head>'
            f'<body class="tek"><main class="canvas" id="icerik">{inner}</main>'
            f'<script>window.ROKU_PLAN={data};</script><script>{script}</script></body></html>\n')


def read_plan(path, body=False):
    """Plan kimliğini (ve istenirse ayıklanmış gövdeyi) döndürür; okunamayan dosya için None."""
    path = Path(path)
    try:
        if path.is_symlink() or not path.is_file() or path.stat().st_size > LIMIT:
            return None
        raw = path.read_text(encoding='utf-8')
        updated = datetime.fromtimestamp(path.stat().st_mtime, ZoneInfo('Europe/Istanbul')).isoformat()
    except (OSError, UnicodeDecodeError):
        return None
    head = HEADER.search(raw)
    attributes = dict((k.lower(), v) for k, v in ATTRIBUTE.findall(head[1])) if head else {}
    inner = head[2] if head else ''
    title = re.search(r'<h1\b[^>]*>(.*?)</h1>', inner, re.S | re.I)
    summary = re.search(r'<p\b[^>]*>(.*?)</p>', inner, re.S | re.I)
    plan = {'id': path.stem, 'title': text_of(title[1]) if title else path.stem,
            'summary': text_of(summary[1]) if summary else '',
            'status': attributes.get('status', ''), 'kind': attributes.get('kind', ''),
            'created': attributes.get('created', ''), 'updated': updated,
            'path': f'{FOLDER}/{path.name}'}
    if body:
        plan['html'], plan['dropped'] = clean(raw[:head.start()] + raw[head.end():] if head else raw)
    return plan


def list_plans(root):
    """En yeni plan en üstte: oluşturma tarihi, sonra kod numarası."""
    folder = Path(root) / FOLDER
    plans = []
    if folder.is_dir() and not folder.is_symlink():
        for path in folder.glob('*.html'):
            if PLAN_ID.fullmatch(path.stem):
                plan = read_plan(path)
                if plan:
                    plans.append(plan)
    number = lambda plan: int(plan['id'].split('-')[1])
    return sorted(plans, key=lambda plan: (plan['created'], number(plan)), reverse=True)


def find_plan(root, identifier):
    if not PLAN_ID.fullmatch(identifier or ''):
        return None
    return read_plan(Path(root) / FOLDER / (identifier + '.html'), body=True)
