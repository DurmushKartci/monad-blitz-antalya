const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const VIEW = {
  '/kararlar': {key: 'kararlar', title: 'Kararlar', lead: 'Proje sahibinin kapsam, teknoloji ve tasarım yönüne dair seçimleri. En yeni karar en üsttedir.', empty: ['Henüz karar yok', 'Bir karar kaydedildiğinde burada görünür.', 'python3 scripts/core/roku_project.py new-record --type decision --id S-01-kisa-ad']},
  '/arastirmalar': {key: 'arastirmalar', title: 'Araştırmalar', lead: 'Araştırma konuları, bulgular ve gerçekten okunan kaynaklar.', empty: ['Henüz araştırma yok', 'Her konu research/<konu>/ klasöründe durur ve burada listelenir.', '']},
  '/belgeler': {key: 'belgeler', title: 'Belgeler', lead: 'Projenin geri kalan kayıtları: amaç, durum, kurallar, görevler, brief ve raporlar.', empty: ['Henüz belge yok', 'Proje kayıtları oluştukça burada listelenir.', '']}
};
const view = VIEW[location.pathname] || VIEW['/kararlar'];
document.title = view.title + ' · ' + document.title.split(' · ').pop();
$('#title').textContent = view.title; $('#lead').textContent = view.lead;
for (const a of document.querySelectorAll('.nav__item')) if (a.getAttribute('href') === location.pathname) a.setAttribute('aria-current', 'page');
const when = t => t ? new Date(t * 1000).toLocaleDateString('tr-TR', {timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', year: 'numeric'}) : '—';
const href = p => '/belge?yol=' + encodeURIComponent(p);
const STATE = s => { const t = (s || '').toLocaleLowerCase('tr'); return t.includes('kabul') ? 'ready' : t.includes('öneri') ? 'queued' : t.includes('yerine') || t.includes('iptal') ? 'failed' : 'unknown'; };
let data = null;
function title(item, label) { const box = el('div', 'doc-cell'), a = el('a', 'doc-link', label || item.title); a.href = href(item.path); box.append(a); if (item.summary) box.append(el('span', 'card__sub', item.summary)); return box; }
function table(caption, heads, items, cellsOf) {
  const card = el('div', 'card card--plain'), wrap = el('div', 'table-wrap'), t = el('table', 'table'), head = el('thead'), tr = el('tr'), body = el('tbody');
  t.append(el('caption', 'sr', caption));
  for (const h of heads) { const th = el('th', '', h); th.scope = 'col'; tr.append(th); }
  for (const item of items) {
    const row = el('tr');
    cellsOf(item).forEach((child, k) => { const td = el('td'); td.dataset.label = heads[k]; td.append(child); row.append(td); });
    row.onclick = e => { if (!e.target.closest('a')) location.href = href(item.path); };
    body.append(row);
  }
  head.append(tr); t.append(head, body); wrap.append(t); card.append(wrap); return card;
}
const text = v => document.createTextNode(v || '—');
function section(name, count, node) { const s = el('section', 'section'), h = el('h2', 't-title', name + (count == null ? '' : ' · ' + count)); s.append(h, node); return s; }
function draw() {
  const term = $('#filter').value.trim().toLocaleLowerCase('tr');
  const match = i => !term || [i.title, i.summary, i.path, i.code, i.status, i.topic, i.question].filter(Boolean).join(' ').toLocaleLowerCase('tr').includes(term);
  const out = []; let total = 0, shown = 0;
  if (view.key === 'kararlar') {
    const rows = data.kararlar.filter(match); total = data.kararlar.length; shown = rows.length;
    if (rows.length) out.push(table('Kararlar, en yeniden en eskiye', ['Kod', 'Karar', 'Durum', 'Tarih', 'Görev'], rows, i => [el('span', 'code', i.code), title(i), i.status ? el('span', 'chip chip--' + STATE(i.status), i.status) : text(''), el('span', 'when', i.date || when(i.updated)), text(i.task && i.task !== 'atanmadı' ? i.task : '')]));
  } else if (view.key === 'arastirmalar') {
    total = data.arastirmalar.length;
    const groups = new Map();
    for (const i of data.arastirmalar.filter(match)) { shown++; const k = i.topic || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
    for (const [topic, rows] of groups) {
      const first = rows[0], box = el('div', 'section');
      if (topic && first.question) box.append(el('p', 'lead', 'Soru: ' + first.question + (first.state ? ' · Durum: ' + first.state : '')));
      box.append(table((topic || 'Ortak') + ' belgeleri', ['Belge', 'Dosya', 'Güncellendi'], rows, i => [title(i, i.entry ? 'Konu özeti: ' + i.title : i.title), el('span', 'mono', i.path.split('/').pop()), el('span', 'when', when(i.updated))]));
      out.push(section(topic ? 'Konu: ' + topic : 'Ortak kayıtlar', rows.length, box));
    }
  } else {
    for (const g of data.belgeler) {
      total += g.items.length; const rows = g.items.filter(match); shown += rows.length;
      if (rows.length) out.push(section(g.group, rows.length, table(g.group, ['Belge', 'Dosya', 'Güncellendi'], rows, i => [title(i), el('span', 'mono', i.path), el('span', 'when', when(i.updated))])));
    }
  }
  $('#sections').replaceChildren(...out);
  $('#empty').hidden = total > 0; $('#nomatch').hidden = !total || shown > 0;
  $('#count').textContent = total ? (term ? shown + ' / ' : '') + total + ' kayıt' : '';
}
async function load() {
  try {
    const r = await fetch('/api/beyin', {cache: 'no-store'});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    data = await r.json(); $('#error').hidden = true; draw();
  } catch (e) { $('#error').textContent = 'Kayıtlar alınamadı: ' + e.message; $('#error').hidden = false; }
}
$('#empty-t').textContent = view.empty[0]; $('#empty-m').textContent = view.empty[1];
if (view.empty[2]) { $('#empty-c').textContent = view.empty[2]; $('#empty-c').hidden = false; }
$('#filter').oninput = () => { if (data) draw(); };
load();
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
