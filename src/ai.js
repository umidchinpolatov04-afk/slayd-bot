// Sun'iy intellekt: avval Google Gemini, u ishlamasa — Cloudflare Workers AI (kalit kerak emas)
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
      let r, data;
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": k },
          body: JSON.stringify({ contents: [{ parts: [...parts, { text: tidy(prompt) }] }], generationConfig: cfg }),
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
  throw new Error(lastErr || "Gemini javob bermadi");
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
  throw new Error(lastErr || "Workers AI javob bermadi");
}

// Umumiy chaqiruv. parts — Gemini formatidagi manba qismlari; key — manba yuklangan Gemini kaliti.
export async function llm(env, { prompt, json = true, parts = [], key = null, maxTokens = 8192 }) {
  try {
    return await gemini(env, { prompt, json, parts, key, maxTokens });
  } catch (e) {
    const source = parts.filter(p => typeof p.text === "string").map(p => p.text).join("\n");
    if (parts.some(p => p.inlineData || p.fileData) && !source.trim()) throw e; // PDF/rasmni faqat Gemini o'qiy oladi
    try { return await workersAI(env, { prompt, json, source, maxTokens: Math.min(maxTokens, 8000) }); }
    catch (e2) { throw new Error(`${e.message} | Zaxira AI: ${e2.message}`); }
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
async function geminiUpload(bytes, mime, name, key) {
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
