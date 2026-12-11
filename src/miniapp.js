// Telegram Mini App: ish yaratish, o'yinlarni ilovada o'ynash, balans (so'm) va to'lov.
// Ilova sahifasi: GET /app ; API: POST /api/* (Telegram initData imzosi bilan tekshiriladi)
import { topicSource, topicLabel, topicPages } from "./darslik.js";
import APP_HTML from "./app.html";
import { sessionFrom } from "./site.js";
import { tg } from "./tg.js";
import { ensureSchema, getUser, KINDS, costOf, packages, usePromo, som, planActive, planUntilText, clearSources } from "./db.js";
import { appCreate, appCardPay, appDefaults, DESC, decideCheck, adminReply } from "./bot.js";
import { GAMES, buildGame, TEAM_GAMES } from "./game.js";
import { THEMES } from "./pptx.js";
import { DOC_SIZES, ESSE_SIZES, TEST_LEVELS, CARD_DESIGNS } from "./content.js";
import { autoPayOn, clickOn, paymeOn, createOrder, payLinks } from "./pay.js";
import { gameSample } from "./samples.js";
import { setJob } from "./flow.js";
import { roomFromWork } from "./live/live.js";

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? enc.encode(key) : key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, enc.encode(data));
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8" } });

// https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
export async function verifyInitData(env, initData) {
  const p = new URLSearchParams(initData || "");
  const hash = p.get("hash");
  if (!hash) return null;
  p.delete("hash");
  const dcs = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = await hmac("WebAppData", env.BOT_TOKEN);
  if (hex(await hmac(secret, dcs)) !== hash) return null;
  if (Date.now() / 1000 - Number(p.get("auth_date") || 0) > 7 * 86400) return null;
  try { return JSON.parse(p.get("user") || "null"); } catch { return null; }
}
const gameToken = async (env, id, uid) => hex(await hmac(env.BOT_TOKEN, `game:${id}:${uid}`)).slice(0, 24);

export function meta(env) {
  const D = appDefaults(), sz = o => Object.entries(o).map(([k, v]) => ({ v: k, l: v.label }));
  const teamGames = TEAM_GAMES;
  return {
    kinds: ["toplam", "pres", "oyin", "dars", "test", "tarqatma", "konspekt", "mustaqil", "referat", "kurs", "esse"].filter(k => KINDS[k])
      .map(k => ({ id: k, label: KINDS[k].label, icon: KINDS[k].icon, cost: costOf(env, k), desc: DESC[k] || "", defaults: D[k] })),
    themes: THEMES.map((t, i) => ({ v: i, l: t.name, c: [t.dark, t.accent, t.light, t.text] })),
    games: Object.entries(GAMES).map(([id, g]) => ({ id, label: g.label, icon: g.icon, about: g.about, teams: teamGames.includes(id) })),
    sizes: { kurs: sz(DOC_SIZES.kurs), mustaqil: sz(DOC_SIZES.mustaqil), referat: sz(DOC_SIZES.referat), esse: sz(ESSE_SIZES) },
    levels: Object.entries(TEST_LEVELS).map(([k, v]) => ({ v: k, l: v.label })),
    designs: CARD_DESIGNS.map((d, i) => ({ v: i, l: d.name, icon: d.icon, c: d.cols.slice(0, 4) })),
  };
}

export async function handleApp(request, env, url) {
  if (url.pathname === "/app") return new Response(APP_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });

  // O'yinni ilovada ochish: o'z o'yini (imzoli havola) yoki namuna
  const gm = url.pathname.match(/^\/play\/(\d+)$/);
  if (gm) {
    const w = await env.DB.prepare("SELECT * FROM works WHERE id = ? AND kind = 'oyin'").bind(Number(gm[1])).first();
    if (!w || url.searchParams.get("t") !== await gameToken(env, w.id, w.user_id)) return new Response("Topilmadi", { status: 404 });
    const f = await tg(env, "getFile", { file_id: w.file_id });
    if (!f.ok) return new Response("Fayl topilmadi", { status: 404 });
    const r = await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${f.result.file_path}`);
    return new Response(r.body, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, max-age=600" } });
  }
  const sm = url.pathname.match(/^\/play\/sample\/([a-z]+)$/);
  if (sm && GAMES[sm[1]]) return new Response(gameSample(sm[1], (await env.DB.prepare("SELECT v FROM kv WHERE k = 'bot:username'").first())?.v), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" } });

  // Admin: chek rasmini ko'rsatish (imzoli havola)
  const fm = url.pathname.match(/^\/api\/file\/(.+)$/);
  if (fm && request.method === "GET") {
    const fid = decodeURIComponent(fm[1]);
    if (url.searchParams.get("t") !== hex(await hmac(env.BOT_TOKEN, `file:${fid}`)).slice(0, 24)) return new Response("forbidden", { status: 403 });
    const f = await tg(env, "getFile", { file_id: fid });
    if (!f.ok) return new Response("Fayl topilmadi", { status: 404 });
    const r = await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${f.result.file_path}`);
    return new Response(r.body, { headers: { "content-type": r.headers.get("content-type") || "image/jpeg", "cache-control": "private, max-age=3600" } });
  }
  if (request.method !== "POST" || !url.pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
  await ensureSchema(env);
  const body = await request.json().catch(() => ({}));
  // Telegram ichida — initData; saytda (EdCore) — Telegram orqali kirilgan sessiya cookie
  const from = (await verifyInitData(env, body.initData)) || (await sessionFrom(env, request));
  if (!from) return json({ error: "Avval Telegram orqali kiring: /kirish" }, 401);
  const u = await getUser(env, from);
  if (u.blocked) return json({ error: "⛔ Siz bloklangansiz" }, 403);

  if (url.pathname.startsWith("/api/admin/")) {
    if (!isAdmin(env, u.id)) return json({ error: "Faqat admin uchun" }, 403);
    return adminApi(env, url.pathname.slice(11), body);
  }
  switch (url.pathname) {
    case "/api/me": {
      const games = (await env.DB.prepare("SELECT id, title, created FROM works WHERE user_id = ? AND kind = 'oyin' ORDER BY id DESC LIMIT 30").bind(u.id).all()).results || [];
      const pk = packages(env).map(p => ({ id: p.id, credits: p.credits, som: p.som, stars: p.stars, name: p.name, items: p.items, days: p.days, somText: p.som ? som(p.som) : "" }));
      return json({
        user: { id: u.id, name: u.name, credits: u.credits || 0, lang: u.lang || "uz", planLeft: planActive(u) ? u.plan_left : 0, planUntil: planActive(u) ? planUntilText(u) : "" }, admin: isAdmin(env, u.id),
        meta: meta(env), packages: pk,
        pay: { auto: autoPayOn(env), click: clickOn(env), payme: paymeOn(env), card: !!env.CARD_INFO, stars: true },
        games: await Promise.all(games.map(async g => ({ id: g.id, title: g.title, created: g.created, url: `/play/${g.id}?t=${await gameToken(env, g.id, u.id)}` }))),
      });
    }
    case "/api/create": {
      if (body.mavzu) { // darslik mavzusi: uning matni manba sifatida biriktiriladi (faqat server ichida)
        const t = await topicSource(env, body.mavzu);
        if (t?.text) {
          await clearSources(env, u.id);
          await env.DB.prepare("INSERT INTO sources (user_id, file_id, mime, name, size, group_id, created) VALUES (?, ?, 'text/inline', ?, ?, NULL, ?)")
            .bind(u.id, `${t.sinf}-sinf ${t.fan} darsligi, ${t.num || ""} «${t.title}»\n\n${t.text}`.slice(0, 40000), `Darslik: ${topicLabel(t)}`, t.text.length, Date.now()).run();
          const pg = await topicPages(env, body.mavzu); // darslikdagi rasmlar slaydlarga
          if (pg) await env.DB.prepare("INSERT INTO sources (user_id, file_id, mime, name, size, group_id, created) VALUES (?, ?, 'x/darslik', 'Darslik rasmlari', 0, NULL, ?)").bind(u.id, pg, Date.now()).run();
          if (!String(body.topic || "").trim()) body.topic = t.title;
        }
      }
      const r = await appCreate(env, from, { kind: body.kind, topic: body.topic, opts: body.opts });
      if (r?.error) return json({ error: r.error });
      await setJob(env, u.id, { status: "run", kind: body.kind, topic: body.topic, steps: ["⏳ Navbatga qo'yildi"], works: [], err: null, started: Date.now() });
      return json({ ok: true });
    }
    case "/api/buy": {
      const pkg = packages(env).find(p => p.id === body.pkg);
      if (!pkg) return json({ error: "Paket topilmadi" });
      if (body.method === "auto") {
        if (!autoPayOn(env)) return json({ error: "Avtomatik to'lov hali ulanmagan" });
        const order = await createOrder(env, u.id, pkg.id);
        return json({ ok: true, order: order.id, links: await payLinks(env, order) });
      }
      if (body.method === "stars") {
        const r = await tg(env, "createInvoiceLink", { title: `Hisobga ${som(pkg.credits)}`, description: `Slayd Core hisobiga ${som(pkg.credits)}: prezentatsiya, dars ishlanmasi, test, o'yin va boshqa materiallar uchun. Muddatsiz.`, payload: `${pkg.id}:${u.id}`, provider_token: "", currency: "XTR", prices: [{ label: `Hisobga ${som(pkg.credits)}`, amount: pkg.stars }] });
        return r.ok ? json({ ok: true, invoice: r.result }) : json({ error: r.description || "To'lov oynasini ochib bo'lmadi" });
      }
      if (body.method === "card") {
        if (!env.CARD_INFO) return json({ error: "Karta orqali to'lov sozlanmagan" });
        await appCardPay(env, from, pkg.id);
        return json({ ok: true, chat: true });
      }
      return json({ error: "To'lov usuli noma'lum" });
    }
    case "/api/job": { // ish holati va tayyor natijalar (oldindan ko'rish uchun)
      const j = JSON.parse((await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind(`job:${u.id}`).first())?.v || "null");
      if (!j) return json({ job: null });
      const works = [];
      for (const id of j.works || []) {
        const w = await env.DB.prepare("SELECT id, kind, title, data FROM works WHERE id = ? AND user_id = ?").bind(id, u.id).first();
        if (!w) continue;
        let st = null; try { st = JSON.parse(w.data || "null"); } catch {}
        const d = st?.d || {}, item = { id: w.id, kind: w.kind, title: w.title };
        if (w.kind === "pres") item.pres = { title: d.title, subtitle: d.subtitle, image_query: d.image_query, theme: st?.opts?.theme || 0, slides: (d.slides || []).slice(0, 20) };
        if (w.kind === "oyin") item.play = `/play/${w.id}?t=${await gameToken(env, w.id, u.id)}`, item.game = st?.opts?.game;
        if (w.kind === "test") item.count = (d.questions || []).length;
        if (["kurs", "mustaqil", "referat"].includes(w.kind)) item.outline = (d.plan?.chapters || []).flatMap(c => [c.title, ...(c.sections || []).map(x => "  " + x.title)]).concat((d.plan?.items || []).map(x => x.title)).slice(0, 14);
        works.push(item);
      }
      return json({ job: { ...j, works } });
    }
    case "/api/live": { // jonli sinf xonasi
      const r = await roomFromWork(env, body.workId, u.id);
      if (r.error) return json({ error: r.error });
      const origin = new URL(request.url).origin;
      await tg(env, "sendMessage", { chat_id: u.id, text: `🔴 Jonli sinf xonasi ochildi\n\n🔢 Kod: ${r.code}\n❓ ${r.n} ta savol\n\n1️⃣ «Doskada ochish» havolasini proyektor/kompyuterda oching.\n2️⃣ O'quvchilar telefondan ${origin}/live saytiga kirib kodni yozadi (yoki doskadagi QR-kodni skanerlaydi).`, reply_markup: { inline_keyboard: [[{ text: "🖥 Doskada ochish", url: origin + r.host }], [{ text: "📱 O'quvchi havolasi", url: origin + r.join }]] } }).catch(() => {});
      return json({ ok: true, ...r, hostUrl: origin + r.host, joinUrl: origin + r.join });
    }
    case "/api/promo": {
      const r = await usePromo(env, u.id, body.code);
      if (r.error) return json({ error: r.error });
      const c = await env.DB.prepare("SELECT credits FROM users WHERE id = ?").bind(u.id).first();
      return json({ ok: true, added: r.credits, credits: c?.credits || 0 });
    }
  }
  return json({ error: "Not found" }, 404);
}

// ---------------- Admin panel ----------------
const isAdmin = (env, id) => !!env.ADMIN_ID && String(id) === String(env.ADMIN_ID);
const tzDay = (ms = Date.now()) => new Date(ms + 5 * 3600e3).toISOString().slice(0, 10);
export async function adminApi(env, action, b) {
  const one = async (q, ...a) => (await env.DB.prepare(q).bind(...a).first())?.c ?? 0;
  const all = async (q, ...a) => (await env.DB.prepare(q).bind(...a).all()).results || [];
  if (action === "stats") {
    const days = Array.from({ length: 14 }, (_, i) => tzDay(Date.now() - (13 - i) * 86400e3)), from = days[0];
    const series = async (q) => { const m = Object.fromEntries((await all(q, from)).map(r => [r.d, r.c])); return days.map(d => m[d] || 0); };
    const today = days[13];
    return json({
      days,
      users: await series("SELECT substr(joined, 1, 10) AS d, COUNT(*) AS c FROM users WHERE substr(joined, 1, 10) >= ? GROUP BY d"),
      works: await series("SELECT substr(created, 1, 10) AS d, COUNT(*) AS c FROM logs WHERE ok = 1 AND substr(created, 1, 10) >= ? GROUP BY d"),
      money: await series("SELECT substr(created, 1, 10) AS d, COALESCE(SUM(som), 0) AS c FROM payments WHERE substr(created, 1, 10) >= ? GROUP BY d"),
      totals: {
        users: await one("SELECT COUNT(*) AS c FROM users"),
        newToday: await one("SELECT COUNT(*) AS c FROM users WHERE substr(joined, 1, 10) = ?", today),
        activeToday: await one("SELECT COUNT(DISTINCT user_id) AS c FROM logs WHERE substr(created, 1, 10) = ?", today),
        works: await one("SELECT COUNT(*) AS c FROM logs WHERE ok = 1"),
        fails: await one("SELECT COUNT(*) AS c FROM logs WHERE ok = 0 AND substr(created, 1, 10) = ?", today),
        money: await one("SELECT COALESCE(SUM(som), 0) AS c FROM payments"),
        stars: await one("SELECT COALESCE(SUM(stars), 0) AS c FROM payments"),
        payments: await one("SELECT COUNT(*) AS c FROM payments"),
        checks: await one("SELECT COUNT(*) AS c FROM checks WHERE status = 'pending'"),
        support: await one("SELECT COUNT(*) AS c FROM support WHERE status = 'open'"),
      },
      byKind: (await all("SELECT COALESCE(NULLIF(kind, ''), 'pres') AS k, COUNT(*) AS c FROM logs WHERE ok = 1 GROUP BY 1 ORDER BY c DESC")).map(r => ({ k: r.k, label: KINDS[r.k]?.label || r.k, icon: KINDS[r.k]?.icon || "•", c: r.c })),
      recent: (await all("SELECT l.topic, l.kind, l.created, u.name FROM logs l LEFT JOIN users u ON u.id = l.user_id WHERE l.ok = 1 ORDER BY l.id DESC LIMIT 8")),
    });
  }
  if (action === "checks") {
    const rows = await all("SELECT c.*, u.name, u.username FROM checks c LEFT JOIN users u ON u.id = c.user_id WHERE c.status = 'pending' ORDER BY c.id DESC LIMIT 20");
    return json({ checks: await Promise.all(rows.map(async r => ({ id: r.id, user: r.user_id, name: r.name, username: r.username, credits: r.credits, som: r.som, created: r.created, img: r.file_id ? `/api/file/${encodeURIComponent(r.file_id)}?t=${hex(await hmac(env.BOT_TOKEN, `file:${r.file_id}`)).slice(0, 24)}` : null }))) });
  }
  if (action === "check") { const r = await decideCheck(env, Number(b.id), !!b.ok); return json(r.error ? { error: r.error } : { ok: true, status: r.status }); }
  if (action === "support") {
    return json({ items: await all("SELECT s.id, s.user_id, s.text, s.created, s.status, s.answer, u.name, u.username FROM support s LEFT JOIN users u ON u.id = s.user_id ORDER BY (s.status = 'open') DESC, s.id DESC LIMIT 30") });
  }
  if (action === "reply") { const t = String(b.text || "").trim(); if (!t) return json({ error: "Javob matnini yozing" }); const r = await adminReply(env, Number(b.id), t); return json(r); }
  if (action === "close") { await env.DB.prepare("UPDATE support SET status = 'closed' WHERE id = ?").bind(Number(b.id)).run(); return json({ ok: true }); }
  if (action === "promos") return json({ items: await all("SELECT * FROM promos ORDER BY created DESC LIMIT 30") });
  if (action === "promo") {
    const c = String(b.code || "").trim().toUpperCase();
    if (!/^[A-Z0-9_]{3,20}$/.test(c)) return json({ error: "Kod: 3–20 ta lotin harf yoki raqam" });
    const cr = Math.max(0, Math.min(1000000, Number(b.credits) || 0)), uses = Math.max(0, Math.min(100000, Number(b.uses) || 0));
    await env.DB.prepare("INSERT INTO promos (code, credits, uses_left, used, created) VALUES (?, ?, ?, 0, ?) ON CONFLICT(code) DO UPDATE SET credits = excluded.credits, uses_left = excluded.uses_left")
      .bind(c, cr, uses, new Date().toISOString().slice(0, 16)).run();
    return json({ ok: true });
  }
  if (action === "broadcast") {
    const t = String(b.text || "").trim();
    if (t.length < 3) return json({ error: "Xabar matnini yozing" });
    const n = await one("SELECT COUNT(*) AS c FROM users WHERE blocked = 0 AND COALESCE(blocked_bot, 0) = 0");
    if (!b.confirm) return json({ ok: true, preview: true, n });
    if (!env.BCAST) return json({ error: "Xabar tarqatish ulanmagan" });
    await env.BCAST.create({ params: { text: t, adminChat: Number(env.ADMIN_ID) } });
    return json({ ok: true, n });
  }
  return json({ error: "Noma'lum amal" }, 404);
}
