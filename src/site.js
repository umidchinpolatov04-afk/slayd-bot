// EduCore sayti — botdan mustaqil: kirish (Google, telefon + SMS, Telegram), bosh sahifa, yaratish sahifasi,
// kabinet (hujjatlarim, balans va to'lov, profil).
// Maxfiylik: cookie'da faqat imzolangan foydalanuvchi raqami; sahifalarda Telegram ID/username ko'rsatilmaydi.
import { getUser, KINDS, packages, som, cardAmount } from "./db.js";
import { page, esc, VIS, workUrl, authorKey } from "./library.js";
import { meta } from "./miniapp.js";
import { creatorHtml, CREATOR_CSS } from "./webcreate.js";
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
const meOf = async (env, from) => from ? await env.DB.prepare("SELECT id, name, display_name, credits FROM users WHERE id = ?").bind(from.id).first() : null;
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
  const g = googleOn(env), sms = smsOn(env);
  return page("Kirish", `<style>${LOGIN_CSS}</style><div class="lg"><div class="box" style="text-align:center"><h1>EduCore'ga kirish</h1>
<p class="mut">Bitta hisob — barcha qurilmalarda. Ishlaringiz va balansingiz saqlanadi.</p>${err ? `<p class="err">${esc(err)}</p>` : ""}
${g ? `<a class="opt" href="/auth/google?next=${encodeURIComponent(next)}"><svg width="20" height="20" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Google orqali kirish</a>`
  : `<div class="opt off">Google orqali kirish — tez orada</div>`}
<div class="or">yoki telefon raqam bilan</div>
${sms ? `<div id="sms"><div class="ph"><span>+998</span><input class="in" id="tel" inputmode="numeric" maxlength="12" placeholder="90 123 45 67"></div>
<button class="btn wide" style="margin-top:10px" id="sb">SMS kod olish</button>
<div id="cb" hidden><input class="in" id="code" inputmode="numeric" maxlength="6" placeholder="6 xonali kod" style="margin-top:10px;text-align:center;font-size:22px;letter-spacing:6px"><button class="btn wide" style="margin-top:10px" id="cv">Kirish</button></div>
<p id="sm" class="mut" style="font-size:14px"></p></div>
<script>const $=i=>document.getElementById(i),NX=${JSON.stringify(next)};
const post=(u,b)=>fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}).then(r=>r.json()).catch(()=>({error:'Internet aloqasini tekshiring'}));
$('sb').onclick=async()=>{$('sb').disabled=true;const r=await post('/auth/sms/send',{phone:$('tel').value});$('sb').disabled=false;
 if(r.error){$('sm').innerHTML='<span class="err">'+r.error+'</span>';return}$('sm').textContent='Kod SMS orqali yuborildi.';$('cb').hidden=false;$('code').focus();$('sb').textContent='Kodni qayta yuborish'};
$('cv').onclick=async()=>{$('cv').disabled=true;const r=await post('/auth/sms/check',{phone:$('tel').value,code:$('code').value,next:NX});$('cv').disabled=false;
 if(r.error){$('sm').innerHTML='<span class="err">'+r.error+'</span>';return}location.href=r.next||'/yaratish'};</script>`
  : `<div class="opt off">Telefon raqam bilan kirish — tez orada</div>`}
${bot ? `<div class="or">yoki Telegram bilan</div><script async src="https://telegram.org/js/telegram-widget.js?22" data-telegram-login="${esc(bot)}" data-size="large" data-radius="12" data-auth-url="/auth/tg?next=${encodeURIComponent(next)}" data-request-access="write"></script>
<p class="mut" style="font-size:13px">Telegram botimizdan foydalansangiz, shu yo'l bilan kiring — balans va ishlar bitta bo'ladi.</p>` : ""}
<p class="mut" style="font-size:13px;margin-top:16px">Telefon raqamingiz, email va Telegram ma'lumotlaringiz saytda hech kimga ko'rsatilmaydi. <a href="/maxfiylik">Maxfiylik siyosati</a> · <a href="/shartlar">Shartlar</a></p></div></div>`, { user: true });
}

// ---------------- Marshrutlar ----------------
export async function handleSite(request, env, url) {
  const p = url.pathname;
  await ensureAuthSchema(env);
  const bot = async () => (await env.DB.prepare("SELECT v FROM kv WHERE k = 'bot:username'").first())?.v || "";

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
  if (p === "/maxfiylik") return page("Maxfiylik siyosati", `<div class="box" style="max-width:820px"><h1>Maxfiylik siyosati</h1><p class="mut">EduCore (edcore.uz) · oxirgi yangilanish: 2026-yil 9-dekabr</p>
<h2>Qanday ma'lumot olamiz</h2><p>Kirish uchun: Google orqali kirsangiz — Google hisobingiz identifikatori va ismingiz; telefon orqali kirsangiz — telefon raqamingiz; Telegram orqali kirsangiz — Telegram identifikatoringiz va ismingiz. Shuningdek, siz yozgan mavzular, yaratgan materiallaringiz, balans va to'lov tarixi saqlanadi.</p>
<h2>Nima uchun ishlatamiz</h2><p>Faqat hisobingizga kirish, materiallarni yaratish va saqlash, balans va to'lovlarni hisobga olish uchun. Ma'lumotlaringiz reklama uchun ishlatilmaydi va uchinchi shaxslarga sotilmaydi.</p>
<h2>Kimga ko'rinadi</h2><p>Telefon raqamingiz, emailingiz va Telegram ma'lumotlaringiz saytda hech kimga ko'rsatilmaydi. Siz «ommaviy» deb belgilagan materiallar katalogda siz kiritgan muallif ismi bilan ko'rinadi.</p>
<h2>Uchinchi tomon xizmatlari</h2><p>Kirish uchun Google va Telegram, SMS yuborish uchun SMS xizmati, matn tayyorlash uchun sun'iy intellekt xizmatlari, to'lov uchun Click va Payme ishlatiladi. Ularga faqat xizmat ko'rsatish uchun zarur ma'lumot uzatiladi.</p>
<h2>Ma'lumotni o'chirish</h2><p>Hisobingiz va ma'lumotlaringizni o'chirishni so'rash uchun Telegram botimiz orqali murojaat qiling. So'rov 30 kun ichida bajariladi.</p></div>`);
  if (p === "/shartlar") return page("Foydalanish shartlari", `<div class="box" style="max-width:820px"><h1>Foydalanish shartlari</h1><p class="mut">EduCore (edcore.uz) · oxirgi yangilanish: 2026-yil 9-dekabr</p>
<p>EduCore sun'iy intellekt yordamida o'quv materiallari (prezentatsiya, mustaqil ish, referat, kurs ishi, sinf o'yinlari) tayyorlaydi. Tayyor materiallarni tekshirib, o'z ishingizga moslab foydalanasiz — AI xato qilishi mumkin.</p>
<p>Xizmat narxlari saytda ko'rsatilgan. Balansga tushgan mablag' materiallar yaratish uchun ishlatiladi. Material tayyorlanmasa, pul yechilmaydi.</p>
<p>Boshqa odamlarning mualliflik huquqini buzuvchi, qonunga zid yoki haqoratli materiallarni ommaviy qilish taqiqlanadi; bunday materiallar ogohlantirishsiz o'chiriladi.</p>
<p>Savollar bo'yicha Telegram botimiz orqali murojaat qiling.</p></div>`);
  if (p === "/chiqish") return redirect("/", "ec=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax");

  const from = await sessionFrom(env, request);
  const me = await meOf(env, from);

  if (p === "/yaratish") {
    const k = url.searchParams.get("k");
    return page("Yaratish", `<style>${CREATOR_CSS}</style><h1>Yangi material yaratish</h1>
<p class="mut">Xizmatni tanlang, mavzuni yozing — AI tayyorlab beradi. Tayyor fayl shu sahifada va «Kabinet → Hujjatlarim»da paydo bo'ladi.</p>
${creatorHtml(meta(env), me, { kind: k })}`, { me, user: true });
  }

  // Eski manzillar
  if (p === "/mening") return redirect("/kabinet");
  if (p === "/profil") return redirect(`/kabinet?t=profil${url.searchParams.get("next") ? "&next=" + encodeURIComponent(url.searchParams.get("next")) : ""}`);

  if (p.startsWith("/kabinet")) {
    if (!from) return redirect(`/kirish?next=${encodeURIComponent("/kabinet" + (url.search || ""))}`);
    return kabinet(request, env, url, from, me);
  }

  if (p === "/" || p === "") {
    const top = (await env.DB.prepare("SELECT w.id, w.kind, w.title, w.views, u.display_name FROM works w JOIN users u ON u.id = w.user_id WHERE w.vis = 'public' ORDER BY w.views DESC, w.id DESC LIMIT 6").all()).results;
    const feats = [["📊", "Prezentatsiya", "Reja, ta'rif, infografika, xarita va Venn+SWOT bilan tayyor PowerPoint. 11 xil dizayn uslubi."],
      ["📝", "Mustaqil ish va referat", "Titul varaq, reja, kirish, boblar, xulosa va adabiyotlar ro'yxati bilan Word fayl."],
      ["📚", "Kurs ishi", "Boblarga bo'lingan to'liq ish: mundarija, rejalar va manbalar bilan."],
      ["🎮", "Sinf o'yinlari", "Arqon tortish, Kim millioner, viktorina va boshqa 17 xil o'yin — elektron doskada animatsiya va musiqa bilan."]];
    return page("O'qituvchi va talabalar uchun AI platforma", `<style>${CREATOR_CSS}
.hero{display:grid;grid-template-columns:1fr 1.25fr;gap:30px;align-items:start;padding:18px 0 6px}
.hero h1{font-size:clamp(32px,5vw,52px);line-height:1.05;margin:8px 0 14px}.hero h1 em{font-style:normal;background:linear-gradient(135deg,var(--acc),var(--acc2));-webkit-background-clip:text;color:transparent}
.pts{list-style:none;padding:0;margin:18px 0;display:grid;gap:9px}.pts li{display:flex;gap:10px;align-items:center;font-weight:600}.pts li b{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;background:#eef2ff;color:var(--acc);font-size:14px;flex:0 0 auto}
.how{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.how .card b{font-size:26px;color:var(--acc)}
@media(max-width:900px){.hero{grid-template-columns:1fr}.how{grid-template-columns:1fr}}</style>
<section class="hero"><div><span class="chip">✨ O'qituvchi va talabalar uchun</span><h1>Mavzuni yozing — <em>material tayyor</em></h1>
<p class="mut" style="font-size:18px">Prezentatsiya, mustaqil ish, referat, kurs ishi va sinf o'yinlarini bir necha daqiqada tayyorlang. Telegram shart emas — hammasi shu saytda.</p>
<ul class="pts"><li><b>1</b>Xizmat va mavzuni tanlang</li><li><b>2</b>AI reja, matn, rasm va diagrammalarni tayyorlaydi</li><li><b>3</b>PowerPoint yoki Word faylni yuklab oling</li></ul>
${me ? "" : `<p class="mut" style="font-size:14px">🎁 Ro'yxatdan o'tganlarga birinchi ish uchun sovg'a balans.</p>`}</div>
<div>${creatorHtml(meta(env), me)}</div></section>
<h2>Nimalar yaratish mumkin</h2><div class="grid">${feats.map(([i, t, d]) => `<div class="card"><span style="font-size:30px">${i}</span><span class="t">${t}</span><span class="m">${d}</span></div>`).join("")}</div>
${top.length ? `<h2>Ommabop materiallar</h2><div class="grid">${top.map(w => `<a class="card" href="/w/${w.id}"><span class="k">${KINDS[w.kind]?.icon || "📄"} ${esc(KINDS[w.kind]?.label || w.kind)}</span><span class="t">${esc(w.title)}</span><span class="m">${esc(w.display_name || "Muallif")} · 👁 ${w.views || 0}</span></a>`).join("")}</div><p><a href="/katalog">Barcha materiallar →</a></p>` : ""}`, { me, user: !!me });
  }
  return null;
}

// ---------------- Kabinet: hujjatlarim · balans · profil ----------------
async function kabinet(request, env, url, from, me) {
  const p = url.pathname, t = url.searchParams.get("t") || "ishlar";
  const tabs = cur => `<div class="tabs">${[["ishlar", "📁 Hujjatlarim"], ["balans", "💳 Balans va to'lov"], ["profil", "👤 Profil"]].map(([k, l]) => `<a class="${k === cur ? "on" : ""}" href="/kabinet?t=${k}">${l}</a>`).join("")}<a href="/yaratish" style="margin-left:auto">✨ Yaratish</a></div>`;

  // Ko'rinishni o'zgartirish
  if (p === "/kabinet/vis" && request.method === "POST") {
    const f = await request.formData(), id = Number(f.get("id")), vis = String(f.get("vis"));
    if (VIS[vis]) {
      if (vis === "public" && !me?.display_name) return redirect(`/kabinet?t=profil&next=/kabinet`);
      await env.DB.prepare("UPDATE works SET vis = ?, pub_at = CASE WHEN ? = 'public' AND pub_at IS NULL THEN datetime('now') ELSE pub_at END WHERE id = ? AND user_id = ?").bind(vis, vis, id, from.id).run();
    }
    return redirect("/kabinet");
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
    fd.append("caption", `🧾 TO'LOV CHEKI #${id} (saytdan) — tasdiqlashingiz kutilmoqda\n\n👤 ${me?.display_name || me?.name || "Sayt foydalanuvchisi"}\n🆔 ${from.id}\n📦 Hisobga: ${som(pkg.credits)}\n💰 Kutilgan summa: ${som(cardAmount(pkg, from.id))}`);
    fd.append("reply_markup", JSON.stringify({ inline_keyboard: [[{ text: "✅ Pul tushdi — tasdiqlash", callback_data: `chk:ok:${id}` }], [{ text: "❌ Pul tushmagan — rad etish", callback_data: `chk:no:${id}` }]] }));
    fd.append(photo ? "photo" : "document", new Blob([await file.arrayBuffer()], { type: file.type }), photo ? "chek.jpg" : "chek.pdf");
    const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${photo ? "sendPhoto" : "sendDocument"}`, { method: "POST", body: fd }).then(r => r.json()).catch(() => ({}));
    if (!r.ok) { await env.DB.prepare("DELETE FROM checks WHERE id = ?").bind(id).run(); return back("Chekni yuborib bo'lmadi, qayta urinib ko'ring."); }
    const fid = photo ? r.result.photo?.at(-1)?.file_id : r.result.document?.file_id;
    await env.DB.prepare("UPDATE checks SET file_id = ? WHERE id = ?").bind(fid || "", id).run();
    return back(`✅ Chek #${id} qabul qilindi. Admin tekshirgach, balansingizga ${som(pkg.credits)} tushadi.`);
  }
  // Profil (muallif ismi)
  if (t === "profil") {
    const next = safeNext(url.searchParams.get("next") || "/kabinet");
    let err = "";
    if (request.method === "POST") {
      const name = String((await request.formData()).get("name") || "").replace(/\s+/g, " ").trim();
      if (name.length < 3 || name.length > 40 || /https?:|@|\d{5,}/.test(name)) err = "Ism 3–40 harfdan iborat bo'lsin, havola, @username yoki telefon raqamisiz.";
      else { await env.DB.prepare("UPDATE users SET display_name = ?, akey = ? WHERE id = ?").bind(name, await authorKey(env, from.id), from.id).run(); return redirect(next); }
    }
    const ids = (await env.DB.prepare("SELECT provider FROM identities WHERE user_id = ?").bind(from.id).all()).results.map(r => r.provider);
    const ways = [...(isWebId(from.id) ? [] : ["Telegram"]), ...(ids.includes("google") ? ["Google"] : []), ...(ids.includes("phone") ? ["Telefon raqam"] : [])];
    return page("Profil", `<h1>Kabinet</h1>${tabs("profil")}<div class="box" style="max-width:560px">
<h2 style="margin-top:0">Muallif ismi</h2><p class="mut">Ommaviy qilgan materiallaringiz katalogda shu ism bilan chiqadi. Telefon, email va Telegram ma'lumotlaringiz ko'rsatilmaydi.</p>
${err ? `<p class="err">${esc(err)}</p>` : ""}<form method="post" class="q" action="/kabinet?t=profil&next=${encodeURIComponent(next)}"><input name="name" required minlength="3" maxlength="40" value="${esc(me?.display_name || me?.name || "")}" placeholder="Masalan: Mohinur Karimova"><button>Saqlash</button></form>
<p class="mut" style="font-size:14px">Kirish usuli: ${ways.join(", ") || "—"}</p><div class="row"><a class="btn alt" href="/chiqish">Chiqish</a></div></div>`, { me, user: true });
  }
  // Balans va to'lov
  if (t === "balans") {
    const pk = packages(env).filter(x => x.som);
    const hist = (await env.DB.prepare("SELECT som, credits, method, created FROM payments WHERE user_id = ? ORDER BY id DESC LIMIT 8").bind(from.id).all()).results;
    const chk = (await env.DB.prepare("SELECT id, credits, status, created FROM checks WHERE user_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 5").bind(from.id).all()).results;
    const msg = url.searchParams.get("msg"), paid = url.searchParams.get("paid");
    const card = String(env.CARD_INFO || "").trim(), num = (card.match(/[\d ]{16,23}/) || [""])[0].replace(/\s+/g, ""), holder = card.replace(/[\d ]{16,23}/, "").trim();
    return page("Balans", `<h1>Kabinet</h1>${tabs("balans")}
<style>.pk{display:flex;gap:8px;flex-wrap:wrap}.pk label{cursor:pointer}.pk input{display:none}.pk span{display:inline-block;padding:11px 16px;border:1.5px solid var(--line);border-radius:12px;font-weight:800;background:#fff}
.pk input:checked+span{border-color:var(--acc);background:#eef2ff;color:var(--acc)}.bal{font-size:34px;font-weight:900}.pm{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px}@media(max-width:760px){.pm{grid-template-columns:1fr}}
.cardno{font:700 22px ui-monospace,monospace;letter-spacing:2px;padding:12px 14px;background:#f5f7fc;border-radius:12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}</style>
${msg ? `<p class="note">${esc(msg)}</p>` : ""}${paid ? `<p class="note">To'lov yakunlangach, balans bir necha soniyada yangilanadi. Sahifani yangilang.</p>` : ""}
<div class="box"><span class="mut">Balansingiz</span><div class="bal">${fmt(me?.credits)}</div>
${chk.length ? `<p class="mut" style="font-size:14px">⏳ Tekshirilayotgan cheklar: ${chk.map(c => `#${c.id} (${som(c.credits)})`).join(", ")}</p>` : ""}</div>
<div class="pm">
<div class="box"><h2 style="margin-top:0">⚡ Click / Payme</h2>${autoPayOn(env) ? `<p class="mut">Avtomatik: to'lovdan so'ng balans darhol to'ladi, chek kerak emas.</p>
<form method="post" action="/kabinet/tolov"><b>1. Summani tanlang</b><div class="pk" style="margin:8px 0 14px">${pk.map((x, i) => `<label><input type="radio" name="pkg" value="${x.id}" ${i === 1 ? "checked" : ""}><span>${som(x.som)}</span></label>`).join("")}</div>
<b>2. To'lov usuli</b><div class="row" style="margin-top:8px">${clickOn(env) ? `<button class="btn" name="m" value="click">Click orqali</button>` : ""}${paymeOn(env) ? `<button class="btn" name="m" value="payme" style="background:#00b4c5">Payme orqali</button>` : ""}</div></form>`
  : `<p class="mut">Avtomatik to'lov tez orada ulanadi. Hozircha karta orqali to'lang →</p>`}</div>
<div class="box"><h2 style="margin-top:0">🏦 Kartaga o'tkazma</h2>${card ? `<p class="mut">Pulni kartaga o'tkazing va chek rasmini yuklang. Admin tekshirgach, balansga qo'shiladi.</p>
${num ? `<div class="cardno"><span>${esc(num.replace(/(\d{4})(?=\d)/g, "$1 "))}</span><button type="button" class="btn sm alt" onclick="navigator.clipboard.writeText('${num}');this.textContent='✅ Nusxalandi'">Nusxalash</button></div>` : ""}${holder ? `<p class="mut" style="margin:6px 0 14px">${esc(holder)}</p>` : ""}
<form method="post" action="/kabinet/chek" enctype="multipart/form-data"><b>1. O'tkazgan summangiz</b><div class="pk" style="margin:8px 0 14px">${pk.map((x, i) => `<label><input type="radio" name="pkg" value="${x.id}" ${i === 1 ? "checked" : ""}><span>${som(x.som)}</span></label>`).join("")}</div>
<b>2. Chek rasmi (skrinshot yoki PDF)</b><input class="in" type="file" name="file" accept="image/jpeg,image/png,image/webp,application/pdf" required style="margin:8px 0 14px">
<button class="btn wide">🧾 Chekni yuborish</button></form>` : `<p class="mut">Karta orqali to'lov hozircha yopiq.</p>`}</div></div>
${hist.length ? `<h2>So'nggi to'lovlar</h2><div class="box">${hist.map(h => `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)"><span>${esc(h.created || "")} · ${esc({ card: "Karta", click: "Click", payme: "Payme", stars: "Stars", promo: "Promokod" }[h.method] || h.method || "")}</span><b>+${som(h.credits)}</b></div>`).join("")}</div>` : ""}`, { me, user: true });
  }
  // Hujjatlarim
  const rows = (await env.DB.prepare("SELECT id, kind, title, created, vis, views FROM works WHERE user_id = ? ORDER BY id DESC LIMIT 200").bind(from.id).all()).results;
  const item = async w => { const v = w.vis || "private";
    return `<div class="card"><span class="k">${KINDS[w.kind]?.icon || "📄"} ${esc(KINDS[w.kind]?.label || w.kind)}</span><span class="t">${esc(w.title)}</span><span class="m">${esc(String(w.created || "").slice(0, 16))}${v !== "private" ? ` · 👁 ${w.views || 0}` : ""}</span>
<form method="post" action="/kabinet/vis" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px" onsubmit="return this.vis.value!=='public'||confirm('Ommaviy qilsangiz, barcha foydalanuvchilar bu materialni katalogda ko\\'radi. Davom etasizmi?')"><input type="hidden" name="id" value="${w.id}">
<select name="vis" onchange="this.form.requestSubmit()" style="padding:7px;border-radius:9px;border:1px solid var(--line)">${Object.entries(VIS).map(([k, x]) => `<option value="${k}"${k === v ? " selected" : ""}>${x.icon} ${x.label}</option>`).join("")}</select>
<a class="btn sm alt" href="/w/${w.id}">👁 Ochish</a><a class="btn sm alt" href="/w/${w.id}/fayl">⬇️</a></form></div>`; };
  return page("Hujjatlarim", `<h1>Kabinet</h1>${tabs("ishlar")}
<p class="mut">🔒 maxfiy — faqat siz · 🔗 havola orqali — havolani olgan odam · 🌍 ommaviy — katalogda hammaga</p>
${rows.length ? `<div class="grid">${(await Promise.all(rows.map(item))).join("")}</div>` : `<div class="empty">Hali hujjatlaringiz yo'q.<div class="row" style="justify-content:center"><a class="btn" href="/yaratish">✨ Birinchi materialni yaratish</a></div></div>`}`, { me, user: true });
}
