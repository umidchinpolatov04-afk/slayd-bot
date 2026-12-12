// O'yinlar uchun umumiy «sahna to'plami» (GK): musiqa (brauzerda yaratiladi — mualliflik huquqisiz), ovoz effektlari,
// 3-2-1 sanog'i, to'g'ri/xato chaqnashi, g'olib podiumi va konfetti. buildGame() uni standart o'yinlarga avtomatik ulaydi.
export const GAME_STYLE = { kim: "quiz", mojiza: "quiz", kimmen: "quiz", bellashuv: "arena", togri: "arena", xo: "arena",
  charx: "fun", sirli: "fun", kartochka: "fun", moslash: "fun", plitka: "fun", yashirin: "fun", krossvord: "calm", muzey: "calm",
  xronologiya: "calm", poyga: "race", test: "quiz", gaptuz: "calm", boshjoy: "fun", mental: "race" };

const CSS = `#gkM{position:fixed;left:12px;bottom:12px;z-index:2147482000;width:42px;height:42px;border-radius:50%;border:0;background:rgba(255,255,255,.92);box-shadow:0 4px 14px rgba(0,0,0,.18);font-size:19px;cursor:pointer}
#gkCnt{position:fixed;inset:0;z-index:2147482500;display:none;align-items:center;justify-content:center;background:rgba(12,20,40,.55);pointer-events:none}
#gkCnt b{font:900 clamp(90px,22vw,240px)/1 system-ui,sans-serif;color:#fff;text-shadow:0 8px 0 rgba(0,0,0,.25);animation:gkPop .9s ease-out}
@keyframes gkPop{0%{transform:scale(2.2);opacity:0}30%{transform:scale(1);opacity:1}100%{transform:scale(.8);opacity:0}}
#gkFl{position:fixed;inset:0;z-index:2147481000;pointer-events:none;opacity:0}#gkFl.ok{animation:gkOk .6s}#gkFl.no{animation:gkNo .6s}
@keyframes gkOk{0%{opacity:0}20%{opacity:1;box-shadow:inset 0 0 0 14px #43a047,inset 0 0 120px rgba(67,160,71,.55)}100%{opacity:0}}
@keyframes gkNo{0%{opacity:0}20%{opacity:1;box-shadow:inset 0 0 0 14px #e53935,inset 0 0 120px rgba(229,57,53,.5)}100%{opacity:0}}
body.gkShake{animation:gkSh .4s}@keyframes gkSh{25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}
#gkCf{position:fixed;inset:0;z-index:2147482600;pointer-events:none}
#gkOwl{position:fixed;right:14px;bottom:-30vh;height:clamp(110px,22vh,230px);z-index:2147481500;pointer-events:none;transition:bottom .45s cubic-bezier(.2,1.4,.4,1);filter:drop-shadow(0 12px 18px rgba(0,0,0,.35))}#gkOwl.on{bottom:10px}
#gkPod{position:fixed;inset:0;z-index:2147482400;background:radial-gradient(circle at 50% 30%,#2b3a8f,#0e1433 70%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2vh;animation:gkIn .5s;padding:2vh 3vw;color:#fff;font-family:system-ui,sans-serif}
@keyframes gkIn{from{opacity:0}}#gkPod h2{font:900 clamp(26px,4.4vw,56px)/1.1 system-ui,sans-serif;margin:0;text-align:center;text-shadow:0 6px 0 rgba(0,0,0,.3)}
#gkPod .pd{display:flex;align-items:flex-end;gap:clamp(8px,2vw,26px);width:min(96vw,900px);justify-content:center}
#gkPod .col{flex:1;max-width:260px;display:flex;flex-direction:column;align-items:center;gap:1vh}
#gkPod .nm{font-weight:900;font-size:clamp(15px,2.2vw,28px);text-align:center;line-height:1.15}#gkPod .sc{font-weight:800;opacity:.85;font-size:clamp(13px,1.8vw,22px)}
#gkPod .bl{width:100%;border-radius:18px 18px 0 0;display:flex;align-items:flex-start;justify-content:center;padding-top:1.2vh;font:900 clamp(30px,6vw,72px)/1 system-ui,sans-serif;color:rgba(255,255,255,.95);box-shadow:inset 0 -12px 0 rgba(0,0,0,.18),0 20px 40px -20px #000;transform-origin:bottom;animation:gkUp .9s cubic-bezier(.2,1.3,.4,1) both}
@keyframes gkUp{from{transform:scaleY(0)}}#gkPod .cup{font-size:clamp(50px,8vw,100px);animation:gkBob 1.2s ease-in-out infinite;filter:drop-shadow(0 10px 18px rgba(0,0,0,.4))}
#gkPod .cup img{height:clamp(70px,13vh,150px)}@keyframes gkBob{50%{transform:translateY(-10px) rotate(-4deg)}}
#gkPod button{border:0;border-radius:14px;padding:12px 22px;font:800 17px system-ui,sans-serif;cursor:pointer;background:#fff;color:#1f2a6b}
#gkPod .one{font:900 clamp(60px,12vw,150px)/1 system-ui,sans-serif;color:#ffd54f;text-shadow:0 8px 0 rgba(0,0,0,.3)}`;

const JS = String.raw`(function(){
var C=window.GK_CFG||{},S={ctx:null,mus:null,fx:null,noise:null,on:true,timer:null,step:0,next:0,bpm:120,hot:0};
try{S.on=localStorage.getItem('gkSnd')!=='0'}catch(e){}
function ax(){try{if(!S.ctx){var A=window.AudioContext||window.webkitAudioContext;S.ctx=new A();S.master=S.ctx.createGain();S.master.connect(S.ctx.destination);
S.mus=S.ctx.createGain();S.mus.gain.value=.17;S.mus.connect(S.master);S.fx=S.ctx.createGain();S.fx.gain.value=.5;S.fx.connect(S.master);
var b=S.ctx.createBuffer(1,S.ctx.sampleRate,S.ctx.sampleRate),d=b.getChannelData(0);for(var i=0;i<d.length;i++)d[i]=Math.random()*2-1;S.noise=b}
if(S.ctx.state==='suspended')S.ctx.resume();return S.ctx}catch(e){return null}}
function tone(f,t,d,type,v,dest){var c=S.ctx,o=c.createOscillator(),g=c.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t);
g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v||.3,t+.01);g.gain.exponentialRampToValueAtTime(.0008,t+d);o.connect(g);g.connect(dest||S.fx);o.start(t);o.stop(t+d+.05)}
function nz(t,d,v,f,q,dest,type){var c=S.ctx,s=c.createBufferSource(),fl=c.createBiquadFilter(),g=c.createGain();s.buffer=S.noise;fl.type=type||'highpass';fl.frequency.value=f||6000;fl.Q.value=q||.8;
g.gain.setValueAtTime(v||.3,t);g.gain.exponentialRampToValueAtTime(.0008,t+d);s.connect(fl);fl.connect(g);g.connect(dest||S.fx);s.start(t);s.stop(t+d+.05)}
var hz=function(n){return 440*Math.pow(2,(n-69)/12)};
// Uslublar: akkordlar (bas + 3 nota), sur'at, kuy naqshi (akkord notalari indekslari, -1 = pauza)
var ST={
 quiz:{bpm:100,prog:[[45,57,60,64],[41,57,60,65],[43,55,59,62],[40,56,59,64]],pat:[0,-1,1,2,-1,1,0,-1,2,-1,1,0,3,-1,2,-1],lead:'triangle',kick:[0,8],clap:[4,12],pulse:true},
 arena:{bpm:128,prog:[[48,60,64,67],[43,55,59,62],[45,57,60,64],[41,57,60,65]],pat:[2,-1,2,1,0,-1,1,2,3,-1,2,-1,1,0,1,-1],lead:'square',kick:[0,6,8,14],clap:[4,12],pulse:false},
 fun:{bpm:116,prog:[[41,57,60,65],[48,55,60,64],[50,57,62,65],[46,58,62,65]],pat:[0,1,2,-1,3,2,1,-1,0,-1,2,3,2,-1,1,-1],lead:'triangle',kick:[0,8],clap:[4,12],pulse:false},
 race:{bpm:148,prog:[[45,57,60,64],[43,55,59,62],[41,57,60,65],[43,55,59,62]],pat:[0,1,2,1,0,1,2,3,2,1,0,1,2,-1,3,-1],lead:'square',kick:[0,4,8,12],clap:[4,12],pulse:true},
 calm:{bpm:92,prog:[[48,60,64,67],[45,57,60,64],[41,57,60,65],[43,55,59,62]],pat:[0,-1,-1,2,-1,-1,1,-1,3,-1,-1,2,-1,-1,1,-1],lead:'sine',kick:[0],clap:[8],pulse:false}};
var sty=ST[C.style]||ST.fun;S.bpm=sty.bpm;
function sched(st,t){var bar=Math.floor(st/16)%4,b=st%16,ch=sty.prog[bar],m=S.mus,e=60/S.bpm/4,loop=Math.floor(st/64);
 if(sty.kick.indexOf(b)>=0||(S.hot&&b%4===0))tone(52,t,.2,'sine',.9,m),tone(120,t,.04,'triangle',.4,m);
 if(sty.clap.indexOf(b)>=0)nz(t,.15,.32,1700,.8,m,'bandpass');
 if(b%2===0)nz(t,.03,b%4?.12:.07,9000,1,m);else if(S.hot||C.style==='race')nz(t,.02,.06,10000,1,m);
 if(sty.pulse?b%2===0:(b%4===0||b===6||b===14))tone(hz(ch[0]-12+((b%8===4)?12:0)),t,e*1.8,'triangle',.5,m);
 if(b===0)for(var i=1;i<4;i++)tone(hz(ch[i]),t,e*15,'sine',.05,m);
 if(b===2||b===10)for(var j=1;j<4;j++)tone(hz(ch[j]+12),t,e*.7,'square',.022,m);
 var k=sty.pat[b];if(k>=0&&loop%2===1){var nt=ch[Math.min(3,k)]+(k===3?12:12);tone(hz(nt),t,e*1.6,sty.lead,.07,m)}
 if(bar===3&&b>=12)nz(t,.07,.28,1500,.9,m,'bandpass');}
function musicOn(){if(!S.on||S.timer||!ax())return;S.next=S.ctx.currentTime+.08;S.timer=setInterval(function(){while(S.next<S.ctx.currentTime+.15){sched(S.step++,S.next);S.next+=60/S.bpm/4}},25)}
function musicOff(){clearInterval(S.timer);S.timer=null}
function sfx(k){if(!S.on||!ax())return;var t=S.ctx.currentTime;
 if(k==='ok'){[72,76,79,84].forEach(function(n,i){tone(hz(n),t+i*.06,.2,'triangle',.4)});flash('ok')}
 else if(k==='no'){tone(150,t,.32,'sawtooth',.25);tone(110,t+.12,.35,'sawtooth',.2);flash('no')}
 else if(k==='win'){[60,64,67,72,67,72,76,79].forEach(function(n,i){tone(hz(n),t+i*.11,.3,'square',.16)});nz(t+.2,1.6,.3,2500,.5,null,'bandpass')}
 else if(k==='cnt')tone(660,t,.18,'square',.22);else if(k==='go'){tone(990,t,.45,'square',.28);tone(1320,t+.05,.4,'triangle',.22)}
 else if(k==='spin')tone(1800,t,.025,'square',.08);else if(k==='coin'){tone(hz(88),t,.08,'square',.15);tone(hz(93),t+.07,.25,'square',.15)}
 else if(k==='reveal'){nz(t,.35,.25,1200,.7,null,'bandpass');tone(hz(79),t+.15,.25,'triangle',.25)}
 else if(k==='roll'){for(var i=0;i<14;i++)nz(t+i*.05,.04,.12+i*.01,1600,.9,null,'bandpass')}
 else tone(880,t,.05,'square',.1)}
var owlT=null;function owl(p,ms){var o=document.getElementById('gkOwl');if(!o||!C.base)return;o.src=C.base+'/art/games/boy-'+p+'.webp';o.classList.add('on');clearTimeout(owlT);owlT=setTimeout(function(){o.classList.remove('on')},ms||1600)}
function flash(c){owl(c==='ok'?'xursand':'korsat');var f=document.getElementById('gkFl');if(!f)return;f.className='';void f.offsetWidth;f.className=c;
 if(c==='no'){document.body.classList.remove('gkShake');void document.body.offsetWidth;document.body.classList.add('gkShake')}}
function setBtn(){var b=document.getElementById('gkM');if(b)b.textContent=S.on?'🔊':'🔇'}
function toggle(){S.on=!S.on;try{localStorage.setItem('gkSnd',S.on?'1':'0')}catch(e){}if(S.on){if(S.playing&&!S.paused)musicOn()}else musicOff();setBtn()}
function countdown(cb){var el=document.getElementById('gkCnt');ax();if(!el){cb();return}el.style.display='flex';var n=3;
 (function show(){if(n>0){el.innerHTML='<b>'+n+'</b>';sfx('cnt');n--;setTimeout(show,750)}else{el.innerHTML='<b>Boshla!</b>';sfx('go');setTimeout(function(){el.style.display='none';cb()},650)}})()}
function confetti(){var cv=document.getElementById('gkCf');if(!cv)return;var x=cv.getContext('2d');cv.width=innerWidth;cv.height=innerHeight;
 var cs=['#ffd54f','#ef5350','#42a5f5','#66bb6a','#ab47bc','#fff'],P=[];for(var i=0;i<220;i++)P.push({x:Math.random()*cv.width,y:-20-Math.random()*cv.height*.7,vx:(Math.random()-.5)*3,vy:2+Math.random()*4,r:Math.random()*6,vr:(Math.random()-.5)*.3,w:6+Math.random()*9,c:cs[i%cs.length]});
 var f=0;(function tick(){x.clearRect(0,0,cv.width,cv.height);P.forEach(function(p){p.x+=p.vx;p.y+=p.vy;p.vy+=.035;p.r+=p.vr;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.fillStyle=p.c;x.fillRect(-p.w/2,-p.w/4,p.w,p.w/2);x.restore()});
 if(++f<300)requestAnimationFrame(tick);else x.clearRect(0,0,cv.width,cv.height)})()}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function final(teams){S.playing=false;musicOff();var old=document.getElementById('gkPod');if(old)old.remove();
 var d=document.createElement('div');d.id='gkPod';var rank=(teams||[]).slice().sort(function(a,b){return b.s-a.s}),cup=C.base?'<img src="'+C.base+'/art/games/kubok.webp" alt="" onerror="this.outerHTML=\'🏆\'">':'🏆';
 if(rank.length<=1){d.innerHTML='<div class="cup">'+cup+'</div><h2>Ajoyib natija!</h2><div class="one">'+(rank[0]?rank[0].s:0)+' ball</div><button>Davom etish</button>'}
 else{var tie=rank[1].s===rank[0].s,ord=rank.length>=3?[1,0,2]:[1,0],H={0:'34vh',1:'24vh',2:'16vh'},col=['#ffb300','#90a4ae','#d7894b'];
  d.innerHTML='<h2>'+(tie?'🤝 Durang!':'🏆 G‘olib: '+esc(rank[0].n))+'</h2><div class="pd">'+ord.map(function(i){var t=rank[i];return '<div class="col">'+(i===0?'<div class="cup">'+cup+'</div>':'')+'<div class="nm" style="color:'+(t.c||'#fff')+';filter:brightness(1.6)">'+esc(t.n)+'</div><div class="sc">'+t.s+' ball</div><div class="bl" style="height:'+H[i]+';background:linear-gradient('+col[i]+',rgba(0,0,0,.25) 140%);animation-delay:'+(i===0?.5:i===1?.2:0)+'s">'+(i+1)+'</div></div>'}).join('')+'</div><button>Natijalar jadvali</button>'}
 document.body.appendChild(d);d.querySelector('button').onclick=function(){d.remove()};setTimeout(confetti,600)}
window.GK={sfx:sfx,toggle:toggle,confetti:confetti,final:final,
 start:function(cb){S.playing=true;S.paused=false;S.hot=0;S.bpm=sty.bpm;owl('salom',2600);countdown(function(){musicOn();cb()})},
 pause:function(p){S.paused=p;if(p)musicOff();else musicOn()},stopMusic:function(){S.playing=false;musicOff()},
 hot:function(on){S.hot=on?1:0;S.bpm=sty.bpm*(on?1.15:1)}};
addEventListener('DOMContentLoaded',function(){var b=document.createElement('button');b.id='gkM';b.title='Ovoz (M)';b.onclick=toggle;document.body.appendChild(b);setBtn();
 ['gkCnt','gkFl'].forEach(function(id){var e=document.createElement('div');e.id=id;document.body.appendChild(e)});var cv=document.createElement('canvas');cv.id='gkCf';document.body.appendChild(cv);if(C.base){var o=document.createElement('img');o.id='gkOwl';o.alt='';o.onerror=function(){o.remove()};document.body.appendChild(o)}});
addEventListener('keydown',function(e){if(e.target&&/INPUT|TEXTAREA/.test(e.target.tagName))return;if(e.key==='m'||e.key==='M'||e.key==='ь')toggle()});
})();`;

// Sahna fonlari (public/art/games)
const THEME = { kim: "studio", mojiza: "studio", kimmen: "studio", bellashuv: "arena", togri: "arena", sirli: "studio", poyga: "desert" };
// O'yinga xos qo'shimcha bezaklar
const EXTRA = {
  sirli: b => `.bx .f{background:url(${b}/art/games/quti.webp) center 40%/86% auto no-repeat!important;box-shadow:none!important;filter:drop-shadow(0 10px 14px rgba(0,0,0,.45))}
.bx .f .rb,.bx .f span{display:none}.bx .f{justify-content:flex-end;padding-bottom:2%}
.bx .f b{font-size:clamp(18px,2.2vw,28px)!important;background:linear-gradient(145deg,var(--c1),var(--c2));min-width:2em;padding:2px 12px;border-radius:30px;border:3px solid #fff;text-shadow:none!important}
.bx:hover{transform:translateY(-6px) rotate(-2deg)}.bx:hover .f{filter:drop-shadow(0 16px 18px rgba(0,0,0,.5)) brightness(1.08)}
.bx.open:hover{transform:rotateY(180deg)}
.bx .b{background:url(${b}/art/games/quti-ochiq.webp) center bottom/62% auto no-repeat,rgba(255,255,255,.94)!important;justify-content:flex-start;padding-top:10px}
.bx .b .e{filter:drop-shadow(0 4px 6px rgba(0,0,0,.25))}.bx .b small{background:rgba(255,255,255,.88);border-radius:8px;padding:1px 6px}
.legend span{background:rgba(255,255,255,.9)}`,
  poyga: () => `.track{background:rgba(255,244,220,.28)!important;border-color:rgba(255,255,255,.6)!important;backdrop-filter:blur(2px)}
.lane{background:repeating-linear-gradient(90deg,rgba(255,255,255,.5) 0 2px,transparent 2px calc(100%/var(--n))),rgba(230,190,120,.55)!important;border-color:rgba(255,255,255,.7)!important}
.lane .nm{opacity:1!important;background:rgba(255,255,255,.85);border-radius:8px;padding:0 6px}
.top h1,.top .sub,.top .sub b{color:#3b2508!important;text-shadow:0 1px 6px rgba(255,255,255,.9)!important}.top .keys,.top .keys *,.top .hint,.top .hint *{color:#3b2508!important}`,
};
const themeCss = (bg, base) => `body{background:#0e1433 url(${base}/art/games/${bg}.jpg) center/cover fixed!important}
.top h1,.top .sub,.top .sub b{color:#fff!important;text-shadow:0 2px 8px rgba(0,0,0,.7)}.top .keys,.top .keys *,.top .hint,.top .hint *{color:#e8ecff!important}
.wm,.foot{color:rgba(255,255,255,.6)!important}`;

// O'yin HTML'iga to'plamni ulash: standart sinf o'yinlari karkasi (beep/setupScreen/finalScreen/pauseT) bo'lsa
const CARDS = new Set(["plitka", "kimmen", "charx", "sirli", "poyga", "xo", "moslash", "xronologiya", "test", "boshjoy", "mental", "kim", "bellashuv", "arqon", "krossvord", "togri", "kartochka", "mojiza", "muzey", "yashirin"]);
export function withKit(html, gameId, base = "") {
  if (!html.includes("function setupScreen(") || !html.includes("function beep(t){")) return html;
  base = String(base || "https://edcore.uz").replace(/\/$/, "");
  const cfg = `<script>window.GK_CFG=${JSON.stringify({ style: GAME_STYLE[gameId] || "fun", base })}</script>`;
  const theme = (THEME[gameId] ? `<style>${themeCss(THEME[gameId], base)}</style>` : "") + (EXTRA[gameId] ? `<style>${EXTRA[gameId](base)}</style>` : "");
  // Sozlash oynasida o'yinning 3D kartochka rasmi (bo'lsa)
  const card = CARDS.has(gameId) ? `<style>.setup .gkCard{float:right;width:clamp(120px,22vw,220px);aspect-ratio:1;object-fit:cover;border-radius:22px;margin:0 0 12px 16px;box-shadow:0 18px 34px -18px rgba(0,0,0,.55);animation:popin .45s both}@media(max-width:560px){.setup .gkCard{float:none;display:block;margin:0 auto 12px;width:60%}}</style><script>(function(){var bad=false,src=${JSON.stringify(base + "/art/games/card-" + gameId + ".webp")};var mo=new MutationObserver(function(){if(bad)return;var s=document.querySelector('.setup');if(s&&!s.querySelector('.gkCard')){var i=document.createElement('img');i.className='gkCard';i.alt='';i.onerror=function(){bad=true;mo.disconnect();i.remove()};i.src=src;s.insertBefore(i,s.firstChild)}});addEventListener('DOMContentLoaded',function(){mo.observe(document.body,{childList:true,subtree:true})})})()</script>` : "";
  return html
    .replace("</head>", () => `<style>${CSS}</style>${theme}${cfg}<script>${JS}</script>${card}</head>`)
    .replace(/<div class="wm">[^<]*<\/div>/, () => `<div class="wm"><img src="${base}/art/brand/badge.png" alt="Edcore" style="height:22px;width:auto;display:block;opacity:.95"></div>`)
    .replace("function beep(t){", "function beep(t){if(window.GK)return GK.sfx(t);")
    .replace("playing=true;onStart()}", "playing=true;GK.start(onStart)}")
    .replace("pi=0;playing=true;intro()}", "pi=0;playing=true;GK.start(intro)}")
    .replace("function finalScreen(extra){playing=false;", "function finalScreen(extra){playing=false;setTimeout(function(){GK.final(TEAMS)},60);")
    .replace("paused=!paused;", "paused=!paused;GK.pause(paused);")
    .replace("function setupScreen(rules,minT,onStart){", "function setupScreen(rules,minT,onStart){if(window.GK)GK.stopMusic();");
}
