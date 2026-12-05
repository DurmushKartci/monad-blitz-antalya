const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
for (const a of document.querySelectorAll('.nav__item')) if (a.getAttribute('href') === '/onizleme') a.setAttribute('aria-current', 'page');
const clock = t => new Date(t * 1000).toLocaleTimeString('tr-TR', {timeZone: 'Europe/Istanbul'});
const SOURCE = {pano: 'Pano', kayitli: 'Kayıtlı', bulundu: 'Kendiliğinden bulundu', statik: 'Statik klasör'};
const TH = ['Durum', 'Kapı', 'Adres', 'Açıklama', 'Nereden', ''];
let data = null, selected = null, shown = null, choice = '', signature = '';
function staticSrc(d) {
  // Statik klasör kipinde ağaç seçilebilir; uzaktan bakışta panodan alınan kısa ömürlü geçişle açılır.
  const path = choice ? '/@' + encodeURIComponent(choice) + '/' : '/';
  return d.base ? d.base + (d.key ? '/__gir?k=' + encodeURIComponent(d.key) + '&to=' + encodeURIComponent(path) : path) : null;
}
function target(p, d) {
  if (p.source === 'statik') return staticSrc(d);
  return d.remote ? null : p.url;
}
function drawPorts(d) {
  const rows = d.ports || [], sig = JSON.stringify(rows) + d.remote;
  $('#ports-state').textContent = rows.filter(p => p.open).length + ' açık · ' + new Date().toLocaleTimeString('tr-TR', {timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', second: '2-digit'});
  // Uzaktan bakışta geçiş anahtarı bir dakikada eskir: "Aç" bağlantıları her turda yenilenir.
  for (const a of document.querySelectorAll('#ports a[data-port]')) { const p = rows.find(x => String(x.port) === a.dataset.port), src = p && target(p, d); if (src) a.href = src; }
  if (sig === signature) return;
  signature = sig;
  $('#ports').replaceChildren(...rows.map(p => {
    const tr = el('tr'), cell = (i, node) => { const td = el('td'); td.dataset.label = TH[i]; td.append(node); tr.append(td); };
    cell(0, el('span', 'chip chip--' + (p.open ? 'ready' : 'unknown'), p.open ? 'Açık' : 'Kapalı'));
    cell(1, el('strong', '', p.name));
    cell(2, el('span', 'code', '127.0.0.1:' + p.port));
    cell(3, document.createTextNode(p.note || '—'));
    cell(4, document.createTextNode([SOURCE[p.source] || p.source, p.tree === 'ana' ? 'ana dal' : p.tree].filter(Boolean).join(' · ')));
    const actions = el('div', 'row'), src = target(p, d);
    if (p.open && src && p.source !== 'pano') {
      const show = el('button', 'btn btn--sm', 'Göster'); show.type = 'button';
      show.addEventListener('click', () => { selected = p.port; shown = null; drawViewer(); $('#viewer').scrollIntoView({behavior: 'smooth', block: 'start'}); });
      const open = el('a', 'btn btn--sm', 'Aç'); open.dataset.port = p.port; open.href = src; open.target = '_blank'; open.rel = 'noopener';
      actions.append(show, open);
    }
    cell(5, actions);
    return tr;
  }));
  $('#ports-card').hidden = !rows.length; $('#empty').hidden = rows.length > 0; $('#remote').hidden = !d.remote;
}
function drawViewer() {
  const d = data, p = d && (d.ports || []).find(x => x.port === selected), box = $('#viewer');
  if (!p || !p.open || !target(p, d)) { box.hidden = true; shown = null; if (p && !p.open) selected = null; return; }
  const select = $('#tree');
  let key = 'port ' + p.port, state = '127.0.0.1:' + p.port;
  if (p.source === 'statik') {
    const names = (d.trees || []).map(t => t.name);
    if (choice && !names.includes(choice)) choice = '';
    const options = [['', 'En son değişen (' + d.newest + ')'], ...names.map(n => [n, n === 'ana' ? 'Ana dal' : n])];
    if (select.dataset.sig !== JSON.stringify(options)) {
      select.replaceChildren(...options.map(([v, l]) => { const o = el('option', '', l); o.value = v; return o; }));
      select.dataset.sig = JSON.stringify(options); select.value = choice;
    }
    const tree = (d.trees || []).find(t => t.name === (choice || d.newest));
    if (!tree) { box.hidden = true; return; }
    key = 'statik ' + tree.name + ' ' + tree.stamp + ' ' + tree.files;
    state = 'son değişiklik ' + clock(tree.stamp) + ' · kendiliğinden yenilenir';
  }
  select.hidden = p.source !== 'statik';
  box.hidden = false; $('#h-view').textContent = p.name; $('#state').textContent = state;
  const src = target(p, d); $('#open').href = src;
  if (shown !== key) { shown = key; $('#frame').src = src; }
}
async function load() {
  try { const r = await fetch('/api/onizleme', {cache: 'no-store'}); if (!r.ok) throw new Error('HTTP ' + r.status); data = await r.json(); drawPorts(data); drawViewer(); $('#error').hidden = true; }
  catch (e) { $('#error').textContent = 'Kapı bilgisi alınamadı: ' + e.message; $('#error').hidden = false; }
}
$('#tree').addEventListener('change', e => { choice = e.target.value; shown = null; drawViewer(); });
$('#close').addEventListener('click', () => { selected = null; $('#frame').src = 'about:blank'; drawViewer(); });
for (const b of document.querySelectorAll('[data-w]')) b.addEventListener('click', () => {
  document.querySelectorAll('[data-w]').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
  $('#frame').style.width = b.dataset.w ? b.dataset.w + 'px' : '100%';
});
load(); setInterval(() => { if (!document.hidden) load(); }, 3000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
