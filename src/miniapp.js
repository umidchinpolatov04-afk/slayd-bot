// Telegram Mini App: ish yaratish, o'yinlarni ilovada o'ynash, kredit va to'lov.
// Ilova sahifasi: GET /app ; API: POST /api/* (Telegram initData imzosi bilan tekshiriladi)
import APP_HTML from "./app.html";
import { tg } from "./tg.js";
import { ensureSchema, getUser, KINDS, costOf, packages, usePromo, som } from "./db.js";
import { appCreate, appCardPay, appDefaults, DESC } from "./bot.js";
import { GAMES, buildGame } from "./game.js";
import { THEMES } from "./pptx.js";
import { DOC_SIZES, ESSE_SIZES, TEST_LEVELS, CARD_DESIGNS } from "./content.js";
import { autoPayOn, clickOn, paymeOn, createOrder, payLinks } from "./pay.js";
import { gameSample } from "./samples.js";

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

function meta(env) {
  const D = appDefaults(), sz = o => Object.entries(o).map(([k, v]) => ({ v: k, l: v.label }));
  const teamGames = ["bellashuv", "muzey", "yashirin", "plitka", "kimmen"];
  return {
    kinds: ["toplam", "pres", "oyin", "dars", "test", "tarqatma", "konspekt", "mustaqil", "referat", "kurs", "esse"].filter(k => KINDS[k])
      .map(k => ({ id: k, label: KINDS[k].label, icon: KINDS[k].icon, cost: costOf(env, k), desc: DESC[k] || "", defaults: D[k] })),
    themes: THEMES.map((t, i) => ({ v: i, l: t.name, c: [t.dark, t.accent, t.light] })),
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
  if (sm && GAMES[sm[1]]) return new Response(gameSample(sm[1]), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" } });

  if (request.method !== "POST" || !url.pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
  await ensureSchema(env);
  const body = await request.json().catch(() => ({}));
  const from = await verifyInitData(env, body.initData);
  if (!from) return json({ error: "Ilovani Telegram ichidan oching" }, 401);
  const u = await getUser(env, from);
  if (u.blocked) return json({ error: "⛔ Siz bloklangansiz" }, 403);

  switch (url.pathname) {
    case "/api/me": {
      const games = (await env.DB.prepare("SELECT id, title, created FROM works WHERE user_id = ? AND kind = 'oyin' ORDER BY id DESC LIMIT 30").bind(u.id).all()).results || [];
      const pk = packages(env).map(p => ({ id: p.id, credits: p.credits, som: p.som, stars: p.stars, somText: p.som ? som(p.som) : "" }));
      return json({
        user: { id: u.id, name: u.name, credits: u.credits || 0, lang: u.lang || "uz" },
        meta: meta(env), packages: pk,
        pay: { auto: autoPayOn(env), click: clickOn(env), payme: paymeOn(env), card: !!env.CARD_INFO, stars: true },
        games: await Promise.all(games.map(async g => ({ id: g.id, title: g.title, created: g.created, url: `/play/${g.id}?t=${await gameToken(env, g.id, u.id)}` }))),
      });
    }
    case "/api/create": {
      const r = await appCreate(env, from, { kind: body.kind, topic: body.topic, opts: body.opts });
      if (r?.error) return json({ error: r.error });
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
        const r = await tg(env, "createInvoiceLink", { title: `${pkg.credits} kredit`, description: `${pkg.credits} ta kredit: prezentatsiya, dars ishlanmasi, test, o'yin va boshqa materiallar uchun. Muddatsiz.`, payload: `${pkg.id}:${u.id}`, provider_token: "", currency: "XTR", prices: [{ label: `${pkg.credits} kredit`, amount: pkg.stars }] });
        return r.ok ? json({ ok: true, invoice: r.result }) : json({ error: r.description || "To'lov oynasini ochib bo'lmadi" });
      }
      if (body.method === "card") {
        if (!env.CARD_INFO) return json({ error: "Karta orqali to'lov sozlanmagan" });
        await appCardPay(env, from, pkg.id);
        return json({ ok: true, chat: true });
      }
      return json({ error: "To'lov usuli noma'lum" });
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
