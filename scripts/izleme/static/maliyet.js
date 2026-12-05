const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
for (const a of document.querySelectorAll('.nav__item')) if (a.getAttribute('href') === '/maliyet') a.setAttribute('aria-current', 'page');
const num = n => n == null ? '—' : n >= 1e6 ? (n / 1e6).toFixed(2) + ' M' : n >= 1e4 ? Math.round(n / 1e3) + ' B' : n.toLocaleString('tr-TR');
const dur = s => s >= 3600 ? Math.floor(s / 3600) + ' sa ' + Math.round(s % 3600 / 60) + ' dk' : s >= 60 ? Math.floor(s / 60) + ' dk ' + (s % 60) + ' sn' : s + ' sn';
const input = t => t.input == null ? null : t.input + (t.cacheRead || 0) + (t.cacheWrite || 0);
const SIZE = {kucuk: ['tag', 'Küçük'], normal: ['unknown', 'Normal'], buyuk: ['running', 'Büyük']};
const when = t => new Date(t * 1000).toLocaleString('tr-TR', {timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
function row(cells, heads) { const tr = el('tr'); cells.forEach((c, i) => { const td = el('td', typeof c === 'string' && /^[\d—]/.test(c) ? 'num-cell' : ''); td.dataset.label = heads[i]; td.append(typeof c === 'string' ? document.createTextNode(c) : c); tr.append(td); }); return tr; }
function draw(d) {
  const t = d.total;
  $('#n-sessions').textContent = t.sessions; $('#n-measured').textContent = t.sessions ? t.measured + ' oturumda token ölçüldü' : ' ';
  $('#n-time').textContent = t.sessions ? dur(t.seconds) : '—';
  $('#n-in').textContent = num(input(t)); $('#n-out').textContent = num(t.output);
  $('#n-cache').textContent = t.input == null ? 'ölçülemedi' : num(t.cacheRead || 0) + ' önbellekten';
  const TH = ['Görev', 'Başlık', 'Boyut', 'Oturum', 'Tur', 'Süre', 'Girdi', 'Çıktı', 'Kim'];
  $('#tasks').replaceChildren(...d.tasks.map(g => row([el('span', 'code', g.task || g.label), g.title || (g.task ? '—' : 'Göreve bağlı olmayan oturumlar'), g.size ? el('span', 'chip chip--' + SIZE[g.size][0], SIZE[g.size][1]) : '—', String(g.sessions), String(g.turns), dur(g.seconds), num(input(g)), num(g.output), el('span', 'mono', Object.entries(g.roles).map(([r, n]) => r + (n > 1 ? ' ×' + n : '')).join(', '))], TH)));
  const SH = ['Ne zaman', 'Rol', 'Görev', 'Model', 'Tur', 'Süre', 'Girdi', 'Çıktı'];
  $('#sessions').replaceChildren(...d.sessions.map(s => row([when(s.start), s.agent || s.role || '—', s.task || '—', el('span', 'mono', s.model || s.provider || '—'), String(s.turns), dur(s.seconds), num(s.tokens ? input(s.tokens) : null), num(s.tokens ? s.tokens.output : null)], SH)));
  $('#tasks-card').hidden = !d.tasks.length; $('#sessions-card').hidden = !d.sessions.length; $('#empty').hidden = t.sessions > 0;
  document.querySelectorAll('#h-tasks,#h-sessions').forEach(h => { h.closest('.section').hidden = !t.sessions; });
}
async function load() {
  try { const r = await fetch('/api/maliyet', {cache: 'no-store'}); if (!r.ok) throw new Error('HTTP ' + r.status); draw(await r.json()); $('#error').hidden = true; }
  catch (e) { $('#error').textContent = 'Maliyet bilgisi alınamadı: ' + e.message; $('#error').hidden = false; }
}
load(); setInterval(() => { if (!document.hidden) load(); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
