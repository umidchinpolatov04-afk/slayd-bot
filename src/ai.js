// Sun'iy intellekt: avval Google Gemini, u ishlamasa — Groq, OpenRouter, so'ng Cloudflare Workers AI
import { tidy, docxText } from "./util.js";
import { pdfText, docxRead } from "./docread.js";
import { tg, DOCX_MIME } from "./tg.js";

// GEMINI_KEY ichida bir nechta kalit bo'lishi mumkin: vergul bilan ajrating.
export function geminiKeys(env) {
  const ks = String(env.GEMINI_KEY || "").split(/[\s,;]+/).filter(Boolean);
  const s = Math.floor(Math.random() * ks.length);
  return ks.slice(s).concat(ks.slice(0, s));
}

const geminiModels = env => [...new Set([env.GEMINI_MODEL || "gemini-3.8-flash", "gemini-3.8-flash", "gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash"])];

const CF_MODELS = ["@cf/deepseek-ai/deepseek-v4-flash-0731", "@cf/qwen/qwen3.8-27b", "@cf/openai/gpt-oss-120b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"];

export function parseJsonLoose(txt) {
  const t = String(txt).replace(/```(json)?/g, "").trim();
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error("AI javobi buzuq keldi");
}

// Qaysi AI modeli ishlatilganini sanash (admin /stat da ko'radi)
export async function noteModel(env, model) {
  try {
    const day = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
    await env.DB?.prepare("INSERT INTO kv (k, v) VALUES (?, '1') ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + 1").bind(`aiuse:${day}:${model}`).run();
  } catch {}
}

async function gemini(env, { prompt, json, parts, key, maxTokens }) {
  const keys = key ? [key] : geminiKeys(env);
  if (!keys.length) throw new Error("GEMINI_KEY qo'shilmagan");
  let lastErr = "";
  for (const k of keys) {
    for (const model of geminiModels(env)) {
      const cfg = { temperature: 0.7, maxOutputTokens: maxTokens };
      if (json) cfg.responseMimeType = "application/json";
      if (model.startsWith("gemini-2.5")) cfg.thinkingConfig = { thinkingBudget: 0 };
      else if (/gemini-3/.test(model)) cfg.thinkingConfig = { thinkingLevel: "low" };
      let r, data;
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": k },
          body: JSON.stringify({ contents: [{ parts: [...parts, { text: tidy(prompt) }] }], generationConfig: cfg }),
          signal: AbortSignal.timeout(150000),
        });
        data = await r.json().catch(() => ({}));
      } catch (e) { lastErr = String(e?.message || e); continue; }
      if (!r.ok) {
        lastErr = data?.error?.message || `HTTP ${r.status}`;
        if ([401, 403].includes(r.status) || /API key/i.test(lastErr)) break; // kalit xatosi — keyingi kalit
        continue; // model yo'q, band yoki boshqa xato — keyingi model
      }
      const txt = data?.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text || "").join("") || "";
      if (!txt.trim()) { lastErr = "AI bo'sh javob qaytardi"; continue; }
      if (json) { try { parseJsonLoose(txt); } catch (e) { lastErr = e.message; continue; } }
      await noteModel(env, model);
      return txt;
    }
  }
  await noteErr(env, "gemini", lastErr);
  if (/quota|RESOURCE_EXHAUSTED|429|rate/i.test(lastErr)) await kvSet(env, "gemini:cool", String(Date.now() + 15 * 60000));
  throw new Error(lastErr || "Gemini javob bermadi");
}

async function kvSet(env, k, v) { try { await env.DB?.prepare("INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, v).run(); } catch {} }
async function geminiCooling(env) { try { const r = await env.DB?.prepare("SELECT v FROM kv WHERE k = 'gemini:cool'").first(); return +(r?.v || 0) > Date.now(); } catch { return false; } }

// Oxirgi AI xatosini saqlash (admin /stat va tekshiruv uchun)
export async function noteErr(env, who, msg) {
  try { await env.DB?.prepare("INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(`aierr:${who}`, `${new Date().toISOString()} ${String(msg || "").slice(0, 300)}`).run(); } catch {}
}

function aiText(out) {
  if (!out) return "";
  if (typeof out === "string") return out;
  if (typeof out.response === "string") return out.response;
  if (out.response && typeof out.response === "object") return JSON.stringify(out.response);
  const ch = out.choices?.[0]?.message?.content;
  if (typeof ch === "string") return ch;
  if (Array.isArray(out.output)) { // gpt-oss: fikrlash (reasoning) qismini tashlab, faqat javobni olamiz
    const msgs = out.output.filter(o => o.type === "message" || o.role === "assistant");
    return (msgs.length ? msgs : out.output.filter(o => o.type !== "reasoning"))
      .flatMap(o => (o.content || []).filter(c => !/reasoning/.test(c.type || "")).map(c => c.text || "")).join("");
  }
  return "";
}

async function workersAI(env, { prompt, json, source, maxTokens }) {
  if (!env.AI) throw new Error("Workers AI ulanmagan");
  const user = (source ? `MANBA:\n${source.slice(0, 60000)}\n\n` : "") + tidy(prompt);
  const sys = json ? "Faqat to'g'ri JSON qaytar, boshqa hech narsa yozma." : "Faqat so'ralgan matnni yoz, izoh qo'shma.";
  let lastErr = "";
  for (const model of (env.CF_MODEL ? [env.CF_MODEL, ...CF_MODELS] : CF_MODELS)) {
    try {
      const out = model.includes("gpt-oss")
        ? await env.AI.run(model, { instructions: sys, input: user, reasoning: { effort: "low" } })
        : await env.AI.run(model, { messages: [{ role: "system", content: sys }, { role: "user", content: user }], max_tokens: maxTokens, temperature: 0.6 });
      const txt = aiText(out).replace(/<think>[\s\S]*?<\/think>/g, "").trim();
      if (!txt) { lastErr = `${model}: bo'sh javob`; continue; }
      if (json) parseJsonLoose(txt);
      await noteModel(env, model.replace(/^@cf\/[^/]+\//, "cf:"));
      return txt;
    } catch (e) { lastErr = `${model}: ${String(e?.message || e).slice(0, 120)}`; }
  }
  await noteErr(env, "workersai", lastErr);
  throw new Error(lastErr || "Workers AI javob bermadi");
}

// ---------------- Zaxira: Groq va OpenRouter (OpenAI formatidagi API, bepul darajalar) ----------------
// Kalitlar faqat Cloudflare Secrets'da: GROQ_KEY, OPENROUTER_KEY. Mavjud modellar ro'yxati kuniga bir marta olinadi.
const PREFER = [/gpt-oss-120b/, /deepseek.*(v3|v4|chat|r1)/, /qwen3?.*(235|480|coder|32b|max)/, /kimi|k2/, /llama-3\.3-70b|llama-4/, /gemma-3-27b|gemma/, /mistral|nemo/];
const rankModel = id => { const i = PREFER.findIndex(re => re.test(id)); return i < 0 ? 99 : i; };
async function cachedModels(env, kind, fetcher) {
  const day = new Date().toISOString().slice(0, 10), k = `models:${kind}:${day}`;
  try { const r = await env.DB?.prepare("SELECT v FROM kv WHERE k = ?").bind(k).first(); if (r?.v) return JSON.parse(r.v); } catch {}
  let list = []; try { list = await fetcher(); } catch (e) { console.log(kind, "models", e?.message); await noteErr(env, kind, "modellar ro'yxati: " + e?.message); throw new Error(`${kind}: ${e?.message}`); }
  if (list.length) try { await env.DB?.prepare("INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, JSON.stringify(list)).run(); } catch {}
  return list;
}
const PROVIDERS = {
  groq: {
    base: "https://api.groq.com/openai/v1", keyOf: env => env.GROQ_KEY, tag: "groq", maxOut: 8000, tpm: 7500, // bepul daraja: so'rov+javob ~8000 tokendan oshmasin
    models: env => env.GROQ_MODELS ? env.GROQ_MODELS.split(",").map(x => x.trim()) : cachedModels(env, "groq", async () => {
      const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${String(env.GROQ_KEY).trim()}` } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error?.message || `HTTP ${r.status}`);
      return (j.data || []).map(m => m.id).filter(id => !/whisper|tts|guard|embed|vision|orpheus|compound|distil/i.test(id)).sort((a, b) => rankModel(a) - rankModel(b)).slice(0, 4);
    }),
  },
  cerebras: {
    base: "https://api.cerebras.ai/v1", keyOf: env => env.CEREBRAS_KEY, tag: "cb", maxOut: 8000,
    models: env => env.CEREBRAS_MODELS ? env.CEREBRAS_MODELS.split(",").map(x => x.trim()) : cachedModels(env, "cerebras", async () => {
      const r = await fetch("https://api.cerebras.ai/v1/models", { headers: { Authorization: `Bearer ${String(env.CEREBRAS_KEY).trim()}` } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.message || j?.error?.message || `HTTP ${r.status}`);
      return (j.data || []).map(m => m.id).sort((a, b) => rankModel(a) - rankModel(b)).slice(0, 4);
    }),
  },
  mistral: {
    base: "https://api.mistral.ai/v1", keyOf: env => env.MISTRAL_KEY, tag: "mi", maxOut: 8000,
    models: env => env.MISTRAL_MODELS ? env.MISTRAL_MODELS.split(",").map(x => x.trim()) : ["mistral-medium-latest", "mistral-small-latest"],
  },
  together: { // pullik: kamida $15 oldindan to'lov
    base: "https://api.together.xyz/v1", keyOf: env => env.TOGETHER_KEY, tag: "tg", maxOut: 8000,
    models: env => env.TOGETHER_MODELS ? env.TOGETHER_MODELS.split(",").map(x => x.trim()) : ["openai/gpt-oss-120b", "meta-llama/Llama-3.3-70B-Instruct-Turbo"],
  },
  fireworks: { // ro'yxatdan o'tganda $1 sovg'a, keyin pullik
    base: "https://api.fireworks.ai/inference/v1", keyOf: env => env.FIREWORKS_KEY, tag: "fw", maxOut: 8000,
    models: env => env.FIREWORKS_MODELS ? env.FIREWORKS_MODELS.split(",").map(x => x.trim()) : ["accounts/fireworks/models/gpt-oss-120b", "accounts/fireworks/models/llama-v3p3-70b-instruct"],
  },
  openrouter: {
    base: "https://openrouter.ai/api/v1", keyOf: env => env.OPENROUTER_KEY, tag: "or", maxOut: 8000,
    headers: { "HTTP-Referer": "https://t.me/Slayd_yasovchi_uz_bot", "X-Title": "Slayd Core" },
    models: env => env.OPENROUTER_MODELS ? env.OPENROUTER_MODELS.split(",").map(x => x.trim()) : cachedModels(env, "openrouter", async () => {
      const j = await (await fetch("https://openrouter.ai/api/v1/models")).json();
      return (j.data || []).filter(m => /:free$/.test(m.id) && (m.context_length || 0) >= 32000 && /->text$/.test(m.architecture?.modality || "text->text"))
        .map(m => m.id).sort((a, b) => rankModel(a) - rankModel(b)).slice(0, 4);
    }),
  },
};
async function openaiCompat(env, name, { prompt, json, source, maxTokens }) {
  const P = PROVIDERS[name], key = String(P.keyOf(env) || "").trim();
  if (!key) throw new Error(`${name}: kalit yo'q`);
  // Bepul limitdan katta so'rovni umuman yubormaymiz — vaqt yo'qotmaslik uchun
  const estIn = Math.ceil(((source || "").length + tidy(prompt).length) / 3.2);
  if (P.tpm && estIn + 1500 > P.tpm) throw new Error(`${name}: so'rov bepul limitdan katta (~${estIn} token)`);
  const models = await P.models(env);
  if (!models.length) throw new Error(`${name}: model topilmadi`);
  const user = (source ? `MANBA:\n${source.slice(0, 60000)}\n\n` : "") + tidy(prompt);
  const sys = json ? "Faqat to'g'ri JSON qaytar, boshqa hech narsa yozma." : "Faqat so'ralgan matnni yoz, izoh qo'shma.";
  let lastErr = "";
  for (const model of models) {
    try {
      const r = await fetch(`${P.base}/chat/completions`, { method: "POST", headers: { "content-type": "application/json", Authorization: `Bearer ${key}`, ...(P.headers || {}) },
        body: JSON.stringify({ model, messages: [{ role: "system", content: sys }, { role: "user", content: user }], max_tokens: P.tpm ? Math.max(1000, Math.min(maxTokens, P.maxOut, P.tpm - estIn)) : Math.min(maxTokens, P.maxOut), temperature: 0.6 }),
        signal: AbortSignal.timeout(120000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { lastErr = `${model}: ${String(j?.error?.message || `HTTP ${r.status}`).slice(0, 120)}`; if ([401, 413, 429].includes(r.status) || /too large|rate limit|quota/i.test(lastErr)) break; continue; } // limit — boshqa modellarni sinab vaqt yo'qotmaymiz
      const txt = String(j?.choices?.[0]?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
      if (!txt) { lastErr = `${model}: bo'sh javob`; continue; }
      if (json) parseJsonLoose(txt);
      await noteModel(env, `${P.tag}:${model.replace(/:free$/, "")}`);
      return txt;
    } catch (e) { lastErr = `${model}: ${String(e?.message || e).slice(0, 120)}`; }
  }
  await noteErr(env, name, lastErr);
  throw new Error(lastErr || `${name} javob bermadi`);
}

const ORDER = ["groq", "cerebras", "mistral", "together", "fireworks"]; // OpenRouter bepul modellari sekin — Workers AI'dan keyin

// Admin uchun: har bir AI provayderini kichik so'rov bilan tekshirish (kalitlar ko'rsatilmaydi)
export async function aiTest(env) {
  const prompt = 'Faqat shu JSON ni qaytar: {"ok":true}';
  const out = [];
  const t = async (name, fn) => {
    const t0 = Date.now();
    try { await fn(); out.push(`✅ ${name} — ishlayapti (${((Date.now() - t0) / 1000).toFixed(1)} s)`); }
    catch (e) { out.push(`❌ ${name} — ${String(e?.message || e).slice(0, 220)}`); }
  };
  await t(`Gemini (${geminiKeys(env).length} ta kalit)`, () => gemini(env, { prompt, json: true, parts: [], key: null, maxTokens: 200 }));
  for (const name of [...ORDER, "openrouter"]) {
    if (!PROVIDERS[name].keyOf(env)) { out.push(`⚪️ ${name} — kalit qo'shilmagan (${name.toUpperCase()}_KEY Secret)`); continue; }
    await t(name, () => openaiCompat(env, name, { prompt, json: true, source: "", maxTokens: 200 }));
  }
  await t("Cloudflare Workers AI", () => workersAI(env, { prompt, json: true, source: "", maxTokens: 200 }));
  // Jina AI — internet qidiruvi va havolani o'qish (AI emas, ma'lumotnoma manbai)
  if (!env.JINA_KEY) out.push("⚪️ Jina (qidiruv) — kalit qo'shilmagan (JINA_KEY Secret)");
  else await t("Jina (qidiruv)", async () => {
    const r = await fetch("https://s.jina.ai/?q=Amir%20Temur", { headers: { Accept: "application/json", Authorization: `Bearer ${env.JINA_KEY}` }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (!((await r.json())?.data || []).length) throw new Error("bo'sh javob");
  });
  return out.join("\n");
}

// Umumiy chaqiruv. parts — Gemini formatidagi manba qismlari; key — manba yuklangan Gemini kaliti.
export async function llm(env, { prompt, json = true, parts = [], key = null, maxTokens = 8192 }) {
  const needGemini = parts.some(p => p.inlineData || p.fileData);
  try {
    // Gemini limiti tugagan bo'lsa, 15 daqiqa uni chetlab o'tamiz (vaqt yo'qotmaslik uchun)
    if (!needGemini && await geminiCooling(env)) throw new Error("Gemini limiti tugagan (vaqtincha o'tkazib yuborildi)");
    return await gemini(env, { prompt, json, parts, key, maxTokens });
  } catch (e) {
    const source = parts.filter(p => typeof p.text === "string").map(p => p.text).join("\n");
    if (parts.some(p => p.inlineData || p.fileData) && !source.trim()) throw e; // PDF/rasmni faqat Gemini o'qiy oladi
    // Zaxira tartibi: Groq → OpenRouter → Cloudflare Workers AI
    const errs = [e.message];
    for (const name of ORDER) {
      if (!PROVIDERS[name].keyOf(env)) continue;
      try { return await openaiCompat(env, name, { prompt, json, source, maxTokens }); } catch (e2) { errs.push(e2.message); }
    }
    try { return await workersAI(env, { prompt, json, source, maxTokens: Math.min(maxTokens, 8000) }); } catch (e2) { errs.push(`Workers AI: ${e2.message}`); }
    if (PROVIDERS.openrouter.keyOf(env)) try { return await openaiCompat(env, "openrouter", { prompt, json, source, maxTokens }); } catch (e2) { errs.push(e2.message); }
    throw new Error(errs.join(" | "));
  }
}

export async function llmJson(env, opts) {
  const txt = await llm(env, { ...opts, json: true });
  return parseJsonLoose(txt);
}

// Matn javobini tozalash: markdown sarlavhalar va ortiqcha belgilarni olib tashlash
export function cleanText(t) {
  return String(t).replace(/<think>[\s\S]*?<\/think>/g, "")
    .replace(/^```[a-z]*\n?|```$/gm, "")
    .replace(/^#{1,6}\s+.*$/gm, "")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n").trim();
}

// ---------------- Manbalar (fayl, rasm) ----------------
export async function geminiUpload(bytes, mime, name, key) {
  const start = await fetch("https://generativelanguage.googleapis.com/upload/v1beta/files", {
    method: "POST",
    headers: {
      "x-goog-api-key": key, "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(bytes.length), "X-Goog-Upload-Header-Content-Type": mime,
      "content-type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: name.slice(0, 100) } }),
  });
  const url = start.headers.get("x-goog-upload-url");
  if (!url) throw new Error("Faylni AI'ga yuklab bo'lmadi: " + (await start.text()).slice(0, 200));
  const up = await fetch(url, {
    method: "POST",
    headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize", "content-length": String(bytes.length) },
    body: bytes,
  });
  let f = (await up.json())?.file;
  for (let i = 0; f && f.state === "PROCESSING" && i < 10; i++) {
    await new Promise(r => setTimeout(r, 1500));
    f = await (await fetch(`https://generativelanguage.googleapis.com/v1beta/${f.name}`, { headers: { "x-goog-api-key": key } })).json();
  }
  if (!f?.uri || f.state === "FAILED") throw new Error("AI faylni o'qiy olmadi");
  return { fileData: { mimeType: f.mimeType || mime, fileUri: f.uri } };
}

// Manbalarni AI so'roviga tayyorlaydi. Natija kichik bo'ladi (PDF va rasmlar Gemini'ga yuklanadi),
// shuning uchun uni ish bosqichlari orasida saqlash mumkin. Qaytaradi: { parts, key }
export async function buildSourceParts(env, rows) {
  const parts = [];
  let key = null;
  for (const r of rows) {
    if (r.mime === "x/darslik") continue; // faqat rasmlar uchun (slaydlarga)
    if (r.mime === "text/inline") { // foydalanuvchi chatga yozgan uzun matn (savollar, paragraf)
      parts.push({ text: `--- MANBA: o'qituvchi yuborgan matn ---` }, { text: String(r.file_id || "").slice(0, 40000) });
      continue;
    }
    const info = await tg(env, "getFile", { file_id: r.file_id });
    if (!info.ok) throw new Error(`"${r.name}" faylini olib bo'lmadi (20 MB dan katta bo'lishi mumkin)`);
    const bytes = new Uint8Array(await (await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${info.result.file_path}`)).arrayBuffer());
    parts.push({ text: `--- MANBA: ${r.name} ---` });
    if (r.mime === DOCX_MIME) {
      // mammoth: sarlavhalar, ro'yxatlar va jadvallar saqlanadi; xato bo'lsa oddiy o'quvchi
      let t = ""; try { t = (await docxRead(bytes)).text; } catch (e) { console.log("mammoth", e?.message); }
      parts.push({ text: (t || await docxText(bytes)).slice(0, 80000) });
    } else if (r.mime === "text/plain") parts.push({ text: new TextDecoder().decode(bytes).slice(0, 80000) });
    else if (r.mime === "application/pdf" && await (async () => {
      // PDF matnini o'zimiz o'qiymiz (har qanday AI model bilan ishlaydi); skaner bo'lsa — Gemini o'qiydi
      try { const pt = await pdfText(bytes); if (pt.scanned) return false; parts.push({ text: `(${pt.pages} bet)\n${pt.text}` }); return true; } catch (e) { console.log("unpdf", e?.message); return false; }
    })()) continue;
    else {
      key = key || geminiKeys(env)[0];
      if (!key) throw new Error("Skanerlangan PDF va rasmlarni o'qish uchun GEMINI_KEY kerak. Matnli PDF, Word (.docx) yoki .txt fayl yuboring.");
      parts.push(await geminiUpload(bytes, r.mime, r.name, key));
    }
  }
  return { parts, key };
}
