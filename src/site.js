// EduCore sayti: Telegram orqali kirish (Login Widget), sessiya cookie, bosh sahifa, yaratish markazi (/yaratish — Mini App sahifasi),
// «Mening ishlarim» (ko'rinishni boshqarish) va profil (muallif ismi).
// Maxfiylik: cookie'da faqat imzolangan foydalanuvchi raqami; sahifalarda Telegram ID/username ko'rsatilmaydi.
import APP_HTML from "./app.html";
import { getUser, KINDS } from "./db.js";
import { page, esc, VIS, workUrl, authorKey } from "./library.js";

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const hmacHex = async (key, s) => hex(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", typeof key === "string" ? enc.encode(key) : key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc.encode(s)));
const DAYS = 30;

// ---------------- Sessiya ----------------
async function makeCookie(env, uid) {
  const exp = Math.floor(Date.now() / 1000) + DAYS * 86400, v = `${uid}.${exp}`;
  return `ec=${v}.${(await hmacHex(env.BOT_TOKEN, `sess:${v}`)).slice(0, 32)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}
// Telegram «from» ko'rinishida foydalanuvchi (miniapp API ham shuni kutadi) yoki null
export async function sessionFrom(env, request) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)ec=(\d+)\.(\d+)\.([0-9a-f]{32})/);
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
const safeNext = n => (/^\/[a-z0-9/_-]*$/i.test(n || "") ? n : "/yaratish");
const redirect = (to, cookie) => new Response(null, { status: 303, headers: { location: to, ...(cookie ? { "set-cookie": cookie } : {}) } });

// ---------------- Marshrutlar ----------------
export async function handleSite(request, env, url) {
  const p = url.pathname;
  if (p === "/kirish") {
    if (await sessionFrom(env, request)) return redirect(safeNext(url.searchParams.get("next")));
    const bot = (await env.DB.prepare("SELECT v FROM kv WHERE k = 'bot:username'").first())?.v || "";
    const next = safeNext(url.searchParams.get("next"));
    return page("Kirish", `<div class="box" style="max-width:520px;margin:24px auto;text-align:center"><h1>EduCore'ga kirish</h1>
<p class="mut">Telegram hisobingiz bilan kiring — parol kerak emas. Botdagi balansingiz, ishlaringiz va sozlamalaringiz shu yerda ham bo'ladi.</p>
<div style="margin:22px 0">${bot ? `<script async src="https://telegram.org/js/telegram-widget.js?22" data-telegram-login="${esc(bot)}" data-size="large" data-radius="12" data-auth-url="/auth/tg?next=${encodeURIComponent(next)}" data-request-access="write"></script>` : "Bot sozlanmagan"}</div>
<p class="mut" style="font-size:14px">Telegram raqamingiz va ma'lumotlaringiz saytda hech kimga ko'rsatilmaydi.</p></div>`);
  }
  if (p === "/auth/tg") {
    const from = await verifyLogin(env, url.searchParams);
    if (!from?.id) return page("Kirish", `<div class="empty">Kirish tasdiqlanmadi. <a href="/kirish">Qayta urinib ko'ring</a>.</div>`);
    const u = await getUser(env, from);
    if (u.blocked) return page("Kirish", `<div class="empty">⛔ Hisob bloklangan.</div>`);
    const next = safeNext(url.searchParams.get("next"));
    const me = await env.DB.prepare("SELECT display_name FROM users WHERE id = ?").bind(u.id).first();
    return redirect(me?.display_name ? next : `/profil?next=${encodeURIComponent(next)}`, await makeCookie(env, u.id));
  }
  if (p === "/chiqish") return redirect("/", "ec=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax");

  const from = await sessionFrom(env, request);
  if (p === "/yaratish") {
    if (!from) return redirect(`/kirish?next=/yaratish`);
    return new Response(APP_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });
  }
  if (p === "/profil") {
    if (!from) return redirect(`/kirish?next=/profil`);
    const next = safeNext(url.searchParams.get("next") || "/mening");
    let err = "";
    if (request.method === "POST") {
      const name = String((await request.formData()).get("name") || "").replace(/\s+/g, " ").trim();
      if (name.length < 3 || name.length > 40 || /https?:|@|\d{5,}/.test(name)) err = "Ism 3–40 harfdan iborat bo'lsin, havola, @username yoki telefon raqamisiz.";
      else { await env.DB.prepare("UPDATE users SET display_name = ?, akey = ? WHERE id = ?").bind(name, await authorKey(env, from.id), from.id).run(); return redirect(next); }
    }
    const me = await env.DB.prepare("SELECT display_name FROM users WHERE id = ?").bind(from.id).first();
    return page("Profil", `<div class="box" style="max-width:520px;margin:24px auto"><h1>Profil</h1><p class="mut">Muallif ismingiz — ommaviy materiallaringiz shu ism bilan katalogda chiqadi.</p>
${err ? `<p style="color:#d62828">${esc(err)}</p>` : ""}<form method="post" class="q" action="/profil?next=${encodeURIComponent(next)}"><input name="name" required minlength="3" maxlength="40" value="${esc(me?.display_name || "")}" placeholder="Masalan: Mohinur Karimova"><button>Saqlash</button></form></div>`, { user: true });
  }
  if (p === "/mening" || p === "/mening/vis") {
    if (!from) return redirect(`/kirish?next=/mening`);
    if (p === "/mening/vis" && request.method === "POST") {
      const f = await request.formData(), id = Number(f.get("id")), vis = String(f.get("vis"));
      if (VIS[vis]) {
        const me = await env.DB.prepare("SELECT display_name FROM users WHERE id = ?").bind(from.id).first();
        if (vis === "public" && !me?.display_name) return redirect(`/profil?next=/mening`);
        await env.DB.prepare("UPDATE works SET vis = ?, pub_at = CASE WHEN ? = 'public' AND pub_at IS NULL THEN datetime('now') ELSE pub_at END WHERE id = ? AND user_id = ?").bind(vis, vis, id, from.id).run();
      }
      return redirect("/mening");
    }
    const rows = (await env.DB.prepare("SELECT id, kind, title, created, vis, views FROM works WHERE user_id = ? ORDER BY id DESC LIMIT 200").bind(from.id).all()).results;
    const me = await env.DB.prepare("SELECT display_name, credits FROM users WHERE id = ?").bind(from.id).first();
    const item = async w => { const v = w.vis || "private";
      return `<div class="card"><span class="k">${KINDS[w.kind]?.icon || "📄"} ${esc(KINDS[w.kind]?.label || w.kind)}</span><span class="t">${esc(w.title)}</span><span class="m">${esc(String(w.created || "").slice(0, 10))} · 👁 ${w.views || 0}</span>
<form method="post" action="/mening/vis" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px" onsubmit="return this.vis.value!=='public'||confirm('Ommaviy qilsangiz, barcha foydalanuvchilar bu materialni ko\\'radi va o\\'ynaydi. Muallif: ${esc(me?.display_name || "")}. Davom etamizmi?')"><input type="hidden" name="id" value="${w.id}">
<select name="vis" onchange="this.form.requestSubmit()" style="padding:6px;border-radius:8px;border:1px solid var(--line)">${Object.entries(VIS).map(([k, x]) => `<option value="${k}"${k === v ? " selected" : ""}>${x.icon} ${x.label}</option>`).join("")}</select>
<a class="btn alt" style="padding:6px 12px" href="${v === "private" ? `/w/${w.id}` : esc(await workUrl(env, { id: w.id, vis: v }))}">Ochish</a></form></div>`; };
    return page("Mening ishlarim", `<h1>Mening ishlarim</h1><p class="mut">Muallif: <b>${esc(me?.display_name || "kiritilmagan")}</b> · <a href="/profil">o'zgartirish</a> · Balans: ${Number(me?.credits || 0).toLocaleString("ru")} so'm · <a href="/chiqish">Chiqish</a></p>
<p class="mut">🔒 maxfiy — faqat siz · 🔗 havola orqali — havolani olgan odam · 🌍 ommaviy — katalogda hammaga</p>
<div class="row" style="margin:6px 0 16px"><a class="btn" href="/yaratish">✨ Yangi material yaratish</a></div>
${rows.length ? `<div class="grid">${(await Promise.all(rows.map(item))).join("")}</div>` : `<div class="empty">Hali ishlaringiz yo'q.</div>`}`, { user: true });
  }
  if (p === "/" || p === "") {
    const top = (await env.DB.prepare("SELECT w.id, w.kind, w.title, w.views, u.display_name FROM works w JOIN users u ON u.id = w.user_id WHERE w.vis = 'public' ORDER BY w.views DESC, w.id DESC LIMIT 6").all()).results;
    const feats = [["📊", "Prezentatsiya", "Reja bo'yicha, 5 ta explaining slayd, xarita va Venn+SWOT bilan tayyor PowerPoint"], ["🎮", "17 xil sinf o'yini", "Portret va buyum rasmlari bilan; o'quvchilar telefondan jonli qatnashadi"], ["📋", "Dars ishlanmasi", "Bosqichlar, interfaol metodlar va baholash mezonlari bilan"], ["🧪", "Test va tarqatma", "Darajali testlar, kartochkalar va tarqatma materiallar"]];
    return page("O'qituvchilar uchun AI platforma", `<section style="padding:26px 0 10px"><h1 style="font-size:clamp(30px,5vw,46px);line-height:1.1;margin:0 0 10px">Darsga material — 2 daqiqada</h1>
<p class="mut" style="font-size:18px;max-width:640px">EduCore — o'qituvchilar uchun AI platforma: prezentatsiya, o'yin, test va dars ishlanmasini yarating, saqlang va hamkasblaringiz bilan ulashing.</p>
<div class="row"><a class="btn" href="/yaratish">✨ Yaratishni boshlash</a><a class="btn alt" href="/katalog">🌍 Katalog</a></div></section>
<div class="grid" style="margin:22px 0">${feats.map(([i, t, d]) => `<div class="card"><span style="font-size:30px">${i}</span><span class="t">${t}</span><span class="m">${d}</span></div>`).join("")}</div>
${top.length ? `<h2>Ommabop materiallar</h2><div class="grid">${top.map(w => `<a class="card" href="/w/${w.id}"><span class="k">${KINDS[w.kind]?.icon || "📄"} ${esc(KINDS[w.kind]?.label || w.kind)}</span><span class="t">${esc(w.title)}</span><span class="m">${esc(w.display_name || "Muallif")} · 👁 ${w.views || 0}</span></a>`).join("")}</div><p><a href="/katalog">Barcha materiallar →</a></p>` : ""}`);
  }
  return null;
}
