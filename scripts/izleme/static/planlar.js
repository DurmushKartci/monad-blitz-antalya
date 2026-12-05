const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const STATUS = {taslak: ['unknown', 'Taslak'], 'onay-bekliyor': ['queued', 'Onay bekliyor'], onayli: ['ready', 'Onaylı'], uygulaniyor: ['running', 'Uygulanıyor'], tamamlandi: ['ready', 'Tamamlandı'], iptal: ['failed', 'İptal']};
const KIND = {software: 'Yazılım', research: 'Araştırma', marketing: 'Marketing', general: 'Genel'};
const day = t => t ? new Date(t).toLocaleDateString('tr-TR', {timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', year: 'numeric'}) : '—';
let plans = [];
function draw() {
  const term = $('#filter').value.trim().toLocaleLowerCase('tr');
  const shown = plans.filter(p => !term || (p.id + ' ' + p.title + ' ' + p.summary).toLocaleLowerCase('tr').includes(term));
  $('#plans').replaceChildren(...shown.map(p => {
    const row = el('tr'), cell = (label, child) => { const td = el('td'); td.dataset.label = label; td.append(child); row.append(td); };
    const code = el('span', 'code', p.id.split('-').slice(0, 2).join('-')); code.title = p.id;
    cell('Kod', code);
    const title = el('div', 'plan-cell'), link = el('a', 'plan-link', p.title);
    link.href = '/plan/' + encodeURIComponent(p.id);
    title.append(link); if (p.summary) title.append(el('span', 'card__sub', p.summary));
    cell('Plan', title);
    cell('Tür', document.createTextNode(KIND[p.kind] || p.kind || '—'));
    const [tone, text] = STATUS[p.status] || ['unknown', p.status || 'Durum yok'];
    cell('Durum', el('span', 'chip chip--' + tone, text));
    cell('Oluşturuldu', document.createTextNode(day(p.created)));
    cell('Güncellendi', document.createTextNode(day(p.updated)));
    row.onclick = e => { if (!e.target.closest('a')) location.href = link.href; };
    return row;
  }));
  $('#plans-card').hidden = !shown.length;
  $('#empty').hidden = plans.length > 0;
  $('#nomatch').hidden = !plans.length || shown.length > 0;
  $('#count').textContent = plans.length ? shown.length + ' / ' + plans.length + ' plan' : '';
}
async function load() {
  try {
    const r = await fetch('/api/planlar', {cache: 'no-store'});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    plans = (await r.json()).plans; $('#error').hidden = true;
  } catch (e) { $('#error').textContent = 'Planlar alınamadı: ' + e.message; $('#error').hidden = false; }
  draw();
}
$('#filter').oninput = draw;
load();
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
