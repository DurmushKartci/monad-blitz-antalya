const $ = s => document.querySelector(s);
fetch('/api/oturum', {cache: 'no-store'}).then(r => r.json()).then(d => { if (d.kilit === 'kilitli') $('#msg').textContent = 'Onay kanalı kilitli. Cevaplarının ve mesajlarının geçerli sayılması için giriş yap.'; }).catch(() => {});
$('#form').addEventListener('submit', async e => {
  e.preventDefault(); $('#send').disabled = true; $('#msg').textContent = 'Kontrol ediliyor…';
  try {
    const r = await fetch('/api/giris', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({password: $('#password').value})});
    if (r.ok) { location.href = document.referrer && new URL(document.referrer).origin === location.origin && !document.referrer.includes('/giris') ? document.referrer : '/'; return; }
    $('#msg').textContent = (await r.json()).error || 'Giriş yapılamadı';
  } catch (err) { $('#msg').textContent = 'Panoya ulaşılamadı.'; }
  $('#password').value = ''; $('#send').disabled = false;
});
