// Saytdagi «Yaratish» bloki: xizmat tanlash, mavzu, sozlamalar, narx, jarayon va tayyor natijalar.
// Bot interfeysisiz — to'g'ridan-to'g'ri /api/create va /api/job bilan ishlaydi (sessiya cookie orqali).
export const WEB_KINDS = ["pres", "oyin", "dars", "test", "tarqatma", "mustaqil", "referat", "kurs"];

export const CREATOR_CSS = `.mzb2{background:#eef6ff;border:1.5px solid #bcd6ff;border-radius:12px;padding:8px 12px;margin-bottom:8px;font-size:14px}.mzb2 a{float:right;color:var(--mut);text-decoration:none;font-weight:800}

.cr{background:#fff;border:1px solid var(--line);border-radius:22px;padding:clamp(16px,2.6vw,26px);box-shadow:0 20px 50px -30px rgba(20,33,61,.45)}
.kt{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}
.kt button{border:1.5px solid var(--line);background:#fff;border-radius:12px;padding:9px 14px;font:inherit;font-weight:700;font-size:15px;cursor:pointer;color:var(--mut)}
.kt button.on{border-color:var(--acc);background:#eef2ff;color:var(--acc)}
.cr textarea{width:100%;min-height:86px;resize:vertical;padding:14px 16px;border:1.5px solid var(--line);border-radius:14px;font:inherit;font-size:17px;outline:none}
.cr textarea:focus{border-color:var(--acc)}
.og{margin-top:16px}.og>b{display:block;font-size:14px;margin-bottom:7px}
.ch{display:flex;gap:7px;flex-wrap:wrap}.ch button{border:1.5px solid var(--line);background:#fff;border-radius:10px;padding:7px 12px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.ch button.on{border-color:var(--ink);background:var(--ink);color:#fff}
.th{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px}
.th button{border:2px solid var(--line);border-radius:12px;background:#fff;padding:6px;cursor:pointer;font:inherit;font-size:12px;font-weight:600;text-align:left}
.th button.on{border-color:var(--acc);box-shadow:0 0 0 3px #e0e7ff}.th i{display:flex;height:34px;border-radius:7px;overflow:hidden;margin-bottom:5px}.th i s{flex:1}
.gm{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px}
.gm button{border:2px solid var(--line);border-radius:12px;background:#fff;padding:10px;cursor:pointer;font:inherit;text-align:left}
.gm button.on{border-color:var(--acc);box-shadow:0 0 0 3px #e0e7ff}.gm b{display:block;font-size:14px}.gm small{color:var(--mut);font-size:12px;line-height:1.35;display:block;margin-top:3px}
.tg{display:flex;gap:14px;flex-wrap:wrap}.tip2{margin:10px 0 0;background:#fff8e6;border:1px solid #ffe2a8;border-radius:12px;padding:9px 12px;font-size:14px;color:#7a5200}.tg label{display:flex;gap:7px;align-items:center;font-size:15px;cursor:pointer}
.sum{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:18px;padding-top:16px;border-top:1px dashed var(--line)}
.sum .pr{font-size:15px}.sum .pr b{font-size:20px}
.job{margin-top:18px;background:#fff;border:1px solid var(--line);border-radius:22px;padding:20px}
.bar{height:12px;border-radius:8px;background:#edf1f8;overflow:hidden;margin:12px 0}.bar i{display:block;height:100%;background:linear-gradient(90deg,var(--acc),var(--acc2));transition:width .6s}
.steps{margin:0;padding-left:18px;color:var(--mut);font-size:14px}.steps li:last-child{color:var(--ink);font-weight:600}
.res{display:grid;gap:10px;margin-top:12px;min-width:0}.res>*{min-width:0}.res .pxv{margin:8px 0 4px}.res .card{display:flex;flex-direction:column;align-items:stretch;gap:4px;min-width:0;max-width:100%}.wact{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}.wact form{margin:0;display:contents}.wact .btn{flex:1 1 150px;justify-content:center;text-align:center}
`;

export const creatorHtml = (meta, me, opts = {}) => `<div class="cr" id="cr">
<div class="kt" id="kt"></div>
<textarea id="topic" maxlength="300" placeholder="Mavzuni yozing, masalan: Amir Temur davlatining tashkil topishi"></textarea>
<div id="opts"></div>
<div class="sum"><div class="pr" id="pr"></div><button class="btn" id="go">✨ Yaratish</button></div>
<div id="msg" style="margin-top:10px"></div></div>
<div class="job" id="job" hidden></div>
<script>
const META=${JSON.stringify(slim(meta))},ME=${JSON.stringify(me ? { credits: me.credits || 0, plan: Number(me.plan_until || 0) > Date.now() ? Number(me.plan_left || 0) : 0, free: me.plan === "free" } : null)},KINDS=${JSON.stringify(opts.mavzu ? ["pres", "oyin", "dars", "test", "tarqatma"] : WEB_KINDS)},START=${JSON.stringify(opts.kind || "pres")},FORCE=${opts.kind ? "true" : "false"},MZ=${JSON.stringify(opts.mavzu || null).replace(/</g, "\\u003c")},TP0=${JSON.stringify(opts.topic || "").replace(/</g, "\\u003c")};
const $=i=>document.getElementById(i),E=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=n=>Number(n||0).toLocaleString('ru-RU').replace(/,/g,' ')+" so'm";
const LANGS=[['uz',"O'zbek"],['uzc','Ўзбек'],['ru','Русский'],['en','English']];
let st={kind:START,opts:{}};
try{const d=JSON.parse(sessionStorage.getItem('ec_draft')||'null');if(d&&KINDS.includes(d.kind)){if(!FORCE||d.kind===START)st=d;$('topic').value=d.topic||''}}catch(e){}
const K=id=>META.kinds.find(k=>k.id===id);
function setKind(k){st.kind=k;st.opts={...(K(k).defaults||{})};draw()}
function chips(key,list,label){return '<div class="og"><b>'+label+'</b><div class="ch">'+list.map(([v,l])=>'<button type="button" data-k="'+key+'" data-v="'+E(v)+'" class="'+(String(st.opts[key])===String(v)?'on':'')+'">'+E(l)+'</button>').join('')+'</div></div>'}
function draw(){
  $('kt').innerHTML=KINDS.map(k=>'<button type="button" data-kind="'+k+'" class="'+(k===st.kind?'on':'')+'">'+K(k).icon+' '+E(K(k).label)+'</button>').join('');
  if(!Object.keys(st.opts).length)st.opts={...(K(st.kind).defaults||{})};
  let h='';const k=st.kind;
  if(k==='pres'){
    if(![12,18,20].includes(st.opts.count))st.opts.count=18;h+=chips('count',[[12,'12 slayd'],[18,'18 slayd'],[20,'20 slayd']],'📑 Slaydlar soni');
    h+='<div class="og"><b>🎨 Dizayn uslubi</b><div class="th">'+META.themes.map(t=>'<button type="button" data-k="theme" data-v="'+t.v+'" class="'+(String(st.opts.theme)===String(t.v)?'on':'')+'"><i>'+t.c.map(c=>'<s style="background:#'+String(c).replace('#','')+'"></s>').join('')+'</i>'+E(t.l)+'</button>').join('')+'</div></div>';
    h+='<div class="og"><b>➕ Qo‘shimcha (ixtiyoriy)</b><div class="tg"><label><input type="checkbox" data-t="quiz" '+(st.opts.quiz?'checked':'')+'> 🧪 Oxirida test savollari</label><label><input type="checkbox" data-t="metod" '+(st.opts.metod?'checked':'')+'> 🧩 2 ta interfaol metod</label></div>'+(!st.opts.quiz||!st.opts.metod?'<p class="tip2">💡 Taklif: '+[!st.opts.quiz&&'oxiriga test savollari',!st.opts.metod&&'2 ta interfaol metod'].filter(Boolean).join(' va ')+' qo‘shsangiz, dars to‘liqroq bo‘ladi.</p>':'')+'</div>';
  }else if(k==='oyin'){
    h+='<div class="og"><b>🎮 O‘yin turi</b><div class="gm">'+META.games.map(g=>'<button type="button" data-k="game" data-v="'+g.id+'" class="'+(st.opts.game===g.id?'on':'')+'"><b>'+g.icon+' '+E(g.label)+'</b><small>'+E(g.about||'')+'</small></button>').join('')+'</div></div>';
  }else if(META.sizes[k]){
    h+=chips('size',META.sizes[k].map(s=>[s.v,s.l]),'📏 Hajmi');
  }
  h+=chips('lang',LANGS,'🌐 Til');
  $('opts').innerHTML=h;
  const c=K(k).cost;
  const can=ME&&(ME.plan>=1||ME.credits>=c);
  $('pr').innerHTML=!ME?'🎁 Ro‘yxatdan o‘ting — <b>1 ta material bepul</b>':ME.plan?(ME.free?'🎁 Bepul akkaunt: <b>'+ME.plan+' ta</b> <span class="mut">material</span>':'📦 Obuna: <b>'+ME.plan+' ta</b> <span class="mut">material qoldi</span>'):(can?'<span class="mut">Balansingizdan foydalaniladi</span>':'📦 <b>Obuna kerak</b> <span class="mut">— haftalik, oylik yoki yillik</span>');
  $('go').textContent=ME?(can?'✨ Yaratish':'📦 Obuna olish'):'✨ Kirib, yaratish';
  save();
}
if(!MZ&&TP0)$('topic').value=TP0;
if(MZ){$('topic').value=MZ.title;const b=document.createElement('div');b.className='mzb2';b.innerHTML='📘 <b>Darslik asosida:</b> '+E(MZ.label)+' — «'+E(MZ.title)+'» <a href="/yaratish" title="Bekor qilish">✕</a>';$('topic').before(b)}
function save(){st.topic=$('topic').value;try{sessionStorage.setItem('ec_draft',JSON.stringify(st))}catch(e){}}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.kind){setKind(b.dataset.kind);return}
  if(b.dataset.k){const v=b.dataset.v;st.opts[b.dataset.k]=/^\\d+$/.test(v)?Number(v):v;draw()}});
document.addEventListener('change',e=>{const t=e.target.dataset&&e.target.dataset.t;if(t){st.opts[t]=e.target.checked;save();if(t==='quiz'||t==='metod')draw()}});
$('topic').addEventListener('input',save);
$('go').onclick=async()=>{
  save();const c=K(st.kind).cost,topic=$('topic').value.trim();
  if(!ME){location.href='/kirish?next=/yaratish';return}
  if(!(ME.plan>=1||ME.credits>=c)){location.href='/kabinet?t=balans';return}
  if(topic.length<3){$('msg').innerHTML='<span class="err">Mavzuni to‘liqroq yozing.</span>';$('topic').focus();return}
  $('go').disabled=true;$('msg').textContent='';
  const r=await fetch('/api/create',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:st.kind,topic,opts:st.opts,mavzu:MZ&&MZ.id})}).then(r=>r.json()).catch(()=>({error:'📶 Internet aloqasini tekshiring va qayta bosing.'}));
  $('go').disabled=false;
  if(r.error){const m=ERRS.find(([x])=>x.test(r.error));$('msg').innerHTML='<span class="err">'+E(r.error)+'</span>'+(m&&m[2]?' <a class="btn sm" href="'+m[2]+'">'+m[3]+'</a>':'');return}
  poll();
};
let timer=null,fails=0,t0=0;
const ERRS=[[/limit|obuna|balans|yetarli/i,'Limitingiz tugagan. Obuna oling yoki uzaytiring.','/kabinet?t=balans','📦 Obuna'],[/band|kuting|navbat|busy/i,'Server hozir band. 1–2 daqiqadan so‘ng qayta urinib ko‘ring.'],[/timeout|vaqt/i,'Tayyorlash odatdagidan uzoq davom etdi va to‘xtatildi.'],[/manba|fayl|pdf|rasm/i,'Yuklangan manbani o‘qib bo‘lmadi. Boshqa fayl bilan urinib ko‘ring.']];
window.errBox=errBox;function errBox(msg){const m=ERRS.find(([r])=>r.test(msg||''));return '<b>❌ Tayyorlab bo‘lmadi</b><p>'+E(m?m[1]:(msg||'Kutilmagan xatolik yuz berdi.'))+'</p><p class="mut" style="font-size:14px">✅ Limitingizdan hech narsa kamaymadi.</p><div class="row" style="margin:8px 0 0;flex-wrap:wrap"><button class="btn sm" onclick="document.getElementById(\\'job\\').hidden=true;document.getElementById(\\'go\\').click()">🔄 Qayta urinish</button>'+(m&&m[2]?'<a class="btn sm" href="'+m[2]+'">'+m[3]+'</a>':'')+'<a class="btn sm alt" href="/aloqa">💬 Yordam</a></div>'}
async function poll(){
  clearTimeout(timer);
  const r=await fetch('/api/job',{method:'POST',headers:{'content-type':'application/json'},body:'{}'}).then(r=>r.ok?r.json():null).catch(()=>null);
  const box=$('job');
  if(!r){fails++;if(box&&!box.hidden){let w=box.querySelector('.net');if(!w){w=document.createElement('p');w.className='net mut';w.style.fontSize='14px';box.appendChild(w)}w.textContent='📶 Aloqa uzildi — qayta ulanmoqda… Ish serverda davom etmoqda.'}timer=setTimeout(poll,Math.min(20000,3000*fails));return}
  fails=0;const j=r.job;if(!j){return}
  box.hidden=false;
  const kk=K(j.kind)||{icon:'📄',label:'Material'};
  if(j.status==='run'){
    if(!t0)t0=Date.now();const sec=Math.round((Date.now()-t0)/1000),mm=Math.floor(sec/60),ss=String(sec%60).padStart(2,'0');
    const slow=sec>360?'<p class="mut" style="font-size:13px">⏳ Bu safar odatdagidan uzoqroq ketmoqda (katta hajm yoki server band). Sahifani yopsangiz ham bo‘ladi — tayyor bo‘lgach «Hujjatlarim»da paydo bo‘ladi.</p>':'';
    box.innerHTML='<b>'+kk.icon+' '+E(kk.label)+' tayyorlanmoqda…</b><div class="mut" style="font-size:14px">'+E(j.topic||'')+'</div><div class="bar"><i style="width:'+Math.max(4,j.pct||0)+'%"></i></div><div class="mut" style="font-size:13px;display:flex;justify-content:space-between"><span>'+Math.max(4,j.pct||0)+'%</span><span>⏱ '+mm+':'+ss+' · odatda 1–3 daqiqa</span></div><ol class="steps">'+(j.steps||[]).map(s=>'<li>'+E(s)+'</li>').join('')+'</ol>'+slow+'<p class="mut" style="font-size:13px">Sahifani yopsangiz ham ish davom etadi — tayyor fayl «Kabinet → Hujjatlarim»da saqlanadi.</p>';
    timer=setTimeout(poll,3000);
  }else if(j.status==='done'){
    t0=0;
    box.innerHTML='<b>✅ Tayyor!</b> <span class="mut">'+E(j.topic||'')+'</span><div class="res">'+(j.works||[]).map(w=>{const k=K(w.kind)||kk;return '<div class="card"><span class="k">'+k.icon+' '+E(k.label)+'</span><span class="t">'+E(w.title)+'</span>'+(w.kind==='pres'?'<div data-pxv data-src="/w/'+w.id+'/fayl"></div>':'')+'<div class="wact">'+(w.play?'<a class="btn" href="'+w.play+'" target="_blank">▶️ O‘ynash</a>':'')+'<a class="btn'+(w.play?' alt':'')+'" href="/w/'+w.id+'/fayl">⬇️ Yuklab olish</a><form method="post" action="/kabinet/vis" onsubmit="return confirm(\\'Ommaviy qilsangiz, material katalogda hammaga ko‘rinadi (muallif — sizning ismingiz). Davom etasizmi?\\')"><input type="hidden" name="id" value="'+w.id+'"><input type="hidden" name="vis" value="public"><input type="hidden" name="next" value="/w/'+w.id+'"><button class="btn alt">🌍 Ommaviy qilish</button></form><a class="btn alt" href="/w/'+w.id+'">👁 Sahifasini ochish</a></div></div>'}).join('')+'</div>';if(box.querySelector('[data-pxv]')){const go=()=>PXV.scan(box);if(window.PXV)go();else{const s=document.createElement('script');s.src='/vendor/pptxview/viewer.js';s.onload=go;document.head.appendChild(s)}}
  }else if(j.status==='err'){t0=0;box.innerHTML=errBox(j.err);}
}
draw();if(ME)poll();
</script>`;

// Sahifaga faqat kerakli ma'lumot
function slim(m) {
  return { kinds: m.kinds.filter(k => WEB_KINDS.includes(k.id)).map(k => ({ id: k.id, label: k.label, icon: k.icon, cost: k.cost, defaults: k.defaults })),
    themes: m.themes, games: m.games.map(g => ({ id: g.id, label: g.label, icon: g.icon, about: g.about })), sizes: m.sizes };
}
