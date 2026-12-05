const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const MODE = {shared: ['Ortak', 'Ekip RokuOS\'ta tek projeye yazar'], 'per-contributor': ['Kişisel', 'Herkes kendi RokuOS\'una yansıtır'], off: ['Kapalı', 'RokuOS\'a aktarım yapılmaz']};
const SYNC = {aktarildi: ['ready', 'Aktarıldı'], bekliyor: ['queued', 'Bekliyor'], catisma: ['failed', 'Çatışma'], 'baska-hesap': ['failed', 'Başka hesap'], 'erisim-bekliyor': ['queued', 'Erişim bekliyor'], bagsiz: ['unknown', 'Bağsız'], kapali: ['unknown', 'Kapalı']};
const LINK = {bagli: ['RokuOS bağlı', 'Bekleyen görevler oturum başında ve görev geçişinde aktarılır.'], bagsiz: ['RokuOS bağlı değil', 'Görevler repoda güvende; bağlanıldığında aktarılır.'], 'erisim-bekliyor': ['Ortak projeye erişim bekleniyor', 'Kişisel kopya açılmaz; erişim gelince görevler ortak projeye aktarılır.'], 'baska-hesap': ['Başka bir RokuOS hesabı açık', 'Bu hesaba hiçbir şey yazılmaz. Görevler doğru hesabı ya da açık hesap değişimini bekler.'], kapali: ['RokuOS aktarımı kapalı', 'Bu proje görevleri yalnız repoda tutar.']};
const STATUS = {IN_PROGRESS: ['running', 'Sürüyor'], PAUSED: ['queued', 'Duraklatıldı'], BLOCKED: ['failed', 'Engelli'], REVIEW: ['running', 'İncelemede'], IN_REVIEW: ['running', 'İncelemede'], BACKLOG: ['unknown', 'Sırada'], PLANNED: ['unknown', 'Planlandı'], TODO: ['unknown', 'Sırada'], DEFERRED: ['unknown', 'Ertelendi'], WAITING: ['queued', 'Bekliyor'], ON_HOLD: ['queued', 'Beklemede']};
const SIZE = {kucuk: ['tag', 'Küçük'], normal: ['unknown', 'Normal'], buyuk: ['running', 'Büyük']};
const chip = (pair, fallback) => { const [tone, text] = pair || ['unknown', fallback || '—']; return el('span', 'chip chip--' + tone, text); };
let data = {people: [], tasks: [], me: null, mode: 'per-contributor', unowned: 0}, names = {};
function scopes(lanes) {
  if (!lanes.length) return document.createTextNode('—');
  const box = el('div');
  for (const lane of lanes) { const line = el('div', 'scope', lane.lane + ': ' + lane.scopes.join(', ')); line.title = 'Çalışma alanı: ' + lane.workspace; box.append(line); }
  return box;
}
function drawPeople() {
  $('#people').replaceChildren(...data.people.map(p => {
    const card = el('article', 'card card--plain person'), top = el('div', 'person__top'), name = el('div', 'person__name');
    top.append(el('span', 'person__mark', p.name.trim().charAt(0).toLocaleUpperCase('tr') || '·'));
    name.append(el('strong', '', p.name), el('span', 'card__sub', p.github ? p.id + ' · @' + p.github : p.id));
    top.append(name); card.append(top);
    const facts = el('div', 'person__facts');
    if (p.me) facts.append(el('span', 'chip chip--tag', 'Bu makine'));
    facts.append(el('span', 'chip chip--unknown', p.open + ' açık'), el('span', 'chip chip--unknown', p.done + ' biten'));
    card.append(facts);
    const list = el('ul', 'person__list');
    for (const t of p.active) { const li = el('li'); li.append(el('span', 'code', t.code), el('span', '', t.title)); list.append(li); }
    for (const lane of p.lanes) { const li = el('li'); li.append(el('span', 'muted', 'Alan'), el('span', '', lane.lane + ': ' + lane.scopes.join(', '))); list.append(li); }
    card.append(list.children.length ? list : el('p', 'card__sub', 'Şu an süren işi yok.'));
    return card;
  }));
  $('#no-people').hidden = data.people.length > 0;
}
function drawTasks() {
  const term = $('#filter').value.trim().toLocaleLowerCase('tr');
  const size = $('#size').value;
  const shown = data.tasks.filter(t => (!size || t.size === size) && (!term || (t.code + ' ' + t.title + ' ' + t.managedBy.map(x => x + ' ' + (names[x] || '')).join(' ')).toLocaleLowerCase('tr').includes(term)));
  $('#tasks').replaceChildren(...shown.map(t => {
    const row = el('tr'), cell = (label, child) => { const td = el('td'); td.dataset.label = label; td.append(child); row.append(td); };
    cell('Kod', el('span', 'code', t.code));
    cell('Görev', document.createTextNode(t.title));
    cell('Boyut', el('span', 'chip chip--' + SIZE[t.size][0], SIZE[t.size][1]));
    cell('Yöneten', t.managedBy.length ? document.createTextNode(t.managedBy.map(x => names[x] || x).join(', ')) : el('span', 'chip chip--queued', 'Sahipsiz'));
    cell('Alan', scopes(t.lanes));
    cell('Durum', chip(STATUS[t.status], t.status));
    const sync = t.sync ? chip(SYNC[t.sync.state], t.sync.state) : el('span', 'muted', '—');
    if (t.sync && t.sync.fields && t.sync.fields.length) sync.title = 'Değişen alanlar: ' + t.sync.fields.join(', ');
    else if (!t.sync) sync.title = 'Bu makinedeki kişinin görevi değil; durumu o kişinin makinesinde durur.';
    cell('Aktarım', sync);
    return row;
  }));
  $('#tasks-card').hidden = !shown.length;
  $('#no-tasks').hidden = data.tasks.length > 0;
  $('#nomatch').hidden = !data.tasks.length || shown.length > 0;
}
function draw() {
  names = Object.fromEntries(data.people.map(p => [p.id, p.name]));
  const [mode, note] = MODE[data.mode] || MODE['per-contributor'];
  $('#mode').textContent = mode; $('#mode-note').textContent = note;
  $('#n-people').textContent = data.people.length; $('#n-tasks').textContent = data.tasks.length;
  $('#n-unowned').textContent = data.unowned ? data.unowned + ' görev sahipsiz' : 'hepsinin sahibi var';
  $('#n-waiting').textContent = data.me ? data.me.waiting : '—';
  const counts = [];
  if (data.me) {
    const [title, detail] = LINK[data.me.connection] || [data.me.connection, ''];
    $('#sync-title').textContent = (names[data.me.contributor] || data.me.contributor) + ' · ' + title; $('#sync-note').textContent = detail;
    for (const [state, n] of Object.entries(data.me.totals)) { const c = chip(SYNC[state], state); c.textContent = n + ' ' + c.textContent.toLocaleLowerCase('tr'); counts.push(c); }
  } else { $('#sync-title').textContent = 'Bu makinede katılım yapılmamış'; $('#sync-note').textContent = 'Aktarım durumu, kişi kendi kimliğini açtıktan sonra görünür.'; }
  $('#sync-counts').replaceChildren(...counts);
  drawPeople(); drawTasks();
}
async function load() {
  try {
    const r = await fetch('/api/ekip', {cache: 'no-store'});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    data = await r.json(); $('#error').hidden = true;
  } catch (e) { $('#error').textContent = 'Ekip bilgisi alınamadı: ' + e.message; $('#error').hidden = false; }
  draw();
}
const TREE = {kullanimda: ['running', 'Kullanımda'], silinecek: ['queued', 'Silinecek'], 'karar-bekliyor': ['failed', 'Karar bekliyor'], kilitli: ['unknown', 'Kilitli'], okunamadi: ['unknown', 'Okunamadı']};
const size = kb => kb == null ? '—' : kb >= 1048576 ? (kb / 1048576).toFixed(1) + ' GB' : Math.max(1, Math.round(kb / 1024)) + ' MB';
const idle = d => d == null ? '—' : d < 1 ? Math.round(d * 24) + ' saat' : Math.round(d) + ' gün';
async function loadTrees() {
  let info;
  try { const r = await fetch('/api/agaclar', {cache: 'no-store'}); if (!r.ok) return; info = await r.json(); } catch (e) { return; }
  $('#trees-note').textContent = info.idleDays ? 'Ana dala girmiş temiz ağaç ' + info.mergedHours + ' saat, girmemiş temiz ağaç ' + info.idleDays + ' gün boşta kalınca silinir. Kaydedilmemiş değişiklik taşıyan ağaç kendiliğinden silinmez.' : 'Bu projede kendiliğinden silme kapalı.';
  $('#trees').replaceChildren(...info.worktrees.map(t => {
    const row = el('tr'), cell = (label, child) => { const td = el('td'); td.dataset.label = label; td.append(child); row.append(td); };
    cell('Ağaç', el('span', 'code', t.name)); cell('Dal', document.createTextNode(t.branch || '—'));
    cell('Boşta', document.createTextNode(idle(t.idleDays))); cell('Boyut', document.createTextNode(size(t.sizeKb)));
    cell('Durum', chip(TREE[t.state], t.state));
    cell('Neden', document.createTextNode(t.reason + (t.removeInDays != null ? ' Kalan: ' + idle(t.removeInDays) + '.' : '')));
    return row;
  }));
  $('#trees-card').hidden = !info.worktrees.length; $('#no-trees').hidden = info.worktrees.length > 0;
}
loadTrees(); setInterval(() => { if (!document.hidden) loadTrees(); }, 60000);
$('#filter').oninput = drawTasks; $('#size').onchange = drawTasks;
load(); setInterval(() => { if (!document.hidden) load(); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
