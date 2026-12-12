// Uzoq ishlar (prezentatsiya, kurs ishi va h.k.) Cloudflare Workflows'da bosqichma-bosqich bajariladi.
// Har bir bosqich natijasi saqlanadi: biror bosqich xato bersa, faqat o'sha bosqich qayta bajariladi.
import { visRow, playUrl } from "./library.js";
import { WorkflowEntrypoint } from "cloudflare:workers";
import { tg, say, sendFile, webChat, DOCX_MIME, PPTX_MIME } from "./tg.js";
import { buildSourceParts } from "./ai.js";
import { attachImages, buildPptx, THEMES, getImage, addLessonSlides, addSections } from "./pptx.js";
import { buildGame, GAMES } from "./game.js";
import { makeGameData, makePresentationData, makePresPart, checkPresentation, makePlan, sectionJobs, writeSection, assembleDoc, makeLessonPlan, assembleLessonPlan, LANGS,
  makeTest, assembleTest, makeEsse, assembleEsse, makeKonspekt, assembleKonspekt, makeTarqatma, assembleTarqatma, makeKartochka, assembleKartochka, TEST_LEVELS, editData, wikiFacts, webFacts } from "./content.js";
import { spend, logFail, unlockUser, clearSources, KINDS, quota, addWork, BUNDLE, EDIT_COST, costOf, som, illusSom } from "./db.js";

const AI_STEP = { retries: { limit: 2, delay: "10 seconds", backoff: "linear" }, timeout: "9 minutes" };
const ONCE = { retries: { limit: 0, delay: "1 second" }, timeout: "10 minutes" };

const safeName = s => String(s || "hujjat").replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) || "hujjat";
const DOC_KINDS = new Set(["kurs", "mustaqil", "referat"]);

// Faylni yuborish, «Mening ishlarim»ga saqlash va «✏️ Tahrirlash» tugmasini qo'shish
async function deliver(env, p, kind, f, store) {
  const game = kind === "oyin"; // o'yin foydalanuvchiga fayl bo'lib bormaydi — faqat brauzerda ochiladigan havola
  const r = await sendFile(env, p.chatId, f.bytes, f.name, f.caption, f.mime, game);
  if (!r.ok) throw new Error(r.description || "Fayl yuborilmadi");
  const fileId = r.result?.document?.file_id;
  const id = await addWork(env, p.userId, kind, f.title, fileId, f.name, store);
  if (id) await setJob(env, p.userId, { work: id });
  if (id && game && !webChat(p.chatId)) {
    const link = await playUrl(env, { id, user_id: p.userId });
    await tg(env, "sendMessage", { chat_id: p.chatId, text: f.caption, reply_markup: { inline_keyboard: [[{ text: "▶️ Brauzerda o'ynash", url: link }],
      ...(store ? [[{ text: `✏️ Tahrirlash (${som(EDIT_COST(env))})`, callback_data: `ed:${id}` }]] : []),
      ...(env.LIVE ? [[{ text: "🔴 Jonli sinf (o'quvchilar telefondan)", callback_data: `live:${id}` }]] : []), visRow(id, "private")] } });
    return { title: f.title, n: f.n, workId: id, drawn: f.drawn ?? null };
  }
  if (id && !r.web) await tg(env, "editMessageReplyMarkup", { chat_id: p.chatId, message_id: r.result.message_id,
    reply_markup: { inline_keyboard: [...(store ? [[{ text: `✏️ Tahrirlash (${som(EDIT_COST(env))})`, callback_data: `ed:${id}` }]] : []),
      ...(env.LIVE && (kind === "oyin" || kind === "test") ? [[{ text: "🔴 Jonli sinf (o'quvchilar telefondan)", callback_data: `live:${id}` }]] : []),
      visRow(id, "private")] } }); // kutubxona: maxfiy (standart) / havola orqali / ommaviy
  return { title: f.title, n: f.n, workId: id, drawn: f.drawn ?? null };
}

// Ilova uchun ish holati: kv `job:<foydalanuvchi>` — bosqichlar ro'yxati, holat va tayyor ishlar
export async function setJob(env, userId, patch) {
  if (!userId) return;
  try {
    const k = `job:${userId}`, old = JSON.parse((await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind(k).first())?.v || "{}");
    const j = { ...old, ...patch, at: Date.now() };
    if (patch.step && (old.steps || []).at(-1) !== patch.step) j.steps = [...(old.steps || []), patch.step].slice(-10);
    if (patch.work) j.works = [...(old.works || []).filter(w => w !== patch.work), patch.work].slice(-6);
    delete j.step; delete j.work;
    await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind(k, JSON.stringify(j)).run();
  } catch {}
}

// Yuklanish holati: «▰▰▰▱▱ 45%» + taxminiy qolgan vaqt. p._range — to'plam ichidagi har bir material uchun oraliq
const pbar = pct => { const n = Math.max(0, Math.min(10, Math.round(pct / 10))); return "▰".repeat(n) + "▱".repeat(10 - n); };
const leftText = sec => sec >= 90 ? `~${Math.round(sec / 60)} daqiqa` : `~${Math.max(5, Math.round(sec / 5) * 5)} soniya`;
async function progress(env, p, text, pct, left) {
  const r = p._range || [0, 100];
  if (pct != null) p._pct = Math.max(p._pct || 0, Math.round(r[0] + (r[1] - r[0]) * Math.min(100, pct) / 100));
  const extra = (p._leftAfter || 0); // to'plamda keyingi materiallar uchun vaqt
  await setJob(env, p.userId, { status: "run", step: text, pct: p._pct || 0 });
  if (!p.waitMsgId) return;
  const k = KINDS[p.kind], tot = left != null ? left + extra : null;
  const body = `⏳ ${k ? `${k.icon} ${k.label}` : "Ish"} tayyorlanmoqda\n\n${p._pre || ""}${pbar(p._pct || 0)} ${p._pct || 0}%\n${text}${tot ? `\n\n⏱ Taxminan ${leftText(tot)} qoldi` : ""}`;
  if (body === p._lastBody) return; p._lastBody = body;
  await tg(env, "editMessageText", { chat_id: p.chatId, message_id: p.waitMsgId, text: body });
}
// Uzoq AI so'rovi davomida foizni har 7 soniyada sekin oshirib boramiz (from → to, taxminiy est soniya)
async function tick(env, p, text, from, to, est, fn) {
  const t0 = Date.now();
  await progress(env, p, text, from, est);
  const iv = setInterval(() => {
    const t = (Date.now() - t0) / 1000, f = t < est ? 0.9 * t / est : 0.9 + 0.08 * (1 - Math.exp(-(t - est) / est));
    progress(env, p, text, from + (to - from) * f, Math.max(5, est - t)).catch(() => {});
  }, 7000);
  try { return await fn(); } finally { clearInterval(iv); }
}

// Eyler-Venn va SWOT — bitta "venn_swot" slaydi, ENG OXIRIDA («Xulosa»dan keyin)
function mergeTahlil(d) {
  const sl = d.slides || [], vs = sl.find(x => x.layout === "venn_swot");
  const v = vs?.venn?.left ? vs.venn : sl.find(x => x.layout === "venn" && x.left?.title);
  const sw = vs?.swot?.quadrants?.length ? vs.swot : sl.find(x => x.layout === "swot" && (x.quadrants || []).length >= 4);
  if (!v && !sw) return;
  const one = { layout: "venn_swot", title: vs?.title || "Tahlil: Eyler-Venn va SWOT", bolim: vs?.bolim,
    venn: v ? { left: v.left, right: v.right, common: v.common || [], common_title: v.common_title } : {}, swot: sw ? { quadrants: sw.quadrants, letters: sw.letters } : {} };
  if (!v || !sw) Object.assign(one, v ? { layout: "venn", title: v.title || one.title, ...one.venn } : { layout: "swot", title: sw.title || one.title, ...one.swot });
  const rest = sl.filter(x => !["venn_swot", "venn", "swot"].includes(x.layout));
  rest.push(one);
  d.slides = rest;
}

// Jami slaydlar → AI yozadigan asosiy slaydlar soni. Tuzilma: mavzu → reja → asosiy slaydlar (5 ta explaining, xarita/aqliy xarita) → xulosa → Venn+SWOT → yakun.
// Bo'lim slaydlari yo'q; reja bandlari soni slaydlar soniga qarab; metodlar — 2 ta.
const secCount = total => total <= 14 ? 3 : total <= 22 ? 4 : 5;
// Test slaydlari tanlangan son ICHIGA kirmaydi — ular qo'shimcha (alohida) qo'shiladi
const contentCount = (total, metod) => Math.max(8, total - 2 - 1 - (metod ? 2 : 0));

// ---------------- Har bir xizmat: make — AI matn tuzadi, file — tayyor faylni yig'adi ----------------
const GEN = {
  pres: {
    async make(step, env, p, ctx, o, tag) {
      // Foydalanuvchi tanlagan son — JAMI slaydlar soni. Bosh/yakun, bo'lim va metod slaydlari ham shunga kiradi.
      const total = [12, 18, 20].includes(Number(o.count)) ? Number(o.count) : Number(o.count) > 20 ? 20 : Number(o.count) && Number(o.count) < 15 ? 12 : 18;
      const count = contentCount(total, !!o.metod, !!o.quiz);
      // Oxirgi prezentatsiyalarda ishlatilgan metodlar — yangisida takrorlanmasin (metodlar almashib turadi)
      let avoid = []; try { const r = await env.DB.prepare("SELECT v FROM kv WHERE k = 'recent:methods'").first(); avoid = JSON.parse(r?.v || "[]"); } catch {}
      const args = { ...ctx, count, sections: secCount(total), notes: false, quiz: !!o.quiz, methods: !!o.metod, illus: !!o.illus, avoid };
      let d;
      if (count <= 16) d = await step.do(`${tag}matn`, AI_STEP, () => tick(env, p, "📊 Slaydlar matni yozilmoqda...", 8, 52, 70, () => makePresentationData(env, args)));
      else { // Katta prezentatsiya: ikki qism — har biri alohida qadam (har biriga o'z vaqt chegarasi)
        const d1 = await step.do(`${tag}matn 1`, AI_STEP, () => tick(env, p, "📊 Slaydlar matni yozilmoqda (1/2)...", 8, 30, 60, () => makePresPart(env, args, 1)));
        d = await step.do(`${tag}matn 2`, AI_STEP, () => tick(env, p, "📊 Slaydlar matni yozilmoqda (2/2)...", 30, 52, 60, () => makePresPart(env, args, 2, structuredClone(d1))));
      }
      // Muharrir: faktlar darslik bilan solishtiriladi, xatolar tuzatiladi, tushib qolgan muhim sana/nomlar qo'shiladi
      return step.do(`${tag}tekshiruv`, { retries: { limit: 1, delay: "5 seconds" }, timeout: "3 minutes" }, () => tick(env, p, "🔎 Faktlar darslik bilan solishtirilmoqda...", 52, 60, 25,
        async () => { const r = await checkPresentation(env, structuredClone(d), args); return r.data; }).catch(() => d));
    },
    async file(env, p, d, o, lang) {
      const total = Math.min(30, Math.max(10, Number(o.count) || 18));
      { const seen = new Set(), maxEx = 5; d.slides = d.slides.filter(sl => sl.layout !== "explain" || (!seen.has(sl.explain) && seen.add(sl.explain) && seen.size <= maxEx)); } // tushuntirish slaydlari — 5 ta, takrorlanmasin
      if (!d._tahlil) { mergeTahlil(d); d._tahlil = true; }
      if (!d._sec) { d.reja = (d.reja || []).map(x => typeof x === "string" ? { band: x } : x).filter(x => x?.band).slice(0, secCount(total) + 1); d._sec = true; } // bo'lim slaydlari yo'q — prezentatsiya reja bo'yicha boradi
      if (o.metod && !d._lesson) {
        d.interaktiv = (d.interaktiv || []).slice(0, 2); addLessonSlides(d); d._lesson = true;
        try {
          const used = d.interaktiv.map(m => String(m.nomi || "").replace(/[«»]|metodi/g, "").trim()).filter(Boolean);
          const r = await env.DB.prepare("SELECT v FROM kv WHERE k = 'recent:methods'").first();
          const list = [...used, ...JSON.parse(r?.v || "[]").filter(x => !used.includes(x))].slice(0, 8);
          await env.DB.prepare("INSERT INTO kv (k, v) VALUES ('recent:methods', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(list)).run();
        } catch {}
      }
      if (!d._agenda) { d._agenda = true; if (!d.slides.some(x => x.layout === "agenda") && d.reja.length >= 2) d.slides.unshift({ layout: "agenda", items: d.reja }); }
      // Ortiqcha bo'lsa, xulosadan oldingi oddiy slaydlardan qisqartiramiz (bo'lim, metod va xulosa saqlanadi)
      const extra = d.slides.length + 2 - total; // test slaydlari hisobga kirmaydi
      if (extra > 0) {
        const keep = new Set(["section", "question", "agenda", "method", "closing", "table", "venn_swot", "venn", "swot", "explain", "explain_intro", "definition", "cases"]);
        const cand = d.slides.map((s, i) => i).filter(i => i > 0 && i < d.slides.length - 2 && !keep.has(d.slides[i].layout) && d.slides[i + 1]?.layout !== "section");
        const drop = new Set(cand.filter((_, k) => k % 2 === 1).slice(0, extra).concat(cand.filter((_, k) => k % 2 === 0)).slice(0, extra));
        d.slides = d.slides.filter((_, i) => !drop.has(i));
      }
      await tick(env, p, o.illus ? "🎨 Rasmlar, sxemalar va AI chizmalar chizilmoqda..." : "🖼 Rasmlar va sxemalar chizilmoqda...", 62, 93, o.illus ? 50 : 25,
        () => attachImages(env, d, { theme: o.theme || 0, rows: p.rows, illus: !!o.illus, lang }));
      await progress(env, p, "📦 PowerPoint fayli yig'ilmoqda...", 96, 5);
      const { bytes, count } = await buildPptx(d, { theme: o.theme || 0, lang, notes: false, quiz: !!o.quiz && d.quiz?.length });
      return { bytes, mime: PPTX_MIME, name: `${safeName(d.title || p.topic)}.pptx`, title: d.title || p.topic, n: count, drawn: d._stats?.drawn || 0,
        caption: `✅ ${d.title}\n${count} ta slayd · ${THEMES[(o.theme || 0) % THEMES.length].name} dizayn${o.metod && d._lesson ? " · kreativ metodlar bilan" : ""}${o.quiz && d.quiz?.length ? " · test bilan" : ""}${d._stats ? `\n🖼 ${d._stats.photos} ta rasm${d._stats.drawn ? ` (🎨 ${d._stats.drawn} ta AI chizma)` : ""} · 📈 ${d._stats.infographics} ta infografika` : ""}` };
    },
  },
  doc: {
    async make(step, env, p, ctx, o, tag, kind) {
      const k = KINDS[kind];
      p._leftAfter = (p._leftAfter0 || 0) + 8 * 35; // bo'limlar soni hali noma'lum — taxminan 8 ta
      const plan = await step.do(`${tag}reja`, AI_STEP, () => tick(env, p, `📑 ${k.label}: reja tuzilmoqda...`, 6, 14, 25,
        () => makePlan(env, { kind, ...ctx, size: o.size || "std" })));
      const jobs = sectionJobs(kind, plan), texts = {}, per = 35, n = jobs.length;
      for (let i = 0; i < n; i++) {
        texts[jobs[i].id] = await step.do(`${tag}bo'lim ${jobs[i].id}`, AI_STEP, () => {
          p._leftAfter = (p._leftAfter0 || 0) + (n - i - 1) * per;
          return tick(env, p, `✍️ ${k.label} yozilmoqda: ${i + 1}/${n} bo'lim`, 14 + 80 * i / n, 14 + 80 * (i + 1) / n, per,
            () => writeSection(env, { kind, plan, job: jobs[i], ...ctx, size: o.size || "std" }));
        });
      }
      p._leftAfter = p._leftAfter0 || 0;
      await progress(env, p, "📦 Word fayli yig'ilmoqda...", 96, 5);
      return { plan, texts };
    },
    async file(env, p, d, o, lang, info, kind) {
      const k = KINDS[kind];
      const bytes = await assembleDoc({ kind, plan: d.plan, texts: d.texts, info, lang });
      const words = Object.values(d.texts).join(" ").split(/\s+/).length;
      return { bytes, mime: DOCX_MIME, name: `${safeName(d.plan.title)}.docx`, title: d.plan.title, n: Math.round(words / 280),
        caption: `✅ ${k.label}: ${d.plan.title}\n≈${Math.round(words / 280)} bet · ${LANGS[lang]?.label || ""}\n\n⚠️ Topshirishdan oldin o'qib chiqing: faktlar, adabiyotlar ro'yxati va titul varaqni tekshiring.${kind === "kurs" ? " Mundarijadagi sahifa raqamlari taxminiy — Word’da mundarijani bosib «Обновить поле» qilsangiz, aniq bo‘ladi." : ""}` };
    },
  },
  dars: {
    make: (step, env, p, ctx, o, tag) => step.do(`${tag}ishlanma`, AI_STEP, () => tick(env, p, "📋 Dars ishlanmasi tuzilmoqda...", 8, 75, 90,
      () => makeLessonPlan(env, { ...ctx, minutes: o.minutes || 45, info: p.info || {} }))),
    async file(env, p, d, o, lang, info) {
      const minutes = o.minutes || 45;
      await progress(env, p, "🖼 Rasm, xarita va metod kartalari chizilmoqda...", 82, 20);
      d._img = await docImage(env, d);
      const bytes = await assembleLessonPlan(d, { lang, minutes, info });
      return { bytes, mime: DOCX_MIME, name: `${safeName(d.mavzu || p.topic)} - dars ishlanmasi.docx`, title: d.mavzu || p.topic, n: 1,
        caption: `✅ Dars ishlanmasi: ${d.mavzu || p.topic}\n${minutes} daqiqalik dars · ${(d.bosqichlar || []).length} bosqich · interfaol metodlar, guruh topshiriqlari, baholash mezonlari, reflektsiya` };
    },
  },
  oyin: {
    make: (step, env, p, ctx, o, tag) => step.do(`${tag}savollar`, AI_STEP, () => { const g = GAMES[o.game] || GAMES.kim;
      return tick(env, p, `${g.icon} «${g.label}» o'yini tuzilmoqda...`, 8, 88, 45, () => makeGameData(env, { ...ctx, game: GAMES[o.game] ? o.game : "kim" })); }),
    async file(env, p, d, o) {
      const gid = GAMES[o.game] ? o.game : "kim", g = GAMES[gid];
      const imgBase = String((await env.DB.prepare("SELECT v FROM kv WHERE k = 'app:url'").first())?.v || "").replace(/\/app$/, "");
      const { html, n } = buildGame(gid, d, { ...o, lang: o.lang || p.opts?.lang, imgBase });
      return { bytes: new TextEncoder().encode(html), mime: "text/html", name: `${safeName(d.title || p.topic)} - ${safeName(g.label)}.html`,
        title: `${g.label}: ${d.title || p.topic}`, n,
        caption: `${g.icon} «${g.label}» — ${d.title}\n${g.about}\n\n▶️ Pastdagi tugmani bosing — o'yin brauzerda (Chrome) ochiladi. Proyektor yoki doskada butun sinf bilan o'ynash qulay: animatsiyalar, musiqa, 3D rasmlar va g'olib podiumi bilan. Havola sizniki — uni doska kompyuterida ham ochsangiz bo'ladi.` };
    },
  },
  test: {
    make: (step, env, p, ctx, o, tag) => step.do(`${tag}savollar`, AI_STEP, () => tick(env, p, "🧪 Test savollari tuzilmoqda...", 8, 88, (o.count || 20) > 20 ? 70 : 50,
      () => makeTest(env, { ...ctx, count: o.count || 20, level: o.level || "mix" }))),
    async file(env, p, d, o, lang, info) {
      const bytes = await assembleTest(d, { lang, info, variants: o.variants || 1 });
      const v = d.variants?.length || 1;
      return { bytes, mime: DOCX_MIME, name: `${safeName(d.title || p.topic)} - test.docx`, title: d.title || p.topic, n: d.questions.length,
        caption: `🧪 Test: ${d.title}\n${d.questions.length} ta savol${v > 1 ? ` · ${v} variant` : ""} · ${TEST_LEVELS[o.level]?.label || "Aralash"} daraja\n📄 Javoblar varaqasi, javoblar kaliti va baholash mezoni bilan` };
    },
  },
  esse: {
    make: (step, env, p, ctx, o, tag) => step.do(`${tag}matn`, AI_STEP, () => tick(env, p, "✍️ Esse yozilmoqda...", 8, 90, 45, () => makeEsse(env, { ...ctx, size: o.size || "m" }))),
    async file(env, p, d, o, lang, info) {
      const bytes = await assembleEsse(d, { info, lang });
      const words = d.body.split(/\s+/).length;
      return { bytes, mime: DOCX_MIME, name: `${safeName(d.title)} - esse.docx`, title: d.title, n: words, caption: `✍️ Esse: ${d.title}\n≈${words} so'z` };
    },
  },
  konspekt: {
    make: (step, env, p, ctx, o, tag) => step.do(`${tag}konspekt`, AI_STEP, () => tick(env, p, "📒 Konspekt tuzilmoqda...", 8, 85, 50, () => makeKonspekt(env, ctx))),
    async file(env, p, d, o, lang) {
      d._img = await docImage(env, d);
      const bytes = await assembleKonspekt(d, { lang });
      return { bytes, mime: DOCX_MIME, name: `${safeName(d.title || p.topic)} - konspekt.docx`, title: d.title || p.topic, n: d.sections.length,
        caption: `📒 Konspekt: ${d.title}\nreja, rasm, klaster, sanalar, tushunchalar, «Eslab qoling», savollar` };
    },
  },
  tarqatma: {
    make: (step, env, p, ctx, o, tag) => step.do(`${tag}topshiriqlar`, AI_STEP, async () => {
      const cards = (o.format || "cards") === "cards";
      return tick(env, p, cards ? "🃏 Rasmli kartochkalar tuzilmoqda..." : "🗂 Ish varag'i tuzilmoqda...", 8, 75, 50,
        async () => cards ? { ...(await makeKartochka(env, ctx)), _format: "cards" } : makeTarqatma(env, ctx));
    }),
    async file(env, p, d, o, lang) {
      if ((o.format || "cards") === "cards" && d.fact_cards) {
        await progress(env, p, "🖼 Kartochkalar uchun rasmlar tayyorlanmoqda...", 80, 25);
        // Vikipediya ko'p so'rovni bir vaqtda rad etadi — 3 tadan yuklaymiz; topilmasa AI chizadi
        const fc = (d.fact_cards || []).slice(0, 8);
        for (let i = 0; i < fc.length; i += 3) await Promise.all(fc.slice(i, i + 3).map(async x => { x._img = await docImage(env, { image_query: x.image_query, image_prompt: x.image_prompt || `${x.name}, ${p.topic}` }); }));
        const bytes = await assembleKartochka(d, { lang, design: Number.isInteger(o.design) ? o.design : undefined });
        const n = (d.fact_cards || []).length + (d.task_cards || []).length + (d.question_cards || []).length + (d.pairs || []).length * 2;
        return { bytes, mime: DOCX_MIME, name: `${safeName(d.title || p.topic)} - kartochkalar.docx`, title: d.title || p.topic, n,
          caption: `🃏 Tarqatma kartochkalar: ${d.title}\n${n} ta karta: rasmli ma'lumot kartalari, guruh topshiriqlari, savol kartalari, juftlash o'yini\n✂ Chop eting va punktir chiziq bo'ylab qirqing. Javoblar oxirgi sahifada.` };
      }
      if (d.image_question) d._img = await docImage(env, d);
      const bytes = await assembleTarqatma(d, { lang });
      return { bytes, mime: DOCX_MIME, name: `${safeName(d.title || p.topic)} - ish varagi.docx`, title: d.title || p.topic, n: 4,
        caption: `🗂 Ish varag'i: ${d.title}\n6–7 xil topshiriq, ballar bilan · oxirida o'qituvchi uchun javoblar va baholash mezoni` };
    },
  },

};
// Hujjatlar uchun rasm: Wikipedia, topilmasa AI chizadi (xato bo'lsa — rasmsiz)
const docImage = (env, d) => (d.image_query || d.image_prompt)
  ? getImage(env, d.image_query, d.image_prompt ? `${d.image_prompt}, detailed educational illustration` : null).catch(() => null)
  : Promise.resolve(null);
const genOf = kind => (DOC_KINDS.has(kind) ? GEN.doc : GEN[kind]);
const bar = (i, n) => "▰".repeat(Math.round((i / n) * 8)) + "▱".repeat(8 - Math.round((i / n) * 8));

// Bitta material: AI matn → fayl → yuborish
async function runOne(step, env, p, kind, ctx, o, tag = "") {
  const g = genOf(kind);
  const d = await g.make(step, env, p, ctx, o, tag, kind);
  return step.do(`${tag}fayl`, ONCE, async () => {
    const f = await g.file(env, p, d, o, ctx.lang, p.info || {}, kind);
    return deliver(env, p, kind, f, { d, opts: o, lang: ctx.lang, info: p.info || {} });
  });
}

// To'plam ichidagi har bir material uchun sozlamalar
const bundleOpts = (sub, o) => ({
  pres: { count: 18, theme: o.theme || 0, quiz: false, metod: false }, dars: { minutes: o.minutes || 45 }, test: { count: 20, level: "mix", variants: 2 },
  tarqatma: { format: "cards" }, oyin: { game: o.game || "bellashuv", players: 7, teams: 3, mp: 3 },
}[sub]);

export class JobFlow extends WorkflowEntrypoint {
  async run(event, step) {
    const env = this.env, p = event.payload;
    const k = KINDS[p.kind] || { label: "Tahrirlash", icon: "✏️" };
    if (p.sample) return this.sample(step, env, p);
    await step.do("holat", ONCE, async () => { await setJob(env, p.userId, { id: event.instanceId || Date.now(), status: "run", kind: p.kind, topic: p.topic, steps: ["🚀 Ish boshlandi"], works: [], err: null, started: Date.now() }); return true; });
    try {
      let sent, cost = p.cost;
      if (p.kind === "edit") {
        sent = await this.edit(step, env, p);
      } else {
        const src = p.rows?.length
          ? await step.do("manbalarni o'qish", AI_STEP, async () => { await progress(env, p, "📎 Yuborgan fayllaringiz o'qilmoqda...", 2); return buildSourceParts(env, p.rows); })
          : { parts: [], key: null };
        // Wikipedia ma'lumotnomasi — barcha xizmatlarda faktlarni aniqlashtirish uchun (o'z manbasi bo'lmasa)
        // Ma'lumotnoma: havola yuborilgan bo'lsa — o'sha sahifa (Jina Reader), aks holda Wikipedia + internet qidiruvi (Jina)
        const ref = src.parts.length || !p.topic ? { wiki: "", topic: p.topic } : await step.do("ma'lumotnoma", ONCE, async () => {
          await progress(env, p, "📚 Mavzu bo'yicha ma'lumotlar yig'ilmoqda...", 4);
          return webFacts(env, p.topic, p.opts.lang || "uz").catch(() => ({ wiki: "", topic: p.topic }));
        });
        const wiki = ref.wiki;
        const ctx = { topic: ref.topic || p.topic, lang: p.opts.lang || "uz", parts: src.parts, key: src.key, wiki };
        if (p.kind === "toplam") {
          const done = [], failed = [];
          for (let i = 0; i < BUNDLE.length; i++) {
            const sub = BUNDLE[i];
            const EST = { pres: 120, dars: 110, test: 60, tarqatma: 75, oyin: 50 }, n = BUNDLE.length;
            p._range = [100 * i / n, 100 * (i + 1) / n];
            p._leftAfter0 = p._leftAfter = BUNDLE.slice(i + 1).reduce((a, x) => a + (EST[x] || 60), 0);
            p._pre = `🎒 ${i + 1}/${n}: ${KINDS[sub].icon} ${KINDS[sub].label}\n`;
            try { done.push({ sub, r: await runOne(step, env, p, sub, ctx, { ...bundleOpts(sub, p.opts), lang: ctx.lang }, `${sub}:`) }); }
            catch (e) { failed.push(sub); }
          }
          if (!done.length) throw new Error("To'plam materiallarini yasab bo'lmadi");
          if (failed.length) { // yasalmagan qism uchun haq olinmaydi
            cost = Math.min(p.cost, done.reduce((a, x) => a + costOf(env, x.sub), 0));
            await step.do("to'plam ogohlantirish", ONCE, () => say(env, p.chatId, `⚠️ To'plamdan ${failed.map(f => KINDS[f].label).join(", ")} yasab bo'lmadi — buning uchun pul yechilmaydi. Uni alohida qayta yasab olishingiz mumkin.`).then(() => true));
          }
          sent = { title: done[0].r.title, n: done.length };
        } else {
          sent = await runOne(step, env, p, p.kind, ctx, p.opts);
          // AI chizmalar umuman chizilmagan bo'lsa (masalan, rasm modeli kalitda yo'q) — qo'shimcha haq olinmaydi
          if (p.kind === "pres" && p.opts?.illus && sent.drawn === 0 && illusSom(env) > 0) {
            cost = Math.max(0, p.cost - illusSom(env));
            await step.do("chizma ogohlantirish", ONCE, () => say(env, p.chatId, `ℹ️ AI chizmalarni hozir chizib bo'lmadi, shuning uchun ularning qo'shimcha narxi (${som(illusSom(env))}) yechilmadi. Slaydlarga oddiy rasmlar qo'yildi.`).then(() => true));
          }
        }
      }

      await step.do("yakun", ONCE, async () => {
        const sp = await spend(env, p.userId, p.kind, sent.title || p.topic, sent.n || 0, cost);
        if (sp?.refReward) await say(env, sp.refReward.to, `🎁 Siz taklif qilgan do'stingiz (${sp.refReward.friend || "yangi foydalanuvchi"}) birinchi ishini yasadi! Hisobingizga ${som(sp.refReward.bonus)} tushdi.`);
        if (p.rows?.length) await clearSources(env, p.userId);
        await unlockUser(env, p.userId);
        await setJob(env, p.userId, { status: "done", step: "✅ Tayyor! Fayl chatga yuborildi" });
        if (p.waitMsgId) await tg(env, "deleteMessage", { chat_id: p.chatId, message_id: p.waitMsgId });
        const u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(p.userId).first();
        const q = quota(env, u);
        if (sp?.viaPlan) await say(env, p.chatId, `📦 Obunadan foydalanildi. Qoldi: ${sp.left} ta material (${new Date(Number(sp.until) + 5 * 3600e3).toISOString().slice(0, 10).split("-").reverse().join(".")} gacha).\n\n✏️ Biror joyini o'zgartirmoqchi bo'lsangiz — fayl ostidagi «Tahrirlash» tugmasini bosing.`);
        else await say(env, p.chatId, `💳 Hisobingizdan ${som(cost)} yechildi. Qoldi: ${q.daily ? `bugungi bepul ${som(q.free)} + ` : ""}${som(q.credits)}.` +
          `\n\n✏️ Biror joyini o'zgartirmoqchi bo'lsangiz — fayl ostidagi «Tahrirlash» tugmasini bosing.` +
          (q.total < 2000 ? "\n\n💰 Davom etish uchun «💰 Hisobni to'ldirish» bo'limidan hisobingizni to'ldiring." : ""));
        return true;
      });
    } catch (e) {
      const msg = String(e?.message || e);
      await step.do("xato", ONCE, async () => {
        await logFail(env, p.userId, p.kind, p.topic, msg);
        await unlockUser(env, p.userId);
        await setJob(env, p.userId, { status: "err", err: msg.slice(0, 200) });
        const busy = /high demand|overloaded|quota|exhausted|rate|band/i.test(msg);
        const text = busy
          ? "❌ Sun'iy intellekt hozir juda band. Hisobingizdan pul yechilmadi.\nBir necha daqiqadan keyin qayta urinib ko'ring."
          : `❌ ${k.label} yasab bo'lmadi. Hisobingizdan pul yechilmadi.\nSabab: ${msg.slice(0, 250)}\n\nQayta urinib ko'ring yoki ${p.kind === "edit" ? "iltimosni boshqacharoq yozing" : "mavzuni boshqacharoq yozing"}.`;
        if (p.waitMsgId) await tg(env, "editMessageText", { chat_id: p.chatId, message_id: p.waitMsgId, text });
        else await say(env, p.chatId, text);
        if (env.ADMIN_ID) await say(env, Number(env.ADMIN_ID), `⚠️ Xatolik (${p.userId}, ${p.kind}, "${String(p.topic).slice(0, 60)}"):\n${msg.slice(0, 600)}`);
        return true;
      });
    }
  }

  // Namuna uchun to'liq hajmli ish (referat, mustaqil, kurs): bir marta yasaladi va bazada saqlanadi
  async sample(step, env, p) {
    try {
      const wiki = (await step.do("ma'lumotnoma", ONCE, () => webFacts(env, p.topic, "uz").catch(() => ({ wiki: "" })))).wiki;
      const ctx = { topic: p.topic, lang: "uz", parts: [], key: null, wiki };
      const d = await GEN.doc.make(step, env, p, ctx, { size: p.opts?.size || "std" }, "", p.kind);
      await step.do("namunani saqlash", ONCE, async () => {
        await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind(`samplefull:${p.kind}`, JSON.stringify({ plan: d.plan, texts: d.texts })).run();
        await env.DB.prepare("DELETE FROM kv WHERE k = ?").bind(`samplegen:${p.kind}`).run();
        return true;
      });
    } catch (e) {
      await step.do("namuna xato", ONCE, async () => {
        await env.DB.prepare("DELETE FROM kv WHERE k = ?").bind(`samplegen:${p.kind}`).run();
        if (env.ADMIN_ID) await say(env, Number(env.ADMIN_ID), `⚠️ Namuna (${p.kind}) yasalmadi: ${String(e?.message || e).slice(0, 300)}`);
        return true;
      });
    }
  }

  // Tayyor ishni o'qituvchi iltimosi bo'yicha o'zgartirish
  async edit(step, env, p) {
    const w = await step.do("ishni olish", ONCE, async () => {
      const r = await env.DB.prepare("SELECT kind, data FROM works WHERE id = ? AND user_id = ?").bind(p.workId, p.userId).first();
      if (!r?.data) throw new Error("Bu ishni tahrirlab bo'lmaydi (eski ish)");
      return { kind: r.kind, ...JSON.parse(r.data) };
    });
    const nd = await step.do("tahrir", AI_STEP, async () => {
      await progress(env, p, `✏️ O'zgartirilmoqda: «${String(p.topic).slice(0, 80)}»...`);
      return editData(env, w.kind, w.d, p.topic, w.lang);
    });
    return step.do("fayl", ONCE, async () => {
      if (w.kind === "test") delete nd.variants;
      const f = await genOf(w.kind).file(env, p, nd, w.opts || {}, w.lang || "uz", w.info || {}, w.kind);
      f.caption = `✏️ Tahrirlandi\n${f.caption}`;
      return deliver(env, p, w.kind, f, { d: nd, opts: w.opts, lang: w.lang, info: w.info });
    });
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
