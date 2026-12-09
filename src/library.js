// Kutubxona: ishlarning ko'rinishi (maxfiy / havola orqali / ommaviy), muallif ismi, ommaviy katalog va ish sahifalari.
// Maxfiylik: muallif sifatida faqat o'qituvchi kiritgan ism ko'rinadi; Telegram ID, username va telefon hech qayerda chiqmaydi
// (muallif sahifasi manzili — ID dan olingan imzoli kalit, ID ni ochib bermaydi).
import { tg } from "./tg.js";
import { KINDS } from "./db.js";
import { roomFromPublic } from "./live/live.js";
import { sessionFrom } from "./site.js";

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
async function sign(env, s) {
  const k = await crypto.subtle.importKey("raw", enc.encode(env.BOT_TOKEN), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(s)));
}
export const workToken = async (env, id) => (await sign(env, `work:${id}`)).slice(0, 20);
export const authorKey = async (env, uid) => (await sign(env, `author:${uid}`)).slice(0, 12);

export const VIS = {
  private: { icon: "🔒", label: "Maxfiy", note: "faqat siz ko'rasiz" },
  link: { icon: "🔗", label: "Havola orqali", note: "havolani olgan odam ochadi, katalogda chiqmaydi" },
  public: { icon: "🌍", label: "Ommaviy", note: "katalogda hammaga ko'rinadi" },
};
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function origin(env) {
  const v = (await env.DB.prepare("SELECT v FROM kv WHERE k = 'app:url'").first())?.v || "";
  return v.replace(/\/app$/, "");
}
export async function workUrl(env, w) {
  const o = await origin(env);
  return w.vis === "public" ? `${o}/w/${w.id}` : `${o}/w/${w.id}?t=${await workToken(env, w.id)}`;
}

// Ish ostidagi tugmalar qatori: joriy holat belgilangan
export const visRow = (id, vis = "private") => Object.entries(VIS).map(([k, v]) => ({ text: `${vis === k ? "✅ " : ""}${v.icon} ${v.label}`, callback_data: `vis:${id}:${k}` }));

// ---------------- Bot: tugmalar va ism so'rash ----------------
// Qaytaradi: true — callback shu yerda ishlandi
export async function libraryCallback(env, cq, u, data, ack, say, saveDraft) {
  const chatId = cq.message.chat.id;
  let m = data.match(/^vis:(\d+):(private|link|public)$/);
  if (m) {
    const id = Number(m[1]), mode = m[2];
    const w = await env.DB.prepare("SELECT id, kind, title, vis FROM works WHERE id = ? AND user_id = ?").bind(id, u.id).first();
    if (!w) { await ack("Ish topilmadi"); return true; }
    if (mode === "public") {
      const me = await env.DB.prepare("SELECT display_name FROM users WHERE id = ?").bind(u.id).first();
      if (!me?.display_name) {
        await ack();
        await saveDraft(env, u.id, { kind: "name", step: "name", topic: "", opts: { publish: id } });
        await say(env, chatId, "👤 Ommaviy ishlar muallif ismi bilan chiqadi.\n\nIsmingizni yozing (masalan: Mohinur Karimova). Bu ism katalogda ko'rinadi; Telegram raqamingiz va ma'lumotlaringiz ko'rinmaydi.\n\nKeyin o'zgartirish: /profil");
        return true;
      }
      await ack();
      await confirmPublic(env, chatId, w, me.display_name, say);
      return true;
    }
    await setVis(env, w, mode);
    await ack(`${VIS[mode].icon} ${VIS[mode].label}`);
    await refreshButtons(env, cq, w.id, mode);
    if (mode === "link") await say(env, chatId, `🔗 «${w.title}» — havola orqali ochiladi:\n${await workUrl(env, { ...w, vis: "link" })}\n\nHavolani o'quvchilar yoki hamkasblaringizga yuboring. Katalogda chiqmaydi.`, { disable_web_page_preview: true });
    return true;
  }
  m = data.match(/^visok:(\d+)$/);
  if (m) {
    const w = await env.DB.prepare("SELECT id, kind, title, vis FROM works WHERE id = ? AND user_id = ?").bind(Number(m[1]), u.id).first();
    if (!w) { await ack("Ish topilmadi"); return true; }
    await setVis(env, w, "public");
    await ack("🌍 Ommaviy qilindi");
    await tg(env, "editMessageText", { chat_id: chatId, message_id: cq.message.message_id, disable_web_page_preview: true,
      text: `🌍 «${w.title}» endi ommaviy — katalogda hammaga ko'rinadi.\n\n${await workUrl(env, { ...w, vis: "public" })}\n\nYashirish: 📂 Mening ishlarim → ish → 🔒 Maxfiy` });
    return true;
  }
  if (data === "visno") { await ack("Bekor qilindi"); await tg(env, "deleteMessage", { chat_id: chatId, message_id: cq.message.message_id }); return true; }
  return false;
}

async function confirmPublic(env, chatId, w, name, say) {
  const what = w.kind === "oyin" ? "o'yiningizni ko'radi va o'ynaydi" : "ishingizni ko'radi va yuklab oladi";
  return say(env, chatId, `⚠️ «${w.title}»ni ommaviy qilasizmi?\n\nOmmaviy qilsangiz, botning barcha foydalanuvchilari siz tuzgan ${what}. Muallif sifatida «${name}» ko'rsatiladi.\n\nIstalgan vaqt yana maxfiy qilishingiz mumkin.`,
    { reply_markup: { inline_keyboard: [[{ text: "✅ Ha, ommaviy qilish", callback_data: `visok:${w.id}` }], [{ text: "❌ Yo'q", callback_data: "visno" }]] } });
}

async function setVis(env, w, mode) {
  await env.DB.prepare("UPDATE works SET vis = ?, pub_at = CASE WHEN ? = 'public' AND pub_at IS NULL THEN datetime('now') ELSE pub_at END WHERE id = ?").bind(mode, mode, w.id).run();
}
async function refreshButtons(env, cq, id, mode) {
  const kb = cq.message.reply_markup?.inline_keyboard || [];
  const rows = kb.map(r => r.some(b => String(b.callback_data || "").startsWith(`vis:${id}:`)) ? visRow(id, mode) : r);
  await tg(env, "editMessageReplyMarkup", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: { inline_keyboard: rows } });
}

// Ism kiritildi (draft step "name"). Qaytaradi: true — xabar shu yerda ishlandi
export async function libraryText(env, chatId, u, d, text, say, clearDraft) {
  if (d?.step !== "name") return false;
  const name = String(text || "").replace(/\s+/g, " ").trim();
  if (!name || name.startsWith("/")) { await clearDraft(env, u.id); return false; }
  if (name.length < 3 || name.length > 40 || /https?:|@|\d{5,}/.test(name)) {
    await say(env, chatId, "✍️ Ism 3–40 harfdan iborat bo'lsin, havola, @username yoki telefon raqamisiz. Qayta yozing:");
    return true;
  }
  await clearDraft(env, u.id);
  await env.DB.prepare("UPDATE users SET display_name = ?, akey = ? WHERE id = ?").bind(name, await authorKey(env, u.id), u.id).run();
  await say(env, chatId, `✅ Muallif ismi saqlandi: «${name}»`);
  const id = d.opts?.publish;
  if (id) {
    const w = await env.DB.prepare("SELECT id, kind, title, vis FROM works WHERE id = ? AND user_id = ?").bind(id, u.id).first();
    if (w) await confirmPublic(env, chatId, w, name, say);
  }
  return true;
}

export async function askName(env, chatId, u, say, saveDraft) {
  const me = await env.DB.prepare("SELECT display_name FROM users WHERE id = ?").bind(u.id).first();
  await saveDraft(env, u.id, { kind: "name", step: "name", topic: "", opts: {} });
  return say(env, chatId, `👤 Profil\n\nMuallif ismi: ${me?.display_name ? `«${me.display_name}»` : "kiritilmagan"}\n\nYangi ismni yozing — ommaviy ishlaringiz shu ism bilan chiqadi.\nBekor qilish: /bekor`);
}

// ---------------- Sayt: /katalog, /w/<id>, /m/<kalit> ----------------
const KIND_ORDER = ["oyin", "pres", "test", "dars", "tarqatma", "konspekt", "referat", "mustaqil", "kurs", "esse", "toplam"];
export const page = (title, body, o = {}) => new Response(`<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} — EduCore</title>
<style>
:root{--ink:#1d2433;--mut:#5d6b82;--line:#e3e8f0;--acc:#d62828;--bg:#f6f7fb}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:var(--bg)}
a{color:inherit}header{background:#111;color:#fff;padding:14px 18px;display:flex;gap:16px;align-items:center;flex-wrap:wrap}
header b{font-size:19px}header a{color:#fff;text-decoration:none;opacity:.85}header a:hover{opacity:1}
main{max-width:1080px;margin:0 auto;padding:20px 16px 48px}h1{font-size:26px;margin:4px 0 6px}.mut{color:var(--mut)}
.f{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.f a{padding:6px 12px;border:1px solid var(--line);border-radius:20px;background:#fff;text-decoration:none;font-size:14px}
.f a.on{background:var(--ink);color:#fff;border-color:var(--ink)}
form.q{display:flex;gap:8px;margin:10px 0}form.q input{flex:1;padding:10px 12px;border:1px solid var(--line);border-radius:10px;font-size:15px}
form.q button,.btn{padding:10px 16px;border:0;border-radius:10px;background:var(--acc);color:#fff;font-weight:600;text-decoration:none;display:inline-block;cursor:pointer}
.btn.alt{background:#fff;color:var(--ink);border:1px solid var(--line)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px 16px;text-decoration:none;display:flex;flex-direction:column;gap:6px}
.card:hover{border-color:#b9c3d6}.k{font-size:13px;color:var(--acc);font-weight:600}.t{font-weight:700;font-size:16px;line-height:1.3}.m{font-size:13px;color:var(--mut)}
.box{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px}.row{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
iframe{width:100%;height:78vh;border:1px solid var(--line);border-radius:14px;background:#fff;margin-top:14px}
.empty{padding:40px;text-align:center;color:var(--mut)}
</style></head><body><header><a href="/" style="opacity:1"><b>EduCore</b></a><a href="/yaratish">✨ Yaratish</a><a href="/katalog">Katalog</a><a href="/katalog?k=oyin">O'yinlar</a><a href="/mening">Mening ishlarim</a></header><main>${body}</main></body></html>`,
  { headers: { "content-type": "text/html; charset=utf-8", "cache-control": o.user ? "private, no-store" : "public, max-age=60" } });

const card = w => `<a class="card" href="/w/${w.id}"><span class="k">${KINDS[w.kind]?.icon || "📄"} ${esc(KINDS[w.kind]?.label || w.kind)}</span><span class="t">${esc(w.title)}</span><span class="m">${esc(w.display_name || "Muallif")} · 👁 ${w.views || 0}</span></a>`;

export async function handleLibrary(request, env, url) {
  const p = url.pathname;
  if (p === "/katalog" || p === "/katalog/") {
    const k = KINDS[url.searchParams.get("k")] ? url.searchParams.get("k") : "", q = String(url.searchParams.get("q") || "").trim().slice(0, 60);
    const where = ["w.vis = 'public'"], args = [];
    if (k) { where.push("w.kind = ?"); args.push(k); }
    if (q) { where.push("w.title LIKE ?"); args.push(`%${q}%`); }
    const rows = (await env.DB.prepare(`SELECT w.id, w.kind, w.title, w.views, u.display_name FROM works w JOIN users u ON u.id = w.user_id WHERE ${where.join(" AND ")} ORDER BY w.views DESC, w.id DESC LIMIT 60`).bind(...args).all()).results;
    const tabs = [`<a href="/katalog${q ? `?q=${encodeURIComponent(q)}` : ""}" class="${k ? "" : "on"}">Hammasi</a>`,
      ...KIND_ORDER.map(x => `<a href="/katalog?k=${x}${q ? `&q=${encodeURIComponent(q)}` : ""}" class="${k === x ? "on" : ""}">${KINDS[x].icon} ${esc(KINDS[x].label)}</a>`)].join("");
    return page("Katalog", `<h1>Ommaviy materiallar</h1><p class="mut">O'qituvchilar ulashgan o'yinlar, prezentatsiyalar va boshqa materiallar. O'ynash va ko'rish bepul.</p>
<form class="q" action="/katalog"><input name="q" value="${esc(q)}" placeholder="Mavzu bo'yicha qidirish">${k ? `<input type="hidden" name="k" value="${k}">` : ""}<button>Qidirish</button></form>
<nav class="f">${tabs}</nav>${rows.length ? `<div class="grid">${rows.map(card).join("")}</div>` : `<div class="empty">Hozircha bu bo'limda ommaviy material yo'q.</div>`}`);
  }
  let m = p.match(/^\/m\/([0-9a-f]{12})$/);
  if (m) {
    const a = await env.DB.prepare("SELECT id, display_name FROM users WHERE akey = ?").bind(m[1]).first();
    if (!a?.display_name) return new Response("Topilmadi", { status: 404 });
    const rows = (await env.DB.prepare("SELECT w.id, w.kind, w.title, w.views, ? AS display_name FROM works w WHERE w.user_id = ? AND w.vis = 'public' ORDER BY w.id DESC LIMIT 100").bind(a.display_name, a.id).all()).results;
    const views = rows.reduce((s, r) => s + (r.views || 0), 0);
    return page(a.display_name, `<h1>${esc(a.display_name)}</h1><p class="mut">${rows.length} ta ommaviy material · jami 👁 ${views} marta ko'rilgan</p>${rows.length ? `<div class="grid">${rows.map(card).join("")}</div>` : `<div class="empty">Ommaviy material yo'q.</div>`}`);
  }
  m = p.match(/^\/w\/(\d+)(\/(fayl|oyin|jonli))?$/);
  if (m) {
    const w = await env.DB.prepare("SELECT w.*, u.display_name, u.akey FROM works w JOIN users u ON u.id = w.user_id WHERE w.id = ?").bind(Number(m[1])).first();
    const tok = url.searchParams.get("t") || "";
    const mine = w && (await sessionFrom(env, request))?.id === w.user_id; // egasi o'z maxfiy ishini ham ochadi
    const ok = w && (mine || w.vis === "public" || (w.vis === "link" && tok === await workToken(env, w.id)));
    if (!ok) return page("Topilmadi", `<div class="empty">Bu material topilmadi yoki muallif uni yashirgan.</div>`);
    const qs = w.vis === "public" || mine ? "" : `?t=${tok}`;
    if (m[3] === "jonli") { // sinf bilan jonli o'ynash: o'qituvchi ekrani ochiladi (faqat POST — havola ko'ruvchi botlar xona ochmasin)
      if (request.method !== "POST") return Response.redirect(`${url.origin}/w/${w.id}${qs}`, 303);
      const r = await roomFromPublic(env, w);
      if (r.error) return page("Jonli rejim", `<div class="empty">${esc(r.error)}</div>`);
      return Response.redirect(`${url.origin}${r.host}`, 303);
    }
    if (m[3]) { // fayl yoki o'yin HTML — Telegram'dan
      const f = await tg(env, "getFile", { file_id: w.file_id });
      if (!f.ok) return new Response("Fayl topilmadi", { status: 404 });
      const r = await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${f.result.file_path}`);
      const name = String(w.file_name || "fayl").replace(/[^\p{L}\p{N} ._-]/gu, "");
      return new Response(r.body, { headers: m[3] === "oyin"
        ? { "content-type": "text/html; charset=utf-8", "cache-control": "private, max-age=600" }
        : { "content-type": r.headers.get("content-type") || "application/octet-stream", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`, "cache-control": "private, max-age=600" } });
    }
    await env.DB.prepare("UPDATE works SET views = COALESCE(views, 0) + 1 WHERE id = ?").bind(w.id).run();
    const isGame = w.kind === "oyin" && /\.html?$/i.test(w.file_name || "");
    const author = w.display_name ? (w.vis === "public" && w.akey ? `<a href="/m/${w.akey}">${esc(w.display_name)}</a>` : esc(w.display_name)) : "Muallif";
    return page(w.title, `<div class="box"><span class="k">${KINDS[w.kind]?.icon || "📄"} ${esc(KINDS[w.kind]?.label || w.kind)}</span><h1>${esc(w.title)}</h1>
<p class="mut">Muallif: ${author} · ${esc(String(w.created || "").slice(0, 10))} · 👁 ${(w.views || 0) + 1}</p>
<div class="row">${isGame ? `<a class="btn" href="/w/${w.id}/oyin${qs}" target="_blank">▶️ To'liq ekranda o'ynash</a>` : ""}${env.LIVE && w.data && ["oyin", "test"].includes(w.kind) ? `<form method="post" action="/w/${w.id}/jonli${qs}" style="margin:0"><button class="btn alt">🔴 Sinf bilan jonli (telefondan)</button></form>` : ""}<a class="btn ${isGame ? "alt" : ""}" href="/w/${w.id}/fayl${qs}">⬇️ Yuklab olish</a></div></div>
${isGame ? `<iframe src="/w/${w.id}/oyin${qs}" allow="fullscreen" loading="lazy"></iframe>` : ""}`);
  }
  return null;
}
