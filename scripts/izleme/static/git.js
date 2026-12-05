const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const svg = (tag, attrs) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
const ROW = 34, LIMITS = [150, 400, 1000];
let data = null, limit = LIMITS[0];
const color = i => 'hsl(' + Math.round((i * 137.5 + 210) % 360) + ' 48% 42%)';
function ago(t) {
  const s = Date.now() / 1000 - t;
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' dk önce';
  if (s < 86400) return Math.round(s / 3600) + ' saat önce';
  if (s < 86400 * 14) return Math.round(s / 86400) + ' gün önce';
  return new Date(t * 1000).toLocaleDateString('tr-TR', {timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', year: 'numeric'});
}
const full = t => new Date(t * 1000).toLocaleString('tr-TR', {timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short'});
// Her commit bir şeride oturur; şerit, o commit'i bekleyen ilk çizgidir.
function layout(commits) {
  const lanes = [], at = new Map(commits.map((c, i) => [c.hash, i])), edges = [], place = [];
  let width = 1;
  const free = () => { let j = lanes.indexOf(null); if (j < 0) { j = lanes.length; lanes.push(null); } return j; };
  commits.forEach((c, r) => {
    let i = lanes.indexOf(c.hash);
    if (i < 0) i = free();
    lanes.forEach((h, j) => { if (h === c.hash) lanes[j] = null; });
    lanes[i] = null;
    c.parents.forEach((p, k) => {
      let j = lanes.indexOf(p);
      if (j < 0) { j = k === 0 ? i : free(); lanes[j] = p; }
      edges.push({from: r, a: i, lane: j, to: at.has(p) ? at.get(p) : null});
    });
    place.push(i);
    while (lanes.length && lanes[lanes.length - 1] === null) lanes.pop();
    width = Math.max(width, lanes.length, i + 1);
  });
  return {place, edges, width};
}
function drawGraph(commits) {
  const {place, edges, width} = layout(commits), narrow = matchMedia('(max-width:900px)').matches;
  const step = Math.max(8, Math.min(16, (narrow ? 96 : 220) / width)), x = i => 12 + i * step, y = r => r * ROW + ROW / 2;
  const gw = Math.round(x(width - 1) + 14), g = $('#graph'), h = commits.length * ROW;
  $('#log').style.setProperty('--gw', gw + 'px');
  g.setAttribute('width', gw); g.setAttribute('height', h); g.setAttribute('viewBox', '0 0 ' + gw + ' ' + h);
  const parts = [];
  for (const e of edges) {
    const x1 = x(e.a), y1 = y(e.from), xl = x(e.lane);
    let d;
    if (e.to === null) d = 'M' + x1 + ' ' + y1 + (xl !== x1 ? 'C' + x1 + ' ' + (y1 + ROW / 2) + ' ' + xl + ' ' + (y1 + ROW / 2) + ' ' + xl + ' ' + (y1 + ROW) : '') + 'L' + xl + ' ' + h;
    else {
      const x2 = x(place[e.to]), y2 = y(e.to);
      if (e.to - e.from === 1) d = 'M' + x1 + ' ' + y1 + 'C' + x1 + ' ' + (y1 + ROW / 2) + ' ' + x2 + ' ' + (y2 - ROW / 2) + ' ' + x2 + ' ' + y2;
      else d = 'M' + x1 + ' ' + y1 + 'C' + x1 + ' ' + (y1 + ROW / 2) + ' ' + xl + ' ' + (y1 + ROW / 2) + ' ' + xl + ' ' + (y1 + ROW) + 'L' + xl + ' ' + (y2 - ROW) + 'C' + xl + ' ' + (y2 - ROW / 2) + ' ' + x2 + ' ' + (y2 - ROW / 2) + ' ' + x2 + ' ' + y2;
    }
    parts.push(svg('path', {d, fill: 'none', stroke: color(e.lane), 'stroke-width': 2, 'stroke-linecap': 'round', opacity: e.to === null ? .45 : 1}));
  }
  commits.forEach((c, r) => {
    const merge = c.parents.length > 1;
    parts.push(svg('circle', {cx: x(place[r]), cy: y(r), r: merge ? 3.5 : 4.5, fill: merge ? 'var(--canvas)' : color(place[r]), stroke: color(place[r]), 'stroke-width': 2}));
  });
  g.replaceChildren(...parts);
}
function drawLog() {
  const term = $('#filter').value.trim().toLocaleLowerCase('tr');
  const all = data.commits, shown = term ? all.filter(c => (c.subject + ' ' + c.author + ' ' + c.hash + ' ' + c.refs.map(r => r.name).join(' ')).toLocaleLowerCase('tr').includes(term)) : all;
  // Arama sırasında çizgiler anlamını yitirir; yalnız eşleşen satırlar listelenir.
  $('#graph').style.display = term ? 'none' : '';
  if (term) $('#log').style.setProperty('--gw', '0px'); else drawGraph(all);
  $('#rows').replaceChildren(...shown.map(c => {
    const row = el('div', 'log__row'), msg = el('div', 'log__msg');
    row.append(el('span'));
    for (const r of c.refs) { const tag = el('span', 'ref', r.name); tag.dataset.kind = r.kind; tag.title = r.name; msg.append(tag); }
    const subject = el('span', '', c.subject); subject.title = c.subject + ' · ' + c.author + ' · ' + full(c.time); msg.append(subject);
    const when = el('span', 'muted', ago(c.time)); when.title = full(c.time);
    row.append(msg, el('span', 'muted', c.author), when, el('span', 'mono', c.hash.slice(0, 7)));
    return row;
  }));
  $('#nomatch').hidden = !term || shown.length > 0;
  $('#count').textContent = all.length ? (term ? shown.length + ' / ' : '') + all.length + ' commit' + (data.more ? ' gösteriliyor, daha eskisi var' : '') : '';
  $('#more').hidden = !data.more || LIMITS.indexOf(limit) === LIMITS.length - 1;
}
function drawBranches() {
  $('#th-base').textContent = data.base ? data.base + ' dalına göre' : 'Ana dala göre';
  $('#branches').replaceChildren(...data.branches.map(b => {
    const row = el('tr'), cell = (label, child) => { const td = el('td'); td.dataset.label = label; td.append(child); row.append(td); };
    const name = el('div', 'row'); name.append(el('span', 'code', b.name));
    if (b.name === data.head) name.append(el('span', 'chip chip--tag', 'Açık'));
    cell('Dal', name);
    const last = el('div'); last.append(document.createTextNode(b.subject + ' '), el('span', 'mono', b.short)); cell('Son commit', last);
    cell('Kim', document.createTextNode(b.author || '—'));
    const when = el('span', '', ago(b.time)); when.title = full(b.time); cell('Ne zaman', when);
    let state;
    if (b.name === data.base) state = el('span', 'muted', 'ana dal');
    else if (b.ahead === undefined) state = el('span', 'muted', '—');
    else if (!b.ahead) state = el('span', 'chip chip--ready', 'Birleşmiş');
    else { state = el('span', 'chip chip--running', b.ahead + ' ileride' + (b.behind ? ', ' + b.behind + ' geride' : '')); state.title = b.ahead + ' commit ana dalda yok; ana dalın ' + b.behind + ' commit\'i bu dalda yok.'; }
    cell(data.base ? data.base + ' dalına göre' : 'Ana dala göre', state);
    cell('Çalışma ağacı', b.worktree ? el('span', 'mono', b.worktree) : el('span', 'muted', '—'));
    return row;
  }));
}
function draw() {
  $('#no-repo').hidden = data.repo; $('#content').hidden = !data.repo;
  if (!data.repo) return;
  $('#error').hidden = !data.error; if (data.error) $('#error').textContent = 'Git okunamadı: ' + data.error;
  $('#head').textContent = data.head || 'Dal dışı (detached)';
  $('#n-branches').textContent = data.branches.length;
  const open = data.branches.filter(b => b.ahead).length;
  $('#n-ahead').textContent = open ? open + ' dal henüz birleşmedi' : 'hepsi ana dalda';
  $('#n-trees').textContent = data.branches.filter(b => b.worktree).length;
  $('#n-changes').textContent = data.changes;
  $('#no-commits').hidden = data.commits.length > 0; $('#h-log').closest('.section').querySelector('.card').hidden = !data.commits.length;
  drawBranches(); drawLog();
}
async function load() {
  const button = $('#refresh'); button.disabled = true; button.textContent = 'Güncelleniyor…';
  try {
    const r = await fetch('/api/git?n=' + limit, {cache: 'no-store'});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    data = await r.json(); $('#error').hidden = true; draw();
    $('#stamp').textContent = 'Güncellendi ' + new Date().toLocaleTimeString('tr-TR', {timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', second: '2-digit'});
  } catch (e) { $('#error').textContent = 'Git ağacı alınamadı: ' + e.message; $('#error').hidden = false; }
  button.disabled = false; button.textContent = 'Güncelle';
}
$('#refresh').onclick = load;
$('#filter').oninput = () => { if (data && data.repo) drawLog(); };
$('#more').onclick = () => { limit = LIMITS[Math.min(LIMITS.indexOf(limit) + 1, LIMITS.length - 1)]; load(); };
let resizing; addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => { if (data && data.repo) drawLog(); }, 150); });
load();
