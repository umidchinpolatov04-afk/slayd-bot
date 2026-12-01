// Uzoq ishlar (prezentatsiya, kurs ishi va h.k.) Cloudflare Workflows'da bosqichma-bosqich bajariladi.
// Har bir bosqich natijasi saqlanadi: biror bosqich xato bersa, faqat o'sha bosqich qayta bajariladi.
import { WorkflowEntrypoint } from "cloudflare:workers";
import { tg, say, sendFile, DOCX_MIME, PPTX_MIME } from "./tg.js";
import { buildSourceParts } from "./ai.js";
import { attachImages, buildPptx, THEMES } from "./pptx.js";
import { buildGame, GAMES } from "./game.js";
import { makeGameData, makePresentationData, makePlan, sectionJobs, writeSection, assembleDoc, makeLessonPlan, assembleLessonPlan, LANGS,
  makeTest, assembleTest, makeEsse, assembleEsse, makeKonspekt, assembleKonspekt, makeTarqatma, assembleTarqatma } from "./content.js";
import { spend, logFail, unlockUser, clearSources, KINDS, quota, addWork } from "./db.js";

const AI_STEP = { retries: { limit: 2, delay: "10 seconds", backoff: "linear" }, timeout: "6 minutes" };
const ONCE = { retries: { limit: 0, delay: "1 second" }, timeout: "10 minutes" };

const safeName = s => String(s || "hujjat").replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) || "hujjat";

// Faylni yuborish va «Mening ishlarim»ga saqlash
async function deliver(env, p, bytes, name, caption, mime) {
  const r = await sendFile(env, p.chatId, bytes, name, caption, mime);
  if (r.ok) await addWork(env, p.userId, p.kind, String(caption).split("\n")[0].replace(/^\S+\s/, ""), r.result?.document?.file_id, name);
  return r;
}

async function progress(env, p, text) {
  if (!p.waitMsgId) return;
  await tg(env, "editMessageText", { chat_id: p.chatId, message_id: p.waitMsgId, text });
}

export class JobFlow extends WorkflowEntrypoint {
  async run(event, step) {
    const env = this.env, p = event.payload;
    const k = KINDS[p.kind] || KINDS.pres;
    try {
      const src = p.rows?.length
        ? await step.do("manbalarni o'qish", AI_STEP, () => buildSourceParts(env, p.rows))
        : { parts: [], key: null };
      const ctx = { topic: p.topic, lang: p.opts.lang || "uz", parts: src.parts, key: src.key };
      let sent;

      if (p.kind === "pres") {
        const data = await step.do("matn", AI_STEP, () => makePresentationData(env, {
          ...ctx, count: p.opts.count || 10, notes: false, quiz: !!p.opts.quiz,
        }));
        sent = await step.do("fayl", ONCE, async () => {
          await progress(env, p, "🖼 Matn tayyor. Rasmlar va sxemalar chizilmoqda...");
          await attachImages(env, data);
          const { bytes, count } = await buildPptx(data, { theme: p.opts.theme || 0, lang: ctx.lang, notes: false, quiz: !!p.opts.quiz });
          const extras = p.opts.quiz ? "test bilan" : "";
          const r = await deliver(env, p, bytes, `${safeName(data.title || p.topic)}.pptx`,
            `✅ ${data.title}\n${count} ta slayd · ${THEMES[(p.opts.theme || 0) % THEMES.length].name} dizayn${extras ? ` · ${extras}` : ""}`, PPTX_MIME);
          if (!r.ok) throw new Error(r.description || "Fayl yuborilmadi");
          return { title: data.title || p.topic, n: count };
        });
      }

      else if (p.kind === "kurs" || p.kind === "mustaqil" || p.kind === "referat") {
        const plan = await step.do("reja", AI_STEP, async () => {
          await progress(env, p, `📑 ${k.label}: reja tuzilmoqda...`);
          return makePlan(env, { kind: p.kind, ...ctx, size: p.opts.size || "std" });
        });
        const jobs = sectionJobs(p.kind, plan);
        const texts = {};
        for (let i = 0; i < jobs.length; i++) {
          const job = jobs[i];
          texts[job.id] = await step.do(`bo'lim ${job.id}`, AI_STEP, async () => {
            await progress(env, p, `✍️ ${k.label} yozilmoqda: ${i + 1}/${jobs.length} bo'lim...\n\nBu 3–6 daqiqa davom etadi, kuting.`);
            return writeSection(env, { kind: p.kind, plan, job, ...ctx, size: p.opts.size || "std" });
          });
        }
        sent = await step.do("fayl", ONCE, async () => {
          const bytes = await assembleDoc({ kind: p.kind, plan, texts, info: p.info || {}, lang: ctx.lang });
          const words = Object.values(texts).join(" ").split(/\s+/).length;
          const r = await deliver(env, p, bytes, `${safeName(plan.title)}.docx`,
            `✅ ${k.label}: ${plan.title}\n≈${Math.round(words / 280)} bet · ${LANGS[ctx.lang]?.label || ""}\n\n⚠️ Topshirishdan oldin o'qib chiqing: faktlar, adabiyotlar ro'yxati va titul varaqni tekshiring.${p.kind === "kurs" ? " Mundarijaga sahifa raqamlarini Word'da qo'shasiz." : ""}`, DOCX_MIME);
          if (!r.ok) throw new Error(r.description || "Fayl yuborilmadi");
          return { title: plan.title, n: Math.round(words / 280) };
        });
      }

      else if (p.kind === "dars") {
        const minutes = p.opts.minutes || 45;
        const d = await step.do("ishlanma", AI_STEP, async () => {
          await progress(env, p, "📋 Dars ishlanmasi tuzilmoqda...");
          return makeLessonPlan(env, { ...ctx, minutes, info: p.info || {} });
        });
        sent = await step.do("fayl", ONCE, async () => {
          const bytes = await assembleLessonPlan(d, { lang: ctx.lang, minutes, info: p.info || {} });
          const r = await deliver(env, p, bytes, `${safeName(d.mavzu || p.topic)} - dars ishlanmasi.docx`,
            `✅ Dars ishlanmasi: ${d.mavzu || p.topic}\n${minutes} daqiqalik dars · ${(d.bosqichlar || []).length} bosqich`, DOCX_MIME);
          if (!r.ok) throw new Error(r.description || "Fayl yuborilmadi");
          return { title: d.mavzu || p.topic, n: 1 };
        });
      }

      else if (p.kind === "oyin") {
        const gid = GAMES[p.opts.game] ? p.opts.game : "kim", g = GAMES[gid];
        const d = await step.do("savollar", AI_STEP, async () => {
          await progress(env, p, `${g.icon} «${g.label}» o'yini tuzilmoqda...`);
          return makeGameData(env, { ...ctx, game: gid });
        });
        sent = await step.do("fayl", ONCE, async () => {
          const { html, n } = buildGame(gid, d, p.opts);
          const r = await deliver(env, p, new TextEncoder().encode(html), `${safeName(d.title || p.topic)} - ${safeName(g.label)}.html`,
            `${g.icon} «${g.label}» — ${d.title}\n${g.about}\n\n📲 Faylni oching va Chrome brauzerida ishga tushiring. Proyektor yoki doskada butun sinf bilan o'ynash qulay. Internet shart emas.`, "text/html");
          if (!r.ok) throw new Error(r.description || "Fayl yuborilmadi");
          return { title: `${g.label}: ${d.title || p.topic}`, n };
        });
      }

      else if (p.kind === "test") {
        const d = await step.do("savollar", AI_STEP, async () => {
          await progress(env, p, "🧪 Test savollari tuzilmoqda...");
          return makeTest(env, { ...ctx, count: p.opts.count || 20 });
        });
        sent = await step.do("fayl", ONCE, async () => {
          const bytes = await assembleTest(d, { lang: ctx.lang, info: p.info || {} });
          const r = await deliver(env, p, bytes, `${safeName(d.title || p.topic)} - test.docx`,
            `🧪 Test: ${d.title}\n${d.questions.length} ta savol · oxirida javoblar kaliti`, DOCX_MIME);
          if (!r.ok) throw new Error(r.description || "Fayl yuborilmadi");
          return { title: d.title || p.topic, n: d.questions.length };
        });
      }

      else if (p.kind === "esse") {
        const d = await step.do("matn", AI_STEP, async () => {
          await progress(env, p, "✍️ Esse yozilmoqda...");
          return makeEsse(env, { ...ctx, size: p.opts.size || "m" });
        });
        sent = await step.do("fayl", ONCE, async () => {
          const bytes = await assembleEsse(d, { info: p.info || {} });
          const words = d.body.split(/\s+/).length;
          const r = await deliver(env, p, bytes, `${safeName(d.title)} - esse.docx`, `✍️ Esse: ${d.title}\n≈${words} so'z`, DOCX_MIME);
          if (!r.ok) throw new Error(r.description || "Fayl yuborilmadi");
          return { title: d.title, n: words };
        });
      }

      else if (p.kind === "konspekt") {
        const d = await step.do("konspekt", AI_STEP, async () => {
          await progress(env, p, "📒 Konspekt tuzilmoqda...");
          return makeKonspekt(env, ctx);
        });
        sent = await step.do("fayl", ONCE, async () => {
          const bytes = await assembleKonspekt(d, {});
          const r = await deliver(env, p, bytes, `${safeName(d.title || p.topic)} - konspekt.docx`,
            `📒 Konspekt: ${d.title}\nreja, asosiy fikrlar, sanalar, tushunchalar, savollar`, DOCX_MIME);
          if (!r.ok) throw new Error(r.description || "Fayl yuborilmadi");
          return { title: d.title || p.topic, n: d.sections.length };
        });
      }

      else if (p.kind === "tarqatma") {
        const d = await step.do("topshiriqlar", AI_STEP, async () => {
          await progress(env, p, "🗂 Tarqatma material tuzilmoqda...");
          return makeTarqatma(env, ctx);
        });
        sent = await step.do("fayl", ONCE, async () => {
          const bytes = await assembleTarqatma(d, {});
          const r = await deliver(env, p, bytes, `${safeName(d.title || p.topic)} - ish varagi.docx`,
            `🗂 Tarqatma material: ${d.title}\n4 xil topshiriq · oxirida o'qituvchi uchun javoblar`, DOCX_MIME);
          if (!r.ok) throw new Error(r.description || "Fayl yuborilmadi");
          return { title: d.title || p.topic, n: 4 };
        });
      }

      await step.do("yakun", ONCE, async () => {
        const sp = await spend(env, p.userId, p.kind, sent.title || p.topic, sent.n || 0, p.cost);
        if (sp?.refReward) await say(env, sp.refReward.to, `🎁 Siz taklif qilgan do'stingiz (${sp.refReward.friend || "yangi foydalanuvchi"}) birinchi ishini yasadi! Hisobingizga ${sp.refReward.bonus} kredit qo'shildi.`);
        if (p.rows?.length) await clearSources(env, p.userId);
        await unlockUser(env, p.userId);
        if (p.waitMsgId) await tg(env, "deleteMessage", { chat_id: p.chatId, message_id: p.waitMsgId });
        const u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(p.userId).first();
        const q = quota(env, u);
        await say(env, p.chatId, `💳 ${p.cost} kredit sarflandi. Qoldi: ${q.daily ? `bugungi bepul ${q.free} ta + ` : ""}balans ${q.credits} kredit.` +
          (q.total < 1 ? "\n\n💎 Davom etish uchun «💎 Paketlar» bo'limidan kredit oling." : ""));
        return true;
      });
    } catch (e) {
      const msg = String(e?.message || e);
      await step.do("xato", ONCE, async () => {
        await logFail(env, p.userId, p.kind, p.topic, msg);
        await unlockUser(env, p.userId);
        const busy = /high demand|overloaded|quota|exhausted|rate|band/i.test(msg);
        const text = busy
          ? "❌ Sun'iy intellekt hozir juda band. Kreditingiz yechilmadi.\nBir necha daqiqadan keyin qayta urinib ko'ring."
          : `❌ ${k.label} yasab bo'lmadi. Kreditingiz yechilmadi.\nSabab: ${msg.slice(0, 250)}\n\nQayta urinib ko'ring yoki mavzuni boshqacharoq yozing.`;
        if (p.waitMsgId) await tg(env, "editMessageText", { chat_id: p.chatId, message_id: p.waitMsgId, text });
        else await say(env, p.chatId, text);
        if (env.ADMIN_ID) await say(env, Number(env.ADMIN_ID), `⚠️ Xatolik (${p.userId}, ${p.kind}, "${String(p.topic).slice(0, 60)}"):\n${msg.slice(0, 600)}`);
        return true;
      });
    }
  }
}

// ---------------- Admin: barcha foydalanuvchilarga xabar tarqatish ----------------
// Telegram cheklovi ~30 xabar/soniya — 25 tadan to'plab, oralarida pauza bilan yuboramiz.
const sleep = ms => new Promise(r => setTimeout(r, ms));
export class BroadcastFlow extends WorkflowEntrypoint {
  async run(event, step) {
    const env = this.env, p = event.payload;
    const ids = await step.do("ro'yxat", async () =>
      (await env.DB.prepare("SELECT id FROM users WHERE blocked = 0 AND COALESCE(blocked_bot, 0) = 0 ORDER BY id").all()).results.map(r => r.id));
    let ok = 0, fail = 0, blocked = 0;
    const BATCH = 25;
    for (let i = 0; i < ids.length; i += BATCH) {
      const r = await step.do(`yuborish ${i}`, { retries: { limit: 0, delay: "1 second" }, timeout: "3 minutes" }, async () => {
        let o = 0, f = 0, bl = 0;
        for (const id of ids.slice(i, i + BATCH)) {
          const res = p.text
            ? await tg(env, "sendMessage", { chat_id: id, text: p.text })
            : await tg(env, "copyMessage", { chat_id: id, from_chat_id: p.fromChat, message_id: p.msgId });
          if (res.ok) o++;
          else {
            f++;
            if (res.error_code === 403) { bl++; await env.DB.prepare("UPDATE users SET blocked_bot = 1 WHERE id = ?").bind(id).run(); }
            if (res.error_code === 429) await sleep(((res.parameters?.retry_after) || 3) * 1000);
          }
          await sleep(40);
        }
        return { o, f, bl };
      });
      ok += r.o; fail += r.f; blocked += r.bl;
      if (i + BATCH < ids.length) await step.sleep(`pauza ${i}`, "1 second");
    }
    await step.do("hisobot", async () => {
      await say(env, p.adminChat, `📣 Xabar tarqatish tugadi.\n✅ Yetkazildi: ${ok}\n❌ Yetkazilmadi: ${fail}${blocked ? ` (shundan botni bloklaganlar: ${blocked})` : ""}`);
      return true;
    });
  }
}
