const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date = t => t ? new Date(t).toLocaleString('tr-TR', {timeZone:'Europe/Istanbul', dateStyle:'short', timeStyle:'short'}) : 'Henüz yok';
async function get(url){const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}

const statuses={calisiyor:['running','Çalışıyor'],bekliyor:['queued','Bekliyor'],revize:['queued','Düzeltmede'],bitti:['ready','Bitti'],hata:['failed','Hata'],sirada:['unknown','Sırada'],durdu:['unknown','Durduruldu'],teslim:['queued','Teslim etti'],kapandi:['unknown','Kapandı']};
const active=w=>['calisiyor','bekliyor','revize'].includes(w.status);
function row(w){
 const [tone,label]=statuses[w.status]||['unknown',w.status];
 const status=`<span class="chip chip--${tone}">${esc(label)}</span>`+(w.silentMinutes?` <span class="chip chip--failed" title="Bu satır çalışıyor görünüyor ama agent bu süredir iz bırakmadı; oturum kesilmiş olabilir.">${w.silentMinutes} dk sessiz</span>`:'');
 // Çip, sayaç ve son olay ayrı ayrı durunca birbirini açıklamıyordu: satır ne durumda olduğunu tek cümleyle söyler.
 const where={2:'işi yazıyor',3:'işi teslim etti'}[w.step]||'';
 const story={
  calisiyor:w.silentMinutes?`Çalışıyor görünüyor ama ${w.silentMinutes} dakikadır iz bırakmadı; oturum kesilmiş olabilir.`:(w.step>=3?'Teslim etti, son düzeltmeleri yapıyor.':'Çalışıyor: işi yazıyor.'),
  bekliyor:w.step>=3?'İşi teslim etti; inceleme ve birleşim yöneticide.':'Durdu; henüz teslim etmedi.',
  revize:'İncelemeden dönen düzeltmeleri yapıyor.',
  bitti:'İşi bitti.',
  hata:'Hata verdi; yöneticinin bakması gerekiyor.',
  sirada:'Sırada; henüz başlamadı.',
  teslim:'İşi teslim etti; inceleme ve birleşim yöneticide.',
  kapandi:w.auto?'Oturumu kapandı; sonucu yöneticide.':'Oturumu kapandı; teslim kaydı yok, yönetici bakmalı.',
  durdu:where?`Durduruldu; ${where}.`:'Durduruldu.'
 }[w.status]||'';
 const telling=`<span class="tell"><span>${esc(story)}</span>${w.event?`<span class="card__sub">Son olay: ${esc(w.event)}</span>`:''}</span>`;
 const cells=[['Durum',status],['Worker',`<a href="/yonetici?kim=${encodeURIComponent(w.worker)}${w.ajan?'&ajan='+encodeURIComponent(w.ajan):''}" title="Bu worker'ın adımlarını izle"><strong>${esc(w.lakap||w.worker)}</strong></a>${w.lakap&&w.lakap!==w.worker?`<span class="card__sub worker-id">${esc(w.worker)}</span>`:''}`],['Model · effort',esc(`${w.model} · ${w.effort}`)],['Görev',`<span class="code">${esc(w.task)}</span>`],['Ne durumda',telling]];
 return '<tr>'+cells.map(([label,value])=>`<td data-label="${esc(label)}">${value}</td>`).join('')+'</tr>';
}
function eventRows(events){
 let previous='';
 return events.slice().reverse().map(e=>{
 const day=new Date(e.at).toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul'});
 const heading=day===previous?'':`<span class="day">${esc(day)}</span>`;previous=day;
 const clock=new Date(e.at).toLocaleTimeString('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit',second:'2-digit'});
 return `<li>${heading}<time datetime="${esc(e.at)}">${esc(clock)}</time><span>${esc(e.text)}</span></li>`;
 }).join('');
}
const taskStatus={IN_PROGRESS:['running','Sürüyor'],BLOCKED:['failed','Engelli'],REVIEW:['queued','İncelemede'],IN_REVIEW:['queued','İncelemede'],PAUSED:['unknown','Bekliyor'],ON_HOLD:['unknown','Bekliyor'],WAITING:['unknown','Bekliyor']};
function taskCard(t,workerCount){
 const li=el('li','list__row');const main=el('div','list__main');
 const top=el('div','');top.append(el('span','code',t.code),document.createTextNode(' '),el('strong','',t.title));main.append(top);
 if(t.summary)main.append(el('p','muted t-sm',t.summary));
 const meta=el('div','list__meta');
 if(t.status in taskStatus)meta.append(el('span','chip chip--'+taskStatus[t.status][0],taskStatus[t.status][1]));
 if(t.size==='kucuk')meta.append(el('span','chip chip--tag','Küçük iş'));else if(t.size==='buyuk')meta.append(el('span','chip chip--running','Büyük iş'));
 meta.append(el('span','num',t.priority===null||t.priority===undefined?'Öncelik: —':'Öncelik: '+t.priority));
 if(workerCount)meta.append(el('span','num',workerCount+' worker'));
 main.append(meta);li.append(main);return li;
}
function bar(title,code,percent,note,small){
 const box=el('div','progress'+(small?' progress--sm':'')),head=el('div','progress__head');
 if(code)head.append(el('span','code',code));
 head.append(el('strong','',title),el('span','progress__pct','%'+percent));
 const track=el('div','progress__track'),fill=el('span','progress__fill');
 track.setAttribute('role','progressbar');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');
 track.setAttribute('aria-valuenow',String(percent));track.setAttribute('aria-label',title+' ilerlemesi');
 fill.style.width=percent+'%';track.append(fill);
 box.append(head,track,el('p','progress__note',note));
 return box;
}
let lastProgressKey='',taskSteps={};
async function loadProgress(){
 try{
 const p=await get('/api/ilerleme');
 const key=JSON.stringify(p);
 if(key===lastProgressKey)return;
 lastProgressKey=key;
 taskSteps=Object.fromEntries(p.tasks.map(t=>[t.code,t]));
 const inPlan=new Set(p.plans.flatMap(x=>x.lanes.map(l=>l.code)));
 const nodes=[];
 for(const x of p.plans){
  nodes.push(bar(x.title,x.id.split('-').slice(0,2).join('-'),x.percent,(x.total?x.done+'/'+x.total+' lane birleşti · ':'')+x.label,false));
  for(const l of x.lanes)if(l.step<l.steps)nodes.push(bar(l.title,l.code,l.percent,l.step+'/'+l.steps+' adım · '+l.label,true));
 }
 // Bir plana bağlı olmayan aktif görevler kendi çubuğuyla görünür.
 for(const t of p.tasks)if(!inPlan.has(t.code))nodes.push(bar(t.title,t.code,t.percent,t.step+'/'+t.steps+' adım · '+t.label,false));
 $('#progress-list').replaceChildren(...nodes);
 $('#progress').hidden=!nodes.length;
 }catch(e){/* ilerleme alınamazsa bölüm eski hâliyle kalır */}
}
let lastWorkers=[],lastTasksKey='';
async function loadTasks(){
 const err=$('#tasks-error');
 try{
 const g=await get('/api/gorevler');
 const counts={};lastWorkers.forEach(w=>{if(active(w))counts[w.task]=(counts[w.task]||0)+1;});
 const key=JSON.stringify([g,counts]);
 err.textContent='';
 if(key===lastTasksKey)return;
 lastTasksKey=key;
 const a=$('#tasks-active');a.replaceChildren(...g.aktif.map(t=>taskCard(t,counts[t.code]||0)));
 $('#tasks-empty').hidden=g.aktif.length>0;
 const nd=$('#tasks-next');nd.hidden=!g.sirada.length;
 $('#tasks-next-sum').textContent=`Sıradakiler (${Math.min(5,g.sirada.length)})`;
 $('#tasks-next-list').replaceChildren(...g.sirada.slice(0,5).map(t=>taskCard(t,0)));
 const dn=$('#tasks-done');dn.hidden=false;dn.textContent=`Tamamlanan: ${g.bitti}`;
 }catch(e){err.textContent='Görev özeti alınamadı. Aşağıdaki worker durumu çalışmaya devam eder.';}
}
function render(d){
 if(!d){$('#error').textContent='Panoya ulaşılamadı. Görünen durum güncel olmayabilir; sunucuyu kontrol et.';return;}
 lastWorkers=d.workers;
 $('#workers').innerHTML=d.workers.map(row).join('');
 const running=d.workers.filter(w=>w.status==='calisiyor'&&!w.silentMinutes).length; // duran ya da sessiz kalan satır "çalışan" sayılmaz
 $('#inactive').hidden=d.workers.length>0;$('#workers-card').hidden=!d.workers.length;
 $('#sum-workers').textContent=running;
 $('#sum-questions').textContent=d.openQuestions;
 $('#questions').textContent=d.openQuestions?'Cevapla':'Sorulara git';
 $('#events').innerHTML=eventRows(d.events);
 $('#noevents').hidden=!!d.events.length;
 const age=d.updatedAt?Math.max(0,Math.floor((Date.parse(d.serverNow)-Date.parse(d.updatedAt))/60000)):null;
 $('#updated').textContent=age===null?'Henüz yok':age===0?'Az önce':`${age} dk önce`;
 $('#clock').textContent=d.updatedAt?date(d.updatedAt):'';
 $('#stale').hidden=age===null||Date.parse(d.serverNow)-Date.parse(d.updatedAt)<=20*60000;
 $('#lock').hidden=d.ownerLock!=='kilitli';
 $('#error').textContent=d.hookErrors?'Hook son bir günde '+d.hookErrors+' kez hata verdi: güvenlik engeli ya da kayıtlar eksik çalışıyor olabilir. Ayrıntı: .roku-local/izleme/hook-hatalari.jsonl':'';
}
document.addEventListener('pano:durum',e=>{render(e.detail);loadTasks();loadProgress();});
setInterval(loadTasks,30000);
