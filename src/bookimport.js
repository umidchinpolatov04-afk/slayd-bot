// ======================================================================
//  Darslikni Telegram orqali import qilish (faqat admin):
//  admin kanaldan PDF ni botga forward qiladi → bot katalogdagi darslikni
//  taxmin qiladi → tasdiqlangach BookFlow faylni yuklab, betlarni o'qiydi,
//  mavzularni ajratadi, tavsif yozadi va saytga ulaydi.
// ======================================================================
import { WorkflowEntrypoint } from "cloudflare:workers";
import { tg, say } from "./tg.js";
import { CATALOG } from "./catalog.js";
import { ensureBooks, bookApi, CHUNK } from "./darslik.js";
import { getDocumentProxy } from "./vendor/docread.mjs";
import { nowLocal } from "./util.js";
import { llmJson, geminiKeys, geminiUpload } from "./ai.js";

const TG_MAX = 20 * 1024 * 1024; // Bot API getFile chegarasi
const PAGES_PER_STEP = 50; // kamroq qadam — D1 dan PDF ni kamroq o'qish (D1 «overloaded» bo'lmasin)
const OCR_STEP = 10;

async function ensureImports(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS tb_imports (id INTEGER PRIMARY KEY AUTOINCREMENT, file_id TEXT, name TEXT, size INTEGER, cat INTEGER, status TEXT, book_id INTEGER, created TEXT)").run();
}
const norm = s => String(s || "").toLowerCase().replace(/[ʻʼ’‘`´]/g, "'").replace(/[_.\-]+/g, " ").replace(/\s+/g, " ");
const words = s => norm(s).replace(/[()]/g, " ").split(" ").filter(w => w.length >= 3 || /^\d$/.test(w));

// Fayl nomi/izohdan sinf va darslikni taxmin qilish
export function guessCat(name, caption = "") {
  const t = norm(`${name} ${caption}`);
  const m = t.match(/(?:^|\D)(1[01]|[1-9])\s*(?:-|\s)?\s*(?:sinf|синф|класс|kl|sn)/) || t.match(/(?:^|\D)(1[01]|[1-9])(?:\D|$)/);
  const sinf = m ? Number(m[1]) : 0;
  const qism = (t.match(/(\d)\s*(?:-|\s)?\s*(?:qism|қисм|часть)/) || [])[1];
  let best = null, bs = 0;
  CATALOG.forEach((r, i) => {
    if (sinf && r[0] !== sinf) return;
    let sc = 0;
    for (const w of words(r[1].replace(/\(\d-qism\)/, ""))) if (/^\d$/.test(w) ? false : t.includes(w.slice(0, Math.max(4, w.length - 2)))) sc += w.length;
    if (!sc) return;
    const rq = (r[1].match(/(\d)-qism/) || [])[1];
    if (qism && rq === qism) sc += 3; else if (qism && rq && rq !== qism) sc -= 5; else if (!qism && rq === "1") sc += 1;
    if (/daftar|metodika/.test(norm(r[1])) && !/daftar|metodika/.test(t)) sc -= 4;
    if (sc > bs) { bs = sc; best = i; }
  });
  return { sinf, cat: bs > 0 ? best : null };
}

const lbl = i => `${CATALOG[i][0]}-sinf ${CATALOG[i][1]}`;
const sinfKb = imp => ({ inline_keyboard: [[1, 2, 3, 4, 5, 6].map(s => ({ text: `${s}-sinf`, callback_data: `bks:${imp}:${s}` })), [7, 8, 9, 10, 11].map(s => ({ text: `${s}-sinf`, callback_data: `bks:${imp}:${s}` })), [{ text: "❌ Bekor qilish", callback_data: `bkx:${imp}` }]] });

// Admin forward qilgan PDF
export async function importOffer(env, chatId, msg) {
  const d = msg.document;
  await ensureBooks(env); await ensureImports(env);
  if ((d.file_size || 0) > TG_MAX) {
    const g = guessCat(d.file_name, msg.caption), u = `https://edcore.uz/admin${g.cat != null ? `?cat=${g.cat}` : ""}#books`;
    return say(env, chatId, `📕 «${d.file_name || "fayl"}» — ${((d.file_size || 0) / 1048576).toFixed(1)} MB.\n\nTelegram botlarga faqat 20 MB gacha faylni olishga ruxsat beradi. Bu darslikni admin panel orqali yuklang${g.cat != null ? ` — «${lbl(g.cat)}» oldindan tanlangan bo'ladi, faqat faylni tanlaysiz` : ""}.`, { reply_markup: { inline_keyboard: [[{ text: "📤 Admin panelda yuklash", url: u }]] } });
  }
  const dup = await env.DB.prepare("SELECT cat, status FROM tb_imports WHERE file_id = ? AND status IN ('run','done') LIMIT 1").bind(d.file_id).first();
  if (dup) return say(env, chatId, `ℹ️ Bu fayl avval qabul qilingan${dup.cat != null ? ` (${lbl(dup.cat)})` : ""}.`);
  const g = guessCat(d.file_name, msg.caption);
  const r = await env.DB.prepare("INSERT INTO tb_imports (file_id, name, size, cat, status, created) VALUES (?, ?, ?, ?, 'new', ?) RETURNING id").bind(d.file_id, d.file_name || "", d.file_size || 0, g.cat, nowLocal()).first();
  const head = `📕 «${d.file_name || "fayl"}» (${((d.file_size || 0) / 1048576).toFixed(1)} MB)\n\n`;
  if (g.cat != null) {
    const has = await env.DB.prepare("SELECT id FROM tb_books WHERE cat = ? AND ready = 1 LIMIT 1").bind(g.cat).first();
    return say(env, chatId, `${head}Bu darslik: <b>${lbl(g.cat)}</b> — to'g'rimi?${has ? "\n\n⚠️ Saytda bu darslik allaqachon bor — tasdiqlasangiz, yangisi bilan almashtiriladi." : ""}`, { parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text: `✅ Ha, ${lbl(g.cat)}`.slice(0, 60), callback_data: `bki:${r.id}:${g.cat}` }], [{ text: "🔄 Boshqa darslik", callback_data: `bkc:${r.id}` }, { text: "❌ Bekor", callback_data: `bkx:${r.id}` }]] } });
  }
  return say(env, chatId, `${head}Qaysi sinf darsligi?`, { reply_markup: sinfKb(r.id) });
}

// bki: tasdiqlash · bkc: sinf tanlash · bks: sinf darsliklari · bkx: bekor
export async function importCallback(env, cq, data, ack) {
  if (!env.ADMIN_ID || String(cq.from.id) !== String(env.ADMIN_ID)) return ack("Faqat admin uchun");
  await ensureImports(env);
  const [k, imp, arg] = data.split(":"), id = Number(imp);
  const row = await env.DB.prepare("SELECT * FROM tb_imports WHERE id = ?").bind(id).first();
  const chat = cq.message.chat.id, mid = cq.message.message_id;
  const edit = (text, kb) => tg(env, "editMessageText", { chat_id: chat, message_id: mid, text, parse_mode: "HTML", ...(kb ? { reply_markup: kb } : {}) });
  if (!row) { await ack("Topilmadi"); return; }
  if (row.status !== "new") { await ack("Bu fayl allaqachon qabul qilingan"); return; }
  if (k === "bkx") { await env.DB.prepare("UPDATE tb_imports SET status = 'cancel' WHERE id = ?").bind(id).run(); await ack(); return edit(`❌ Bekor qilindi: «${row.name}»`); }
  if (k === "bkc") { await ack(); return edit(`📕 «${row.name}»\n\nQaysi sinf darsligi?`, sinfKb(id)); }
  if (k === "bks") {
    await ack(); const s = Number(arg);
    const items = CATALOG.map((r, i) => [r, i]).filter(([r]) => r[0] === s);
    const rows = []; for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2).map(([r, ci]) => ({ text: r[1].slice(0, 30), callback_data: `bki:${id}:${ci}` })));
    rows.push([{ text: "⬅️ Sinflar", callback_data: `bkc:${id}` }, { text: "❌ Bekor", callback_data: `bkx:${id}` }]);
    return edit(`📕 «${row.name}»\n\n${s}-sinf — darslikni tanlang:`, { inline_keyboard: rows });
  }
  if (k === "bki") {
    const cat = Number(arg); if (!CATALOG[cat]) return ack("Katalogda yo'q");
    await ack("✅ Qabul qilindi");
    const c = CATALOG[cat];
    const b = await env.DB.prepare("INSERT INTO tb_books (sinf, fan, title, kind, ready, created, cat) VALUES (?, ?, ?, ?, 0, ?, ?) RETURNING id").bind(String(c[0]), c[2], `${c[0]}-sinf ${c[1]}`, c[3], nowLocal(), cat).first();
    await env.DB.prepare("UPDATE tb_imports SET status = 'run', cat = ?, book_id = ? WHERE id = ?").bind(cat, b.id, id).run();
    await env.BOOKS.create({ params: { imp: id, book: b.id, cat, file_id: row.file_id, chat, mid } });
    return edit(`⏳ <b>${lbl(cat)}</b>\n«${row.name}»\n\nYuklanmoqda… Tayyor bo'lgach xabar beraman (odatda 2–5 daqiqa).`);
  }
  return ack();
}

const ONE = { retries: { limit: 5, delay: "20 seconds", backoff: "exponential" }, timeout: "10 minutes" };
// Bo'laklarni bittadan o'qiymiz: D1 javobi JSON (BLOB ~4 baravar kattalashadi), 50 MB chegarasi bor
async function pdfBytes(env, book) { // xotirani tejash: umumiy hajmni bilib, bo'laklarni to'g'ridan-to'g'ri bitta massivga yozamiz
  const g = await env.DB.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(length(data)), 0) AS s FROM tb_chunks WHERE book_id = ?").bind(book).first();
  const out = new Uint8Array(Number(g?.s) || 0); let o = 0;
  for (let n = 0; n < (g?.c || 0); n++) { const r = await env.DB.prepare("SELECT data FROM tb_chunks WHERE book_id = ? AND n = ?").bind(book, n).first(); if (r?.data) { const u = new Uint8Array(r.data); out.set(u, o); o += u.length; } }
  return o === out.length ? out : out.subarray(0, o);
}

export class BookFlow extends WorkflowEntrypoint {
  async run(event, step) {
    const env = this.env, p = event.payload, name = lbl(p.cat);
    const status = t => tg(env, "editMessageText", { chat_id: p.chat, message_id: p.mid, text: `⏳ ${name}\n\n${t}` }).catch(() => {});
    try {
      if (p.redo) p.reprocess = true;
      const haveText = p.redo ? await step.do("matn bormi", async () => (await env.DB.prepare("SELECT COUNT(*) AS c FROM tb_pages WHERE book_id = ? AND length(text) > 40").bind(p.book).first())?.c || 0) : 0;
      if (p.reprocess && !p.mid) p.mid = await step.do("xabar", async () => (await tg(env, "sendMessage", { chat_id: p.chat, text: `⏳ ${name}\n\n${haveText ? "📑 Mundarija qayta o'qilmoqda…" : "📖 Betlar matni qayta o'qilmoqda…"}` }))?.result?.message_id || 0);
      // navbat: bir vaqtda faqat bitta darslik ishlanadi (D1 ortiqcha yuklanmasin)
      for (let w = 0; w < 60; w++) {
        const busy = await step.do(`navbat ${w}`, async () => (await env.DB.prepare("SELECT COUNT(*) AS c FROM tb_books WHERE redo = 2 AND id != ?").bind(p.book).first())?.c || 0);
        if (!busy) break;
        if (w === 0) await step.do("navbat xabar", async () => { await status("🕓 Navbatda — oldingi darslik tugashini kutyapti…"); return true; });
        await step.sleep(`kutish ${w}`, "30 seconds");
      }
      await step.do("boshlash", async () => { await env.DB.prepare("UPDATE tb_books SET redo = 2 WHERE id = ?").bind(p.book).run(); return true; });
      const size = p.reprocess ? await step.do("hajm", async () => (await env.DB.prepare("SELECT size FROM tb_books WHERE id = ?").bind(p.book).first())?.size || 0) : await step.do("yuklab olish", ONE, async () => {
        await status("⬇️ Fayl yuklanmoqda…");
        const f = await tg(env, "getFile", { file_id: p.file_id });
        if (!f.ok) throw new Error("Telegram faylni bermadi: " + (f.description || ""));
        const r = await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${f.result.file_path}`);
        if (!r.ok) throw new Error("Fayl yuklab olinmadi: " + r.status);
        const buf = new Uint8Array(await r.arrayBuffer());
        if (String.fromCharCode(...buf.subarray(0, 4)) !== "%PDF") throw new Error("Bu PDF fayl emas");
        await env.DB.prepare("DELETE FROM tb_chunks WHERE book_id = ?").bind(p.book).run();
        for (let n = 0; n * CHUNK < buf.length; n++) await env.DB.prepare("INSERT INTO tb_chunks (book_id, n, data) VALUES (?, ?, ?)").bind(p.book, n, buf.subarray(n * CHUNK, (n + 1) * CHUNK)).run();
        return buf.length;
      });
      const pages = haveText ? await step.do("betlar", async () => (await env.DB.prepare("SELECT pages FROM tb_books WHERE id = ?").bind(p.book).first())?.pages || 0) : await step.do("betlar soni", ONE, async () => {
        const doc = await getDocumentProxy(await pdfBytes(env, p.book));
        await env.DB.prepare("UPDATE tb_books SET size = ?, pages = ?, ready = 1 WHERE id = ?").bind(size, doc.numPages, p.book).run();
        // eski nusxa bo'lsa — o'chiriladi (yangisi bilan almashtirish)
        const old = (await env.DB.prepare("SELECT id FROM tb_books WHERE cat = ? AND id != ?").bind(p.cat, p.book).all()).results || [];
        for (const o of old) await bookApi(env, "book_del", { id: o.id });
        return doc.numPages;
      });
      let textPages = 0;
      for (let from = 1; !haveText && from <= pages; from += PAGES_PER_STEP) {
        textPages += await step.do(`matn ${from}`, ONE, async () => {
          await status(`📖 Betlar o'qilmoqda: ${Math.min(from + PAGES_PER_STEP - 1, pages)} / ${pages}`);
          const doc = await getDocumentProxy(await pdfBytes(env, p.book)), st = [];
          let withText = 0;
          for (let n = from; n < from + PAGES_PER_STEP && n <= pages; n++) {
            const tc = await (await doc.getPage(n)).getTextContent(); let t = "", ly = null;
            for (const it of tc.items) { const y = it.transform ? it.transform[5] : 0; if (ly !== null && Math.abs(y - ly) > 2) t += "\n"; else if (t && !t.endsWith(" ")) t += " "; t += it.str || ""; ly = y; }
            if (t.trim().length > 40) withText++;
            st.push(env.DB.prepare("INSERT OR REPLACE INTO tb_pages (book_id, page, text) VALUES (?, ?, ?)").bind(p.book, n, t.slice(0, 20000)));
          }
          if (st.length) await env.DB.batch(st);
          return withText;
        });
      }
      if (haveText) textPages = haveText;
      if (textPages < 5) { // skanerlangan (rasm) PDF — Gemini o'qiydi (OCR)
        const up = await step.do("ocr yuklash", ONE, async () => {
          // Gemini OCR faqat admin ruxsat bersa (kv ocr:gemini = 1) — limitni tejash uchun sukut bo'yicha o'chiq
          const on = (await env.DB.prepare("SELECT v FROM kv WHERE k = 'ocr:gemini'").first().catch(() => null))?.v === "1";
          const key = on ? geminiKeys(env)[0] : null; if (!key) return null;
          await status("🔎 Darslik skanerlangan ekan — sun'iy intellekt betlarni o'qiyapti…");
          return { key, part: await geminiUpload(await pdfBytes(env, p.book), "application/pdf", `${name}.pdf`, key) };
        });
        if (!up) { await step.do("skaner", async () => { await finish(env, p, `⚠️ ${name}: bu PDF skanerlangan (betlari rasm), undan matn olinmaydi. Fayl saytga qo'yildi, betlari ko'rinadi, lekin mavzular avtomatik chiqmaydi.\n\n👉 Shu darslikning MATNLI nusxasini toping va botga forward qiling — eski nusxa avtomatik almashtiriladi va mavzular o'zi ajratiladi.\n\nQanday bilish mumkin: PDF ni ochib, biror so'zni bosib turing — matn belgilansa (nusxalash chiqsa), u matnli; belgilanmasa — skanerlangan.`, "done"); return true; }); return; }
        textPages = 0;
        for (let from = 1; from <= pages; from += OCR_STEP) {
          const to = Math.min(pages, from + OCR_STEP - 1);
          textPages += await step.do(`ocr ${from}`, ONE, async () => {
            if ((await env.DB.prepare("SELECT v FROM kv WHERE k = 'ocr:gemini'").first().catch(() => null))?.v !== "1") return 0; // o'chirilgan bo'lsa — to'xtaydi
            await status(`🔎 Skanerlangan betlar o'qilmoqda: ${to} / ${pages}`);
            const d = await llmJson(env, { parts: [up.part], key: up.key, maxTokens: 32000, prompt: `Bu PDF — skanerlangan maktab darsligi (o'zbek tilida). PDF ning ${from}-sahifasidan ${to}-sahifasigacha (PDF dagi tartib raqami bo'yicha, 1 dan boshlab sanaladi) har bir sahifadagi matnni O'ZGARTIRMASDAN, so'zma-so'z ko'chirib ber. Sarlavhalar, paragraf raqamlari (§), mundarija qatorlari va bet raqamlarini ham yoz; rasmlarni tasvirlama. Bo'sh sahifa bo'lsa text "" bo'lsin.
JSON: {"pages":[{"page":${from},"text":"..."}]}` });
            const st = []; let ok = 0;
            for (const pg of (d?.pages || [])) { const n = Number(pg.page); if (n >= from && n <= to) { const t = String(pg.text || "").slice(0, 20000); if (t.trim().length > 40) ok++; st.push(env.DB.prepare("INSERT OR REPLACE INTO tb_pages (book_id, page, text) VALUES (?, ?, ?)").bind(p.book, n, t)); } }
            if (st.length) await env.DB.batch(st);
            return ok;
          });
        }
        if (textPages < 5) { await step.do("skaner", async () => { await finish(env, p, `⚠️ ${name}: fayl saytga qo'yildi (${pages} bet), lekin undagi matnni o'qib bo'lmadi. Mavzularni admin paneldagi «✏️ Mundarijani tuzatish» orqali qo'lda kiriting.`, "done"); return true; }); return; }
      }
      const n = await step.do("mavzular", { retries: { limit: 2, delay: "20 seconds" }, timeout: "5 minutes" }, async () => {
        await status("🧠 Paragraflar va betlar aniqlanmoqda…");
        const r = await bookApi(env, "book_topics", { id: p.book });
        if (!r.ok) throw new Error(r.error || "Mavzular aniqlanmadi");
        return r.n;
      });
      for (let i = 0; i < 40; i++) {
        const left = await step.do(`tavsif ${i}`, ONE, async () => { await status(`📝 Mavzular tavsifi yozilmoqda…`); return (await bookApi(env, "book_sum", { id: p.book })).left || 0; });
        if (!left) break;
      }
      await step.do("tayyor", async () => { await finish(env, p, `✅ ${name} saytga joylandi!\n📑 ${n} ta mavzu · ${pages} bet\n\nhttps://edcore.uz/darslik/k/${p.cat}\n\nMundarijani tekshiring; xato bo'lsa — admin panel → 📚 Darsliklar → «✏️ Mundarijani tuzatish». Muqova admin panelni ochganingizda avtomatik chiziladi.`, "done"); return true; });
    } catch (e) {
      await step.do("tozalash", async () => { const b = await env.DB.prepare("SELECT ready FROM tb_books WHERE id = ?").bind(p.book).first(); if (b && !b.ready) await bookApi(env, "book_del", { id: p.book }); return true; }).catch(() => {});
      await step.do("xato yozish", async () => { await env.DB.prepare("UPDATE tb_books SET err = ? WHERE id = ?").bind(String(e?.stack || e?.message || e).slice(0, 1500), p.book).run().catch(() => {}); return true; });
      await step.do("xato", async () => { await finish(env, p, `⚠️ ${name}: import to'xtadi — ${String(e?.message || e).slice(0, 300)}\n\nFaylni qayta forward qilib ko'ring yoki admin panel orqali yuklang.`, "error"); return true; });
    }
  }
}
async function finish(env, p, text, st) {
  await env.DB.prepare("UPDATE tb_books SET redo = 0 WHERE id = ?").bind(p.book).run().catch(() => {});
  if (p.imp) await env.DB.prepare("UPDATE tb_imports SET status = ? WHERE id = ?").bind(st, p.imp).run();
  if (p.redo) { await tg(env, "editMessageText", { chat_id: p.chat, message_id: p.mid, text: text.split("\n\nMundarijani")[0], disable_web_page_preview: true }).catch(() => {}); return; }
  await tg(env, "editMessageText", { chat_id: p.chat, message_id: p.mid, text: text.split("\n")[0] }).catch(() => {});
  await say(env, p.chat, text, { disable_web_page_preview: true });
}

// Har 5 daqiqada: «redo = 1» belgilangan darsliklarni qayta ishlash (mundarija/matn)
export async function bookMaintenance(env) {
  if (!env.BOOKS || !env.ADMIN_ID) return;
  await ensureBooks(env);
  // chala qolgan yuklashlar (3 soatdan eski, ready = 0) — joy egallamasin
  const cut = new Date(Date.now() + 5 * 3600e3 - 3 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
  const stale = (await env.DB.prepare("SELECT id FROM tb_books WHERE ready = 0 AND created < ? LIMIT 5").bind(cut).all()).results || [];
  for (const b of stale) await bookApi(env, "book_del", { id: b.id }).catch(() => {});
  const run = (await env.DB.prepare("SELECT COUNT(*) AS c FROM tb_books WHERE redo = 2").first())?.c || 0;
  const rows = (await env.DB.prepare("SELECT id, cat FROM tb_books WHERE redo = 1 AND cat IS NOT NULL ORDER BY id LIMIT ?").bind(run ? 0 : 1).all()).results || [];
  for (const b of rows) {
    await env.DB.prepare("UPDATE tb_books SET redo = 2 WHERE id = ?").bind(b.id).run();
    await env.BOOKS.create({ params: { book: b.id, cat: b.cat, chat: Number(env.ADMIN_ID), redo: true } });
  }
}
