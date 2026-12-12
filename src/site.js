// EdCore sayti — botdan mustaqil: kirish (Google, telefon + SMS, Telegram), bosh sahifa, yaratish sahifasi,
import { searchPage } from "./search.js";
import { handleMath } from "./math.js";
// kabinet (hujjatlarim, balans va to'lov, profil).
// Maxfiylik: cookie'da faqat imzolangan foydalanuvchi raqami; sahifalarda Telegram ID/username ko'rsatilmaydi.
import { getUser, KINDS, packages, som, cardAmount, pkgName, planActive, planUntilText } from "./db.js";
import { page, esc, VIS, workUrl, authorKey, avHtml, ensureAvatars, ROLES, ORG_TYPES, REGIONS, credLine } from "./library.js";
import { meta } from "./miniapp.js";
import { creatorHtml, CREATOR_CSS } from "./webcreate.js";
import { homePage, servicePage, SERVICES, samplesPage, showcase } from "./home.js";
import { contactPage, ensureReviews } from "./admin.js";
import { mySets, setCard, SETS_CSS } from "./sets.js";
import { topicSource, topicLabel } from "./darslik.js";
import { autoPayOn, clickOn, paymeOn, createOrder, payLinks } from "./pay.js";
import { tg } from "./tg.js";
import { WEB_BASE, isWebId, googleOn, smsOn, googleUrl, googleUser, newState, normPhone, sendSmsCode, checkSmsCode, userForIdentity, ensureAuthSchema } from "./webauth.js";

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const hmacHex = async (key, s) => hex(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", typeof key === "string" ? enc.encode(key) : key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc.encode(s)));
const DAYS = 30;

// ---------------- Sessiya ----------------
export async function makeCookie(env, uid) {
  const exp = Math.floor(Date.now() / 1000) + DAYS * 86400, v = `${uid}.${exp}`;
  return `ec=${v}.${(await hmacHex(env.BOT_TOKEN, `sess:${v}`)).slice(0, 32)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}
// Telegram «from» ko'rinishida foydalanuvchi (miniapp API ham shuni kutadi) yoki null
export async function sessionFrom(env, request) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)ec=(-?\d+)\.(\d+)\.([0-9a-f]{32})/);
  if (!m || Number(m[2]) < Date.now() / 1000) return null;
  if ((await hmacHex(env.BOT_TOKEN, `sess:${m[1]}.${m[2]}`)).slice(0, 32) !== m[3]) return null;
  const u = await env.DB.prepare("SELECT id, name, username FROM users WHERE id = ?").bind(Number(m[1])).first();
  return u ? { id: u.id, first_name: u.name || "", username: u.username || undefined } : null;
}

// https://core.telegram.org/widgets/login#checking-authorization
async function verifyLogin(env, q) {
  const hash = q.get("hash"); if (!hash) return null;
  const dcs = [...q.entries()].filter(([k]) => k !== "hash" && k !== "next").sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  const key = await crypto.subtle.digest("SHA-256", enc.encode(env.BOT_TOKEN));
  if (await hmacHex(key, dcs) !== hash) return null;
  if (Date.now() / 1000 - Number(q.get("auth_date") || 0) > 86400) return null;
  return { id: Number(q.get("id")), first_name: q.get("first_name") || "", last_name: q.get("last_name") || undefined, username: q.get("username") || undefined };
}
const safeNext = n => (/^\/(?!\/)[a-z0-9/_\-?=&]*$/i.test(n || "") ? n : "/yaratish");
const redirect = (to, cookie) => new Response(null, { status: 303, headers: { location: to, ...(cookie ? { "set-cookie": cookie } : {}) } });

// ---------------- Yordamchilar ----------------
const meOf = async (env, from) => from ? await env.DB.prepare("SELECT id, name, display_name, credits, plan, plan_until, plan_left, akey, avatar_v, bio FROM users WHERE id = ?").bind(from.id).first() : null;
const fmt = n => som(Number(n || 0));
const jres = (o, status = 200, cookie) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", ...(cookie ? { "set-cookie": cookie } : {}) } });
const ipOf = r => r.headers.get("cf-connecting-ip") || "0";
// Kirgandan keyin: muallif ismi yo'q bo'lsa — profilga (bir marta)
async function afterLogin(env, uid, next) {
  const me = await env.DB.prepare("SELECT display_name, name FROM users WHERE id = ?").bind(uid).first();
  return me?.display_name ? next : `/kabinet?t=profil&next=${encodeURIComponent(next)}`;
}

const LOGIN_CSS = `.lg{max-width:460px;margin:26px auto}.lg .box{padding:26px}.opt{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;padding:13px;border-radius:12px;border:1.5px solid var(--line);background:#fff;font:inherit;font-weight:700;text-decoration:none;cursor:pointer;margin:10px 0}
.opt:hover{border-color:#b9c3d6}.opt.off{opacity:.55;cursor:default}.or{display:flex;align-items:center;gap:10px;color:var(--mut);font-size:13px;margin:16px 0}.or:before,.or:after{content:"";flex:1;height:1px;background:var(--line)}
.ph{display:flex;gap:8px}.ph span{padding:12px 12px;border:1.5px solid var(--line);border-radius:12px;background:#f8fafc;font-weight:700}`;

function loginPage(env, bot, next, err) {
  const g = googleOn(env);
  return page("Kirish", `<style>${LOGIN_CSS}</style><div class="lg"><div class="box" style="text-align:center"><h1>EdCore'ga kirish</h1>
<p class="mut">Bitta hisob — barcha qurilmalarda. Ishlaringiz va balansingiz saqlanadi.</p>${err ? `<p class="err">${esc(err)}</p>` : ""}
${g ? `<a class="opt" href="/auth/google?next=${encodeURIComponent(next)}"><svg width="20" height="20" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Google orqali kirish</a>`
  : `<div class="opt off">Google orqali kirish — tez orada</div>`}
${bot ? `<div class="or">yoki Telegram bilan</div><script async src="https://telegram.org/js/telegram-widget.js?22" data-telegram-login="${esc(bot)}" data-size="large" data-radius="12" data-auth-url="/auth/tg?next=${encodeURIComponent(next)}" data-request-access="write"></script>
<p class="mut" style="font-size:13px">Telegram botimizdan foydalansangiz, shu yo'l bilan kiring — balans va ishlar bitta bo'ladi.</p>` : ""}
<p class="mut" style="font-size:13px;margin-top:16px">Email va Telegram ma'lumotlaringiz saytda hech kimga ko'rsatilmaydi. <a href="/maxfiylik">Maxfiylik siyosati</a> · <a href="/shartlar">Shartlar</a></p></div></div>`, { user: true });
}

// ---------------- Marshrutlar ----------------
export async function handleSite(request, env, url) {
  const p = url.pathname;
  await ensureAuthSchema(env);
  const bot = async () => (await env.DB.prepare("SELECT v FROM kv WHERE k = 'bot:username'").first())?.v || "";

  if (p === "/aloqa") { const f = await sessionFrom(env, request); return contactPage(request, env, url, await meOf(env, f)); }
  if (p.startsWith("/matematika")) { const f = await sessionFrom(env, request); return handleMath(request, env, url, await meOf(env, f)); }
  if (p === "/qidiruv") { const f = await sessionFrom(env, request); return searchPage(request, env, url, await meOf(env, f)); }
  if (p === "/namunalar") { const f = await sessionFrom(env, request); return samplesPage(env, await meOf(env, f)); }
  if (p === "/kirish") {
    if (await sessionFrom(env, request)) return redirect(safeNext(url.searchParams.get("next")));
    return loginPage(env, await bot(), safeNext(url.searchParams.get("next")), url.searchParams.get("e") ? "Kirish tasdiqlanmadi, qayta urinib ko'ring." : "");
  }
  if (p === "/auth/tg") {
    const from = await verifyLogin(env, url.searchParams);
    if (!from?.id) return redirect("/kirish?e=1");
    const u = await getUser(env, from);
    if (u.blocked) return page("Kirish", `<div class="empty">⛔ Hisob bloklangan.</div>`);
    return redirect(await afterLogin(env, u.id, safeNext(url.searchParams.get("next"))), await makeCookie(env, u.id));
  }
  if (p === "/auth/google") {
    if (!googleOn(env)) return redirect("/kirish");
    const code = url.searchParams.get("code");
    if (!code) { // boshlash: holat (state) cookie'da, qaytishda solishtiriladi
      const state = newState(), next = safeNext(url.searchParams.get("next"));
      return new Response(null, { status: 303, headers: { location: googleUrl(env, url.origin, state),
        "set-cookie": `eg=${state}.${encodeURIComponent(next)}; Path=/auth; Max-Age=600; HttpOnly; Secure; SameSite=Lax` } });
    }
    const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)eg=([\w-]+)\.([^;]*)/);
    if (!m || m[1] !== url.searchParams.get("state")) return redirect("/kirish?e=1");
    const g = await googleUser(env, url.origin, code);
    if (!g) return redirect("/kirish?e=1");
    const uid = await userForIdentity(env, "google", g.sub, g.name);
    const blocked = (await env.DB.prepare("SELECT blocked FROM users WHERE id = ?").bind(uid).first())?.blocked;
    if (blocked) return page("Kirish", `<div class="empty">⛔ Hisob bloklangan.</div>`);
    return redirect(await afterLogin(env, uid, safeNext(decodeURIComponent(m[2] || ""))), await makeCookie(env, uid));
  }
  if (p === "/auth/sms/send" && request.method === "POST") {
    if (!smsOn(env)) return jres({ error: "SMS orqali kirish hali ulanmagan" });
    const b = await request.json().catch(() => ({})), phone = normPhone(b.phone);
    if (!phone) return jres({ error: "Telefon raqamni to'g'ri yozing: 90 123 45 67" });
    return jres(await sendSmsCode(env, phone, ipOf(request)));
  }
  if (p === "/auth/sms/check" && request.method === "POST") {
    const b = await request.json().catch(() => ({})), phone = normPhone(b.phone);
    if (!phone) return jres({ error: "Telefon raqam noto'g'ri" });
    const r = await checkSmsCode(env, phone, b.code);
    if (r.error) return jres(r);
    const uid = await userForIdentity(env, "phone", phone, "");
    const blocked = (await env.DB.prepare("SELECT blocked FROM users WHERE id = ?").bind(uid).first())?.blocked;
    if (blocked) return jres({ error: "⛔ Hisob bloklangan" });
    return jres({ ok: true, next: await afterLogin(env, uid, safeNext(b.next)) }, 200, await makeCookie(env, uid));
  }
  if (p === "/maxfiylik") return page("Maxfiylik siyosati", `<div class="box" style="max-width:820px"><h1>Maxfiylik siyosati</h1><p class="mut">EdCore (edcore.uz) · oxirgi yangilanish: 2026-yil 9-dekabr</p>
<h2>Qanday ma'lumot olamiz</h2><p>Kirish uchun: Google orqali kirsangiz — Google hisobingiz identifikatori va ismingiz; Telegram orqali kirsangiz — Telegram identifikatoringiz va ismingiz. Shuningdek, siz yozgan mavzular, yaratgan materiallaringiz, balans va to'lov tarixi saqlanadi.</p>
<h2>Nima uchun ishlatamiz</h2><p>Faqat hisobingizga kirish, materiallarni yaratish va saqlash, balans va to'lovlarni hisobga olish uchun. Ma'lumotlaringiz reklama uchun ishlatilmaydi va uchinchi shaxslarga sotilmaydi.</p>
<h2>Kimga ko'rinadi</h2><p>Emailingiz va Telegram ma'lumotlaringiz saytda hech kimga ko'rsatilmaydi. Siz «ommaviy» deb belgilagan materiallar katalogda siz kiritgan muallif ismi bilan ko'rinadi.</p>
<h2>Uchinchi tomon xizmatlari</h2><p>Kirish uchun Google va Telegram, matn tayyorlash uchun sun'iy intellekt xizmatlari, to'lov uchun Click va Payme ishlatiladi. Ularga faqat xizmat ko'rsatish uchun zarur ma'lumot uzatiladi.</p>
<h2>Ma'lumotni o'chirish</h2><p>Hisobingiz va ma'lumotlaringizni o'chirishni so'rash uchun Telegram botimiz orqali murojaat qiling. So'rov 30 kun ichida bajariladi.</p></div>`);
  if (p === "/shartlar") return page("Foydalanish shartlari", `<div class="box" style="max-width:820px"><h1>Foydalanish shartlari</h1><p class="mut">EdCore (edcore.uz) · oxirgi yangilanish: 2026-yil 9-dekabr</p>
<p>EdCore sun'iy intellekt yordamida o'quv materiallari (prezentatsiya, mustaqil ish, referat, kurs ishi, sinf o'yinlari) tayyorlaydi. Tayyor materiallarni tekshirib, o'z ishingizga moslab foydalanasiz — avtomatik tayyorlangan matnda xato bo'lishi mumkin.</p>
<p>Saytda haftalik, oylik va yillik obunalar mavjud; narxlari va limitlari saytda ko'rsatilgan. Har bir yangi akkauntga 1 ta material bepul beriladi. Material tayyorlanmasa, limit kamaymaydi.</p>
<p>Boshqa odamlarning mualliflik huquqini buzuvchi, qonunga zid yoki haqoratli materiallarni ommaviy qilish taqiqlanadi; bunday materiallar ogohlantirishsiz o'chiriladi.</p>
<p>Savollar bo'yicha Telegram botimiz orqali murojaat qiling.</p></div>`);
  if (p === "/chiqish") return redirect("/", "ec=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax");

  const from = await sessionFrom(env, request);
  const me = await meOf(env, from);

  if (p === "/yaratish") {
    const k = url.searchParams.get("k"), mzId = /^\d+(,\d+)*$/.test(url.searchParams.get("mavzu") || "") ? url.searchParams.get("mavzu") : "";
    const mz = mzId ? await topicSource(env, mzId) : null;
    return page("Yaratish", `<style>${CREATOR_CSS}</style>${mz ? `<p style="margin:0 0 6px"><a href="/mavzu/${String(mz.id).split(",")[0]}" style="color:var(--acc);text-decoration:none;font-weight:700">← Mavzuga qaytish</a></p><h1>Darsga material tayyorlash</h1>
<p class="mut">Material turi va sozlamalarni tanlang, so'ng «Yaratish»ni bosing. Tayyor fayl shu sahifada va «Kabinet → Hujjatlarim»da paydo bo'ladi.</p>` : `<h1>Yangi material yaratish</h1>
<p class="mut">Xizmatni tanlang, mavzuni yozing — EdCore tayyorlab beradi. Tayyor fayl shu sahifada va «Kabinet → Hujjatlarim»da paydo bo'ladi.</p>`}
${creatorHtml(meta(env), me, { kind: k, topic: (url.searchParams.get("topic") || "").slice(0, 200), mavzu: mz ? { id: mz.id, title: mz.title, label: topicLabel(mz) } : null })}`, { me, user: true });
  }

  // Eski manzillar
  if (p === "/mening") return redirect("/kabinet");
  if (p === "/profil") return redirect(`/kabinet?t=profil${url.searchParams.get("next") ? "&next=" + encodeURIComponent(url.searchParams.get("next")) : ""}`);

  if (p.startsWith("/kabinet")) {
    if (!from) return redirect(`/kirish?next=${encodeURIComponent("/kabinet" + (url.search || ""))}`);
    return kabinet(request, env, url, from, me);
  }

  if (p === "/" || p === "") return homePage(env, me);
  if (SERVICES[p.slice(1)]) return servicePage(env, me, p.slice(1));
  return null;
}


// ---------------- Kabinet qobig'i: yon panel (kompyuter) / yuqori karta + tugmalar (telefon) ----------------
const KB_NAV = [["panel", "🏠", "Bosh panel"], ["ishlar", "📁", "Materiallarim"], ["toplam", "🧩", "To'plamlarim"], ["balans", "📦", "Obuna"], ["profil", "👤", "Profil"]];
const initialOf = n => (String(n || "E").trim()[0] || "E").toUpperCase();
const planLine = me => planActive(me) ? (me.plan === "free" ? `🎁 Bepul · ${me.plan_left} ta material` : `📦 ${me.plan_left} ta · ${planUntilText(me)} gacha`) : "Obuna yo'q";
function planBox(me) {
  if (!planActive(me)) return `<div class="pb"><small>Obuna</small><b>Faol emas</b><p class="mut">Haftalik, oylik yoki yillik obuna tanlang.</p></div>`;
  const tot = { pw: 15, pm: 35, py: 350, free: 1 }[me.plan] || Math.max(me.plan_left, 1), pct = Math.max(4, Math.min(100, Math.round(me.plan_left / Math.max(tot, me.plan_left) * 100)));
  return `<div class="pb"><small>${me.plan === "free" ? "🎁 Bepul akkaunt" : "📦 Faol obuna"}</small><b>${me.plan_left} ta material</b><i><em style="width:${pct}%"></em></i><p class="mut">${me.plan === "free" ? "Bir martalik sovg'a" : `${planUntilText(me)} gacha amal qiladi`}</p></div>`;
}
const kbShell = (cur, me, name, body, admin) => `<style>${KB_CSS}</style><div class="kb"><aside><div class="uc">${avHtml(me, "av")}<div><b>${esc(name)}</b><small>${planLine(me)}</small></div></div>
<nav class="kn">${KB_NAV.map(([k, i, l]) => `<a class="${k === cur ? "on" : ""}" href="/kabinet?t=${k}"><span>${i}</span>${l}</a>`).join("")}${admin ? `<a href="/admin"><span>🛠</span>Admin panel</a>` : ""}<a class="new" href="/yaratish"><span>✨</span>Yangi material</a><a class="out" href="/chiqish"><span>↩</span>Chiqish</a></nav></aside>
<section class="kc"><h1>${esc((KB_NAV.find(x => x[0] === cur) || [, , "Kabinet"])[2])}</h1>${body}</section></div>`;
const KB_CSS = `.kb{display:grid;grid-template-columns:260px 1fr;gap:26px;align-items:start}
.kb aside{position:sticky;top:86px;background:#fff;border:1px solid var(--line);border-radius:24px;padding:16px;box-shadow:0 20px 40px -34px rgba(20,33,61,.5)}
.uc{display:flex;gap:12px;align-items:center;padding:6px 6px 16px;border-bottom:1px solid var(--line);margin-bottom:10px}.uc b{display:block;font:900 17px Nunito,sans-serif;line-height:1.2}.uc small{color:var(--mut);font-size:12.5px}
.av{flex:none;width:48px;height:48px;border-radius:16px;display:grid;place-items:center;color:#fff;font:900 22px Nunito,sans-serif;background:linear-gradient(135deg,var(--acc),var(--acc2) 60%,var(--pink));box-shadow:0 10px 20px -10px rgba(58,91,255,.8)}.av.big,.avi.big{width:84px;height:84px;border-radius:26px;font-size:36px}.avi.av{width:48px;height:48px;border-radius:16px;font-size:22px;box-shadow:0 10px 20px -10px rgba(58,91,255,.8)}
.avup{position:relative;cursor:pointer;flex:none}.avup span{position:absolute;right:-6px;bottom:-6px;width:32px;height:32px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 4px 12px rgba(0,0,0,.18);font-size:15px}
.avb{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.btn.gry{background:#eef1f6;color:var(--ink);box-shadow:none}
.pff{display:grid;gap:12px;margin-top:14px}.pff label{display:grid;gap:6px;font-weight:800}.pff input,.pff textarea{padding:12px 14px;border:1.5px solid var(--line);border-radius:12px;font:inherit;font-weight:500;resize:vertical}.pff input:focus,.pff textarea:focus{outline:none;border-color:var(--acc)}
.pub{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#f4f6ff;border-radius:14px;padding:10px 12px;margin-top:6px}.pub span{font-weight:800}.pub a{color:var(--acc);font-weight:700;word-break:break-all;flex:1}
.okm{background:#e7f8ef;color:#12855a;border-radius:12px;padding:8px 12px;font-weight:700;margin:0 0 12px}
.kn{display:grid;gap:4px}.kn a{display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:14px;text-decoration:none;font-weight:700;color:#3b4766}.kn a span{width:30px;height:30px;border-radius:10px;display:grid;place-items:center;background:#f1f4fb}
.kn a:hover{background:#f4f6ff}.kn a.on{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff}.kn a.on span{background:rgba(255,255,255,.2)}
.kn a.new{margin-top:8px;background:#fff7d6;color:#8a5a00}.kn a.new span{background:#ffe9a8}.kn a.out{color:#c0392b}.kn a.out span{background:#fdecea}
.kb>*{min-width:0}.kc{min-width:0}.kc>h1{margin-top:0}.kc .box{border-radius:22px}
.hello{display:flex;justify-content:space-between;align-items:center;gap:10px;background:linear-gradient(120deg,#5b5cff,#7c4dff 60%,#a35cff);color:#fff;border-radius:24px;padding:20px 24px;margin-bottom:16px;overflow:hidden}
.hello h2{margin:0;color:#fff;font-size:clamp(20px,3vw,28px)}.hello p{margin:4px 0 0;opacity:.9}.hello img{height:96px;margin:-10px -6px -26px 0;filter:drop-shadow(0 10px 14px rgba(0,0,0,.25))}
.sts{display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr;gap:12px}.sts .box{margin:0}.st{text-align:center;display:flex;flex-direction:column;justify-content:center}.st span{font-size:24px}.st b{font:900 28px Nunito,sans-serif}.st small{color:var(--mut);font-weight:600}
.pb small{font-weight:800;color:var(--mut)}.pb b{display:block;font:900 24px Nunito,sans-serif;margin:2px 0 8px}.pb i{display:block;height:10px;border-radius:10px;background:#eef1fb;overflow:hidden}.pb em{display:block;height:100%;border-radius:10px;background:linear-gradient(90deg,#ffc53d,#ff8a00)}.pb p{margin:8px 0 0;font-size:13px}
.kh{display:flex;justify-content:space-between;align-items:center;margin:24px 0 12px;font:900 19px Nunito,sans-serif}.kh a{font-size:14px;color:var(--acc);text-decoration:none}
.pro{border:1px solid var(--line);border-radius:16px;padding:12px 14px 14px;margin:6px 0 12px}.pro legend{font-weight:800;padding:0 6px}.pr2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.pr2>*{min-width:0}.pr2 label{display:grid;gap:4px;font-weight:700;font-size:13.5px}.pr2 select,.pr2 input{width:100%;padding:11px 12px;border:1.5px solid var(--line);border-radius:12px;font:inherit;background:#fff}.crd{color:#12855a}@media(max-width:760px){.pr2{grid-template-columns:1fr}}
.qk{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}.qk.qs{grid-template-columns:repeat(3,1fr);max-width:520px}.qk .qe{font-style:normal;font-size:38px;width:56px;height:56px;display:grid;place-items:center;background:#f3f6ff;border-radius:16px}
.dk{background:linear-gradient(135deg,#1f2d5c,#3a5bff);color:#fff;border-radius:22px;padding:18px;margin:14px 0 6px}.dkh{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.dkh h3{margin:0;color:#fff;font:900 20px Nunito,sans-serif}.dkh p{margin:4px 0 0;opacity:.85;font-size:14px}.dkh .btn{background:#fff;color:#1f2d5c;flex:none}
.dkg{display:grid;grid-template-columns:repeat(11,1fr);gap:6px;margin-top:14px}.dkg a{text-decoration:none;color:#fff;background:rgba(255,255,255,.14);border-radius:12px;padding:8px 2px;display:grid;place-items:center}.dkg a:hover{background:rgba(255,255,255,.26)}.dkg b{font:900 19px Nunito,sans-serif;line-height:1}.dkg small{font-size:10.5px;opacity:.8}
.dks{display:flex;gap:10px;overflow-x:auto;margin-top:14px;padding-bottom:4px;scrollbar-width:none}.dks a{flex:none;width:86px;text-decoration:none;color:#fff;display:grid;gap:4px}.dks img,.dks span{width:100%;aspect-ratio:.72;object-fit:cover;border-radius:6px;background:rgba(255,255,255,.15);display:grid;place-items:center;font-size:28px}.dks small{font-size:11px;line-height:1.25;opacity:.9}.qk a{background:#fff;border:1px solid var(--line);border-radius:18px;padding:14px 8px;display:flex;flex-direction:column;align-items:center;gap:6px;text-decoration:none;text-align:center;transition:transform .2s,box-shadow .2s}
.qk a:hover{transform:translateY(-4px);box-shadow:0 18px 30px -22px rgba(20,33,61,.6)}.qk img{width:56px;height:56px;object-fit:contain}.qk b{font-size:13px}
.flt{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px;margin-bottom:12px;scrollbar-width:none}.flt button{flex:none;border:1px solid var(--line);background:#fff;border-radius:30px;padding:8px 14px;font:700 14px Inter,sans-serif;cursor:pointer;color:#3b4766}.flt button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.wl{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}.wk{display:flex;gap:14px;background:#fff;border:1px solid var(--line);border-radius:20px;padding:14px;transition:box-shadow .2s}.wk:hover{box-shadow:0 18px 34px -26px rgba(20,33,61,.6)}
.wi{flex:none;width:52px;height:52px;border-radius:16px;display:grid;place-items:center;font-size:26px}.wb{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}.wb small{font-weight:800;font-size:12px}.wb b{font-size:15.5px;line-height:1.3;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.wb .mut{font-size:13px}
.wf{display:flex;gap:6px;margin-top:8px}.wf select{flex:1;min-width:0;padding:7px 8px;border-radius:10px;border:1px solid var(--line);background:#f8f9fd;font:600 13px Inter,sans-serif}.wf .btn{padding:7px 12px;font-size:13px}
.pgrid>*{min-width:0}.pgrid{display:grid;grid-template-columns:1.3fr 1fr;gap:16px;align-items:start}.pgrid .box{margin:0 0 14px}.pgrid h3{margin:18px 0 6px;font:900 18px Nunito,sans-serif}.side h3{margin-top:0}
.pfh{display:flex;gap:14px;align-items:center;padding-bottom:14px;border-bottom:1px solid var(--line)}.pfh b{display:block;font:900 22px Nunito,sans-serif}.tag{display:inline-block;background:#f1f4fb;border-radius:20px;padding:2px 10px;font-size:12.5px;font-weight:700;margin-top:4px}
.nmf{display:flex;gap:8px}.nmf input{flex:1;min-width:0;padding:12px 14px;border:1.5px solid var(--line);border-radius:12px;font:inherit}.nmf input:focus{outline:none;border-color:var(--acc)}
.kv{display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px dashed var(--line);font-size:15px}.kv:last-child{border:0}.kv a{color:var(--acc);text-decoration:none}
.btn.out{background:#fff;color:#c0392b;border:1.5px solid #f5c6c0;box-shadow:none}.btn.wide{width:100%}
.empty img{display:block;margin:0 auto 6px}
.rvf{margin-top:16px}.rvf summary{font-weight:800;cursor:pointer;list-style:none}.rvf form{display:grid;gap:10px;margin-top:12px}.rvf textarea{min-height:90px;padding:12px;border:1.5px solid var(--line);border-radius:12px;font:inherit;resize:vertical}
.stars{display:flex;flex-direction:row-reverse;justify-content:flex-end;gap:4px}.stars input{display:none}.stars label{font-size:30px;color:#dfe3ec;cursor:pointer}.stars input:checked~label,.stars label:hover,.stars label:hover~label{color:#ffb800}
@media(max-width:900px){.kb{grid-template-columns:1fr;gap:14px}.kb aside{position:static;padding:12px;border-radius:20px}.uc{border:0;padding:2px 2px 10px;margin:0}
.kn{display:flex;overflow-x:auto;gap:6px;scrollbar-width:none}.kn a{flex:none;padding:8px 12px;border:1px solid var(--line);border-radius:30px;font-size:14px}.kn a span{width:auto;height:auto;background:none!important}.kn a.new,.kn a.out{display:none}
.kc>h1{font-size:24px;margin:4px 0 10px}.sts{grid-template-columns:repeat(3,1fr)}.sts>.box:first-child{grid-column:1/-1}.qk{grid-template-columns:repeat(3,1fr)}.dkg{grid-template-columns:repeat(6,1fr)}.dkh{flex-direction:column}.wl,.pgrid{grid-template-columns:1fr}.st b{font-size:22px}.st{padding:12px 6px}}`;

async function reviewCard(env, uid, url) {
  await ensureReviews(env);
  const r = await env.DB.prepare("SELECT rating, text, approved FROM reviews WHERE user_id = ?").bind(uid).first();
  const msg = url.searchParams.get("sharh") === "1" ? `<p class="okm">✅ Rahmat! Sharhingiz tekshirilgach saytda chiqadi.</p>` : url.searchParams.get("sharh") === "0" ? `<p class="err">Sharh kamida 10 harf bo'lsin, havolasiz.</p>` : "";
  return `<details class="box rvf"${msg ? " open" : ""}><summary>⭐ ${r ? (r.approved ? "Sharhingiz saytda — tahrirlash" : "Sharhingiz tekshirilmoqda — tahrirlash") : "EdCore haqida fikringizni qoldiring"}</summary>${msg}
<form method="post" action="/kabinet/sharh"><div class="stars">${[5, 4, 3, 2, 1].map(n => `<input type="radio" name="rating" value="${n}" id="st${n}"${(r?.rating || 5) === n ? " checked" : ""}><label for="st${n}">★</label>`).join("")}</div>
<textarea name="text" maxlength="400" placeholder="Masalan: Darsga tayyorlanish vaqtim ancha qisqardi, o'quvchilar o'yinlarni yaxshi ko'rishdi…" required>${esc(r?.text || "")}</textarea><button class="btn">Yuborish</button><small class="mut">Sharh ismingiz va profil rasmingiz bilan bosh sahifada chiqishi mumkin.</small></form></details>`;
}

// ---------------- Kabinet: hujjatlarim · balans · profil ----------------
async function kabinet(request, env, url, from, me) {
  const p = url.pathname, t = url.searchParams.get("t") || "panel";
  const tabs = () => "";
  const name = me?.display_name || me?.name || "Foydalanuvchi";
  const kpage = (title, cur, body) => page(title, kbShell(cur, me, name, body, !!env.ADMIN_ID && String(me?.id) === String(env.ADMIN_ID)), { me, user: true });

  // Ko'rinishni o'zgartirish
  if (p === "/kabinet/sharh" && request.method === "POST") { // sharh: admin tasdiqlagach bosh sahifada chiqadi
    const fd = await request.formData(), rating = Math.max(1, Math.min(5, Number(fd.get("rating")) || 5)), text = String(fd.get("text") || "").replace(/\s+/g, " ").trim().slice(0, 400);
    if (text.length >= 10 && !/https?:|www\.|@/.test(text)) {
      await ensureReviews(env);
      await env.DB.prepare("INSERT INTO reviews (user_id, rating, text, created, approved) VALUES (?, ?, ?, ?, 0) ON CONFLICT(user_id) DO UPDATE SET rating = excluded.rating, text = excluded.text, created = excluded.created, approved = 0").bind(from.id, rating, text, new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 16).replace("T", " ")).run();
      if (!me?.display_name) return redirect("/kabinet?t=profil&next=/kabinet");
      return redirect("/kabinet?sharh=1");
    }
    return redirect("/kabinet?sharh=0");
  }
  if (p === "/kabinet/avatar" && request.method === "POST") { // profil rasmi: brauzerda 320x320 JPEG ga kichraytirilib yuboriladi
    const b = await request.json().catch(() => ({}));
    await ensureAvatars(env);
    if (b.remove) { await env.DB.batch([env.DB.prepare("DELETE FROM avatars WHERE user_id = ?").bind(from.id), env.DB.prepare("UPDATE users SET avatar_v = 0 WHERE id = ?").bind(from.id)]); return Response.json({ ok: true }); }
    const img = String(b.img || "");
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img) || img.length > 160000) return Response.json({ error: "Rasm juda katta yoki noto'g'ri formatda" }, { status: 400 });
    const akey = me?.akey || await authorKey(env, from.id);
    await env.DB.batch([env.DB.prepare("INSERT INTO avatars (user_id, img) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET img = excluded.img").bind(from.id, img),
      env.DB.prepare("UPDATE users SET avatar_v = ?, akey = ? WHERE id = ?").bind(Date.now() % 1e9, akey, from.id)]);
    return Response.json({ ok: true });
  }
  if (p === "/kabinet/vis" && request.method === "POST") {
    const f = await request.formData(), id = Number(f.get("id")), vis = String(f.get("vis"));
    if (VIS[vis]) {
      if (vis === "public" && !me?.display_name) return redirect(`/kabinet?t=profil&next=${/^\/w\/\d+$/.test(String(f.get("next") || "")) ? f.get("next") : "/kabinet"}`);
      await env.DB.prepare("UPDATE works SET vis = ?, pub_at = CASE WHEN ? = 'public' AND pub_at IS NULL THEN datetime('now') ELSE pub_at END WHERE id = ? AND user_id = ?").bind(vis, vis, id, from.id).run();
    }
    const nx = String(f.get("next") || ""); // ish sahifasidan yoki yaratish sahifasidan kelgan bo'lsa, o'sha yerga qaytadi
    return redirect(/^\/(w\/\d+|yaratish)(\?[\w=&%-]*)?$/.test(nx) ? nx : "/kabinet");
  }
  // Click / Payme
  if (p === "/kabinet/tolov" && request.method === "POST") {
    const f = await request.formData(), m = String(f.get("m"));
    if (!autoPayOn(env)) return redirect("/kabinet?t=balans");
    const order = await createOrder(env, from.id, String(f.get("pkg")));
    if (!order) return redirect("/kabinet?t=balans");
    const link = (await payLinks(env, order, `${url.origin}/kabinet?t=balans&paid=1`)).find(l => l.name.toLowerCase() === m) || (await payLinks(env, order, `${url.origin}/kabinet?t=balans&paid=1`))[0];
    return link ? redirect(link.url) : redirect("/kabinet?t=balans");
  }
  // Karta o'tkazmasi: chek rasmini yuklash → admin tasdiqlaydi
  if (p === "/kabinet/chek" && request.method === "POST") {
    if (!env.CARD_INFO || !env.ADMIN_ID) return redirect("/kabinet?t=balans");
    const f = await request.formData(), pkg = packages(env).find(x => x.id === String(f.get("pkg")) && x.som), file = f.get("file");
    const back = msg => redirect(`/kabinet?t=balans&msg=${encodeURIComponent(msg)}`);
    if (!pkg) return back("Summani tanlang.");
    if (!file || typeof file === "string" || !file.size) return back("Chek rasmini tanlang.");
    if (file.size > 8 * 1024 * 1024) return back("Fayl juda katta (8 MB gacha).");
    if (!/^image\/(jpeg|png|webp)$|^application\/pdf$/.test(file.type)) return back("Chekni rasm (JPG/PNG) yoki PDF ko'rinishida yuklang.");
    const pend = await env.DB.prepare("SELECT COUNT(*) AS n FROM checks WHERE user_id = ? AND status = 'pending'").bind(from.id).first();
    if ((pend?.n || 0) >= 3) return back("Avvalgi cheklaringiz hali tekshirilmoqda. Tasdiqlangach, yangisini yuboring.");
    const created = new Date(Date.now() + 5 * 3600e3).toISOString().replace("T", " ").slice(0, 16);
    const ins = await env.DB.prepare("INSERT INTO checks (user_id, pkg, credits, som, file_id, file_uid, status, created) VALUES (?, ?, ?, ?, '', ?, 'pending', ?)")
      .bind(from.id, pkg.id, pkg.credits, cardAmount(pkg, from.id), `web:${Date.now()}`, created).run();
    const id = ins.meta.last_row_id;
    const photo = file.type !== "application/pdf";
    const fd = new FormData();
    fd.append("chat_id", String(env.ADMIN_ID));
    fd.append("caption", `🧾 TO'LOV CHEKI #${id} (saytdan) — tasdiqlashingiz kutilmoqda\n\n👤 ${me?.display_name || me?.name || "Sayt foydalanuvchisi"}\n🆔 ${from.id}\n📦 Obuna: ${pkgName(pkg)}\n💰 Kutilgan summa: ${som(cardAmount(pkg, from.id))}`);
    fd.append("reply_markup", JSON.stringify({ inline_keyboard: [[{ text: "✅ Pul tushdi — tasdiqlash", callback_data: `chk:ok:${id}` }], [{ text: "❌ Pul tushmagan — rad etish", callback_data: `chk:no:${id}` }]] }));
    fd.append(photo ? "photo" : "document", new Blob([await file.arrayBuffer()], { type: file.type }), photo ? "chek.jpg" : "chek.pdf");
    const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${photo ? "sendPhoto" : "sendDocument"}`, { method: "POST", body: fd }).then(r => r.json()).catch(() => ({}));
    if (!r.ok) { await env.DB.prepare("DELETE FROM checks WHERE id = ?").bind(id).run(); return back("Chekni yuborib bo'lmadi, qayta urinib ko'ring."); }
    const fid = photo ? r.result.photo?.at(-1)?.file_id : r.result.document?.file_id;
    await env.DB.prepare("UPDATE checks SET file_id = ? WHERE id = ?").bind(fid || "", id).run();
    return back(`✅ Chek #${id} qabul qilindi. Admin tekshirgach, ${pkgName(pkg)} faollashadi.`);
  }
  // Profil (muallif ismi)
  if (t === "profil") {
    const next = safeNext(url.searchParams.get("next") || "/kabinet");
    let err = "";
    if (request.method === "POST") {
      const fd = await request.formData();
      const name = String(fd.get("name") || "").replace(/\s+/g, " ").trim(), bio = String(fd.get("bio") || "").replace(/\s+/g, " ").trim().slice(0, 160);
      if (name.length < 3 || name.length > 40 || /https?:|@|\d{5,}/.test(name)) err = "Ism 3–40 harfdan iborat bo'lsin, havola, @username yoki telefon raqamisiz.";
      else if (/https?:|www\.|@|\+?\d[\d\s-]{7,}/.test(bio)) err = "«Men haqimda» qismida havola, @username yoki telefon raqami bo'lmasin.";
      else {
        const pick = (v, list) => list.includes(String(v || "")) ? String(v) : "";
        const txt = (v, n) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);
        const pf = { role: pick(fd.get("role"), ROLES), org_type: pick(fd.get("org_type"), ORG_TYPES), org_name: txt(fd.get("org_name"), 60), region: pick(fd.get("region"), REGIONS), subject: txt(fd.get("subject"), 40) };
        if (/https?:|www\.|@|\+?\d[\d\s-]{7,}/.test(pf.org_name + " " + pf.subject)) err = "Ish joyi va fan maydonlarida havola, @username yoki telefon raqami bo'lmasin.";
        else { await env.DB.prepare("UPDATE users SET display_name = ?, bio = ?, akey = ?, role = ?, org_type = ?, org_name = ?, region = ?, subject = ?, cred = ? WHERE id = ?").bind(name, bio || null, await authorKey(env, from.id), pf.role || null, pf.org_type || null, pf.org_name || null, pf.region || null, pf.subject || null, credLine(pf) || null, from.id).run(); return redirect(next === "/kabinet" ? "/kabinet?t=profil&ok=1" : next); }
      }
    }
    const ids = (await env.DB.prepare("SELECT provider FROM identities WHERE user_id = ?").bind(from.id).all()).results.map(r => r.provider);
    const pr = await env.DB.prepare("SELECT role, org_type, org_name, region, subject, cred FROM users WHERE id = ?").bind(from.id).first() || {};
    const sel = (n, list, v, ph) => `<select name="${n}"><option value="">${ph}</option>${list.map(x => `<option${x === v ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
    const ways = [...(isWebId(from.id) ? [] : ["Telegram"]), ...(ids.includes("google") ? ["Google"] : []), ...(ids.includes("phone") ? ["Telefon raqam"] : [])];
    const nW = (await env.DB.prepare("SELECT COUNT(*) AS n FROM works WHERE user_id = ?").bind(from.id).first())?.n || 0;
    return kpage("Profil", "profil", `<div class="pgrid">
<div class="box pf">${url.searchParams.get("ok") ? `<p class="okm">✅ Saqlandi</p>` : ""}<div class="pfh"><label class="avup" title="Rasmni almashtirish">${avHtml(me, "big")}<span>📷</span><input type="file" accept="image/*" id="avf" hidden></label><div><b>${esc(name)}</b><small>${ways.map(w => `<span class="tag">${w === "Google" ? "🔵" : w === "Telegram" ? "✈️" : "📱"} ${w}</span>`).join(" ")}</small>
<div class="avb"><button type="button" class="btn sm" onclick="document.getElementById('avf').click()">📷 Rasm yuklash</button>${Number(me?.avatar_v) ? `<button type="button" class="btn sm gry" onclick="avDel()">O'chirish</button>` : ""}</div></div></div>
<p id="avm" class="mut" style="font-size:13px;margin:8px 0 0"></p>
${err ? `<p class="err">${esc(err)}</p>` : ""}<form method="post" class="pff" action="/kabinet?t=profil&next=${encodeURIComponent(next)}">
<label>✏️ Muallif ismi<input name="name" required minlength="3" maxlength="40" value="${esc(me?.display_name || me?.name || "")}" placeholder="Masalan: Mohinur Karimova"></label>
<label>💬 Men haqimda <small class="mut">(ixtiyoriy, 160 belgi)</small><textarea name="bio" maxlength="160" rows="3" placeholder="Masalan: Tarix fani o'qituvchisi, 10 yillik tajriba">${esc(me?.bio || "")}</textarea></label>
<fieldset class="pro"><legend>🏫 Kasbingiz va ish joyingiz <small class="mut">(ixtiyoriy)</small></legend>
<p class="mut" style="margin:0 0 10px;font-size:13.5px">To'ldirsangiz, ommaviy materiallaringizda ismingiz ostida chiqadi — masalan: <b>«Tarix o'qituvchisi · 45-maktab, Toshkent sh.»</b>. Bu ishonch uyg'otadi.</p>
<div class="pr2"><label>Kim sifatida<span>${sel("role", ROLES, pr.role, "Tanlang")}</span></label><label>Fan<input name="subject" maxlength="40" list="fanl" value="${esc(pr.subject || "")}" placeholder="Masalan: Tarix"></label>
<label>Muassasa turi<span>${sel("org_type", ORG_TYPES, pr.org_type, "Tanlang")}</span></label><label>Muassasa nomi<input name="org_name" maxlength="60" value="${esc(pr.org_name || "")}" placeholder="Masalan: 45-maktab yoki «Ziyo» o'quv markazi"></label>
<label>Hudud<span>${sel("region", REGIONS, pr.region, "Tanlang")}</span></label></div>
<datalist id="fanl">${["Tarix", "Ona tili va adabiyot", "Matematika", "Fizika", "Kimyo", "Biologiya", "Geografiya", "Ingliz tili", "Rus tili", "Informatika", "Huquq", "Tarbiya", "Boshlang'ich ta'lim", "Musiqa", "Tasviriy san'at", "Jismoniy tarbiya", "Texnologiya"].map(x => `<option value="${x}">`).join("")}</datalist>
<p class="mut" id="crp" style="margin:10px 0 0;font-size:13.5px">${pr.cred ? `Ko'rinishi: <b class="crd">🏫 ${esc(pr.cred)}</b>` : ""}</p></fieldset>
<button class="btn">💾 Saqlash</button></form>
<p class="mut" style="font-size:13px">🔐 Telefon, email va Telegram ma'lumotlaringiz hech kimga ko'rsatilmaydi. Ommaviy sahifangizda faqat rasm, ism, kasb va ish joyi hamda «Men haqimda» chiqadi.</p>
${me?.akey && me?.display_name ? `<div class="pub"><span>🌍 Ommaviy sahifangiz</span><a href="/m/${me.akey}" target="_blank">edcore.uz/m/${me.akey}</a><button type="button" class="btn sm gry" onclick="navigator.clipboard.writeText(location.origin+'/m/${me.akey}');this.textContent='✅ Nusxalandi'">📋 Nusxalash</button></div>` : ""}</div>
<script>
const avf=document.getElementById('avf'),avm=document.getElementById('avm');
avf.onchange=async()=>{const f=avf.files[0];if(!f)return;avm.textContent='⏳ Yuklanmoqda…';try{const im=await createImageBitmap(f);const S=320,c=document.createElement('canvas');c.width=c.height=S;const k=Math.min(im.width,im.height);c.getContext('2d').drawImage(im,(im.width-k)/2,(im.height-k)/2,k,k,0,0,S,S);let q=.86,u=c.toDataURL('image/jpeg',q);while(u.length>150000&&q>.4){q-=.12;u=c.toDataURL('image/jpeg',q)}
const r=await fetch('/kabinet/avatar',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({img:u})});const j=await r.json();if(j.ok)location.href='/kabinet?t=profil&ok=1';else avm.textContent='⚠️ '+(j.error||'Xato')}catch(e){avm.textContent='⚠️ Bu rasmni ochib bo‘lmadi. Boshqa rasm tanlang.'}};
async function avDel(){if(!confirm('Profil rasmi o‘chirilsinmi?'))return;await fetch('/kabinet/avatar',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({remove:1})});location.href='/kabinet?t=profil'}
</script>
<div class="side"><div class="box"><h3>📦 Obuna</h3>${planBox(me)}<a class="btn wide" style="margin-top:12px" href="/kabinet?t=balans">${planActive(me) && me.plan !== "free" ? "Uzaytirish" : "Obuna tanlash"}</a></div>
<div class="box"><h3>📊 Hisob</h3><div class="kv"><span>Materiallar</span><b>${nW} ta</b></div><div class="kv"><span>Kirish usuli</span><b>${ways.join(", ") || "—"}</b></div>
<div class="kv"><span>Hujjatlar</span><b><a href="/kabinet?t=ishlar">Ochish →</a></b></div></div>
<a class="btn out wide" href="/chiqish">↩ Hisobdan chiqish</a></div></div>`);
  }
  // Balans va to'lov
  if (t === "balans") {
    const pk = packages(env).filter(x => x.som);
    const hist = (await env.DB.prepare("SELECT som, credits, method, created FROM payments WHERE user_id = ? ORDER BY id DESC LIMIT 8").bind(from.id).all()).results;
    const chk = (await env.DB.prepare("SELECT id, credits, status, created FROM checks WHERE user_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 5").bind(from.id).all()).results;
    const msg = url.searchParams.get("msg"), paid = url.searchParams.get("paid");
    const card = String(env.CARD_INFO || "").trim(), num = (card.match(/[\d ]{16,23}/) || [""])[0].replace(/\s+/g, ""), holder = card.replace(/[\d ]{16,23}/, "").trim();
    return kpage("Obuna", "balans", `
<style>.pk{display:flex;gap:8px;flex-wrap:wrap}.pk label{cursor:pointer}.pk input{display:none}.pk span{display:inline-block;padding:11px 16px;border:1.5px solid var(--line);border-radius:12px;font-weight:800;background:#fff}
.pk input:checked+span{border-color:var(--acc);background:#eef2ff;color:var(--acc)}.bal{font-size:34px;font-weight:900}.pm{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px}@media(max-width:760px){.pm{grid-template-columns:1fr}}
.plans{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:16px}.pl{position:relative;background:#fff;border:2px solid var(--line);border-radius:20px;padding:20px;text-align:center}.pl.best{border-color:var(--acc);box-shadow:0 20px 40px -24px rgba(58,91,255,.6)}.pl i{position:absolute;top:-12px;left:50%;transform:translateX(-50%);font-style:normal;background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;font-size:12px;font-weight:800;padding:4px 12px;border-radius:20px}.pl b{font:900 20px Nunito,sans-serif}.pl .pr{font:900 28px Nunito,sans-serif;color:var(--acc);margin:6px 0}.pl .it{font-weight:800}@media(max-width:760px){.plans{grid-template-columns:1fr}}
.cardno{font:700 22px ui-monospace,monospace;letter-spacing:2px;padding:12px 14px;background:#f5f7fc;border-radius:12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}</style>
${msg ? `<p class="note">${esc(msg)}</p>` : ""}${paid ? `<p class="note">To'lov yakunlangach, obuna bir necha soniyada faollashadi. Sahifani yangilang.</p>` : ""}
<div class="box">${planActive(me) && me.plan === "free" ? `<span class="mut">🎁 Bepul akkaunt</span><div class="bal">${me.plan_left} ta material</div><p class="mut" style="margin:4px 0">Bepul sinab ko'ring. Ko'proq kerak bo'lsa — quyidan obuna tanlang.</p>` : planActive(me) ? `<span class="mut">Faol obuna</span><div class="bal">📦 ${me.plan_left} ta material</div><p class="mut" style="margin:4px 0">${planUntilText(me)} gacha amal qiladi${me.credits ? ` · Balans: ${fmt(me.credits)}` : ""}</p>` : `<span class="mut">Obuna yo'q${me?.credits ? ` · Balans: ${fmt(me.credits)}` : ""}</span><div class="bal" style="font-size:24px">Obuna tanlang 👇</div>`}
${chk.length ? `<p class="mut" style="font-size:14px">⏳ Tekshirilayotgan cheklar: ${chk.map(c => `#${c.id}`).join(", ")}</p>` : ""}</div>
<div class="plans">${pk.map((x, i) => `<div class="pl${i === 1 ? " best" : ""}">${i === 1 ? `<i>Eng qulay</i>` : ""}<b>${esc(x.name || "")}</b><div class="pr">${som(x.som)}</div><div class="it">${x.items} ta material</div><div class="mut">${x.days} kun · 1 ta material ≈ ${som(Math.round(x.som / x.items))}</div></div>`).join("")}</div>
<p class="mut" style="font-size:14px">Prezentatsiya, mustaqil ish, referat, kurs ishi, o'yin — har biri 1 ta material. Dars to'plami — 5 ta. Tahrirlash — bepul. Obuna bor paytda yana olsangiz, muddat va limit qo'shiladi.</p>
<div class="pm">
<div class="box"><h2 style="margin-top:0">⚡ Click / Payme</h2>${autoPayOn(env) ? `<p class="mut">Avtomatik: to'lovdan so'ng obuna darhol faollashadi, chek kerak emas.</p>
<form method="post" action="/kabinet/tolov"><b>1. Obunani tanlang</b><div class="pk" style="margin:8px 0 14px">${pk.map((x, i) => `<label><input type="radio" name="pkg" value="${x.id}" ${i === 1 ? "checked" : ""}><span>${esc(x.name || "")} · ${som(x.som)}</span></label>`).join("")}</div>
<b>2. To'lov usuli</b><div class="row" style="margin-top:8px">${clickOn(env) ? `<button class="btn" name="m" value="click">Click orqali</button>` : ""}${paymeOn(env) ? `<button class="btn" name="m" value="payme" style="background:#00b4c5">Payme orqali</button>` : ""}</div></form>`
  : `<p class="mut">Avtomatik to'lov tez orada ulanadi. Hozircha karta orqali to'lang →</p>`}</div>
<div class="box"><h2 style="margin-top:0">🏦 Kartaga o'tkazma</h2>${card ? `<p class="mut">Obuna narxini kartaga o'tkazing va chek rasmini yuklang. Admin tekshirgach, obuna faollashadi.</p>
${num ? `<div class="cardno"><span>${esc(num.replace(/(\d{4})(?=\d)/g, "$1 "))}</span><button type="button" class="btn sm alt" onclick="navigator.clipboard.writeText('${num}');this.textContent='✅ Nusxalandi'">Nusxalash</button></div>` : ""}${holder ? `<p class="mut" style="margin:6px 0 14px">${esc(holder)}</p>` : ""}
<form method="post" action="/kabinet/chek" enctype="multipart/form-data"><b>1. Qaysi obuna uchun to'ladingiz</b><div class="pk" style="margin:8px 0 14px">${pk.map((x, i) => `<label><input type="radio" name="pkg" value="${x.id}" ${i === 1 ? "checked" : ""}><span>${esc(x.name || "")} · ${som(x.som)}</span></label>`).join("")}</div>
<b>2. Chek rasmi (skrinshot yoki PDF)</b><input class="in" type="file" name="file" accept="image/jpeg,image/png,image/webp,application/pdf" required style="margin:8px 0 14px">
<button class="btn wide">🧾 Chekni yuborish</button></form>` : `<p class="mut">Karta orqali to'lov hozircha yopiq.</p>`}</div></div>
${hist.length ? `<h2>So'nggi to'lovlar</h2><div class="box">${hist.map(h => `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)"><span>${esc(h.created || "")} · ${esc({ card: "Karta", click: "Click", payme: "Payme", stars: "Stars", promo: "Promokod" }[h.method] || h.method || "")}</span><b>${h.credits ? "+" + som(h.credits) : som(h.som || 0)}</b></div>`).join("")}</div>` : ""}`, { me, user: true });
  }
  // Hujjatlarim
  const rows = (await env.DB.prepare("SELECT id, kind, title, created, vis, views FROM works WHERE user_id = ? ORDER BY id DESC LIMIT 200").bind(from.id).all()).results;
  const KC = { pres: ["#eaf0ff", "#3a5bff"], mustaqil: ["#e7f8ef", "#12b76a"], referat: ["#fff3e3", "#ff8a00"], kurs: ["#f1ebff", "#7c4dff"], oyin: ["#ffe9f1", "#ff4d8d"] };
  const item = w => { const v = w.vis || "private", c = KC[w.kind] || ["#eef2f7", "#5d6b82"];
    return `<div class="wk" data-k="${esc(w.kind)}"><span class="wi" style="background:${c[0]};color:${c[1]}">${KINDS[w.kind]?.icon || "📄"}</span><div class="wb"><small style="color:${c[1]}">${esc(KINDS[w.kind]?.label || w.kind)}</small><b>${esc(w.title)}</b>
<span class="mut">${esc(String(w.created || "").slice(0, 16))}${v !== "private" ? ` · 👁 ${w.views || 0}` : ""}</span>
<form method="post" action="/kabinet/vis" class="wf" onsubmit="return this.vis.value!=='public'||confirm('Ommaviy qilsangiz, barcha foydalanuvchilar bu materialni katalogda ko\\'radi. Davom etasizmi?')"><input type="hidden" name="id" value="${w.id}">
<select name="vis" onchange="this.form.requestSubmit()">${Object.entries(VIS).map(([k, x]) => `<option value="${k}"${k === v ? " selected" : ""}>${x.icon} ${x.label}</option>`).join("")}</select>
<a class="btn sm" href="/w/${w.id}">👁 Ochish</a><a class="btn sm alt" href="/w/${w.id}/fayl" title="Yuklab olish">⬇️</a></form></div></div>`; };
  if (t === "toplam") {
    const sets = await mySets(env, from.id), VL = { private: "🔒", link: "🔗", public: "🌍" };
    return kpage("To'plamlarim", "toplam", `${SETS_CSS}<div class="acts" style="margin-top:0"><a class="btn" href="/toplam/yangi">➕ Yangi to'plam</a><a class="btn gry" href="/toplamlar">📚 Kutubxona</a></div>
${sets.length ? `<div class="sg2">${sets.map(r => setCard(r).replace('<em>', `<em>${VL[r.vis] || "🔒"} `)).join("")}</div>` : `<div class="empty"><img src="/art/site/owl.webp" alt="" style="height:110px">Hali savol to'plamingiz yo'q.<br>Bitta to'plam tuzing — ${14} xil o'yinda o'ynang va varaqlar chop eting.<br><a class="btn" style="margin-top:12px" href="/toplam/yangi">➕ To'plam yaratish</a></div>`}`);
  }
  if (t === "ishlar") {
    const kinds = [...new Set(rows.map(r => r.kind))];
    return kpage("Hujjatlarim", "ishlar", rows.length ? `<div class="flt"><button class="on" data-f="">Hammasi · ${rows.length}</button>${kinds.map(k => `<button data-f="${esc(k)}">${KINDS[k]?.icon || "📄"} ${esc(KINDS[k]?.label || k)} · ${rows.filter(r => r.kind === k).length}</button>`).join("")}</div>
<div class="wl">${rows.map(item).join("")}</div><p class="mut" style="font-size:13px;margin-top:14px">🔒 maxfiy — faqat siz · 🔗 havola orqali — havolani olgan odam · 🌍 ommaviy — katalogda hammaga</p>
<script>document.querySelectorAll('.flt button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.flt button').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll('.wk').forEach(w=>w.style.display=!b.dataset.f||w.dataset.k===b.dataset.f?'':'none')})</script>`
      : `<div class="empty"><img src="/art/site/owl.webp" alt="" style="height:120px"><p>Hali hujjatlaringiz yo'q.</p><a class="btn" href="/yaratish">✨ Birinchi materialni yaratish</a></div>`);
  }
  // Bosh panel
  const pubN = rows.filter(r => r.vis === "public").length, views = rows.reduce((a, r) => a + (r.views || 0), 0);
  const lesson = [["/yaratish?k=pres", "ic-prezentatsiya", "", "Dars prezentatsiyasi"], ["/yaratish?k=oyin", "ic-oyinlar", "", "Sinf o'yini"], ["/yaratish?k=dars", "", "📋", "Dars ishlanmasi"], ["/yaratish?k=test", "", "🧪", "Test"], ["/yaratish?k=tarqatma", "", "🗂", "Tarqatma varaq"], ["/toplam/yangi", "", "🧩", "Savol to'plami"]];
  const student = [["/yaratish?k=mustaqil", "ic-mustaqil-ish", "Mustaqil ish"], ["/yaratish?k=referat", "ic-referat", "Referat"], ["/yaratish?k=kurs", "ic-kurs-ishi", "Kurs ishi"]];
  let shelf = []; try { shelf = ((await env.DB.prepare("SELECT b.cat, b.title, b.cover, (SELECT COUNT(*) FROM tb_topics t WHERE t.book_id = b.id) AS n FROM tb_books b WHERE b.ready = 1 AND b.cat IS NOT NULL ORDER BY CAST(b.sinf AS INTEGER), b.id").all()).results || []).filter(b => b.n > 0).slice(0, 10); } catch {}
  const shw = (await env.DB.prepare("SELECT w.id, w.title FROM works w JOIN work_thumbs t ON t.work_id = w.id WHERE w.vis = 'public' ORDER BY COALESCE(w.featured, 0) DESC, w.views DESC, w.id DESC LIMIT 14").all().catch(() => ({ results: [] }))).results || [];
  return kpage("Bosh panel", "panel", `<div class="hello"><div><h2>Salom, ${esc(name.split(" ")[0])}! 👋</h2><p>Bugun qanday material tayyorlaymiz?</p></div><img src="/art/site/owl.webp" alt=""></div>
<div class="dk"><div class="dkh"><div><h3>📚 Darslikdan dars tayyorlash</h3><p>Sinf → darslik → mavzu → material. Material darslikdagi mavzu matni asosida tayyorlanadi.</p></div><a class="btn" href="/darsliklar">Darsliklar →</a></div>
<div class="dkg">${Array.from({ length: 11 }, (_, i) => i + 1).map(n => `<a href="/darsliklar?sinf=${n}"><b>${n}</b><small>sinf</small></a>`).join("")}</div>
${shelf.length ? `<div class="dks">${shelf.map(b => `<a href="/darslik/k/${b.cat}">${b.cover ? `<img src="${b.cover}" alt="" loading="lazy">` : `<span>📘</span>`}<small>${esc(b.title)}</small></a>`).join("")}</div>` : ""}</div>
${showcase(shw, true)}
<div class="sts"><div class="box">${planBox(me)}</div><div class="box st"><span>📁</span><b>${rows.length}</b><small>material</small></div><div class="box st"><span>🌍</span><b>${pubN}</b><small>ommaviy</small></div><div class="box st"><span>👁</span><b>${views}</b><small>ko'rishlar</small></div></div>
<h3 class="kh">✨ Dars uchun tez yaratish</h3><div class="qk">${lesson.map(([h, img, em, l]) => `<a href="${h}">${img ? `<img src="/art/site/${img}.webp" alt="" loading="lazy">` : `<i class="qe">${em}</i>`}<b>${esc(l)}</b></a>`).join("")}</div>
<h3 class="kh">🎓 Talabalar uchun</h3><div class="qk qs">${student.map(([h, img, l]) => `<a href="${h}"><img src="/art/site/${img}.webp" alt="" loading="lazy"><b>${esc(l)}</b></a>`).join("")}</div>
${rows.length ? await reviewCard(env, from.id, url) : ""}
<h3 class="kh">🕘 So'nggi materiallar ${rows.length ? `<a href="/kabinet?t=ishlar">hammasi →</a>` : ""}</h3>${rows.length ? `<div class="wl">${rows.slice(0, 4).map(item).join("")}</div>` : `<div class="empty"><img src="/art/site/owl.webp" alt="" style="height:110px"><p>Hali material yo'q — birinchisini yarating!</p><a class="btn" href="/yaratish">✨ Yaratish</a></div>`}`);
}
