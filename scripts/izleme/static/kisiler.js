const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
for (const a of document.querySelectorAll('.nav__item')) if (a.getAttribute('href') === '/kisiler') a.setAttribute('aria-current', 'page');
const id = new URLSearchParams(location.search).get('k') || '';
const TONE = {ekip: 'tag', musteri: 'ready', dis: 'unknown'};
const chips = p => { const out = [el('span', 'chip chip--' + TONE[p.tur], p.turAdi)]; if (!p.dogrulandi) out.push(el('span', 'chip chip--queued', 'Doğrulanmadı')); if (p.rokuos) out.push(el('span', 'chip chip--unknown', 'RokuOS bağlı')); return out; };
let people = [], kind = '';

function draw() {
  const term = $('#filter').value.trim().toLocaleLowerCase('tr');
  const shown = people.filter(p => (!kind || (kind === 'dogrulanmadi' ? !p.dogrulandi : p.tur === kind))
    && (!term || [p.ad, p.kurum, p.rol, ...p.yazilislar].join(' ').toLocaleLowerCase('tr').includes(term)));
  $('#people').replaceChildren(...shown.map(p => {
    const box = el('a', 'card card--plain person'); box.href = '/kisiler?k=' + encodeURIComponent(p.kimlik);
    const top = el('div', 'person__top'); top.append(el('strong', '', p.ad), ...chips(p));
    box.append(top, el('span', 'person__facts', [p.kurum, p.rol].filter(Boolean).join(' · ') || 'Kurum ve rol yazılmamış'));
    return box;
  }));
  $('#empty').hidden = people.length > 0; $('#nomatch').hidden = !people.length || shown.length > 0;
  $('#count').textContent = people.length ? shown.length + ' / ' + people.length + ' kişi' : '';
}
async function list() {
  try {
    const r = await fetch('/api/kisiler', {cache: 'no-store'});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    if (d.hata) throw new Error(d.hata);
    people = d.kisiler;
    const tabs = [['', 'Tümü', people.length], ['ekip', 'Ekip', d.sayilar.ekip], ['musteri', 'Müşteri', d.sayilar.musteri], ['dis', 'Dış', d.sayilar.dis], ['dogrulanmadi', 'Doğrulanmadı', d.dogrulanmadi]];
    $('#kinds').replaceChildren(...tabs.filter(t => !t[0] || t[2]).map(([key, label, n]) => {
      const b = el('button', 'btn btn--sm', label + ' (' + n + ')'); b.type = 'button'; b.setAttribute('aria-pressed', key === kind ? 'true' : 'false');
      b.onclick = () => { kind = key; list(); }; return b;
    }));
    draw(); $('#error').hidden = true;
  } catch (e) { $('#error').textContent = 'Kişiler okunamadı: ' + e.message; $('#error').hidden = false; }
}
async function detail() {
  try {
    const r = await fetch('/api/kisi/' + encodeURIComponent(id), {cache: 'no-store'});
    if (r.status === 404) throw new Error('Bu kişi rehberde yok: ' + id);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const p = await r.json();
    document.title = p.ad + ' · ' + document.title.split(' · ').pop();
    $('#title').textContent = p.ad; $('#chips').replaceChildren(...chips(p));
    $('#m-org').textContent = p.kurum || '—'; $('#m-role').textContent = p.rol || '—'; $('#m-names').textContent = p.yazilislar.join(', ') || '—';
    $('#notes').replaceChildren(...(p.notlar ? RokuMarkdown.render(p.notlar, p.yol, true).nodes : []));
    $('#no-notes').hidden = !!p.notlar; $('#detail-error').hidden = true;
  } catch (e) { $('#detail-error').textContent = e.message; $('#detail-error').hidden = false; }
}
if (id) { $('#list-view').hidden = true; $('#detail-view').hidden = false; detail(); }
else { $('#filter').addEventListener('input', draw); list(); setInterval(list, 20000); }
