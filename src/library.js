// Kutubxona: ishlarning ko'rinishi (maxfiy / havola orqali / ommaviy), muallif ismi, ommaviy katalog va ish sahifalari.
// Maxfiylik: muallif sifatida faqat o'qituvchi kiritgan ism ko'rinadi; Telegram ID, username va telefon hech qayerda chiqmaydi
// (muallif sahifasi manzili — ID dan olingan imzoli kalit, ID ni ochib bermaydi).
import { tg } from "./tg.js";
import { KINDS } from "./db.js";
import { buildGame, GAMES } from "./game.js";
import { roomFromPublic } from "./live/live.js";
import { sessionFrom } from "./site.js";

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
async function sign(env, s) {
  const k = await crypto.subtle.importKey("raw", enc.encode(env.BOT_TOKEN), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(s)));
}
export const workToken = async (env, id) => (await sign(env, `work:${id}`)).slice(0, 20);
// O'yin faqat brauzerda: imzoli havola (maxfiy o'yin ham shu havola bilan ochiladi)
export const playToken = async (env, id, uid) => (await sign(env, `game:${id}:${uid}`)).slice(0, 24);
export const playUrl = async (env, w) => `${await origin(env)}/play/${w.id}?t=${await playToken(env, w.id, w.user_id)}`;
// O'yin HTML'i har ochilganda saqlangan ma'lumotdan eng so'nggi dvigatel bilan qayta yig'iladi; ma'lumot bo'lmasa — eski fayl
export async function gameHtml(env, w, base) {
  let st = null; try { st = JSON.parse(w.data || "null"); } catch {}
  if (st?.d) { const o = st.opts || {}, gid = GAMES[o.game] ? o.game : "kim";
    try { return buildGame(gid, st.d, { ...o, lang: st.lang || o.lang, imgBase: base }).html; } catch {} }
  const f = await tg(env, "getFile", { file_id: w.file_id });
  if (!f.ok) return null;
  return (await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${f.result.file_path}`)).text();
}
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

// ---------------- Muallif kasbi va ish joyi (profil) ----------------
export const ROLES = ["O'qituvchi", "O'quv markazi o'qituvchisi", "Repetitor", "Tarbiyachi", "Talaba", "O'quvchi", "Boshqa"];
export const ORG_TYPES = ["Maktab", "Ixtisoslashtirilgan maktab", "Prezident maktabi", "Litsey", "Kollej", "Texnikum", "O'quv markazi", "Bog'cha", "Oliy ta'lim (OTM)"];
export const REGIONS = ["Toshkent sh.", "Toshkent viloyati", "Andijon", "Buxoro", "Farg'ona", "Jizzax", "Xorazm", "Namangan", "Navoiy", "Qashqadaryo", "Qoraqalpog'iston", "Samarqand", "Sirdaryo", "Surxondaryo"];
// «Tarix o'qituvchisi · 45-maktab, Toshkent sh.» — ommaviy ishlarda muallif ostida chiqadigan qator
export function credLine(u) {
  const role = String(u.role || ""), sub = String(u.subject || "").trim();
  let who = "";
  if (/o'qituvchi/i.test(role)) who = sub ? `${sub} o'qituvchisi` : role;
  else if (role === "Repetitor") who = sub ? `${sub} repetitori` : "Repetitor";
  else if (role && role !== "Boshqa") who = role;
  let org = String(u.org_name || "").trim();
  const t = String(u.org_type || "");
  if (org && t && !new RegExp(t.split(" ")[0].slice(0, 5), "i").test(org)) org = `${org} (${t.toLowerCase()})`;
  if (!org) org = t;
  const place = [org, u.region].filter(Boolean).join(", ");
  return [who, place].filter(Boolean).join(" · ").slice(0, 120);
}

// Birlashtirilgan bo'limlar uchun yuqori tablar (bitta bo'lim — ikki sahifa)
const HUBS = { games: [["/oyinlar", "🎮 Sinf o'yinlari"], ["/toplamlar", "🧩 To'plamlar va testlar"], ["/matematika", "🧮 Matematika"]], lib: [["/katalog", "🌍 Ommaviy materiallar"], ["/namunalar", "👀 Namunalar"]] };
export const hubTabs = (g, cur) => `<div class="hub" role="tablist">${HUBS[g].map(([h, l]) => `<a href="${h}" role="tab"${h === cur ? ' class="on" aria-selected="true"' : ""}>${l}</a>`).join("")}</div>`;
export const page = (title, body, o = {}) => (o.path = o.path || String(o.canonical || "").replace(/^https?:\/\/[^/]+/, "").split("?")[0], new Response(`<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.fullTitle || title + " — EdCore")}</title>
<meta name="description" content="${esc(o.desc || "EdCore — o'qituvchilar va talabalar uchun platforma: prezentatsiya, mustaqil ish, referat, kurs ishi va sinf o'yinlari bir necha daqiqada.")}">
${o.canonical ? `<link rel="canonical" href="https://edcore.uz${o.canonical}">` : ""}<meta property="og:site_name" content="EdCore"><meta property="og:type" content="website">
<meta property="og:title" content="${esc(o.fullTitle || title + " — EdCore")}"><meta property="og:description" content="${esc(o.desc || "O'qituvchilar va talabalar uchun platforma")}">
${o.canonical ? `<meta property="og:url" content="https://edcore.uz${o.canonical}">` : ""}<meta property="og:image" content="https://edcore.uz/art/site/og.jpg"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#3a5bff"><link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="48x48" href="/art/brand/mark-48.png"><link rel="icon" type="image/png" sizes="96x96" href="/art/brand/mark-96.png"><link rel="icon" type="image/png" sizes="192x192" href="/art/brand/mark-192.png"><link rel="apple-touch-icon" href="/art/brand/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Nunito:wght@700;800;900&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
${o.head || ""}
<style>${SITE_CSS}</style></head><body>
<header class="top"><div class="wrap"><details class="mnav"><summary aria-label="Menyu"><span></span><span></span><span></span></summary><div class="bd" onclick="this.parentNode.open=false"></div><div class="sheet">
<div class="dh"><a class="logo" href="/" aria-label="Edcore — bosh sahifa"><img src="/art/brand/logo.webp" alt="Edcore" width="129" height="34"></a><button type="button" class="dx" aria-label="Yopish" onclick="this.closest('details').open=false">✕</button></div>
${o.me ? `<a class="mu" href="/kabinet">${avHtml(o.me)}<span><b>${esc(o.me.display_name || o.me.name || "Kabinet")}</b><small>${Number(o.me.plan_until || 0) > Date.now() && o.me.plan_left > 0 ? `📦 ${o.me.plan_left} ta material qoldi` : "Obuna yo'q"}</small></span><em>›</em></a>` : `<a class="mu guest" href="/kirish"><i>👤</i><span><b>Kirish</b><small>Google orqali · 1 ta material bepul</small></span><em>›</em></a>`}
<form class="hs ms" action="/qidiruv" role="search" onclick="event.stopPropagation()"><input name="q" placeholder="🔎 Mavzu, darslik, o'yin…" autocomplete="off" enterkeyhint="search" aria-label="Qidiruv"></form>
<a class="btn wide dn" href="/yaratish">✨ Yangi material yaratish</a>
<small class="sh">O'qituvchilarga</small><a class="ln" href="/darsliklar"><b>📚</b>Darsliklar — dars tayyorlash<em>›</em></a><a class="ln" href="/oyinlar"><img src="/art/site/ic-oyinlar.webp" alt="" loading="lazy">Sinf o'yinlari<em>›</em></a><a class="ln" href="/toplamlar"><b>🧩</b>Savol to'plamlari va testlar<em>›</em></a><a class="ln" href="/prezentatsiya"><img src="/art/site/ic-prezentatsiya.webp" alt="" loading="lazy">Prezentatsiya<em>›</em></a>
<small class="sh">Talabalarga</small>${[["mustaqil-ish", "Mustaqil ish"], ["referat", "Referat"], ["kurs-ishi", "Kurs ishi"]].map(([sl, l]) => `<a class="ln" href="/${sl}"><img src="/art/site/ic-${sl}.webp" alt="" loading="lazy">${l}<em>›</em></a>`).join("")}
<small class="sh">Kutubxona</small><a class="ln" href="/katalog"><b>🗂</b>Ommaviy materiallar<em>›</em></a><a class="ln" href="/namunalar"><b>👀</b>Namunalar<em>›</em></a><a class="ln" href="/yangiliklar"><b>📢</b>Yangiliklar<em>›</em></a><a class="ln" href="/aloqa"><b>💬</b>Aloqa va yordam<em>›</em></a>
${o.me ? `<small class="sh">Kabinet</small><a class="ln" href="/kabinet"><b>🏠</b>Bosh panel<em>›</em></a><a class="ln" href="/kabinet?t=ishlar"><b>📁</b>Hujjatlarim<em>›</em></a><a class="ln" href="/kabinet?t=balans"><b>📦</b>Obuna<em>›</em></a><a class="ln" href="/kabinet?t=profil"><b>👤</b>Profil<em>›</em></a>` : `<small class="sh">Boshqa</small><a class="ln" href="/#narx"><b>📦</b>Obuna narxlari<em>›</em></a>`}
<div class="df"><a href="/maxfiylik">Maxfiylik</a> · <a href="/shartlar">Shartlar</a>${o.me ? ` · <a href="/chiqish" style="color:#c0392b">Chiqish</a>` : ""}</div></div></details><a class="logo" href="/" aria-label="Edcore — bosh sahifa"><img src="/art/brand/logo.webp" alt="Edcore" width="129" height="34"></a>
<nav>${[["/darsliklar", "📚 Darsliklar", /^\/(darslik|mavzu|kitob)/], ["/oyinlar", "🎮 O'yin va testlar", /^\/(oyinlar|toplam)/], ["/katalog", "🗂 Kutubxona", /^\/(katalog|namunalar|w\/|m\/)/]].map(([h, l, re]) => `<a href="${h}"${re.test(o.path || "") ? ' class="on"' : ""}>${l}</a>`).join("")}<details class="dd"><summary${/^\/(mustaqil-ish|referat|kurs-ishi|prezentatsiya)/.test(o.path || "") ? ' class="on"' : ""}>🎓 Talabalarga</summary><div><a href="/mustaqil-ish">📝 Mustaqil ish</a><a href="/referat">📄 Referat</a><a href="/kurs-ishi">🎓 Kurs ishi</a><a href="/prezentatsiya">📊 Prezentatsiya</a></div></details></nav><form class="hs" action="/qidiruv" role="search"><input name="q" placeholder="🔎 Qidirish…" autocomplete="off" enterkeyhint="search" aria-label="Qidiruv"></form><a class="srb" href="/qidiruv" aria-label="Qidiruv">🔎</a><a class="btn sm alt yr" href="/yaratish">✨ Yaratish</a>
${o.me ? `<a class="chip" href="/kabinet?t=balans">${Number(o.me.plan_until || 0) > Date.now() && o.me.plan_left > 0 ? `📦 ${o.me.plan_left} ta` : `💰 ${Number(o.me.credits || 0).toLocaleString("ru-RU").replace(/,/g, " ")} so'm`}</a><a class="btn sm" href="/kabinet">Kabinet</a>` : `<a class="btn sm" href="/kabinet">Kabinet</a>`}
</div></header>
<main class="${o.full ? "" : "wrap"}">${body}</main><script>${SUGGEST_JS}</script><script>(()=>{const d=document.querySelector(".mnav");if(d)d.addEventListener("toggle",()=>{document.body.style.overflow=d.open?"hidden":""})})()</script>
<footer><div class="wrap"><div><a class="logo" href="/" aria-label="Edcore — bosh sahifa"><img src="/art/brand/logo.webp" alt="Edcore" width="129" height="34"></a><p class="mut" style="margin:8px 0 0">O'qituvchilar uchun darslik asosida dars tayyorlash platformasi.<br>Talabalarga — mustaqil ish, referat va kurs ishi.</p></div>
<div class="fl" style="flex-direction:column;gap:6px"><b>O'qituvchilarga</b><a href="/darsliklar">Darsliklar</a><a href="/oyinlar">Sinf o'yinlari</a><a href="/toplamlar">Savol to'plamlari</a><a href="/prezentatsiya">Prezentatsiya</a></div><div class="fl" style="flex-direction:column;gap:6px"><b>Talabalarga</b><a href="/mustaqil-ish">Mustaqil ish</a><a href="/referat">Referat</a><a href="/kurs-ishi">Kurs ishi</a></div><div class="fl" style="flex-direction:column;gap:6px"><b>EdCore</b><a href="/katalog">Kutubxona</a><a href="/namunalar">Namunalar</a><a href="/yangiliklar">Yangiliklar</a><a href="/aloqa">Aloqa va yordam</a><a href="/kabinet">Kabinet</a><a href="/maxfiylik">Maxfiylik siyosati</a><a href="/shartlar">Foydalanish shartlari</a></div></div><div class="wrap mut" style="margin-top:18px;font-size:13px">© 2026 EdCore · edcore.uz</div></footer>${o.tail || ""}</body></html>`,
  { status: o.status || 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": o.user || o.me || o.status ? "private, no-store" : "public, max-age=60" } }));

// Qidiruv takliflari: [data-qs] va sarlavhadagi qidiruv maydonlari uchun
const SUGGEST_JS = "(()=>{const E=s=>String(s).replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));document.querySelectorAll('[data-qs] input,form.hs input').forEach(inp=>{const f=inp.closest('form'),box=document.createElement('div');box.className='qsd';f.style.position='relative';f.appendChild(box);let t,last='';const hide=()=>{box.style.display='none'};inp.addEventListener('input',()=>{clearTimeout(t);const v=inp.value.trim();if(v.length<2){last='';hide();return}t=setTimeout(()=>{if(v===last){box.style.display='block';return}last=v;fetch('/qidiruv?f=json&q='+encodeURIComponent(v)).then(r=>r.json()).then(d=>{if(inp.value.trim()!==v)return;box.innerHTML=(d.items.length?d.items.map(i=>'<a href=\"'+E(i.u)+'\">'+(i.img?'<img src=\"'+E(i.img)+'\" alt=\"\">':'<i>'+E(i.ic)+'</i>')+'<span><b>'+E(i.t)+'</b><small>'+E(i.s)+'</small></span></a>').join(''):'<p>Hech narsa topilmadi</p>')+'<a class=\"all\" href=\"/qidiruv?q='+encodeURIComponent(v)+'\">Barcha natijalar →</a>';box.style.display='block'}).catch(()=>{})},220)});inp.addEventListener('focus',()=>{if(last&&inp.value.trim()===last)box.style.display='block'});document.addEventListener('click',e=>{if(!f.contains(e.target))hide()});inp.addEventListener('keydown',e=>{if(e.key==='Escape')hide()})})})()";

export const SITE_CSS = `:root{--ink:#14213d;--mut:#5d6b82;--line:#e4e9f2;--acc:#3a5bff;--acc2:#7c4dff;--org:#ff8a00;--pink:#ff4d8d;--grn:#12b76a;--yel:#ffc53d;--bg:#f6f8ff;--ok:#16a34a;--bad:#dc2626}
h1,h2,h3,.logo,.btn{font-family:Nunito,Inter,system-ui,sans-serif}
*{box-sizing:border-box}body{margin:0;overflow-x:hidden;font:16px/1.55 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:var(--bg)}
a{color:inherit}.wrap{max-width:1120px;margin:0 auto;padding:0 18px}
header.top{position:sticky;top:0;z-index:20;background:rgba(255,255,255,.97);border-bottom:1px solid var(--line)}
header.top .wrap{display:flex;align-items:center;gap:18px;height:64px}
form.hs{flex:1;max-width:220px;margin-left:auto}form.hs input{width:100%;border:1px solid var(--line);background:#f4f6fc;border-radius:12px;padding:9px 12px;font:600 14px Inter,sans-serif;outline:0}form.hs input:focus{border-color:var(--acc);background:#fff}
.srb{display:none;text-decoration:none;font-size:20px;width:40px;height:40px;border-radius:12px;background:#f4f6fc;place-items:center;margin-left:auto}form.hs.ms{display:block;max-width:none;margin:0 0 10px}form.hs.ms input{padding:12px 14px;font-size:15px}
.qsd{display:none;position:absolute;left:0;right:0;top:calc(100% + 6px);min-width:300px;background:#fff;border:1px solid var(--line);border-radius:16px;box-shadow:0 24px 48px -18px rgba(20,30,70,.35);z-index:60;overflow:hidden;max-height:70vh;overflow-y:auto;text-align:left}
.qsd a{display:flex;align-items:center;gap:10px;padding:10px 12px;text-decoration:none;color:var(--ink);border-bottom:1px solid #f0f2f8}.qsd a:hover{background:#f6f8ff}.qsd i{font-style:normal;font-size:18px;width:34px;height:34px;border-radius:10px;background:#f1f4ff;display:grid;place-items:center;flex:none}.qsd img{width:56px;aspect-ratio:16/9;object-fit:cover;border-radius:6px;flex:none}
.qsd span{min-width:0}.qsd b{display:block;font-size:14px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.qsd small{color:var(--mut);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}.qsd .all{justify-content:center;color:var(--acc);font-weight:800;font-size:13.5px;border:0}.qsd p{margin:0;padding:14px;color:var(--mut);font-size:14px}
header.top form.hs~.yr,header.top form.hs~.btn.sm,header.top form.hs~.chip,header.top .srb~.yr,header.top .srb~.btn.sm,header.top .srb~.chip{margin-left:0}
form.hs:not(.ms){display:none}.srb{display:grid}
.logo{display:flex;align-items:center;gap:9px;font-weight:900;font-size:20px;text-decoration:none;letter-spacing:-.3px}
.logo img{height:34px;width:auto;display:block}.logo i{font-style:normal;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,var(--acc),var(--acc2));font-size:18px}
nav{display:flex;gap:4px;flex:1}nav a{text-decoration:none;padding:8px 12px;border-radius:10px;color:var(--mut);font-weight:600;font-size:15px}
.aw{display:grid;min-width:0;flex:1}.aw b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.aw .cr{font-style:normal;font-size:11.5px;color:#12855a;font-weight:600;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.3}.aw b{flex:none!important}.crd{color:#12855a!important;font-weight:700}.wa small.crd{display:block;font-size:13px;line-height:1.35;margin-top:2px}@media(max-width:600px){.wa{flex-wrap:wrap}.wa>span{flex:1;min-width:0}.wa>em{width:100%;text-align:right}}
nav a:hover,nav a.on{background:#eef2ff;color:var(--ink)}.hub{display:flex;gap:6px;background:#eef1f8;border-radius:16px;padding:5px;margin:0 0 18px;overflow-x:auto;scrollbar-width:none}.hub a{flex:1;white-space:nowrap;text-align:center;text-decoration:none;font-weight:800;font-size:14.5px;color:var(--mut);padding:10px 14px;border-radius:12px}.hub a.on{background:#fff;color:var(--ink);box-shadow:0 4px 12px -6px rgba(20,30,70,.35)}nav{display:flex;align-items:center;gap:2px}.dd{position:relative}.dd>summary{list-style:none;cursor:pointer;padding:8px 12px;border-radius:10px;color:var(--mut);font-weight:600;font-size:15px}.dd>summary::-webkit-details-marker{display:none}.dd>summary:after{content:' ▾';font-size:12px}.dd>summary:hover,.dd>summary.on,.dd[open]>summary{background:#eef2ff;color:var(--ink)}.dd>div{position:absolute;top:calc(100% + 6px);left:0;background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 40px -20px rgba(20,30,70,.45);padding:6px;display:grid;min-width:200px;z-index:30}.dd>div a{padding:10px 12px}header.top .yr{margin-left:auto}
.chip{text-decoration:none;font-weight:700;font-size:14px;padding:7px 12px;border-radius:20px;background:#eef2ff;color:var(--acc);white-space:nowrap}
main.wrap{padding-top:22px;padding-bottom:56px;min-height:70vh}
h1{font-size:clamp(26px,4vw,34px);line-height:1.15;margin:6px 0 8px;letter-spacing:-.5px}h2{font-size:22px;margin:28px 0 12px}.mut{color:var(--mut)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 20px;border:0;border-radius:12px;background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;font:inherit;font-weight:700;text-decoration:none;cursor:pointer;box-shadow:0 6px 18px -8px rgba(58,91,255,.7)}
.btn:disabled{opacity:.5;cursor:default}.btn.sm{padding:8px 14px;font-size:14px;box-shadow:none}
.btn.alt{background:#fff;color:var(--ink);border:1px solid var(--line);box-shadow:none}.btn.wide{width:100%}
.f{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.f a{padding:7px 14px;border:1px solid var(--line);border-radius:20px;background:#fff;text-decoration:none;font-size:14px;font-weight:600}
.f a.on{background:var(--ink);color:#fff;border-color:var(--ink)}
form.q{display:flex;gap:8px;margin:10px 0}form.q input{flex:1;padding:11px 13px;border:1px solid var(--line);border-radius:12px;font:inherit}
form.q button{padding:11px 18px;border:0;border-radius:12px;background:var(--ink);color:#fff;font-weight:700;cursor:pointer}
input,textarea,select{font:inherit;color:inherit}
.in{width:100%;padding:12px 14px;border:1.5px solid var(--line);border-radius:12px;background:#fff;outline:none}.in:focus{border-color:var(--acc)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
.avi{flex:none;display:grid;place-items:center;overflow:hidden;color:#fff;font-style:normal;font-family:Nunito,sans-serif;font-weight:900;background:linear-gradient(135deg,var(--acc),var(--acc2) 60%,var(--pink))}.avi img{width:100%;height:100%;object-fit:cover}.avi.xs{display:inline-grid;width:22px;height:22px;border-radius:7px;font-size:11px;vertical-align:middle}
.au{display:flex!important;align-items:center;gap:8px;margin-top:auto;padding-top:8px;border-top:1px dashed var(--line)}.au i{width:26px;height:26px;border-radius:9px;font-size:13px}.au b{font-size:13.5px;color:var(--ink);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.au small{color:var(--mut);font-size:12.5px}
.wa{display:flex;align-items:center;gap:12px;background:linear-gradient(120deg,#eef1ff,#f4ecff);border-radius:18px;padding:12px 14px;margin:12px 0;text-decoration:none;color:var(--ink)}.wa i{width:46px;height:46px;border-radius:14px;font-size:20px}.wa small{display:block;color:var(--mut);font-size:12.5px;font-weight:700}.wa b{font:900 17px Nunito,sans-serif}.wa em{margin-left:auto;font-style:normal;color:var(--acc);font-weight:800;font-size:14px;white-space:nowrap}
.card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px;text-decoration:none;display:flex;flex-direction:column;gap:6px}
.card:hover{border-color:#c5cee0;box-shadow:0 8px 24px -14px rgba(20,33,61,.35)}.k{font-size:13px;color:var(--acc);font-weight:700}.t{font-weight:800;font-size:16px;line-height:1.3}.m{font-size:13px;color:var(--mut)}
.box{background:#fff;border:1px solid var(--line);border-radius:18px;padding:20px}.row{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
iframe{width:100%;height:78vh;border:1px solid var(--line);border-radius:16px;background:#fff;margin-top:14px}
.empty{padding:40px;text-align:center;color:var(--mut)}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 18px}.tabs a,.tabs button{padding:9px 16px;border-radius:12px;border:1px solid var(--line);background:#fff;font:inherit;font-weight:700;font-size:15px;text-decoration:none;cursor:pointer;color:var(--mut)}
.tabs .on{background:var(--ink);border-color:var(--ink);color:#fff}
.note{padding:12px 14px;border-radius:12px;background:#fff8e1;border:1px solid #ffe08a;font-size:14px}.err{color:var(--bad);font-weight:600}
footer{border-top:1px solid var(--line);background:#fff;padding:34px 0 22px;font-size:14px}footer .wrap{display:flex;justify-content:space-between;gap:28px;flex-wrap:wrap}footer b{color:var(--ink)}
footer .fl{display:flex;gap:16px;flex-wrap:wrap}footer a{text-decoration:none;color:var(--mut)}
.mnav{display:none}.mnav summary{list-style:none;cursor:pointer;width:42px;height:42px;border-radius:12px;background:#f1f4fb;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:4px}.mnav summary::-webkit-details-marker{display:none}
.mnav summary span{width:18px;height:2.5px;border-radius:2px;background:var(--ink)}.mnav summary span:nth-child(2){width:12px;margin-right:6px}
.mnav .bd{position:fixed;inset:0;background:rgba(15,20,45,.45);backdrop-filter:blur(2px);z-index:40;animation:fd .2s}
.mnav .sheet{position:fixed;left:0;top:0;bottom:0;width:min(86vw,340px);z-index:41;background:#fff;overflow:auto;padding:14px 14px 24px;border-radius:0 26px 26px 0;box-shadow:20px 0 60px -20px rgba(20,33,61,.5);animation:sl .25s cubic-bezier(.2,.9,.3,1)}
@keyframes sl{from{transform:translateX(-100%)}}@keyframes fd{from{opacity:0}}
.sheet .dh{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}.sheet .dx{border:0;background:#f1f4fb;width:38px;height:38px;border-radius:12px;font-size:16px;cursor:pointer}
.sheet .mu{display:flex;gap:12px;align-items:center;padding:12px;border-radius:18px;background:linear-gradient(120deg,#eef1ff,#f4ecff);text-decoration:none}.sheet .mu i{width:46px;height:46px;border-radius:14px;font-size:20px;display:grid;place-items:center;font-style:normal}
.sheet .mu.guest i{background:#fff;font-size:22px}.sheet .mu span{flex:1;min-width:0}.sheet .mu b{display:block}.sheet .mu small{color:var(--mut);font-size:12.5px}.sheet em{font-style:normal;color:#b3bccf;font-size:22px;margin-left:auto}
.sheet .dn{margin:12px 0 4px}
.sheet .sh{display:block;font-weight:800;color:var(--mut);font-size:11.5px;text-transform:uppercase;letter-spacing:.08em;margin:18px 6px 6px}
.sheet .ln{display:flex;align-items:center;gap:12px;padding:9px 8px;border-radius:14px;text-decoration:none;font-weight:700;color:var(--ink)}.sheet .ln:active,.sheet .ln:hover{background:#f4f6ff}
.sheet .ln img,.sheet .ln b{flex:none;width:38px;height:38px;border-radius:12px;background:#f6f8ff;object-fit:contain;display:grid;place-items:center;font-size:20px;padding:3px}
.sheet .df{margin-top:20px;padding:0 8px;font-size:13px;color:var(--mut)}.sheet .df a{color:var(--mut);text-decoration:none}
@media(max-width:900px){.mnav{display:block}header.top nav,header.top .yr{display:none}header.top .wrap{gap:12px}.chip{display:none}header.top .btn.sm{margin-left:auto;padding:8px 14px}}`;

// ---------------- Profil rasmi (avatar) ----------------
// Rasm D1 da alohida jadvalda saqlanadi; ommaviy manzil /av/<akey> — foydalanuvchi ID si oshkor bo'lmaydi.
export const avUrl = u => u?.akey && Number(u?.avatar_v) ? `/av/${u.akey}?v=${u.avatar_v}` : "";
export const avHtml = (u, cls = "") => { const n = u?.display_name || u?.name || "M", url = avUrl(u);
  return `<i class="avi ${cls}">${url ? `<img src="${url}" alt="" loading="lazy">` : esc((String(n).trim()[0] || "M").toUpperCase())}</i>`; };
export const ensureAvatars = env => env.DB.prepare("CREATE TABLE IF NOT EXISTS avatars (user_id INTEGER PRIMARY KEY, img TEXT)").run();

// ---------------- Material shabloni (muallif bo'lmaganlar uchun ko'rinish) ----------------
const pick = (o, ks) => { for (const k of ks) if (typeof o?.[k] === "string" && o[k].trim()) return o[k]; return ""; };
export function previewHtml(w) {
  let st; try { st = JSON.parse(w.data || "null"); } catch { st = null; }
  const d = st?.d || st || {};
  const blur = n => Array.from({ length: n }, (_, i) => `<span class="bl" style="width:${92 - (i * 17) % 40}%"></span>`).join("");
  if (Array.isArray(d.slides) && d.slides.length) {
    const sl = d.slides.slice(0, 12);
    return `<div class="pvh"><b>🖼 Slaydlar tuzilishi</b><span class="mut">${d.slides.length} ta slayd</span></div><div class="pvs">${sl.map((x, i) => `<div class="sl${i === 0 ? " c" : ""}"><small>${i + 1}</small><b>${esc(pick(x, ["title", "sarlavha", "heading"]) || (i === 0 ? w.title : "Slayd"))}</b>${i === 0 ? "" : blur(3)}</div>`).join("")}</div>${d.slides.length > 12 ? `<p class="mut">… va yana ${d.slides.length - 12} ta slayd</p>` : ""}`;
  }
  if (Array.isArray(d.chapters) && d.chapters.length) {
    return `<div class="pvh"><b>📑 Mundarija</b><span class="mut">${d.chapters.length} ta bob</span></div><ol class="toc">${d.chapters.map(c => `<li><b>${esc(pick(c, ["title", "nomi"]))}</b>${Array.isArray(c.sections) ? `<ul>${c.sections.map(x => `<li>${esc(pick(x, ["title", "nomi"]))}</li>`).join("")}</ul>` : ""}</li>`).join("")}</ol><div class="pg">${blur(6)}</div>`;
  }
  const qs = d.questions || d.data?.questions || d.items || d.cards;
  if (Array.isArray(qs) && qs.length) {
    const q0 = qs[0] || {};
    return `<div class="pvh"><b>❓ Savollar</b><span class="mut">${qs.length} ta</span></div><div class="qq"><small>1-savol</small><b>${esc(pick(q0, ["q", "question", "savol", "front", "term"]) || "Savol")}</b>${Array.isArray(q0.options) ? `<div class="op">${q0.options.slice(0, 4).map(o => `<span>${esc(String(o).slice(0, 60))}</span>`).join("")}</div>` : ""}</div>${qs.slice(1, 4).map((_, i) => `<div class="qq lk"><small>${i + 2}-savol</small>${blur(2)}</div>`).join("")}`;
  }
  const reja = Array.isArray(d.reja) ? d.reja : Array.isArray(d.plan) ? d.plan : null;
  if (reja) return `<div class="pvh"><b>📋 Reja</b></div><ol class="toc">${reja.map(x => `<li><b>${esc(typeof x === "string" ? x : pick(x, ["band", "title", "nomi"]))}</b></li>`).join("")}</ol><div class="pg">${blur(5)}</div>`;
  return `<div class="pg">${blur(7)}</div>`;
}
export const PREVIEW_CSS = `.pv{position:relative;background:#f7f8fd;border:1px solid var(--line);border-radius:20px;padding:16px;margin:14px 0}
.pvh{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}.pvh b{font:900 17px Nunito,sans-serif}
.pvs{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.sl{aspect-ratio:16/9;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:5px;overflow:hidden;position:relative}
.sl small{position:absolute;right:8px;bottom:6px;color:var(--mut);font-size:11px}.sl b{font-size:12.5px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sl.c{background:linear-gradient(135deg,var(--acc),var(--acc2));justify-content:center;text-align:center}.sl.c b{color:#fff;font:900 14px Nunito,sans-serif}.sl.c small{color:#fff}
.bl{display:block;height:7px;border-radius:6px;background:#dfe4f0;filter:blur(1.2px)}.pg{display:grid;gap:9px;margin-top:12px;padding:14px;background:#fff;border-radius:12px;filter:blur(.4px)}
.toc{margin:0;padding-left:22px;display:grid;gap:6px}.toc ul{margin:4px 0 0;padding-left:18px;color:var(--mut);font-size:14px}
.qq{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px;margin-bottom:8px;display:grid;gap:6px}.qq small{color:var(--acc);font-weight:800}.qq .op{display:grid;grid-template-columns:1fr 1fr;gap:6px}.qq .op span{background:#f4f6fb;border-radius:10px;padding:6px 10px;font-size:13.5px}
.qq.lk{opacity:.7}.lock{display:flex;gap:12px;align-items:center;background:linear-gradient(120deg,#fff7d6,#ffeccc);border:1.5px solid #ffd77a;border-radius:16px;padding:12px 14px;margin-top:12px}.lock span{font-size:26px}.lock b{display:block}.lock .btn{margin-left:auto;white-space:nowrap}
@media(max-width:600px){.pvs{grid-template-columns:repeat(2,1fr)}.sl{padding:8px}.sl b{font-size:11.5px}.lock{flex-wrap:wrap}.lock .btn{margin-left:0;width:100%}.qq .op{grid-template-columns:1fr}}`;

export const isSlides = w => /\.(pptx|pdf)$/i.test(w.file_name || "");
const card = w => `<a class="card" href="/w/${w.id}">${w.th ? `<img src="/w/${w.id}/thumb.jpg" alt="" loading="lazy" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:12px;margin-bottom:8px;background:#eef1f8;display:block">` : ""}<span class="k">${KINDS[w.kind]?.icon || "📄"} ${esc(KINDS[w.kind]?.label || w.kind)}</span><span class="t">${esc(w.title)}</span><span class="m au">${avHtml(w)}<span class="aw"><b>${esc(w.display_name || "Muallif")}</b>${w.cred ? `<em class="cr">${esc(w.cred)}</em>` : ""}</span><small>👁 ${w.views || 0}</small></span></a>`;

// Rasmi hali yo'q prezentatsiyalar uchun birinchi slayd rasmi ko'rinmas holda yasaladi (har safar 2 tadan)
export const thumbJob = (rows, n = 2) => { const ids = rows.filter(w => !w.th && isSlides(w)).slice(0, n).map(w => [w.id, /\.pdf$/i.test(w.file_name) ? 1 : 0]);
  return ids.length ? `<script src="/vendor/pptxview/viewer.js" defer></script><script>addEventListener('load',()=>{let q=Promise.resolve();${JSON.stringify(ids)}.forEach(([i,p])=>{q=q.then(()=>window.PXV&&PXV.makeThumb('/w/'+i+'/kor',!!p,'/w/'+i+'/thumb'))})})</script>` : ""; };

export async function handleLibrary(request, env, url) {
  const p = url.pathname;
  if (p === "/katalog" || p === "/katalog/") {
    const sess0 = await sessionFrom(env, request), guest = !sess0, adm = !!env.ADMIN_ID && String(sess0?.id) === String(env.ADMIN_ID);
    const k = KINDS[url.searchParams.get("k")] ? url.searchParams.get("k") : "", q = String(url.searchParams.get("q") || "").trim().slice(0, 60);
    const where = ["w.vis = 'public'"], args = [];
    if (k) { where.push("w.kind = ?"); args.push(k); }
    if (q) { where.push("w.title LIKE ?"); args.push(`%${q}%`); }
    const rows = (await env.DB.prepare(`SELECT w.id, w.kind, w.title, w.views, w.file_name, (SELECT 1 FROM work_thumbs t WHERE t.work_id = w.id) AS th, u.display_name, u.akey, u.avatar_v, u.cred FROM works w JOIN users u ON u.id = w.user_id WHERE ${where.join(" AND ")} ORDER BY w.views DESC, w.id DESC LIMIT 60`).bind(...args).all()).results;
    const tabs = [`<a href="/katalog${q ? `?q=${encodeURIComponent(q)}` : ""}" class="${k ? "" : "on"}">Hammasi</a>`,
      ...KIND_ORDER.map(x => `<a href="/katalog?k=${x}${q ? `&q=${encodeURIComponent(q)}` : ""}" class="${k === x ? "on" : ""}">${KINDS[x].icon} ${esc(KINDS[x].label)}</a>`)].join("");
    return page("Kutubxona", `${hubTabs("lib", "/katalog")}<h1>Ommaviy materiallar</h1><p class="mut">O'qituvchilar ulashgan o'yinlar, prezentatsiyalar va boshqa materiallar. Ro'yxatdan o'tganlar uchun bepul.</p>${guest ? `<p style="background:#fff7e6;border:1px solid #ffe1a6;color:#7a4a00;border-radius:14px;padding:10px 14px;font-weight:700">🔒 Materiallarni to'liq ko'rish uchun oldin ro'yxatdan o'ting. <a href="/kirish?next=/katalog">Ro'yxatdan o'tish →</a></p>` : ""}
<form class="q" action="/katalog"><input name="q" value="${esc(q)}" placeholder="Mavzu bo'yicha qidirish">${k ? `<input type="hidden" name="k" value="${k}">` : ""}<button>Qidirish</button></form>
<nav class="f">${tabs}</nav>${rows.length ? `<div class="grid">${rows.map(card).join("")}</div>` : `<div class="empty">Hozircha bu bo'limda ommaviy material yo'q.</div>`}${guest ? "" : thumbJob(rows, adm ? 12 : 2)}`);
  }
  let m = p.match(/^\/av\/([0-9a-f]{12})$/);
  if (m) { // profil rasmi
    const a = await env.DB.prepare("SELECT a.img FROM users u JOIN avatars a ON a.user_id = u.id WHERE u.akey = ?").bind(m[1]).first().catch(() => null);
    if (!a?.img) return new Response("", { status: 404 });
    const bin = Uint8Array.from(atob(String(a.img).replace(/^data:[^,]+,/, "")), c => c.charCodeAt(0));
    return new Response(bin, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=604800, immutable" } });
  }
  m = p.match(/^\/m\/([0-9a-f]{12})$/);
  if (m) {
    const a = await env.DB.prepare("SELECT id, display_name, akey, avatar_v, bio, joined, cred FROM users WHERE akey = ?").bind(m[1]).first();
    if (!a?.display_name) return page("Topilmadi", `<div class="empty">Muallif topilmadi.</div>`, { status: 404 });
    const rows = (await env.DB.prepare("SELECT w.id, w.kind, w.title, w.views, w.file_name, (SELECT 1 FROM work_thumbs t WHERE t.work_id = w.id) AS th, ? AS display_name, ? AS akey, ? AS avatar_v FROM works w WHERE w.user_id = ? AND w.vis = 'public' ORDER BY w.id DESC LIMIT 100").bind(a.display_name, a.akey, a.avatar_v || 0, a.id).all()).results;
    const views = rows.reduce((s, r) => s + (r.views || 0), 0), kinds = new Set(rows.map(r => r.kind)).size;
    return page(a.display_name, `<style>.ap{display:flex;gap:20px;align-items:center;background:linear-gradient(120deg,#eef1ff,#f4ecff);border-radius:28px;padding:24px;margin:8px 0 22px}.ap .avi{width:110px;height:110px;border-radius:32px;font-size:46px;box-shadow:0 20px 40px -20px rgba(58,91,255,.8);border:4px solid #fff}
.ap h1{margin:0}.ap p{margin:6px 0 0;color:#3b4766;max-width:560px}.aps{display:flex;gap:18px;margin-top:12px;flex-wrap:wrap}.aps span{background:#fff;border-radius:14px;padding:8px 14px;font-weight:700;font-size:14px}.aps b{font:900 18px Nunito,sans-serif;color:var(--acc)}
@media(max-width:600px){.ap{flex-direction:column;text-align:center}.aps{justify-content:center}}</style>
<div class="ap">${avHtml(a)}<div><span class="mut" style="font-weight:800;font-size:13px">👤 MUALLIF</span><h1>${esc(a.display_name)}</h1>${a.cred ? `<p class="crd">🏫 ${esc(a.cred)}</p>` : ""}${a.bio ? `<p>${esc(a.bio)}</p>` : ""}<div class="aps"><span><b>${rows.length}</b> material</span><span><b>${views}</b> ko'rish</span><span><b>${kinds}</b> xil tur</span></div></div></div>
<h2 style="text-align:left;font-size:22px">Ommaviy materiallari</h2>${rows.length ? `<div class="grid">${rows.map(card).join("")}</div>` : `<div class="empty">Ommaviy material yo'q.</div>`}`, { desc: a.bio || `${a.display_name} — EdCore muallifi` });
  }
  m = p.match(/^\/w\/(\d+)(\/(fayl|oyin|jonli|kor|thumb|thumb\.jpg|feat))?$/);
  if (m && m[3] === "thumb.jpg") { // tezkor yo'l: ommaviy material rasmi Cloudflare keshidan
    const cache = caches.default, key = new Request(`${url.origin}/w/${m[1]}/thumb.jpg`);
    const hit = await cache.match(key); if (hit) return hit;
    const t = await env.DB.prepare("SELECT t.img FROM work_thumbs t JOIN works w ON w.id = t.work_id WHERE t.work_id = ? AND w.vis = 'public'").bind(Number(m[1])).first().catch(() => null);
    if (t?.img) {
      const res = new Response(Uint8Array.from(atob(String(t.img).replace(/^data:[^,]+,/, "")), c => c.charCodeAt(0)), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=604800" } });
      await cache.put(key, res.clone()).catch(() => {}); return res;
    }
  }
  if (m) {
    const w = await env.DB.prepare("SELECT w.*, u.display_name, u.akey, u.avatar_v, u.cred FROM works w JOIN users u ON u.id = w.user_id WHERE w.id = ?").bind(Number(m[1])).first();
    const tok = url.searchParams.get("t") || "";
    const sess = w ? await sessionFrom(env, request) : null;
    const mine = w && sess?.id === w.user_id; // egasi o'z maxfiy ishini ham ochadi
    const ok = w && (mine || w.vis === "public" || (w.vis === "link" && tok === await workToken(env, w.id)));
    if (!ok) return page("Topilmadi", `<div class="empty">Bu material topilmadi yoki muallif uni yashirgan.</div>`);
    const slides = isSlides(w), teaser = w.vis === "public" && slides; // prezentatsiya/PDF: birinchi slaydlari hammaga ko'rinadi
    if (m[3] === "thumb.jpg") { // katalog kartochkasidagi "prezentatsiya yuzi"
      const t = w.vis === "public" || mine ? await env.DB.prepare("SELECT img FROM work_thumbs WHERE work_id = ?").bind(w.id).first() : null;
      if (!t?.img) return new Response("", { status: 404 });
      const bin = Uint8Array.from(atob(String(t.img).replace(/^data:[^,]+,/, "")), c => c.charCodeAt(0));
      return new Response(bin, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=86400" } });
    }
    if (m[3] === "feat") { // admin: bosh sahifadagi vitrinaga qo'shish / olib tashlash
      if (request.method !== "POST" || !(env.ADMIN_ID && String(sess?.id) === String(env.ADMIN_ID))) return new Response("", { status: 403 });
      await env.DB.prepare("UPDATE works SET featured = CASE WHEN featured = 1 THEN 0 ELSE 1 END WHERE id = ?").bind(w.id).run();
      return Response.redirect(`${url.origin}/w/${w.id}`, 303);
    }
    if (m[3] === "thumb") { // birinchi slayd rasmi brauzerda yasalib yuboriladi (faqat bir marta)
      if (request.method !== "POST" || !sess || !(slides && (mine || w.vis === "public"))) return new Response("", { status: 403 });
      let img = ""; try { img = String((await request.json()).img || ""); } catch {}
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img) || img.length > 400000 || img.length < 3000) return new Response("", { status: 400 });
      await env.DB.prepare("INSERT OR IGNORE INTO work_thumbs (work_id, img, created) VALUES (?, ?, datetime('now'))").bind(w.id, img).run();
      return new Response("ok");
    }
    if (w.vis === "public" && !sess) { // ro'yxatdan o'tmaganlar: prezentatsiyaning birinchi 3 slaydi, qolgani — ro'yxatdan o'tgach
      if (m[3] && !(m[3] === "kor" && teaser)) return Response.redirect(`${url.origin}/w/${w.id}`, 303);
      if (!m[3]) {
        await env.DB.prepare("UPDATE works SET views = COALESCE(views, 0) + 1 WHERE id = ?").bind(w.id).run();
        const next = `/kirish?next=${encodeURIComponent(`/w/${w.id}`)}`;
        return page(w.title, `<div class="box"><span class="k">${KINDS[w.kind]?.icon || "📄"} ${esc(KINDS[w.kind]?.label || w.kind)}</span><h1>${esc(w.title)}</h1>
<p class="mut">👤 Muallif: ${esc(w.display_name || "Muallif")} · 👁 ${(w.views || 0) + 1}</p>
${teaser ? `<div data-pxv data-src="/w/${w.id}/kor" data-type="${/\.pdf$/i.test(w.file_name || "") ? "pdf" : "pptx"}" data-nodl="1" data-limit="3" data-lock="${next}"></div><script src="/vendor/pptxview/viewer.js" defer></script>` : `<style>${PREVIEW_CSS}</style><div class="pv">${previewHtml(w)}</div>`}
<div class="lock"><span>🔒</span><div><b>To'liq ko'rish uchun oldin ro'yxatdan o'ting</b><small class="mut">Ro'yxatdan o'tish bepul — Google yoki Telegram orqali, bir necha soniyada.</small></div><a class="btn" href="${next}">Ro'yxatdan o'tish →</a></div></div>`, { desc: `${w.title} — EdCore ommaviy materiali` });
      }
    }
    const qs = w.vis === "public" || mine ? "" : `?t=${tok}`;
    // Ommaviy materialni muallifdan boshqalar faqat shablon (tuzilma) sifatida ko'radi — fayl va o'yin faqat muallifga
    const full = mine || (w.vis === "link" && tok === await workToken(env, w.id));
    const viewOnly = (w.viewonly && w.vis === "public") || teaser; // admin yuklagan tayyor material va ommaviy prezentatsiyalar: saytda ko'rish, yuklab olish yo'q
    if (m[3] === "kor" && !(full || viewOnly)) return new Response("", { status: 403 });
    if (m[3] === "kor" && !full) { // faqat sayt ichidagi ko'ruvchi oladi: havolani to'g'ridan-to'g'ri ochib yoki boshqa saytdan yuklab bo'lmaydi
      const dest = request.headers.get("sec-fetch-dest"), site = request.headers.get("sec-fetch-site");
      if (dest === "document" || dest === "iframe" || (site && site !== "same-origin")) return Response.redirect(`${url.origin}/w/${w.id}`, 303);
    }
    if (m[3] && m[3] !== "kor" && !full) return Response.redirect(`${url.origin}/w/${w.id}`, 303);
    if (m[3] === "jonli") { // sinf bilan jonli o'ynash: o'qituvchi ekrani ochiladi (faqat POST — havola ko'ruvchi botlar xona ochmasin)
      if (request.method !== "POST") return Response.redirect(`${url.origin}/w/${w.id}${qs}`, 303);
      const r = await roomFromPublic(env, w);
      if (r.error) return page("Jonli rejim", `<div class="empty">${esc(r.error)}</div>`);
      return Response.redirect(`${url.origin}${r.host}`, 303);
    }
    const isGameW = w.kind === "oyin" && /\.html?$/i.test(w.file_name || "");
    if (m[3] === "fayl" && isGameW) return Response.redirect(`${url.origin}/w/${w.id}/oyin${qs}`, 303); // o'yin yuklab olinmaydi — faqat brauzerda
    if (m[3] === "oyin" && isGameW) {
      let html = await gameHtml(env, w, url.origin);
      if (!html) return new Response("O'yin topilmadi", { status: 404 });
      if (w.vis === "public" && w.display_name) html = html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `<div style="position:fixed;left:50%;transform:translateX(-50%);bottom:8px;z-index:99999;white-space:nowrap;background:rgba(255,255,255,.92);color:#1b2240;font:700 13px/1.2 system-ui,sans-serif;padding:6px 12px;border-radius:20px;box-shadow:0 6px 16px rgba(0,0,0,.18);pointer-events:none">👤 Muallif: ${esc(w.display_name)}${w.cred ? ` · ${esc(w.cred)}` : ""}</div></body>`);
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "x-robots-tag": "noindex" } });
    }
    if (m[3]) { // fayl yoki o'yin HTML — Telegram'dan
      const f = await tg(env, "getFile", { file_id: w.file_id });
      if (!f.ok) return new Response("Fayl topilmadi", { status: 404 });
      const r = await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${f.result.file_path}`);
      const name = String(w.file_name || "fayl").replace(/[^\p{L}\p{N} ._-]/gu, "");
      if (m[3] === "oyin" && w.vis === "public" && w.display_name) { // ommaviy o'yinda muallif nomi burchakda ko'rinadi
        const badge = `<div style="position:fixed;left:50%;transform:translateX(-50%);bottom:8px;z-index:99999;white-space:nowrap;background:rgba(255,255,255,.92);color:#1b2240;font:700 13px/1.2 system-ui,sans-serif;padding:6px 12px;border-radius:20px;box-shadow:0 6px 16px rgba(0,0,0,.18);pointer-events:none">👤 Muallif: ${esc(w.display_name)}${w.cred ? ` · ${esc(w.cred)}` : ""}</div>`;
        const html = (await r.text()).replace(/<\/body>(?![\s\S]*<\/body>)/i, badge + "</body>");
        return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, max-age=600" } });
      }
      if (m[3] === "kor") return new Response(r.body, { headers: { "content-type": /\.pdf$/i.test(name) ? "application/pdf" : "application/octet-stream", "content-disposition": "inline", "cache-control": "private, max-age=600", "x-robots-tag": "noindex" } });
      return new Response(r.body, { headers: m[3] === "oyin"
        ? { "content-type": "text/html; charset=utf-8", "cache-control": "private, max-age=600" }
        : { "content-type": r.headers.get("content-type") || "application/octet-stream", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`, "cache-control": "private, max-age=600" } });
    }
    await env.DB.prepare("UPDATE works SET views = COALESCE(views, 0) + 1 WHERE id = ?").bind(w.id).run();
    const isGame = w.kind === "oyin" && /\.html?$/i.test(w.file_name || "");
    const tp = w.topic_id ? await env.DB.prepare("SELECT t.id, t.num, t.title, b.title AS book FROM tb_topics t JOIN tb_books b ON b.id = t.book_id WHERE t.id = ?").bind(w.topic_id).first().catch(() => null) : null;
    const isPres = /\.pptx$/i.test(w.file_name || ""), isPdf = /\.pdf$/i.test(w.file_name || "");
    const needTh = slides && sess && !(await env.DB.prepare("SELECT 1 AS x FROM work_thumbs WHERE work_id = ?").bind(w.id).first()) ? ` data-thumb="/w/${w.id}/thumb"` : "";
    const author = w.display_name ? (w.vis === "public" && w.akey ? `<a href="/m/${w.akey}">${esc(w.display_name)}</a>` : esc(w.display_name)) : "Muallif";
    const nAuth = w.vis === "public" && w.akey ? (await env.DB.prepare("SELECT COUNT(*) AS n FROM works WHERE user_id = ? AND vis = 'public'").bind(w.user_id).first())?.n || 0 : 0;
    const aCard = w.display_name ? `<${w.vis === "public" && w.akey ? `a href="/m/${w.akey}"` : "div"} class="wa">${avHtml(w)}<span><small>Muallif</small><b>${esc(w.display_name)}</b>${w.cred ? `<small class="crd">🏫 ${esc(w.cred)}</small>` : ""}</span>${nAuth ? `<em>${nAuth} ta material →</em>` : ""}</${w.vis === "public" && w.akey ? "a" : "div"}>` : "";
    return page(w.title, `<div class="box"><span class="k">${KINDS[w.kind]?.icon || "📄"} ${esc(KINDS[w.kind]?.label || w.kind)}</span><h1>${esc(w.title)}</h1>
${tp ? `<a href="/mavzu/${tp.id}" style="display:inline-flex;gap:6px;align-items:center;background:#eef6ff;border-radius:20px;padding:6px 12px;font-weight:700;font-size:14px;text-decoration:none;margin:4px 0 8px">📚 ${esc(tp.book)} · ${esc(tp.num ? tp.num + ". " : "")}${esc(tp.title)} ›</a>` : ""}
${env.ADMIN_ID && String(sess?.id) === String(env.ADMIN_ID) && w.vis === "public" ? `<form method="post" action="/w/${w.id}/feat" style="margin:6px 0"><button class="btn ${w.featured ? "" : "alt"}" style="padding:7px 14px;font-size:14px">${w.featured ? "⭐ Bosh sahifa vitrinasida — olib tashlash" : "☆ Bosh sahifa vitrinasiga qo'shish"}</button></form>` : ""}
${aCard}<p class="mut">${aCard ? "" : `Muallif: ${author} · `}📅 ${esc(String(w.created || "").slice(0, 10))} · 👁 ${(w.views || 0) + 1}</p>
${full ? `<div class="row">${isGame ? `<a class="btn" href="/w/${w.id}/oyin${qs}" target="_blank">▶️ To'liq ekranda o'ynash</a>` : ""}${env.LIVE && w.data && ["oyin", "test"].includes(w.kind) ? `<form method="post" action="/w/${w.id}/jonli${qs}" style="margin:0"><button class="btn alt">🔴 Sinf bilan jonli (telefondan)</button></form>` : ""}${isGame ? "" : `<a class="btn" href="/w/${w.id}/fayl${qs}">⬇️ Yuklab olish</a>`}</div>${mine ? `<form method="post" action="/kabinet/vis" class="visf" onsubmit="return event.submitter?.value!=='public'||confirm('Ommaviy qilsangiz, material katalogda hammaga ko\\'rinadi. Davom etasizmi?')"><input type="hidden" name="id" value="${w.id}"><input type="hidden" name="next" value="/w/${w.id}"><span class="mut">Kim ko'radi:</span>${Object.entries(VIS).map(([k, v]) => `<button name="vis" value="${k}" class="${(w.vis || "private") === k ? "on" : ""}">${v.icon} ${esc(v.label)}</button>`).join("")}</form><style>.visf{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:12px 0 0}.visf button{border:1.5px solid var(--line);background:#fff;border-radius:20px;padding:8px 14px;font-weight:700;cursor:pointer}.visf button.on{background:var(--ink,#14213d);color:#fff;border-color:transparent}</style>${w.vis === "link" ? `<p class="mut" style="font-size:13px;margin:8px 0 0">🔗 Havola: <input readonly value="${esc(url.origin)}/w/${w.id}?t=${await workToken(env, w.id)}" onclick="this.select()" style="width:100%;max-width:420px"></p>` : ""}` : ""}${mine && w.vis === "public" ? `<p class="mut" style="font-size:13px;margin:10px 0 0">${slides ? "👁 Boshqalar slaydlarni faqat saytda ko'radi, «Yuklab olish» tugmasi faqat sizga ko'rinadi. Ro'yxatdan o'tmaganlar birinchi 3 ta slaydni ko'radi." : "👁 Boshqalar bu materialning faqat shablonini (tuzilmasini) ko'radi."}</p>` : ""}</div>
${isGame ? `<iframe src="/w/${w.id}/oyin${qs}" allow="fullscreen" loading="lazy"></iframe>` : ""}${isPres || isPdf ? `<div data-pxv data-src="/w/${w.id}/kor${qs}"${isPdf ? ' data-type="pdf"' : ""}${needTh}></div><script src="/vendor/pptxview/viewer.js" defer></script>` : ""}`
  : viewOnly && (isPres || isPdf) ? `<div data-pxv data-src="/w/${w.id}/kor" data-type="${isPdf ? "pdf" : "pptx"}" data-nodl="1"${needTh}></div><script src="/vendor/pptxview/viewer.js" defer></script><p class="mut" style="font-size:13px">👁 Material faqat Edcore saytida ko'rish uchun.</p>`
  : `<style>${PREVIEW_CSS}</style><div class="pv">${previewHtml(w)}</div>
<div class="lock"><span>🔒</span><div><b>To'liq material faqat muallifda</b><small class="mut">Siz ham shu kabi materialni bir necha daqiqada yarata olasiz.</small></div><a class="btn" href="/yaratish?k=${encodeURIComponent(w.kind)}">✨ O'zim yarataman</a></div></div>`}`);
  }
  return null;
}
