const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
for (const a of document.querySelectorAll('.nav__item')) if (a.getAttribute('href') === '/toplantilar') a.setAttribute('aria-current', 'page');
const id = new URLSearchParams(location.search).get('t') || '';
const size = n => n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const state = m => el('span', 'chip chip--' + (m.rapor === 'tamam' ? 'ready' : 'queued'), m.rapor === 'tamam' ? 'Rapor hazır' : 'Rapor yazılıyor');
const tasks = m => m.gorev ? m.gorev + ' görev' + (m.acilmamisGorev ? ' (' + m.acilmamisGorev + ' açılmadı)' : '') : 'Görev yok';

async function list() {
  try {
    const r = await fetch('/api/toplantilar', {cache: 'no-store'});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    $('#meets').replaceChildren(...d.items.map(m => {
      const a = el('a', 'card card--plain meet'); a.href = '/toplantilar?t=' + encodeURIComponent(m.kimlik);
      const top = el('div', 'meet__top'); top.append(el('strong', '', m.baslik), state(m));
      const facts = el('div', 'meet__facts');
      for (const t of [m.tarih, [m.tur, m.sure].filter(Boolean).join(' · '), tasks(m), m.kare ? m.kare + ' kare' : '', m.dosya ? m.dosya + ' dosya' : '', m.rokuos ? "RokuOS'a aktarıldı" : ''].filter(Boolean)) facts.append(el('span', '', t));
      a.append(top, facts); return a;
    }));
    $('#empty').hidden = d.items.length > 0;
    if (!d.modul) { $('#empty-title').textContent = 'Toplantı modülü bu projede açık değil'; $('#empty-text').textContent = 'Açmak proje sahibinin kararıdır; yöneticiye söylemen yeterli.'; }
    $('#error').hidden = true;
  } catch (e) { $('#error').textContent = 'Toplantılar okunamadı: ' + e.message; $('#error').hidden = false; }
}

const TABS = [['rapor', 'Rapor'], ['dokum', 'Tam döküm'], ['kareler', 'Kareler'], ['dosyalar', 'Dosyalar']];
function show(name) {
  for (const [key] of TABS) { $('#p-' + key).hidden = key !== name; const b = document.getElementById('tab-' + key); if (b) b.setAttribute('aria-selected', key === name ? 'true' : 'false'); }
  document.querySelector('.plan__rail').hidden = name !== 'rapor' || !$('#toc').children.length;
  try { sessionStorage.setItem('toplanti-sekme', name); } catch (e) { /* sekme hatırlanmazsa rapor açılır */ }
}
function figure(url, caption, alt) {
  const f = el('figure', 'shot'), a = el('a'), img = el('img');
  a.href = url; a.target = '_blank'; a.rel = 'noopener'; img.src = url; img.alt = alt; img.loading = 'lazy';
  a.append(img); f.append(a, el('figcaption', '', caption)); return f;
}
async function detail() {
  try {
    const r = await fetch('/api/toplanti/' + encodeURIComponent(id), {cache: 'no-store'});
    if (r.status === 404) throw new Error('Bu toplantı bulunamadı: ' + id);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const m = await r.json();
    document.title = m.baslik + ' · ' + document.title.split(' · ').pop();
    $('#title').textContent = m.baslik; $('#chips').replaceChildren(state(m));
    $('#m-date').textContent = m.tarih || '—'; $('#m-kind').textContent = [m.tur, m.sure].filter(Boolean).join(' · ') || '—';
    $('#m-source').textContent = m.kaynak || '—'; $('#m-tasks').textContent = tasks(m);
    // Konuşanlar: sesin bağlandığı kişi ve ne kadar emin olunduğu; dayanak üzerine gelince okunur.
    $('#m-people-box').hidden = !m.konusanlar.length;
    $('#m-people').replaceChildren(...m.konusanlar.map(k => { const a = el('a', 'chip chip--' + (k.guven === 'kesin' ? 'ready' : 'queued'), k.ad + (k.guven === 'kesin' ? '' : ' (olası)')); a.href = '/kisiler?k=' + encodeURIComponent(k.kimlik); a.title = k.dayanak; return a; }));
    const counts = {kareler: m.kareler.length, dosyalar: m.dosyalar.length};
    $('#tabs').replaceChildren(...TABS.filter(([key]) => !(key in counts) || counts[key]).map(([key, label]) => {
      const b = el('button', 'btn btn--sm', label + (counts[key] ? ' (' + counts[key] + ')' : '')); b.type = 'button'; b.id = 'tab-' + key;
      b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'p-' + key); b.onclick = () => show(key); return b;
    }));
    $('#lead').textContent = m.ozet; $('#lead').hidden = !m.ozet;
    $('#draft').hidden = m.rapor === 'tamam';
    const body = $('#rapor');
    body.innerHTML = m.html; // sunucu plan sayfalarının izin listesiyle ayıklar; bu sayfa satır içi betik çalıştırmaz
    if (m.atilan) body.prepend(el('p', 'card card--cream notice', 'Bu raporun ' + m.atilan + ' parçası panoda gösterilmedi (betik, form, çizim ya da kapanmamış blok). Dosyanın tamamı: ' + m.yol));
    for (const table of body.querySelectorAll('table')) {
      // Toplantı sağlığı tablosunda durum bir çiple söylenir: İyi, Orta, Zayıf.
      if (table.hasAttribute('data-saglik')) for (const cell of table.querySelectorAll('tbody td:nth-child(2)')) {
        const text = cell.textContent.trim(), tone = {'İyi': 'ready', 'Orta': 'queued', 'Zayıf': 'failed'}[text];
        if (tone) cell.replaceChildren(el('span', 'chip chip--' + tone, text));
      }
      table.classList.add('table'); const box = el('div', 'table-wrap'); table.replaceWith(box); box.append(table);
    }
    // Rapordaki şekiller: videodan kare (data-kare, zamanla) ya da toplantının dosyası (data-ek, adla).
    for (const f of body.querySelectorAll('figure[data-kare], figure[data-ek]')) {
      const time = f.dataset.kare, part = Number(f.dataset.bolum || 1);
      const found = time !== undefined ? m.kareler.find(k => k.zaman === time && k.bolum === part) : m.dosyalar.find(d => d.gorsel && d.ad === f.dataset.ek);
      const caption = f.querySelector('figcaption') || f.appendChild(el('figcaption'));
      caption.prepend(el('span', 'chip chip--tag', time !== undefined ? 'Video ' + time : 'Dosya ' + f.dataset.ek));
      if (!found) { f.setAttribute('data-yok', ''); caption.append(el('span', '', ' (Bu görsel bu makinede yok.)')); continue; }
      const a = el('a'), img = el('img');
      a.href = found.url; a.target = '_blank'; a.rel = 'noopener'; img.src = found.url; img.loading = 'lazy';
      img.alt = time !== undefined ? 'Videodan kare, ' + time : 'Toplantıda kullanılan görsel: ' + f.dataset.ek;
      a.append(img); f.prepend(a);
    }
    const heads = [...body.querySelectorAll('section > h2')];
    heads.forEach((h, i) => { h.id = 'bolum-' + (i + 1); h.dataset.no = i + 1; });
    $('#toc').replaceChildren(...heads.map(h => { const a = el('a', 'toc__item', h.textContent); a.href = '#' + h.id; return a; }));
    $('#dokum').replaceChildren(...RokuMarkdown.render(m.dokumMetni.split('\n').slice(1).join('\n'), m.yol.replace('rapor.html', 'dokum.md'), true).nodes);
    const parts = new Set(m.kareler.map(k => k.bolum)).size > 1;
    $('#kareler').replaceChildren(...m.kareler.map(k => figure(k.url, (parts ? 'Bölüm ' + k.bolum + ' · ' : '') + k.zaman, 'Videodan kare, ' + k.zaman)));
    $('#gorseller').replaceChildren(...m.dosyalar.filter(f => f.gorsel).map(f => figure(f.url, f.ad, 'Toplantıda kullanılan görsel: ' + f.ad)));
    $('#belgeler').replaceChildren(...m.dosyalar.filter(f => !f.gorsel).map(f => { const li = el('li'), a = el('a', '', f.ad); a.href = f.url; li.append(a, el('span', 'muted', ' · ' + size(f.boyut) + ' · indirilir')); return li; }));
    let wanted = 'rapor';
    try { wanted = sessionStorage.getItem('toplanti-sekme') || 'rapor'; } catch (e) { /* varsayılan sekme */ }
    show(document.getElementById('tab-' + wanted) ? wanted : 'rapor');
    $('#detail-error').hidden = true;
  } catch (e) { $('#detail-error').textContent = e.message; $('#detail-error').hidden = false; }
}
if (id) { $('#list-view').hidden = true; $('#detail-view').hidden = false; $('#refresh').onclick = detail; detail(); }
else { list(); setInterval(list, 15000); }
