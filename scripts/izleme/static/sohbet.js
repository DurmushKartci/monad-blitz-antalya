/* Yönetici sohbeti: Yönetici sayfasında tam ekran, diğer bütün sayfalarda sağda duran panel.
   Sayfa değişince panel kaldığı yerden sürer: akış, seçili sekme, kaydırma konumu ve yazılmakta olan mesaj
   sekmenin belleğinde (sessionStorage) tutulur ve yeni sayfada ilk çizimden önce geri konur. */
(() => {
  const shell = document.querySelector('.shell');
  let root = document.querySelector('[data-sohbet="sayfa"]');
  const dock = !root;
  if (!shell) return;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const local = {get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* özel pencere */ } }};
  const CACHE = 'pano:sohbet';
  let saved = {};
  try { saved = JSON.parse(sessionStorage.getItem(CACHE) || '{}') || {}; } catch (e) { saved = {}; }

  const clock = t => new Date(t).toLocaleTimeString('tr-TR', {timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit'});
  const clockS = t => new Date(t).toLocaleTimeString('tr-TR', {timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', second: '2-digit'});
  const day = t => new Date(t).toLocaleDateString('tr-TR', {timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long'});
  const flat = s => String(s || '').replace(/\s+/g, ' ').trim();
  const FROM_BOARD = '(Bu mesaj proje sahibinden, panonun';
  const coarse = matchMedia('(pointer: coarse)').matches;

  // ---- İskelet: tam sayfa ve panel aynı parçalardan kurulur ----
  const ui = {};
  function build() {
    if (dock) { root = el('aside', 'sohbet chat'); root.setAttribute('aria-label', 'Yönetici sohbeti'); }
    const head = el('header', 'chat__head');
    ui.state = el('span', 'chat__state', ' '); ui.state.setAttribute('role', 'status');
    if (dock) {
      const full = el('a', 'btn btn--sm', 'Tam sayfa'); full.href = '/yonetici';
      ui.hide = el('button', 'btn btn--sm', 'Gizle'); ui.hide.type = 'button'; ui.hide.title = 'Sohbeti gizle; kenar çubuğundan yeniden açılır';
      const acts = el('span', 'sohbet__acts'); acts.append(full, ui.hide);
      head.append(el('h2', 'chat__title', 'Yönetici'), ui.state, acts);
    } else {
      const crumb = el('p', 'crumb', 'Roku Project'); crumb.dataset.project = '';
      head.append(crumb, el('h1', '', 'Yönetici'), ui.state);
    }
    ui.inbox = el('a', 'chat__inbox'); ui.inbox.href = '/bekleyenler'; ui.inbox.hidden = true;
    ui.who = el('div', 'who'); ui.who.setAttribute('role', 'group'); ui.who.setAttribute('aria-label', 'Kimi izliyorsun'); ui.who.hidden = true;
    ui.thread = el('div', 'thread'); ui.thread.tabIndex = 0; ui.thread.setAttribute('aria-label', 'Konuşma');
    ui.turns = el('div', 'thread__in'); ui.turns.setAttribute('aria-live', 'polite'); ui.thread.append(ui.turns);
    ui.readonly = el('div', 'composer'); ui.readonly.hidden = true;
    ui.readonly.append(el('p', 'chat__readonly', 'Bu agent\'ı yalnız izliyorsun; mesaj yöneticiye yazılır.'));
    ui.form = el('form', 'composer');
    const inner = el('div', 'composer__in'), box = el('div', 'composer__box'), label = el('label', 'sr', 'Yöneticiye mesaj');
    ui.error = el('p', 'card card--rose notice'); ui.error.setAttribute('role', 'alert'); ui.error.hidden = true;
    ui.text = el('textarea'); ui.text.id = 'sohbet-metin'; ui.text.name = 'text'; ui.text.rows = 1; ui.text.placeholder = 'Yöneticiye yaz ya da dosya bırak…';
    label.htmlFor = 'sohbet-metin';
    ui.send = el('button', 'composer__send'); ui.send.type = 'submit'; ui.send.setAttribute('aria-label', 'Gönder'); ui.send.disabled = true;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    for (const d of ['M12 19V5', 'M6 11l6-6 6 6']) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); svg.append(p); }
    ui.send.append(svg);
    ui.attach = el('button', 'composer__attach'); ui.attach.type = 'button'; ui.attach.setAttribute('aria-label', 'Dosya ekle'); ui.attach.title = 'Dosya ekle';
    const clip = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); clip.setAttribute('viewBox', '0 0 24 24'); clip.setAttribute('aria-hidden', 'true');
    { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M20 11.5l-8.2 8.2a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.4a1.7 1.7 0 0 1-2.4-2.4l7.7-7.7'); clip.append(p); }
    ui.attach.append(clip);
    ui.pick = el('input'); ui.pick.type = 'file'; ui.pick.multiple = true; ui.pick.hidden = true; ui.pick.tabIndex = -1;
    ui.files = el('ul', 'composer__files'); ui.files.hidden = true; ui.files.setAttribute('aria-label', 'Eklenen dosyalar');
    box.append(label, ui.attach, ui.text, ui.send, ui.pick);
    const hint = el('div', 'composer__hint');
    ui.keeper = el('span', '', ' '); ui.keys = el('span', 'composer__keys', coarse ? '' : 'Enter gönderir · Shift+Enter yeni satır');
    hint.append(ui.keeper, ui.keys);
    ui.fileError = el('p', 'card card--rose notice'); ui.fileError.setAttribute('role', 'alert'); ui.fileError.hidden = true;
    inner.append(ui.error, ui.fileError, ui.files, box, hint); ui.form.append(inner);
    root.append(head, ui.inbox, ui.who, ui.thread, ui.readonly, ui.form);
    if (dock) shell.append(root);
  }
  build();
  if (!dock) for (const a of document.querySelectorAll('.nav__item')) if (a.getAttribute('href') === '/yonetici') a.setAttribute('aria-current', 'page');

  // ---- Panel: aç/gizle. Geniş ekranda kanvasın yanında durur, dar ekranda üstüne açılır; telefonda Yönetici sayfası kullanılır ----
  let unread = false, opener = null;
  const wide = matchMedia('(min-width: 1200px)');
  // Tercih iki genişlik için ayrı tutulur: geniş ekranda açık panel, dar ekranda içeriğin üstünü kendiliğinden örtmez.
  const prefKey = () => 'pano:sohbet-panel' + (wide.matches ? '' : '-dar');
  const isOpen = () => !dock || (local.get(prefKey()) || (wide.matches ? 'acik' : 'kapali')) === 'acik';
  function paintDock() {
    if (!dock) return;
    const open = isOpen();
    shell.dataset.dock = open ? 'acik' : 'kapali';
    root.hidden = !open;
    if (open) unread = false;
    if (opener) {
      opener.hidden = open;
      opener.dataset.yeni = unread ? '1' : '0';
      opener.textContent = unread ? 'Yönetici yazdı · sohbeti aç' : 'Yönetici sohbetini aç';
    }
  }
  function setOpen(open) {
    local.set(prefKey(), open ? 'acik' : 'kapali'); paintDock();
    if (open) { signature = ''; render(); grow(); ui.thread.scrollTop = ui.thread.scrollHeight; }
  }
  if (dock) {
    const foot = document.querySelector('.sidebar__foot');
    if (foot) {
      opener = el('button', 'btn btn--sm sohbet-open'); opener.type = 'button';
      opener.addEventListener('click', () => setOpen(true));
      foot.prepend(opener);
    }
    ui.hide.addEventListener('click', () => setOpen(false));
    wide.addEventListener('change', () => { paintDock(); if (isOpen()) { signature = ''; render(); grow(); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !wide.matches && isOpen() && root.contains(document.activeElement)) setOpen(false); });
  }

  // ---- Veri ----
  let images = saved.images || [], messages = saved.messages || [], moves = saved.moves || [];
  let lastSeq = saved.lastSeq || 0, firstLive = !moves.length, keeper = false, signature = '', seenAt = saved.seenAt || 0;
  const opened = new Set(saved.opened || []), closed = new Set(saved.closed || []);
  // Renk addan hesaplanır: aynı worker her zaman aynı rengi alır, kimse elle atamaz. Yönetici renksizdir.
  const tone = name => { if (!name || name === 'yönetici') return ''; let h = 0; for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0; return String(h % 8 + 1); };
  // Worker lakabı (Canlı durum'daki eğlenceli ad) kabuğun durum olayından gelir; yoksa teknik ad görünür.
  let nicks = saved.nicks || {};
  const nick = name => nicks[name] || name;
  document.addEventListener('pano:durum', e => {
    const next = Object.fromEntries(((e.detail && e.detail.workers) || []).filter(w => w.lakap).map(w => [w.worker, w.lakap]));
    if (JSON.stringify(next) !== JSON.stringify(nicks)) { nicks = next; ui.who.dataset.sig = ''; signature = ''; render(); }
  });
  // Seni bekleyen iş varsa sohbetin başında yazar; tıklayınca Beni bekleyenler açılır.
  document.addEventListener('pano:bekleyen', e => {
    const n = (e.detail && e.detail.total) || 0, first = e.detail && e.detail.first;
    ui.inbox.hidden = !n || location.pathname === '/bekleyenler';
    ui.inbox.replaceChildren(el('strong', '', n === 1 ? 'Seni bekleyen bir iş var' : n + ' iş seni bekliyor'), el('span', '', first ? first + (n > 1 ? ' ve ' + (n - 1) + ' iş daha' : '') : ''), el('span', 'chat__inbox-go', 'Aç'));
  });
  // Her agent'ın hangi model ve effort'la çalıştığı (hook dökümden görür; yoksa satır ya da politika). Her yerde yazılır.
  let agents = saved.agents || {};
  const prettyModel = m => { const c = /^claude-([a-z]+)-(\d+)(?:-(\d+))?/.exec(m || ''); return c ? c[1][0].toUpperCase() + c[1].slice(1) + ' ' + c[2] + (c[3] ? '.' + c[3] : '') : (m || ''); };
  const ident = name => { const a = agents[name] || {}; const t = [prettyModel(a.model) || 'model bilinmiyor', a.effort || 'effort bilinmiyor'].join(' · '); return a.kaynak === 'politika' ? t + ' (politika)' : t; };
  const asked = new URLSearchParams(location.search);
  // '' herkes, 'yönetici' ya da bir worker / alt agent adı. Tam sayfada adres belirler; panelde son seçim kalır.
  let view = dock ? (saved.view || '') : (asked.has('kim') ? asked.get('kim') : (saved.view || ''));
  const fallback = dock ? '' : (asked.get('ajan') || '');  // eski kayıtlarda worker, profil adıyla yazılmış olabilir

  /* Konuşma iki kaynaktan kurulur: panodan yazılan mesajlar (ve yöneticinin son cevabı) ile
     hook'un yazdığı canlı hareketler (sözler, araç çağrıları). İkisi zamana göre tek akışa dizilir. */
  function drawWho() {
    // Hareketi görülen her agent bir sekme olur: yöneticiyle konuşulur, diğerleri yalnız izlenir.
    const names = [...new Set(moves.filter(i => i.who).map(i => i.who))].filter(n => n !== 'yönetici').sort();
    if (view && view !== 'yönetici' && !names.includes(view)) {
      // Canlı durum'dan gelindi ama bu adla hareket yok: profil adıyla yazılmışsa ona geç, yoksa adı boş sekme olarak tut.
      if (fallback && names.includes(fallback)) view = fallback; else names.push(view);
    }
    const tabs = [['', 'Hepsi'], ['yönetici', 'Yönetici'], ...names.map(n => [n, nick(n)])], box = ui.who;
    box.hidden = !names.length;
    const sig = JSON.stringify(tabs) + view + JSON.stringify(agents);
    if (box.dataset.sig !== sig) {
      box.dataset.sig = sig;
      box.replaceChildren(...tabs.map(([value, label]) => {
        const b = el('button', 'btn btn--sm who-tab'); b.type = 'button'; b.append(el('span', '', label));
        if (value) { const m = el('small', 'who-tab__model', ident(value)); b.append(m); b.title = label + ' — ' + ident(value); }
        if (tone(value)) b.dataset.tone = tone(value);
        b.setAttribute('aria-pressed', String(value === view));
        b.addEventListener('click', () => {
          view = value;
          if (!dock) history.replaceState(null, '', value ? '?kim=' + encodeURIComponent(value) : location.pathname);
          signature = ''; render(); ui.thread.scrollTop = ui.thread.scrollHeight;
        });
        return b;
      }));
    }
    const watching = view && view !== 'yönetici';
    ui.form.hidden = watching; ui.readonly.hidden = !watching;
  }
  function timeline() {
    const rows = [], other = view && view !== 'yönetici';
    if (other) {
      for (const i of moves) {
        if (i.who !== view) continue;
        const t = Date.parse(i.at) + i.seq / 1000;
        rows.push(i.kind === 'mesaj' ? {t, type: 'note', text: i.text, at: i.at, who: i.who} : {t, type: 'step', move: i});
      }
      return rows.sort((a, b) => a.t - b.t);
    }
    const replies = messages.filter(m => m.reply).map(m => flat(m.reply));
    for (const m of messages) {
      // Ekli dosyaların yolları yöneticiye giden metnin sonundadır; sohbette yol yerine dosya adları gösterilir.
      const said = m.files && m.files.length ? [m.text.replace(/(^|\n\n)Ekli dosyalar \([^\n]*\n(- [^\n]*\n?)+$/, ''), 'Ek: ' + m.files.map(f => f.name).join(', ')].filter(Boolean).join('\n') : m.text;
      rows.push({t: Date.parse(m.at), type: 'me', text: said, at: m.at, status: m.status});
      if (m.reply) rows.push({t: Date.parse(m.finishedAt || m.at) + 1, type: m.status === 'hata' ? 'error' : 'answer', text: m.reply, at: m.finishedAt || m.at});
    }
    for (const g of images) rows.push({t: Date.parse(g.at), type: 'shot', image: g, at: g.at});
    for (const i of moves) {
      if (view === 'yönetici' && i.who && i.who !== 'yönetici') continue;
      const t = Date.parse(i.at) + i.seq / 1000;
      if (i.kind === 'gap') rows.push({t, type: 'gap', text: i.text});
      else if (i.kind === 'istek' && (!i.who || i.who === 'yönetici')) { if (!i.text.startsWith(FROM_BOARD)) rows.push({t, type: 'me', text: i.text, at: i.at, desk: true}); }
      else if (i.kind === 'mesaj') {
        // Yöneticinin son cevabı mesajın kendisinde tam hâliyle durur; aynı sözü ikinci kez gösterme.
        const head = flat(i.text).replace(/…$/, '').slice(0, 120);
        if (!replies.some(r => r.startsWith(head))) rows.push({t, type: 'note', text: i.text, at: i.at, who: i.who});
      } else rows.push({t, type: 'step', move: i});
    }
    return rows.sort((a, b) => a.t - b.t);
  }
  function stepRow(i) {
    const row = el('div', 'step'), body = el('div'), time = el('time', '', clockS(i.at));
    if (tone(i.who)) row.dataset.tone = tone(i.who);
    time.dateTime = i.at;
    if (i.who !== 'yönetici') { const w = el('span', 'step__who', nick(i.who)); w.append(el('small', 'step__model', ' ' + ident(i.who))); body.append(w, ' · '); }
    body.append(el('strong', '', i.label + (i.kind === 'arac' ? ' ' : ': ')), i.kind === 'arac' ? el('code', '', i.text) : document.createTextNode(i.text));
    row.append(time, body);
    return row;
  }
  function bubble(row) {
    const turn = el('div', 'turn turn--' + row.type), meta = el('div', 'turn__meta');
    if (row.type === 'note' && tone(row.who)) turn.dataset.tone = tone(row.who);
    if (row.type === 'shot') {
      // Yöneticinin, proje sahibi istediği için panoya koyduğu ekran görüntüsü; tıklayınca tam boy açılır.
      const g = row.image, fig = el('figure', 'chat__shot'), link = el('a'), img = el('img');
      link.href = '/goruntu/' + g.id; link.target = '_blank'; link.rel = 'noopener';
      img.src = '/goruntu/' + g.id; img.alt = g.title; img.loading = 'lazy';
      link.append(img); fig.append(link, el('figcaption', '', g.title + (g.note ? ' — ' + g.note : '')));
      meta.append(el('span', '', 'Yönetici · görüntü · ' + clock(row.at)));
      turn.append(meta, fig);
      return turn;
    }
    if (row.type === 'me') {
      meta.append(el('span', '', (row.desk ? 'Sen (bilgisayardan) · ' : 'Sen · ') + clock(row.at)));
      if (row.status === 'bekliyor') meta.append(el('span', 'chip chip--queued', 'Sırada'));
      if (row.status === 'hata') meta.append(el('span', 'chip chip--failed', 'Hata'));
      if (row.status === 'iletildi') meta.append(el('span', 'chip chip--ready', 'Yöneticiye iletildi'));
    } else {
      const who = row.who && row.who !== 'yönetici' ? row.who : 'yönetici';
      meta.append(el('span', '', (who !== 'yönetici' ? nick(who) : 'Yönetici') + ' · ' + clock(row.at)), el('small', 'turn__model', ident(who)));
    }
    // Agent'ların yazdığı Markdown'dır: HTML olarak değil, güvenli düğümler olarak çizilir. Senin yazdığın düz metin kalır.
    const body = el('div', 'bubble');
    if (row.type !== 'me' && window.RokuMarkdown) { body.classList.add('md'); try { body.append(...window.RokuMarkdown.render(row.text, 'x', false).nodes); } catch (e) { body.classList.remove('md'); body.textContent = row.text; } }
    else body.textContent = row.text;
    turn.append(meta, body);
    return turn;
  }
  function render() {
    drawWho();
    const rows = timeline(), sig = JSON.stringify(rows.map(r => [r.t, r.type, r.status, r.image && r.image.id]));
    const box = ui.thread, inner = ui.turns;
    const mine = view ? moves.filter(i => i.who === view) : moves;
    const busy = (!view || view === 'yönetici') && messages.some(m => m.status === 'isleniyor') || (mine.length > 0 && Date.now() - Date.parse(mine[mine.length - 1].at) < 45000 && !(mine[mine.length - 1].kind === 'durum' && ['bitti', 'durdu'].includes(mine[mine.length - 1].text)));
    ui.state.textContent = busy ? 'çalışıyor' : messages.some(m => m.status === 'bekliyor') ? 'mesaj sırada' : 'bekliyor';
    // Panel gizliyken yöneticinin yeni sözü kenar çubuğundaki düğmede haber verilir.
    const said = rows.filter(r => r.type === 'answer' || r.type === 'error' || (r.type === 'note' && (!r.who || r.who === 'yönetici'))).pop();
    if (said) { if (isOpen() || !seenAt) seenAt = said.t; else if (said.t > seenAt && !unread) { unread = true; paintDock(); } }
    if (!isOpen()) return;
    if (sig + busy + view === signature) return;
    signature = sig + busy + view;
    const stick = box.scrollTop + box.clientHeight >= box.scrollHeight - 80;
    const nodes = [];
    let group = null, lastDay = '';
    const flush = last => {
      if (!group) return;
      const key = group[0].seq, steps = el('details', 'steps-box'), sum = el('summary'), tail = group[group.length - 1];
      steps.open = opened.has(key) || (last && !closed.has(key));
      sum.append(el('span', '', group.length + ' adım · ' + tail.label + ' ' + tail.text));
      steps.append(sum, ...group.map(stepRow));
      steps.addEventListener('toggle', () => { (steps.open ? opened : closed).add(key); (steps.open ? closed : opened).delete(key); });
      nodes.push(steps); group = null;
    };
    rows.forEach(row => {
      if (row.type === 'step') { (group = group || []).push(row.move); return; }
      flush(false);
      if (row.type === 'gap') { nodes.push(el('div', 'turn__meta', row.text)); return; }
      const d = day(row.at);
      if (d !== lastDay) { lastDay = d; nodes.push(el('div', 'turn__meta', d)); }
      nodes.push(bubble(row));
    });
    flush(true);
    if (busy) { const w = el('div', 'working'); w.append(el('i'), el('i'), el('i'), el('span', '', (view && view !== 'yönetici' ? nick(view) : 'Yönetici') + ' çalışıyor')); nodes.push(w); }
    if (!rows.length) {
      const w = el('div', 'welcome');
      if (view && view !== 'yönetici') w.append(el('h2', '', nick(view)), el('p', 'muted', 'Bu worker için kayıtlı hareket yok. Çalışmaya başladığında adımları burada görünür; bilgisayarda her worker için son 10 hareket saklanır.'));
      else w.append(el('h2', '', 'Yöneticiye ne yaptıralım?'), el('p', 'muted', 'Yazdığın mesaj bilgisayardaki yöneticiye gider. Ne yaptığını adım adım burada izlersin; soruları ve onayları Beni bekleyenler sayfasına düşer.'));
      nodes.push(w);
    }
    inner.replaceChildren(...nodes);
    if (stick) box.scrollTop = box.scrollHeight;
  }
  async function loadMessages() {
    const r = await fetch('/api/mesajlar', {cache: 'no-store'}); if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    messages = d.messages; keeper = d.keeper; ui.text.maxLength = d.limit;
    const g = await fetch('/api/goruntuler', {cache: 'no-store'});
    if (g.ok) images = (await g.json()).images;
    const atDesk = 'Yönetici bilgisayarda çalışıyor; mesajın bir sonraki adımında ona iletilir.';
    ui.keeper.textContent = d.managerLinked === false ? 'Yönetici oturumu panoya bağlı değil: sözleri ve komutları burada görünmez. Oturum proje klasöründe yeniden açılmalı.'
      : d.managerBusy && !messages.some(m => m.status === 'isleniyor') ? atDesk
      : keeper ? ''
      : 'Bekçi çalışmıyor: mesajın sırada bekler; yönetici oturumu çalışmaya başlayınca iletilir.';
  }
  async function loadMoves() {
    const r = await fetch('/api/hareketler?sonra=' + lastSeq, {cache: 'no-store'}); if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    if (d.agents && JSON.stringify(d.agents) !== JSON.stringify(agents)) { agents = d.agents; signature = ''; }
    if (d.seq < lastSeq) { lastSeq = 0; moves = []; firstLive = true; signature = ''; }   // kayıt sıfırlandı: bellekteki akış geçersiz
    const fresh = d.items.filter(i => i.seq > lastSeq);
    if (!fresh.length) { if (!signature) render(); return; }
    // Bilgisayarda yalnız son hareketler durur; sayfa kapalıyken ya da hızlı akışta kaçan olursa söylenir.
    if (!firstLive && fresh[0].seq > lastSeq + 1) moves.push({seq: lastSeq + .5, at: fresh[0].at, kind: 'gap', text: (fresh[0].seq - lastSeq - 1) + ' adım arada kaçtı'});
    moves.push(...fresh); moves = moves.slice(-500);
    lastSeq = fresh[fresh.length - 1].seq; firstLive = false;
  }
  let failures = 0;
  async function tick(both) {
    try { await Promise.all(both ? [loadMessages(), loadMoves()] : [loadMoves()]); failures = 0; ui.error.hidden = true; }
    catch (e) { if (++failures > 2) { ui.error.textContent = 'Panoya ulaşılamıyor: ' + e.message; ui.error.hidden = false; } }
    render();
  }
  const input = ui.text;
  // ---- Ek dosyalar ----
  // Yerel panoda dosya kopyalanmaz: pano dosyanın bu bilgisayardaki yolunu bulur ve yöneticiye yolu gider.
  // Bulunamazsa ya da pano uzaktan açıldıysa dosyanın kendisi yüklenir. Sayfa değişince ekler taşınmaz.
  const MAX_UPLOAD = 25 * 1024 * 1024, MAX_FILES = 10;
  let attached = [], adding = 0, remote = null;
  const human = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(1) + ' GB';
  const ready = () => !adding && (!!input.value.trim() || attached.length > 0);
  function paintFiles() {
    ui.files.hidden = !attached.length && !adding;
    ui.files.replaceChildren(...attached.map((f, i) => {
      const li = el('li', 'composer__file'), name = el('span', 'composer__file-name', f.name), meta = el('span', 'composer__file-meta', human(f.size) + (f.path ? ' · yolu aktarılır' : ' · yüklendi'));
      const x = el('button', 'composer__file-x', '×'); x.type = 'button'; x.setAttribute('aria-label', f.name + ' ekini kaldır');
      x.onclick = () => { attached.splice(i, 1); paintFiles(); };
      li.title = f.path || f.name; li.append(name, meta, x); return li;
    }), ...(adding ? [el('li', 'composer__file composer__file--busy', adding + ' dosya ekleniyor…')] : []));
    ui.send.disabled = !ready();
  }
  async function isRemote() {
    if (remote === null) { try { remote = !!(await (await fetch('/api/oturum', {cache: 'no-store'})).json()).uzak; } catch (e) { remote = false; } }
    return remote;
  }
  async function addOne(file) {
    if (!(await isRemote())) {
      const r = await fetch('/api/dosya-bul', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name: file.name, size: file.size, modified: file.lastModified})});
      if (r.ok) { const d = await r.json(); if (d.path) return {name: file.name, size: file.size, path: d.path}; }
    }
    if (file.size > MAX_UPLOAD) throw new Error(file.name + ': ' + (remote ? '' : 'bu bilgisayarda yeri bulunamadı ve ') + 'yüklemek için çok büyük (en çok 25 MB)');
    if (!file.size) throw new Error(file.name + ': boş dosya ya da klasör eklenemez');
    const r = await fetch('/api/yukle', {method: 'POST', headers: {'Content-Type': 'application/octet-stream', 'X-Dosya-Adi': encodeURIComponent(file.name || 'dosya')}, body: file});
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(file.name + ': ' + (d.error || 'HTTP ' + r.status));
    return {name: d.name, size: d.size, id: d.id};
  }
  async function addFiles(list) {
    const files = [...list].slice(0, MAX_FILES - attached.length), errors = [];
    if (list.length > files.length) errors.push('Bir mesaja en çok ' + MAX_FILES + ' dosya eklenebilir');
    if (!files.length && !errors.length) return;
    adding += files.length; paintFiles();
    for (const file of files) {
      try { attached.push(await addOne(file)); } catch (err) { errors.push(err.message); }
      adding--; paintFiles();
    }
    ui.fileError.textContent = errors.join(' · '); ui.fileError.hidden = !errors.length;
    input.focus();
  }
  ui.attach.addEventListener('click', () => ui.pick.click());
  ui.pick.addEventListener('change', () => { addFiles(ui.pick.files); ui.pick.value = ''; });
  input.addEventListener('paste', e => { const f = e.clipboardData?.files; if (f && f.length) { e.preventDefault(); addFiles(f); } });
  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  let depth = 0;
  root.addEventListener('dragenter', e => { if (hasFiles(e) && !ui.form.hidden) { e.preventDefault(); depth++; root.dataset.drop = '1'; } });
  root.addEventListener('dragover', e => { if (hasFiles(e) && !ui.form.hidden) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  root.addEventListener('dragleave', e => { if (hasFiles(e) && --depth <= 0) { depth = 0; delete root.dataset.drop; } });
  root.addEventListener('drop', e => { if (!hasFiles(e) || ui.form.hidden) return; e.preventDefault(); depth = 0; delete root.dataset.drop; addFiles(e.dataTransfer.files); });

  function grow() { input.style.height = 'auto'; if (input.scrollHeight) input.style.height = Math.min(input.scrollHeight, 200) + 'px'; ui.send.disabled = !ready(); }
  input.addEventListener('input', grow);
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !coarse && !e.isComposing) { e.preventDefault(); ui.form.requestSubmit(); } });
  ui.form.addEventListener('submit', async e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!ready()) return;
    ui.send.disabled = true;
    try {
      const files = attached.map(f => f.path ? {path: f.path} : {id: f.id});
      const r = await fetch('/api/mesajlar', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({text, files})});
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'HTTP ' + r.status);
      input.value = ''; attached = []; paintFiles(); grow(); ui.error.hidden = true; ui.fileError.hidden = true;
      await tick(true); ui.thread.scrollTop = ui.thread.scrollHeight;
    } catch (err) { ui.error.textContent = 'Gönderilemedi: ' + err.message; ui.error.hidden = false; ui.send.disabled = false; }
  });

  // ---- Sayfa değişiminde süreklilik ----
  function keep() {
    const box = ui.thread, open = isOpen();
    const state = {moves, messages, images, agents, nicks, lastSeq, view, seenAt, draft: input.value, opened: [...opened].slice(-200), closed: [...closed].slice(-200),
      stick: open ? box.scrollTop + box.clientHeight >= box.scrollHeight - 80 : saved.stick !== false, fromEnd: open ? box.scrollHeight - box.scrollTop : saved.fromEnd};
    try { sessionStorage.setItem(CACHE, JSON.stringify(state)); }
    catch (e) { try { sessionStorage.setItem(CACHE, JSON.stringify({...state, moves: moves.slice(-120)})); } catch (e2) { /* bellek doluysa akış sunucudan yeniden gelir */ } }
  }
  window.addEventListener('pagehide', keep);
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); else tick(true); });

  paintDock();
  if (saved.draft) input.value = saved.draft;
  // Bellekteki akış ilk çizimden önce konur: panel yeni sayfada boş görünüp sonradan dolmaz.
  if (moves.length || messages.length) {
    render();
    ui.thread.scrollTop = saved.stick === false && saved.fromEnd ? ui.thread.scrollHeight - saved.fromEnd : ui.thread.scrollHeight;
  }
  grow();
  let n = 0;
  const hadCache = moves.length || messages.length;
  tick(true).then(() => { if (!hadCache) ui.thread.scrollTop = ui.thread.scrollHeight; });
  setInterval(() => { if (!document.hidden) tick(++n % 3 === 0); }, 1500);
})();
