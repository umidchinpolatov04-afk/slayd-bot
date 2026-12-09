// EdCore: bosh sahifa va xizmat sahifalari (SEO uchun alohida manzillar), sitemap.xml va robots.txt.
// Uslub: yorqin, o'yinqaroq. 3D rasmlar public/art/site/ ichida — tayyor bo'lganlari ART ro'yxatiga qo'shiladi,
// qolganlari uchun vaqtincha CSS/emoji grafika ko'rsatiladi.
import { page, esc } from "./library.js";
import { KINDS, costOf, packages, som } from "./db.js";
import { meta } from "./miniapp.js";
import { creatorHtml, CREATOR_CSS } from "./webcreate.js";
import { GAMES } from "./game.js";

// Tayyor 3D rasmlar (public/art/site/<nom>.webp). Rasm qo'shilganda nomini shu yerga yozamiz.
const ART = new Set(["hero", "owl", "step-1", "step-2", "step-3", "ic-prezentatsiya", "ic-mustaqil-ish", "ic-referat", "ic-kurs-ishi", "ic-oyinlar"]);
const art = (name, alt, fallback, cls = "") => ART.has(name)
  ? `<img class="${cls}" src="/art/site/${name}.webp" alt="${esc(alt)}" loading="lazy" decoding="async">`
  : fallback;

// ---------------- Xizmatlar (har biri o'z sahifasi bilan) ----------------
export const SERVICES = {
  prezentatsiya: { kind: "pres", icon: "📊", color: "#3a5bff", bg: "#eaf0ff", h1: "AI bilan prezentatsiya yaratish",
    title: "Prezentatsiya yaratish — AI bilan 2 daqiqada | EdCore",
    desc: "Mavzuni yozing — AI reja, ta'rif, infografika, xarita va test savollari bilan tayyor PowerPoint prezentatsiya tayyorlaydi. 11 xil dizayn, o'zbek, rus va ingliz tillarida.",
    lead: "Mavzuni yozing — reja, matn, rasm, diagramma, xarita va test savollari bilan tayyor PowerPoint fayl oling.",
    feats: [["🧭", "Mavzuga mos reja", "Har bir slayd bitta fikrni ochadi: ta'rif, asosiy qism, misollar va xulosa."], ["📈", "Infografika va diagrammalar", "Jadval, taqqoslash, vaqt chizig'i, xarita va mind-map avtomatik chiziladi."],
      ["🖼", "Mos rasmlar", "Tarixiy shaxslar portretlari, buyumlar va tushuntiruvchi rasmlar bazasidan."], ["🧠", "Interfaol metodlar", "Venn diagrammasi, SWOT tahlil va oxirida test savollari."],
      ["🎨", "11 xil dizayn", "Muzey, Tarixiy, Zamonaviy, Ilmiy, DK Ensiklopediya va boshqalar."], ["✏️", "Tahrirlanadigan PPTX", "PowerPoint, Google Slides yoki WPS'da ochib o'zgartirasiz."]],
    faq: [["Prezentatsiya qancha vaqtda tayyor bo'ladi?", "Odatda 1–3 daqiqa. Jarayon sahifada foizlarda ko'rinib turadi."], ["Qaysi tillarda yaratish mumkin?", "O'zbek (lotin va kirill), rus va ingliz tillarida."],
      ["Faylni o'zgartirsa bo'ladimi?", "Ha, tayyor fayl oddiy PPTX — PowerPoint, Google Slides yoki WPS'da istalgan joyini tahrirlaysiz."], ["Slaydlar sonini tanlasa bo'ladimi?", "Ha: 18, 20, 25 yoki 30 slayd."]] },
  "mustaqil-ish": { kind: "mustaqil", icon: "📝", color: "#12b76a", bg: "#e7f8ef", h1: "Mustaqil ish tayyorlash",
    title: "Mustaqil ish tayyorlash — AI yordamida | EdCore",
    desc: "Titul varaq, reja, kirish, asosiy qism, xulosa va foydalanilgan adabiyotlar ro'yxati bilan tayyor mustaqil ish (Word). Hajmini o'zingiz tanlaysiz.",
    lead: "Titul varaq, reja, kirish, asosiy qism, xulosa va adabiyotlar ro'yxati bilan tayyor Word fayl.",
    feats: [["🧾", "Titul varaq", "Muassasa, fan, guruh va ismingiz bilan to'g'ri rasmiylashtirilgan."], ["🗂", "Reja va boblar", "Mavzu mantiqiy qismlarga bo'linadi, har biri batafsil ochiladi."],
      ["📏", "Hajmni tanlash", "Qisqa, o'rtacha yoki katta hajm — kerakli varaq soniga moslab."], ["📚", "Adabiyotlar ro'yxati", "Ish oxirida foydalanilgan manbalar ro'yxati."]],
    faq: [["Fayl qaysi formatda bo'ladi?", "Word (DOCX) — istalgancha tahrirlash mumkin."], ["Titul varaqqa ma'lumotlarim yoziladimi?", "Ha, ism, guruh, muassasa va fan nomini bir marta kiritsangiz, keyingi ishlarda ham ishlatiladi."]] },
  referat: { kind: "referat", icon: "📄", color: "#ff8a00", bg: "#fff3e3", h1: "Referat tayyorlash",
    title: "Referat tayyorlash — AI bilan tez va sifatli | EdCore",
    desc: "Har qanday mavzuda reja, kirish, asosiy qism va xulosadan iborat referat (Word). Titul varaq va adabiyotlar ro'yxati bilan.",
    lead: "Reja, kirish, asosiy qism, xulosa, titul varaq va adabiyotlar ro'yxati bilan tayyor referat.",
    feats: [["🧭", "Aniq tuzilma", "Kirish, reja bo'yicha boblar, xulosa — talablarga mos."], ["🧾", "Titul varaq", "Avtomatik to'ldiriladi."], ["📚", "Manbalar", "Foydalanilgan adabiyotlar ro'yxati qo'shiladi."]],
    faq: [["Referat necha betlik bo'ladi?", "Hajmini o'zingiz tanlaysiz: qisqa, o'rtacha yoki katta."]] },
  "kurs-ishi": { kind: "kurs", icon: "📚", color: "#7c4dff", bg: "#f1ebff", h1: "Kurs ishi yozish",
    title: "Kurs ishi tayyorlash — boblar, mundarija va manbalar bilan | EdCore",
    desc: "Kirish, boblar va paragraflar, xulosa, mundarija va foydalanilgan adabiyotlar ro'yxati bilan to'liq kurs ishi (Word).",
    lead: "Mundarija, kirish, boblar va paragraflar, xulosa hamda adabiyotlar ro'yxati bilan to'liq kurs ishi.",
    feats: [["📑", "Mundarija", "Boblar va paragraflar bilan avtomatik mundarija."], ["🔬", "Ilmiy uslub", "Kirishda dolzarblik, maqsad va vazifalar; har bobda xulosa."],
      ["📏", "Hajm", "Standart yoki kengaytirilgan hajm."], ["📚", "Adabiyotlar", "Manbalar ro'yxati bilan."]],
    faq: [["Kurs ishi qancha vaqtda tayyor bo'ladi?", "Hajmga qarab 3–6 daqiqa."], ["Kurs ishini tahrirlasa bo'ladimi?", "Ha, Word faylda istalgan joyini o'zgartirasiz."]] },
  oyinlar: { kind: "oyin", icon: "🎮", color: "#ff4d8d", bg: "#ffe9f1", h1: "Sinf uchun interaktiv o'yinlar",
    title: "Sinf o'yinlari — arqon tortish, viktorina va boshqalar | EdCore",
    desc: "Elektron doska uchun animatsiya va musiqali sinf o'yinlari: arqon tortish, Kim a'lochi bo'ladi, savol-javob bellashuvi, krossvord va yana o'nlab o'yinlar. Mavzuni yozing — o'yin tayyor.",
    lead: "Mavzuni yozing — savollar bilan tayyor o'yin. Elektron doskada animatsiya va musiqa bilan, o'quvchilar telefondan ham qatnashadi.",
    feats: [["🪢", "Arqon tortish", "Ikki jamoa bir vaqtda javob beradi, 3D qahramonlar arqonni tortadi."], ["🎵", "Musiqa va effektlar", "Quvnoq kuy, to'g'ri/xato ovozlari, konfetti."],
      ["🖥", "Elektron doska rejimi", "Katta ekranda o'yin markazga chiqadi, savollar yonida."], ["📱", "Jonli rejim", "O'quvchilar telefondan kod bilan qo'shiladi, natijalar doskada."]],
    faq: [["O'yinni internetsiz o'ynasa bo'ladimi?", "O'yin bitta HTML fayl — yuklab olib, brauzerda ochasiz."], ["Nechta o'yin turi bor?", `${Object.keys(GAMES).length} xil: arqon tortish, Kim a'lochi bo'ladi, krossvord, mo'jizalar maydoni va boshqalar.`]] },
};

// ---------------- Statistika (5 daqiqalik kesh) ----------------
let statCache = null;
async function stats(env) {
  if (statCache && Date.now() - statCache.at < 300e3) return statCache;
  const [w, u, g] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS n FROM works").first(), env.DB.prepare("SELECT COUNT(*) AS n FROM users").first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM works WHERE vis = 'public'").first()]);
  statCache = { at: Date.now(), works: w?.n || 0, users: u?.n || 0, pub: g?.n || 0 };
  return statCache;
}
const round = n => n >= 1000 ? `${Math.floor(n / 100) / 10}`.replace(".", ",") + " ming+" : `${n}`;

// ---------------- Uslublar ----------------
const HOME_CSS = `
.sec{padding:64px 0}.sec.tint{background:linear-gradient(180deg,#fff 0,#f2f5ff 100%)}.sec h2{font-size:clamp(26px,3.6vw,40px);margin:0 0 10px;text-align:center;letter-spacing:-.5px}
.sec .sub{text-align:center;color:var(--mut);max-width:640px;margin:0 auto 34px;font-size:17px}
.hero{position:relative;padding:46px 0 40px;overflow:hidden}
.hero:before,.hero:after{content:"";position:absolute;border-radius:50%;filter:blur(60px);opacity:.55;z-index:-1}
.hero:before{width:520px;height:520px;background:#c7d2ff;top:-160px;right:-120px}.hero:after{width:420px;height:420px;background:#ffd9ea;bottom:-200px;left:-140px}
.hgrid{display:grid;grid-template-columns:1.05fr 1fr;gap:40px;align-items:center}
.badge{display:inline-flex;gap:8px;align-items:center;background:#fff;border:1px solid var(--line);padding:7px 14px;border-radius:30px;font-weight:700;font-size:14px;box-shadow:0 6px 18px -12px rgba(20,33,61,.4)}
.hero h1{font-size:clamp(36px,5.6vw,62px);line-height:1.04;margin:16px 0;letter-spacing:-1px}
.hero h1 em{font-style:normal;background:linear-gradient(120deg,var(--acc),var(--pink) 60%,var(--org));-webkit-background-clip:text;background-clip:text;color:transparent}
.hero p.l{font-size:19px;color:var(--mut);max-width:540px}
.cta{display:flex;gap:12px;flex-wrap:wrap;margin:24px 0 16px}.cta .btn{padding:15px 26px;font-size:17px}
.trust{display:flex;gap:18px;flex-wrap:wrap;color:var(--mut);font-size:14px;font-weight:600}.trust span{display:flex;gap:6px;align-items:center}
img.stage3d{display:block;width:100%;max-width:560px;height:auto;margin:0 auto;animation:float 6s ease-in-out infinite;filter:drop-shadow(0 30px 40px rgba(20,33,61,.18))}
.stage3d{position:relative;aspect-ratio:1/0.86}.stage3d img{width:100%;height:100%;object-fit:contain;animation:float 6s ease-in-out infinite}
.fl3{position:absolute;background:#fff;border-radius:22px;box-shadow:0 24px 50px -24px rgba(20,33,61,.45);display:flex;align-items:center;justify-content:center;animation:float 6s ease-in-out infinite}
.fl3 b{font-size:clamp(38px,5vw,64px)}
@keyframes float{0%,100%{transform:translateY(0) rotate(var(--r,0deg))}50%{transform:translateY(-14px) rotate(var(--r,0deg))}}
.slide{position:absolute;inset:12% 8% 18% 8%;background:#fff;border-radius:22px;box-shadow:0 30px 60px -28px rgba(20,33,61,.55);padding:6%;display:flex;flex-direction:column;gap:7%;animation:float 7s ease-in-out infinite}
.slide i{display:block;border-radius:8px}.slide .bars{flex:1;display:flex;align-items:flex-end;gap:7%}.slide .bars i{flex:1;border-radius:8px 8px 0 0}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:-10px}
.stat{background:#fff;border:1px solid var(--line);border-radius:20px;padding:18px;text-align:center}.stat b{display:block;font:900 clamp(24px,3vw,34px) Nunito,sans-serif}
.stat span{color:var(--mut);font-size:14px;font-weight:600}
.svc{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px}
.svc a{position:relative;background:#fff;border:1px solid var(--line);border-radius:24px;padding:22px;text-decoration:none;display:flex;flex-direction:column;gap:8px;transition:transform .2s,box-shadow .2s;overflow:hidden}
.svc a:hover{transform:translateY(-6px);box-shadow:0 26px 50px -28px rgba(20,33,61,.5)}
.svc .ic{width:96px;height:96px;border-radius:24px;display:grid;place-items:center;font-size:44px}.svc .ic img{width:88%;height:88%;object-fit:contain;transition:transform .3s}.svc a:hover .ic img{transform:scale(1.12) rotate(-4deg)}
.svc b{font:900 20px Nunito,sans-serif}.svc p{margin:0;color:var(--mut);font-size:14px}.svc .pr{margin-top:auto;font-weight:800}
.steps3{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;counter-reset:s}
.st{background:#fff;border:1px solid var(--line);border-radius:24px;padding:24px;position:relative}
.st:before{counter-increment:s;content:counter(s);position:absolute;top:18px;right:20px;font:900 54px Nunito,sans-serif;color:#eef1fb}
.st .ic{font-size:46px;height:96px;display:flex;align-items:center}.st .ic img{height:96px}
.st b{font:900 20px Nunito,sans-serif;display:block;margin:8px 0 4px}.st p{margin:0;color:var(--mut)}
.game{display:grid;grid-template-columns:1.2fr 1fr;gap:34px;align-items:center}
.gview{position:relative;border-radius:26px;overflow:hidden;aspect-ratio:16/9;background:#e9d4a6 center/cover;box-shadow:0 30px 60px -30px rgba(20,33,61,.6)}
.gview img{position:absolute;bottom:6%;height:62%}.gview .ra{left:4%}.gview .rb{right:4%;transform:scaleX(-1)}
.gview .rope{position:absolute;left:0;right:0;bottom:36%;height:8px;background:repeating-linear-gradient(115deg,#e2c08f 0 5px,#b58a57 5px 8px);box-shadow:0 4px 5px rgba(0,0,0,.25)}
.gview .tm{position:absolute;top:5%;left:50%;transform:translateX(-50%);background:#fff7d6;border:3px solid var(--yel);border-radius:14px;padding:4px 14px;font:900 20px Nunito,sans-serif}
.glist{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}.glist span{background:#fff;border:1px solid var(--line);border-radius:30px;padding:7px 13px;font-weight:700;font-size:14px}
.price{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px}
.price>div{background:#fff;border:1px solid var(--line);border-radius:22px;padding:20px;text-align:center}.price b{display:block;font:900 26px Nunito,sans-serif;margin:6px 0}.price img.pi{height:64px}
.faq{max-width:780px;margin:0 auto}.faq details{background:#fff;border:1px solid var(--line);border-radius:18px;padding:16px 20px;margin-bottom:10px}
.faq summary{font-weight:800;cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:10px}.faq summary:after{content:"+";font-size:22px;color:var(--acc)}
.faq details[open] summary:after{content:"–"}.faq p{color:var(--mut);margin:10px 0 0}
.band{background:linear-gradient(120deg,var(--acc),var(--acc2) 55%,var(--pink));color:#fff;border-radius:30px;padding:clamp(26px,5vw,52px);display:flex;gap:20px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.band h2{color:#fff;text-align:left;margin:0}.band .owl{height:150px;margin:-60px 0 -30px;filter:drop-shadow(0 16px 20px rgba(0,0,0,.25));animation:float 5s ease-in-out infinite}.band .btn{background:#fff;color:var(--acc);box-shadow:none}
.feat{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}.feat div{background:#fff;border:1px solid var(--line);border-radius:22px;padding:20px}
.feat b{display:block;font:900 18px Nunito,sans-serif;margin:8px 0 4px}.feat span{font-size:32px}.feat p{margin:0;color:var(--mut);font-size:15px}
.rv{opacity:0;transform:translateY(24px);transition:opacity .7s,transform .7s}.rv.on{opacity:1;transform:none}
@media(max-width:900px){.hgrid,.game{grid-template-columns:1fr}.stats{grid-template-columns:repeat(2,1fr)}.steps3{grid-template-columns:1fr}.sec{padding:46px 0}}
`;
const REVEAL = `<script>(()=>{const o=new IntersectionObserver(e=>e.forEach(x=>{if(x.isIntersecting){x.target.classList.add('on');o.unobserve(x.target)}}),{threshold:.12});document.querySelectorAll('.rv').forEach(el=>o.observe(el))})()</script>`;

// Vaqtincha bosh sahifa grafikasi (3D rasm kelguncha)
const HERO_FALLBACK = `<div class="stage3d">
<div class="slide"><i style="height:9%;width:62%;background:#14213d"></i><i style="height:5%;width:82%;background:#dfe5f5"></i><div class="bars"><i style="height:45%;background:#3a5bff"></i><i style="height:75%;background:#7c4dff"></i><i style="height:58%;background:#ff4d8d"></i><i style="height:92%;background:#ff8a00"></i><i style="height:68%;background:#12b76a"></i></div></div>
<div class="fl3" style="width:24%;aspect-ratio:1;top:2%;left:0;--r:-8deg;animation-delay:-1s"><b>🎓</b></div>
<div class="fl3" style="width:22%;aspect-ratio:1;top:0;right:4%;--r:10deg;animation-delay:-2.5s"><b>🏆</b></div>
<div class="fl3" style="width:22%;aspect-ratio:1;bottom:2%;left:6%;--r:6deg;animation-delay:-3.5s"><b>📚</b></div>
<div class="fl3" style="width:24%;aspect-ratio:1;bottom:0;right:0;--r:-6deg;animation-delay:-.5s"><b>🎮</b></div></div>`;

const svcCard = (slug, env) => { const s = SERVICES[slug], k = KINDS[s.kind];
  return `<a href="/${slug}" class="rv"><span class="ic" style="background:${s.bg}">${art("ic-" + slug, k.label, s.icon)}</span><b>${esc(k.label)}</b><p>${esc(s.lead)}</p><span class="pr" style="color:${s.color}">Batafsil →</span></a>`; };

const faqHtml = list => `<div class="faq">${list.map(([q, a]) => `<details class="rv"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</div>`;
const faqLd = list => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: list.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }).replace(/</g, "\\u003c")}</script>`;

const GENERAL_FAQ = [
  ["EdCore nima?", "O'qituvchilar va talabalar uchun AI platforma: mavzuni yozasiz — prezentatsiya, mustaqil ish, referat, kurs ishi yoki sinf o'yini tayyor bo'ladi."],
  ["Telegram kerakmi?", "Yo'q. Saytga Google hisobingiz bilan kirasiz. Telegram botimiz ham bor — Telegram orqali kirsangiz, balans va ishlaringiz bitta bo'ladi."],
  ["Qanday to'layman?", "Haftalik, oylik yoki yillik obuna olasiz: Click, Payme yoki kartaga o'tkazma orqali. Har bir tayyor material obunadagi limitdan bittaga kamayadi; tayyorlanmasa — kamaymaydi."],
  ["Tayyor fayllar qayerda saqlanadi?", "«Kabinet → Hujjatlarim» bo'limida. Ularni istalgan vaqtda qayta yuklab olasiz, xohlasangiz katalogda ulashasiz."],
];

const gameView = `<div class="gview" style="background-image:url(/art/arqon/bg.jpg)"><div class="rope"></div><img class="ra" src="/art/arqon/blue-2.webp" alt="Ko'k jamoa arqon tortmoqda" loading="lazy"><img class="rb" src="/art/arqon/red-1.webp" alt="Qizil jamoa" loading="lazy"><span class="tm">2:59</span></div>`;

// ---------------- Bosh sahifa ----------------
export async function homePage(env, me) {
  const st = await stats(env);
  const top = (await env.DB.prepare("SELECT w.id, w.kind, w.title, w.views, u.display_name FROM works w JOIN users u ON u.id = w.user_id WHERE w.vis = 'public' ORDER BY w.views DESC, w.id DESC LIMIT 6").all()).results;
  const games = Object.values(GAMES).map(g => `<span>${g.icon} ${esc(g.label)}</span>`).join("");
  const minPkg = Math.min(...packages(env).filter(p => p.som).map(p => p.som));
  const body = `<style>${CREATOR_CSS}${HOME_CSS}</style>
<section class="hero"><div class="wrap hgrid"><div><span class="badge">✨ O'qituvchi va talabalar uchun AI</span>
<h1>Mavzuni yozing — <em>dars materiali tayyor</em></h1>
<p class="l">Prezentatsiya, mustaqil ish, referat, kurs ishi va animatsiyali sinf o'yinlarini bir necha daqiqada tayyorlang.</p>
<div class="cta"><a class="btn" href="#yarat">✨ Bepul boshlash</a><a class="btn alt" href="/oyinlar">🎮 O'yinlarni ko'rish</a></div>
<div class="trust"><span>⚡ 1–3 daqiqada</span><span>🇺🇿 O'zbek tilida</span><span>📄 PPTX va Word</span></div></div>
<div>${art("hero", "EdCore — o'qituvchi va o'quvchilar", HERO_FALLBACK, "stage3d")}</div></div></section>
<div class="wrap"><div class="stats rv">${st.works >= 1000 ? `<div class="stat"><b>${round(st.works)}</b><span>yaratilgan material</span></div><div class="stat"><b>${round(st.users)}</b><span>foydalanuvchi</span></div>` : `<div class="stat"><b>1–3</b><span>daqiqada tayyor</span></div><div class="stat"><b>4</b><span>tilda: o'zbek, кирилл, rus, ingliz</span></div>`}
<div class="stat"><b>${Object.keys(GAMES).length}</b><span>xil sinf o'yini</span></div><div class="stat"><b>11</b><span>dizayn uslubi</span></div></div></div>

<section class="sec" id="yarat"><div class="wrap"><h2><img src="/art/site/owl.webp" alt="" style="height:64px;vertical-align:middle;margin-right:8px" loading="lazy">Hoziroq sinab ko'ring</h2><p class="sub">Xizmatni tanlang, mavzuni yozing — qolganini AI bajaradi.${me ? "" : " Ro'yxatdan o'tganlarga sovg'a balans beriladi."}</p>
<div style="max-width:860px;margin:0 auto">${creatorHtml(meta(env), me)}</div></div></section>

<section class="sec tint"><div class="wrap"><h2>Nimalar yaratish mumkin</h2><p class="sub">Har bir xizmat o'qituvchi va talabaning real talablari asosida qurilgan.</p>
<div class="svc">${Object.keys(SERVICES).map(s => svcCard(s, env)).join("")}</div></div></section>

<section class="sec"><div class="wrap"><h2>Qanday ishlaydi</h2><p class="sub">Uch qadam — va material qo'lingizda.</p><div class="steps3">
<div class="st rv"><div class="ic">${art("step-1", "Mavzuni yozing", "✍️")}</div><b>Mavzuni yozing</b><p>Xizmatni tanlang, mavzu va tilni kiriting. Kerak bo'lsa slayd soni yoki hajmni belgilang.</p></div>
<div class="st rv"><div class="ic">${art("step-2", "AI tayyorlaydi", "🤖")}</div><b>AI tayyorlaydi</b><p>Reja, matn, rasm, diagramma va savollar avtomatik tuziladi. Jarayon sahifada ko'rinadi.</p></div>
<div class="st rv"><div class="ic">${art("step-3", "Yuklab oling", "⬇️")}</div><b>Yuklab oling</b><p>PPTX yoki Word faylni yuklab oling, tahrirlang va darsda ishlating.</p></div></div></div></section>

<section class="sec tint"><div class="wrap game"><div class="rv">${gameView}</div><div class="rv"><span class="badge">🎮 Elektron doska uchun</span>
<h2 style="text-align:left;margin-top:14px">Darsni o'yinga aylantiring</h2><p class="mut" style="font-size:17px">Arqon tortishda 3D qahramonlar haqiqatdek tortishadi, musiqa va effektlar sinfni jonlantiradi. O'quvchilar telefondan ham qatnashadi.</p>
<div class="glist">${games}</div><a class="btn" href="/oyinlar">O'yin yaratish →</a></div></div></section>

${top.length ? `<section class="sec"><div class="wrap"><h2>O'qituvchilar ulashgan materiallar</h2><p class="sub">Katalogdagi ommabop o'yin va prezentatsiyalar — ko'rish va o'ynash bepul.</p>
<div class="grid">${top.map(w => `<a class="card rv" href="/w/${w.id}"><span class="k">${KINDS[w.kind]?.icon || "📄"} ${esc(KINDS[w.kind]?.label || w.kind)}</span><span class="t">${esc(w.title)}</span><span class="m">${esc(w.display_name || "Muallif")} · 👁 ${w.views || 0}</span></a>`).join("")}</div>
<p style="text-align:center;margin-top:20px"><a class="btn alt" href="/katalog">Barcha materiallar →</a></p></div></section>` : ""}

<section class="sec tint"><div class="wrap"><h2>Obuna narxlari</h2><p class="sub">Bitta obuna — barcha xizmatlar: prezentatsiya, mustaqil ish, referat, kurs ishi va sinf o'yinlari.</p>
<div class="price"><div class="rv"><span class="mut" style="font-weight:800;font-size:18px">Bepul akkaunt</span><b style="color:#16a34a">0 so'm</b><p style="font-weight:800;margin:4px 0">1 ta material</p><p class="mut" style="font-size:14px;margin:0">Google orqali kirgach, darhol</p><a class="btn alt" style="margin-top:12px" href="/kirish?next=/yaratish">Boshlash</a></div>${packages(env).filter(p => p.items).map((p, i) => `<div class="rv" style="${i === 1 ? "border:2px solid var(--acc);box-shadow:0 24px 48px -26px rgba(58,91,255,.6)" : ""}">${i === 1 ? `<span class="badge" style="margin-bottom:6px">⭐ Eng qulay</span><br>` : ""}<span class="mut" style="font-weight:800;font-size:18px">${esc(p.name)}</span><b style="color:var(--acc)">${som(p.som)}</b><p style="font-weight:800;margin:4px 0">${p.items} ta material</p><p class="mut" style="font-size:14px;margin:0">${p.days} kun · 1 ta ≈ ${som(Math.round(p.som / p.items))}</p><a class="btn ${i === 1 ? "" : "alt"}" style="margin-top:12px" href="/kabinet?t=balans">Tanlash</a></div>`).join("")}</div></div></section>

<section class="sec"><div class="wrap"><h2>Ko'p beriladigan savollar</h2><p class="sub"> </p>${faqHtml(GENERAL_FAQ)}</div></section>
<section class="sec" style="padding-top:0"><div class="wrap"><div class="band rv"><img class="owl" src="/art/site/owl.webp" alt="EdCore boyo'g'lisi" loading="lazy"><h2 style="flex:1">Ertangi darsingiz uchun material — hozir</h2><a class="btn" href="#yarat">✨ Boshlash</a></div></div></section>${REVEAL}`;
  return page("EdCore", body, { me, user: !!me, full: true, canonical: "/",
    fullTitle: "EdCore — prezentatsiya, mustaqil ish, kurs ishi va sinf o'yinlari AI bilan",
    desc: "Mavzuni yozing — AI prezentatsiya, mustaqil ish, referat, kurs ishi va animatsiyali sinf o'yinlarini bir necha daqiqada tayyorlaydi. O'zbek tilida, PPTX va Word formatida.",
    head: faqLd(GENERAL_FAQ) + `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: "EdCore", url: "https://edcore.uz/" })}</script>` });
}

// ---------------- Xizmat sahifasi ----------------
export async function servicePage(env, me, slug) {
  const s = SERVICES[slug]; if (!s) return null;
  const k = KINDS[s.kind];
  const others = Object.keys(SERVICES).filter(x => x !== slug);
  const extra = slug === "oyinlar" ? `<section class="sec"><div class="wrap game"><div class="rv">${gameView}</div><div class="rv"><h2 style="text-align:left">${Object.keys(GAMES).length} xil o'yin</h2>
<div class="feat" style="grid-template-columns:1fr">${Object.values(GAMES).slice(0, 8).map(g => `<div style="padding:14px 16px"><b style="margin:0">${g.icon} ${esc(g.label)}</b><p>${esc(g.about || "")}</p></div>`).join("")}</div></div></div></section>` : "";
  const body = `<style>${CREATOR_CSS}${HOME_CSS}</style>
<section class="hero"><div class="wrap hgrid"><div><span class="badge" style="color:${s.color}">${s.icon} ${esc(k.label)}</span><h1>${esc(s.h1)}</h1><p class="l">${esc(s.lead)}</p>
<div class="cta"><a class="btn" href="#yarat">✨ Bepul sinab ko'ring</a></div><div class="trust"><span>⚡ Bir necha daqiqada</span><span>🇺🇿 O'zbek, rus, ingliz</span></div></div>
<div class="rv on">${art("ic-" + slug, k.label, `<div class="stage3d"><div class="fl3" style="inset:14%;border-radius:40px;background:${s.bg}"><b style="font-size:clamp(90px,14vw,170px)">${s.icon}</b></div></div>`, "stage3d")}</div></div></section>
<section class="sec" id="yarat" style="padding-top:20px"><div class="wrap"><div style="max-width:860px;margin:0 auto">${creatorHtml(meta(env), me, { kind: s.kind })}</div></div></section>
<section class="sec tint"><div class="wrap"><h2>Imkoniyatlar</h2><p class="sub"> </p><div class="feat">${s.feats.map(([i, t, d]) => `<div class="rv"><span>${i}</span><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join("")}</div></div></section>
${extra}
<section class="sec"><div class="wrap"><h2>Savol-javob</h2><p class="sub"> </p>${faqHtml(s.faq)}</div></section>
<section class="sec tint"><div class="wrap"><h2>Boshqa xizmatlar</h2><p class="sub"> </p><div class="svc">${others.map(x => svcCard(x, env)).join("")}</div></div></section>${REVEAL}`;
  return page(s.h1, body, { me, user: !!me, full: true, canonical: `/${slug}`, fullTitle: s.title, desc: s.desc,
    head: faqLd(s.faq) + `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "Service", name: s.h1, provider: { "@type": "Organization", name: "EdCore", url: "https://edcore.uz/" }, areaServed: "UZ", description: s.desc, offers: { "@type": "Offer", price: 0, priceCurrency: "UZS", description: "1 ta material bepul, keyin obuna" } }).replace(/</g, "\\u003c")}</script>` });
}

// ---------------- SEO fayllari ----------------
export async function seoFile(env, p) {
  if (p === "/robots.txt") return new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /kabinet\nDisallow: /auth/\nDisallow: /play/\n\nSitemap: https://edcore.uz/sitemap.xml\n`, { headers: { "content-type": "text/plain; charset=utf-8" } });
  if (p === "/sitemap.xml") {
    const pub = (await env.DB.prepare("SELECT id, pub_at FROM works WHERE vis = 'public' ORDER BY id DESC LIMIT 2000").all()).results;
    const urls = ["/", ...Object.keys(SERVICES).map(s => "/" + s), "/katalog", "/maxfiylik", "/shartlar"].map(u => `<url><loc>https://edcore.uz${u}</loc></url>`)
      .concat(pub.map(w => `<url><loc>https://edcore.uz/w/${w.id}</loc>${w.pub_at ? `<lastmod>${String(w.pub_at).slice(0, 10)}</lastmod>` : ""}</url>`));
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
  }
  return null;
}
