// ============================================================
//  SLAYD YASOVCHI BOT v4 — Cloudflare Worker
//  Prezentatsiya, dars ishlanmasi, mustaqil ish va kurs ishi
//
//  Secrets:   BOT_TOKEN, GEMINI_KEY (ixtiyoriy — bo'lmasa Cloudflare AI ishlatiladi)
//  Bindings:  DB (D1), AI (Workers AI), JOBS (Workflows) — wrangler.jsonc'da
//  Variables (ixtiyoriy): ADMIN_ID, SUPPORT, CHANNEL, DAILY_FREE, GLOBAL_DAILY,
//                         GEMINI_MODEL, CF_MODEL, PACKAGES, COSTS, CARD_INFO
//
//  Kod GitHub'dan avtomatik joylanadi. Birinchi o'rnatishda: <worker manzili>/setup
// ============================================================
import { handleAdmin, handleNews } from "./admin.js";
import { handleSets } from "./sets.js";
import { handleBooks } from "./darslik.js";
import { handleLibrary } from "./library.js";
import { handleSite } from "./site.js";
import { seoFile } from "./home.js";
import { tg, secretOf, setWebhook, ensureWebhook, COMMANDS, BOT_DESCRIPTION, BOT_SHORT } from "./tg.js";
import { ensureSchema } from "./db.js";
import { handleMessage, handleCallback, handlePreCheckout } from "./bot.js";
import { ensureFullSamples, promoExport } from "./samples.js";
import { handleClick, handlePayme } from "./pay.js";
import { handleApp } from "./miniapp.js";

export { JobFlow, BroadcastFlow } from "./flow.js";
export { BookFlow } from "./bookimport.js";
import { bookMaintenance } from "./bookimport.js";
export { LiveRoom } from "./live/live.js";
import { handleLive } from "./live/live.js";

const text = (s, status = 200) => new Response(s, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(bookMaintenance(env).catch(e => console.log("bookMaintenance", e))); },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/setup") {
      const problems = [];
      if (!env.BOT_TOKEN) problems.push("BOT_TOKEN secret qo'shilmagan");
      if (!env.DB) problems.push("D1 baza (DB) ulanmagan");
      if (!env.JOBS) problems.push("Workflows (JOBS) ulanmagan");
      if (!env.AI) problems.push("Workers AI (AI) ulanmagan — rasm chizish va zaxira AI ishlamaydi");
      if (!env.GEMINI_KEY) problems.push("GEMINI_KEY yo'q — faqat Cloudflare AI ishlatiladi, PDF/rasm manbalar o'qilmaydi");
      if (!env.BOT_TOKEN || !env.DB) return text("❌ " + problems.join("\n❌ "));
      await ensureSchema(env);
      const r = await setWebhook(env, url.origin);
      await tg(env, "setMyCommands", { commands: COMMANDS });
      await tg(env, "setMyDescription", { description: BOT_DESCRIPTION });
      await tg(env, "setMyShortDescription", { short_description: BOT_SHORT });
      return text((r.ok ? "✅ Bot ulandi! Baza tayyor. Endi Telegramda botga /start yozing." : "❌ " + JSON.stringify(r)) +
        (problems.length ? "\n⚠️ " + problems.join("\n⚠️ ") : ""));
    }

    // Jonli sinf rejimi
    if (url.pathname === "/live" || url.pathname.startsWith("/live/")) return env.LIVE ? handleLive(request, env, url) : new Response("Jonli rejim ulanmagan", { status: 503 });

    if (url.pathname === "/robots.txt" || url.pathname === "/sitemap.xml") { await ensureSchema(env); const r = await seoFile(env, url.pathname); if (r) return r; }
    // EdCore sayti: bosh sahifa, kirish, yaratish markazi, mening ishlarim, profil
    if (["/", "/kirish", "/chiqish", "/maxfiylik", "/shartlar", "/prezentatsiya", "/mustaqil-ish", "/referat", "/kurs-ishi", "/oyinlar", "/yaratish", "/profil", "/mening", "/mening/vis"].includes(url.pathname) || url.pathname.startsWith("/auth/") || url.pathname.startsWith("/kabinet")) { await ensureSchema(env); const r = await handleSite(request, env, url); if (r) return r; }

    // Admin panel va yangiliklar
    if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) return handleAdmin(request, env, url);
    if (url.pathname === "/yangiliklar" || url.pathname.startsWith("/yangiliklar/")) return handleNews(request, env, url);
    if (url.pathname === "/aloqa" || url.pathname === "/namunalar" || url.pathname === "/qidiruv" || url.pathname.startsWith("/matematika")) { await ensureSchema(env); const r = await handleSite(request, env, url); if (r) return r; }

    if (url.pathname === "/darsliklar" || url.pathname.startsWith("/darslik/") || url.pathname.startsWith("/mavzu/") || url.pathname.startsWith("/kitob/")) { const r = await handleBooks(request, env, url); if (r) return r; }
    if (url.pathname === "/toplamlar" || url.pathname.startsWith("/toplam/")) { const r = await handleSets(request, env, url); if (r) return r; }

    // Kutubxona: ommaviy katalog, ish sahifalari, muallif sahifalari
    if (url.pathname.startsWith("/katalog") || url.pathname.startsWith("/w/") || url.pathname.startsWith("/m/") || url.pathname.startsWith("/av/")) { await ensureSchema(env); const r = await handleLibrary(request, env, url); if (r) return r; }

    // Mini App: ilova sahifasi, o'yinlar va API
    if (url.pathname === "/app" || url.pathname.startsWith("/play/") || url.pathname.startsWith("/api/")) return handleApp(request, env, url);

    // Avtomatik to'lov tizimlari (Click, Payme) shu manzillarga murojaat qiladi
    if (request.method === "POST" && (url.pathname === "/click/prepare" || url.pathname === "/click/complete" || url.pathname === "/payme")) {
      await ensureSchema(env);
      return url.pathname === "/payme" ? handlePayme(request, env) : handleClick(request, env, url.pathname.split("/")[2]);
    }

    if (url.pathname === "/webhook" && request.method === "POST") {
      const secret = await secretOf(env.BOT_TOKEN);
      if (request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== secret) return text("forbidden", 403);
      const update = await request.json();
      ctx.waitUntil(ensureWebhook(env, url.origin).catch(() => {}));
      ctx.waitUntil(ensureFullSamples(env).catch(e => console.log("namuna", e?.message)));
      ctx.waitUntil(promoExport(env).catch(e => console.log("promo", e?.message)));
      try {
        if (update.message) await handleMessage(env, update.message);
        else if (update.callback_query) await handleCallback(env, update.callback_query);
        else if (update.pre_checkout_query) await handlePreCheckout(env, update.pre_checkout_query);
      } catch (e) {
        console.log("xato", e?.stack || e?.message);
        const chatId = update.message?.chat?.id || update.callback_query?.message?.chat?.id;
        if (chatId) await tg(env, "sendMessage", { chat_id: chatId, text: "⚠️ Texnik xato: " + String(e?.message || e).slice(0, 300) });
      }
      return text("ok");
    }

    return text("EdCore ishlayapti ✅");
  },
};
