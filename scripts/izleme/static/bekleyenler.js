const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
for (const a of document.querySelectorAll('.nav__item')) if (a.getAttribute('href') === '/bekleyenler') a.setAttribute('aria-current', 'page');
const KIND = {plan: ['running', 'Plan onayı'], birlesim: ['queued', 'Birleşim onayı'], karar: ['tag', 'Soru']};
let busy = false;
// Proje sahibi bir şık seçtiyse ya da yazıyorsa liste yeniden çizilmez; seçimi kaybolmasın.
const editing = () => [...document.querySelectorAll('#groups textarea')].some(t => t.value.trim()) || !!document.querySelector('#groups input:checked');
// Taslak: yazılan not ve seçilen şık tarayıcıda saklanır; sayfa yenilense, sekme kapansa ya da gönderim başarısız
// olsa da geri gelir. Cevap kaydedilince silinir.
const draftKey = q => `roku-soru:${q.id}:${q.key}`;
function keepDraft(q, box) {
  const note = box.querySelector('textarea');
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(q)) || 'null');
    if (d) { if (d.note) note.value = d.note; for (const i of box.querySelectorAll('input[type=radio]')) if (i.value === d.choice) i.checked = true; }
  } catch (e) { /* taslak okunamazsa boş başlar */ }
  const save = () => { try { localStorage.setItem(draftKey(q), JSON.stringify({choice: box.querySelector('input:checked')?.value || '', note: note.value})); } catch (e) { /* özel pencere */ } };
  box.addEventListener('input', save); box.addEventListener('change', save);
}
async function send(q, choice, note, box) {
  if (busy) return; busy = true;
  box.querySelectorAll('button,input,textarea').forEach(n => { n.disabled = true; });
  try {
    const r = await fetch('/api/cevaplar', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({answers: [{id: q.id, key: q.key, choice, note: note || ''}]})});
    if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || 'HTTP ' + r.status); }
    $('#error').hidden = true;
    try { localStorage.removeItem(draftKey(q)); } catch (e) { /* özel pencere */ }
    box.remove();
  } catch (e) {
    $('#error').textContent = 'Cevap gönderilemedi: ' + e.message + '. Seçimin korunuyor; tekrar dene.'; $('#error').hidden = false;
    box.querySelectorAll('button,input,textarea').forEach(n => { n.disabled = false; });
  }
  busy = false; load();
}
function card(top, acts, extra) { const box = el('article', 'card card--plain item'), row = el('div', 'item__top'); row.append(...top); if (acts) row.append(acts); box.append(row); if (extra) box.append(extra); return box; }
function main(title, sub, href) { const m = el('div', 'item__main'), s = el('strong'); if (href) { const a = el('a', '', title); a.href = href; s.append(a); } else s.textContent = title; m.append(s); if (sub) m.append(el('span', 'card__sub', sub)); return m; }
function approval(q) {
  const kind = KIND[q.kind], acts = el('div', 'item__acts');
  const href = q.kind === 'plan' && q.ref ? '/plan/' + encodeURIComponent(q.ref) : null;
  const note = el('textarea', 'field__control'); note.placeholder = 'Not (isteğe bağlı; değişiklik istiyorsan ne değişsin)'; note.setAttribute('aria-label', 'Not');
  const extra = el('div', 'item__note'); extra.append(note);
  const box = card([el('span', 'chip chip--' + kind[0], kind[1]), main(q.title, q.context, href)], acts, extra);
  q.options.forEach((o, i) => { const b = el('button', 'btn' + (i === 0 ? ' btn--primary' : ''), o); b.type = 'button'; b.onclick = () => send(q, o, note.value.trim(), box); acts.append(b); });
  if (href) { const a = el('a', 'btn btn--sm', 'Planı aç'); a.href = href; acts.prepend(a); }
  keepDraft(q, box);
  return box;
}
// Soru kendisi cevap formudur: şıklar, isteğe bağlı not, Gönder. Ayrı sayfaya gitmek gerekmez.
function question(q) {
  const box = el('article', 'card card--plain item q');
  const top = el('div', 'item__top'); top.append(el('span', 'chip chip--tag', 'Soru'), main(q.title, ''));
  box.append(top);
  if (q.context) { const c = el('p', 'muted q__context', q.context); box.append(c); }
  const name = 'c-' + q.id + '-' + q.key;
  if (q.recommendation && !q.options.includes(q.recommendation)) { const p = el('p'); p.append(el('span', 'chip chip--tag', 'Öneri'), ' ' + q.recommendation); box.append(p); }
  let set = null;
  if (q.options.length) {
    set = el('fieldset', 'choices'); set.append(el('legend', '', 'Cevabın'));
    for (const o of q.options) {
      const label = el('label', 'choice'), input = el('input'); input.type = 'radio'; input.name = name; input.value = o;
      label.append(input, el('span', '', o)); if (o === q.recommendation) label.append(el('span', 'chip chip--tag', 'Önerilen'));
      set.append(label);
    }
    box.append(set);
  }
  const note = el('textarea', 'field__control'); note.placeholder = q.options.length ? 'Şıklardan hiçbiri uymuyorsa cevabını buraya yaz; ya da seçimine not ekle…' : 'Cevabını yaz…';
  note.setAttribute('aria-label', q.options.length ? 'Başka bir cevap ya da not' : 'Cevabın');
  const extra = el('div', 'item__note'); extra.append(note); box.append(extra);
  const acts = el('div', 'item__acts q__acts'), go = el('button', 'btn btn--primary', 'Gönder'); go.type = 'button';
  const hint = el('span', 'card__sub', ''); acts.append(go, hint); box.append(acts);
  go.onclick = () => {
    const choice = set?.querySelector('input:checked')?.value || '', text = note.value.trim();
    if (!choice && !text) { hint.textContent = 'Bir şık seç ya da cevabını yaz.'; return; }
    send(q, choice, text, box);
  };
  keepDraft(q, box);
  return box;
}
function section(name, items) { const s = el('section', 'section'), list = el('div', 'inbox'); s.append(el('h2', 't-title', name + ' · ' + items.length)); list.append(...items); s.append(list); return s; }
function draw(d) {
  const out = [];
  const isApproval = q => q.kind === 'plan' || q.kind === 'birlesim';
  const approvals = d.questions.filter(isApproval), asks = d.questions.filter(q => !isApproval(q));
  if (asks.length) out.push(section('Cevabını bekleyen sorular', asks.map(question)));
  if (approvals.length) out.push(section('Onayını bekleyenler', approvals.map(approval)));
  if (d.plans.length) out.push(section('Onay bekleyen planlar', d.plans.map(p => { const a = el('a', 'btn', 'Planı aç'); a.href = '/plan/' + encodeURIComponent(p.id); const acts = el('div', 'item__acts'); acts.append(a); return card([el('span', 'chip chip--running', 'Plan'), main(p.title, 'Onay sorusu henüz açılmamış; yönetici planı onaya sunmalı.', a.href)], acts); })));
  if (d.trees.length) out.push(section('Karar bekleyen çalışma ağaçları', d.trees.map(t => card([el('span', 'chip chip--queued', 'Ağaç'), main(t.name, t.reason + ' Silinsin mi, saklansın mı; yöneticiye söyle.', '/ekip')]))));
  if (d.sync.length) out.push(section('RokuOS aktarımı', d.sync.map(x => card([el('span', 'chip chip--failed', x.kind === 'catisma' ? 'Çatışma' : 'Başka hesap'), main(x.text, '', '/ekip')]))));
  $('#groups').replaceChildren(...out);
  $('#clear').hidden = d.total > 0;
  $('#nolock').hidden = d.ownerLock !== 'yok';
  $('#listen').hidden = d.watching || !d.questions.length;
}
async function load() {
  if (busy || editing()) return;
  try {
    const r = await fetch('/api/bekleyenler', {cache: 'no-store'});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    if (busy || editing()) return;
    draw(d);
  } catch (e) { $('#error').textContent = 'Liste alınamadı: ' + e.message; $('#error').hidden = false; }
}
load(); setInterval(() => { if (!document.hidden) load(); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
