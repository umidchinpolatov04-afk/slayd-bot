// ============================================================
//  PREZENTATSIYA BOT v3 — ommaviy versiya (Cloudflare Worker)
//
//  Secrets:   BOT_TOKEN, GEMINI_KEY
//  Bindings:  DB  (D1 baza),  AI  (Workers AI)
//  Variables (ixtiyoriy):
//    ADMIN_ID       — sizning Telegram ID raqamingiz (admin buyruqlari uchun)
//    SUPPORT        — aloqa uchun username, masalan @ismingiz
//    CHANNEL        — majburiy obuna kanali, masalan @kanalingiz (bot kanalda admin bo'lishi kerak)
//    DAILY_FREE     — har bir foydalanuvchiga kunlik bepul limit (standart 3)
//    GLOBAL_DAILY   — butun bot uchun kunlik umumiy chegara (standart 300)
//
//  O'rnatish: worker manziliga /setup qo'shib oching
// ============================================================

const W = 12192000, H = 6858000, IN = 914400;

const THEMES = [
  { name: "Tarixiy",   dark: "1F3A5F", accent: "C9A227", light: "F7F4EC", text: "1E1E1E", muted: "5B6472", soft: "E9E1CC", sub: "E8D9A8" },
  { name: "Zamonaviy", dark: "0F4C5C", accent: "F59E0B", light: "F8FAFC", text: "1F2937", muted: "64748B", soft: "DCEFF2", sub: "FDE7B0" },
  { name: "Klassik",   dark: "6B1D1D", accent: "D4A373", light: "FFFBF5", text: "292524", muted: "78716C", soft: "F3E3D3", sub: "FDE7D0" },
];
const PALETTE = ["accent", "dark", "muted"];

// ---------------- Telegram ----------------
// Telefonda joylanganda tahrirlovchi qator boshlariga bo'sh joy qo'shib yuborishi mumkin — tozalaymiz
const tidy = s => String(s).replace(/\n[ \t]+/g, "\n").replace(/[ \t]{2,}/g, " ");

async function tg(env, method, body) {
  if (typeof body.text === "string") body.text = tidy(body.text).slice(0, 4096);
  if (typeof body.caption === "string") body.caption = tidy(body.caption).slice(0, 1024);
  if (typeof body.description === "string") body.description = tidy(body.description);
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  return r.json();
}

async function sendFile(env, chatId, bytes, filename, caption) {
  const fd = new FormData();
  fd.append("chat_id", String(chatId));
  fd.append("caption", tidy(caption).slice(0, 1024));
  fd.append("document", new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  }), filename);
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendDocument`, { method: "POST", body: fd });
  return r.json();
}

async function secretOf(token) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

// ---------------- Gemini ----------------
function buildPrompt(topic, count, hasSrc) {
  
  const task = hasSrc
    ? `Yuqoridagi MANBA(lar) (darslik, qo'llanma yoki konspekt) asosida ${count} ta asosiy slayddan iborat chiroyli, ko'rgazmali o'quv prezentatsiyasi tuz.
${topic ? `O'qituvchining izohi / mavzu: "${topic}"` : "Mavzuni manbaning o'zidan aniqla."}
MUHIM: faktlar, sanalar, ismlar, raqamlar va ta'riflarni FAQAT manbadan ol. Manbada yo'q faktni qo'shma. Manba tartibiga va asosiy tushunchalariga amal qil.
Manba boshqa tilda bo'lsa ham prezentatsiyani o'zbek tilida yoz.`
    : `"${topic}" mavzusida ${count} ta asosiy slayddan iborat chiroyli, ko'rgazmali o'quv prezentatsiyasi tuz.`;
  const prompt =
`Sen tajribali o'qituvchi va dizaynersan. ${task}

Til: faqat o'zbek tili, lotin yozuvi (o‘, g‘ harflarida ‘ belgisi; tutuq belgisi uchun ’).
Faktlar aniq va to'g'ri bo'lsin. Raqamlarni o'ylab topma: aniq bilmasang, "chart" ishlatma.

Har bir slayd uchun "layout" tanla va ularni ARALASHTIR (bir xil layout ketma-ket 2 martadan ortiq kelmasin):
- "image": rasm + 3-4 ta punkt. Kamida 3 ta slayd shu bo'lsin.
- "timeline": xronologiya, 3-6 ta voqea (year — qisqa yil/sana, text — 4-10 so'z). Tarixiy mavzuda albatta 1 ta bo'lsin.
- "process": jarayon bosqichlari, 3-5 ta qadam (name — 1-3 so'z, text — 8-16 so'z).
- "cause_effect": sabab → voqea → oqibat sxemasi (event — markaziy voqea 2-5 so'z, causes va effects — har biri 2-3 ta, 4-10 so'z).
- "structure": tuzilma/ierarxiya sxemasi (root — bosh bo'g'in, children — 2-5 ta {name, text}). Masalan davlat boshqaruvi, jamiyat tabaqalari.
- "stats": 3-4 ta katta raqam/fakt kartochkasi (value — qisqa: "1370", "27 ta", "35 yil"; label — 2-6 so'z).
- "chart": ustunli diagramma, 3-7 ta element (value — faqat son). Faqat ishonchli sonli ma'lumot bo'lsa.
- "comparison": ikki ustunli taqqoslash (left/right, har birida title va 2-4 punkt).
- "quote": mashhur, haqiqiy iqtibos va muallifi.
Sxemali slaydlardan (process, cause_effect, structure, timeline) kamida 2 tasini ishlat.
Oxirgi slayd "Xulosa" (layout "image").

Matn: punktlar mavzuni ANIQ TUSHUNTIRSIN — har bir punkt 1-2 gaplik to'liq izoh (12-25 so'z): nima, qachon, nima uchun muhim. Umumiy, quruq gaplar yozma.

Rasm maydonlari ("image" va "quote" slaydlari hamda bosh sahifa uchun):
- "image_query": agar slaydda aniq shaxs, bino, shahar, jang yoki xarita bo'lsa — uning inglizcha Wikipedia maqolasi nomi ("Timur", "Registan", "Battle of Ankara", "Bibi-Khanym Mosque"). Aniq obyekt bo'lmasa — null.
- "image_prompt": har doim yoz. Slayd mazmunini ko'rsatadigan rasm uchun inglizcha batafsil tavsif (25-50 so'z), uslub: "detailed educational illustration, historically accurate clothing and architecture, cinematic lighting, no text, no letters".

Faqat JSON qaytar:
{"title":"...","subtitle":"...","image_query":"...","image_prompt":"...",
 "slides":[
  {"layout":"image","title":"...","bullets":["..."],"image_query":"... yoki null","image_prompt":"..."},
  {"layout":"process","title":"...","steps":[{"name":"...","text":"..."}]},
  {"layout":"cause_effect","title":"...","causes":["..."],"event":"...","effects":["..."]},
  {"layout":"structure","title":"...","root":"...","children":[{"name":"...","text":"..."}]},
  {"layout":"timeline","title":"...","events":[{"year":"...","text":"..."}]},
  {"layout":"stats","title":"...","stats":[{"value":"...","label":"..."}]},
  {"layout":"chart","title":"...","unit":"...","items":[{"label":"...","value":0}]},
  {"layout":"comparison","title":"...","left":{"title":"...","bullets":["..."]},"right":{"title":"...","bullets":["..."]}},
  {"layout":"quote","title":"...","quote":"...","author":"...","image_query":"...","image_prompt":"..."}
 ]}`;

  return prompt;
}

// Asosiy AI chaqiruvi: avval Gemini, u ishlamasa — Cloudflare Workers AI (kalit kerak emas)
async function askAI(env, topic, count, sourceParts = []) {
  try {
    return await askGemini(env, topic, count, sourceParts);
  } catch (e) {
    if (!env.AI) throw e;
    const textSrc = sourceParts.filter(p => typeof p.text === "string").map(p => p.text).join("\n");
    const hasFiles = sourceParts.some(p => p.inlineData || p.fileData);
    if (hasFiles && !textSrc.trim()) throw e; // PDF/rasm manbani faqat Gemini o'qiy oladi
    try { return await askWorkersAI(env, buildPrompt(topic, count, sourceParts.length > 0), textSrc); }
    catch (e2) { throw new Error(`${e.message} | Zaxira AI: ${e2.message}`); }
  }
}

const CF_MODELS = ["@cf/deepseek-ai/deepseek-v4-flash-0731", "@cf/qwen/qwen3.8-27b", "@cf/openai/gpt-oss-120b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"];

function aiText(out) {
  if (!out) return "";
  if (typeof out === "string") return out;
  if (typeof out.response === "string") return out.response;
  if (out.response && typeof out.response === "object") return JSON.stringify(out.response);
  const ch = out.choices?.[0]?.message?.content;
  if (typeof ch === "string") return ch;
  if (Array.isArray(out.output)) {
    return out.output.flatMap(o => (o.content || []).map(c => c.text || "")).join("");
  }
  return "";
}

function parseJsonLoose(txt) {
  const t = String(txt).replace(/```(json)?/g, "").trim();
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error("JSON topilmadi");
}

async function askWorkersAI(env, prompt, source) {
  const user = (source ? `MANBA:\n${source.slice(0, 60000)}\n\n` : "") + tidy(prompt);
  let lastErr = "";
  for (const model of (env.CF_MODEL ? [env.CF_MODEL, ...CF_MODELS] : CF_MODELS)) {
    try {
      const out = model.includes("gpt-oss")
        ? await env.AI.run(model, { input: user, reasoning: { effort: "low" } })
        : await env.AI.run(model, { messages: [{ role: "system", content: "Faqat to'g'ri JSON qaytar." }, { role: "user", content: user }], max_tokens: 8000, temperature: 0.6 });
      const json = parseJsonLoose(aiText(out));
      if (json?.slides?.length) return json;
      lastErr = `${model}: bo'sh javob`;
    } catch (e) { lastErr = `${model}: ${String(e?.message || e).slice(0, 120)}`; }
  }
  throw new Error(lastErr || "Workers AI javob bermadi");
}

async function askGemini(env, topic, count, sourceParts = []) {
  const prompt = buildPrompt(topic, count, sourceParts.length > 0);
  const models = [...new Set([env.GEMINI_MODEL || "gemini-3.8-flash", "gemini-3.8-flash", "gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash"])];
  // Fayl Gemini'ga yuklangan bo'lsa — faqat o'sha kalit bilan ishlaymiz (fayl shu kalitga tegishli)
  const keys = sourceParts.key ? [sourceParts.key] : geminiKeys(env);
  if (!keys.length) throw new Error("GEMINI_KEY qo'shilmagan");
  let lastErr = "";
  for (const key of keys) {
    for (const model of models) {
      const genCfg = { responseMimeType: "application/json", temperature: 0.7 };
      if (model.startsWith("gemini-2.5")) genCfg.thinkingConfig = { thinkingBudget: 0 };
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts: [...sourceParts, { text: tidy(prompt) }] }], generationConfig: genCfg }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        lastErr = data?.error?.message || `HTTP ${r.status}`;
        if ([404, 429, 500, 503].includes(r.status)) continue;   // model yo'q yoki band — keyingi model
        if ([400, 401, 403].includes(r.status)) break;           // kalit xatosi — keyingi kalit
        throw new Error(lastErr);
      }
      const txt = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
      let json;
      try { json = JSON.parse(txt.replace(/^```(json)?|```$/g, "").trim()); } catch { lastErr = "AI javobi buzuq keldi"; continue; }
      if (!json.slides?.length) throw new Error("AI bo'sh javob qaytardi");
      return json;
    }
  }
  throw new Error(lastErr);
}

// GEMINI_KEY ichida bir nechta kalit bo'lishi mumkin: vergul bilan ajrating.
// Har safar tasodifiy kalitdan boshlanadi — yuklama kalitlarga taqsimlanadi.
function geminiKeys(env) {
  const ks = String(env.GEMINI_KEY || "").split(/[\s,;]+/).filter(Boolean);
  const s = Math.floor(Math.random() * ks.length);
  return ks.slice(s).concat(ks.slice(0, s));
}

// ---------------- Rasmlar (Wikipedia / Wikimedia) ----------------
const UA = { "User-Agent": "PrezentatsiyaBot/2.0 (Telegram education bot)" };

async function findImage(query) {
  if (!query) return null;
  try {
    const api = "https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=3" +
      "&prop=pageimages&piprop=thumbnail&pithumbsize=1100&gsrsearch=" + encodeURIComponent(query);
    const r = await fetch(api, { headers: UA });
    const d = await r.json();
    const pages = Object.values(d?.query?.pages || {}).sort((a, b) => a.index - b.index);
    for (const p of pages) {
      const th = p.thumbnail;
      if (!th?.source || !/\.(jpe?g|png)$/i.test(th.source.split("?")[0]) && !/\.svg\.png$/i.test(th.source)) continue;
      if (th.width < 250 || th.height < 200) continue;
      const ir = await fetch(th.source, { headers: UA });
      if (!ir.ok) continue;
      const type = ir.headers.get("content-type") || "";
      const ext = type.includes("png") ? "png" : type.includes("jpeg") || type.includes("jpg") ? "jpeg" : null;
      if (!ext) continue;
      const bytes = new Uint8Array(await ir.arrayBuffer());
      if (bytes.length > 1_500_000) continue;
      return { bytes, ext, w: th.width, h: th.height };
    }
  } catch (e) { /* rasm topilmasa — rasmsiz davom etamiz */ }
  return null;
}

function b64ToBytes(b64) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64);
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// AI rasm chizadi (Cloudflare Workers AI): avval FLUX.2 [klein], xato bo'lsa FLUX.1 schnell
async function drawImage(env, prompt) {
  if (!env.AI || !prompt) return null;
  const full = prompt + ", no text, no letters, no captions, no watermark";
  const pack = (b64, w, h) => { const bytes = b64ToBytes(b64); return { bytes, ext: bytes[0] === 0x89 ? "png" : "jpeg", w, h }; };
  try {
    const form = new FormData();
    form.append("prompt", full);
    form.append("width", "1024");
    form.append("height", "768");
    const fr = new Response(form);
    const out = await env.AI.run("@cf/black-forest-labs/flux-2-klein-4b", {
      multipart: { body: fr.body, contentType: fr.headers.get("content-type") },
    });
    if (out?.image) return pack(out.image, 1024, 768);
  } catch (e) { /* keyingi modelga o'tamiz */ }
  try {
    const out = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", { prompt: full, steps: 4 });
    if (out?.image) return pack(out.image, 1024, 1024);
  } catch (e) { }
  return null;
}

async function getImage(env, query, prompt) {
  return (await findImage(query)) || (await drawImage(env, prompt));
}

async function attachImages(env, data) {
  const jobs = [getImage(env, data.image_query, data.image_prompt).then(img => { data._img = img; })];
  for (const s of data.slides) {
    if (s.layout === "image" || s.layout === "quote" || !LAYOUTS[s.layout]) {
      jobs.push(getImage(env, s.image_query, s.image_prompt || (s.title ? `${s.title}, ${data.title}, detailed educational illustration` : null)).then(img => { s._img = img; }));
    }
  }
  await Promise.all(jobs);
}

// ---------------- XML yordamchilari ----------------
const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const NS = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
const HDR = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;
const GRP = `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>`;
const R = Math.round;

class Slide {
  constructor(bg) { this.bg = bg; this.shapes = []; this.images = []; this.id = 2; }
  fill(color, alpha) {
    return color ? `<a:solidFill><a:srgbClr val="${color}">${alpha != null ? `<a:alpha val="${alpha * 1000}"/>` : ""}</a:srgbClr></a:solidFill>` : "<a:noFill/>";
  }
  shape(x, y, w, h, { geom = "rect", color, alpha, line, lineW = 12700, adj = "" } = {}) {
    const ln = line ? `<a:ln w="${lineW}"><a:solidFill><a:srgbClr val="${line}"/></a:solidFill></a:ln>` : `<a:ln><a:noFill/></a:ln>`;
    this.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id++}" name="S"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${R(x)}" y="${R(y)}"/><a:ext cx="${R(w)}" cy="${R(h)}"/></a:xfrm><a:prstGeom prst="${geom}"><a:avLst>${adj}</a:avLst></a:prstGeom>${this.fill(color, alpha)}${ln}</p:spPr></p:sp>`);
  }
  line(x1, y1, x2, y2, color, w = 28575) {
    this.shapes.push(`<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${this.id++}" name="L"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="${R(x1)}" y="${R(y1)}"/><a:ext cx="${R(x2 - x1)}" cy="${R(y2 - y1)}"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="${w}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:ln></p:spPr></p:cxnSp>`);
  }
  // paras: [{t, sz, color, b, i, align, bullet}]
  text(x, y, w, h, paras, { anchor = "t", color: boxColor, alpha, inset = 91440 } = {}) {
    const ps = paras.map(p => {
      const bu = p.bullet
        ? `<a:pPr marL="400050" indent="-400050" algn="${p.align || "l"}"><a:spcBef><a:spcPts val="${p.space ?? 1200}"/></a:spcBef><a:buClr><a:srgbClr val="${p.bullet}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="●"/></a:pPr>`
        : `<a:pPr algn="${p.align || "l"}"><a:spcBef><a:spcPts val="${p.space ?? 0}"/></a:spcBef><a:buNone/></a:pPr>`;
      return `<a:p>${bu}<a:r><a:rPr lang="uz-Latn-UZ" sz="${p.sz}" b="${p.b ? 1 : 0}" i="${p.i ? 1 : 0}" dirty="0">${this.fill(p.color)}<a:latin typeface="${p.font || "Calibri"}"/><a:cs typeface="Calibri"/></a:rPr><a:t>${esc(p.t)}</a:t></a:r></a:p>`;
    }).join("");
    this.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id++}" name="T"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${R(x)}" y="${R(y)}"/><a:ext cx="${R(w)}" cy="${R(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${this.fill(boxColor, alpha)}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="${inset}" rIns="${inset}" tIns="${inset / 2}" bIns="${inset / 2}" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${ps}</p:txBody></p:sp>`);
  }
  // rasm ramkani to'liq to'ldiradi (ortiqchasi kesiladi)
  image(img, x, y, w, h) {
    const rid = `rId${this.images.length + 2}`;
    this.images.push({ rid, img });
    const fr = w / h, ir = img.w / img.h;
    let l = 0, t = 0;
    if (ir > fr) l = R((1 - fr / ir) / 2 * 100000); else t = R((1 - ir / fr) / 2 * 100000);
    this.shapes.push(`<p:pic><p:nvPicPr><p:cNvPr id="${this.id++}" name="Rasm"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:srcRect l="${l}" t="${t}" r="${l}" b="${t}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${R(x)}" y="${R(y)}"/><a:ext cx="${R(w)}" cy="${R(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`);
  }
  xml() {
    return HDR + `<p:sld ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${this.bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${GRP}${this.shapes.join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  }
}

// ---------------- Slayd turlari ----------------
function header(s, t, title, n, total) {
  s.shape(0.55 * IN, 0.55 * IN, 0.12 * IN, 0.75 * IN, { color: t.accent });
  s.text(0.8 * IN, 0.4 * IN, W - 1.6 * IN, 1.05 * IN, [{ t: title, sz: 3400, b: true, color: t.dark, font: "Georgia" }], { anchor: "ctr" });
  footer(s, t, n, total);
}
function footer(s, t, n, total) {
  s.text(W - 1.9 * IN, H - 0.55 * IN, 1.5 * IN, 0.4 * IN, [{ t: `${n} / ${total}`, sz: 1100, color: t.muted, align: "r" }], { anchor: "ctr" });
}
const bulletSize = arr => { const c = arr.join("").length; return c > 600 ? 1600 : c > 460 ? 1800 : 2000; };

function titleSlide(t, d) {
  const s = new Slide(t.dark);
  if (d._img) {
    s.image(d._img, 0, 0, W, H);
    s.shape(0, 0, W, H, { color: "000000", alpha: 58 });
  }
  s.shape(0.9 * IN, 2.35 * IN, 0.14 * IN, 2.3 * IN, { color: t.accent });
  s.text(1.25 * IN, 2.1 * IN, W - 2.5 * IN, 1.9 * IN, [{ t: d.title, sz: 5000, b: true, color: "FFFFFF", font: "Georgia" }], { anchor: "b" });
  s.text(1.25 * IN, 4.05 * IN, W - 2.5 * IN, 0.9 * IN, [{ t: d.subtitle || "", sz: 2200, color: t.sub }]);
  s.shape(0, H - 0.18 * IN, W, 0.18 * IN, { color: t.accent });
  return s;
}

function imageSlide(t, d, n, total) {
  const s = new Slide(t.light);
  const bullets = (d.bullets || []).slice(0, 5);
  const sz = bulletSize(bullets);
  if (d._img) {
    const right = n % 2 === 1, iw = W * 0.42;
    const ix = right ? W - iw : 0, tx = right ? 0.8 * IN : iw + 0.6 * IN, tw = W - iw - 1.4 * IN;
    s.image(d._img, ix, 0, iw, H);
    s.shape(right ? ix : ix + iw - 0.1 * IN, 0, 0.1 * IN, H, { color: t.accent });
    s.shape(tx, 0.75 * IN, 0.12 * IN, 0.75 * IN, { color: t.accent });
    s.text(tx + 0.25 * IN, 0.55 * IN, tw - 0.25 * IN, 1.15 * IN, [{ t: d.title, sz: 3000, b: true, color: t.dark, font: "Georgia" }], { anchor: "ctr" });
    s.text(tx, 1.95 * IN, tw, 4.9 * IN, bullets.map(b => ({ t: b, sz, color: t.text, bullet: t.accent, space: 1400 })));
    s.text(right ? tx : W - 1.9 * IN, H - 0.55 * IN, 1.5 * IN, 0.4 * IN, [{ t: `${n} / ${total}`, sz: 1100, color: t.muted, align: right ? "l" : "r" }], { anchor: "ctr" });
  } else {
    header(s, t, d.title, n, total);
    s.shape(0.8 * IN, 1.75 * IN, W - 1.6 * IN, 4.75 * IN, { geom: "roundRect", color: "FFFFFF", line: t.soft, adj: '<a:gd name="adj" fmla="val 4000"/>' });
    s.shape(0.8 * IN, 1.75 * IN, 0.12 * IN, 4.75 * IN, { color: t.accent });
    s.text(1.3 * IN, 1.95 * IN, W - 2.6 * IN, 4.4 * IN, bullets.map(b => ({ t: b, sz: sz + 200, color: t.text, bullet: t.accent, space: 1600 })));
  }
  return s;
}

function timelineSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const ev = (d.events || []).slice(0, 6);
  const k = Math.max(ev.length, 1), x0 = 0.9 * IN, x1 = W - 0.9 * IN, ly = 3.55 * IN;
  const step = (x1 - x0) / k;
  s.shape(x0, ly - 0.04 * IN, x1 - x0, 0.08 * IN, { color: t.soft });
  ev.forEach((e, i) => {
    const cx = x0 + step * (i + 0.5), r = 0.22 * IN;
    const up = i % 2 === 0;
    s.shape(cx - r, ly - r, 2 * r, 2 * r, { geom: "ellipse", color: i % 2 ? t.dark : t.accent, line: "FFFFFF", lineW: 38100 });
    s.line(cx, up ? ly - 1.15 * IN : ly + r, cx, up ? ly - r : ly + 1.15 * IN, t.soft, 19050);
    const bw = step - 0.15 * IN;
    s.text(cx - bw / 2, up ? 1.75 * IN : ly + 1.2 * IN, bw, 0.6 * IN, [{ t: e.year, sz: 2800, b: true, color: i % 2 ? t.dark : t.accent, align: "ctr" }], { anchor: up ? "b" : "t" });
    s.text(cx - bw / 2, up ? ly + 0.4 * IN : ly + 1.8 * IN, bw, 1.4 * IN, [{ t: e.text, sz: k > 4 ? 1700 : 1900, color: t.text, align: "ctr" }]);
  });
  return s;
}

function statsSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const st = (d.stats || []).slice(0, 4), k = Math.max(st.length, 1);
  const gap = 0.35 * IN, x0 = 0.8 * IN, cw = (W - 2 * x0 - gap * (k - 1)) / k, y = 2.1 * IN, ch = 3.9 * IN;
  st.forEach((x, i) => {
    const cx = x0 + i * (cw + gap), dark = i % 2 === 0;
    s.shape(cx, y, cw, ch, { geom: "roundRect", color: dark ? t.dark : "FFFFFF", line: dark ? null : t.soft, adj: '<a:gd name="adj" fmla="val 6000"/>' });
    s.shape(cx + cw * 0.3, y + 0.45 * IN, cw * 0.4, 0.07 * IN, { color: t.accent });
    s.text(cx + 0.1 * IN, y + 0.75 * IN, cw - 0.2 * IN, 1.5 * IN, [{ t: x.value, sz: k > 3 ? 4000 : 4800, b: true, color: dark ? "FFFFFF" : t.dark, align: "ctr", font: "Georgia" }], { anchor: "ctr" });
    s.text(cx + 0.15 * IN, y + 2.3 * IN, cw - 0.3 * IN, 1.4 * IN, [{ t: x.label, sz: 2000, color: dark ? t.sub : t.muted, align: "ctr" }]);
  });
  return s;
}

function chartSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const items = (d.items || []).filter(i => isFinite(Number(i.value))).slice(0, 7);
  if (!items.length) return imageSlide(t, { title: d.title, bullets: d.bullets || [] }, n, total);
  const max = Math.max(...items.map(i => Number(i.value)), 1);
  const x0 = 1.0 * IN, x1 = W - 1.0 * IN, base = 6.05 * IN, top = 2.25 * IN;
  const slot = (x1 - x0) / items.length, bw = Math.min(slot * 0.58, 1.6 * IN);
  for (let g = 1; g <= 3; g++) s.line(x0, base - (base - top) * g / 3, x1, base - (base - top) * g / 3, t.soft, 9525);
  s.line(x0, base, x1, base, t.muted, 19050);
  if (d.unit) s.text(x0, 1.6 * IN, 5 * IN, 0.45 * IN, [{ t: d.unit, sz: 1400, i: true, color: t.muted }]);
  items.forEach((it, i) => {
    const v = Number(it.value), h = Math.max((base - top) * v / max, 0.05 * IN);
    const cx = x0 + slot * (i + 0.5);
    s.shape(cx - bw / 2, base - h, bw, h, { color: v === max ? t.accent : t.dark });
    s.text(cx - slot / 2, base - h - 0.5 * IN, slot, 0.45 * IN, [{ t: v.toLocaleString("en-US").replace(/,/g, " "), sz: 2000, b: true, color: t.text, align: "ctr" }], { anchor: "b" });
    s.text(cx - slot / 2, base + 0.08 * IN, slot, 0.65 * IN, [{ t: it.label, sz: items.length > 5 ? 1400 : 1700, color: t.text, align: "ctr" }]);
  });
  return s;
}

function comparisonSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const cols = [d.left || {}, d.right || {}], gap = 0.5 * IN, x0 = 0.8 * IN, cw = (W - 2 * x0 - gap) / 2;
  cols.forEach((c, i) => {
    const cx = x0 + i * (cw + gap), col = i ? t.accent : t.dark;
    s.shape(cx, 1.8 * IN, cw, 4.7 * IN, { geom: "roundRect", color: "FFFFFF", line: t.soft, adj: '<a:gd name="adj" fmla="val 4000"/>' });
    s.shape(cx, 1.8 * IN, cw, 0.85 * IN, { geom: "round2SameRect", color: col, adj: '<a:gd name="adj1" fmla="val 30000"/><a:gd name="adj2" fmla="val 0"/>' });
    s.text(cx + 0.2 * IN, 1.8 * IN, cw - 0.4 * IN, 0.85 * IN, [{ t: c.title || "", sz: 2200, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr" });
    s.text(cx + 0.3 * IN, 2.8 * IN, cw - 0.6 * IN, 3.6 * IN, (c.bullets || []).slice(0, 4).map(b => ({ t: b, sz: 2000, color: t.text, bullet: col, space: 1400 })));
  });
  s.shape(W / 2 - 0.35 * IN, 3.8 * IN, 0.7 * IN, 0.7 * IN, { geom: "ellipse", color: t.light, line: t.soft, lineW: 19050 });
  s.text(W / 2 - 0.35 * IN, 3.8 * IN, 0.7 * IN, 0.7 * IN, [{ t: "VS", sz: 1600, b: true, color: t.muted, align: "ctr" }], { anchor: "ctr", inset: 0 });
  return s;
}

function quoteSlide(t, d, n, total) {
  const s = new Slide(t.dark);
  let tx = 1.2 * IN, tw = W - 2.4 * IN;
  if (d._img) {
    s.image(d._img, 0, 0, W * 0.36, H);
    s.shape(W * 0.36, 0, 0.1 * IN, H, { color: t.accent });
    tx = W * 0.36 + 0.9 * IN; tw = W - tx - 0.9 * IN;
  }
  s.text(tx - 0.1 * IN, 0.7 * IN, 2 * IN, 1.6 * IN, [{ t: "“", sz: 12000, b: true, color: t.accent, font: "Georgia" }]);
  s.text(tx, 2.2 * IN, tw, 3 * IN, [{ t: d.quote || d.title, sz: (d.quote || "").length > 160 ? 2400 : 2800, i: true, color: "FFFFFF", font: "Georgia" }], { anchor: "ctr" });
  s.shape(tx, 5.45 * IN, 0.8 * IN, 0.06 * IN, { color: t.accent });
  s.text(tx, 5.6 * IN, tw, 0.6 * IN, [{ t: d.author || "", sz: 2000, b: true, color: t.sub }]);
  s.text(W - 1.9 * IN, H - 0.55 * IN, 1.5 * IN, 0.4 * IN, [{ t: `${n} / ${total}`, sz: 1100, color: t.sub, align: "r" }], { anchor: "ctr" });
  return s;
}

function endSlide(t, d) {
  const s = new Slide(t.dark);
  if (d._img) { s.image(d._img, 0, 0, W, H); s.shape(0, 0, W, H, { color: t.dark, alpha: 82 }); }
  s.shape(W / 2 - 0.6 * IN, 2.55 * IN, 1.2 * IN, 0.07 * IN, { color: t.accent });
  s.text(0.9 * IN, 2.8 * IN, W - 1.8 * IN, 1.3 * IN, [{ t: "E’tiboringiz uchun rahmat!", sz: 4400, b: true, color: "FFFFFF", align: "ctr", font: "Georgia" }], { anchor: "ctr" });
  s.text(0.9 * IN, 4.1 * IN, W - 1.8 * IN, 0.7 * IN, [{ t: d.title, sz: 2000, color: t.sub, align: "ctr" }]);
  return s;
}


function arrow(s, x, y, w, h, color, geom = "rightArrow") {
  s.shape(x, y, w, h, { geom, color, adj: '<a:gd name="adj1" fmla="val 50000"/><a:gd name="adj2" fmla="val 60000"/>' });
}

function processSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const st = (d.steps || []).slice(0, 5), k = Math.max(st.length, 1);
  const x0 = 0.7 * IN, gap = 0.12 * IN, cw = (W - 2 * x0 - gap * (k - 1)) / k, y = 1.95 * IN, ch = 1.15 * IN;
  st.forEach((x, i) => {
    const cx = x0 + i * (cw + gap), col = i % 2 ? t.accent : t.dark;
    s.shape(cx, y, cw, ch, { geom: i === 0 ? "homePlate" : "chevron", color: col, adj: '<a:gd name="adj" fmla="val 30000"/>' });
    s.text(cx + (i === 0 ? 0.15 : 0.45) * IN, y, cw - 0.75 * IN, ch, [{ t: x.name || "", sz: k > 4 ? 1600 : 1800, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
    const r = 0.32 * IN;
    s.shape(cx + cw / 2 - r, y + ch + 0.3 * IN, 2 * r, 2 * r, { geom: "ellipse", color: "FFFFFF", line: col, lineW: 28575 });
    s.text(cx + cw / 2 - r, y + ch + 0.3 * IN, 2 * r, 2 * r, [{ t: String(i + 1), sz: 1800, b: true, color: col, align: "ctr" }], { anchor: "ctr", inset: 0 });
    s.text(cx + 0.05 * IN, y + ch + 1.05 * IN, cw - 0.1 * IN, 2.6 * IN, [{ t: x.text || "", sz: k > 4 ? 1500 : 1700, color: t.text, align: "ctr" }]);
  });
  return s;
}

function causeEffectSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const colW = 3.75 * IN, top = 1.95 * IN, bottom = 6.6 * IN;
  const lists = [[d.causes || [], 0.6 * IN, "SABABLAR", t.dark], [d.effects || [], W - 0.6 * IN - colW, "OQIBATLAR", t.accent]];
  for (const [items, x, label, col] of lists) {
    s.text(x, top - 0.1 * IN, colW, 0.45 * IN, [{ t: label, sz: 1500, b: true, color: col, align: "ctr" }], { anchor: "ctr" });
    const it = items.slice(0, 3), k = Math.max(it.length, 1), gap = 0.18 * IN;
    const bh = (bottom - (top + 0.5 * IN) - gap * (k - 1)) / k;
    it.forEach((c, i) => {
      const by = top + 0.5 * IN + i * (bh + gap);
      s.shape(x, by, colW, bh, { geom: "roundRect", color: "FFFFFF", line: col, lineW: 19050, adj: '<a:gd name="adj" fmla="val 10000"/>' });
      s.shape(x, by, 0.1 * IN, bh, { color: col });
      s.text(x + 0.2 * IN, by, colW - 0.3 * IN, bh, [{ t: c, sz: 1600, color: t.text }], { anchor: "ctr" });
    });
  }
  const cw = 3.0 * IN, cx = W / 2 - cw / 2, cy = 3.0 * IN, ch = 2.5 * IN;
  s.shape(cx, cy, cw, ch, { geom: "ellipse", color: t.dark, line: t.accent, lineW: 50800 });
  s.text(cx + 0.25 * IN, cy, cw - 0.5 * IN, ch, [{ t: d.event || d.title, sz: 2000, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
  arrow(s, 0.6 * IN + colW + 0.12 * IN, cy + ch / 2 - 0.3 * IN, cx - (0.6 * IN + colW) - 0.24 * IN, 0.6 * IN, t.dark);
  arrow(s, cx + cw + 0.12 * IN, cy + ch / 2 - 0.3 * IN, (W - 0.6 * IN - colW) - (cx + cw) - 0.24 * IN, 0.6 * IN, t.accent);
  return s;
}

function structureSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const ch = (d.children || []).slice(0, 5), k = Math.max(ch.length, 1);
  const rw = 4.2 * IN, rh = 0.85 * IN, ry = 1.7 * IN;
  s.shape(W / 2 - rw / 2, ry, rw, rh, { geom: "roundRect", color: t.dark, adj: '<a:gd name="adj" fmla="val 20000"/>' });
  s.text(W / 2 - rw / 2, ry, rw, rh, [{ t: d.root || d.title, sz: 2200, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr" });
  const x0 = 0.6 * IN, gap = 0.25 * IN, cw = (W - 2 * x0 - gap * (k - 1)) / k, busY = ry + rh + 0.35 * IN, cy = busY + 0.35 * IN;
  s.line(W / 2, ry + rh, W / 2, busY, t.muted, 19050);
  if (k > 1) s.line(x0 + cw / 2, busY, x0 + (k - 1) * (cw + gap) + cw / 2, busY, t.muted, 19050);
  ch.forEach((c, i) => {
    const cx = x0 + i * (cw + gap);
    s.line(cx + cw / 2, busY, cx + cw / 2, cy, t.muted, 19050);
    s.shape(cx, cy, cw, 0.75 * IN, { geom: "round2SameRect", color: t.accent, adj: '<a:gd name="adj1" fmla="val 25000"/><a:gd name="adj2" fmla="val 0"/>' });
    s.text(cx + 0.05 * IN, cy, cw - 0.1 * IN, 0.75 * IN, [{ t: c.name || "", sz: k > 4 ? 1500 : 1700, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 45720 });
    const bh = Math.min(2.6 * IN, 6.65 * IN - cy - 0.75 * IN);
    s.shape(cx, cy + 0.75 * IN, cw, bh, { color: "FFFFFF", line: t.soft });
    s.text(cx + 0.08 * IN, cy + 0.8 * IN, cw - 0.16 * IN, bh - 0.1 * IN, [{ t: c.text || "", sz: k > 4 ? 1500 : 1700, color: t.text, align: "ctr" }]);
  });
  return s;
}

const LAYOUTS = { process: processSlide, cause_effect: causeEffectSlide, structure: structureSlide,  image: imageSlide, timeline: timelineSlide, stats: statsSlide, chart: chartSlide, comparison: comparisonSlide, quote: quoteSlide };

// ---------------- PPTX paketi ----------------
const THEME_XML = HDR + `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Bot"><a:themeElements><a:clrScheme name="Bot"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F3A5F"/></a:dk2><a:lt2><a:srgbClr val="EEECE1"/></a:lt2><a:accent1><a:srgbClr val="1F3A5F"/></a:accent1><a:accent2><a:srgbClr val="C9A227"/></a:accent2><a:accent3><a:srgbClr val="0F4C5C"/></a:accent3><a:accent4><a:srgbClr val="6B1D1D"/></a:accent4><a:accent5><a:srgbClr val="5B6472"/></a:accent5><a:accent6><a:srgbClr val="F59E0B"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Bot"><a:majorFont><a:latin typeface="Georgia"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Bot"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
const REL_NS = `xmlns="http://schemas.openxmlformats.org/package/2006/relationships"`;
const RT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

async function buildPptx(data, themeIdx = 0) {
  const t = THEMES[themeIdx % THEMES.length];
  const total = data.slides.length;
  const slides = [titleSlide(t, data)];
  data.slides.forEach((d, i) => {
    const fn = LAYOUTS[d.layout] || imageSlide;
    let sl;
    try { sl = fn(t, d, i + 1, total); } catch { sl = imageSlide(t, { title: d.title, bullets: d.bullets || [] }, i + 1, total); }
    slides.push(sl);
  });
  slides.push(endSlide(t, data));

  const files = {};
  const media = new Map();
  slides.forEach((s, i) => {
    let rels = `<Relationship Id="rId1" Type="${RT}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`;
    for (const im of s.images) {
      if (!media.has(im.img)) { const nm = `image${media.size + 1}.${im.img.ext === "png" ? "png" : "jpeg"}`; media.set(im.img, nm); files[`ppt/media/${nm}`] = im.img.bytes; }
      rels += `<Relationship Id="${im.rid}" Type="${RT}/image" Target="../media/${media.get(im.img)}"/>`;
    }
    files[`ppt/slides/slide${i + 1}.xml`] = s.xml();
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = HDR + `<Relationships ${REL_NS}>${rels}</Relationships>`;
  });

  files["[Content_Types].xml"] = HDR + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
    slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("") +
    `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;
  files["_rels/.rels"] = HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${RT}/extended-properties" Target="docProps/app.xml"/></Relationships>`;
  files["docProps/core.xml"] = HDR + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(data.title)}</dc:title><dc:creator>Prezentatsiya bot</dc:creator></cp:coreProperties>`;
  files["docProps/app.xml"] = HDR + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Prezentatsiya bot</Application><Slides>${slides.length}</Slides></Properties>`;
  files["ppt/presentation.xml"] = HDR + `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>` +
    slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join("") +
    `</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
  files["ppt/_rels/presentation.xml.rels"] = HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="${RT}/theme" Target="theme/theme1.xml"/>` +
    slides.map((_, i) => `<Relationship Id="rId${i + 3}" Type="${RT}/slide" Target="slides/slide${i + 1}.xml"/>`).join("") + `</Relationships>`;
  files["ppt/slideMasters/slideMaster1.xml"] = HDR + `<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${GRP}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
  files["ppt/slideMasters/_rels/slideMaster1.xml.rels"] = HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${RT}/theme" Target="../theme/theme1.xml"/></Relationships>`;
  files["ppt/slideLayouts/slideLayout1.xml"] = HDR + `<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${GRP}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  files["ppt/slideLayouts/_rels/slideLayout1.xml.rels"] = HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`;
  files["ppt/theme/theme1.xml"] = THEME_XML;
  return zip(files);
}

// ---------------- ZIP (tezkor, ichki gzip orqali siqiladi) ----------------
async function gzipParts(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
  const gz = new Uint8Array(await new Response(stream).arrayBuffer());
  const dv = new DataView(gz.buffer, gz.byteOffset, gz.byteLength);
  const crc = dv.getUint32(gz.length - 8, true);
  return { data: gz.subarray(10, gz.length - 8), crc };
}

async function zip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const entries = await Promise.all(Object.entries(files).map(async ([name, content]) => {
    const raw = typeof content === "string" ? enc.encode(content) : content;
    const { data, crc } = await gzipParts(raw);
    return { nb: enc.encode(name), raw, data, crc };
  }));
  for (const { nb, raw, data, crc } of entries) {
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 8, true);
    lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, raw.length, true);
    lh.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(lh.buffer), nb, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 8, true);
    ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, raw.length, true);
    ch.setUint16(28, nb.length, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), nb);
    offset += 30 + nb.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22)), n = entries.length;
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, n, true); end.setUint16(10, n, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let p = 0; for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}

// ---------------- Baza (D1) ----------------
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT, username TEXT, joined TEXT,
     day TEXT, used_today INTEGER DEFAULT 0, credits INTEGER DEFAULT 0, total INTEGER DEFAULT 0,
     busy_until INTEGER DEFAULT 0, blocked INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS logs (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, topic TEXT,
     slides INTEGER, ok INTEGER, created TEXT)`,
  `CREATE TABLE IF NOT EXISTS sources (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, file_id TEXT,
     mime TEXT, name TEXT, size INTEGER, group_id TEXT, created INTEGER)`,
];
// Eski versiyadan qolgan jadvallarda yetishmayotgan ustunlar avtomatik qo'shiladi
const COLUMNS = {
  users: { name: "TEXT", username: "TEXT", joined: "TEXT", day: "TEXT", used_today: "INTEGER DEFAULT 0",
    credits: "INTEGER DEFAULT 0", total: "INTEGER DEFAULT 0", busy_until: "INTEGER DEFAULT 0", blocked: "INTEGER DEFAULT 0" },
  logs: { user_id: "INTEGER", topic: "TEXT", slides: "INTEGER", ok: "INTEGER", created: "TEXT", err: "TEXT" },
  sources: { user_id: "INTEGER", file_id: "TEXT", mime: "TEXT", name: "TEXT", size: "INTEGER", group_id: "TEXT", created: "INTEGER" },
};
let schemaReady = false;
async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.batch(SCHEMA.map(q => env.DB.prepare(q)));
  for (const [table, cols] of Object.entries(COLUMNS)) {
    const have = new Set((await env.DB.prepare(`PRAGMA table_info(${table})`).all()).results.map(c => c.name));
    for (const [col, type] of Object.entries(cols))
      if (!have.has(col)) await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`).run();
  }
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS logs_created ON logs(created)").run();
  schemaReady = true;
}

const nowLocal = () => new Date(Date.now() + 5 * 3600e3).toISOString().replace("T", " ").slice(0, 16); // Toshkent vaqti
const today = () => nowLocal().slice(0, 10);
const num = (v, d) => (v != null && v !== "" && !isNaN(Number(v)) ? Number(v) : d);

async function getUser(env, from) {
  let u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(from.id).first();
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 80);
  if (!u) {
    await env.DB.prepare("INSERT INTO users (id, name, username, joined, day) VALUES (?, ?, ?, ?, ?)")
      .bind(from.id, name, from.username || null, nowLocal(), today()).run();
    u = { id: from.id, name, day: today(), used_today: 0, credits: 0, total: 0, busy_until: 0, blocked: 0, _new: true };
  } else if (u.day !== today()) {
    await env.DB.prepare("UPDATE users SET day = ?, used_today = 0, name = ?, username = ? WHERE id = ?")
      .bind(today(), name, from.username || null, from.id).run();
    u.day = today(); u.used_today = 0;
  }
  return u;
}

function quota(env, u) {
  const free = Math.max(0, num(env.DAILY_FREE, 3) - u.used_today);
  return { free, credits: u.credits, total: free + u.credits };
}

async function lockUser(env, id) {
  const now = Date.now();
  const r = await env.DB.prepare("UPDATE users SET busy_until = ? WHERE id = ? AND busy_until < ?").bind(now + 120000, id, now).run();
  return r.meta.changes === 1;
}
const unlockUser = (env, id) => env.DB.prepare("UPDATE users SET busy_until = 0 WHERE id = ?").bind(id).run();

async function spend(env, u, topic, slides) {
  const useFree = quota(env, u).free > 0;
  await env.DB.batch([
    useFree
      ? env.DB.prepare("UPDATE users SET used_today = used_today + 1, total = total + 1 WHERE id = ?").bind(u.id)
      : env.DB.prepare("UPDATE users SET credits = MAX(credits - 1, 0), total = total + 1 WHERE id = ?").bind(u.id),
    env.DB.prepare("INSERT INTO logs (user_id, topic, slides, ok, created) VALUES (?, ?, ?, 1, ?)").bind(u.id, topic, slides, nowLocal()),
  ]);
}

const countToday = async env =>
  (await env.DB.prepare("SELECT COUNT(*) AS c FROM logs WHERE ok = 1 AND created >= ?").bind(today()).first()).c;

// ---------------- Matnlar ----------------
const KEYBOARD = { keyboard: [[{ text: "📊 Limitim" }, { text: "ℹ️ Yordam" }], [{ text: "💬 Aloqa" }, { text: "📜 Qoidalar" }]], resize_keyboard: true };

const help = env =>
`👋 Assalomu alaykum! Men rasmli va grafikli prezentatsiya yasovchi botman.

📝 Mavzuni yozing, masalan:
Amir Temur davlati

🔢 Slaydlar soni (5–15):
Amir Temur davlati, 10

🎨 Dizayn: oxiriga #1, #2 yoki #3
Buyuk ipak yo'li, 8 #2
(#1 Tarixiy, #2 Zamonaviy, #3 Klassik)

📖 Darslik asosida: PDF, Word (.docx) yoki darslik sahifasining suratini yuboring (3 tagacha), keyin mavzu yoki "tayyor" deb yozing. Bot faqat shu manbadagi ma'lumotlardan foydalanadi.

🖼 Rasmlar, xronologiya, sxema va diagrammalar avtomatik qo'shiladi.
🎁 Har kuni ${num(env.DAILY_FREE, 3)} ta prezentatsiya bepul.`;

const terms = env =>
`📜 Foydalanish qoidalari

1. Bot o'quv prezentatsiyalarini sun'iy intellekt yordamida yaratadi.
2. AI ba'zan xato qilishi mumkin: sanalar, raqamlar va rasmlarni darsdan oldin tekshirib chiqing.
3. Rasmlar Wikipedia/Wikimedia'dan olinadi yoki AI tomonidan chiziladi.
4. Har bir foydalanuvchiga kunlik limit belgilangan. Limit har kuni Toshkent vaqti bilan 00:00 da yangilanadi.
5. Botdan noqonuniy, haqoratli yoki siyosiy tashviqot mazmunidagi materiallar uchun foydalanish taqiqlanadi. Qoidani buzgan foydalanuvchi bloklanadi.
${env.SUPPORT ? `\nSavollar uchun: ${env.SUPPORT}` : ""}`;

// ---------------- Admin ----------------
async function adminCommand(env, chatId, text) {
  const [cmd, a, b] = text.split(/\s+/);
  if (cmd === "/stat") {
    const users = (await env.DB.prepare("SELECT COUNT(*) AS c FROM users").first()).c;
    const newToday = (await env.DB.prepare("SELECT COUNT(*) AS c FROM users WHERE joined >= ?").bind(today()).first()).c;
    const active = (await env.DB.prepare("SELECT COUNT(DISTINCT user_id) AS c FROM logs WHERE created >= ?").bind(today()).first()).c;
    const all = (await env.DB.prepare("SELECT COUNT(*) AS c FROM logs WHERE ok = 1").first()).c;
    const top = await env.DB.prepare("SELECT topic FROM logs WHERE created >= ? ORDER BY id DESC LIMIT 5").bind(today()).all();
    return tg(env, "sendMessage", { chat_id: chatId, text:
`📈 Statistika (${today()})

👥 Jami foydalanuvchilar: ${users}
🆕 Bugun qo'shilganlar: ${newToday}
🟢 Bugun faol: ${active}
📊 Bugungi prezentatsiyalar: ${await countToday(env)} / ${num(env.GLOBAL_DAILY, 300)}
🗂 Jami prezentatsiyalar: ${all}

Oxirgi mavzular:
${top.results.map(r => "• " + r.topic).join("\n") || "—"}` });
  }
  if (cmd === "/add" && a && b) {
    await env.DB.prepare("UPDATE users SET credits = credits + ? WHERE id = ?").bind(Number(b), Number(a)).run();
    const u = await env.DB.prepare("SELECT name, credits FROM users WHERE id = ?").bind(Number(a)).first();
    if (u) await tg(env, "sendMessage", { chat_id: Number(a), text: `🎁 Hisobingizga ${b} ta qo'shimcha prezentatsiya qo'shildi!` });
    return tg(env, "sendMessage", { chat_id: chatId, text: u ? `✅ ${u.name}: balans ${u.credits}` : "❌ Bunday foydalanuvchi topilmadi" });
  }
  if ((cmd === "/block" || cmd === "/unblock") && a) {
    await env.DB.prepare("UPDATE users SET blocked = ? WHERE id = ?").bind(cmd === "/block" ? 1 : 0, Number(a)).run();
    return tg(env, "sendMessage", { chat_id: chatId, text: `✅ ${a} ${cmd === "/block" ? "bloklandi" : "blokdan chiqarildi"}` });
  }
  if (cmd === "/admin") {
    return tg(env, "sendMessage", { chat_id: chatId, text:
`🛠 Admin buyruqlari:
/stat — statistika
/add ID SON — foydalanuvchiga qo'shimcha prezentatsiya berish
/block ID — bloklash
/unblock ID — blokdan chiqarish

Foydalanuvchi o'z ID raqamini 📊 Limitim tugmasi orqali ko'radi va sizga yuboradi.` });
  }
  return null;
}

// ---------------- Kanal obunasi ----------------
async function isSubscribed(env, userId) {
  if (!env.CHANNEL) return true;
  const r = await tg(env, "getChatMember", { chat_id: env.CHANNEL, user_id: userId });
  if (!r.ok) return true; // bot kanalda admin bo'lmasa — tekshiruvni o'tkazib yuboramiz
  return ["creator", "administrator", "member"].includes(r.result.status);
}

// ---------------- Manbalar (fayl, rasm) ----------------
const MAX_SOURCES = 3, MAX_FILE = 15 * 1024 * 1024, SOURCE_TTL = 3600e3;
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const OK_MIME = m => m === "application/pdf" || m === DOCX || m === "text/plain" || /^image\/(jpeg|png|webp|heic|heif)$/.test(m);

function sourceOf(msg) {
  if (msg.photo?.length) {
    const ph = msg.photo[msg.photo.length - 1];
    return { file_id: ph.file_id, mime: "image/jpeg", name: "rasm.jpg", size: ph.file_size || 0 };
  }
  if (msg.document) {
    const d = msg.document; let mime = d.mime_type || "";
    const nm = (d.file_name || "").toLowerCase();
    if (!mime || mime === "application/octet-stream") {
      mime = nm.endsWith(".pdf") ? "application/pdf" : nm.endsWith(".docx") ? DOCX : nm.endsWith(".txt") ? "text/plain" : mime;
    }
    return { file_id: d.file_id, mime, name: d.file_name || "fayl", size: d.file_size || 0 };
  }
  return null;
}

async function pendingSources(env, userId) {
  await env.DB.prepare("DELETE FROM sources WHERE created < ?").bind(Date.now() - SOURCE_TTL).run();
  return (await env.DB.prepare("SELECT * FROM sources WHERE user_id = ? ORDER BY id").bind(userId).all()).results;
}
async function addNote(env, userId, note) {
  await env.DB.prepare("INSERT INTO sources (user_id, file_id, mime, name, size, group_id, created) VALUES (?, NULL, 'note', ?, 0, NULL, ?)")
    .bind(userId, note.slice(0, 300), Date.now()).run();
}
const clearSources = (env, userId) => env.DB.prepare("DELETE FROM sources WHERE user_id = ?").bind(userId).run();

function toB64(bytes) {
  if (bytes.toBase64) return bytes.toBase64();
  let s = ""; const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}

async function inflateRaw(data) {
  const st = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(st).arrayBuffer());
}

// .docx ichidagi matnni ajratib olish
async function docxText(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), dec = new TextDecoder();
  let e = bytes.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("Word fayli buzilgan");
  const n = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen));
    if (name === "word/document.xml") {
      const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
      const raw = bytes.subarray(start, start + csize);
      const xml = dec.decode(method === 0 ? raw : await inflateRaw(raw));
      return xml.replace(/<\/w:p>/g, "\n").replace(/<w:tab\/>/g, "\t").replace(/<w:br\/>/g, "\n").replace(/<[^>]+>/g, "")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
        .replace(/\n{3,}/g, "\n\n").trim();
    }
    p += 46 + nlen + elen + clen;
  }
  throw new Error("Word faylida matn topilmadi");
}

// Katta fayllarni Gemini Files API'ga yuklash (base64'siz, tez)
async function geminiUpload(env, bytes, mime, name, key) {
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
  for (let i = 0; f && f.state === "PROCESSING" && i < 6; i++) {
    await new Promise(r => setTimeout(r, 1500));
    f = await (await fetch(`https://generativelanguage.googleapis.com/v1beta/${f.name}`, { headers: { "x-goog-api-key": key } })).json();
  }
  if (!f?.uri || f.state === "FAILED") throw new Error("AI faylni o'qiy olmadi");
  return { fileData: { mimeType: f.mimeType || mime, fileUri: f.uri } };
}

// Manbalarni Gemini so'roviga tayyorlash
async function buildSourceParts(env, rows) {
  const parts = [];
  let key = null;
  for (const r of rows) {
    const info = await tg(env, "getFile", { file_id: r.file_id });
    if (!info.ok) throw new Error(`"${r.name}" faylini olib bo'lmadi (20 MB dan katta bo'lishi mumkin)`);
    const bytes = new Uint8Array(await (await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${info.result.file_path}`)).arrayBuffer());
    parts.push({ text: `--- MANBA: ${r.name} ---` });
    if (r.mime === DOCX) parts.push({ text: (await docxText(bytes)).slice(0, 80000) });
    else if (r.mime === "text/plain") parts.push({ text: new TextDecoder().decode(bytes).slice(0, 80000) });
    else if (bytes.length < 3 * 1024 * 1024) parts.push({ inlineData: { mimeType: r.mime, data: toB64(bytes) } });
    else { key = key || geminiKeys(env)[0]; parts.push(await geminiUpload(env, bytes, r.mime, r.name, key)); }
  }
  if (key) parts.key = key;
  return parts;
}

// ---------------- Asosiy oqim ----------------
async function handleMessage(env, msg) {
  if (msg.chat.type !== "private") return;
  const chatId = msg.chat.id, from = msg.from;
  await ensureSchema(env);
  const src = sourceOf(msg);
  const text = (msg.text || msg.caption || "").trim();
  if (!text && !src) return tg(env, "sendMessage", { chat_id: chatId, text: "Mavzuni yozing yoki darslik faylini (PDF, Word, rasm) yuboring 🙂" });

  const isAdmin = env.ADMIN_ID && String(from.id) === String(env.ADMIN_ID);
  if (isAdmin && text.startsWith("/")) { const r = await adminCommand(env, chatId, text); if (r) return r; }

  const u = await getUser(env, from);
  if (u.blocked) return tg(env, "sendMessage", { chat_id: chatId, text: "⛔ Siz bloklangansiz." });

  // --- manba qabul qilish ---
  if (src) {
    if (!OK_MIME(src.mime))
      return tg(env, "sendMessage", { chat_id: chatId, text: "❌ Bu turdagi fayl qabul qilinmaydi.\nQabul qilinadi: PDF, Word (.docx), .txt yoki rasm (darslik sahifasining surati)." });
    if (src.size > MAX_FILE)
      return tg(env, "sendMessage", { chat_id: chatId, text: "❌ Fayl juda katta (15 MB gacha). Kerakli paragraf sahifalarini alohida yuboring." });
    const rows = (await pendingSources(env, u.id)).filter(r => r.mime !== "note");
    if (rows.length >= MAX_SOURCES)
      return tg(env, "sendMessage", { chat_id: chatId, text: `⚠️ Bir prezentatsiya uchun ko'pi bilan ${MAX_SOURCES} ta fayl/rasm. Endi mavzu yoki izohni yozing yoki "tayyor" deb yuboring.` });
    await env.DB.prepare("INSERT INTO sources (user_id, file_id, mime, name, size, group_id, created) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(u.id, src.file_id, src.mime, src.name, src.size, msg.media_group_id || null, Date.now()).run();
    // Albomsiz, izohli fayl — darhol yasaymiz
    if (text && !msg.media_group_id) return generate(env, msg, u, text);
    // Albom: izohni saqlab qo'yamiz, faqat birinchi rasmga javob beramiz
    if (msg.media_group_id && text) await addNote(env, u.id, text);
    if (msg.media_group_id && rows.some(r => r.group_id === msg.media_group_id)) return;
    if (msg.media_group_id && text) return tg(env, "sendMessage", { chat_id: chatId, text:
`📎 Rasmlar qabul qilinmoqda. Izohingiz saqlandi: "${text.slice(0, 80)}"

Hamma rasmlar yuklangach, "tayyor" deb yozing.` });
    return tg(env, "sendMessage", { chat_id: chatId, text:
`📎 Manba qabul qilindi (${rows.length + 1}/${MAX_SOURCES}).

Endi mavzu yoki izohni yozing, masalan:
"3-paragraf, 10 slayd #2"
yoki shunchaki "tayyor" deb yuboring — bot mavzuni fayldan o'zi aniqlaydi.

Yana fayl/rasm qo'shishingiz ham mumkin.` });
  }

  if (text === "/start" || text === "ℹ️ Yordam" || text === "/help")
    return tg(env, "sendMessage", { chat_id: chatId, text: help(env), reply_markup: KEYBOARD });
  if (text === "📜 Qoidalar" || text === "/terms")
    return tg(env, "sendMessage", { chat_id: chatId, text: terms(env) });
  if (text === "💬 Aloqa" || text === "/support")
    return tg(env, "sendMessage", { chat_id: chatId, text: env.SUPPORT ? `💬 Savol va takliflar uchun: ${env.SUPPORT}` : "💬 Tez orada aloqa manzili qo'shiladi." });
  if (text === "📊 Limitim" || text === "/balans") {
    const q = quota(env, u);
    return tg(env, "sendMessage", { chat_id: chatId, text:
`📊 Sizning limitingiz

🎁 Bugungi bepul: ${q.free} / ${num(env.DAILY_FREE, 3)}
💎 Qo'shimcha balans: ${q.credits}
🗂 Jami yasaganingiz: ${u.total}

🆔 ID raqamingiz: ${u.id}
Bepul limit har kuni 00:00 da yangilanadi.` });
  }
  if (text === "/bekor") { await clearSources(env, u.id); return tg(env, "sendMessage", { chat_id: chatId, text: "🗑 Yuborilgan manbalar o'chirildi." }); }
  if (text.startsWith("/")) return tg(env, "sendMessage", { chat_id: chatId, text: help(env), reply_markup: KEYBOARD });
  return generate(env, msg, u, text);
}

async function generate(env, msg, u, text) {
  const chatId = msg.chat.id, from = msg.from;
  // --- obuna, limit ---
  if (!(await isSubscribed(env, from.id))) {
    return tg(env, "sendMessage", { chat_id: chatId, text: `📢 Botdan foydalanish uchun kanalimizga obuna bo'ling, so'ng mavzuni qayta yuboring.`,
      reply_markup: { inline_keyboard: [[{ text: "➕ Obuna bo'lish", url: `https://t.me/${env.CHANNEL.replace("@", "")}` }]] } });
  }
  if (quota(env, u).total <= 0)
    return tg(env, "sendMessage", { chat_id: chatId, text: `⏳ Bugungi bepul limitingiz tugadi (${num(env.DAILY_FREE, 3)} ta).\nErtaga yana yasashingiz mumkin 🙂` });
  if ((await countToday(env)) >= num(env.GLOBAL_DAILY, 300))
    return tg(env, "sendMessage", { chat_id: chatId, text: "😔 Bugun bot juda band, kunlik umumiy limit tugadi. Iltimos, ertaga urinib ko'ring." });

  // --- mavzu ---
  let topic = text, count = 8, theme = 0;
  const th = topic.match(/#([1-3])\s*$/);
  if (th) { theme = Number(th[1]) - 1; topic = topic.slice(0, th.index).trim(); }
  const cm = topic.match(/[,;]\s*(\d{1,2})\s*$/);
  if (cm) { count = Math.min(15, Math.max(4, Number(cm[1]))); topic = topic.slice(0, cm.index).trim(); }
  const all = await pendingSources(env, u.id);
  const rows = all.filter(r => r.mime !== "note");
  if (/^(tayyor|boshla|ok|ha)$/i.test(topic)) topic = "";
  const notes = all.filter(r => r.mime === "note").map(r => r.name).join(". ");
  if (notes && rows.length) {
    // albom izohidagi slayd soni va dizaynni ham hisobga olamiz
    let n = notes;
    const nth = n.match(/#([1-3])\s*$/); if (nth && !th) { theme = Number(nth[1]) - 1; n = n.slice(0, nth.index).trim(); }
    const ncm = n.match(/[,;]\s*(\d{1,2})\s*$/); if (ncm && !cm) { count = Math.min(15, Math.max(4, Number(ncm[1]))); n = n.slice(0, ncm.index).trim(); }
    topic = [n, topic].filter(Boolean).join(". ");
  }
  if (!rows.length && topic.length < 3) return tg(env, "sendMessage", { chat_id: chatId, text: "Mavzuni to'liqroq yozing 🙂" });
  topic = topic.slice(0, 300);

  if (!(await lockUser(env, u.id)))
    return tg(env, "sendMessage", { chat_id: chatId, text: "⏳ Oldingi prezentatsiyangiz hali tayyorlanmoqda, biroz kuting." });

  const label = rows.length ? `${rows.length} ta manba asosida` : `"${topic}" bo'yicha`;
  const wait = await tg(env, "sendMessage", { chat_id: chatId, text: `⏳ ${label} ${count} slaydli prezentatsiya tayyorlanmoqda...\n${rows.length ? "📖 Manba o'qilmoqda, " : ""}🖼 rasmlar va sxemalar chizilmoqda, 30-60 soniya kuting.` });
  try {
    await tg(env, "sendChatAction", { chat_id: chatId, action: "upload_document" });
    const parts = rows.length ? await buildSourceParts(env, rows) : [];
    const data = await askAI(env, topic, count, parts);
    if (!topic) topic = data.title || "manba";
    await attachImages(env, data);
    const bytes = await buildPptx(data, theme);
    const safe = (data.title || topic).replace(/[\\/:*?"<>|]/g, "").slice(0, 60) || "prezentatsiya";
    const q = quota(env, u);
    const rest = q.total - 1;
    const left = rest > 0 ? `🎁 Bugun yana ${rest} ta yasay olasiz` : `⏳ Bugungi limitingiz tugadi, ertaga yana yasashingiz mumkin`;
    const res = await sendFile(env, chatId, bytes, `${safe}.pptx`, `✅ ${data.title}\n${data.slides.length + 2} ta slayd · ${THEMES[theme].name} dizayn\n${left}`);
    if (!res.ok) throw new Error(res.description || "Fayl yuborilmadi");
    await spend(env, u, topic, data.slides.length + 2);
    if (all.length) await clearSources(env, u.id);
    if (wait?.result?.message_id) await tg(env, "deleteMessage", { chat_id: chatId, message_id: wait.result.message_id });
  } catch (e) {
    await env.DB.prepare("INSERT INTO logs (user_id, topic, slides, ok, created, err) VALUES (?, ?, 0, 0, ?, ?)").bind(u.id, topic, nowLocal(), String(e?.message || e).slice(0, 500)).run();
    const busy = /high demand|overloaded|quota|exhausted|rate/i.test(String(e?.message));
    const userMsg = busy ? "❌ Sun'iy intellekt hozir juda band.\n" : `❌ Prezentatsiya yasab bo'lmadi.\nSabab: ${String(e?.message || e).slice(0, 300)}\n`;
    await tg(env, "sendMessage", { chat_id: chatId, text: `${userMsg} Limitingiz kamaymadi.\nIltimos, birozdan keyin qayta urinib ko'ring.${rows.length ? "\nManbalarni o'chirish uchun: /bekor" : ""}` });
    if (env.ADMIN_ID) await tg(env, "sendMessage", { chat_id: Number(env.ADMIN_ID), text: `⚠️ Xatolik (${u.id}, "${topic}"):\n${String(e.message).slice(0, 500)}` });
  } finally {
    await unlockUser(env, u.id);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/setup") {
      const problems = [];
      if (!env.BOT_TOKEN) problems.push("BOT_TOKEN secret qo'shilmagan");
      if (!env.GEMINI_KEY) problems.push("GEMINI_KEY secret qo'shilmagan");
      if (!env.DB) problems.push("D1 baza (DB) ulanmagan");
      if (!env.AI) problems.push("Workers AI (AI) ulanmagan — rasm chizish ishlamaydi");
      if (problems.some(p => !p.includes("AI)"))) return new Response("❌ " + problems.join("\n❌ "), { headers: { "content-type": "text/plain; charset=utf-8" } });
      schemaReady = false; await ensureSchema(env);
      const secret = await secretOf(env.BOT_TOKEN);
      const r = await tg(env, "setWebhook", { url: `${url.origin}/webhook`, secret_token: secret, allowed_updates: ["message"], drop_pending_updates: true });
      await tg(env, "setMyCommands", { commands: [
        { command: "start", description: "Boshlash va yo'riqnoma" },
        { command: "balans", description: "Limitim" },
        { command: "terms", description: "Foydalanish qoidalari" },
        { command: "support", description: "Aloqa" },
      ] });
      await tg(env, "setMyDescription", { description: "Mavzuni yozing — bot rasmli, sxemali va grafikli PowerPoint prezentatsiya tayyorlab beradi. O'qituvchilar uchun." });
      const out = (r.ok ? "✅ Bot ulandi! Baza tayyor. Endi Telegramda botga /start yozing." : "❌ " + JSON.stringify(r)) +
        (problems.length ? "\n⚠️ " + problems.join("\n⚠️ ") : "");
      return new Response(out, { headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    if (url.pathname === "/webhook" && request.method === "POST") {
      const secret = await secretOf(env.BOT_TOKEN);
      if (request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== secret) return new Response("forbidden", { status: 403 });
      const update = await request.json();
      if (update.message) {
        try { await handleMessage(env, update.message); } catch (e) {
          console.log("xato", e?.message);
          // xatoni foydalanuvchiga ham ko'rsatamiz — sababini tez topish uchun
          try { await tg(env, "sendMessage", { chat_id: update.message.chat.id, text: "⚠️ Texnik xato: " + String(e?.message || e).slice(0, 300) }); } catch {}
        }
      }
      return new Response("ok");
    }
    return new Response("Prezentatsiya bot ishlayapti ✅", { headers: { "content-type": "text/plain; charset=utf-8" } });
  },
};
