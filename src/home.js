import { CATALOG } from "./catalog.js";
// EdCore: bosh sahifa va xizmat sahifalari (SEO uchun alohida manzillar), sitemap.xml va robots.txt.
// Uslub: yorqin, o'yinqaroq. 3D rasmlar public/art/site/ ichida — tayyor bo'lganlari ART ro'yxatiga qo'shiladi,
// qolganlari uchun vaqtincha CSS/emoji grafika ko'rsatiladi.
import { latestNews, approvedReviews } from "./admin.js";
import { avHtml, previewHtml, PREVIEW_CSS, thumbJob } from "./library.js";
import { page, esc, hubTabs } from "./library.js";
import { KINDS, costOf, packages, som } from "./db.js";
import { meta } from "./miniapp.js";
import { creatorHtml, CREATOR_CSS } from "./webcreate.js";
import { cardImg, GAMES } from "./game.js";

// Tayyor 3D rasmlar (public/art/site/<nom>.webp). Rasm qo'shilganda nomini shu yerga yozamiz.
const ART = new Set(["hero", "owl", "step-1", "step-2", "step-3", "ic-prezentatsiya", "ic-mustaqil-ish", "ic-referat", "ic-kurs-ishi", "ic-oyinlar"]);
const art = (name, alt, fallback, cls = "") => ART.has(name)
  ? `<img class="${cls}" src="/art/site/${name}.webp" alt="${esc(alt)}" loading="lazy" decoding="async">`
  : fallback;

// ---------------- Xizmatlar (har biri o'z sahifasi bilan) ----------------
export const SERVICES = {
  prezentatsiya: { kind: "pres", icon: "📊", color: "#3a5bff", bg: "#eaf0ff", h1: "EdCore bilan prezentatsiya yaratish",
    title: "Prezentatsiya yaratish — o'qituvchilar uchun, 2 daqiqada | EdCore",
    desc: "Mavzuni yozing — EdCore reja, ta'rif, infografika, xarita va test savollari bilan tayyor PowerPoint prezentatsiya tayyorlaydi. 11 xil dizayn, o'zbek, rus va ingliz tillarida.",
    lead: "Mavzuni yozing — reja, matn, rasm, diagramma, xarita va test savollari bilan tayyor PowerPoint fayl oling.",
    feats: [["🧭", "Mavzuga mos reja", "Har bir slayd bitta fikrni ochadi: ta'rif, asosiy qism, misollar va xulosa."], ["📈", "Infografika va diagrammalar", "Jadval, taqqoslash, vaqt chizig'i, xarita va mind-map avtomatik chiziladi."],
      ["🖼", "Mos rasmlar", "Tarixiy shaxslar portretlari, buyumlar va tushuntiruvchi rasmlar bazasidan."], ["🧠", "Interfaol metodlar", "Venn diagrammasi, SWOT tahlil va oxirida test savollari."],
      ["🎨", "11 xil dizayn", "Muzey, Tarixiy, Zamonaviy, Ilmiy, DK Ensiklopediya va boshqalar."], ["✏️", "Tahrirlanadigan PPTX", "PowerPoint, Google Slides yoki WPS'da ochib o'zgartirasiz."]],
    faq: [["Prezentatsiya qancha vaqtda tayyor bo'ladi?", "Odatda 1–3 daqiqa. Jarayon sahifada foizlarda ko'rinib turadi."], ["Qaysi tillarda yaratish mumkin?", "O'zbek (lotin va kirill), rus va ingliz tillarida."],
      ["Faylni o'zgartirsa bo'ladimi?", "Ha, tayyor fayl oddiy PPTX — PowerPoint, Google Slides yoki WPS'da istalgan joyini tahrirlaysiz."], ["Slaydlar sonini tanlasa bo'ladimi?", "Ha: 18, 20, 25 yoki 30 slayd."]] },
  "mustaqil-ish": { kind: "mustaqil", icon: "📝", color: "#12b76a", bg: "#e7f8ef", h1: "Mustaqil ish tayyorlash",
    title: "Mustaqil ish generator — tez va oson tayyorlash | EdCore",
    desc: "Titul varaq, reja, kirish, asosiy qism, xulosa va foydalanilgan adabiyotlar ro'yxati bilan tayyor mustaqil ish (Word). Hajmini o'zingiz tanlaysiz.",
    lead: "Titul varaq, reja, kirish, asosiy qism, xulosa va adabiyotlar ro'yxati bilan tayyor Word fayl.",
    feats: [["🧾", "Titul varaq", "Muassasa, fan, guruh va ismingiz bilan to'g'ri rasmiylashtirilgan."], ["🗂", "Reja va boblar", "Mavzu mantiqiy qismlarga bo'linadi, har biri batafsil ochiladi."],
      ["📏", "Hajmni tanlash", "Qisqa, o'rtacha yoki katta hajm — kerakli varaq soniga moslab."], ["📚", "Adabiyotlar ro'yxati", "Ish oxirida foydalanilgan manbalar ro'yxati."]],
    faq: [["Fayl qaysi formatda bo'ladi?", "Word (DOCX) — istalgancha tahrirlash mumkin."], ["Titul varaqqa ma'lumotlarim yoziladimi?", "Ha, ism, guruh, muassasa va fan nomini bir marta kiritsangiz, keyingi ishlarda ham ishlatiladi."]] },
  referat: { kind: "referat", icon: "📄", color: "#ff8a00", bg: "#fff3e3", h1: "Referat tayyorlash",
    title: "Referat generator — EdCore bilan tez va sifatli referat",
    desc: "Har qanday mavzuda reja, kirish, asosiy qism va xulosadan iborat referat (Word). Titul varaq va adabiyotlar ro'yxati bilan.",
    lead: "Reja, kirish, asosiy qism, xulosa, titul varaq va adabiyotlar ro'yxati bilan tayyor referat.",
    feats: [["🧭", "Aniq tuzilma", "Kirish, reja bo'yicha boblar, xulosa — talablarga mos."], ["🧾", "Titul varaq", "Avtomatik to'ldiriladi."], ["📚", "Manbalar", "Foydalanilgan adabiyotlar ro'yxati qo'shiladi."]],
    faq: [["Referat necha betlik bo'ladi?", "Hajmini o'zingiz tanlaysiz: qisqa, o'rtacha yoki katta."]] },
  "kurs-ishi": { kind: "kurs", icon: "📚", color: "#7c4dff", bg: "#f1ebff", h1: "Kurs ishi yozish",
    title: "Kurs ishi yozish — generator: boblar, mundarija, manbalar | EdCore",
    desc: "Kirish, boblar va paragraflar, xulosa, mundarija va foydalanilgan adabiyotlar ro'yxati bilan to'liq kurs ishi (Word).",
    lead: "Mundarija, kirish, boblar va paragraflar, xulosa hamda adabiyotlar ro'yxati bilan to'liq kurs ishi.",
    feats: [["📑", "Mundarija", "Boblar va paragraflar bilan avtomatik mundarija."], ["🔬", "Ilmiy uslub", "Kirishda dolzarblik, maqsad va vazifalar; har bobda xulosa."],
      ["📏", "Hajm", "Standart yoki kengaytirilgan hajm."], ["📚", "Adabiyotlar", "Manbalar ro'yxati bilan."]],
    faq: [["Kurs ishi qancha vaqtda tayyor bo'ladi?", "Hajmga qarab 3–6 daqiqa."], ["Kurs ishini tahrirlasa bo'ladimi?", "Ha, Word faylda istalgan joyini o'zgartirasiz."]] },
  oyinlar: { kind: "oyin", icon: "🎮", color: "#ff4d8d", bg: "#ffe9f1", h1: "Sinf uchun interaktiv o'yinlar",
    title: "Sinf o'yini yaratish — elektron doska uchun interaktiv o'yinlar | EdCore",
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
const SAMPLE_GAMES = [["kim", "#fff3d6"], ["bellashuv", "#ffe9f1"], ["charx", "#eaf0ff"], ["poyga", "#fff0e0"], ["arqon", "#e7f8ef"], ["sirli", "#f1ebff"], ["krossvord", "#e6f6ff"], ["moslash", "#fdeaea"]];
const CANVA_CSS = `
.sp{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:16px}.sp div{background:#fff;border:1px solid var(--line);border-radius:18px;padding:14px;text-align:center}.sp b{display:block;font:900 clamp(22px,3vw,30px) Nunito,sans-serif;background:linear-gradient(100deg,#3a5bff,#7c4dff);-webkit-background-clip:text;background-clip:text;color:transparent}.sp small{color:var(--mut);font-weight:700}
.smp{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.sg{background:#fff;border:1px solid var(--line);border-radius:20px;padding:16px;text-decoration:none;color:var(--ink);display:flex;flex-direction:column;gap:6px;transition:transform .2s,box-shadow .2s}.sg:hover{transform:translateY(-5px);box-shadow:0 22px 40px -28px rgba(20,33,61,.6)}
.si{width:60px;height:60px;border-radius:18px;display:grid;place-items:center;font-size:32px}.sci{width:100%;aspect-ratio:1;object-fit:cover;border-radius:14px;margin-bottom:4px;box-shadow:0 10px 22px -16px rgba(20,30,70,.6)}.sg b{font:900 17px Nunito,sans-serif}.sg small{color:var(--mut);font-size:13px;line-height:1.35;flex:1}.sg em{font-style:normal;font-weight:800;color:var(--acc);font-size:14px}
.rvw{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.rc{background:#fff;border:1px solid var(--line);border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:10px}.rc .st{color:#ffb800;letter-spacing:2px}.rc .st span{color:#e3e7ef}.rc p{margin:0;flex:1;color:#2c3754}
.rc .ra{display:flex;gap:10px;align-items:center}.rc .avi{width:40px;height:40px;border-radius:13px;font-size:18px}.rc .ra b{display:block;font-size:14.5px}.rc .ra small{color:var(--mut);font-size:12.5px}
@media(max-width:900px){.smp{grid-template-columns:repeat(2,1fr)}.rvw{grid-template-columns:1fr}.sp{grid-template-columns:repeat(2,1fr)}}
.h2o{position:relative;margin:22px 0 0;border-radius:34px;padding:clamp(24px,4vw,46px);background:linear-gradient(115deg,#f3f0ff 0,#e8edff 45%,#dfe7ff 100%);display:grid;grid-template-columns:1fr 1.05fr;gap:24px;align-items:center;overflow:hidden;box-shadow:0 30px 60px -40px rgba(58,91,255,.55)}
.h2o:before{content:"";position:absolute;width:480px;height:480px;border-radius:50%;background:radial-gradient(#c9b8ff,transparent 70%);right:-120px;top:-160px;opacity:.7}
.h2o h1{font-size:clamp(30px,4.1vw,50px);line-height:1.05;margin:14px 0;letter-spacing:-1px}.h2o h1 span{display:block;color:#2f54ff;white-space:nowrap}
.h2o h1 em{font-style:normal;display:block;background:linear-gradient(100deg,#3a2bd8,#7c4dff);-webkit-background-clip:text;background-clip:text;color:transparent}
.h2o p.l{font-size:18px;color:#3b4766;max-width:500px}.h2o .free{font-size:14px;color:#5b6684;margin:4px 0 0}
.btn.yel{background:linear-gradient(180deg,#ffd34d,#ffb800);color:#1b2240;box-shadow:0 10px 22px -10px rgba(255,170,0,.8)}.btn.wht{background:#fff;color:#2f54ff;border:2px solid #dfe5ff;box-shadow:none}
.hr{position:relative;min-height:340px}.hr img.hi{display:block;width:78%;margin:0 auto;filter:drop-shadow(0 30px 30px rgba(40,30,120,.25));animation:float 6s ease-in-out infinite}
.fc{position:absolute;z-index:2;display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.92);backdrop-filter:blur(6px);border-radius:16px;padding:8px 12px;text-decoration:none;color:var(--ink);box-shadow:0 18px 34px -18px rgba(30,40,110,.55);animation:float 6s ease-in-out infinite;transition:transform .2s}
.fc img{width:40px;height:40px;object-fit:contain}.fc b{font:800 14px Nunito,sans-serif}.fc:hover{transform:scale(1.06)}
.nws{display:flex;align-items:center;gap:12px;margin:16px 0 0;background:#fff;border:1.5px solid #ffe08a;border-radius:18px;padding:12px 16px;text-decoration:none;color:var(--ink);box-shadow:0 14px 30px -24px rgba(255,170,0,.8)}.nws span{font-size:26px}.nws b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.nws em{font-style:normal;font-weight:800;color:#b37400;white-space:nowrap;font-size:14px}
.cv .two{display:grid;grid-template-columns:1fr 1.15fr;gap:18px;margin-bottom:18px}
.cv .two>*{min-width:0}.dth{min-width:0}.pnl{background:#fff;border:1px solid var(--line);border-radius:26px;padding:20px;box-shadow:0 18px 40px -34px rgba(20,33,61,.5)}
.pnl h3{margin:0 0 14px;font:900 22px Nunito,sans-serif;color:#2f54ff;display:flex;justify-content:space-between;align-items:center;gap:10px}.pnl h3 a{font-size:14px;color:var(--mut);text-decoration:none}
.adv{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}.adv div{display:flex;align-items:center;gap:12px;border:1px solid var(--line);border-radius:16px;padding:12px}
.adv span{width:48px;height:48px;flex:none;border-radius:14px;display:grid;place-items:center;font-size:26px}.adv b{font-size:14px;line-height:1.25}
.svc5{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}.svc5 a{border:1px solid var(--line);border-radius:16px;padding:12px 8px;text-decoration:none;color:var(--ink);display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;transition:transform .2s,box-shadow .2s}
.svc5 a:hover{transform:translateY(-4px);box-shadow:0 18px 30px -22px rgba(20,33,61,.6)}.svc5 .ic{width:62px;height:62px;border-radius:18px;display:grid;place-items:center;font-size:30px}.svc5 .ic img{width:90%;height:90%;object-fit:contain}
.svc5 b{font-size:13px;line-height:1.2}.svc5 small{font-weight:800;font-size:12px}
.how{background:linear-gradient(120deg,#5b5cff,#7c4dff 60%,#9b5cff);border:0}.how h3{color:#fff}
.hw{display:flex;align-items:center;gap:8px}.hw>span{color:#fff;font-size:22px;opacity:.8}.hw div{flex:1;position:relative;background:#fff;border-radius:16px;padding:12px;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
.hw img{height:56px}.how{display:flex;flex-direction:column}.hwx{flex:1;display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-top:12px}.hwx p{color:#eef0ff;margin:0;font-size:15px;max-width:60%}.hwx img{height:110px;margin-bottom:-20px;filter:drop-shadow(0 10px 14px rgba(0,0,0,.25))}.hw i{position:absolute;top:8px;left:10px;width:24px;height:24px;border-radius:50%;background:#eef1ff;color:#3a5bff;font:900 13px/24px Nunito,sans-serif;font-style:normal}.hw b{font-size:13px}
.gtl{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.gt{border:1px solid var(--line);border-radius:16px;padding:10px 6px;text-align:center;text-decoration:none;color:var(--ink);display:flex;flex-direction:column;align-items:center;gap:4px;transition:transform .2s}
.gt:hover{transform:translateY(-4px) rotate(-2deg)}.gt span{font-size:34px;filter:drop-shadow(0 6px 6px rgba(0,0,0,.18))}.gt small{font-weight:700;font-size:12px;line-height:1.2}
.ths{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.dth i{display:grid;width:100%;height:clamp(64px,7vw,96px);place-items:center;aspect-ratio:16/10;border-radius:14px;box-shadow:0 12px 22px -16px rgba(0,0,0,.6)}.dth em{font:900 26px Nunito,sans-serif;font-style:normal}
.dth small{display:block;text-align:center;font-weight:700;margin-top:6px}
.pl4{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.pc{position:relative;border:1px solid var(--line);border-radius:18px;padding:16px 12px;text-decoration:none;color:var(--ink);display:flex;flex-direction:column;gap:2px;transition:transform .2s}
.pc:hover{transform:translateY(-4px)}.pc small{font-weight:800}.pc b{font:900 clamp(16px,1.45vw,21px) Nunito,sans-serif;color:#2f54ff;margin:6px 0;white-space:nowrap}.pc span{font-size:13px;color:var(--mut)}
.pc.best{border:2px solid #ffc53d;background:#fffbea}.pc em{position:absolute;top:-12px;left:50%;transform:translateX(-50%);background:#ffc53d;color:#1b2240;font:800 12px Nunito,sans-serif;font-style:normal;padding:3px 12px;border-radius:20px;white-space:nowrap}
.pinc{list-style:none;padding:0;margin:16px 0;display:grid;gap:6px;color:#3b4766;font-size:15px}.faq4{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;align-items:start}.faq4 details{background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px 18px}
.faq4 summary{font-weight:800;cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:10px}.faq4 summary:after{content:"⌄";color:var(--acc)}.faq4 p{color:var(--mut);margin:10px 0 0}
.owlb{display:flex;justify-content:flex-end;align-items:center;gap:6px;margin-top:20px}.owlb img{height:120px;animation:float 5s ease-in-out infinite}
.owlb span{order:-1;background:#fff;border:2px solid #bcd0ff;border-radius:22px 22px 4px 22px;padding:12px 18px;font:800 16px Nunito,sans-serif;color:#2f54ff}
@media(max-width:980px){.h2o,.cv .two{grid-template-columns:1fr}.hr{min-height:300px}.svc5{grid-template-columns:repeat(3,1fr)}}
@media(max-width:600px){.adv{grid-template-columns:1fr}.gtl{grid-template-columns:repeat(3,1fr)}.pl4{grid-template-columns:repeat(2,1fr)}.faq4{grid-template-columns:1fr}.fc b{display:none}.fc{padding:6px}.hw{flex-direction:column}.hw div{width:100%}.h2o h1 span{white-space:normal}.hw>span{transform:rotate(90deg)}.svc5{grid-template-columns:repeat(2,1fr)}}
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
  ["EdCore nima?", "O'qituvchilar va talabalar uchun platforma: mavzuni yozasiz — prezentatsiya, mustaqil ish, referat, kurs ishi yoki sinf o'yini tayyor bo'ladi."],
  ["Telegram kerakmi?", "Yo'q. Saytga Google hisobingiz bilan kirasiz. Telegram botimiz ham bor — Telegram orqali kirsangiz, balans va ishlaringiz bitta bo'ladi."],
  ["Qanday to'layman?", "Haftalik, oylik yoki yillik obuna olasiz: Click, Payme yoki kartaga o'tkazma orqali. Har bir tayyor material obunadagi limitdan bittaga kamayadi; tayyorlanmasa — kamaymaydi."],
  ["Tayyor fayllar qayerda saqlanadi?", "«Kabinet → Hujjatlarim» bo'limida. Ularni istalgan vaqtda qayta yuklab olasiz, xohlasangiz katalogda ulashasiz."],
  ["Bepul sinab ko'rsa bo'ladimi?", "Ha. Saytga Google orqali kirgan har bir yangi foydalanuvchiga 1 ta material bepul beriladi."],
  ["Qanday formatda olaman?", "Prezentatsiya — PowerPoint (PPTX), mustaqil ish, referat va kurs ishi — Word (DOCX), o'yinlar — brauzerda ochiladigan interaktiv sahifa. Hammasini tahrirlash mumkin."],
  ["Ma'lumotlarim xavfsizmi?", "Telefon, email va Telegram ma'lumotlaringiz hech kimga ko'rsatilmaydi. Ishlaringiz standart holatda maxfiy — faqat o'zingiz «ommaviy» qilsangiz, boshqalar uning shablonini ko'radi."],
  ["Material sifatsiz chiqsa nima qilaman?", "Kabinetdan tahrirlashni so'rashingiz yoki mavzuni aniqroq yozib qayta yaratishingiz mumkin. Material tayyorlanmasa, limit kamaymaydi. Muammo bo'lsa — «Aloqa» sahifasi orqali yozing."],
  ["To'lov xavfsizmi?", "Click va Payme orqali to'lov ularning rasmiy sahifasida amalga oshadi — karta ma'lumotlaringiz bizga kelmaydi. Kartaga o'tkazmada chekni admin tekshiradi."],
  ["Qo'llab-quvvatlash bilan qanday bog'lanaman?", "«Aloqa» sahifasidagi forma yoki Telegram bot orqali yozing — javob odatda bir kun ichida beriladi."],
];

const gameView = `<div class="gview" style="background-image:url(/art/arqon/bg.jpg)"><div class="rope"></div><img class="ra" src="/art/arqon/blue-2.webp" alt="Ko'k jamoa arqon tortmoqda" loading="lazy"><img class="rb" src="/art/arqon/red-1.webp" alt="Qizil jamoa" loading="lazy"><span class="tm">2:59</span></div>`;

// ---------------- Ommaviy materiallar va o'yinlar bloklari (EduBaza uslubida) ----------------
const KCOL = { pres: ["#3a5bff", "#8fb0ff"], oyin: ["#ff4d8d", "#ffb36b"], test: ["#12b76a", "#7be0b0"], dars: ["#ff8a00", "#ffd36b"], tarqatma: ["#7c4dff", "#c3a8ff"], mustaqil: ["#0ea5e9", "#7dd3fc"], referat: ["#f97316", "#fdba74"], kurs: ["#6d28d9", "#a78bfa"] };
const GART = { // o'yin kartochkasidagi rasm: mavjud 3D rasmlar, qolganiga katta belgi
  arqon: `<img class="bgi" src="/art/arqon/bg.jpg" alt=""><img class="fg l" src="/art/arqon/blue-2.webp" alt=""><img class="fg r" src="/art/arqon/red-1.webp" alt="">`,
  sirli: `<img class="bgi" src="/art/games/studio.jpg" alt=""><img class="fg c" src="/art/games/quti.webp" alt="">`,
  poyga: `<img class="bgi" src="/art/games/desert.jpg" alt=""><img class="fg c" src="/art/games/tuya-1.webp" alt="">`,
  kim: `<img class="bgi" src="/art/games/arena.jpg" alt=""><img class="fg c" src="/art/games/boy-salom.webp" alt="">`,
};
const EB_CSS = `.eb{background:#fff;border:1px solid var(--line);border-radius:28px;padding:26px 22px 18px;margin:14px 0;text-align:center}
.eb .pill{display:inline-flex;align-items:center;gap:6px;border-radius:30px;padding:5px 12px;font-size:12.5px;font-weight:800}
.eb h2{margin:12px 0 6px;font-size:clamp(21px,2.6vw,30px)}.eb .es{color:var(--mut);margin:0 auto 18px;max-width:620px;font-size:15px}
.ebm{display:grid;grid-auto-flow:column;grid-template-rows:repeat(2,auto);grid-auto-columns:minmax(200px,1fr);gap:12px;overflow-x:auto;padding:2px 2px 10px;scrollbar-width:thin;text-align:left}
.ebm a{text-decoration:none;color:var(--ink);display:grid;gap:6px}.ebm .th{position:relative;aspect-ratio:16/10;border-radius:14px;overflow:hidden;display:grid;place-items:center;box-shadow:0 10px 22px -16px rgba(20,30,70,.6);transition:transform .15s}.ebm a:hover .th{transform:translateY(-3px)}
.ebm .th em{position:absolute;inset:auto 10px 8px 10px;font:900 13px/1.25 Nunito,sans-serif;color:#fff;text-shadow:0 1px 6px rgba(0,0,0,.35);font-style:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ebm .th i{font-style:normal;font-size:38px;margin-bottom:22px;filter:drop-shadow(0 6px 10px rgba(0,0,0,.25))}.ebm .th s{position:absolute;top:8px;left:8px;text-decoration:none;background:rgba(255,255,255,.92);border-radius:20px;padding:2px 8px;font-size:11px;font-weight:800;color:#1b2240}
.ebm .th u{position:absolute;top:8px;right:8px;text-decoration:none;background:rgba(15,20,40,.55);color:#fff;border-radius:20px;padding:2px 7px;font-size:11px}.ebm .th.im{background:#eef1f8}.ebm .th.im img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.ebm .tt{font-size:13px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.ebm small{color:var(--mut);font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ebf{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;border-top:1px solid var(--line);margin-top:8px;padding-top:14px}.ebf ul{list-style:none;margin:0;padding:0;display:flex;gap:16px;flex-wrap:wrap;font-size:13px;font-weight:700;color:#3b4766}.ebf li::before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:#12b76a;margin-right:6px}
.ebf a{border:1px solid var(--line);border-radius:12px;padding:8px 14px;font-weight:800;font-size:13.5px;text-decoration:none;color:var(--ink);background:#fff}.ebf a:hover{background:#f3f6ff}
.ebn{display:inline-flex;align-items:center;gap:8px;background:#fff7e6;border:1px solid #ffe1a6;color:#7a4a00;border-radius:14px;padding:8px 14px;font-size:13.5px;font-weight:700;margin:0 0 14px}
.ebg{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;text-align:left}.ebg a{text-decoration:none;color:var(--ink);display:grid;gap:8px;align-content:start}
.ebg .gi{position:relative;aspect-ratio:1;border-radius:18px;overflow:hidden;background:linear-gradient(160deg,#eaf1ff,#d6e3ff);display:grid;place-items:center;transition:transform .15s}.ebg a:hover .gi{transform:translateY(-3px)}
.ebg .gi .bgi{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.ebg .gi .fg{position:absolute;bottom:4%;height:72%;object-fit:contain;filter:drop-shadow(0 8px 10px rgba(0,0,0,.25))}.ebg .fg.l{left:2%}.ebg .fg.r{right:2%}.ebg .fg.c{left:50%;transform:translateX(-50%)}
.ebg .gi b{font-size:clamp(46px,6vw,64px);filter:drop-shadow(0 10px 14px rgba(40,60,140,.3))}.ebg .gn{display:flex;align-items:center;gap:7px;font-weight:800;font-size:14px}.ebg .gn span{width:24px;height:24px;border-radius:8px;display:grid;place-items:center;font-size:14px;flex:none}
.ebg small{color:var(--mut);font-size:12px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.ebl{display:inline-block;margin-top:16px;border:1px solid var(--line);border-radius:12px;padding:8px 16px;font-weight:800;font-size:13.5px;text-decoration:none;color:var(--ink)}
@media(max-width:760px){.ebg{grid-template-columns:repeat(2,1fr)}.ebg a:nth-child(n+7){display:none}.eb{padding:20px 14px 14px;border-radius:22px}.ebm{grid-auto-columns:158px}.ebm .th u{display:none}.ebm .th i{display:none}.ebm .th s{font-size:10px}}`;
const GAME_BG = ["#eaf1ff", "#ffeef4", "#e9f9f0", "#fff4e0", "#f1ebff"];
// Bosh sahifa vitrinasi: prezentatsiya yuzlari ikki qatorda sekin suzib turadi (birinchi soniyalarda ko'zga tashlanadi)
export function showcase(list, inPanel = false) {
  if (list.length < 4) return "";
  const half = Math.ceil(list.length / 2), rows = [list.slice(0, half), list.slice(half)].filter(r => r.length);
  const item = (w, i, eager) => `<a href="/w/${w.id}" title="${esc(w.title)}" style="animation-delay:-${(i * 0.7) % 4}s"><img src="/w/${w.id}/thumb.jpg" alt="${esc(w.title)}" width="320" height="180" ${eager && i < 4 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} decoding="async"></a>`;
  return `<style>.shw{overflow:hidden;padding:14px 0 10px;-webkit-mask:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}
.shw .rw{display:flex;gap:12px;width:max-content;animation:shwm 60s linear infinite;margin-bottom:12px}.shw .rw.b{animation-direction:reverse;animation-duration:70s}.shw:hover .rw{animation-play-state:paused}
.shw a{flex:none;display:block;border-radius:12px;overflow:hidden;box-shadow:0 12px 24px -14px rgba(20,30,70,.55);background:#e9edf8;animation:shwf 4s ease-in-out infinite;transition:box-shadow .2s}
.shw a:nth-child(3n+1){animation-duration:4.6s}.shw a:nth-child(3n+2){animation-duration:3.8s}.shw a:hover{box-shadow:0 22px 36px -16px rgba(20,30,70,.6)}
@keyframes shwf{0%,100%{transform:translateY(0) rotate(-.6deg)}50%{transform:translateY(-9px) rotate(.6deg)}}.shw img{display:block;width:min(46vw,300px);height:auto;aspect-ratio:16/9;object-fit:cover}
.shwh{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:4px 0 8px}.shwh b{font:900 clamp(16px,2vw,20px) Nunito,sans-serif}.shwh a{color:var(--acc);font-weight:800;font-size:14px;text-decoration:none;white-space:nowrap}
@keyframes shwm{to{transform:translateX(-50%)}}@media(prefers-reduced-motion:reduce){.shw .rw,.shw a{animation:none}}</style>
<section style="padding:${inPanel ? "14px 0 0" : "4px 0 6px"}"><div class="${inPanel ? "" : "wrap "}shwh"><b>📊 O'qituvchilar tayyorlagan darslar</b><a href="/katalog">Hammasi →</a></div>
<div class="shw">${rows.map((r, ri) => `<div class="rw${ri ? " b" : ""}">${[...r, ...r].map((w, i) => item(w, i, ri === 0)).join("")}</div>`).join("")}</div></section>`;
}

function ebSections(top, me, env) {
  if (me && env?.ADMIN_ID && String(me.id) === String(env.ADMIN_ID)) me = { ...me, admin: true };
  const go = h => me ? h : `/kirish?next=${encodeURIComponent(h)}`;
  // Ommaviy materiallar endi tepadagi vitrinada; bu yerda faqat rasmi yo'q prezentatsiyalar uchun rasm yasash qoladi
  const mats = me ? thumbJob(top, me.admin ? 10 : 2) : "";
  const ids = ["arqon", "kim", "sirli", "poyga", "test", "charx", "gaptuz", "boshjoy", "bellashuv", "moslash"].filter(id => GAMES[id]);
  const games = `<div class="eb rv"><span class="pill" style="background:#fff1e6;color:#e8590c">🎮 ${Object.keys(GAMES).length} ta interaktiv o'yin</span>
<h2>Darsni ta'limiy o'yinlar bilan jonlantiring</h2><p class="es">O'quvchilar o'yin orqali o'rganadi — elektron doskada yoki telefondan, sinfda yoki uyda.</p>
<div class="ebg">${ids.map((id, i) => `<a href="/play/sample/${id}" target="_blank" rel="noopener"><span class="gi"${cardImg(id) || GART[id] ? "" : ` style="background:linear-gradient(160deg,${GAME_BG[i % 5]},#fff)"`}>${cardImg(id) ? `<img class="bgi" src="${cardImg(id)}" alt="${esc(GAMES[id].label)}" loading="lazy">` : GART[id] || `<b>${GAMES[id].icon}</b>`}</span><span class="gn"><span style="background:${GAME_BG[i % 5]}">${GAMES[id].icon}</span>${esc(GAMES[id].label.replace(/\?$/, ""))}</span><small>${esc(GAMES[id].about || "Interaktiv sinf o'yini")}</small></a>`).join("")}</div>
<a class="ebl" href="/oyinlar">Barcha o'yinlar →</a> <a class="ebl" href="/matematika">🧮 Matematik o'yinlar →</a></div>`;
  return `<div class="wrap">${mats}${games}</div>`;
}

// ---------------- Bosh sahifa ----------------
export async function homePage(env, me) {
  // Vitrina: admin tanlaganlari (⭐), bo'lmasa — rasmi bor eng ko'p ko'rilganlar
  const shw = (await env.DB.prepare("SELECT w.id, w.title FROM works w JOIN work_thumbs t ON t.work_id = w.id WHERE w.vis = 'public' ORDER BY COALESCE(w.featured, 0) DESC, w.views DESC, w.id DESC LIMIT 14").all().catch(() => ({ results: [] }))).results || [];
  // Statistika (foydalanuvchilar soni va h.k.) hozircha bosh sahifada ko'rsatilmaydi
  const top = (await env.DB.prepare("SELECT w.id, w.kind, w.title, w.views, w.file_name, (SELECT 1 FROM work_thumbs t WHERE t.work_id = w.id) AS th, u.display_name, u.akey, u.avatar_v, u.cred FROM works w JOIN users u ON u.id = w.user_id WHERE w.vis = 'public' ORDER BY (SELECT 1 FROM work_thumbs t WHERE t.work_id = w.id) DESC, w.views DESC, w.id DESC LIMIT 10").all()).results;
  const games = Object.values(GAMES).map(g => `<span>${g.icon} ${esc(g.label)}</span>`).join("");
  const minPkg = Math.min(...packages(env).filter(p => p.som).map(p => p.som));
  const news = await latestNews(env, 1), revs = await approvedReviews(env, 6);
  let ready = []; try { ready = ((await env.DB.prepare("SELECT b.cat, b.title, b.cover, (SELECT COUNT(*) FROM tb_topics t WHERE t.book_id = b.id) AS n FROM tb_books b WHERE b.ready = 1 AND b.cat IS NOT NULL ORDER BY CAST(b.sinf AS INTEGER), b.id").all()).results || []).filter(b => b.n > 0).slice(0, 12); } catch {}
  const M = meta(env), hx = c => (String(c).startsWith("#") ? "" : "#") + c;
  const themes = (M.themes || []).slice(0, 6).map(t => `<div class="dth"><i style="background:linear-gradient(135deg,${hx(t.c[0])} 0 45%,${hx(t.c[1])} 45% 62%,${hx(t.c[2])} 62%)"><em style="color:${hx(t.c[2])}">Aa</em></i><small>${esc(t.l)}</small></div>`).join("");
  const plans = packages(env).filter(p => p.items);
  const floatEm = (em, label, href, pos, d) => `<a class="fc" href="${href}" style="${pos};animation-delay:${d}s"><span style="font-size:30px;line-height:1">${em}</span><b>${label}</b></a>`;
  const floatCard = (slug, label, pos, d) => `<a class="fc" href="/${slug}" style="${pos};animation-delay:${d}s">${art("ic-" + slug, label, SERVICES[slug].icon)}<b>${label}</b></a>`;
  const body = `<style>${CREATOR_CSS}${HOME_CSS}${CANVA_CSS}${EB_CSS}
.grd{background:#fff;border:1px solid var(--line);border-radius:24px;padding:18px 20px}.gh{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:12px}.gh h2{margin:0;text-align:left;font-size:clamp(20px,2.4vw,26px)}.gh a{color:var(--acc);font-weight:800;text-decoration:none;font-size:14px;white-space:nowrap}
.gch{display:grid;grid-template-columns:repeat(11,1fr);gap:8px}.gch a{text-decoration:none;color:var(--ink);background:#f3f6ff;border-radius:16px;padding:12px 4px;display:grid;place-items:center;gap:0;transition:transform .15s,background .15s}.gch a:hover{background:#e2e9ff;transform:translateY(-2px)}.gch b{font:900 24px Nunito,sans-serif;line-height:1}.gch small{color:var(--mut);font-size:11.5px;font-weight:700}
.hq{max-width:520px;margin:4px 0 16px}.hq form{display:flex;gap:6px;background:#fff;border:2px solid #fff;border-radius:16px;padding:5px;box-shadow:0 14px 30px -18px rgba(20,30,90,.55)}.hq form:focus-within{border-color:var(--acc)}.hq input{flex:1;min-width:0;border:0;outline:0;font:600 15.5px Inter,sans-serif;padding:8px 10px;background:none}.hq button{border:0;background:var(--acc);color:#fff;font-weight:800;border-radius:12px;padding:0 16px;cursor:pointer}
.gsub{margin:16px 0 8px;font-weight:800;font-size:14.5px}.rdy{display:flex;gap:10px;overflow-x:auto;padding-bottom:6px;scrollbar-width:thin}.rdy a{flex:none;width:132px;text-decoration:none;color:var(--ink);display:grid;gap:4px}.rdy img,.rdy span{width:100%;aspect-ratio:.72;object-fit:cover;border-radius:8px;box-shadow:0 10px 20px -14px rgba(0,0,0,.6);background:#eef1f8;display:grid;place-items:center;font-size:40px}.rdy b{font-size:13px;line-height:1.25}.rdy small{color:#12855a;font-weight:700;font-size:12px}
@media(max-width:760px){.h2o .hr{display:none}.gch{grid-template-columns:repeat(6,1fr)}.gch a{padding:10px 2px}.gch b{font-size:20px}}</style>
<div class="wrap"><section class="h2o"><div class="hl"><span class="badge">📚 1–11-sinf darsliklari asosida</span>
<h1><span>Darslikdan mavzuni tanlang —</span><em>dars materiali tayyor</em></h1>
<p class="l">Dars prezentatsiyasi, sinf o'yini, dars ishlanmasi va test — aynan darslikdagi mavzu matni asosida, bir necha daqiqada.</p>
<div class="hq" data-qs><form action="/qidiruv" role="search"><input name="q" placeholder="🔎 Mavzu, darslik yoki o'yinni qidiring…" autocomplete="off" enterkeyhint="search" aria-label="Qidiruv"><button>Qidirish</button></form></div>
<div class="cta"><a class="btn yel" href="/darsliklar">📚 Darslikni tanlash</a><a class="btn wht" href="${me ? "/yaratish" : "/kirish?next=/yaratish"}">🎁 Bepul boshlash</a></div>
<p class="free">🎁 Ro'yxatdan o'tganlarga <b>1 ta material bepul</b></p></div>
<div class="hr">${art("hero", "EdCore — o'qituvchi va o'quvchilar", HERO_FALLBACK, "hi")}
${floatCard("prezentatsiya", "Prezentatsiya", "left:-2%;top:8%", 0)}${floatEm("📋", "Dars ishlanmasi", "/darsliklar", "left:0;bottom:10%", -2)}
${floatEm("📚", "1–11-sinf darsliklari", "/darsliklar", "right:2%;top:2%", -1)}${floatEm("🧪", "Test", "/toplamlar", "right:-3%;top:34%", -3)}${floatCard("oyinlar", "Sinf o'yinlari", "right:0;bottom:6%", -4)}</div></section></div>

${showcase(shw)}
<section class="sec" style="padding:8px 0 4px"><div class="wrap"><div class="grd rv"><div class="gh"><h2>Sinfingizni tanlang</h2><a href="/darsliklar">Barcha darsliklar →</a></div>
<div class="gch">${Array.from({ length: 11 }, (_, i) => i + 1).map(n => `<a href="/darsliklar?sinf=${n}"><b>${n}</b><small>sinf</small></a>`).join("")}</div>
${ready.length ? `<p class="gsub">📑 Darsliklar mavzulari orqali o'z ishingizni yarating:</p><div class="rdy">${ready.map(b => `<a href="/darslik/k/${b.cat}">${b.cover ? `<img src="${b.cover}" alt="" loading="lazy">` : `<span>📘</span>`}<b>${esc(CATALOG[b.cat] ? `${CATALOG[b.cat][0]}-sinf ${CATALOG[b.cat][1]}` : b.title)}</b><small>${b.n} ta mavzu</small></a>`).join("")}</div>` : ""}</div></div></section>
${news.length ? `<div class="wrap"><a class="nws" href="/yangiliklar/${news[0].id}"><span>${esc(news[0].emoji || "📢")}</span><b>${esc(news[0].title)}</b><em>Yangilik →</em></a></div>` : ""}
${ebSections(top, me, env)}
<section class="sec cv"><div class="wrap"><div class="two">
<div class="pnl rv"><h3>Afzalliklar</h3><div class="adv">
<div><span style="background:#fff4d6">⚡</span><b>Bir necha daqiqada</b></div><div><span style="background:#e6f0ff">🌐</span><b>3 tilda: o'zbek, rus, ingliz</b></div>
<div><span style="background:#ffe9e2">📄</span><b>Word va PowerPoint fayl</b></div><div><span style="background:#ece6ff">🖥</span><b>Elektron doska uchun o'yinlar</b></div></div></div>
<div class="pnl rv"><h3>Barcha xizmatlar</h3><div class="svc5">${Object.keys(SERVICES).map(sl => `<a href="/${sl}"><span class="ic" style="background:${SERVICES[sl].bg}">${art("ic-" + sl, KINDS[SERVICES[sl].kind].label, SERVICES[sl].icon)}</span><b>${esc(sl === "oyinlar" ? "Sinf o'yinlari" : KINDS[SERVICES[sl].kind].label)}</b><small style="color:${SERVICES[sl].color}">Batafsil →</small></a>`).join("")}</div></div></div>

<div class="two" style="grid-template-columns:1fr">
<div class="pnl how rv"><h3>Qanday ishlaydi?</h3><div class="hw">
<div><i>1</i>${art("step-1", "", "✍️")}<b>Darslik va mavzuni tanlang</b></div><span>→</span><div><i>2</i>${art("step-2", "", "🎨")}<b>Material turini tanlang</b></div><span>→</span><div><i>3</i>${art("step-3", "", "⬇️")}<b>Faylni yuklab oling</b></div></div><div class="hwx"><p>⏱ Odatda 1–3 daqiqa. Jarayon sahifada foizlarda ko'rinib turadi, tayyor fayl «Kabinet»da saqlanadi.</p><img src="/art/site/owl.webp" alt="" loading="lazy"></div></div>
</div>

<div class="two">
<div class="pnl rv"><h3>Prezentatsiya dizayn uslublari</h3><div class="ths">${themes}</div></div>
<div class="pnl rv" id="narx"><h3>Obuna narxlari</h3><div class="pl4">
<a class="pc" href="${me ? "/yaratish" : "/kirish?next=/yaratish"}"><small>Bepul</small><b style="color:#16a34a">0 so'm</b><span>1 ta material</span></a>
${plans.map((p, i) => `<a class="pc${i === 1 ? " best" : ""}" href="/kabinet?t=balans">${i === 1 ? "<em>Eng qulay</em>" : ""}<small>${esc(p.name)}</small><b>${som(p.som)}</b><span>${p.items} ta material</span><span>${p.days} kun</span></a>`).join("")}</div>
<ul class="pinc"><li>✅ Bitta obuna — barcha xizmatlar va ${Object.keys(GAMES).length} xil o'yin</li><li>✅ Tahrirlash bepul, material tayyorlanmasa limit kamaymaydi</li><li>✅ Click, Payme yoki kartaga o'tkazma</li></ul>
<a class="btn" style="width:100%;justify-content:center" href="/kabinet?t=balans">📦 Obuna tanlash</a></div></div>
</div></section>

<section class="sec" style="padding-top:6px"><div class="wrap"><h2>👀 Namunalarni ko'ring</h2><p class="sub">Ro'yxatdan o'tmasdan o'yinlarni sinab o'ynang — elektron doskada qanday ko'rinishini oldindan biling.</p>
<div class="smp">${SAMPLE_GAMES.filter(([id]) => GAMES[id]).map(([id, bg]) => `<a class="sg rv" href="/play/sample/${id}" target="_blank" rel="noopener">${cardImg(id) ? `<img class="sci" src="${cardImg(id)}" alt="" loading="lazy">` : `<span class="si" style="background:${bg}">${GAMES[id].icon}</span>`}<b>${esc(GAMES[id].label.replace(/\?$/, ""))}</b><small>${esc(GAMES[id].about || "Interaktiv sinf o'yini")}</small><em>▶️ Sinab o'ynash</em></a>`).join("")}</div>
<p style="text-align:center;margin-top:18px"><a class="btn alt" href="/namunalar">Barcha namunalar →</a></p></div></section>
${revs.length ? `<section class="sec tint"><div class="wrap"><h2>💬 O'qituvchilar fikri</h2><p class="sub">EdCore'dan foydalanayotgan o'qituvchilarning haqiqiy sharhlari.</p><div class="rvw">${revs.map(r => `<div class="rc rv"><div class="st">${"★".repeat(r.rating)}<span>${"★".repeat(5 - r.rating)}</span></div><p>${esc(r.text)}</p><div class="ra">${avHtml(r)}<span><b>${esc(r.display_name || "Foydalanuvchi")}</b>${r.bio ? `<small>${esc(r.bio)}</small>` : ""}</span></div></div>`).join("")}</div></div></section>` : ""}
<section class="sec" id="yarat" style="padding-top:10px"><div class="wrap"><h2><img src="/art/site/owl.webp" alt="" style="height:64px;vertical-align:middle;margin-right:8px" loading="lazy">Hoziroq sinab ko'ring</h2><p class="sub">Xizmatni tanlang, mavzuni yozing — qolganini EdCore bajaradi.</p>
<div style="max-width:860px;margin:0 auto">${creatorHtml(M, me)}</div></div></section>

<section class="sec tint"><div class="wrap game"><div class="rv">${gameView}</div><div class="rv"><span class="badge">🎮 Elektron doska uchun</span>
<h2 style="text-align:left;margin-top:14px">Darsni o'yinga aylantiring</h2><p class="mut" style="font-size:17px">Arqon tortishda 3D qahramonlar haqiqatdek tortishadi, musiqa va effektlar sinfni jonlantiradi. O'quvchilar telefondan ham qatnashadi.</p>
<div class="glist">${games}</div><a class="btn" href="/oyinlar">O'yin yaratish →</a> <a class="btn alt" href="/toplamlar">📚 Savol to'plamlari</a></div></div></section>

<section class="sec tint"><div class="wrap"><h2 style="text-align:left;font-size:clamp(22px,2.6vw,30px)">Tez-tez beriladigan savollar</h2><div class="faq4">${GENERAL_FAQ.map(([q, a]) => `<details class="rv"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</div>
<div class="owlb rv"><img src="/art/site/owl.webp" alt="EdCore boyo'g'lisi" loading="lazy"><span>Yaxshiroq ta'lim uchun birga! 💙</span></div></div></section>${REVEAL}`;
  return page("EdCore", body, { me, user: !!me, full: true, canonical: "/",
    fullTitle: "EdCore — darslik asosida dars tayyorlash: prezentatsiya, sinf o'yinlari, test va dars ishlanmasi",
    desc: "Darslikdan mavzuni tanlang — Edcore shu mavzu bo'yicha prezentatsiya, sinf o'yini, test, tarqatma va dars ishlanmasini bir necha daqiqada tayyorlaydi. O'qituvchilar uchun, o'zbek tilida.",
    head: faqLd(GENERAL_FAQ) + `<script type="application/ld+json">${JSON.stringify([{ "@context": "https://schema.org", "@type": "WebSite", name: "Edcore", alternateName: "EdCore", url: "https://edcore.uz/" }, { "@context": "https://schema.org", "@type": "Organization", name: "Edcore", url: "https://edcore.uz/", logo: "https://edcore.uz/art/brand/mark-512.png" }])}</script>` });
}

// ---------------- Xizmat sahifasi ----------------
export async function servicePage(env, me, slug) {
  const s = SERVICES[slug]; if (!s) return null;
  const k = KINDS[s.kind];
  const others = Object.keys(SERVICES).filter(x => x !== slug);
  const extra = slug === "oyinlar" ? `<section class="sec"><div class="wrap game"><div class="rv">${gameView}</div><div class="rv"><h2 style="text-align:left">${Object.keys(GAMES).length} xil o'yin</h2>
<p class="mut" style="margin:0 0 6px">Har birini bosib, namunasini o'ynab ko'ring.</p><p style="margin-top:14px"><a class="btn alt" href="/toplamlar">📚 Tayyor savol to'plamlari bilan o'ynash</a> <a class="btn alt" href="/toplam/yangi">🧩 O'z to'plamimni yarataman</a></p></div></div></section>` : "";
  const allGames = slug === "oyinlar" ? `<section class="sec" style="padding-top:0"><div class="wrap"><div class="smp">${Object.entries(GAMES).map(([id, g]) => `<a class="sg" href="/play/sample/${id}" target="_blank" rel="noopener">${cardImg(id) ? `<img class="sci" src="${cardImg(id)}" alt="" loading="lazy">` : `<span class="si" style="background:#f1f4ff">${g.icon}</span>`}<b>${esc(g.label.replace(/\?$/, ""))}</b><small>${esc(g.about || "")}</small><em>▶️ Sinab o'ynash</em></a>`).join("")}<a class="sg" href="/matematika"><img class="sci" src="/art/games/card-mental.webp" alt="" loading="lazy"><b>🧮 Matematik o'yinlar</b><small>Mental arifmetika va misollar bilan arqon, poyga — savol yozmasdan</small><em>▶️ Ochish</em></a></div></div></section>` : "";
  const body = `<style>${CREATOR_CSS}${HOME_CSS}</style>${slug === "oyinlar" ? `<div class="wrap" style="padding-top:18px">${hubTabs("games", "/oyinlar")}</div>` : ""}
<section class="hero"><div class="wrap hgrid"><div><span class="badge" style="color:${s.color}">${s.icon} ${esc(k.label)}</span><h1>${esc(s.h1)}</h1><p class="l">${esc(s.lead)}</p>
<div class="cta"><a class="btn" href="#yarat">✨ Bepul sinab ko'ring</a></div><div class="trust"><span>⚡ Bir necha daqiqada</span><span>🇺🇿 O'zbek, rus, ingliz</span></div></div>
<div class="rv on">${art("ic-" + slug, k.label, `<div class="stage3d"><div class="fl3" style="inset:14%;border-radius:40px;background:${s.bg}"><b style="font-size:clamp(90px,14vw,170px)">${s.icon}</b></div></div>`, "stage3d")}</div></div></section>
<section class="sec" id="yarat" style="padding-top:20px"><div class="wrap"><div style="max-width:860px;margin:0 auto">${creatorHtml(meta(env), me, { kind: s.kind })}</div></div></section>
<section class="sec tint"><div class="wrap"><h2>Imkoniyatlar</h2><p class="sub"> </p><div class="feat">${s.feats.map(([i, t, d]) => `<div class="rv"><span>${i}</span><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join("")}</div></div></section>
${extra}${allGames}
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
    const news = await env.DB.prepare("SELECT id FROM news WHERE published = 1 ORDER BY id DESC LIMIT 200").all().then(r => r.results).catch(() => []);
    const authors = await env.DB.prepare("SELECT DISTINCT u.akey FROM users u JOIN works w ON w.user_id = u.id WHERE w.vis = 'public' AND u.akey IS NOT NULL AND u.display_name IS NOT NULL LIMIT 500").all().then(r => r.results).catch(() => []);
    const sets = await env.DB.prepare("SELECT id FROM qsets WHERE vis = 'public' ORDER BY id DESC LIMIT 2000").all().then(r => r.results).catch(() => []);
    const books = await env.DB.prepare("SELECT id FROM tb_books WHERE ready = 1").all().then(r => r.results).catch(() => []);
    const tops = await env.DB.prepare("SELECT t.id FROM tb_topics t JOIN tb_books b ON b.id = t.book_id WHERE b.ready = 1 LIMIT 5000").all().then(r => r.results).catch(() => []);
    const urls = ["/", ...Object.keys(SERVICES).map(s => "/" + s), "/darsliklar", ...Array.from({ length: 11 }, (_, i) => "/darsliklar?sinf=" + (i + 1)).map(u => u.replace("&", "&amp;")), ...CATALOG.map((_, i) => "/darslik/k/" + i), ...books.map(b => "/darslik/" + b.id), ...tops.map(t => "/mavzu/" + t.id), "/toplamlar", ...sets.map(x => "/toplam/" + x.id), "/katalog", "/namunalar", "/yangiliklar", "/aloqa", "/maxfiylik", "/shartlar", ...news.map(n => "/yangiliklar/" + n.id), ...authors.map(a => "/m/" + a.akey)].map(u => `<url><loc>https://edcore.uz${u}</loc></url>`)
      .concat(pub.map(w => `<url><loc>https://edcore.uz/w/${w.id}</loc>${w.pub_at ? `<lastmod>${String(w.pub_at).slice(0, 10)}</lastmod>` : ""}</url>`));
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
  }
  return null;
}

// ---------------- Namunalar sahifasi ----------------
const DEMO_PRES = { title: "Amir Temur davlati", slides: ["Amir Temur davlati", "Reja", "Temurning yoshligi", "Movarounnahrning birlashtirilishi", "Harbiy yurishlar", "Davlat boshqaruvi", "Temur tuzuklari", "Ilm-fan va madaniyat", "Me'moriy obidalar", "Xulosa", "Test savollari", "Foydalanilgan adabiyotlar"].map(t => ({ title: t })) };
const DEMO_DOC = { title: "Ekologik xavfsizlik", chapters: [{ title: "Ekologik xavfsizlik tushunchasi", sections: [{ title: "Asosiy tushuncha va tamoyillar" }, { title: "Tarixiy rivojlanishi" }] }, { title: "O'zbekistonda ekologik muammolar", sections: [{ title: "Orol dengizi fojiasi" }, { title: "Suv va havo ifloslanishi" }] }, { title: "Muammolarni hal etish yo'llari", sections: [{ title: "Davlat siyosati" }, { title: "Xalqaro hamkorlik" }] }] };
export async function samplesPage(env, me) {
  const pres = previewHtml({ data: JSON.stringify({ d: DEMO_PRES }), title: DEMO_PRES.title }), doc = previewHtml({ data: JSON.stringify({ d: DEMO_DOC }), title: DEMO_DOC.title });
  return page("Namunalar", `<style>${CANVA_CSS}${PREVIEW_CSS}.nm2{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media(max-width:900px){.nm2{grid-template-columns:1fr}}</style>
${hubTabs("lib", "/namunalar")}<h1>👀 Namunalar</h1><p class="mut" style="font-size:17px;max-width:700px">EdCore qanday materiallar tayyorlashini ko'ring. O'yinlarni ro'yxatdan o'tmasdan o'ynab ko'rishingiz mumkin.</p>
<h2 style="text-align:left;font-size:24px;margin-top:26px">🎮 Sinf o'yinlari — sinab o'ynang</h2><div class="smp">${Object.entries(GAMES).map(([id, g]) => `<a class="sg" href="/play/sample/${id}" target="_blank" rel="noopener">${cardImg(id) ? `<img class="sci" src="${cardImg(id)}" alt="" loading="lazy">` : `<span class="si" style="background:#f1f4ff">${g.icon}</span>`}<b>${esc(g.label.replace(/\?$/, ""))}</b><small>${esc(g.about || "Interaktiv sinf o'yini")}</small><em>▶️ Sinab o'ynash</em></a>`).join("")}</div>
<div class="nm2" style="margin-top:28px"><div><h2 style="text-align:left;font-size:22px">📊 Prezentatsiya namunasi</h2><p class="mut">«Amir Temur davlati» — 12 slayd: reja, asosiy qism, xarita, jadval, test savollari.</p><div class="pv">${pres}</div><a class="btn" href="/prezentatsiya">✨ Prezentatsiya yaratish</a></div>
<div><h2 style="text-align:left;font-size:22px">📝 Mustaqil ish namunasi</h2><p class="mut">«Ekologik xavfsizlik» — titul varaq, reja, 3 bob, xulosa va adabiyotlar.</p><div class="pv">${doc}</div><a class="btn" href="/mustaqil-ish">✨ Mustaqil ish yaratish</a></div></div>`,
    { me, desc: "EdCore namunalari: sinf o'yinlarini bepul sinab o'ynang, prezentatsiya va mustaqil ish tuzilishini ko'ring.", canonical: "https://edcore.uz/namunalar" });
}
