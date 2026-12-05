const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const path = new URLSearchParams(location.search).get('yol') || '';
const HOME = [[/^decisions\//, '/kararlar', 'Kararlar'], [/^research\//, '/arastirmalar', 'Araştırmalar']];
const home = HOME.find(h => h[0].test(path));
if (home) { $('#back').href = home[1]; $('#back').textContent = home[2]; }
for (const a of document.querySelectorAll('.nav__item')) if (a.getAttribute('href') === (home ? home[1] : '/belgeler')) a.setAttribute('aria-current', 'page');
async function load() {
  try {
    const r = await fetch('/api/belge?yol=' + encodeURIComponent(path), {cache: 'no-store'});
    if (r.status === 404) throw new Error('Bu belge bulunamadı ya da panoda gösterilemiyor: ' + path);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const doc = await r.json();
    document.title = doc.title + ' · ' + document.title.split(' · ').pop();
    $('#title').textContent = doc.title; $('#path').textContent = doc.path;
    const chips = [], d = doc.decision;
    if (d) {
      const tone = s => { const t = s.toLocaleLowerCase('tr'); return t.includes('kabul') ? 'ready' : t.includes('öneri') ? 'queued' : t.includes('yerine') || t.includes('iptal') ? 'failed' : 'unknown'; };
      chips.push(el('span', 'chip chip--tag', d.code));
      if (d.status) chips.push(el('span', 'chip chip--' + tone(d.status), d.status));
      if (d.date) chips.push(el('span', 'chip chip--unknown', d.date));
      if (d.task && d.task !== 'atanmadı') chips.push(el('span', 'chip chip--unknown', 'Görev ' + d.task));
    }
    $('#chips').replaceChildren(...chips);
    $('#updated').textContent = doc.updated ? new Date(doc.updated * 1000).toLocaleString('tr-TR', {timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short'}) + (doc.committed ? '' : ' · henüz commit edilmedi') : '—';
    const filled = doc.markdown.split('\n').filter(line => !/:\s*<[^<>]+>\s*$/.test(line)).join('\n');
    const {nodes, heads} = RokuMarkdown.render(filled, doc.path, true);
    $('#body').replaceChildren(...nodes);
    $('#toc').replaceChildren(...heads.map(h => { const a = el('a', 'toc__item', h.text); a.href = '#' + h.id; return a; }));
    document.querySelector('.plan__rail').hidden = heads.length < 2;
    $('#error').hidden = true;
    if (location.hash) { const target = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (target) target.scrollIntoView(); }
  } catch (e) { $('#error').textContent = e.message; $('#error').hidden = false; }
}
$('#refresh').onclick = load;
load();
