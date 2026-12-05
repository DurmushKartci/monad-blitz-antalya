/* Ortak kabuk: proje kimliği, açık soru sayısı, agent bağlantı durumu ve "seni bekliyor" uyarısı.
   Sayfalar `pano:durum` olayını dinleyerek aynı veriyi kullanır. */
(() => {
  const $ = s => document.querySelector(s);
  const kinds = {software: 'Yazılım projesi', research: 'Araştırma projesi', marketing: 'Marketing projesi', mixed: 'Karma proje'};
  const initials = name => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toLocaleUpperCase('tr-TR') || '·';
  // Proje sahibi şifre koyduysa yazma isteği giriş ister. 401 gelince sayfadan ayrılınmaz: şifre aynı sayfada
  // sorulur ve istek yeniden gönderilir; yazılmış cevap ya da mesaj yerinde kalır.
  const send = window.fetch.bind(window);
  let asking = null, declined = false;
  function askLogin() {
    if (asking) return asking;
    asking = new Promise(done => {
      const box = document.createElement('dialog'); box.className = 'login-box';
      box.innerHTML = '<form method="dialog" class="login-box__form"><h2 class="t-title">Giriş gerekli</h2>'
        + '<p class="muted">Yazdıkların duruyor. Pano şifresini gir; gönderdiğin şey girişten sonra kendiliğinden gider.</p>'
        + '<label class="field__label" for="login-box-pw">Şifre</label><input id="login-box-pw" type="password" autocomplete="current-password" required>'
        + '<p class="muted t-sm" role="alert" data-msg>&nbsp;</p><div class="login-box__acts"><button type="button" class="btn" data-no>Vazgeç</button><button type="submit" class="btn btn--primary">Giriş yap</button></div></form>';
      const pw = box.querySelector('input'), msg = box.querySelector('[data-msg]'), go = box.querySelector('[type=submit]');
      const close = ok => { box.close(); box.remove(); asking = null; declined = !ok; done(ok); };
      box.querySelector('[data-no]').onclick = () => close(false);
      box.addEventListener('cancel', e => { e.preventDefault(); close(false); });
      box.querySelector('form').addEventListener('submit', async e => {
        e.preventDefault(); go.disabled = true; msg.textContent = 'Kontrol ediliyor…';
        try {
          const r = await send('/api/giris', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({password: pw.value})});
          if (r.ok) return close(true);
          msg.textContent = (await r.json().catch(() => ({}))).error || 'Giriş yapılamadı';
        } catch (err) { msg.textContent = 'Panoya ulaşılamadı.'; }
        pw.value = ''; go.disabled = false; pw.focus();
      });
      document.body.append(box); box.showModal(); pw.focus();
    });
    return asking;
  }
  window.fetch = async (...args) => {
    let r = await send(...args);
    if (r.status !== 401 || String(args[0]).includes('/api/giris')) return r;
    // Kendiliğinden yenilenen okuma, proje sahibi vazgeçtiyse pencereyi yeniden açmaz; bir gönderme her zaman sorar.
    const writing = String(args[1]?.method || 'GET').toUpperCase() !== 'GET';
    if (!writing && declined) return r;
    if (await askLogin()) r = await send(...args);
    return r;
  };
  async function get(url) { const r = await fetch(url, {cache: 'no-store'}); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }

  async function project() {
    try {
      const p = await get('/api/proje');
      $('#ws-name').textContent = p.name;
      $('#ws-kind').textContent = kinds[p.kind] || 'Roku Project';
      document.querySelectorAll('[data-project]').forEach(n => { n.textContent = p.name; });
      baseTitle = baseTitle.replace('Roku Project', p.name); projectName = p.name; paintTitle();
      // İsteğe bağlı modülün sayfası yalnız modül açıksa menüde görünür.
      document.querySelectorAll('[data-modul]').forEach(n => { n.hidden = !(p.modules || []).includes(n.dataset.modul); });
      const tile = $('#ws-tile');
      if (p.logo) {
        const img = document.createElement('img');
        img.alt = ''; img.src = '/logo';
        img.addEventListener('error', () => { tile.textContent = initials(p.name); });
        tile.replaceChildren(img);
      } else tile.textContent = initials(p.name);
    } catch (e) { /* kimlik alınamazsa kabuk varsayılan metinle kalır */ }
  }

  function state(d) {
    const box = $('#link-state');
    if (!d) {
      box.dataset.state = 'down';
      $('#link-title').textContent = 'Panoya ulaşılamıyor';
      $('#link-detail').textContent = 'Görünen bilgi eski olabilir.';
      return;
    }
    // Tek satırda agent'ın hâli: senden cevap mı bekliyor, çalışıyor mu, boşta mı.
    const working = d.lastMoveAgo !== null && d.lastMoveAgo !== undefined && d.lastMoveAgo <= 90;
    const workers = (d.workers || []).filter(w => w.status === 'calisiyor' && !w.silentMinutes).length;
    const title = d.ownerLock === 'kilitli' ? 'Onay kanalı kilitli: giriş yap'
      : d.managerLinked === false ? 'Yönetici panoya bağlı değil'
      : d.watching ? (d.openQuestions ? 'Agent cevabını bekliyor' : 'Agent cevap dinliyor')
      : working ? 'Agent çalışıyor' : workers ? workers + ' worker çalışıyor'
      : d.keeper ? 'Yönetici hazır, boşta' : 'Agent boşta';
    box.dataset.state = d.watching || working || workers ? 'on' : 'off';
    $('#link-title').textContent = title;
    const clock = new Date(d.serverNow).toLocaleTimeString('tr-TR', {timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit'});
    $('#link-detail').textContent = d.managerLinked === false ? 'Hareketleri görünmüyor · ' + clock
      : d.ownerLock === 'yok' ? 'Onay kanalı şifresiz · ' + clock : clock + ' İstanbul';
  }

  /* Uyarı: pano başka sekmedeyken yeni bir bekleyen iş gelirse ya da yönetici turunu bitirip mesaj yazarsa ses çalar
     (ikisinin sesi farklıdır), izin verildiyse masaüstü bildirimi gelir, sekme başlığı ve simgesi yanıp söner.
     Görülenler tarayıcıda tutulur; birden çok pano sekmesi aynı şeyi bir kez bildirir. */
  let baseTitle = document.title, projectName = 'Roku Project', pending = 0, finished = false, blink = false, audio = null;
  const store = {get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* özel pencere */ } }};
  const alertsOn = () => store.get('pano:uyari') !== 'kapali';
  const away = () => document.hidden || !document.hasFocus();
  const canNotify = 'Notification' in window && window.isSecureContext;
  const ICON_OFF = 'data:,';
  const ICON_ON = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="#f2a516" stroke="#202020" stroke-width="3"/></svg>');
  function icon(on) {
    let link = document.querySelector('link[rel="icon"]');
    if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.append(link); }
    const href = on ? ICON_ON : ICON_OFF;
    if (link.getAttribute('href') !== href) link.setAttribute('href', href);
  }
  function paintTitle() {
    if (finished && !away()) finished = false;   // proje sahibi panoya döndü; görüldü
    if (!pending && !finished) { document.title = baseTitle; icon(false); return; }
    const flash = blink && away() && alertsOn();
    const call = pending ? (pending === 1 ? 'Seni bekleyen bir iş var' : pending + ' iş seni bekliyor') : 'İş tamamlandı';
    document.title = flash ? '● ' + call : (pending ? '(' + pending + ') ' : '') + baseTitle;
    icon(!flash);
  }
  setInterval(() => { blink = !blink; if (pending || finished) paintTitle(); }, 1000);
  function unlockAudio() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch (e) { audio = null; }
  }
  // Tarayıcı sesi ancak sayfada bir dokunuştan sonra açar; ilk tıklama ya da tuş sesi hazırlar.
  for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, unlockAudio, {capture: true, passive: true});
  // İki ses: bekleyen iş için yükselen iki nota (sine), biten görev ya da plan için yumuşak üç nota (triangle).
  const SOUNDS = {bekleyen: ['sine', [[784, 0], [1175, .16]]], tamam: ['triangle', [[523, 0], [659, .12], [784, .24]]]};
  function chime(name = 'bekleyen') {
    if (!audio || audio.state !== 'running') {
      // Sayfa yüklendikten sonra tıklanmadıysa tarayıcı sesi kilitli: sesi pano bilgisayarda çalar (yalnız yerel panoda).
      fetch('/api/ses', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({tur: name})}).catch(() => {});
      return;
    }
    const t = audio.currentTime, [wave, notes] = SOUNDS[name];
    notes.forEach(([hz, at]) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = wave; o.frequency.value = hz;
      g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(.18, t + at + .02); g.gain.exponentialRampToValueAtTime(.0001, t + at + .45);
      o.connect(g).connect(audio.destination); o.start(t + at); o.stop(t + at + .5);
    });
  }
  function items(box) {
    const out = [];
    for (const q of box.questions || []) out.push(['q:' + q.id + ':' + q.key, q.kind === 'plan' ? 'Plan onayı: ' + q.title : q.kind === 'birlesim' ? 'Birleşim onayı: ' + q.title : q.title]);
    for (const p of box.plans || []) out.push(['p:' + p.id, 'Onay bekleyen plan: ' + p.title]);
    for (const t of box.trees || []) out.push(['t:' + t.name, 'Çalışma ağacı kararı: ' + t.name]);
    for (const x of box.sync || []) out.push(['s:' + x.kind + ':' + (x.task || ''), x.text]);
    return out;
  }
  function markFocus() { store.set('pano:odak', away() ? '0' : String(Date.now())); }
  const lookingAtPano = () => !away() || Date.now() - Number(store.get('pano:odak') || 0) < 7000;
  function notify(title, body, tag, href) {
    if (!(canNotify && Notification.permission === 'granted')) return;
    try {
      const n = new Notification(title, {body, tag, renotify: true});
      n.onclick = () => { window.focus(); n.close(); if (location.pathname !== href) location.href = href; };
    } catch (e) { /* bildirim gösterilemezse ses ve başlık yeter */ }
  }
  function warn(box) {
    pending = box.total || 0; paintTitle();
    const list = items(box), raw = store.get('pano:gorulen');
    store.set('pano:gorulen', JSON.stringify(list.map(i => i[0])));
    if (raw === null || !alertsOn()) return;   // ilk açılışta var olanlar yeni sayılmaz
    let seen; try { seen = new Set(JSON.parse(raw)); } catch (e) { seen = new Set(); }
    const fresh = list.filter(i => !seen.has(i[0]));
    // Proje sahibi bu ya da başka bir pano sekmesine bakıyorsa yeni iş ekranda görünür; ses ve bildirim gerekmez.
    if (!fresh.length || lookingAtPano()) return false;
    chime('bekleyen');
    notify(projectName + ': seni bekleyen ' + (fresh.length === 1 ? 'yeni bir iş' : fresh.length + ' yeni iş'),
      fresh[0][1] + (fresh.length > 1 ? ' ve ' + (fresh.length - 1) + ' iş daha' : ''), 'roku-pano-bekleyen', '/bekleyenler');
    return true;
  }
  // Biten görev ve tamamlanan plan: bekleyen iş değildir, sonuçtur. Yöneticinin turunu bitirmesi bildirilmez.
  function doneItems(box) {
    const d = box.done || {};
    return (d.tasks || []).map(t => ['d:t:' + t.code, t.code + ' · ' + t.title])
      .concat((d.plans || []).map(p => ['d:p:' + p.id, 'Plan: ' + p.title]));
  }
  function watchDone(box, quiet) {
    const list = doneItems(box), raw = store.get('pano:biten');
    store.set('pano:biten', JSON.stringify(list.map(i => i[0])));
    if (raw === null || !alertsOn()) return;   // ilk açılışta bitmiş olanlar yeni sayılmaz
    let seen; try { seen = new Set(JSON.parse(raw)); } catch (e) { seen = new Set(); }
    const fresh = list.filter(i => !seen.has(i[0]));
    if (!fresh.length || lookingAtPano()) return;
    finished = true; paintTitle();
    if (quiet) return;   // aynı anda yeni bir soru da geldiyse onun sesi ve bildirimi yeter
    const plans = fresh.every(i => i[0].startsWith('d:p:'));
    chime('tamam');
    notify(projectName + ': ' + (fresh.length > 1 ? fresh.length + ' iş tamamlandı' : plans ? 'plan tamamlandı' : 'görev tamamlandı'),
      fresh[0][1] + (fresh.length > 1 ? ' ve ' + (fresh.length - 1) + ' iş daha' : ''), 'roku-pano-tamam', plans ? '/planlar' : '/');
  }
  function alertButton() {
    const foot = document.querySelector('.sidebar__foot');
    if (!foot) return;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'btn btn--sm alert-toggle';
    const paint = () => {
      const on = alertsOn(), ask = on && canNotify && Notification.permission === 'default';
      button.setAttribute('aria-pressed', String(on));
      button.textContent = !on ? 'Uyarılar kapalı' : ask ? 'Bildirimlere izin ver' : 'Ses ve bildirim açık';
      button.title = !on ? 'Seni bekleyen iş gelince, bir görev ya da plan tamamlanınca ses, bildirim ve yanıp sönen başlık için aç'
        : canNotify && Notification.permission === 'denied' ? 'Tarayıcı bildirimleri engelli; ses ve yanıp sönen başlık çalışır. İzni tarayıcının site ayarlarından verebilirsin.'
        : 'Kapatmak için tıkla';
    };
    button.addEventListener('click', async () => {
      unlockAudio();
      if (!alertsOn()) store.set('pano:uyari', 'acik');
      else if (canNotify && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (e) { /* eski tarayıcı */ } }
      else store.set('pano:uyari', 'kapali');
      if (alertsOn()) { chime('bekleyen'); setTimeout(() => chime('tamam'), 900); }   // iki sesi de hemen tanıt
      paint(); paintTitle();
    });
    paint();
    foot.prepend(button);
  }
  for (const type of ['focus', 'blur', 'visibilitychange']) window.addEventListener(type, () => { markFocus(); paintTitle(); });

  async function tick() {
    let d = null;
    try { d = await get('/api/durum'); } catch (e) { d = null; }
    state(d);
    try {
      const inbox = await get('/api/bekleyenler'), box = $('#nav-inbox'), n = inbox.total;
      if (box) { box.textContent = n; box.dataset.on = n ? '1' : '0'; box.setAttribute('aria-label', n + ' bekleyen'); }
      markFocus();
      const asked = warn(inbox);
      const list = items(inbox);
      document.dispatchEvent(new CustomEvent('pano:bekleyen', {detail: {total: n, first: list.length ? list[0][1] : ''}}));
      watchDone(inbox, asked);
    } catch (e) { /* sayı alınamazsa eski değer kalır */ }
    liveTests(d && d.tests);
    document.dispatchEvent(new CustomEvent('pano:durum', {detail: d}));
  }

  // Koşan testler ve birleşim kapıları: sayfada `#live-tests` varsa her durum turunda çizilir; süre her saniye ilerler.
  let liveRuns = [];
  const clock = s => s >= 60 ? Math.floor(s / 60) + ' dk ' + String(Math.floor(s % 60)).padStart(2, '0') + ' sn' : Math.floor(s) + ' sn';
  function liveCard(r) {
    const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
    const box = mk('article', 'card card--plain live-run'), top = mk('div', 'live-run__top'), main = mk('div', 'live-run__main');
    top.append(mk('span', 'chip chip--running', r.gate ? 'Kapı koşuyor' : 'Test koşuyor'));
    main.append(mk('strong', '', r.purpose || 'Test'), mk('span', 'live-run__cmd', r.command || ''));
    top.append(main, mk('span', 'live-run__clock num', '')); box.append(top);
    const facts = mk('div', 'live-run__facts');
    const who = [r.role === 'worker' ? 'Worker' : 'Yönetici', r.lane, r.task && 'görev ' + r.task].filter(Boolean).join(' · ');
    facts.append(mk('span', '', who));
    if (r.commit) facts.append(mk('span', 'live-run__cmd', (r.branch || 'dal dışı') + ' @ ' + r.commit));
    facts.append(mk('span', '', (r.lines || 0) + ' satır çıktı'));
    box.append(facts);
    const measured = typeof r.percent === 'number';
    if (measured || r.done || r.expectedSec) {
      // Ölçülen ilerleme: çıktıdan sayılan biten test / son koşudaki test sayısı (pytest yüzdesini kendi basar).
      // Ölçülemiyorsa aynı komutun son geçen koşusunun süresinden tahmin edilir ve bu açıkça yazılır.
      const track = mk('div', 'progress__track live-run__track'), fill = mk('span', 'progress__fill');
      track.setAttribute('role', 'progressbar'); track.setAttribute('aria-valuemin', '0'); track.setAttribute('aria-valuemax', '100');
      track.setAttribute('aria-label', measured ? 'Ölçülen test ilerlemesi' : 'Tahmini ilerleme'); track.append(fill);
      const head = mk('div', 'live-run__progress');
      head.append(mk('span', 'live-run__count num', ''), mk('span', 'live-run__pct num', ''));
      box.append(head, track, mk('p', 'progress__note live-run__guess', ''));
      if (!measured && !r.expectedSec) track.hidden = true;   // yalnız sayı biliniyor: çubuk yok, sayaç var
    }
    if (r.tail) box.append(mk('pre', 'live-run__tail', r.tail.trimEnd().split('\n').slice(-6).join('\n')));
    box.dataset.start = r.startedAt; box.dataset.expected = r.expectedSec || '';
    box.dataset.percent = measured ? String(r.percent) : ''; box.dataset.done = r.done || ''; box.dataset.total = r.total || '';
    return box;
  }
  function liveClock() {
    for (const box of document.querySelectorAll('.live-run')) {
      const spent = Math.max(0, (Date.now() - Date.parse(box.dataset.start)) / 1000), expected = Number(box.dataset.expected);
      box.querySelector('.live-run__clock').textContent = clock(spent);
      const fill = box.querySelector('.progress__fill'), track = box.querySelector('.live-run__track'), note = box.querySelector('.live-run__guess');
      if (!track) continue;
      const done = Number(box.dataset.done), total = Number(box.dataset.total), count = box.querySelector('.live-run__count'), share = box.querySelector('.live-run__pct');
      if (box.dataset.percent !== '') {
        const pct = Number(box.dataset.percent);
        fill.style.width = pct + '%'; track.setAttribute('aria-valuenow', String(pct));
        count.textContent = done ? (total ? done + ' / ' + total + ' test' : done + ' test bitti') : 'Test koşuyor';
        share.textContent = '%' + pct;
        note.textContent = total && done > total ? 'Son koşuda ' + total + ' test vardı; bu koşuda daha fazla test var.'
          : total ? 'Biten test sayısı çıktıdan sayılıyor; toplam son koşudan.' : 'Yüzdeyi test koşucusu kendisi veriyor.';
        continue;
      }
      count.textContent = done ? done + ' test bitti' : '';
      share.textContent = '';
      if (!expected) { note.textContent = done ? 'Toplam bilinmiyor: bu komutun daha önce kaydı yok.' : ''; continue; }
      // Tahmin aynı komutun son geçen koşusundan gelir; gerçek ilerleme değildir, %95'te durur.
      const pct = Math.min(95, Math.round(spent / expected * 100));
      fill.style.width = pct + '%'; fill.classList.add('progress__fill--guess');
      track.setAttribute('aria-valuenow', String(pct));
      note.textContent = spent > expected
        ? 'Tahmini: son geçen koşu ' + clock(expected) + ' sürmüştü; bu koşu daha uzun sürüyor.'
        : 'Tahmini (süreden): son geçen koşu ' + clock(expected) + ' sürmüştü. Bu koşucunun ilerlemesi ölçülemiyor.';
    }
  }
  function liveTests(runs) {
    const host = document.getElementById('live-tests');
    if (!host || !Array.isArray(runs)) return;
    const ended = liveRuns.some(r => !runs.find(x => x.id === r.id));
    liveRuns = runs;
    host.hidden = !runs.length;
    const list = host.querySelector('.live-runs');
    if (list) list.replaceChildren(...runs.map(liveCard));
    liveClock();
    if (ended) document.dispatchEvent(new CustomEvent('pano:test-bitti'));
  }
  setInterval(liveClock, 1000);

  async function session() {
    // Uzaktan açılmış panoda çıkış düğmesi görünür; yerelde giriş olmadığı için görünmez.
    try {
      if (!(await get('/api/oturum')).uzak) return;
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'btn btn--sm'; button.textContent = 'Çıkış yap';
      button.addEventListener('click', async () => {
        await fetch('/api/cikis', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{}'});
        location.href = '/giris';
      });
      document.querySelector('.sidebar__foot').append(button);
    } catch (e) { /* oturum bilgisi alınamazsa düğme eklenmez */ }
  }

  // Dar ekranda sayfa şeridi yana kayar: açık sayfanın adı görünür kalsın.
  function showCurrent() {
    const nav = $('.nav'), item = $('.nav__item[aria-current="page"]');
    if (nav && item && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = item.offsetLeft - (nav.clientWidth - item.offsetWidth) / 2;
  }
  document.addEventListener('DOMContentLoaded', showCurrent);

  project();
  alertButton();

  // ---- Telefon bildirimi (PWA + push) ----
  // Pano uygulama olarak kurulabilir; "Bildirimleri aç" bu cihazı abone eder. Yeni bekleyen iş gelince sunucu boş bir push
  // yollar, service worker ayrıntıyı panodan çekip bildirim gösterir. iPhone'da push yalnız ana ekrana eklenmiş panoda çalışır.
  for (const [tag, attrs] of [['link', {rel: 'manifest', href: '/manifest.webmanifest', crossOrigin: 'use-credentials'}],
      ['link', {rel: 'apple-touch-icon', href: '/ikon/180.png'}], ['meta', {name: 'theme-color', content: '#202020'}],
      ['meta', {name: 'apple-mobile-web-app-capable', content: 'yes'}], ['meta', {name: 'mobile-web-app-capable', content: 'yes'}],
      ['meta', {name: 'apple-mobile-web-app-status-bar-style', content: 'black'}]]) {
    const n = document.createElement(tag); Object.assign(n, attrs); document.head.append(n);
  }
  const pushable = 'serviceWorker' in navigator && 'PushManager' in window && canNotify;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js', {scope: '/'}).catch(() => {});
  const keyBytes = text => { const b = atob((text + '='.repeat((4 - text.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
  const post = (url, body) => fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  async function currentSub() { if (!pushable) return null; const reg = await navigator.serviceWorker.ready; return reg.pushManager.getSubscription(); }
  async function enablePush() {
    if (await Notification.requestPermission() !== 'granted') throw new Error('Bildirim izni verilmedi; tarayıcının ya da telefonun site ayarlarından açabilirsin.');
    const reg = await navigator.serviceWorker.ready, key = (await get('/api/push')).publicKey;
    let sub = await reg.pushManager.getSubscription();
    if (sub) await sub.unsubscribe();   // eski anahtarla açılmış abonelik yenilenir
    try {
      sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: keyBytes(key)});
    } catch (e) {
      // Tarayıcının push servisi aboneliği reddetti. Brave bu servisi varsayılan olarak kapalı tutar.
      const brave = navigator.brave && await navigator.brave.isBrave().catch(() => false);
      if (brave) throw new Error("Brave'de push servisi kapalı. brave://settings/privacy sayfasında \"Use Google services for push messaging\" ayarını aç, tarayıcıyı yeniden başlat ve tekrar dene.");
      throw new Error('Tarayıcının bildirim servisi aboneliği kabul etmedi (' + (e.message || e.name) + '). Tarayıcının bildirim ayarlarını kontrol edip tekrar dene ya da başka bir tarayıcıdan aç.');
    }
    const device = ios ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Tarayıcı';
    const r = await post('/api/push', {subscription: sub.toJSON(), cihaz: device});
    if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || 'HTTP ' + r.status); }
  }
  async function disablePush() {
    const sub = await currentSub();
    if (sub) { await post('/api/push', {kaldir: sub.endpoint}).catch(() => {}); await sub.unsubscribe(); }
  }
  async function pushCard() {
    const host = $('#push-card');
    if (!host) return;
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const draw = async (note) => {
      const box = el('div', 'card card--plain push-card'), main = el('div', 'push-card__main'), acts = el('div', 'item__acts');
      const button = (label, primary, run) => { const b = el('button', 'btn btn--sm' + (primary ? ' btn--primary' : ''), label); b.type = 'button';
        b.onclick = async () => { b.disabled = true; try { await run(); await draw(''); } catch (e) { await draw(e.message || String(e)); } }; return b; };
      let sub = null; try { sub = await currentSub(); } catch (e) { sub = null; }
      if (!pushable) {
        if (!(ios && !standalone)) { host.hidden = true; return; }
        main.append(el('strong', '', 'Telefona bildirim'), el('span', 'card__sub', "iPhone'da bildirim için panoyu ana ekrana ekle: Safari'de Paylaş → Ana Ekrana Ekle, sonra panoyu oradan açıp buraya dön."));
      } else if (sub) {
        main.append(el('strong', '', 'Bu cihaz bildirim alıyor'), el('span', 'card__sub', 'Yeni bir soru ya da onay gelince pano kapalıyken de bildirim gelir.'));
        acts.append(button('Dene', true, async () => { const r = await post('/api/push/dene', {}); const d = await r.json(); if (!d.sent) throw new Error('Deneme bildirimi gönderilemedi; bildirimleri kapatıp yeniden aç.'); }),
          button('Kapat', false, disablePush));
      } else {
        main.append(el('strong', '', 'Pano kapalıyken bildirim'), el('span', 'card__sub', standalone || !ios ? 'Yeni bir soru gelince pano kapalıyken de bu cihaza bildirim gelsin.' : ''));
        acts.append(button('Bildirimleri aç', true, enablePush));
      }
      if (note) main.append(el('span', 'card__sub push-card__note', note));
      box.append(main, acts); host.replaceChildren(box); host.hidden = false;
    };
    await draw('');
  }
  pushCard();
  session();
  tick();
  setInterval(tick, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
})();
