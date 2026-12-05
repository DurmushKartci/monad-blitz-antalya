const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
for (const a of document.querySelectorAll('.nav__item')) if (a.getAttribute('href') === '/testler') a.setAttribute('aria-current', 'page');
const stamp = t => new Date(t).toLocaleString('tr-TR', {timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
const secs = s => s >= 60 ? Math.floor(s / 60) + ' dk ' + Math.round(s % 60) + ' sn' : (s < 10 ? s.toFixed(1) : Math.round(s)) + ' sn';
let records = [];
function card(r) {
  const box = el('article', 'card card--plain run'), top = el('div', 'run__top'), main = el('div', 'run__main');
  top.append(el('span', 'chip chip--' + (r.result === 'passed' ? 'ready' : 'failed'), r.result === 'passed' ? 'Geçti' : 'Düştü'));
  main.append(el('strong', '', r.purpose), el('span', 'run__cmd', r.command));
  top.append(main);
  const c = r.counts, counts = el('div', 'run__counts');
  if (c) {
    counts.append(el('span', 'chip chip--unknown', c.passed + ' geçti'));
    if (c.failed + c.errors) counts.append(el('span', 'chip chip--failed', (c.failed + c.errors) + ' düştü'));
    if (c.skipped) counts.append(el('span', 'chip chip--queued', c.skipped + ' atlandı'));
  } else counts.append(el('span', 'chip chip--unknown', 'Sayılar okunamadı'));
  top.append(counts); box.append(top);
  const facts = el('div', 'run__facts');
  if (c && c.total) { const bar = el('div', 'bar'); for (const [cls, n] of [['ok', c.passed], ['bad', c.failed + c.errors], ['skip', c.skipped]]) { const s = el('span', cls); s.style.width = (n / c.total * 100) + '%'; bar.append(s); } bar.title = c.total + ' test'; facts.append(bar); }
  const who = [r.role === 'worker' ? 'Worker' : 'Yönetici', r.contributor, r.lane, r.task && 'görev ' + r.task].filter(Boolean).join(' · ');
  facts.append(el('span', '', stamp(r.startedAt)), el('span', '', secs(r.durationSec)), el('span', '', who));
  if (r.commit) { const code = el('span', 'run__cmd', (r.branch || 'dal dışı') + ' @ ' + r.commit + (r.dirty ? ' + kaydedilmemiş değişiklik' : '')); facts.append(code); }
  if (!r.merged) facts.append(el('span', 'chip chip--tag', 'Lane ağacında: ' + r.tree));
  box.append(facts);
  if (r.failures && r.failures.length) { const d = el('details'); d.open = true; d.append(el('summary', '', 'Düşen testler (' + r.failures.length + ')')); const ul = el('ul'); for (const f of r.failures) ul.append(el('li', '', f)); d.append(ul); box.append(d); }
  if (r.tail) { const d = el('details'); d.append(el('summary', '', 'Çıktının sonu')); d.append(el('pre', '', r.tail)); box.append(d); }
  return box;
}
function draw() {
  const term = $('#filter').value.trim().toLocaleLowerCase('tr'), failed = $('#only-failed').checked;
  const shown = records.filter(r => (!failed || r.result === 'failed') && (!term || [r.purpose, r.command, r.task, r.lane, r.contributor, r.branch, (r.failures || []).join(' ')].filter(Boolean).join(' ').toLocaleLowerCase('tr').includes(term)));
  $('#runs').replaceChildren(...shown.slice(0, 200).map(card));
  $('#empty').hidden = records.length > 0; $('#nomatch').hidden = !records.length || shown.length > 0;
  $('#count').textContent = records.length ? shown.length + ' / ' + records.length + ' koşu' : '';
  const last = records[0], week = Date.now() - 7 * 86400000;
  $('#last').textContent = last ? (last.result === 'passed' ? 'Geçti' : 'Düştü') : '—';
  $('#last-note').textContent = last ? stamp(last.startedAt) + ' · ' + last.purpose : 'kayıt yok';
  $('#t-last').className = 'card tile' + (last ? (last.result === 'passed' ? ' card--mint' : ' card--rose') : '');
  $('#n-all').textContent = records.length;
  $('#n-week').textContent = records.filter(r => new Date(r.startedAt) >= week).length + ' koşu son 7 günde';
  $('#n-failed').textContent = records.filter(r => r.result === 'failed').length;
  $('#n-pending').textContent = records.filter(r => !r.merged).length;
}
async function load() {
  try {
    const r = await fetch('/api/testler', {cache: 'no-store'});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    records = (await r.json()).records; $('#error').hidden = true;
  } catch (e) { $('#error').textContent = 'Test kayıtları alınamadı: ' + e.message; $('#error').hidden = false; }
  draw();
}
document.addEventListener('pano:test-bitti', load);   // koşu bitince kaydı hemen listeye gelir
$('#filter').oninput = draw; $('#only-failed').onchange = draw;
load(); setInterval(() => { if (!document.hidden && !document.querySelector('.run details[open] pre:hover')) load(); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
