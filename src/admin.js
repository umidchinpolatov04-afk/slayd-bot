// ======================================================================
//  EdCore — sayt admin paneli (/admin) va yangiliklar (/yangiliklar)
//  Kirish: faqat ADMIN_ID ga teng Telegram hisobi bilan saytga kirgan admin.
// ======================================================================
import { page, esc } from "./library.js";
import { sessionFrom } from "./site.js";
import { adminApi } from "./miniapp.js";
import { packages, KINDS, som, ensureSchema } from "./db.js";
import { nowLocal } from "./util.js";
import { bookApi, bookChunk } from "./darslik.js";
import { CATALOG } from "./catalog.js";
import { FANLAR, SINFLAR } from "./sets.js";

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8" } });
const isAdminId = (env, id) => !!env.ADMIN_ID && String(id) === String(env.ADMIN_ID);

export async function ensureNews(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS news (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, body TEXT, emoji TEXT, created TEXT, published INTEGER DEFAULT 1, pinned INTEGER DEFAULT 0)").run();
}
export const ensureReviews = env => env.DB.prepare("CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER UNIQUE, rating INTEGER, text TEXT, created TEXT, approved INTEGER DEFAULT 0)").run();
export async function approvedReviews(env, n = 6) {
  try { await ensureReviews(env); return (await env.DB.prepare("SELECT r.rating, r.text, u.display_name, COALESCE(u.cred, u.bio) AS bio, u.akey, u.avatar_v FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.approved = 1 ORDER BY r.id DESC LIMIT ?").bind(n).all()).results || []; }
  catch { return []; }
}
export async function latestNews(env, n = 3) {
  try { await ensureNews(env); return (await env.DB.prepare("SELECT id, title, body, emoji, created, pinned FROM news WHERE published = 1 ORDER BY pinned DESC, id DESC LIMIT ?").bind(n).all()).results || []; }
  catch { return []; }
}

// Obunani admin sovg'a qiladi (to'lovsiz): faol bo'lsa muddat va limit qo'shiladi
async function grantPlan(env, userId, planId, extra) {
  const plan = packages(env).find(p => p.id === planId && p.items);
  const u = await env.DB.prepare("SELECT plan, plan_until, plan_left FROM users WHERE id = ?").bind(userId).first();
  if (!u) return { error: "Foydalanuvchi topilmadi" };
  const now = Date.now(), live = Number(u.plan_until || 0) > now, active = live && u.plan !== "free";
  if (plan) {
    const until = (active ? Number(u.plan_until) : now) + plan.days * 86400e3, left = (live ? Number(u.plan_left || 0) : 0) + plan.items;
    await env.DB.prepare("UPDATE users SET plan = ?, plan_until = ?, plan_left = ? WHERE id = ?").bind(plan.id, until, left, userId).run();
    return { ok: true, msg: `${plan.name} obuna berildi` };
  }
  const n = Math.round(Number(extra) || 0);
  if (!n) return { error: "Obuna yoki material sonini tanlang" };
  if (!live && n > 0) { // obunasi yo'q — 30 kunlik limit ochiladi
    await env.DB.prepare("UPDATE users SET plan = 'gift', plan_until = ?, plan_left = ? WHERE id = ?").bind(now + 30 * 86400e3, n, userId).run();
  } else await env.DB.prepare("UPDATE users SET plan_left = MAX(0, COALESCE(plan_left, 0) + ?) WHERE id = ?").bind(n, userId).run();
  return { ok: true, msg: `${n > 0 ? "+" : ""}${n} ta material` };
}

async function api(env, action, b) {
  const all = async (q, ...a) => (await env.DB.prepare(q).bind(...a).all()).results || [];
  if (action === "users") {
    const q = String(b.q || "").trim(), lim = 40;
    const rows = /^-?\d{3,}$/.test(q)
      ? await all("SELECT * FROM users WHERE id = ?", Number(q))
      : q ? await all("SELECT * FROM users WHERE name LIKE ? OR display_name LIKE ? ORDER BY joined DESC LIMIT ?", `%${q}%`, `%${q}%`, lim)
      : await all("SELECT * FROM users ORDER BY joined DESC LIMIT ?", lim);
    const cnt = rows.length ? Object.fromEntries((await all(`SELECT user_id, COUNT(*) AS c FROM works WHERE user_id IN (${rows.map(() => "?").join(",")}) GROUP BY user_id`, ...rows.map(r => r.id))).map(r => [r.user_id, r.c])) : {};
    return json({ items: rows.map(r => ({ id: r.id, name: r.display_name || r.name || "—", joined: r.joined, web: Number(r.id) < -800000000000000, plan: Number(r.plan_until || 0) > Date.now() ? r.plan : null, left: r.plan_left || 0, until: r.plan_until || 0, credits: r.credits || 0, blocked: !!r.blocked, works: cnt[r.id] || 0 })) });
  }
  if (action === "grant") return json(await grantPlan(env, Number(b.id), b.plan, b.items));
  if (action === "block") { await env.DB.prepare("UPDATE users SET blocked = ? WHERE id = ?").bind(b.on ? 1 : 0, Number(b.id)).run(); return json({ ok: true }); }
  if (action === "works") {
    const vis = ["public", "link", "private"].includes(b.vis) ? b.vis : "public";
    return json({ items: await all("SELECT w.id, w.kind, w.title, w.views, w.created, w.vis, COALESCE(u.display_name, u.name) AS author FROM works w LEFT JOIN users u ON u.id = w.user_id WHERE w.vis = ? ORDER BY w.id DESC LIMIT 60", vis) });
  }
  if (action === "work_hide") { await env.DB.prepare("UPDATE works SET vis = 'private' WHERE id = ?").bind(Number(b.id)).run(); return json({ ok: true }); }
  if (action === "work_del") { await env.DB.prepare("DELETE FROM works WHERE id = ?").bind(Number(b.id)).run(); return json({ ok: true }); }
  if (action === "news") { await ensureNews(env); return json({ items: await all("SELECT * FROM news ORDER BY id DESC LIMIT 50") }); }
  if (action === "news_save") {
    await ensureNews(env);
    const t = String(b.title || "").trim().slice(0, 140), body = String(b.body || "").trim().slice(0, 4000), em = String(b.emoji || "📢").slice(0, 4);
    if (t.length < 3) return json({ error: "Sarlavhani yozing" });
    let id = Number(b.id) || 0;
    if (id) await env.DB.prepare("UPDATE news SET title = ?, body = ?, emoji = ?, published = ?, pinned = ? WHERE id = ?").bind(t, body, em, b.published ? 1 : 0, b.pinned ? 1 : 0, id).run();
    else id = (await env.DB.prepare("INSERT INTO news (title, body, emoji, created, published, pinned) VALUES (?, ?, ?, ?, ?, ?) RETURNING id").bind(t, body, em, nowLocal(), b.published ? 1 : 0, b.pinned ? 1 : 0).first())?.id;
    let sent = false;
    if (b.toBot && b.published && env.BCAST) { // botdagi barcha foydalanuvchilarga ham yuborish
      const site = (await env.KV?.get?.("site:origin").catch(() => null)) || "https://edcore.uz";
      await env.BCAST.create({ params: { text: `${em} ${t}\n\n${body}\n\n🔗 ${site}/yangiliklar/${id}`.slice(0, 4000), adminChat: Number(env.ADMIN_ID) } });
      sent = true;
    }
    return json({ ok: true, id, sent });
  }
  if (action === "news_del") { await env.DB.prepare("DELETE FROM news WHERE id = ?").bind(Number(b.id)).run(); return json({ ok: true }); }
  if (action === "reviews") { await ensureReviews(env); return json({ items: await all("SELECT r.*, COALESCE(u.display_name, u.name) AS name FROM reviews r LEFT JOIN users u ON u.id = r.user_id ORDER BY r.approved, r.id DESC LIMIT 60") }); }
  if (action === "review_ok") { await env.DB.prepare("UPDATE reviews SET approved = ? WHERE id = ?").bind(b.on ? 1 : 0, Number(b.id)).run(); return json({ ok: true }); }
  if (action === "review_del") { await env.DB.prepare("DELETE FROM reviews WHERE id = ?").bind(Number(b.id)).run(); return json({ ok: true }); }
  if (action === "plans") return json({ items: packages(env).filter(p => p.items).map(p => ({ id: p.id, name: p.name, items: p.items, days: p.days })) });
  if (action.startsWith("book")) { const r = await bookApi(env, action, b); if (r) return json(r); }
  return adminApi(env, action, b); // stats, checks, check, support, reply, close, promos, promo, broadcast
}

const TABS = [["panel", "📊", "Statistika"], ["users", "👥", "Foydalanuvchilar"], ["checks", "🧾", "To'lov cheklari"], ["support", "💬", "Murojaatlar"], ["works", "🗂", "Materiallar"], ["books", "📚", "Darsliklar"], ["news", "📢", "Yangiliklar"], ["reviews", "⭐", "Sharhlar"], ["promo", "🎟", "Promokodlar"], ["bcast", "📣", "Xabar tarqatish"]];

export async function handleAdmin(request, env, url) {
  await ensureSchema(env);
  const s = await sessionFrom(env, request);
  // Admin bo'lmagan (yoki kirmagan) har kimga oddiy "topilmadi" sahifasi — panel borligi ham bilinmaydi
  if (!s || !isAdminId(env, s.id)) return page("Topilmadi", `<div class="empty">Sahifa topilmadi.</div>`, { status: 404 });
  const bm = url.pathname.match(/^\/admin\/book\/(\d+)\/(\d+)$/);
  if (bm && request.method === "POST") { // darslik PDF bo'lagi (1 MB)
    const o = request.headers.get("origin"); if (o && o !== url.origin) return json({ error: "forbidden" }, 403);
    return json(await bookChunk(env, Number(bm[1]), Number(bm[2]), await request.arrayBuffer()));
  }
  if (url.pathname === "/admin/wtopic" && request.method === "POST") { // mavjud materialni mavzuga bog'lash
    const o = request.headers.get("origin"); if (o && o !== url.origin) return json({ error: "forbidden" }, 403);
    const b = await request.json().catch(() => ({}));
    await env.DB.prepare("UPDATE works SET topic_id = ? WHERE id = ?").bind(Number(b.topic) || null, Number(b.id)).run();
    return json({ ok: true });
  }
  if (url.pathname === "/admin/upwork" && request.method === "POST") { // tayyor material (PPTX/PDF) — katalogga, faqat saytda ko'rish
    const o = request.headers.get("origin"); if (o && o !== url.origin) return json({ error: "forbidden" }, 403);
    const name = String(url.searchParams.get("name") || "material").replace(/[^\p{L}\p{N} ._()-]/gu, "").slice(0, 110) || "material";
    if (!/\.(pptx|pdf)$/i.test(name)) return json({ error: "Faqat PPTX yoki PDF" });
    const title = String(url.searchParams.get("title") || name.replace(/\.(pptx|pdf)$/i, "")).trim().slice(0, 200);
    const kind = ["pres", "tarqatma", "dars", "test", "referat"].includes(url.searchParams.get("kind")) ? url.searchParams.get("kind") : "pres";
    const me = await env.DB.prepare("SELECT display_name FROM users WHERE id = ?").bind(s.id).first();
    if (!me?.display_name) return json({ error: "Avval Kabinet → Profilda ismingizni yozing (muallif sifatida ko'rinadi)" });
    const buf = await request.arrayBuffer();
    if (!buf.byteLength) return json({ error: "Fayl bo'sh" });
    if (buf.byteLength > 49 * 1024 * 1024) return json({ error: "Fayl 49 MB dan katta" });
    const fd = new FormData();
    fd.append("chat_id", String(s.id)); fd.append("disable_notification", "true"); fd.append("caption", `📤 Katalogga: ${title}`.slice(0, 200));
    fd.append("document", new Blob([buf], { type: /\.pdf$/i.test(name) ? "application/pdf" : "application/vnd.openxmlformats-officedocument.presentationml.presentation" }), name);
    let tr = {}; try { tr = await (await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendDocument`, { method: "POST", body: fd })).json(); } catch (e) { tr = { description: String(e?.message || e) }; }
    const fid = tr?.result?.document?.file_id;
    if (!fid) return json({ error: "Telegram'ga saqlanmadi: " + String(tr?.description || "").slice(0, 120) });
    const tid = Number(url.searchParams.get("topic")) || null;
    const topic = tid ? await env.DB.prepare("SELECT id FROM tb_topics WHERE id = ?").bind(tid).first() : null;
    const r = await env.DB.prepare("INSERT INTO works (user_id, kind, title, file_id, file_name, created, vis, pub_at, viewonly, topic_id) VALUES (?, ?, ?, ?, ?, ?, 'public', ?, 1, ?)")
      .bind(s.id, kind, title, fid, name, nowLocal(), nowLocal(), topic?.id || null).run();
    return json({ ok: true, id: r.meta?.last_row_id });
  }
  if (url.pathname === "/admin/api" && request.method === "POST") {
    const o = request.headers.get("origin");
    if (o && o !== url.origin) return json({ error: "forbidden" }, 403);
    const b = await request.json().catch(() => ({}));
    try { return await api(env, String(b.action || ""), b); } catch (e) { return json({ error: String(e?.message || e).slice(0, 200) }, 500); }
  }
  const me = await env.DB.prepare("SELECT id, name, display_name, credits, plan, plan_until, plan_left FROM users WHERE id = ?").bind(s.id).first();
  return page("Admin panel", ADMIN_HTML, { me, user: true, head: '<meta name="robots" content="noindex, nofollow">' });
}

const ADMIN_HTML = `<style>
.ad{display:grid;grid-template-columns:240px 1fr;gap:22px;align-items:start}.ad>*{min-width:0}
.ad aside{position:sticky;top:86px;background:#14213d;color:#fff;border-radius:24px;padding:16px}
.ad aside h2{color:#fff;font:900 19px Nunito,sans-serif;margin:4px 8px 14px}.ad aside h2 small{display:block;font:600 12px Inter,sans-serif;opacity:.6}
.an{display:grid;gap:3px}.an button{display:flex;align-items:center;gap:10px;border:0;background:none;color:#cfd7ee;font:700 14.5px Inter,sans-serif;padding:10px 12px;border-radius:12px;cursor:pointer;text-align:left}
.an button:hover{background:rgba(255,255,255,.07)}.an button.on{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff}.an em{margin-left:auto;font-style:normal;background:#ff4d6d;color:#fff;border-radius:20px;padding:0 7px;font-size:12px}
.ac h1{margin:0 0 14px;font-size:28px}.kp{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:14px}.kp div{background:#fff;border:1px solid var(--line);border-radius:18px;padding:14px}
.kp small{color:var(--mut);font-weight:700;font-size:13px}.kp b{display:block;font:900 26px Nunito,sans-serif;margin-top:2px}.kp i{font-style:normal;color:#12b76a;font-size:13px;font-weight:700}
.ch{background:#fff;border:1px solid var(--line);border-radius:18px;padding:16px;margin-bottom:14px}.ch h3{margin:0 0 12px;font:900 17px Nunito,sans-serif}
.bars{display:flex;align-items:flex-end;gap:5px;height:130px}.bars div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:4px}
.bars span{width:100%;max-width:26px;border-radius:6px 6px 2px 2px;background:#3a5bff;min-height:2px;position:relative}.bars span:hover:after{content:attr(data-v);position:absolute;bottom:100%;left:50%;transform:translateX(-50%);background:#14213d;color:#fff;font-size:12px;padding:2px 6px;border-radius:6px;white-space:nowrap}
.bars small{font-size:10.5px;color:var(--mut)}.g2{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.tb{width:100%;border-collapse:collapse;background:#fff;border-radius:16px;overflow:hidden;border:1px solid var(--line);font-size:14px}.tb th{background:#f6f8fd;text-align:left;padding:10px;font-size:12.5px;color:var(--mut)}.tb td{padding:10px;border-top:1px solid var(--line);vertical-align:top}
.tbw{overflow-x:auto;border-radius:16px}.pill{display:inline-block;border-radius:20px;padding:2px 9px;font-size:12px;font-weight:800;background:#eef1ff;color:#3a5bff}.pill.red{background:#fdecea;color:#c0392b}.pill.grn{background:#e7f8ef;color:#12b76a}
.f{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}.f input,.f select,.f textarea,.fm input,.fm textarea,.fm select{padding:10px 12px;border:1.5px solid var(--line);border-radius:12px;font:inherit;background:#fff}.f input{flex:1;min-width:160px}
.fm{display:grid;gap:10px;min-width:0;}.fm>*,.fm input,.fm select{max-width:100%;min-width:0}.fm{background:#fff;border:1px solid var(--line);border-radius:18px;padding:16px;margin-bottom:14px}.fm textarea{min-height:120px;resize:vertical}.fm label{display:flex;gap:8px;align-items:center;font-weight:600}
.btn.xs{padding:6px 10px;font-size:12.5px;border-radius:10px}.btn.red{background:#e5484d}.btn.gry{background:#eef1f6;color:var(--ink);box-shadow:none}
.it{background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px;margin-bottom:10px}.it p{margin:6px 0}.it .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.ck{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}.ck img{width:100%;border-radius:12px;max-height:280px;object-fit:contain;background:#f4f6fb}
.toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:#14213d;color:#fff;padding:10px 18px;border-radius:14px;font-weight:700;z-index:99;display:none}
@media(max-width:900px){.ad{grid-template-columns:1fr}.ad aside{position:static;padding:10px}.ad aside h2{display:none}.an{display:flex;overflow-x:auto;scrollbar-width:none}.an button{flex:none;font-size:13.5px}.kp{grid-template-columns:repeat(2,1fr)}.g2{grid-template-columns:1fr}}
</style>
<div class="ad"><aside><h2>🛠 Admin panel<small>EdCore boshqaruvi</small></h2><nav class="an" id="an"></nav></aside><section class="ac" id="ac"><p class="mut">Yuklanmoqda…</p></section></div><div class="toast" id="toast"></div>
<script>
const TABS=${JSON.stringify(TABS)};${""}let cur=(location.hash||'#panel').slice(1),PLANS=[],badge={};
const $=s=>document.querySelector(s),e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n||0).toLocaleString('ru-RU').replace(/,/g,' ');
async function A(action,b={}){const r=await fetch('/admin/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,...b})});const j=await r.json().catch(()=>({error:'Xato'}));if(j.error)toast('⚠️ '+j.error);return j}
function toast(t){const x=$('#toast');x.textContent=t;x.style.display='block';clearTimeout(x._t);x._t=setTimeout(()=>x.style.display='none',2600)}
function nav(){$('#an').innerHTML=TABS.map(([k,i,l])=>'<button class="'+(k===cur?'on':'')+'" onclick="go(\\''+k+'\\')">'+i+' '+l+(badge[k]?'<em>'+badge[k]+'</em>':'')+'</button>').join('')}
function go(k){cur=k;location.hash=k;nav();R[k]()}
const H=(t,h)=>{$('#ac').innerHTML='<h1>'+t+'</h1>'+h};
const bars=(days,vals,color)=>{const m=Math.max(1,...vals);return '<div class="bars">'+vals.map((v,i)=>'<div><span data-v="'+fmt(v)+'" style="height:'+Math.max(2,v/m*100)+'%;background:'+color+'"></span><small>'+days[i].slice(8)+'</small></div>').join('')+'</div>'};
const R={
async panel(){const d=await A('stats');if(d.error)return;const t=d.totals;badge={checks:t.checks,support:t.support};nav();
H('📊 Statistika','<div class="kp"><div><small>Foydalanuvchilar</small><b>'+fmt(t.users)+'</b><i>+'+t.newToday+' bugun</i></div><div><small>Bugun faol</small><b>'+fmt(t.activeToday)+'</b></div><div><small>Yaratilgan materiallar</small><b>'+fmt(t.works)+'</b>'+(t.fails?'<i style="color:#e5484d">'+t.fails+' xato bugun</i>':'')+'</div><div><small>Tushum</small><b>'+fmt(t.money)+'</b><i>so‘m · '+t.payments+' ta to‘lov</i></div></div>'+
'<div class="g2"><div class="ch"><h3>Yangi foydalanuvchilar (14 kun)</h3>'+bars(d.days,d.users,'#3a5bff')+'</div><div class="ch"><h3>Yaratilgan materiallar (14 kun)</h3>'+bars(d.days,d.works,'#7c4dff')+'</div></div>'+
'<div class="g2"><div class="ch"><h3>Tushum, so‘m (14 kun)</h3>'+bars(d.days,d.money,'#12b76a')+'</div><div class="ch"><h3>Turlar bo‘yicha</h3>'+d.byKind.map(k=>'<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dashed var(--line)"><span>'+k.icon+' '+e(k.label)+'</span><b>'+fmt(k.c)+'</b></div>').join('')+'</div></div>'+
'<div class="ch"><h3>So‘nggi materiallar</h3>'+d.recent.map(r=>'<div style="padding:6px 0;border-bottom:1px dashed var(--line)"><b>'+e(r.topic)+'</b> <span class="mut">· '+e(r.name||'')+' · '+e(r.created)+'</span></div>').join('')+'</div>')},
async users(q){q=q||'';H('👥 Foydalanuvchilar','<form class="f" onsubmit="event.preventDefault();R.users(this.q.value)"><input name="q" value="'+e(q)+'" placeholder="Ism yoki ID bo‘yicha qidirish"><button class="btn">Qidirish</button></form><div id="ul" class="mut">Yuklanmoqda…</div>');
if(!PLANS.length)PLANS=(await A('plans')).items||[];const d=await A('users',{q});if(d.error)return;
$('#ul').innerHTML=d.items.length?'<div class="tbw"><table class="tb"><tr><th>Foydalanuvchi</th><th>Obuna</th><th>Ishlar</th><th>Boshqaruv</th></tr>'+d.items.map(u=>'<tr><td><b>'+e(u.name)+'</b>'+(u.blocked?' <span class="pill red">bloklangan</span>':'')+'<br><small class="mut">'+(u.web?'🌐 sayt':'✈️ bot')+' · ID '+u.id+' · '+e(u.joined||'').slice(0,10)+'</small></td><td>'+(u.plan?'<span class="pill grn">'+e(({free:'Bepul',gift:'Sovg‘a'})[u.plan]||(PLANS.find(p=>p.id===u.plan)||{}).name||u.plan)+'</span> '+u.left+' ta<br><small class="mut">'+new Date(u.until).toLocaleDateString('ru-RU')+' gacha</small>':'<span class="mut">—</span>')+(u.credits?'<br><small>💰 '+fmt(u.credits)+'</small>':'')+'</td><td>'+u.works+'</td><td><select id="g'+u.id+'"><option value="">Obuna berish…</option>'+PLANS.map(p=>'<option value="'+p.id+'">'+e(p.name)+' ('+p.items+' ta)</option>').join('')+'<option value="+5">+5 material</option><option value="+10">+10 material</option><option value="-1">−1 material</option></select> <button class="btn xs" onclick="grant('+u.id+')">Berish</button> <button class="btn xs '+(u.blocked?'gry':'red')+'" onclick="blk('+u.id+','+(u.blocked?0:1)+')">'+(u.blocked?'Blokdan chiqarish':'Bloklash')+'</button></td></tr>').join('')+'</table></div>':'<div class="empty">Topilmadi</div>'},
async checks(){H('🧾 To‘lov cheklari','<div id="cl" class="mut">Yuklanmoqda…</div>');const d=await A('checks');if(d.error)return;
$('#cl').innerHTML=d.checks.length?'<div class="ck">'+d.checks.map(c=>'<div class="it">'+(c.img?'<a href="'+c.img+'" target="_blank"><img src="'+c.img+'" alt="chek"></a>':'')+'<p><b>#'+c.id+' · '+e(c.name||'')+'</b><br><span class="mut">'+e(c.created)+' · '+fmt(c.som)+' so‘m</span></p><div class="row"><button class="btn xs" onclick="chk('+c.id+',1)">✅ Tasdiqlash</button><button class="btn xs red" onclick="chk('+c.id+',0)">❌ Rad etish</button></div></div>').join('')+'</div>':'<div class="empty">Kutilayotgan cheklar yo‘q 🎉</div>'},
async support(){H('💬 Murojaatlar','<div id="sl" class="mut">Yuklanmoqda…</div>');const d=await A('support');if(d.error)return;
$('#sl').innerHTML=d.items.length?d.items.map(s=>'<div class="it"><b>'+e(s.name||'')+'</b> <span class="pill '+(s.status==='open'?'red':'grn')+'">'+(s.status==='open'?'javobsiz':'yopilgan')+'</span> <small class="mut">'+e(s.created)+'</small><p>'+e(s.text)+'</p>'+(s.answer?'<p class="mut">↪ '+e(s.answer)+'</p>':'')+(s.status==='open'?'<form class="f" onsubmit="event.preventDefault();rep('+s.id+',this.t.value)"><input name="t" placeholder="Javob yozing…"><button class="btn xs">Yuborish</button><button type="button" class="btn xs gry" onclick="cls('+s.id+')">Yopish</button></form>':'')+'</div>').join(''):'<div class="empty">Murojaatlar yo‘q</div>'},
async works(v){v=v||'public';H('🗂 Materiallar','<div class="f">'+[['public','🌍 Ommaviy'],['link','🔗 Havola orqali'],['private','🔒 Maxfiy']].map(([k,l])=>'<button class="btn xs '+(k===v?'':'gry')+'" onclick="R.works(\\''+k+'\\')">'+l+'</button>').join('')+'</div>'+(v==='public'?'<div class="card" style="margin:10px 0;padding:14px"><b>📤 Tayyor materiallarni katalogga qo‘shish</b><p class="mut" style="margin:6px 0">PPTX yoki PDF (bir nechtasini birdan tanlash mumkin). Ommaviy katalogga sizning ismingiz bilan chiqadi; boshqalar faqat saytda ko‘radi, yuklab ololmaydi.</p><select id="uwk"><option value="pres">📊 Prezentatsiya</option><option value="tarqatma">📄 Tarqatma</option><option value="dars">📝 Dars ishlanmasi</option><option value="test">✅ Test</option></select> <div style="margin:8px 0"><b style="font-size:14px">📚 Darslik (mavzular bo‘yicha joylash):</b><br><select id="uwbk" onchange="upBook()" style="width:100%;margin-top:4px"><option value="">— darslik tanlang (ixtiyoriy) —</option></select></div><input type="file" id="uwf" multiple accept=".pptx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation" onchange="upList()"><div id="uwl" style="margin-top:8px"></div><button class="btn" id="uwb" style="margin-top:8px;display:none" onclick="upWorks()">📤 Yuklash</button></div>':'')+'<div id="wl" class="mut">Yuklanmoqda…</div>');if(v==='public')upBooks();const d=await A('works',{vis:v});if(d.error)return;
$('#wl').innerHTML=d.items.length?'<div class="tbw"><table class="tb"><tr><th>Material</th><th>Muallif</th><th>👁</th><th></th></tr>'+d.items.map(w=>'<tr><td><a href="/w/'+w.id+'" target="_blank"><b>'+e(w.title)+'</b></a><br><small class="mut">'+e(w.kind)+' · '+e(w.created||'').slice(0,16)+'</small></td><td>'+e(w.author||'')+'</td><td>'+(w.views||0)+'</td><td style="white-space:nowrap">'+(w.vis!=='private'?'<button class="btn xs gry" onclick="hide('+w.id+')">🔒 Yashirish</button> ':'')+'<button class="btn xs red" onclick="del('+w.id+')">🗑</button></td></tr>').join('')+'</table></div>':'<div class="empty">Bo‘sh</div>'},
async news(edit){const d=await A('news');if(d.error)return;const n=edit?d.items.find(x=>x.id===edit)||{}:{published:1};
H('📢 Yangiliklar','<form class="fm" onsubmit="event.preventDefault();saveNews(this)"><input type="hidden" name="id" value="'+(n.id||'')+'"><div style="display:flex;gap:8px"><input name="emoji" value="'+e(n.emoji||'📢')+'" style="width:64px;text-align:center"><input name="title" style="flex:1" placeholder="Sarlavha" value="'+e(n.title||'')+'" required></div><textarea name="body" placeholder="Yangilik matni">'+e(n.body||'')+'</textarea><label><input type="checkbox" name="published" '+(n.published?'checked':'')+'> Saytda e‘lon qilish</label><label><input type="checkbox" name="pinned" '+(n.pinned?'checked':'')+'> 📌 Bosh sahifada yuqorida ko‘rsatish</label><label><input type="checkbox" name="toBot"> 📣 Botdagi barcha foydalanuvchilarga ham yuborish</label><div class="row" style="display:flex;gap:8px"><button class="btn">'+(n.id?'Saqlash':'E‘lon qilish')+'</button>'+(n.id?'<button type="button" class="btn gry" onclick="R.news()">Bekor qilish</button>':'')+'</div></form>'+
(d.items.length?d.items.map(x=>'<div class="it"><b>'+e(x.emoji)+' '+e(x.title)+'</b> '+(x.pinned?'<span class="pill">📌</span> ':'')+(x.published?'<span class="pill grn">e‘lon qilingan</span>':'<span class="pill red">qoralama</span>')+' <small class="mut">'+e(x.created)+'</small><p class="mut">'+e(String(x.body||'').slice(0,180))+'</p><div class="row"><button class="btn xs gry" onclick="R.news('+x.id+')">✏️ Tahrirlash</button><a class="btn xs gry" href="/yangiliklar/'+x.id+'" target="_blank">👁</a><button class="btn xs red" onclick="delNews('+x.id+')">🗑</button></div></div>').join(''):'<div class="empty">Hali yangilik yo‘q</div>'))},
async promo(){const d=await A('promos');if(d.error)return;H('🎟 Promokodlar','<form class="fm" onsubmit="event.preventDefault();mkPromo(this)"><div style="display:flex;gap:8px;flex-wrap:wrap"><input name="code" placeholder="KOD (masalan USTOZ2026)" style="flex:1"><input name="credits" type="number" placeholder="So‘m" style="width:120px"><input name="uses" type="number" placeholder="Soni" style="width:100px"><button class="btn">Saqlash</button></div><small class="mut">Promokod foydalanuvchi balansiga so‘m qo‘shadi.</small></form>'+
(d.items.length?'<div class="tbw"><table class="tb"><tr><th>Kod</th><th>Summa</th><th>Qolgan</th><th>Ishlatilgan</th></tr>'+d.items.map(p=>'<tr><td><b>'+e(p.code)+'</b></td><td>'+fmt(p.credits)+'</td><td>'+p.uses_left+'</td><td>'+p.used+'</td></tr>').join('')+'</table></div>':''))},
async books(){const d=await A('books');if(d.error)return;setTimeout(()=>autoCovers(d.items),300);setTimeout(()=>{const c=new URLSearchParams(location.search).get('cat'),f=document.getElementById('bf');if(c!==null&&f&&CAT[+c]){f.cs.value=CAT[+c][0];catOpts(f);f.cat.value=c;f.scrollIntoView({behavior:'smooth'});toast('📕 '+CAT[+c][0]+'-sinf '+CAT[+c][1]+' — endi PDF faylni tanlang')}},80);
H('📚 Darsliklar','<div class="note" style="margin-bottom:12px">📲 <b>Tez yo‘l:</b> darslik PDF ini Telegram kanaldan botga <b>forward</b> qiling — bot darslikni o‘zi aniqlaydi, so‘ng saytga joylab, paragraf va betlarni ajratadi (20 MB gacha fayllar). Kattaroq fayllarni shu yerdan yuklang.</div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 12px"><button type="button" class="btn xs" onclick="bAll()">🔁 Barcha darsliklar mavzularini qayta aniqlash</button><span id="ball" class="mut" style="font-size:13px"></span></div><form class="fm" id="bf" onsubmit="event.preventDefault();upBook(this)"><b>➕ Yangi darslik (PDF)</b><input type="file" name="f" accept="application/pdf" required><div style="display:flex;gap:8px;flex-wrap:wrap"><select name="cs" onchange="catOpts(this.form)" required><option value="">Sinf</option>'+[1,2,3,4,5,6,7,8,9,10,11].map(x=>'<option value="'+x+'">'+x+'-sinf</option>').join('')+'</select><select name="cat" required style="flex:1;min-width:180px"><option value="">Avval sinfni tanlang</option></select></div><input name="title" placeholder="Nomi (ixtiyoriy — katalogdagi nom olinadi)"><input name="year" placeholder="Nashr yili (ixtiyoriy)"><input name="authors" placeholder="Mualliflar (ixtiyoriy)"><button class="btn">⬆ Yuklash</button><div id="bp" class="mut"></div></form>'+
(d.items.length?d.items.map(b=>'<div class="it"><b>'+e(b.title||b.fan)+'</b> <span class="pill">'+e(b.sinf)+'-sinf · '+e(b.fan)+'</span> '+(b.ready&&!b.topics&&b.textpages===0?'<span class="pill red">📷 skanerlangan — matnli nusxasini yuklang</span> ':'')+(b.cat!=null&&CAT[b.cat]?'<span class="pill grn">🔗 katalog: '+e(CAT[b.cat][0]+'-sinf '+CAT[b.cat][1])+'</span> ':'<span class="pill red">katalogga ulanmagan</span> ')+(b.ready?'<span class="pill grn">saytda</span>':'<span class="pill red">yuklanmagan</span>')+'<p class="mut">'+e(b.kind||'')+' · '+(b.pages||0)+' bet · '+((b.size||0)/1048576).toFixed(1)+' MB · matnli bet: '+b.textp+' · mavzular: '+b.topics+(b.topics?' (tavsifsiz: '+b.nosum+')':'')+' · 👁 '+b.views+' · ⬇ '+b.downloads+'</p><div class="row">'+(b.ready?'<a class="btn xs gry" href="/darslik/'+b.id+'" target="_blank">👁 Ko‘rish</a>':'')+'<button class="btn xs" onclick="bTop('+b.id+')">🧠 Mavzularga ajratish</button>'+(b.topics?'<button class="btn xs gry" onclick="bToc('+b.id+')">✏️ Mundarijani tuzatish</button>':'')+'<button class="btn xs gry" onclick="bCat('+b.id+','+(b.cat==null?'null':b.cat)+')">🔗 Katalog</button>'+(b.topics&&b.nosum?'<button class="btn xs" onclick="bSum('+b.id+')">📝 Tavsiflar ('+b.nosum+')</button>':'')+'<button class="btn xs red" onclick="bDel('+b.id+')">🗑</button></div><div id="bs'+b.id+'" class="mut"></div></div>').join(''):'<div class="empty">Hali darslik yo‘q</div>'))},
async reviews(){H('⭐ Sharhlar','<p class="mut">Foydalanuvchilar Kabinetdan qoldirgan sharhlar. Tasdiqlanganlari bosh sahifadagi «O‘qituvchilar fikri» bo‘limida chiqadi.</p><div id="rl" class="mut">Yuklanmoqda…</div>');const d=await A('reviews');if(d.error)return;
$('#rl').innerHTML=d.items.length?d.items.map(r=>'<div class="it"><b>'+e(r.name||'')+'</b> <span style="color:#ffb800">'+'★'.repeat(r.rating)+'</span> '+(r.approved?'<span class="pill grn">saytda</span>':'<span class="pill red">kutilmoqda</span>')+' <small class="mut">'+e(r.created)+'</small><p>'+e(r.text)+'</p><div class="row">'+(r.approved?'<button class="btn xs gry" onclick="rvOk('+r.id+',0)">Saytdan olish</button>':'<button class="btn xs" onclick="rvOk('+r.id+',1)">✅ Saytga chiqarish</button>')+'<button class="btn xs red" onclick="rvDel('+r.id+')">🗑</button></div></div>').join(''):'<div class="empty">Hali sharh yo‘q</div>'},
bcast(){H('📣 Xabar tarqatish','<form class="fm" onsubmit="event.preventDefault();bc(this)"><textarea name="t" placeholder="Botdagi barcha foydalanuvchilarga yuboriladigan xabar…"></textarea><button class="btn">Ko‘rib chiqish</button><small class="mut">Xabar Telegram bot orqali yuboriladi. Tugagach botda hisobot keladi.</small></form>')}
};
async function grant(id){const v=$('#g'+id).value;if(!v)return toast('Obuna yoki sonni tanlang');const b=/^[+-]/.test(v)?{id,items:Number(v)}:{id,plan:v};const r=await A('grant',b);if(r.ok){toast('✅ '+r.msg);R.users($('input[name=q]')?.value)}}
async function blk(id,on){if(!confirm(on?'Bloklansinmi?':'Blokdan chiqarilsinmi?'))return;const r=await A('block',{id,on});if(r.ok)R.users($('input[name=q]')?.value)}
async function chk(id,ok){if(!confirm(ok?'Tasdiqlaysizmi?':'Rad etasizmi?'))return;const r=await A('check',{id,ok});if(r.ok){toast(ok?'✅ Tasdiqlandi':'❌ Rad etildi');R.checks();R.panel&&A('stats').then(d=>{if(d.totals){badge.checks=d.totals.checks;nav()}})}}
async function rep(id,t){const r=await A('reply',{id,text:t});if(r.ok!==false&&!r.error){toast('✅ Javob yuborildi');R.support()}}
async function cls(id){await A('close',{id});R.support()}
async function hide(id){if(!confirm('Material yashirilsinmi (maxfiy bo‘ladi)?'))return;await A('work_hide',{id});toast('🔒 Yashirildi');R.works()}
async function del(id){if(!confirm('Material butunlay o‘chirilsinmi? Qaytarib bo‘lmaydi.'))return;await A('work_del',{id});toast('🗑 O‘chirildi');R.works()}
async function saveNews(f){if(f.toBot.checked&&!confirm('Yangilik botdagi BARCHA foydalanuvchilarga yuboriladi. Davom etasizmi?'))return;const r=await A('news_save',{id:Number(f.id.value)||0,emoji:f.emoji.value,title:f.title.value,body:f.body.value,published:f.published.checked,pinned:f.pinned.checked,toBot:f.toBot.checked});if(r.ok){toast(r.sent?'✅ E‘lon qilindi va botga yuborilmoqda':'✅ Saqlandi');R.news()}}

const SINF=${JSON.stringify(SINFLAR)},FAN=${JSON.stringify(FANLAR)},CAT=${JSON.stringify(CATALOG.map(r => [r[0], r[1]])).replace(/</g, "\\u003c")};
function catOpts(f){const s=+f.cs.value;f.cat.innerHTML='<option value="">Darslikni tanlang</option>'+CAT.map((c,i)=>c[0]===s?'<option value="'+i+'">'+e(c[1])+'</option>':'').join('')}
async function bCat(id,cur){const s=prompt('Sinf raqamini yozing (1–11):',cur!=null&&CAT[cur]?CAT[cur][0]:'');if(!s)return;const list=CAT.map((c,i)=>[c,i]).filter(([c])=>c[0]===+s);if(!list.length)return toast('Bunday sinf yo‘q');const n=prompt(list.map(([c],k)=>(k+1)+'. '+c[1]).join('\\n')+'\\n\\nRaqamini yozing:');const pick=list[(+n||0)-1];if(!pick)return;const r=await A('book_cat',{id,cat:pick[1]});if(r.ok){toast('🔗 Ulandi: '+s+'-sinf '+pick[0][1]);R.books()}}
async function autoCovers(items){const need=items.filter(b=>b.ready&&!b.hascover);if(!need.length)return;try{await lib()}catch{return}for(const b of need){try{const doc=await pdfjsLib.getDocument({url:'/kitob/'+b.id+'.pdf',rangeChunkSize:524288,disableAutoFetch:true,disableStream:true}).promise;const pg=await doc.getPage(1),v0=pg.getViewport({scale:1}),v=pg.getViewport({scale:320/v0.width}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;await pg.render({canvasContext:c.getContext('2d'),viewport:v}).promise;await A('book_cover',{id:b.id,cover:c.toDataURL('image/jpeg',.72)})}catch(e){}}}
async function bToc(id){const d=await A('book_toc_get',{id});if(!d.ok)return;H('✏️ Mundarijani tuzatish','<p class="mut">Har qatorda bitta mavzu: <b>§ | mavzu nomi | boshlanish beti | bob nomi</b>. Bet raqami — PDF dagi sahifa tartib raqami (ko‘rgichdagi raqam). Saqlasangiz, mavzu matnlari shu betlar bo‘yicha qayta olinadi.</p><form class="fm" onsubmit="event.preventDefault();sToc('+id+',this)"><textarea name="t" style="min-height:60vh;font:13px/1.5 monospace">'+e(d.text)+'</textarea><div style="display:flex;gap:8px"><button class="btn">💾 Saqlash</button><a class="btn gry" href="/kitob/'+id+'" target="_blank">📖 Darslikni ochish</a><button type="button" class="btn gry" onclick="R.books()">Bekor</button></div></form>')}
async function sToc(id,f){const r=await A('book_toc',{id,text:f.t.value});if(r.ok){toast('✅ '+r.n+' ta mavzu saqlandi');R.books()}else toast(r.error||'Xato')}
function lib(){return window.pdfjsLib?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='/vendor/pdfjs/pdf.min.js';s.onload=()=>{pdfjsLib.GlobalWorkerOptions.workerSrc='/vendor/pdfjs/pdf.worker.min.js';ok()};s.onerror=no;document.head.appendChild(s)})}
async function upBook(f){const file=f.f.files[0];if(!file)return;const P=$('#bp'),btn=f.querySelector('button');btn.disabled=true;const say=t=>P.textContent=t;
try{const r=await A('book_new',{cat:f.cat.value,title:f.title.value,authors:f.authors.value,year:f.year.value});if(!r.ok)throw new Error(r.error||'Xato');const id=r.id,C=r.chunk,N=Math.ceil(file.size/C);
for(let n=0;n<N;n++){say('⬆ Fayl yuklanmoqda: '+Math.round(n/N*100)+'%');let ok=false;for(let t=0;t<3&&!ok;t++){const x=await fetch('/admin/book/'+id+'/'+n,{method:'POST',body:file.slice(n*C,(n+1)*C)}).then(r=>r.json()).catch(()=>null);ok=x&&x.ok}if(!ok)throw new Error('Yuklashda uzilish ('+n+'-bo‘lak). Internetni tekshirib, qayta urinib ko‘ring.')}
say('🖼 Muqova tayyorlanmoqda…');let pages=0,cover='';try{await lib();const doc=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;pages=doc.numPages;const pg=await doc.getPage(1),v0=pg.getViewport({scale:1}),v=pg.getViewport({scale:320/v0.width}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;await pg.render({canvasContext:c.getContext('2d'),viewport:v}).promise;cover=c.toDataURL('image/jpeg',.72)}catch(e){}
const dn=await A('book_done',{id,size:file.size,pages,cover});if(!dn.ok)throw new Error(dn.error||'Xato');const msg=dn.server?'✅ Fayl yuklandi! Endi server betlarni o‘qib, mavzularga ajratadi — 3–5 daqiqada bot xabar beradi.':'✅ Darslik yuklandi';say(msg);toast('✅ Darslik yuklandi');f.reset();btn.disabled=false;setTimeout(async()=>{await R.books();const P2=$('#bp');if(P2)P2.textContent=msg},2000)}
catch(err){say('⚠️ '+(err&&err.message||'Xato yuz berdi'));btn.disabled=false}}
async function bTop(id,quiet){const s=$('#bs'+id);if(s)s.textContent='🧠 Mavzular ajratilmoqda (1 daqiqagacha)…';const r=await A('book_topics',{id});if(r.ok){toast('✅ '+r.n+' ta mavzu topildi');await bSum(id)}else if(s)s.textContent='⚠️ '+(r.error||'');if(!quiet)R.books()}
let TOPS=[];
async function upBooks(){const d=await A('books');if(d.error)return;const sel=$('#uwbk');if(!sel)return;(d.items||[]).filter(b=>b.ready!==0).sort((a,b)=>(parseInt(a.sinf)||0)-(parseInt(b.sinf)||0)).forEach(b=>{const o=document.createElement('option');o.value=b.id;o.textContent=b.title||((b.sinf||'')+'-sinf '+(b.fan||''));sel.appendChild(o)})}
async function upBook(){const id=$('#uwbk').value;TOPS=[];if(id){const d=await A('book_tlist',{id:+id});TOPS=d.items||[]}upList()}
const nrm=x=>String(x||'').toLowerCase().replace(/[ʻʼ‘’'\\x60]/g,'').replace(/[^a-zа-яё0-9ўқғҳ]+/g,' ').trim();
function guessTopic(name){const n=nrm(name),m=n.match(/(^|\\D)(\\d{1,2})(\\D|$)/);let best=null,bs=0;for(const t of TOPS){const tw=nrm(t.title).split(' ').filter(w=>w.length>3);if(!tw.length)continue;let h=tw.filter(w=>n.includes(w.slice(0,Math.max(4,w.length-2)))).length/tw.length;if(m&&String(t.num||'').replace(/\\D/g,'')===m[2])h+=0.35;if(h>bs){bs=h;best=t}}return bs>=0.34?best:null}
function upList(){const fs=[...$('#uwf').files];$('#uwl').innerHTML=fs.map((f,i)=>{const g=guessTopic(f.name);return '<div style="border:1px solid #e3e7f0;border-radius:10px;padding:8px;margin:6px 0"><div style="display:flex;gap:6px;align-items:center"><input id="uwt'+i+'" value="'+e(f.name.replace(/\\.(pptx|pdf)$/i,''))+'" style="flex:1;min-width:0"><small class="mut" style="max-width:45%" id="uws'+i+'">'+(f.size/1048576).toFixed(1)+' MB</small></div>'+(TOPS.length?'<select id="uwp'+i+'" style="width:100%;margin-top:6px"><option value="">— mavzusiz —</option>'+TOPS.map(t=>'<option value="'+t.id+'"'+(g&&g.id===t.id?' selected':'')+'>'+e((t.num?t.num+'. ':'')+t.title)+'</option>').join('')+'</select>'+(g?'<small class="mut">🔎 nomidan topildi — tekshiring</small>':'<small class="mut" style="color:#b45309">⚠️ mavzuni tanlang</small>'):'')+'</div>'}).join('');$('#uwb').style.display=fs.length?'':'none'}
async function upWorks(){const fs=[...$('#uwf').files],k=$('#uwk').value;$('#uwb').disabled=true;let ok=0;for(let i=0;i<fs.length;i++){const f=fs[i],st=$('#uws'+i);st.textContent='⏳ yuklanmoqda…';try{const tp=$('#uwp'+i)?$('#uwp'+i).value:'';const r=await fetch('/admin/upwork?name='+encodeURIComponent(f.name)+'&title='+encodeURIComponent($('#uwt'+i).value)+'&kind='+k+'&topic='+tp,{method:'POST',body:f});const j=await r.json().catch(()=>({error:'server '+r.status}));if(j.ok){ok++;st.innerHTML='✅ <a href="/w/'+j.id+'" target="_blank">ochish</a>'}else st.textContent='❌ '+(j.error||'xato')}catch(x){st.textContent='❌ tarmoq xatosi'}}$('#uwb').disabled=false;if(ok)setTimeout(()=>R.works('public'),1500)}
async function bAll(){const d=await A('books');if(d.error)return;const L=d.items.filter(b=>b.ready);if(!confirm(L.length+' ta darslik mavzulari darslikning o‘z mundarijasidan qayta aniqlanadi. Bir necha daqiqa vaqt oladi, sahifani yopmang. Boshlaymizmi?'))return;const box=$('#ball');let i=0;for(const b of L){i++;if(box)box.textContent='⏳ '+i+'/'+L.length+': '+b.title+' — mundarija o‘qilmoqda…';const r=await A('book_topics',{id:b.id});if(box)box.textContent='⏳ '+i+'/'+L.length+': '+b.title+(r.ok?' — '+r.n+' ta mavzu, tavsiflar…':' — ⚠️ '+(r.error||'xato'));if(r.ok){let left=1,g=0;while(left>0&&g++<40){const q=await A('book_sum',{id:b.id});if(!q.ok)break;left=q.left}}}if(box)box.textContent='✅ Tayyor: '+L.length+' ta darslik qayta hisoblandi';R.books()}
async function bSum(id){let left=1;while(left>0){const s=$('#bs'+id);const r=await A('book_sum',{id});if(!r.ok)break;left=r.left;if(s)s.textContent='📝 Mavzu tavsiflari yozilmoqda… qoldi: '+left}R.books()}
async function bDel(id){if(!confirm('Darslik va uning mavzulari butunlay o‘chirilsinmi?'))return;await A('book_del',{id});R.books()}
async function rvOk(id,on){await A('review_ok',{id,on});toast(on?'✅ Saytga chiqdi':'Olib tashlandi');R.reviews()}
async function rvDel(id){if(!confirm('Sharh o‘chirilsinmi?'))return;await A('review_del',{id});R.reviews()}
async function delNews(id){if(!confirm('Yangilik o‘chirilsinmi?'))return;await A('news_del',{id});R.news()}
async function mkPromo(f){const r=await A('promo',{code:f.code.value,credits:f.credits.value,uses:f.uses.value});if(r.ok){toast('✅ Saqlandi');R.promo()}}
async function bc(f){const t=f.t.value;const p=await A('broadcast',{text:t});if(!p.ok)return;if(!confirm('Xabar '+p.n+' ta foydalanuvchiga yuboriladi. Yuborilsinmi?'))return;const r=await A('broadcast',{text:t,confirm:1});if(r.ok){toast('📣 Tarqatish boshlandi');f.t.value=''}}
if(!R[cur])cur='panel';nav();R[cur]();A('stats').then(d=>{if(d.totals){badge={checks:d.totals.checks,support:d.totals.support};nav()}});A('reviews').then(d=>{const n=(d.items||[]).filter(r=>!r.approved).length;if(n){badge.reviews=n;nav()}});
</script>`;

// ---------------- Ommaviy yangiliklar sahifalari ----------------
export async function handleNews(request, env, url) {
  await ensureNews(env);
  const m = url.pathname.match(/^\/yangiliklar\/(\d+)$/);
  const nl = s => esc(s).replace(/\n/g, "<br>");
  if (m) {
    const n = await env.DB.prepare("SELECT * FROM news WHERE id = ? AND published = 1").bind(Number(m[1])).first();
    if (!n) return page("Topilmadi", `<div class="empty">Yangilik topilmadi.</div>`, { status: 404 });
    return page(n.title, `<p><a href="/yangiliklar" style="color:var(--acc);text-decoration:none;font-weight:700">← Barcha yangiliklar</a></p><article class="box" style="max-width:760px"><span style="font-size:44px">${esc(n.emoji || "📢")}</span><h1 style="margin:8px 0">${esc(n.title)}</h1><p class="mut">📅 ${esc(String(n.created || "").slice(0, 10))}</p><div style="font-size:17px;line-height:1.7">${nl(n.body)}</div></article>`, { desc: String(n.body || "").slice(0, 160) });
  }
  const rows = (await env.DB.prepare("SELECT * FROM news WHERE published = 1 ORDER BY pinned DESC, id DESC LIMIT 50").all()).results || [];
  return page("Yangiliklar", `<h1>📢 Yangiliklar</h1><p class="mut">EdCore'dagi yangi imkoniyatlar, o'yinlar va e'lonlar.</p>
${rows.length ? `<div style="display:grid;gap:12px;max-width:820px">${rows.map(n => `<a class="box" href="/yangiliklar/${n.id}" style="display:flex;gap:14px;text-decoration:none;color:var(--ink);margin:0"><span style="font-size:36px">${esc(n.emoji || "📢")}</span><span style="min-width:0"><b style="font:900 19px Nunito,sans-serif">${n.pinned ? "📌 " : ""}${esc(n.title)}</b><br><span class="mut">${esc(String(n.created || "").slice(0, 10))} · ${esc(String(n.body || "").slice(0, 140))}${String(n.body || "").length > 140 ? "…" : ""}</span></span></a>`).join("")}</div>` : `<div class="empty">Hozircha yangiliklar yo'q.</div>`}`, { desc: "EdCore yangiliklari va e'lonlari" });
}

// ---------------- Aloqa (qo'llab-quvvatlash) ----------------
export async function contactPage(request, env, url, me) {
  let note = "";
  if (request.method === "POST") {
    if (!me) return Response.redirect(`${url.origin}/kirish?next=/aloqa`, 303);
    const t = String((await request.formData()).get("text") || "").trim().slice(0, 2000);
    if (t.length < 5) note = `<p class="err">Xabarni to'liqroq yozing.</p>`;
    else {
      const open = (await env.DB.prepare("SELECT COUNT(*) AS c FROM support WHERE user_id = ? AND status = 'open'").bind(me.id).first())?.c || 0;
      if (open >= 3) note = `<p class="err">Sizda javob kutilayotgan 3 ta murojaat bor. Javobni kuting.</p>`;
      else {
        const id = (await env.DB.prepare("INSERT INTO support (user_id, text, created, status) VALUES (?, ?, ?, 'open') RETURNING id").bind(me.id, t, Date.now()).first())?.id;
        try { const { tg } = await import("./tg.js"); if (env.ADMIN_ID) await tg(env, "sendMessage", { chat_id: Number(env.ADMIN_ID), text: `💬 Saytdan murojaat #${id}\n👤 ${me.display_name || me.name || "Foydalanuvchi"}\n\n${t}\n\nJavob: edcore.uz/admin#support` }); } catch {}
        return Response.redirect(`${url.origin}/aloqa?ok=1`, 303);
      }
    }
  }
  const mine = me ? (await env.DB.prepare("SELECT id, text, status, answer, created FROM support WHERE user_id = ? ORDER BY id DESC LIMIT 10").bind(me.id).all()).results || [] : [];
  const bot = (await env.DB.prepare("SELECT v FROM kv WHERE k = 'bot:username'").first().catch(() => null))?.v || "Slayd_yasovchi_uz_bot";
  const sup = String(env.SUPPORT || "").trim();
  return page("Aloqa", `<style>.al{display:grid;grid-template-columns:1fr 1.2fr;gap:18px;align-items:start}.al .box{margin:0}.cc{display:flex;gap:12px;align-items:center;padding:12px;border:1px solid var(--line);border-radius:16px;text-decoration:none;color:var(--ink);margin-top:10px}.cc span{width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:#eaf0ff}.cc small{display:block;color:var(--mut)}
.al textarea{width:100%;min-height:140px;padding:12px 14px;border:1.5px solid var(--line);border-radius:12px;font:inherit;resize:vertical;box-sizing:border-box}.sm2{border-top:1px dashed var(--line);padding:10px 0}.sm2 .ans{background:#e7f8ef;border-radius:12px;padding:8px 12px;margin-top:6px}@media(max-width:900px){.al{grid-template-columns:1fr}}</style>
<h1>💬 Aloqa va yordam</h1><p class="mut" style="font-size:17px">Savol, taklif yoki muammo bo'lsa — yozing. Odatda bir kun ichida javob beramiz.</p>
<div class="al"><div class="box"><h3 style="margin-top:0">Bog'lanish yo'llari</h3>
<a class="cc" href="https://t.me/${esc(bot)}" target="_blank" rel="noopener"><span>✈️</span><div><b>Telegram bot</b><small>@${esc(bot)} → «Aloqa» tugmasi</small></div></a>
${sup ? `<a class="cc" href="${/^@/.test(sup) ? `https://t.me/${esc(sup.slice(1))}` : /^\+?\d[\d\s-]+$/.test(sup) ? `tel:${esc(sup.replace(/[\s-]/g, ""))}` : "#"}"><span>📞</span><div><b>Qo'llab-quvvatlash</b><small>${esc(sup)}</small></div></a>` : ""}
<a class="cc" href="/yangiliklar"><span>📢</span><div><b>Yangiliklar</b><small>Yangi imkoniyatlar va e'lonlar</small></div></a>
<p class="mut" style="font-size:14px;margin-top:14px">📄 <a href="/maxfiylik">Maxfiylik siyosati</a> · <a href="/shartlar">Foydalanish shartlari</a></p></div>
<div class="box"><h3 style="margin-top:0">✉️ Xabar yozish</h3>${url.searchParams.get("ok") ? `<p class="okm" style="background:#e7f8ef;color:#12855a;border-radius:12px;padding:8px 12px;font-weight:700">✅ Xabaringiz yuborildi. Javob shu sahifada ko'rinadi.</p>` : ""}${note}
${me ? `<form method="post"><textarea name="text" maxlength="2000" placeholder="Muammoni yoki savolingizni batafsil yozing…" required></textarea><button class="btn" style="margin-top:10px">Yuborish</button></form>` : `<p>Xabar yuborish uchun saytga kiring.</p><a class="btn" href="/kirish?next=/aloqa">Kirish</a>`}
${mine.length ? `<h3>Mening murojaatlarim</h3>${mine.map(m => `<div class="sm2"><small class="mut">#${m.id} · ${m.status === "open" ? "⏳ javob kutilmoqda" : "✅ javob berildi"}</small><div>${esc(m.text)}</div>${m.answer ? `<div class="ans">💬 ${esc(m.answer)}</div>` : ""}</div>`).join("")}` : ""}</div></div>`,
    { me, user: !!me, desc: "EdCore bilan bog'lanish: Telegram bot, qo'llab-quvvatlash va savollar uchun forma.", canonical: "https://edcore.uz/aloqa" });
}
