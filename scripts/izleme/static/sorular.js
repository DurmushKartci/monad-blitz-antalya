const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date = t => t ? new Date(t).toLocaleString('tr-TR', {timeZone:'Europe/Istanbul', dateStyle:'short', timeStyle:'short'}) : 'Henüz yok';
async function get(url){const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}

let busy=false, messageUntil=0;
function card(q){
 const opts=q.options.map(o=>`<label class="choice"><input type="radio" name="c-${esc(q.id)}" value="${esc(o)}"><span>${esc(o)}</span>${o===q.recommendation?'<span class="chip chip--tag">Önerilen</span>':''}</label>`).join('');
 const loose=q.recommendation&&!q.options.includes(q.recommendation);
 return `<section class="card card--plain q" data-id="${esc(q.id)}" data-key="${esc(q.key)}" tabindex="-1"><div class="card__head"><span class="chip chip--queued">Cevap bekliyor</span><span class="card__sub">${esc(q.id)} · ${esc(date(q.askedAt))}</span></div>
 <h3 class="t-title">${esc(q.title)}</h3>${q.context?`<p class="muted" style="white-space:pre-line">${esc(q.context)}</p>`:''}
 ${loose?`<p><span class="chip chip--tag">Öneri</span> ${esc(q.recommendation)}</p>`:''}
 ${opts?`<fieldset class="choices"><legend>Cevabın</legend>${opts}</fieldset>`:''}
 <div class="field"><label class="field__label" for="n-${esc(q.id)}">${opts?'Başka bir cevap ya da not <em>isteğe bağlı</em>':'Cevabın'}</label>
 <textarea class="field__control" id="n-${esc(q.id)}" placeholder="${opts?'Şıklardan hiçbiri uymuyorsa cevabını buraya yaz; ya da seçimine not ekle…':'Cevabını yaz…'}"></textarea></div></section>`;
}
function doneCard(q){
 const state=q.delivered?'<span class="chip chip--ready">Agent’a ulaştı</span>':'<span class="chip chip--queued">Kaydedildi, agent’ın okuması bekleniyor</span>';
 return `<section class="card q done"><div class="card__head">${state}<span class="card__sub">${esc(q.id)} · ${esc(date(q.answer?.at))}</span></div><h3 class="t-title">${esc(q.title)}</h3>
 ${q.answer?.choice?`<p><strong>${esc(q.answer?.choice)}</strong></p>`:''}${q.answer?.note?`<p class="muted" style="white-space:pre-wrap">Not: ${esc(q.answer.note)}</p>`:''}</section>`;
}
function watchNotice(d,open,pending){
 const box=$('#watch');
 if(!open&&!pending){box.hidden=true;return;}
 box.hidden=false;
 box.className='card notice '+(d.watching?'card--blue':'card--cream');
 box.replaceChildren(el('span','',''));
 const text=box.firstChild;
 text.append(el('strong','',d.watching?'Agent cevabını bekliyor. ':'Agent şu an dinlemiyor. '));
 text.append(document.createTextNode(d.watching?'Gönder’e bastığında cevabın ona hemen ulaşır.':'Cevabın kaydedilir; agent bir sonraki kontrolünde okur.'));
}
// Taslak: seçim ve not sekmenin belleğinde tutulur; sayfa yeniden yüklense de (yenileme, kabuğun yeniden çizmesi) geri gelir.
const draftKey=el=>`roku-soru:${el.dataset.id}:${el.dataset.key}`;
function saveDraft(el){try{sessionStorage.setItem(draftKey(el),JSON.stringify({choice:el.querySelector('input:checked')?.value||'',note:el.querySelector('textarea').value}));}catch(e){}}
function restoreDraft(el){
 try{
 const d=JSON.parse(sessionStorage.getItem(draftKey(el))||'null'); if(!d)return;
 for(const input of el.querySelectorAll('input[type=radio]'))if(input.value===d.choice)input.checked=true;
 if(d.note)el.querySelector('textarea').value=d.note;
 }catch(e){}
}
function dropDraft(el){try{sessionStorage.removeItem(draftKey(el));}catch(e){}}
for(const type of ['input','change'])$('#open').addEventListener(type,e=>{const el=e.target.closest('[data-id]');if(el)saveDraft(el);});
async function load(){
 if(busy)return;
 try{
 const d=await get('/api/sorular'); if(busy)return;
 const open=d.questions.filter(q=>q.status==='open');
 const root=$('#open');
 // Mevcut kartları yeniden çizme: seçim, not ve klavye odağı korunur.
 for(const el of [...root.children])if(!open.some(q=>q.id===el.dataset.id&&q.key===el.dataset.key))el.remove();
 for(const q of open)if(![...root.children].some(el=>el.dataset.id===q.id&&el.dataset.key===q.key)){root.insertAdjacentHTML('beforeend',card(q));restoreDraft(root.lastElementChild);}
 const hist=d.questions.filter(q=>q.status==='answered').reverse();
 $('#hist').innerHTML=hist.map(doneCard).join('');
 $('#hsum').textContent=`Cevaplananlar (${hist.length})`;
 const pending=hist.filter(q=>!q.delivered).length;
 watchNotice(d,open.length,pending);
 if(Date.now()>=messageUntil)$('#msg').textContent=open.length?`${open.length} açık soru`:pending?`${pending} cevap agent’ın okumasını bekliyor`:'Açık soru yok';
 $('#empty').hidden=!!open.length; $('#send').disabled=!open.length;
 $('#error').textContent='';
 }catch(e){$('#error').textContent='Panoya ulaşılamadı. Sunucuyu kontrol et; yazdığın cevaplar burada korunuyor.';}
}
$('#send').addEventListener('click',async()=>{
 if(busy)return;
 const answers=[...$('#open').children].map(el=>({id:el.dataset.id,key:el.dataset.key,choice:el.querySelector('input:checked')?.value||'',note:el.querySelector('textarea').value.trim()})).filter(a=>a.choice||a.note);
 if(!answers.length){$('#error').textContent='Gönderilecek cevap yok. Bir seçenek seç veya cevap yaz.';return;}
 busy=true;$('#send').disabled=true;$('#send').textContent='Gönderiliyor…';
 // Gönderim sırasında yeni yazıyı yanlışlıkla kaldırmamak için formu kilitle.
 const fields=[...$('#open').querySelectorAll('input,textarea')];fields.forEach(el=>el.disabled=true);
 try{
 const r=await fetch('/api/cevaplar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({answers})});
 const d=await r.json(); if(!r.ok)throw new Error(d.error||'Gönderilemedi');
 [...$('#open').children].forEach(dropDraft);
 messageUntil=Date.now()+6000;
 $('#msg').textContent=`${d.saved} cevap kaydedildi`;
 $('#error').textContent='';
 }catch(e){messageUntil=Date.now()+8000;$('#msg').textContent=`Gönderilemedi: ${e.message}`;$('#error').textContent=`Gönderilemedi: ${e.message}. Cevapların korunuyor; tekrar dene.`;}
 finally{busy=false;fields.forEach(el=>el.disabled=false);$('#send').textContent='Gönder';$('#send').disabled=false;await load();if(!$('#send').disabled)$('#send').focus();else $('#open .q, #empty').focus();}
});
load();setInterval(load,3000);
