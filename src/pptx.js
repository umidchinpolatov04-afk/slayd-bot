import { BADGE } from "./brand.js";
const BADGE_IMG = { ext: "png", w: BADGE.w, h: BADGE.h, get bytes() { return BADGE.bytes; } };
// PowerPoint (.pptx) yasash: slayd turlari, rasmlar, ma'ruza matni, test slaydlari
import { MODELS3D } from "./models3d.js";
import { OBJECTS } from "./objects.js";
import { esc, HDR, zip, b64ToBytes, toB64 } from "./util.js";

let W = 12192000; const W0 = 12192000, H = 6858000, IN = 914400;

export const THEMES = [
  { name: "Muzey",     dark: "161616", accent: "A07D55", light: "E7E6E3", text: "1A1A1A", muted: "6A6A6A", soft: "D3D2CD", sub: "C9C6BE", style: "museum" },
  { name: "Tarixiy",   dark: "1B2A4E", accent: "B8901F", light: "F3EAD7", text: "2A2119", muted: "6B5E4E", soft: "E6D8B8", sub: "E8D9A8", style: "parchment" },
  { name: "Zamonaviy", dark: "0F4C5C", accent: "F59E0B", light: "F8FAFC", text: "1F2937", muted: "64748B", soft: "DCEFF2", sub: "FDE7B0" },
  { name: "Klassik",   dark: "6B1D1D", accent: "D4A373", light: "FFFBF5", text: "292524", muted: "78716C", soft: "F3E3D3", sub: "FDE7D0" },
  { name: "Tabiat",    dark: "1B4332", accent: "74C69D", light: "F4FAF6", text: "1B2420", muted: "5F6F66", soft: "D8EFE2", sub: "C7EBD6" },
  { name: "Ilmiy",     dark: "2E1A47", accent: "E76F51", light: "F8F6FB", text: "201A2B", muted: "6B6478", soft: "E6DFF0", sub: "F6C9BC" },
  { name: "Okean",     dark: "0B3954", accent: "08A4BD", light: "F3FAFC", text: "102A36", muted: "5A7482", soft: "D3EEF4", sub: "B5E6F0" },
  { name: "Quyosh",    dark: "7C2D12", accent: "F59E0B", light: "FFF9F0", text: "2B1A10", muted: "7A6355", soft: "FBE6CC", sub: "FDE2B0" },
  { name: "Minimal",   dark: "1F2937", accent: "2563EB", light: "FFFFFF", text: "111827", muted: "6B7280", soft: "E5E7EB", sub: "BFDBFE" },
  { name: "DK Ensiklopediya", dark: "111111", accent: "D62828", light: "FFFFFF", text: "222222", muted: "6B6B6B", soft: "E6E6E6", sub: "FAD4D4", style: "dk" },
  { name: "Kinematik", dark: "0A1633", accent: "F2B632", light: "F3F5FA", text: "141B2D", muted: "5B6478", soft: "DCE3F2", sub: "FCE3A6", style: "cinema" },
];
// Kinematik mavzu: to'q ko'k sahna, diagonal yorug' chiziqlar va porlash
const CINE = { bg: "0A1633", bg2: "16306A", ink: "FFFFFF", sub: "C9D5F0", card: "13264D", line: "2C4A86" };
function cineDeco(s, t, glow) {
  s.grad(0, 0, W, H, [[0, CINE.bg2, 100], [55, CINE.bg, 100], [100, "050B1C", 100]], 120);
  [[0.08, 0.9], [0.3, 1.0], [0.52, 0.95], [0.78, 0.85]].forEach(([x, k]) => s.line(W * x, H, W * x + 4.2 * IN * k, 0, "6F8FD8", 6350));
  s.shape(-1.5 * IN, -2.5 * IN, 6 * IN, 6 * IN, { geom: "ellipse", color: "3A64C8", alpha: 10 });
  if (glow) s.shape(glow.x - glow.r, glow.y - glow.r * 0.55, glow.r * 2, glow.r * 1.1, { geom: "ellipse", grad: [[0, "6FA0FF", 22], [100, CINE.bg, 0]], gradAng: 90 });
}
const cineTheme = t => ({ ...t, light: CINE.bg, dark: CINE.ink, text: "E8EEFA", muted: CINE.sub, soft: CINE.line, card: CINE.card, style: "cinema-dark" });
const PALETTE = ["accent", "dark", "muted"];

// ---------------- Rasmlar (Wikipedia / Wikimedia) ----------------
const UA = { "User-Agent": "PrezentatsiyaBot/2.0 (Telegram education bot)" };

async function wikiPages(api) {
  const r = await fetch(api, { headers: UA });
  const d = await r.json();
  return Object.values(d?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
}
const usedImages = new Set(); // bitta prezentatsiyada bir xil rasm takrorlanmasin

// Rasm faqat SHU obyektga tegishli bo'lishi kerak: tasodifiy qidiruv natijasi olinmaydi
const BAD_FILE = /(flag|coat[_ ]of|arms|emblem|logo|icon|symbol|locator|location[_ ]map|signature|seal|commons-|wiki|edit-|disambig|question|portal|stub|ambox|padlock|pog|blank|placeholder|\.svg|\.gif|\.tif)/i;
const STOP = new Set(["the", "of", "and", "in", "on", "a", "an", "de", "la", "al", "el", "von", "van", "der", "battle", "history", "empire", "city"]);
const toks = q => String(q).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w));
// sarlavha so'rovga mosmi: so'rovdagi muhim so'zlarning kamida 2/3 qismi sarlavhada bo'lsin
const titleMatch = (query, title) => { const q = toks(query), tt = toks(title).join(" "); if (!q.length) return false; const hit = q.filter(w => tt.includes(w.slice(0, Math.max(4, w.length - 2)))).length; return hit / q.length >= 0.66; };
async function grabThumb(url, w, h) {
  if (!url || usedImages.has(url)) return null;
  const ir = await fetch(url, { headers: UA }); if (!ir.ok) return null;
  const type = ir.headers.get("content-type") || "", ext = type.includes("png") ? "png" : /jpe?g/.test(type) ? "jpeg" : null; if (!ext) return null;
  const bytes = new Uint8Array(await ir.arrayBuffer()); if (bytes.length > 2_500_000 || bytes.length < 9000) return null;
  usedImages.add(url); return { bytes, ext, w, h, src: "wiki" };
}
// Maqoladagi barcha rasmlar (bayroq, gerb, belgilarsiz)
async function articleImages(title, size) {
  try {
    const r = await fetch(`https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&titles=${encodeURIComponent(title)}&generator=images&gimlimit=40&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=${size}`, { headers: UA });
    const d = await r.json();
    return Object.values(d?.query?.pages || {}).filter(p => !BAD_FILE.test(p.title) && p.imageinfo?.[0] && /jpeg|png/.test(p.imageinfo[0].mime) && p.imageinfo[0].width >= 500 && p.imageinfo[0].height >= 350)
      .map(p => ({ url: p.imageinfo[0].thumburl, w: p.imageinfo[0].thumbwidth, h: p.imageinfo[0].thumbheight, big: p.imageinfo[0].width * p.imageinfo[0].height })).sort((a, b) => b.big - a.big);
  } catch { return []; }
}
async function commonsImages(query, size) {
  try {
    const r = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=8&gsrsearch=${encodeURIComponent(query + " filetype:bitmap")}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=${size}`, { headers: UA });
    const d = await r.json();
    return Object.values(d?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0))
      .filter(p => !BAD_FILE.test(p.title) && titleMatch(query, p.title.replace(/^File:/, "")) && p.imageinfo?.[0] && /jpeg|png/.test(p.imageinfo[0].mime) && p.imageinfo[0].width >= 500)
      .map(p => ({ url: p.imageinfo[0].thumburl, w: p.imageinfo[0].thumbwidth, h: p.imageinfo[0].thumbheight }));
  } catch { return []; }
}
// alts > 0 bo'lsa — shu maqoladan qo'shimcha rasmlar ham (kollaj uchun)
async function findImage(query, big, alts = 0) {
  if (!query) return null;
  const size = big ? 1600 : 1100;
  const base = `https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages&piprop=thumbnail|name&pithumbsize=${size}`;
  try {
    let title = null, cands = [];
    // 1) aniq maqola (yo'naltirishlar bilan)
    const exact = (await wikiPages(`${base}&redirects=1&titles=${encodeURIComponent(query)}`)).find(p => !p.missing && p.pageid);
    if (exact) title = exact.title;
    else { // 2) qidiruv — faqat sarlavhasi so'rovga mos maqola
      const found = (await wikiPages(`${base}&generator=search&gsrlimit=5&gsrsearch=${encodeURIComponent(query)}`)).find(p => titleMatch(query, p.title));
      if (found) title = found.title, cands.push(...(found.thumbnail && !BAD_FILE.test(found.pageimage || "") ? [{ url: found.thumbnail.source, w: found.thumbnail.width, h: found.thumbnail.height }] : []));
    }
    if (exact?.thumbnail && !BAD_FILE.test(exact.pageimage || "") && /\.(jpe?g|png)$/i.test(exact.thumbnail.source.split("?")[0])) cands.push({ url: exact.thumbnail.source, w: exact.thumbnail.width, h: exact.thumbnail.height });
    if (title) cands.push(...await articleImages(title, size));
    if (!cands.filter(c => !usedImages.has(c.url)).length) cands.push(...await commonsImages(query, size)); // 3) Commons — nomi mos fayllar
    let main = null; const extra = [];
    for (const c of cands) {
      if (usedImages.has(c.url) || (c.w || 0) < 300 || (c.h || 0) < 220) continue;
      const img = await grabThumb(c.url, c.w, c.h); if (!img) continue;
      if (!main) { main = img; if (!alts) break; } else { extra.push(img); if (extra.length >= alts) break; }
    }
    if (main && extra.length) main.alts = extra;
    return main;
  } catch (e) { /* topilmasa — AI chizadi */ }
  return null;
}

// AI rasm chizadi (Cloudflare Workers AI): avval FLUX.2 [klein], xato bo'lsa FLUX.1 schnell
// AI tushuntiruvchi chizma — Gemini rasm modeli ("Nano Banana")
const IMG_MODELS = env => (env.IMAGE_MODELS || "gemini-nano-banana-2.1,gemini-3.1-flash-image,gemini-2.5-flash-image").split(",").map(x => x.trim()).filter(Boolean);
// Bepul yo'l: Cloudflare Workers AI FLUX.2 [klein] — yozuvsiz tushuntiruvchi 3D chizma (kuniga ~90 ta bepul)
async function fluxExplain(env, sl, data) {
  if (!env.AI) return null;
  const ch = sl.chizma || {}, what = ch.tasvir || `${sl.title}: ${(sl.bullets || []).slice(0, 3).join("; ")}`;
  const prompt = `Educational explainer illustration for a school lesson about ${data.title}. Scene: ${what}. Style: clean modern 3D render, glossy friendly objects, soft studio lighting, light warm pastel background, clear composition that explains the idea visually (arrows, steps, parts), isometric diagram feel${data.visual_style ? `, ${data.visual_style}` : ""}. No text, no letters, no numbers, no captions, no watermark.`;
  try {
    const form = new FormData(); form.append("prompt", prompt); form.append("width", "1024"); form.append("height", "768");
    const fr = new Response(form);
    const out = await env.AI.run("@cf/black-forest-labs/flux-2-klein-4b", { multipart: { body: fr.body, contentType: fr.headers.get("content-type") } });
    if (out?.image) { const bytes = b64ToBytes(out.image); await noteModel(env, "cf:flux-2-klein-4b"); return { bytes, ext: bytes[0] === 0x89 ? "png" : "jpeg", w: 1024, h: 768, src: "drawn" }; }
  } catch (e) { console.log("fluxExplain", e?.message); }
  return null;
}
// ILLUS_ENGINE: "flux" (standart, bepul) yoki "gemini" (yorliqli, pullik kalit kerak; bo'lmasa FLUX'ga o'tadi)
async function explainImage(env, sl, data, lang) {
  if ((env.ILLUS_ENGINE || "flux") !== "gemini") return fluxExplain(env, sl, data);
  return (await geminiExplain(env, sl, data, lang)) || fluxExplain(env, sl, data);
}
async function geminiExplain(env, sl, data, lang) {
  const keys = geminiKeys(env); if (!keys.length) return null;
  const ch = sl.chizma || {}, labels = (Array.isArray(ch.yozuvlar) ? ch.yozuvlar : []).map(String).filter(x => x && x.length <= 40).slice(0, 5);
  const what = ch.tasvir || `Explain visually: ${sl.title}. Key ideas: ${(sl.bullets || []).slice(0, 4).join("; ")}`;
  const prompt = `Educational explainer illustration for a school lesson slide, modern explainer slide visual.
Lesson topic: ${data.title}. Slide: ${sl.title}.
What to draw: ${what}
Style: clean light warm background, friendly glossy 3D-style objects and icons, soft shadows, clear visual diagram with arrows / steps / comparison where it fits, consistent pastel color palette, landscape 4:3, generous margins.
${labels.length ? `Text: ONLY these short labels, written EXACTLY character by character as given (${lang === "ru" ? "Russian" : lang === "en" ? "English" : "Uzbek"}): ${labels.map(l => `"${l}"`).join(", ")}. No other words, no title, no paragraphs.` : "No text, no letters, no labels."}${data.visual_style ? `
Art direction: ${data.visual_style}` : ""}`;
  for (const model of IMG_MODELS(env)) for (const key of keys.slice(0, 2)) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "4:3" } } }) });
      if (r.status === 404 || r.status === 400) break; // bu model yo'q — keyingisi
      if (!r.ok) continue;
      const j = await r.json(), part = (j.candidates?.[0]?.content?.parts || []).find(p => p.inlineData?.data || p.inline_data?.data);
      const inl = part?.inlineData || part?.inline_data; if (!inl) continue;
      const bytes = b64ToBytes(inl.data), sz = imgSize(bytes);
      await noteModel(env, model);
      return { bytes, ext: bytes[0] === 0x89 ? "png" : "jpeg", w: sz.w || 1200, h: sz.h || 900, src: "drawn" };
    } catch (e) { console.log("explainImage", model, e?.message); }
  }
  return null;
}

// Fotobanklar: Pexels va Unsplash (kalitlar faqat Cloudflare Secrets'da: PEXELS_KEY, UNSPLASH_KEY)
const credits = new Set();
async function stockPhoto(env, query, big) {
  if (!query || (!env?.PEXELS_KEY && !env?.UNSPLASH_KEY)) return null;
  const grab = async (url, credit, w, h) => {
    if (!url || usedImages.has(url)) return null;
    const ir = await fetch(url); if (!ir.ok) return null;
    const type = ir.headers.get("content-type") || "", ext = type.includes("png") ? "png" : /jpe?g/.test(type) ? "jpeg" : null; if (!ext) return null;
    const bytes = new Uint8Array(await ir.arrayBuffer()); if (bytes.length > 2_500_000) return null;
    usedImages.add(url); credits.add(credit); return { bytes, ext, w, h, src: "stock" };
  };
  const q = encodeURIComponent(String(query).slice(0, 80));
  if (env.UNSPLASH_KEY) try {
    const r = await (await fetch(`https://api.unsplash.com/search/photos?query=${q}&per_page=6&orientation=landscape&content_filter=high`, { headers: { Authorization: `Client-ID ${env.UNSPLASH_KEY}`, "Accept-Version": "v1" } })).json();
    for (const ph of r?.results || []) {
      const W0 = big ? 1600 : 1100, url = `${ph.urls?.raw}&w=${W0}&q=80&fm=jpg&fit=max`;
      const img = await grab(ph.urls?.raw ? url : null, `${ph.user?.name || "Unsplash"} / Unsplash`, W0, Math.round(W0 * ph.height / ph.width));
      if (img) { if (ph.links?.download_location) fetch(`${ph.links.download_location}&client_id=${env.UNSPLASH_KEY}`).catch(() => {}); return img; }
    }
  } catch (e) { console.log("unsplash", e?.message); }
  if (env.PEXELS_KEY) try {
    const r = await (await fetch(`https://api.pexels.com/v1/search?query=${q}&per_page=6&orientation=landscape`, { headers: { Authorization: env.PEXELS_KEY } })).json();
    for (const ph of r?.photos || []) {
      const url = big ? ph.src?.large2x : ph.src?.large, W0 = big ? 1880 : 940;
      const img = await grab(url, `${ph.photographer || "Pexels"} / Pexels`, W0, Math.round(W0 * ph.height / ph.width));
      if (img) return img;
    }
  } catch (e) { console.log("pexels", e?.message); }
  return null;
}
async function drawImage(env, prompt, big) {
  if (!env.AI || !prompt) return null;
  const full = prompt + ", high detail, professional composition, no text, no letters, no captions, no watermark";
  const [w, h] = big ? [1280, 720] : [1024, 768];
  const pack = (b64, w, h) => { const bytes = b64ToBytes(b64); return { bytes, ext: bytes[0] === 0x89 ? "png" : "jpeg", w, h, src: "ai" }; };
  try {
    const form = new FormData();
    form.append("prompt", full);
    form.append("width", String(w));
    form.append("height", String(h));
    const fr = new Response(form);
    const out = await env.AI.run("@cf/black-forest-labs/flux-2-klein-4b", {
      multipart: { body: fr.body, contentType: fr.headers.get("content-type") },
    });
    if (out?.image) return pack(out.image, w, h);
  } catch (e) { /* keyingi modelga o'tamiz */ }
  try {
    const out = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", { prompt: full, steps: 6 });
    if (out?.image) return pack(out.image, 1024, 1024);
  } catch (e) { }
  return null;
}

export async function getImage(env, query, prompt, style, big) {
  const p = prompt ? `${prompt}${style ? `, ${style}` : ""}` : null;
  return (await findImage(query, big)) || (await drawImage(env, p, big));
}

import { chartXml, chartXlsx } from "./pptchart.js";
import { ICON3D, EMOJI3D } from "./icons3d.js";
import { loadCustomIcons } from "./iconbase.js";
import { loadBg, pickFan, NEAR } from "./bgbase.js";
import { explainById, explainFor } from "./explain.js";
import { geoMapSvg, hasGeo, regionsSvg } from "./geomap.js";
import { pdfImages, docxRead, imgSize } from "./docread.js";
import { cleanDeep } from "./clean.js";
import { geminiKeys, noteModel } from "./ai.js";
import { tg, DOCX_MIME } from "./tg.js";
import { personCardSvg, factCardsSvg } from "./cards.js";
import { methodVisualSvg, iconBadgeSvg, ICON_NAMES, treeSvg, pictoSvg, mapSvg, factsSvg, illusSvg, guessIllus } from "./visuals.js";
import { svgPng } from "./render.js";
const IMAGE_LAYOUTS = new Set(["image", "quote", "hero", "story"]);
// Matnli/sxemali slaydlar: rasm o'ng tomonga qo'yiladi, mazmun chap tomonga torayadi (birorta slayd rasmsiz qolmasin)
const SIDE_LAYOUTS = new Set(["definition", "numbered", "proscons", "comparison", "stats", "kpi", "process", "stairs", "tiles", "milestones", "cases", "formula", "agenda", "closing", "question", "percents", "ranking", "wordcloud", "hexagons", "arrows", "before_after", "rings", "structure"]);
const RELIG = /payg.ambar|rasululloh|muhammad \(s|s\.a\.v|alayhissalom|sahoba|imom (al-)?buxoriy|imom buxoriy|termiziy|moturidiy|naqshband|marg.inoniy|avliyo|prophet|messenger of god|companion of the prophet|al-bukhari|tirmidhi|maturidi|пророк/i;
const SIDE_K = 0.63, SIDE_DENSE = new Set(["stairs", "cases", "process", "structure", "milestones", "tiles", "hexagons", "arrows", "comparison", "proscons"]);
const sideK = l => SIDE_DENSE.has(l) ? 0.75 : SIDE_K;
// Darslik (D1 dagi PDF) — tanlangan mavzu betlaridagi rasmlar
async function bookImages(env, spec) {
  const out = [];
  for (const part of String(spec || "").split(";").slice(0, 3)) {
    const m = part.match(/^(\d+):(\d+)-(\d+)$/); if (!m || out.length >= 10) continue;
    const id = +m[1], from = +m[2], to = Math.max(from, +m[3]);
    try {
      const g = await env.DB.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(length(data)), 0) AS s FROM tb_chunks WHERE book_id = ?").bind(id).first();
      const size = Number(g?.s) || 0; if (!size || size > 70_000_000) continue; // juda katta kitob — xotira yetmasligi mumkin
      const buf = new Uint8Array(size); let o = 0;
      for (let n = 0; n < (g.c || 0); n++) { const r = await env.DB.prepare("SELECT data FROM tb_chunks WHERE book_id = ? AND n = ?").bind(id, n).first(); if (r?.data) { const u = new Uint8Array(r.data); buf.set(u.subarray(0, Math.min(u.length, size - o)), o); o += u.length; } }
      const ims = await pdfImages(o >= size ? buf : buf.subarray(0, o), { pages: Array.from({ length: to - from + 1 }, (_, i) => from + i), max: 10 - out.length, minW: 220, minH: 160 });
      out.push(...ims.map(i => ({ ...i, src: "book" })));
    } catch (e) { console.log("book images", e?.message); }
  }
  return out.filter(i => i.bytes.length / Math.max(1, i.w * i.h) > 0.012 && i.h / i.w <= 1.6 && i.w / i.h <= 2.8);
}
async function sourceImages(env, rows) {
  const out = [];
  for (const r of (rows || []).filter(r => r.mime === "x/darslik")) out.push(...await bookImages(env, r.file_id));
  for (const r of (rows || []).filter(r => r.mime === "application/pdf" || r.mime === DOCX_MIME).slice(0, 3)) {
    try {
      const info = await tg(env, "getFile", { file_id: r.file_id }); if (!info.ok) continue;
      const bytes = new Uint8Array(await (await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${info.result.file_path}`)).arrayBuffer());
      const ims = r.mime === DOCX_MIME ? (await docxRead(bytes, { wantImages: true })).images : await pdfImages(bytes);
      // bir xil rangli (bo'sh) rasmlarni tashlaymiz
      out.push(...ims.filter(i => i.bytes.length / Math.max(1, i.w * i.h) > 0.012 && i.h / i.w <= 1.35 && i.w / i.h <= 2.6));
    } catch (e) { console.log("source images", e?.message); }
  }
  return out.slice(0, 10);
}
// Mavzu bo'yicha oldindan yig'iladigan rasm havzasi (slaydning o'z rasmi topilmasa shu yerdan olinadi)
async function imagePool(query) {
  if (!query) return [];
  try {
    const pages = await wikiPages(`https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages&piprop=thumbnail&pithumbsize=1100&generator=search&gsrlimit=12&gsrsearch=${encodeURIComponent(query)}`);
    return pages.map(p => p.thumbnail).filter(th => th?.source && th.width >= 400 && /\.(jpe?g|png)$/i.test(th.source.split("?")[0]));
  } catch { return []; }
}
async function fromPool(pool) {
  while (pool.length) {
    const th = pool.shift(); if (usedImages.has(th.source)) continue;
    try { const ir = await fetch(th.source, { headers: UA }); if (!ir.ok) continue; const type = ir.headers.get("content-type") || ""; const ext = type.includes("png") ? "png" : /jpe?g/.test(type) ? "jpeg" : null; if (!ext) continue;
      const bytes = new Uint8Array(await ir.arrayBuffer()); if (bytes.length > 2_500_000) continue; usedImages.add(th.source); return { bytes, ext, w: th.width, h: th.height, src: "wiki" }; } catch {}
  }
  return null;
}
const hex = c => "#" + c;
const ICON_KW = [[/qo.?shin|jang|urush|yurish|harbiy|battle|war|войн|битв/i, "swords"], [/tug.?il|vafot|hayot|bola|born|died|родил/i, "user"], [/shahar|poytaxt|city|город/i, "building-castle"], [/masjid|madrasa|mosque|мечет/i, "building-mosque"],
  [/savdo|bozor|trade|торг/i, "coin"], [/qonun|tuzuk|huquq|law|закон/i, "scale"], [/ilm|fan|olim|science|наук/i, "atom"], [/kitob|asar|yozdi|book|книг/i, "book"], [/hukmdor|podsho|xon|amir|taxt|king|ruler|царь|хан/i, "crown"],
  [/yil|asr|davr|sana|century|year|век|год/i, "calendar"], [/hudud|chegara|xarita|map|территор/i, "map"], [/xalq|aholi|odam|people|насел/i, "users"], [/din|islom|religion|религ/i, "building-mosque"], [/qurilish|bino|me.?mor|build|архитект/i, "building-monument"],
  [/dehqon|ekin|hosil|agri|сельск/i, "wheat"], [/suv|daryo|dengiz|water|river|вод|рек/i, "droplet"], [/o.?sim|daraxt|plant|tree|растен/i, "plant"], [/iqtisod|soliq|pul|tax|money|налог/i, "cash"], [/maktab|ta.?lim|o.?quv|school|учеб/i, "school"]];
const ICON_DEF = ["bulb", "star", "target", "flag", "sparkles"];
function guessIcon(text, i) { for (const [re, n] of ICON_KW) if (re.test(text || "")) return n; return ICON_DEF[i % ICON_DEF.length]; }
export async function attachImages(env, data, opts = {}) {
  usedImages.clear(); credits.clear();
  await loadCustomIcons(env, data);
  const style = data.visual_style || "", th = THEMES[(opts.theme || 0) % THEMES.length], cols = [hex(th.accent), hex(th.dark), "#43a047", "#8e24aa"];
  const museum = th.style === "museum";
  // Shablon rasm: kirish (bosh sahifa) va yakun slaydlarida — har biriga alohida rasm (barcha dizaynlarda)
  data._bg = await loadBg(env, data); data._bgEnd = data._bg ? (await loadBg(env, data, data._bg.name)) || data._bg : null;
  if (th.style === "parchment" && env?.ASSETS) try { const r = await env.ASSETS.fetch(new Request("https://assets.local/tex/parchment.jpg")); if (r.ok) data._tex = { bytes: new Uint8Array(await r.arrayBuffer()), ext: "jpeg", w: 1600, h: 900, src: "tex" }; } catch (e) { console.log("tex", e?.message); }
  // O'qituvchi yuborgan darslik (PDF/Word) ichidagi rasmlar — rasmli slaydlarga birinchi navbatda
  const docPool = await sourceImages(env, opts.rows);
  let drawnLeft = Number(env.ILLUS_MAX) || 12;
  // slayd rasmi: aniq so'rov → havza → AI chizadi
  // Tarix kabi fanlarda — namunadagidek yagona uslubdagi AI rasm birinchi (har xil fotolar aralashmasin); keyin Wikipedia/foto
  const drawFirst = !!env?.AI && ["tarix", "tarix-jahon", "adabiyot", "tarbiya", "huquq", "geografiya"].includes(pickFan(data)) && !museum;
  let drawBudget = Number(env.DRAW_MAX) || 16;
  const img = async (q, prompt, big, pq, alts = 0, ctx = "") => {
    const rel = RELIG.test(`${q || ""} ${prompt || ""} ${ctx}`); // payg'ambar va diniy allomalar tasvirlanmaydi
    const p = prompt ? `${prompt}${rel ? ", architecture, manuscripts and landscape only, no people, no human figures, no faces" : ""}${style ? `, ${style}` : ""}` : null;
    if (rel) return p ? await drawImage(env, p, big) : null;
    if (drawFirst && p && drawBudget-- > 0) { const x = await drawImage(env, p, big); if (x) return x; }
    return (await findImage(q, big, alts)) || (await stockPhoto(env, pq, big)) || (await drawImage(env, p, big));
  };
  const png = async (fn, w = 1600, bg = "#" + th.light) => { try { const v = fn(); return v ? await svgPng(v.svg, w, bg) : null; } catch (e) { console.log("png", e?.message); return null; } };
  const icon3d = name => { const c = ICON3D[name]; return c && EMOJI3D[c] ? { bytes: b64ToBytes(EMOJI3D[c]), ext: "png", w: 128, h: 128 } : null; };
  const iconCache = new Map(), iconPng = (name, color) => { const t3 = icon3d(name); if (t3) return Promise.resolve(t3); const k = name + color; if (!iconCache.has(k)) iconCache.set(k, png(() => ({ svg: iconBadgeSvg(name, color) }), 160)); return iconCache.get(k); };
  const jobs = [img(data.image_query, data.image_prompt, true).then(x => { data._img = x; })];
  // 3D modellar: mavzuga mos model bo'lsa, rasm o'rniga PowerPoint'da aylanadigan 3D obyekt (ko'pi bilan 2 ta)
  const norm = x => String(x || "").toLowerCase().replace(/[ʻʼ’‘`']/g, "'");
  // Kalit so'z so'z boshidan mos kelishi kerak; eng uzun mos kalit g'olib
  // Qisqa kalitlar (ot, oy, til, sun) faqat butun so'z yoki odatiy qo'shimcha bilan: «film» → «fil» emas
  const SUF = "(?=$|[^a-z']|(lar|lari|ning|ni|ga|da|dan|ning|i|si|s|es)(?![a-z']))";
  const esc = k => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const hit = (t, keys) => Math.max(0, ...keys.map(k => new RegExp(`(^|[^a-z'])${esc(k)}${k.length < 6 ? SUF : ""}`).test(t) ? k.length : 0));
  const best = (list, used, txt) => { const t = norm(txt); let b = null, bs = 0; for (const m of list) { if (used.has(m.id)) continue; const v = hit(t, m.keys); if (v > bs) { bs = v; b = m; } } return b; };
  const used3d = new Set(), load3d = async m => { try {
    const [g, p] = await Promise.all([env.ASSETS.fetch(new Request(`https://assets.local/3d/${m.id}.glb`)), env.ASSETS.fetch(new Request(`https://assets.local/3d/${m.id}.png`))]);
    if (g.ok && p.ok) return { bytes: new Uint8Array(await p.arrayBuffer()), ext: "png", w: m.w, h: m.h, src: "model3d", glb: new Uint8Array(await g.arrayBuffer()), E: m.E, title: m.title, credit: m.credit };
  } catch (e) { console.log("3d", e?.message); } return null; };
  const pick3dPeek = txt => { if (!env?.ASSETS || used3d.size >= 2) return false; return !!best(MODELS3D, used3d, txt); };
  const pick3d = txt => { if (!env?.ASSETS || used3d.size >= 2) return null; return best(MODELS3D, used3d, txt); };
  // DK uslubi: mavzuga mos kesilgan obyekt (shaffof PNG) — foto o'rniga
  // Obyekt faqat o'z fani (yoki yaqin fan) prezentatsiyasiga tushadi: tarixda «ot» — hayvon rasmi emas
  const objFan = pickFan(data), fanOk = f => !f || objFan === "umumiy" || f === objFan || (NEAR[objFan] || []).includes(f) || (NEAR[f] || []).includes(objFan);
  const OBJS = OBJECTS.filter(o => fanOk(o.fan));
  const usedObj = new Set(), pickObj = txt => { if (!env?.ASSETS || th.style !== "dk") return null; return best(OBJS, usedObj, txt); };
  const loadObj = async o => { try { const r = await env.ASSETS.fetch(new Request(`https://assets.local/obj/${o.id}.png`)); if (r.ok) return { bytes: new Uint8Array(await r.arrayBuffer()), ext: "png", w: o.w, h: o.h, src: "obj" }; } catch (e) { console.log("obj", e?.message); } return null; };
  for (const s of data.slides) {
    const ob = ["image", "hero", "story"].includes(s.layout) ? pickObj(`${s.title} ${(s.bullets || []).join(" ")} ${s.image_query || ""}`) : null;
    if (ob && !pick3dPeek(`${s.title} ${(s.bullets || []).join(" ")}`)) { usedObj.add(ob.id); if (ob.person && !s.caption) s.caption = ob.title; jobs.push(loadObj(ob).then(async x => { s._img = x || await img(s.image_query, null, false, s.photo_query); })); continue; }
    const m3 = ["image", "hero", "story"].includes(s.layout) ? pick3d(`${s.title} ${(s.bullets || []).join(" ")} ${s.image_query || ""}`) : null;
    if (m3) { used3d.add(m3.id); jobs.push(load3d(m3).then(async x => { s._img = x || await img(s.image_query, null, false, s.photo_query); })); continue; }
    if (IMAGE_LAYOUTS.has(s.layout) || s.layout === "section" || !LAYOUTS[s.layout]) {
      const prompt = s.image_prompt || (s.title ? `${s.title}, ${data.title}, detailed educational illustration` : null);
      const asImage = s.layout === "image" || !LAYOUTS[s.layout];
      const fromDoc = (asImage || (docPool[0]?.src === "book" && ["hero", "story", "section"].includes(s.layout))) && docPool.length ? docPool.shift() : null;
      if (fromDoc) s._img = fromDoc;
      else if (opts.illus && s.layout === "image" && drawnLeft-- > 0) jobs.push(explainImage(env, s, data, opts.lang).then(async x => { s._img = x || await img(s.image_query, prompt, false, s.photo_query); }));
      else jobs.push(img(s.image_query, prompt, s.layout === "hero" || s.layout === "section", s.photo_query, museum && ["image", "hero"].includes(s.layout) ? 2 : 0).then(async x => { s._img = x || (asImage ? await png(() => illusSvg(guessIllus(`${s.title} ${(s.bullets || []).join(" ")}`, s.illus), cols[0]), 900) : null); }));
    }
    if (SIDE_LAYOUTS.has(s.layout) && !s._img) { // matnli slaydga ham rasm — o'ng tomonda (darslik rasmi birinchi)
      const q = s.image_query || s.photo_query || (s.layout === "agenda" ? data.image_query : "") || `${s.title || ""} ${data.title || ""}`.trim();
      if (docPool.length) s._side = docPool.shift();
      else jobs.push(img(q, s.image_prompt || `${s.title}, ${data.title}, detailed educational illustration`, false, s.photo_query || q, 0, s.title).then(x => { s._side = x; }));
    }
    if (s.layout === "image" && !(Array.isArray(s.icons) && s.icons.length)) s.icons = (s.bullets || []).map((b, i) => guessIcon(b, i));
    if (s.layout === "image" && Array.isArray(s.icons) && s.icons.length) {
      const b = (s.bullets || []).slice(0, 5);
      jobs.push(Promise.all(b.map((_, i) => iconPng(ICON_NAMES.includes(s.icons[i]) ? s.icons[i] : "bulb", i % 2 ? cols[1] : cols[0]))).then(arr => { if (arr.every(Boolean)) s._icons = arr; }));
    }
    if (s.layout === "timeline") for (const e of (s.events || []).slice(0, 6)) if (e.image_query) jobs.push(findImage(e.image_query, false).then(x => { e._img = x; }));
    if (s.layout === "tree") { s._fallback = (s.nodes || []).map(n => `${n.name}${n.years ? ` (${n.years})` : ""}${n.note ? ` — ${n.note}` : ""}`); jobs.push(png(() => (s.nodes || []).length >= 2 ? treeSvg(s.nodes, cols) : null).then(x => { s._img = x; })); }
    if (s.layout === "pictogram") { s._fallback = (s.items || []).map(x => `${x.value} — ${x.label}`); jobs.push(png(() => (s.items || []).length ? pictoSvg(s.items, cols) : null).then(x => { s._img = x; })); }
    if (s.layout === "map") { s._fallback = (s.points || []).map(p => `${p.name}${p.note ? ` — ${p.note}` : ""}`);
      jobs.push(png(() => { const P = s.points || []; if (P.length < 2) return null; if (hasGeo(P)) try { return geoMapSvg({ points: P, routes: s.routes, highlight: s.highlight, area: s.hudud, areaName: s.hudud_nomi }, cols); } catch (e) { console.log("geomap", e?.message); } return P.some(p => p.x != null) ? mapSvg(P, s.routes, cols) : null; }).then(x => { s._img = x; })); }
    if (s.layout === "regions") jobs.push(png(() => (s.regions || []).length ? regionsSvg({ regions: s.regions, unit: s.unit }, cols) : null).then(x => { s._img = x; }));
    if (s.layout === "facts") { s._fallback = (s.items || []).map(x => x.fact || x.text || "");
      jobs.push((async () => { if (!(s.items || []).length) return; try { const v = await factCardsSvg(s.items, cols); s._img = await svgPng(v.svg, 1600, "#" + th.light); } catch (e) { console.log("facts satori", e?.message); s._img = await png(() => factsSvg(s.items, cols)); } })()); }
    if (s.layout === "person") { s._fallback = [s.name, s.years, s.role, ...(s.facts || []).map(f => f?.text || f)].filter(Boolean).map(String);
      jobs.push((async () => { const ph = RELIG.test(`${s.name || ""} ${s.title || ""} ${s.role || ""}`) ? null : (await findImage(s.image_query, false)) || (await stockPhoto(env, s.photo_query, false)) || (await drawImage(env, s.image_prompt ? `${s.image_prompt}${style ? `, ${style}` : ""}` : null, false));
        s._ph = ph;
        try { const v = await personCardSvg(s, ph, cols); s._img = await svgPng(v.svg, 1600, "#" + th.light); } catch (e) { console.log("person satori", e?.message); }
      })()); }
    if (s.layout === "method" && s._mt) jobs.push((async () => { try { const v = methodVisualSvg(s._mt, data.slides.indexOf(s), 1000); if (v) s._img = await svgPng(v.svg, 1600); } catch (e) { console.log("method png", e?.message); } })());
    if (s.layout === "gallery") for (const it of (s.items || []).slice(0, 3))
      jobs.push(img(it.image_query, it.image_prompt || `${it.name}, ${data.title}`, false, it.photo_query).then(x => { it._img = x; }));
  }
  // Tushuntirish rasmlari bazadan (public/explain)
  for (const s of data.slides) if (s.layout === "explain") {
    const ex = explainById(s.explain) || explainFor(`${s.explain || ""} ${s.title || ""}`);
    // Boshqa fanning rasmi kirib qolmasin (masalan, «Lison ut-tayr» → qush anatomiyasi)
    const df = pickFan(data), exOk = ex && (!ex.fan || df === "umumiy" || ex.fan === df || (NEAR[df] || []).includes(ex.fan) || (NEAR[ex.fan] || []).includes(df));
    if (!exOk || !env?.ASSETS) { s.layout = "image"; s.bullets = s.bullets || (s.text ? [s.text] : []); continue; }
    s._ex = ex;
    jobs.push((async () => { try { const r = await env.ASSETS.fetch(new Request(`https://assets.local/explain/${ex.id}.png`)); if (r.ok) s._exImg = { bytes: new Uint8Array(await r.arrayBuffer()), ext: "png", w: 720, h: 720, src: "explain" }; } catch (e) { console.log("explain", e?.message); } })());
  }
  await Promise.all(jobs);
  // Rasm topilmagan matnli slayd — mavzuga mos chizma (bo'sh qolmasin)
  await Promise.all(data.slides.filter(s => SIDE_LAYOUTS.has(s.layout) && !s._img && !s._side).map(async s => {
    s._side = docPool.shift() || await png(() => illusSvg(guessIllus(`${s.title} ${data.title}`, s.illus), cols[0]), 900);
  }));
  // Shaxs kartasi chizilmagan bo'lsa — quruq ro'yxat emas, rasmli slayd (portret + faktlar)
  for (const s of data.slides) if (s.layout === "person" && !s._img) {
    s.layout = "image"; s.title = s.title || s.name;
    s.bullets = [[s.role, s.years].filter(Boolean).join(" · "), ...(s.facts || []).map(f => f?.text || f)].filter(Boolean).map(String).slice(0, 4);
    s.caption = s.caption || [s.name, s.years].filter(Boolean).join(", ");
    s._img = s._ph || docPool.shift() || await png(() => illusSvg(guessIllus(`${s.title} ${data.title}`, s.illus), cols[0]), 900);
  }
  for (const s of data.slides) if (s.layout === "explain" && !s._exImg) { s.layout = "bullets"; s.bullets = (s._ex?.parts || []).map(p => `${p.n} — ${p.d}`); }
  // Kirish slaydi faqat rasmi bor tushuntirishdan oldin qoladi (rasm o'sha slayddan olinadi)
  data.slides = data.slides.filter((s, i) => s.layout !== "explain_intro" || (data.slides[i + 1]?.layout === "explain" && data.slides[i + 1]._exImg));
  data.slides.forEach((s, i) => { if (s.layout === "explain_intro") { const nx = data.slides[i + 1]; s._ex = nx._ex; s._exImg = nx._exImg; s.title = s.title || nx.title; } });
  // Chetlari fonga eriydigan rasm (hikoya slaydi; Tarixiy mavzudagi rasmli slaydlar)
  const fades = [];
  for (const s of data.slides) {
    if (!s._img || s._img.src === "drawn" || s._img.ext === undefined) continue;
    if (s.layout === "story" || (th.style === "parchment" && s.layout === "image")) fades.push(fadeImage(s._img).then(x => { s._fade = x; }));
  }
  if (th.style === "parchment" && data._img && !data._bg) fades.push(fadeImage(data._img).then(x => { data._fade = x; }));
  await Promise.all(fades);
  data._credits = [...credits].slice(0, 12);
  // Yakuniy tekshiruv: juda uzun punktlarni qisqartirish, ortiqcha punktlarni olib tashlash
  for (const s of data.slides) if (Array.isArray(s.bullets)) s.bullets = s.bullets.slice(0, 5).map(b => { const w = String(b).split(/\s+/); if (w.length <= 32) return b; const cut = w.slice(0, 30).join(" "), dot = cut.lastIndexOf(". "); return dot > 60 ? cut.slice(0, dot + 1) : cut + "…"; });
  data._stats = { photos: data.slides.filter(s => s._img && s._img.src && !["tree", "pictogram", "map", "facts", "method", "person"].includes(s.layout)).length + data.slides.reduce((a, s) => a + (s.items || []).filter(i => i?._img).length + (s.events || []).filter(e => e?._img).length, 0),
    infographics: data.slides.filter(s => !["image", "hero", "quote", "section", "question", "agenda", "closing"].includes(s.layout)).length };
  for (const s of data.slides) if (s.layout === "person" && s._img) data._stats.photos++;
  data._stats.drawn = data.slides.filter(s => s._img?.src === "drawn").length;
}

// Rasmning chap cheti va tepa/pasti fonga silliq eriydi (shaffof PNG)
export async function fadeImage(im) {
  if (!im?.bytes || !im.w || !im.h) return null;
  try {
    const w = 900, h = Math.max(1, Math.round(w * im.h / im.w)), mime = im.ext === "png" ? "image/png" : "image/jpeg";
    const st = (o, a) => `<stop offset="${o}" stop-color="#fff" stop-opacity="${a}"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>` +
      `<linearGradient id="gx" x1="0" x2="1" y1="0" y2="0">${st(0, 0)}${st(0.38, 1)}${st(1, 1)}</linearGradient>` +
      `<linearGradient id="gy" x1="0" x2="0" y1="0" y2="1">${st(0, 0)}${st(0.14, 1)}${st(0.86, 1)}${st(1, 0)}</linearGradient>` +
      `<mask id="mx"><rect width="${w}" height="${h}" fill="url(#gx)"/></mask><mask id="my"><rect width="${w}" height="${h}" fill="url(#gy)"/></mask></defs>` +
      `<g mask="url(#my)"><g mask="url(#mx)"><image width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" xlink:href="data:${mime};base64,${toB64(im.bytes)}"/></g></g></svg>`;
    const out = await svgPng(svg, w, "rgba(0,0,0,0)");
    return { ...im, ...out, ext: "png", src: im.src };
  } catch (e) { console.log("fade", e?.message); return null; }
}

// ---------------- XML yordamchilari ----------------
const NS = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
const GRP = `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>`;
const R = Math.round;

// ---- Matnni qutiga moslash (o'zi o'zgaradigan shrift) ----
// sz — 1/100 pt; 1 pt = 12700 EMU. Belgining o'rtacha kengligi em ulushida.
const BOOST = 1.3, BODY_MIN = 800, BODY_MAX = 2400, GROW_CAP = 3200;
const charW = p => (/Georgia|Times|Serif/i.test(p.font || "") ? 0.56 : 0.5) + (p.b ? 0.04 : 0);
function measure(paras, w, inset, k) {
  let hgt = 0;
  for (const p of paras) {
    const fs = p.sz * k * 127, avail = Math.max(1, w - 2 * inset - (p.bullet ? 400050 : 0));
    const cw = fs * charW(p);
    let lines = 0;
    for (const raw of String(p.t ?? "").split("\n")) {
      let cur = 0; lines++;
      for (const word of raw.split(/\s+/).filter(Boolean)) {
        const ww = word.length * cw, sp = cur ? cw * 0.55 : 0;
        if (cur && cur + sp + ww > avail) { lines += 1 + Math.floor(ww / avail); cur = ww % avail; }
        else if (!cur && ww > avail) { lines += Math.floor(ww / avail); cur = ww % avail; }
        else cur += sp + ww;
      }
    }
    hgt += lines * fs * 1.2 + (p.bullet ? (p.space ?? 1200) : (p.space ?? 0)) * k * 127;
  }
  return hgt + inset;
}
function fitParas(paras, w, h, inset) {
  if (!paras.length || !paras.some(p => String(p.t ?? "").trim())) return paras;
  // 1) oddiy matnni kattalashtirish (sahifa raqami, manba kabi mayda yozuvlar tegilmaydi)
  const big = h >= 0.33 * 914400;
  let ps = paras.map(p => big && p.sz >= BODY_MIN && p.sz <= BODY_MAX ? { ...p, sz: Math.min(GROW_CAP, R(p.sz * BOOST / 100) * 100) } : { ...p });
  // eng uzun so'z ham bir qatorga sig'ishi shart (so'z bo'linmasin)
  const wordOk = k => ps.every(p => { const avail = w - 2 * inset - (p.bullet ? 400050 : 0), lw = Math.max(0, ...String(p.t ?? "").split(/\s+/).map(x => x.length)); return lw * p.sz * k * 127 * charW(p) <= avail; });
  const fits = k => measure(ps, w, inset, k) <= h && wordOk(k);
  let k = 1;
  if (!fits(1)) { let lo = 0.5, hi = 1; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; } k = lo; }
  else if (h > 0.8 * 914400 && ps.every(p => p.sz <= BODY_MAX * BOOST) && measure(ps, w, inset, 1) < h * 0.5) {
    // bo'sh joy ko'p — matnni biroz kattalashtiramiz (eng katta qism GROW_CAP dan oshmaydi)
    const top = Math.max(...ps.map(p => p.sz));
    let lo = 1, hi = Math.max(1, Math.min(2, GROW_CAP / top));
    for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (measure(ps, w, inset, m) <= h * 0.7 && wordOk(m)) lo = m; else hi = m; }
    k = lo;
  }
  if (k !== 1) ps = ps.map(p => ({ ...p, sz: Math.max(800, R(p.sz * k / 50) * 50), space: p.space != null ? R(p.space * Math.min(k, 1)) : p.space }));
  return ps;
}

class Slide {
  constructor(bg) { this.bg = bg; this.shapes = []; this.images = []; this.charts = []; this.id = 2; this.anims = []; }
  mark() { return this.id; }
  // shu oraliqdagi shakllar bitta element bo'lib ketma-ket paydo bo'ladi
  anim(from) { if (this.id > from) this.anims.push([from, this.id - 1]); }
  timing() {
    if (!this.anims.length) return "";
    let id = 3;
    const items = this.anims.map(([a, b], k) => {
      const ids = []; for (let i = a; i <= b; i++) ids.push(i);
      const effects = ids.map((spid, j) => `<p:par><p:cTn id="${id++}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" nodeType="${k === 0 && j === 0 ? "afterEffect" : "withEffect"}"><p:stCondLst><p:cond delay="${k * 350}"/></p:stCondLst><p:childTnLst>` +
        `<p:set><p:cBhvr><p:cTn id="${id++}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>` +
        `<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${id++}" dur="450"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:animEffect></p:childTnLst></p:cTn></p:par>`).join("");
      return effects;
    }).join("");
    return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>` +
      `<p:par><p:cTn id="${id++}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst><p:par><p:cTn id="${id++}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${items}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>` +
      `</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;
  }
  fill(color, alpha) {
    return color ? `<a:solidFill><a:srgbClr val="${color}">${alpha != null ? `<a:alpha val="${alpha * 1000}"/>` : ""}</a:srgbClr></a:solidFill>` : "<a:noFill/>";
  }
  // grad: [[pos 0-100, rang, shaffoflik 0-100], ...] (yuqoridan pastga), shadow: yumshoq soya
  shape(x, y, w, h, { geom = "rect", color, alpha, line, lineW = 12700, adj = "", grad, gradAng = 90, shadow } = {}) {
    const ln = line ? `<a:ln w="${lineW}"><a:solidFill><a:srgbClr val="${line}"/></a:solidFill></a:ln>` : `<a:ln><a:noFill/></a:ln>`;
    const fill = grad ? `<a:gradFill rotWithShape="1"><a:gsLst>${grad.map(([pos, c, a]) => `<a:gs pos="${pos * 1000}"><a:srgbClr val="${c}">${a != null ? `<a:alpha val="${a * 1000}"/>` : ""}</a:srgbClr></a:gs>`).join("")}</a:gsLst><a:lin ang="${gradAng * 60000}" scaled="0"/></a:gradFill>` : this.fill(color, alpha);
    const fx = shadow ? `<a:effectLst><a:outerShdw blurRad="228600" dist="63500" dir="5400000" algn="t" rotWithShape="0"><a:srgbClr val="${shadow === true ? "1F3A5F" : shadow}"><a:alpha val="16000"/></a:srgbClr></a:outerShdw></a:effectLst>` : "";
    this.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id++}" name="S"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${R(x)}" y="${R(y)}"/><a:ext cx="${R(w)}" cy="${R(h)}"/></a:xfrm><a:prstGeom prst="${geom}"><a:avLst>${adj}</a:avLst></a:prstGeom>${fill}${ln}${fx}</p:spPr></p:sp>`);
  }
  // Erkin chiziq (to'lqinli vaqt chizig'i va h.k.): pts — [[x, y], ...] (EMU), egri (Catmull-Rom → Bezier)
  curve(pts, color, w = 28575, dash) {
    const x0 = Math.min(...pts.map(p => p[0])), y0 = Math.min(...pts.map(p => p[1])), x1 = Math.max(...pts.map(p => p[0])), y1 = Math.max(...pts.map(p => p[1]));
    const W_ = Math.max(1, x1 - x0), H_ = Math.max(1, y1 - y0), P = pts.map(([x, y]) => [R(x - x0), R(y - y0)]);
    let d = `<a:moveTo><a:pt x="${P[0][0]}" y="${P[0][1]}"/></a:moveTo>`;
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `<a:cubicBezTo><a:pt x="${R(c1[0])}" y="${R(c1[1])}"/><a:pt x="${R(c2[0])}" y="${R(c2[1])}"/><a:pt x="${p2[0]}" y="${p2[1]}"/></a:cubicBezTo>`;
    }
    this.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id++}" name="C"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${R(x0)}" y="${R(y0)}"/><a:ext cx="${R(W_)}" cy="${R(H_)}"/></a:xfrm><a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${R(W_)}" h="${R(H_)}" fill="none">${d}</a:path></a:pathLst></a:custGeom><a:noFill/><a:ln w="${w}" cap="rnd"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill>${dash ? `<a:prstDash val="${dash}"/>` : ""}</a:ln></p:spPr></p:sp>`);
  }
  shapeRot(x, y, w, h, o, deg) {
    this.shape(x, y, w, h, o);
    this.shapes[this.shapes.length - 1] = this.shapes[this.shapes.length - 1].replace("<a:xfrm>", `<a:xfrm rot="${Math.round((((deg % 360) + 360) % 360) * 60000)}">`);
  }
  line(x1, y1, x2, y2, color, w = 28575) {
    this.shapes.push(`<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${this.id++}" name="L"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="${R(x1)}" y="${R(y1)}"/><a:ext cx="${R(x2 - x1)}" cy="${R(y2 - y1)}"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="${w}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:ln></p:spPr></p:cxnSp>`);
  }
  // paras: [{t, sz, color, b, i, align, bullet}]
  // fit: matn kattalashtiriladi (BOOST), so'ng qutiga sig'guncha kichraytiriladi yoki bo'sh joy ko'p bo'lsa kattalashadi
  text(x, y, w, h, paras, { anchor = "t", color: boxColor, alpha, inset = 91440, fit = true } = {}) {
    paras = paras.map(p => p.runs ? { ...p, t: p.runs.map(r => r.t).join("") } : p);
    if (fit) paras = fitParas(paras, w, h, inset);
    const ps = paras.map(p => {
      const bu = p.bullet
        ? `<a:pPr marL="400050" indent="-400050" algn="${p.align || "l"}"><a:spcBef><a:spcPts val="${p.space ?? 1200}"/></a:spcBef><a:buClr><a:srgbClr val="${p.bullet}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="●"/></a:pPr>`
        : `<a:pPr algn="${p.align || "l"}"><a:spcBef><a:spcPts val="${p.space ?? 0}"/></a:spcBef><a:buNone/></a:pPr>`;
      const runs = p.runs || [{ t: p.t, b: p.b, i: p.i, color: p.color }];
      return `<a:p>${bu}${runs.map(r => `<a:r><a:rPr lang="uz-Latn-UZ" sz="${p.sz}" b="${r.b ? 1 : 0}" i="${r.i ? 1 : 0}" dirty="0">${this.fill(r.color || p.color)}<a:latin typeface="${p.font || "Calibri"}"/><a:cs typeface="Calibri"/></a:rPr><a:t>${esc(r.t)}</a:t></a:r>`).join("")}</a:p>`;
    }).join("");
    this.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id++}" name="T"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${R(x)}" y="${R(y)}"/><a:ext cx="${R(w)}" cy="${R(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${this.fill(boxColor, alpha)}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="${inset}" rIns="${inset}" tIns="${inset / 2}" bIns="${inset / 2}" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${ps}</p:txBody></p:sp>`);
  }
  // gradient qatlam: stops = [[pos 0-100, color, alpha 0-100], ...], ang — gradus
  grad(x, y, w, h, stops, ang = 0) {
    const gs = stops.map(([pos, c, a]) => `<a:gs pos="${pos * 1000}"><a:srgbClr val="${c}"><a:alpha val="${a * 1000}"/></a:srgbClr></a:gs>`).join("");
    this.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id++}" name="G"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${R(x)}" y="${R(y)}"/><a:ext cx="${R(w)}" cy="${R(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:gradFill rotWithShape="1"><a:gsLst>${gs}</a:gsLst><a:lin ang="${ang * 60000}" scaled="0"/></a:gradFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`);
  }
  // rasm ramkani to'liq to'ldiradi (ortiqchasi kesiladi); frame — yumaloq burchak, oq hoshiya va soya
  // PowerPoint'ning o'z diagrammasi (tahrirlanadigan)
  chart(spec, x, y, w, h) {
    const rid = `rId${60 + this.charts.length}`;
    this.charts.push({ rid, spec });
    this.shapes.push(`<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${this.id++}" name="Diagramma"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${R(x)}" y="${R(y)}"/><a:ext cx="${R(w)}" cy="${R(h)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${rid}"/></a:graphicData></a:graphic></p:graphicFrame>`);
  }
  image(img, x, y, w, h, frame) {
    const rid = `rId${this.images.length + 2}`;
    this.images.push({ rid, img });
    if (img.glb) return this.model3d(img, rid, x, y, w, h);
    const fr = w / h, ir = img.w / img.h;
    let l = 0, t = 0;
    let r2 = null;
    if (ir > fr) { const tot = (1 - fr / ir) * 100000, fx = frame?.fx ?? 0.5; l = R(tot * fx); r2 = R(tot * (1 - fx)); } else t = R((1 - ir / fr) / 2 * 100000);
    if (frame?.geom) { // shakl bo'yicha kesilgan rasm (ark, doira...) — soyasiz, hoshiyasiz
      this.shapes.push(`<p:pic><p:nvPicPr><p:cNvPr id="${this.id++}" name="Rasm"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:srcRect l="${l}" t="${t}" r="${r2 ?? l}" b="${t}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${R(x)}" y="${R(y)}"/><a:ext cx="${R(w)}" cy="${R(h)}"/></a:xfrm><a:prstGeom prst="${frame.geom}"><a:avLst>${frame.adj || ""}</a:avLst></a:prstGeom>${frame.line ? `<a:ln w="${frame.lineW ?? 38100}"><a:solidFill><a:srgbClr val="${frame.line}"/></a:solidFill></a:ln>` : "<a:ln><a:noFill/></a:ln>"}</p:spPr></p:pic>`);
      return;
    }
    this.shapes.push(`<p:pic><p:nvPicPr><p:cNvPr id="${this.id++}" name="Rasm"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:srcRect l="${l}" t="${t}" r="${r2 ?? l}" b="${t}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${R(x)}" y="${R(y)}"/><a:ext cx="${R(w)}" cy="${R(h)}"/></a:xfrm>${frame
      ? `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${frame.r ?? 6000}"/></a:avLst></a:prstGeom>${frame.lineW === 0 ? "<a:ln><a:noFill/></a:ln>" : `<a:ln w="${frame.lineW ?? 38100}"><a:solidFill><a:srgbClr val="${frame.line || "FFFFFF"}"/></a:solidFill></a:ln>`}<a:effectLst><a:outerShdw blurRad="190500" dist="63500" dir="5400000" algn="t" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="30000"/></a:srgbClr></a:outerShdw></a:effectLst>`
      : `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`}</p:spPr></p:pic>`);
  }
  // Haqiqiy 3D model (PowerPoint 2019+/365 da aylanadi); boshqa dasturlarda zaxira PNG ko'rinadi
  model3d(img, rid, x, y, w, h) {
    const mid = `rId${this.images.length + 2}`; this.images.push({ rid: mid, glb: img });
    const k = Math.min(w / img.w, h / img.h) * 0.96, mw = R(img.w * k), mh = R(img.h * k), mx = R(x + (w - mw) / 2), my = R(y + (h - mh) / 2), id = this.id++;
    const mpu = R(1000000 / Math.max(img.E || 2, 0.0001)), nm = `!!pic`;
    const L = (r, g, b, n, px, py, pz) => `<am3d:ptLight rad="0"><am3d:clr><a:scrgbClr r="${r}" g="${g}" b="${b}"/></am3d:clr><am3d:intensity n="${n}" d="1000000"/><am3d:pos x="${px}" y="${py}" z="${pz}"/></am3d:ptLight>`;
    this.shapes.push(`<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:am3d="http://schemas.microsoft.com/office/drawing/2017/model3d" Requires="am3d"><p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="${nm}" descr="${esc(img.title || "3D model")}"/><p:cNvGraphicFramePr><a:graphicFrameLocks/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${mx}" y="${my}"/><a:ext cx="${mw}" cy="${mh}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/drawing/2017/model3d"><am3d:model3d r:embed="${mid}"><am3d:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${mw}" cy="${mh}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></am3d:spPr><am3d:camera><am3d:pos x="0" y="0" z="81469202"/><am3d:up dx="0" dy="36000000" dz="0"/><am3d:lookAt x="0" y="0" z="0"/><am3d:perspective fov="2700000"/></am3d:camera><am3d:trans><am3d:meterPerModelUnit n="${mpu}" d="1000000"/><am3d:preTrans dx="0" dy="0" dz="0"/><am3d:scale><am3d:sx n="1000000" d="1000000"/><am3d:sy n="1000000" d="1000000"/><am3d:sz n="1000000" d="1000000"/></am3d:scale><am3d:rot/><am3d:postTrans dx="0" dy="0" dz="0"/></am3d:trans><am3d:raster rName="Office3DRenderer" rVer="16.0.8326"><am3d:blip r:embed="${rid}"/></am3d:raster><am3d:objViewport viewportSz="${R(Math.max(mw, mh) * 1.095)}"/><am3d:ambientLight><am3d:clr><a:scrgbClr r="50000" g="50000" b="50000"/></am3d:clr><am3d:illuminance n="500000" d="1000000"/></am3d:ambientLight>${L(100000, 75000, 50000, 9765625, 21959998, 70920001, 16344003)}${L(40000, 60000, 95000, 12250000, -37964106, 51130435, 57631972)}${L(86837, 72700, 100000, 3125000, -37739122, 58056624, -34769649)}</am3d:model3d></a:graphicData></a:graphic></p:graphicFrame></mc:Choice><mc:Fallback><p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${nm}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${mx}" y="${my}"/><a:ext cx="${mw}" cy="${mh}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></mc:Fallback></mc:AlternateContent>`);
    if (img.credit) this.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id++}" name="Manba"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${mx}" y="${my + mh}"/><a:ext cx="${mw}" cy="${R(0.25 * IN)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="uz-UZ" sz="800"><a:solidFill><a:srgbClr val="888888"/></a:solidFill></a:rPr><a:t>${esc(img.credit)}</a:t></a:r></a:p></p:txBody></p:sp>`);
  }
  xml() {
    return HDR + `<p:sld ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${this.bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${GRP}${this.shapes.join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${this.morph === false ? '<p:transition spd="med"><p:fade/></p:transition>' : '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159"><p:transition spd="slow" xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" p14:dur="1400"><p159:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="med"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>'}${this.timing()}</p:sld>`;
  }
}

// ---------------- Slayd turlari ----------------
function sidePanel(s, t, img, k = SIDE_K) {
  const x = Math.round(W0 * k) + 0.18 * IN;
  s.image(img, x, 0, W0 - x, H);
  s.shape(x - 0.07 * IN, 0, 0.07 * IN, H, { color: t.accent });
}
function header(s, t, title, n, total) {
  if (t.style === "dk") { // DK ensiklopediya: tepada rangli chiziq, bo'lim nomi, katta qalin sarlavha
    s.shape(0, 0, W, 0.1 * IN, { color: t.accent });
    s.shape(0.7 * IN, 0.42 * IN, 0.14 * IN, 0.14 * IN, { color: t.accent });
    s.text(0.95 * IN, 0.33 * IN, 8 * IN, 0.32 * IN, [{ t: String(t._eb || "").toUpperCase().slice(0, 70), sz: 1050, b: true, color: t.accent }], { anchor: "ctr", inset: 0, fit: false });
    s.text(0.7 * IN, 0.66 * IN, W - 1.4 * IN, 0.85 * IN, [{ t: title, sz: String(title || "").length > 48 ? 2800 : 3400, b: true, color: t.dark, font: "Arial" }], { anchor: "t", inset: 0 });
    footer(s, t, n, total); return;
  }
  if (t.style === "parchment") {
    if (t._eb) s.text(1.25 * IN, 0.3 * IN, 7 * IN, 0.3 * IN, [{ t: String(t._eb).slice(0, 70), sz: 1100, b: true, color: t.accent }], { inset: 0, fit: false });
    s.text(0.62 * IN, 0.62 * IN, 0.5 * IN, 0.6 * IN, [{ t: "◆", sz: 2000, color: t.accent, align: "ctr" }], { anchor: "ctr", inset: 0, fit: false });
    s.text(1.15 * IN, 0.55 * IN, W - 2.1 * IN, 0.8 * IN, [{ t: title, sz: String(title || "").length > 48 ? 2600 : 3000, b: true, color: t.dark }], { anchor: "ctr", inset: 0 });
    footer(s, t, n, total); return;
  }
  if (t.style === "museum") {
    museumDeco(s, t, n);
    s.text(0.8 * IN, 0.38 * IN, 6 * IN, 0.3 * IN, [{ t: String(t._eb || "").slice(0, 60), sz: 1100, b: true, color: t.text }], { inset: 0 });
    s.text(0.8 * IN, 0.66 * IN, W - 2.6 * IN, 0.85 * IN, [{ t: title, sz: String(title || "").length > 48 ? 2600 : 3000, b: true, color: t.dark, font: "Georgia" }], { anchor: "t", inset: 0 });
    s.shape(W - 2.2 * IN, 0.52 * IN, 1.4 * IN, 0.015 * IN, { color: t.muted });
    footer(s, t, n, total); return;
  }
  s.shape(0.55 * IN, 0.55 * IN, 0.12 * IN, 0.75 * IN, { color: t.accent });
  s.text(0.8 * IN, 0.4 * IN, W - 1.6 * IN, 1.05 * IN, [{ t: title, sz: 3400, b: true, color: t.dark, font: "Georgia" }], { anchor: "ctr" });
  footer(s, t, n, total);
}
function footer(s, t, n, total) {
  if (t.style === "dk") { s.line(0.7 * IN, H - 0.48 * IN, W - 0.7 * IN, H - 0.48 * IN, t.soft, 9525); s.text(0.7 * IN, H - 0.44 * IN, 1.2 * IN, 0.32 * IN, [{ t: String(n), sz: 1100, b: true, color: t.accent }], { anchor: "ctr", inset: 0, fit: false }); s.text(1.3 * IN, H - 0.44 * IN, W - 2 * IN, 0.32 * IN, [{ t: String(t._eb || "").slice(0, 80), sz: 950, color: t.muted }], { anchor: "ctr", inset: 0, fit: false }); return; }
  if (t.style === "parchment") { s.shape(W - 1.75 * IN, H - 0.5 * IN, 1.35 * IN, 0.32 * IN, { geom: "roundRect", color: "FBF6EA", line: t.soft, lineW: 9525 }); s.text(W - 1.75 * IN, H - 0.5 * IN, 1.35 * IN, 0.32 * IN, [{ t: `${n} / ${total}`, sz: 1000, b: true, color: t.muted, align: "ctr" }], { anchor: "ctr", inset: 0, fit: false }); return; }
  if (t.style === "museum") { s.text(W - 1.9 * IN, H - 0.45 * IN, 1.5 * IN, 0.3 * IN, [{ t: `${String(n).padStart(2, "0")} / ${String(total).padStart(2, "0")}`, sz: 1000, b: true, color: t.muted, align: "r" }], { anchor: "ctr", inset: 0 }); return; }
  s.text(W - 1.9 * IN, H - 0.55 * IN, 1.5 * IN, 0.4 * IN, [{ t: `${n} / ${total}`, sz: 1100, color: t.muted, align: "r" }], { anchor: "ctr" });
}
const bulletSize = arr => { const c = arr.join("").length; return c > 600 ? 1600 : c > 460 ? 1800 : 2000; };
// Ikonkali punktlar: har band — rangli ikonka + matn (oddiy nuqta o'rniga)
function iconRows(s, t, x, y, w, h, bullets, icons, sz) {
  const k = bullets.length, rh = Math.min(1.35 * IN, h / Math.max(k, 1)), ic = Math.min(0.9 * IN, rh * 0.78);
  bullets.forEach((b, i) => {
    const _a = s.mark(), yy = y + i * rh;
    if (icons[i]) s.image(icons[i], x, yy + (rh - ic) / 2, ic, ic);
    s.text(x + ic + 0.2 * IN, yy, w - ic - 0.2 * IN, rh, [{ t: b, sz, color: t.text }], { anchor: "ctr" });
    s.anim(_a);
  });
}

// Wikipedia rasmlari uchun kichik manba yozuvi
function credit(s, img, x, y, w, light) {
  if (img?.src !== "wiki") return;
  s.text(x, y, w, 0.3 * IN, [{ t: STR.credit || "Rasm: Wikimedia Commons", sz: 900, color: light ? "FFFFFF" : "8A8A8A", align: "r" }], { anchor: "ctr", inset: 0 });
}

// ================= «Muzey» uslubi: och kulrang fon, qora bloklar, ark va doira rasmlar, serif sarlavhalar =================
const ARCH = { geom: "round2SameRect", adj: '<a:gd name="adj1" fmla="val 50000"/><a:gd name="adj2" fmla="val 0"/>' };
const CIRC = { geom: "ellipse" };
const RRECT = { geom: "roundRect", adj: '<a:gd name="adj" fmla="val 9000"/>' };
const BLK = "141414";
const dots = (s, x, y, c) => { for (let i = 0; i < 3; i++) s.shape(x + i * 0.13 * IN, y, 0.06 * IN, 0.06 * IN, { geom: "ellipse", color: c }); };
const goBtn = (s, x, y, label, light) => { // «Batafsil →» tugmasi
  s.shape(x, y, 0.36 * IN, 0.36 * IN, { geom: "ellipse", line: light ? "FFFFFF" : "161616", lineW: 12700 });
  s.text(x, y, 0.36 * IN, 0.36 * IN, [{ t: "→", sz: 1200, b: true, color: light ? "FFFFFF" : "161616", align: "ctr" }], { anchor: "ctr", inset: 0 });
  if (label) s.text(x + 0.45 * IN, y, 2.2 * IN, 0.36 * IN, [{ t: label, sz: 1100, b: true, color: light ? "FFFFFF" : "161616" }], { anchor: "ctr", inset: 0 });
};
// Fon bezaklari: o'ngda qora chiziq, burchakda nozik halqalar, sarlavha ostida nuqtalar
function museumDeco(s, t, n) {
  // shakllar fon sifatida — slaydning eng orqasiga qo'yiladi
  const before = s.shapes.length;
  const left = n % 2 === 0, cx = left ? -1.6 * IN : W - 2.4 * IN, cy = H - 2.2 * IN;
  [4.4, 3.5, 2.6].forEach(r => s.shape(cx - (r - 4.4) / 2 * IN, cy - (r - 4.4) / 2 * IN, r * IN, r * IN, { geom: "ellipse", line: "D2D1CC", lineW: 9525 }));
  s.shape(W - 0.2 * IN, 0, 0.2 * IN, H, { color: BLK });
  const deco = s.shapes.splice(before); s.shapes.unshift(...deco);
}
function museumTitle(t, d) {
  const s = new Slide(t.light), pw = 5.2 * IN;
  s.shape(0, 0, pw, H, { color: BLK });
  [7.2, 6.6].forEach(r => s.shape(-1.1 * IN + (5.9 - r) / 2 * IN, 0.55 * IN + (5.9 - r) / 2 * IN, r * IN, r * IN, { geom: "ellipse", line: "3A3A3A", lineW: 9525 }));
  if (d._img) s.image(d._img, -1.1 * IN, 0.55 * IN, 5.9 * IN, 5.9 * IN, CIRC); else s.shape(-1.1 * IN, 0.55 * IN, 5.9 * IN, 5.9 * IN, { geom: "ellipse", color: "2A2A2A" });
  s.shape(W - 0.2 * IN, 0, 0.2 * IN, H, { color: BLK });
  dots(s, 0.6 * IN, H - 0.78 * IN, "FFFFFF");
  s.text(1.15 * IN, H - 0.95 * IN, pw - 1.4 * IN, 0.4 * IN, [{ t: STR.present || "Taqdimot", sz: 1100, b: true, color: "FFFFFF" }], { anchor: "ctr", inset: 0 });
  const tl = String(d.title || "").length, tsz = tl > 60 ? 3600 : tl > 36 ? 4400 : 5400;
  s.text(pw + 0.6 * IN, 0.9 * IN, W - pw - 1.1 * IN, 2.9 * IN, [{ t: d.title, sz: tsz, b: true, color: t.dark, font: "Georgia" }], { anchor: "b", inset: 0 });
  s.text(pw + 0.6 * IN, 3.9 * IN, W - pw - 1.1 * IN, 0.7 * IN, [{ t: d.subtitle || "", sz: 1500, b: true, color: t.text }], { inset: 0 });
  const second = (d.slides || []).find(x => x._img && x._img !== d._img && ["image", "hero"].includes(x.layout))?._img;
  if (second) s.image(second, pw + 0.6 * IN, 4.75 * IN, 1.55 * IN, 2.3 * IN, ARCH); else s.shape(pw + 0.6 * IN, 4.75 * IN, 1.55 * IN, 2.3 * IN, { ...ARCH, color: BLK });
  const rj = (d.reja || []).slice(0, 2).map(x => typeof x === "string" ? x : x?.band || "").filter(Boolean);
  rj.forEach((r, i) => { dots(s, pw + 2.45 * IN, 4.95 * IN + i * 0.85 * IN, t.dark); s.text(pw + 2.45 * IN, 5.07 * IN + i * 0.85 * IN, 3.6 * IN, 0.6 * IN, [{ t: r, sz: 1300, b: true, color: t.dark }], { inset: 0 }); });
  goBtn(s, pw + 2.45 * IN, 6.6 * IN);
  return s;
}
function museumImage(t, d, n, total, bullets, sz) {
  const s = new Slide(t.light), v = n % 3, img = d._img;
  const body = (x, y, w, h, light) => { if (d._icons) iconRows(s, light ? { ...t, text: "F2F2F2" } : t, x, y, w, h, bullets, d._icons, sz - 100); else { const _a = s.mark(); s.text(x, y, w, h, bullets.map(b => ({ t: b, sz: sz - 100, color: light ? "F2F2F2" : t.text, bullet: light ? "FFFFFF" : t.dark, space: 1100 }))); s.anim(_a); } };
  const alts = img.alts || [];
  const ring = (im, x, y, r) => { s.shape(x - 0.06 * IN, y - 0.06 * IN, r + 0.12 * IN, r + 0.12 * IN, { geom: "ellipse", color: t.light }); s.image(im, x, y, r, r, CIRC); };
  if (v === 0) { // o'ngda qora ustun, ustida ark rasm, pastida kichik doiralar
    s.shape(W - 3.2 * IN, 0, 3.2 * IN, H, { color: BLK });
    header(s, t, d.title, n, total);
    { const _a = s.mark(); s.image(img, W - 6.0 * IN, 1.15 * IN, 3.9 * IN, alts.length ? 4.3 * IN : 5.6 * IN, ARCH); alts.slice(0, 2).forEach((a, i) => ring(a, W - 5.9 * IN + i * 1.75 * IN, 5.6 * IN, 1.5 * IN)); s.anim(_a); }
    goBtn(s, W - 2.5 * IN, H - 0.85 * IN, STR.more || "Batafsil", true);
    body(0.8 * IN, 1.75 * IN, W - 7.4 * IN, 5.0 * IN);
  } else if (v === 1) { // chapda katta doira rasm, pastda qora lenta, yonida kichik doiralar, o'ngda matn
    s.shape(0, H - 2.4 * IN, W * 0.52, 2.4 * IN, { color: BLK });
    header(s, t, d.title, n, total);
    { const _a = s.mark(); s.image(img, 0.7 * IN, 1.7 * IN, 4.9 * IN, 4.9 * IN, CIRC); alts.slice(0, 2).forEach((a, i) => ring(a, 4.9 * IN + i * 0.2 * IN, 1.75 * IN + i * 1.7 * IN, 1.55 * IN)); s.anim(_a); }
    dots(s, 0.8 * IN, H - 0.45 * IN, "FFFFFF");
    body(7.0 * IN, 1.75 * IN, W - 7.6 * IN, 5.1 * IN);
  } else { // o'ngda yumaloq rasm, ortida qora blok, yonida kichik ark, chapda matn
    s.shape(W - 4.8 * IN, 2.2 * IN, 4.8 * IN, H - 2.2 * IN, { color: BLK });
    header(s, t, d.title, n, total);
    { const _a = s.mark(); s.image(img, W - 6.4 * IN, 1.4 * IN, alts.length ? 3.9 * IN : 5.0 * IN, 4.8 * IN, RRECT); if (alts[0]) s.image(alts[0], W - 2.3 * IN, 1.4 * IN, 1.7 * IN, 2.6 * IN, ARCH); if (alts[1]) ring(alts[1], W - 2.25 * IN, 4.25 * IN, 1.6 * IN); s.anim(_a); }
    goBtn(s, W - 6.2 * IN, H - 0.85 * IN, STR.more || "Batafsil", true);
    body(0.8 * IN, 1.75 * IN, W - 7.8 * IN, 5.0 * IN);
  }
  credit(s, img, 0.8 * IN, H - 0.45 * IN, 3 * IN);
  return s;
}
function museumSection(t, d, n, total) {
  const s = new Slide(t.light), pw = 4.9 * IN;
  s.shape(0, 0, pw, H, { color: BLK });
  if (d._img) s.image(d._img, 0.75 * IN, 0.9 * IN, pw - 1.5 * IN, H - 1.8 * IN, ARCH);
  s.text(pw + 0.7 * IN, 1.2 * IN, 3 * IN, 0.4 * IN, [{ t: `${STR.section || "Bo‘lim"} ${d.num || 1}`, sz: 1300, b: true, color: t.text }], { inset: 0 });
  s.text(pw + 0.65 * IN, 1.55 * IN, 4 * IN, 2.0 * IN, [{ t: String(d.num || 1).padStart(2, "0"), sz: 11000, b: true, color: t.dark, font: "Georgia" }], { anchor: "t", inset: 0 });
  s.text(pw + 0.7 * IN, 3.75 * IN, W - pw - 1.3 * IN, 2.0 * IN, [{ t: d.title || "", sz: d.title?.length > 40 ? 3400 : 4200, b: true, color: t.dark, font: "Georgia" }], { anchor: "t", inset: 0 });
  dots(s, pw + 0.72 * IN, H - 1.0 * IN, t.dark);
  return s;
}
function museumHero(t, d, n, total) {
  const s = new Slide(t.light);
  s.image(d._img, W * 0.42, 0.45 * IN, W * 0.58 - 0.5 * IN, 4.6 * IN, RRECT);
  s.shape(0, 4.55 * IN, W, H - 4.55 * IN, { color: BLK });
  s.text(0.8 * IN, 0.45 * IN, 4.8 * IN, 0.3 * IN, [{ t: String(t._eb || ""), sz: 1100, b: true, color: t.text }], { inset: 0 });
  s.text(0.8 * IN, 0.8 * IN, W * 0.42 - 1.2 * IN, 3.5 * IN, [{ t: d.title, sz: 3400, b: true, color: t.dark, font: "Georgia" }], { anchor: "t", inset: 0 });
  const txt = d.text || (d.bullets || []).slice(0, 2).join(" ");
  s.text(0.8 * IN, 4.95 * IN, W - 4.6 * IN, 1.9 * IN, [{ t: txt, sz: txt.length > 200 ? 1500 : 1700, color: "EFEFEF" }], { anchor: "t", inset: 0 });
  (d._img.alts || []).slice(0, 2).forEach((a, i) => s.image(a, W - 3.3 * IN + i * 1.45 * IN, 4.8 * IN, 1.3 * IN, 1.3 * IN, CIRC));
  goBtn(s, W - 3.3 * IN, H - 0.95 * IN, STR.more || "Batafsil", true);
  s.text(W - 1.9 * IN, H - 0.45 * IN, 1.5 * IN, 0.3 * IN, [{ t: `${String(n).padStart(2, "0")} / ${String(total).padStart(2, "0")}`, sz: 1000, b: true, color: "BBBBBB", align: "r" }], { anchor: "ctr", inset: 0 });
  credit(s, d._img, W - 4.0 * IN, 0.12 * IN, 3.4 * IN);
  return s;
}
function museumGallery(t, d, n, total, items) {
  const s = new Slide(t.light);
  s.shape(0, 4.35 * IN, W, 1.25 * IN, { color: BLK });
  header(s, t, d.title, n, total);
  const k = items.length, gap = 0.45 * IN, x0 = 0.9 * IN, cw = (W - 2 * x0 - gap * (k - 1)) / k;
  items.forEach((it, i) => {
    const _a = s.mark(), cx = x0 + i * (cw + gap), aw = Math.min(cw, 3.4 * IN), ax = cx + (cw - aw) / 2;
    if (it._img) s.image(it._img, ax, 1.65 * IN, aw, 3.45 * IN, ARCH); else s.shape(ax, 1.65 * IN, aw, 3.45 * IN, { ...ARCH, color: "2A2A2A" });
    s.text(cx, 5.15 * IN, cw, 0.42 * IN, [{ t: it.name, sz: 1700, b: true, color: "FFFFFF", align: "ctr", font: "Georgia" }], { anchor: "ctr", inset: 0 });
    s.text(cx, 5.75 * IN, cw, 1.2 * IN, [{ t: it.text || "", sz: 1300, color: t.text, align: "ctr" }], { inset: 0 });
    s.anim(_a);
  });
  return s;
}
function museumEnd(t, d) {
  const s = new Slide(t.light);
  s.text(0.8 * IN, 0.7 * IN, 7 * IN, 1.6 * IN, [{ t: STR.thx || STR.thanks, sz: 6600, b: true, color: t.dark, font: "Georgia" }], { anchor: "b", inset: 0 });
  s.text(0.85 * IN, 2.35 * IN, 7 * IN, 0.9 * IN, [{ t: STR.thanks, sz: 1500, b: true, color: t.text }, { t: d.title, sz: 1300, color: t.muted, space: 300 }], { inset: 0 });
  s.shape(0, 3.7 * IN, W * 0.62, H - 3.7 * IN, { color: BLK });
  const imgs = [d._img, ...(d.slides || []).filter(x => x._img && ["image", "hero"].includes(x.layout)).map(x => x._img)].filter(Boolean).slice(0, 3);
  imgs.slice(0, 2).forEach((im, i) => s.image(im, 0.8 * IN + i * 1.95 * IN, 4.2 * IN, 1.75 * IN, 2.6 * IN, ARCH));
  if (imgs[2]) s.image(imgs[2], W * 0.62 + 0.4 * IN, 1.0 * IN, W * 0.38 - 1.0 * IN, 5.6 * IN, RRECT);
  if ((d._credits || []).length) s.text(4.9 * IN, 4.3 * IN, W * 0.62 - 5.3 * IN, 2.4 * IN, [{ t: `${STR.photos || "Fotosuratlar"}: ${d._credits.join(", ")}`, sz: 1000, color: "AAAAAA" }], { inset: 0 });
  goBtn(s, 4.9 * IN, H - 0.85 * IN, null, true);
  return s;
}

// ---- Fan foni bilan bosh / bo'lim / yakuniy slaydlar (har qanday mavzu uchun) ----
let CUR_BG = null;
const bgInk = bg => bg?.dark ? { main: "FFFFFF", sub: "E6E6EE", muted: "C8C8D4" } : { main: "2A2119", sub: "4A3F35", muted: "7A6E62" };
// Sarlavha eni — fondagi 3D buyumlarga tegmasin
const bgW = (bg, X, def) => Math.max(W * 0.4, Math.min(def, bg?.free ? bg.free * W - X - 0.2 * IN : def));
// Buyumlar matnga yaqin kelsa — chap tomonda fon rangidagi yumshoq parda (matn o'qilishi uchun)
const bgWash = (s, bg, X, Wt) => { if (!bg?.color || !bg.free || bg.free * W >= X + Wt + 0.15 * IN) return; const w = X + Wt + 1.4 * IN; s.shape(0, 0, w, H, { grad: [[0, bg.color, 88], [62, bg.color, 72], [100, bg.color, 0]], gradAng: 0 }); };
function bgTitle(t, d) {
  const bg = d._bg, ink = bgInk(bg), s = new Slide(t.light), X = 0.85 * IN, Wt = bgW(bg, X, W * 0.5);
  s.image(bg, 0, 0, W, H); s._full = true; bgWash(s, bg, X, Wt);
  s.text(X, 0.75 * IN, Wt, 0.4 * IN, [{ t: (STR.present || "Taqdimot").toUpperCase(), sz: 1200, b: true, color: t.accent }], { inset: 0, fit: false });
  const tl = String(d.title || "").length, tsz = tl > 60 ? 4000 : tl > 36 ? 4800 : 5800;
  s.text(X, 1.25 * IN, Wt, 3.1 * IN, [{ t: d.title, sz: tsz, b: true, color: ink.main, font: "Georgia" }], { anchor: "b", inset: 0 });
  s.shape(X, 4.55 * IN, 1.1 * IN, 0.06 * IN, { color: t.accent });
  s.text(X, 4.8 * IN, Wt, 1.2 * IN, [{ t: d.subtitle || "", sz: 2000, color: ink.sub }], { inset: 0 });
  return s;
}
function bgSection(t, d, n, total) {
  const bg = CUR_BG, ink = bgInk(bg), s = new Slide(t.light), X = 0.85 * IN, Wt = bgW(bg, X, W * 0.44);
  s.image(bg, 0, 0, W, H); s._full = true; bgWash(s, bg, X, Wt);
  s.text(X, 0.9 * IN, Wt, 0.4 * IN, [{ t: `${STR.section || "Bo‘lim"} ${d.num || 1}`.toUpperCase(), sz: 1300, b: true, color: t.accent }], { inset: 0, fit: false });
  s.text(X - 0.05 * IN, 1.3 * IN, Wt, 2.1 * IN, [{ t: String(d.num || 1).padStart(2, "0"), sz: 12000, b: true, color: ink.main, font: "Georgia" }], { anchor: "t", inset: 0, fit: false });
  s.text(X, 3.6 * IN, Wt, 2.0 * IN, [{ t: d.title || "", sz: d.title?.length > 40 ? 3600 : 4400, b: true, color: ink.main, font: "Georgia" }], { anchor: "t", inset: 0 });
  if (d.text || d.subtitle) s.text(X, 5.65 * IN, Wt, 0.9 * IN, [{ t: d.text || d.subtitle, sz: 1600, color: ink.sub }], { inset: 0 });
  s.text(W - 1.9 * IN, H - 0.45 * IN, 1.5 * IN, 0.3 * IN, [{ t: `${String(n).padStart(2, "0")} / ${String(total).padStart(2, "0")}`, sz: 1000, b: true, color: ink.muted, align: "r" }], { anchor: "ctr", inset: 0, fit: false });
  return s;
}
function bgEnd(t, d) {
  const bg = d._bgEnd || d._bg, ink = bgInk(bg), s = new Slide(t.light), X = 0.85 * IN, Wt = bgW(bg, X, W * 0.5);
  s.image(bg, 0, 0, W, H); s._full = true; bgWash(s, bg, X, Wt);
  s.text(X, 1.2 * IN, Wt, 1.8 * IN, [{ t: STR.thx || STR.thanks, sz: Wt < W * 0.42 ? 6000 : 7200, b: true, color: ink.main, font: "Georgia" }], { anchor: "b", inset: 0, fit: false });
  s.shape(X, 3.2 * IN, 1.1 * IN, 0.06 * IN, { color: t.accent });
  s.text(X, 3.45 * IN, Wt, 1.0 * IN, [{ t: STR.thanks, sz: 2000, b: true, color: ink.sub }, { t: d.title, sz: 1500, color: ink.muted, space: 400 }], { inset: 0 });
  if ((d._credits || []).length) s.text(X, H - 1.3 * IN, Wt, 0.9 * IN, [{ t: `${STR.photos || "Fotosuratlar"}: ${d._credits.join(", ")}`, sz: 900, color: ink.muted }], { inset: 0, fit: false });
  return s;
}

function parchTitle(t, d) {
  const s = new Slide(t.light), X = 0.9 * IN, Wt = W * 0.42;
  if (d._fade) { const ih = H, iw = Math.min(W * 0.62, ih * d._fade.w / d._fade.h); s.image(d._fade, W - iw, 0, iw, ih); }
  s.text(X, 0.9 * IN, Wt, 0.4 * IN, [{ t: (STR.present || "Taqdimot").toUpperCase(), sz: 1200, b: true, color: t.accent }], { inset: 0, fit: false });
  const tl = String(d.title || "").length, tsz = tl > 60 ? 4000 : tl > 36 ? 4800 : 5800;
  s.text(X, 1.35 * IN, Wt, 3.0 * IN, [{ t: d.title, sz: tsz, b: true, color: t.dark, font: "Georgia" }], { anchor: "b", inset: 0 });
  s.text(X, 4.55 * IN, 0.4 * IN, 0.4 * IN, [{ t: "◆", sz: 1600, color: t.accent }], { inset: 0, fit: false });
  s.shape(X + 0.45 * IN, 4.74 * IN, 1.6 * IN, 0.03 * IN, { color: t.accent });
  s.text(X, 5.05 * IN, Wt, 1.2 * IN, [{ t: d.subtitle || "", sz: 2000, b: true, color: "8A5A2B" }], { inset: 0 });
  return s;
}

function titleSlide(t, d) {
  if (d._bg) return bgTitle(t, d);
  if (t.style === "cinema") return cineTitle(t, d);
  if (t.style === "dk") return dkTitle(t, d);
  if (t.style === "parchment") return parchTitle(t, d);
  if (t.style === "museum") return museumTitle(t, d);
  const s = new Slide(t.dark);
  const tl = String(d.title || "").length, tsz = tl > 70 ? 3800 : tl > 45 ? 4400 : 5200;
  if (d._img) {
    s.image(d._img, 0, 0, W, H);
    s.grad(0, 0, W, H, [[0, t.dark, 96], [55, t.dark, 80], [100, t.dark, 15]], 0);
    s.grad(0, H * 0.55, W, H * 0.45, [[0, "000000", 0], [100, "000000", 45]], 90);
    credit(s, d._img, W - 3.3 * IN, H - 0.55 * IN, 3 * IN, true);
  } else {
    s.shape(W * 0.62, -1.5 * IN, 6 * IN, 6 * IN, { geom: "ellipse", color: t.accent, alpha: 14 });
    s.shape(W * 0.72, 3.6 * IN, 4.5 * IN, 4.5 * IN, { geom: "ellipse", color: "FFFFFF", alpha: 6 });
  }
  s.shape(0.9 * IN, 2.2 * IN, 1.4 * IN, 0.09 * IN, { color: t.accent });
  s.text(0.85 * IN, 2.4 * IN, W * 0.62, 2.3 * IN, [{ t: d.title, sz: tsz, b: true, color: "FFFFFF", font: "Georgia" }], { anchor: "t" });
  s.text(0.9 * IN, 4.85 * IN, W * 0.58, 0.9 * IN, [{ t: d.subtitle || "", sz: 2000, color: t.sub }]);
  s.shape(0, H - 0.14 * IN, W, 0.14 * IN, { color: t.accent });
  return s;
}

// Butun slayd rasm, pastda sarlavha va qisqa izoh
function heroSlide(t, d, n, total) {
  if (!d._img) return imageSlide(t, { ...d, bullets: d.bullets || (d.text ? [d.text] : []) }, n, total);
  if (t.style === "museum") return museumHero(t, d, n, total);
  const s = new Slide(t.dark);
  s.image(d._img, 0, 0, W, H);
  s.grad(0, H * 0.3, W, H * 0.7, [[0, "000000", 0], [55, "000000", 55], [100, "000000", 85]], 90);
  s.shape(0.9 * IN, H - 2.75 * IN, 1.2 * IN, 0.08 * IN, { color: t.accent });
  s.text(0.85 * IN, H - 2.65 * IN, W - 1.7 * IN, 1.0 * IN, [{ t: d.title, sz: 3600, b: true, color: "FFFFFF", font: "Georgia" }], { anchor: "b" });
  const txt = d.text || (d.bullets || []).slice(0, 2).join(" ");
  s.text(0.9 * IN, H - 1.6 * IN, W - 2.8 * IN, 1.1 * IN, [{ t: txt, sz: txt.length > 160 ? 1600 : 1800, color: "F1F1F1" }]);
  s.text(W - 1.9 * IN, H - 0.55 * IN, 1.5 * IN, 0.4 * IN, [{ t: `${n} / ${total}`, sz: 1100, color: "DDDDDD", align: "r" }], { anchor: "ctr" });
  credit(s, d._img, W - 3.4 * IN, 0.15 * IN, 3.1 * IN, true);
  return s;
}

// 3 ta rasm-kartochka: shaxslar, obidalar, buyumlar
function gallerySlide(t, d, n, total) {
  const items = (d.items || []).filter(x => x?.name).slice(0, 3);
  if (items.length < 2) return imageSlide(t, { title: d.title, bullets: items.map(x => `${x.name} — ${x.text || ""}`) }, n, total);
  if (t.style === "museum") return museumGallery(t, d, n, total, items);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const k = items.length, gap = 0.4 * IN, x0 = 0.75 * IN, cw = (W - 2 * x0 - gap * (k - 1)) / k, y = 1.75 * IN, ih = 3.0 * IN;
  items.forEach((it, i) => {
    const _a = s.mark();
    const cx = x0 + i * (cw + gap);
    s.shape(cx, y, cw, 4.75 * IN, { geom: "roundRect", color: "FFFFFF", line: t.soft, adj: '<a:gd name="adj" fmla="val 5000"/>' });
    if (it._img) s.image(it._img, cx + 0.12 * IN, y + 0.12 * IN, cw - 0.24 * IN, ih, { r: 5000, lineW: 0 });
    else {
      s.shape(cx + 0.12 * IN, y + 0.12 * IN, cw - 0.24 * IN, ih, { geom: "roundRect", color: i % 2 ? t.accent : t.dark, adj: '<a:gd name="adj" fmla="val 5000"/>' });
      s.text(cx + 0.12 * IN, y + 0.12 * IN, cw - 0.24 * IN, ih, [{ t: String(it.name).slice(0, 1).toUpperCase(), sz: 9000, b: true, color: "FFFFFF", align: "ctr", font: "Georgia" }], { anchor: "ctr" });
    }
    s.text(cx + 0.2 * IN, y + ih + 0.2 * IN, cw - 0.4 * IN, 0.55 * IN, [{ t: it.name, sz: 2200, b: true, color: t.dark, align: "ctr" }], { anchor: "ctr" });
    s.shape(cx + cw / 2 - 0.35 * IN, y + ih + 0.8 * IN, 0.7 * IN, 0.05 * IN, { color: t.accent });
    s.text(cx + 0.2 * IN, y + ih + 0.9 * IN, cw - 0.4 * IN, 1.0 * IN, [{ t: it.text || "", sz: 1700, color: t.text, align: "ctr" }]);
    s.anim(_a);
  });
  if (items.some(it => it._img?.src === "wiki")) credit(s, { src: "wiki" }, W - 3.4 * IN, H - 0.55 * IN, 1.4 * IN + 0.6 * IN);
  return s;
}

// DK sahifasi: chapda kesilgan obyekt/rasm va izoh, o'ngda kirish matni + qisqa faktlar
function dkImage(t, d, n, total, bullets) {
  const s = new Slide(t.light); header(s, t, d.title, n, total);
  const im = d._img, cut = im.ext === "png" || im.glb, right = n % 2 === 0;
  const iw = W * 0.5, ih = 4.75 * IN, ix = right ? W - iw - 0.6 * IN : 0.6 * IN, iy = 1.65 * IN;
  { const _a = s.mark(); if (cut && !im.glb) { const k = Math.min(iw / im.w, ih / im.h), w2 = im.w * k, h2 = im.h * k; s.image(im, ix + (iw - w2) / 2, iy + (ih - h2) / 2, w2, h2); } else s.image(im, ix, iy, iw, ih); s.anim(_a); }
  if (!im.glb) s.text(ix, iy + ih + 0.05 * IN, iw, 0.3 * IN, [{ t: `▲ ${d.caption || d.title}`, sz: 1000, i: true, color: t.muted }], { anchor: "t", inset: 0, fit: false });
  const tx = right ? 0.7 * IN : ix + iw + 0.45 * IN, tw = W - iw - 1.75 * IN; let y = 1.7 * IN;
  const [intro, ...rest] = bullets;
  if (intro) { const _a = s.mark(); s.text(tx, y, tw, 1.5 * IN, [{ t: intro, sz: 2000, color: t.dark }], { anchor: "t", inset: 0 }); s.anim(_a); y += 1.6 * IN; }
  const fact = d.natija || (rest.length > 2 ? rest.pop() : null), bh = (fact ? 4.45 : 5.2) * IN - (y - 1.7 * IN);
  if (rest.length) { const _a = s.mark(); s.text(tx, y, tw, bh, rest.map(b => ({ t: b, sz: 1700, color: t.text, bullet: t.accent, space: 900 })), { anchor: "t", inset: 0 }); s.anim(_a); }
  if (fact) { const _a = s.mark(), fy = H - 1.75 * IN; s.shape(tx, fy, tw, 1.1 * IN, { color: t.sub }); s.shape(tx, fy, 0.08 * IN, 1.1 * IN, { color: t.accent });
    s.text(tx + 0.25 * IN, fy + 0.08 * IN, tw - 0.4 * IN, 0.3 * IN, [{ t: STR.fact || "BILASIZMI?", sz: 1000, b: true, color: t.accent }], { inset: 0, fit: false });
    s.text(tx + 0.25 * IN, fy + 0.38 * IN, tw - 0.4 * IN, 0.68 * IN, [{ t: fact, sz: 1500, color: t.dark }], { anchor: "t", inset: 0 }); s.anim(_a); }
  return s;
}
function dkTitle(t, d) {
  const s = new Slide("FFFFFF"), X = 0.8 * IN, has = !!d._img, Wt = has ? W * 0.46 : W - 1.6 * IN;
  s.shape(0, 0, W, 0.16 * IN, { color: t.accent });
  if (has) s.image(d._img, W * 0.52, 0.75 * IN, W * 0.43, H - 1.5 * IN);
  s.shape(X, 1.25 * IN, 1.9 * IN, 0.42 * IN, { color: t.accent });
  s.text(X, 1.25 * IN, 1.9 * IN, 0.42 * IN, [{ t: (STR.present || "Taqdimot").toUpperCase(), sz: 1200, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0, fit: false });
  const tl = String(d.title || "").length, lw = Math.max(...String(d.title || "").split(/\s+/).map(w => w.length), 1);
  s.text(X, 1.9 * IN, Wt, 3.0 * IN, [{ t: d.title, sz: Math.min(tl > 60 ? 4000 : tl > 36 ? 4800 : 5600, Math.floor(Wt / IN * 72 / (lw * 0.62)) * 100), b: true, color: t.dark, font: "Arial" }], { anchor: "t", inset: 0 });
  s.line(X, 5.15 * IN, X + Wt, 5.15 * IN, t.soft, 12700);
  s.text(X, 5.3 * IN, Wt, 0.9 * IN, [{ t: d.subtitle || "", sz: 1800, color: t.muted }], { inset: 0 });
  s._full = true; return s;
}
function dkSection(t, d, n, total) {
  const s = new Slide("FFFFFF"), pw = d._img ? W * 0.42 : W;
  s.shape(0, 0, pw, H, { color: t.accent });
  s.text(0.8 * IN, 1.0 * IN, pw - 1.4 * IN, 0.4 * IN, [{ t: `${STR.section || "Bo‘lim"}`.toUpperCase(), sz: 1300, b: true, color: "FFFFFF" }], { inset: 0, fit: false });
  s.text(0.75 * IN, 1.4 * IN, pw - 1.4 * IN, 2.2 * IN, [{ t: String(d.num || 1).padStart(2, "0"), sz: 13000, b: true, color: "FFFFFF", font: "Arial" }], { anchor: "t", inset: 0, fit: false });
  s.text(0.8 * IN, 3.9 * IN, pw - 1.4 * IN, 2.2 * IN, [{ t: d.title, sz: 3400, b: true, color: "FFFFFF", font: "Arial" }], { anchor: "t", inset: 0 });
  if (d._img) s.image(d._img, pw + 0.5 * IN, 0.8 * IN, W - pw - 1.0 * IN, H - 1.6 * IN);
  s._full = true; return s;
}
function dkEnd(t, d) {
  const s = new Slide("FFFFFF");
  s.shape(0, 0, W, 0.16 * IN, { color: t.accent });
  s.text(0.8 * IN, 2.1 * IN, W - 1.6 * IN, 1.6 * IN, [{ t: STR.thx || STR.thanks, sz: 7600, b: true, color: t.dark, align: "ctr", font: "Arial" }], { anchor: "b", inset: 0, fit: false });
  s.shape(W / 2 - 0.7 * IN, 3.95 * IN, 1.4 * IN, 0.09 * IN, { color: t.accent });
  s.text(0.8 * IN, 4.25 * IN, W - 1.6 * IN, 1 * IN, [{ t: STR.thanks, sz: 2000, b: true, color: t.muted, align: "ctr" }, { t: d.title, sz: 1500, color: t.muted, align: "ctr", space: 400 }], { inset: 0 });
  s._full = true; return s;
}
function imageSlide(t, d, n, total) {
  const s = new Slide(t.light);
  const bullets = (d.bullets || []).slice(0, 5);
  const sz = bulletSize(bullets);
  if (t.style === "dk" && d._img && d._img.src !== "drawn") return dkImage(t, d, n, total, bullets);
  if (t.style === "museum" && d._img && d._img.src !== "drawn") return museumImage(t, d, n, total, bullets, sz);
  if (t.style === "parchment" && d._fade) { // rasm o'ngda fonga eriydi, matn chapda
    header(s, t, d.title, n, total);
    const ih = H - 1.2 * IN, iw = Math.min(W * 0.58, ih * d._fade.w / d._fade.h);
    s.image(d._fade, W - iw, 1.2 * IN, iw, ih);
    const tw = W - iw - 0.5 * IN, top = 1.65 * IN, bh = (d.natija ? H - 1.45 * IN : H - 0.75 * IN) - top;
    if (d._icons) iconRows(s, t, 0.8 * IN, top, tw, bh, bullets, d._icons, sz - 100);
    else { const _a = s.mark(); s.text(0.8 * IN, top, tw, bh, bullets.map(b => ({ t: b, sz, color: t.text, bullet: t.accent, space: 1200 }))); s.anim(_a); }
    if (d.natija) { const _a = s.mark(); infoBar(s, t, 0.8 * IN, H - 1.2 * IN, W - 1.6 * IN, 0.62 * IN, STR.natija || "Natija", d.natija, "natija"); s.anim(_a); }
    return s;
  }
  if (d._img?.src === "drawn") { // AI tushuntiruvchi chizma: rasm to'liq (kesilmaydi), yonida ikonkali punktlar
    header(s, t, d.title, n, total);
    const right = n % 2 === 0, ar = (d._img.w || 4) / (d._img.h || 3), ih = 5.35 * IN, iw = Math.min(ih * ar, W * 0.56), ih2 = iw / ar;
    const ix = right ? W - iw - 0.55 * IN : 0.55 * IN, iy = 1.5 * IN + (ih - ih2) / 2;
    s.shape(ix - 0.08 * IN, iy - 0.08 * IN, iw + 0.16 * IN, ih2 + 0.16 * IN, { geom: "roundRect", color: "FFFFFF", line: t.soft, adj: '<a:gd name="adj" fmla="val 4000"/>' });
    { const _a = s.mark(); s.image(d._img, ix, iy, iw, ih2, {}); s.anim(_a); }
    const tx = right ? 0.7 * IN : ix + iw + 0.45 * IN, tw = W - iw - 1.75 * IN, bsz = Math.min(sz - 200, bullets.join("").length > 360 ? 1500 : 1700);
    if (d._icons) iconRows(s, t, tx, 1.6 * IN, tw, 5.2 * IN, bullets, d._icons, bsz);
    else { const _a = s.mark(); s.text(tx, 1.7 * IN, tw, 5.0 * IN, bullets.map(b => ({ t: b, sz: bsz, color: t.text, bullet: t.accent, space: 1200 }))); s.anim(_a); }
  } else if (d._img && n % 3 === 2) { // ramkali rasm varianti
    const right = n % 2 === 0, iw = W * 0.4, ih = 4.9 * IN, ix = right ? W - iw - 0.7 * IN : 0.7 * IN, iy = 1.55 * IN;
    header(s, t, d.title, n, total);
    s.shape(right ? ix + 0.25 * IN : ix - 0.25 * IN, iy + 0.25 * IN, iw, ih, { geom: "roundRect", color: t.accent, alpha: 35, adj: '<a:gd name="adj" fmla="val 6000"/>' });
    s.image(d._img, ix, iy, iw, ih, {});
    const tx = right ? 0.8 * IN : ix + iw + 0.6 * IN, tw = W - iw - 2.1 * IN;
    if (d._icons) iconRows(s, t, tx, 1.65 * IN, tw, 5.0 * IN, bullets, d._icons, sz - 100);
    else { const _a = s.mark();
    s.text(tx, 1.75 * IN, tw, 4.9 * IN, bullets.map(b => ({ t: b, sz, color: t.text, bullet: t.accent, space: 1400 })));
    s.anim(_a); }
    credit(s, d._img, ix, iy + ih + 0.05 * IN, iw);
  } else if (d._img) {
    const right = n % 2 === 1, iw = W * 0.42;
    const ix = right ? W - iw : 0, tx = right ? 0.8 * IN : iw + 0.6 * IN, tw = W - iw - 1.4 * IN;
    s.image(d._img, ix, 0, iw, H);
    s.shape(right ? ix : ix + iw - 0.1 * IN, 0, 0.1 * IN, H, { color: t.accent });
    s.shape(tx, 0.75 * IN, 0.12 * IN, 0.75 * IN, { color: t.accent });
    s.text(tx + 0.25 * IN, 0.55 * IN, tw - 0.25 * IN, 1.15 * IN, [{ t: d.title, sz: 3000, b: true, color: t.dark, font: "Georgia" }], { anchor: "ctr" });
    if (d._icons) iconRows(s, t, tx, 1.85 * IN, tw, 5.0 * IN, bullets, d._icons, sz - 100);
    else { const _a = s.mark();
    s.text(tx, 1.95 * IN, tw, 4.9 * IN, bullets.map(b => ({ t: b, sz, color: t.text, bullet: t.accent, space: 1400 })));
    s.anim(_a); }
    s.text(right ? tx : W - 1.9 * IN, H - 0.55 * IN, 1.5 * IN, 0.4 * IN, [{ t: `${n} / ${total}`, sz: 1100, color: t.muted, align: right ? "l" : "r" }], { anchor: "ctr" });
    credit(s, d._img, ix + iw - 3.1 * IN, H - 0.45 * IN, 2.95 * IN, true);
  } else {
    header(s, t, d.title, n, total);
    s.shape(0.8 * IN, 1.75 * IN, W - 1.6 * IN, 4.75 * IN, { geom: "roundRect", color: "FFFFFF", line: t.soft, adj: '<a:gd name="adj" fmla="val 4000"/>' });
    s.shape(0.8 * IN, 1.75 * IN, 0.12 * IN, 4.75 * IN, { color: t.accent });
    if (d._icons) iconRows(s, t, 1.3 * IN, 1.85 * IN, W - 2.6 * IN, 4.55 * IN, bullets, d._icons, sz + 100);
    else { const _a = s.mark();
    s.text(1.3 * IN, 1.95 * IN, W - 2.6 * IN, 4.4 * IN, bullets.map(b => ({ t: b, sz: sz + 200, color: t.text, bullet: t.accent, space: 1600 })));
    s.anim(_a); }
  }
  return s;
}

function timelineSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const ev = (d.events || []).slice(0, 6);
  if (ev.filter(e => e._img).length >= 2) return photoTimeline(s, t, ev);
  const k = Math.max(ev.length, 1), x0 = 0.9 * IN, x1 = W - 0.9 * IN, ly = 3.55 * IN;
  const step = (x1 - x0) / k;
  s.shape(x0, ly - 0.04 * IN, x1 - x0, 0.08 * IN, { color: t.soft });
  ev.forEach((e, i) => {
    const _a = s.mark();
    const cx = x0 + step * (i + 0.5), r = 0.22 * IN;
    const up = i % 2 === 0;
    s.shape(cx - r, ly - r, 2 * r, 2 * r, { geom: "ellipse", color: i % 2 ? t.dark : t.accent, line: "FFFFFF", lineW: 38100 });
    s.line(cx, up ? ly - 1.15 * IN : ly + r, cx, up ? ly - r : ly + 1.15 * IN, t.soft, 19050);
    const bw = step - 0.15 * IN;
    s.text(cx - bw / 2, up ? 1.75 * IN : ly + 1.2 * IN, bw, 0.6 * IN, [{ t: e.year, sz: 2800, b: true, color: i % 2 ? t.dark : t.accent, align: "ctr" }], { anchor: up ? "b" : "t" });
    s.text(cx - bw / 2, up ? ly + 0.4 * IN : ly + 1.8 * IN, bw, 1.4 * IN, [{ t: e.text, sz: k > 4 ? 1700 : 1900, color: t.text, align: "ctr" }]);
    s.anim(_a);
  });
  return s;
}

// Rasmli vaqt chizig'i: har sana ustida dumaloq rasm
function photoTimeline(s, t, ev) {
  const k = ev.length, x0 = 0.8 * IN, x1 = W - 0.8 * IN, step = (x1 - x0) / k, ly = 3.55 * IN, ps = Math.min(1.45 * IN, step - 0.35 * IN);
  s.shape(x0, ly - 0.05 * IN, x1 - x0, 0.1 * IN, { color: t.soft });
  ev.forEach((e, i) => {
    const _a = s.mark(), cx = x0 + step * (i + 0.5), col = i % 2 ? t.dark : t.accent;
    if (e._img) { s.shape(cx - ps / 2 - 0.05 * IN, ly - 0.35 * IN - ps - 0.05 * IN, ps + 0.1 * IN, ps + 0.1 * IN, { geom: "ellipse", color: col }); s.image(e._img, cx - ps / 2, ly - 0.35 * IN - ps, ps, ps, { r: 50000, lineW: 0 }); s.shapes[s.shapes.length - 1] = s.shapes[s.shapes.length - 1].replace('prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 50000"/></a:avLst>', 'prst="ellipse"><a:avLst/>'); }
    else { s.shape(cx - ps / 2, ly - 0.35 * IN - ps, ps, ps, { geom: "ellipse", color: col, alpha: 18 }); s.text(cx - ps / 2, ly - 0.35 * IN - ps, ps, ps, [{ t: "✦", sz: 3200, color: col, align: "ctr" }], { anchor: "ctr", inset: 0, fit: false }); }
    s.shape(cx - 0.17 * IN, ly - 0.17 * IN, 0.34 * IN, 0.34 * IN, { geom: "ellipse", color: col, line: "FFFFFF", lineW: 38100 });
    s.text(cx - step / 2, ly + 0.3 * IN, step, 0.55 * IN, [{ t: e.year, sz: 2400, b: true, color: col, align: "ctr" }], { anchor: "t" });
    s.text(cx - step / 2 + 0.05 * IN, ly + 0.85 * IN, step - 0.1 * IN, 2.2 * IN, [{ t: e.text, sz: k > 4 ? 1500 : 1700, color: t.text, align: "ctr" }]);
    s.anim(_a);
  });
  return s;
}

function statsSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const st = (d.stats || []).slice(0, 4), k = Math.max(st.length, 1);
  const gap = 0.35 * IN, x0 = 0.8 * IN, cw = (W - 2 * x0 - gap * (k - 1)) / k, y = 2.1 * IN, ch = 3.9 * IN;
  st.forEach((x, i) => {
    const _a = s.mark();
    const cx = x0 + i * (cw + gap), dark = i % 2 === 0;
    s.shape(cx, y, cw, ch, { geom: "roundRect", color: dark ? t.dark : "FFFFFF", line: dark ? null : t.soft, adj: '<a:gd name="adj" fmla="val 6000"/>' });
    s.shape(cx + cw * 0.3, y + 0.45 * IN, cw * 0.4, 0.07 * IN, { color: t.accent });
    s.text(cx + 0.1 * IN, y + 0.75 * IN, cw - 0.2 * IN, 1.5 * IN, [{ t: x.value, sz: k > 3 ? 4000 : 4800, b: true, color: dark ? "FFFFFF" : t.dark, align: "ctr", font: "Georgia" }], { anchor: "ctr" });
    s.text(cx + 0.15 * IN, y + 2.3 * IN, cw - 0.3 * IN, 1.4 * IN, [{ t: x.label, sz: 2000, color: dark ? t.sub : t.muted, align: "ctr" }]);
    s.anim(_a);
  });
  return s;
}

function chartSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const items = (d.items || []).filter(i => isFinite(num(i.value)) && i.label).slice(0, 8);
  if (!items.length) return imageSlide(t, { title: d.title, bullets: d.bullets || [] }, n, total);
  const vals = items.map(i => num(i.value)), max = Math.max(...vals);
  if (d.unit) s.text(0.9 * IN, 1.55 * IN, 8 * IN, 0.45 * IN, [{ t: d.unit, sz: 1400, i: true, color: t.muted }]);
  const _a = s.mark();
  s.chart({ type: "col", name: d.unit || d.title || "", labels: items.map(i => String(i.label)), values: vals, colors: [t.dark, t.accent], highlight: vals.indexOf(max), text: t.text, muted: t.muted, grid: t.soft, unit: d.unit }, 0.8 * IN, 2.0 * IN, W - 1.6 * IN, H - 2.55 * IN);
  s.anim(_a);
  return s;
}

function comparisonSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const cols = [d.left || {}, d.right || {}], gap = 0.5 * IN, x0 = 0.8 * IN, cw = (W - 2 * x0 - gap) / 2;
  cols.forEach((c, i) => {
    const _a = s.mark();
    const cx = x0 + i * (cw + gap), col = i ? t.accent : t.dark;
    s.shape(cx, 1.8 * IN, cw, 4.7 * IN, { geom: "roundRect", color: "FFFFFF", line: t.soft, adj: '<a:gd name="adj" fmla="val 4000"/>' });
    s.shape(cx, 1.8 * IN, cw, 0.85 * IN, { geom: "round2SameRect", color: col, adj: '<a:gd name="adj1" fmla="val 30000"/><a:gd name="adj2" fmla="val 0"/>' });
    s.text(cx + 0.2 * IN, 1.8 * IN, cw - 0.4 * IN, 0.85 * IN, [{ t: c.title || "", sz: 2200, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr" });
    s.text(cx + 0.3 * IN, 2.8 * IN, cw - 0.6 * IN, 3.6 * IN, (c.bullets || []).slice(0, 4).map(b => ({ t: b, sz: 2000, color: t.text, bullet: col, space: 1400 })));
    s.anim(_a);
  });
  s.shape(W / 2 - 0.35 * IN, 3.8 * IN, 0.7 * IN, 0.7 * IN, { geom: "ellipse", color: t.light, line: t.soft, lineW: 19050 });
  s.text(W / 2 - 0.35 * IN, 3.8 * IN, 0.7 * IN, 0.7 * IN, [{ t: "VS", sz: 1600, b: true, color: t.muted, align: "ctr" }], { anchor: "ctr", inset: 0 });
  return s;
}

function tableSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const cols = (d.columns || []).slice(0, 4).map(String);
  const nc = Math.max(cols.length, ...(d.rows || []).map(r => (r || []).length), 1);
  const rows = (d.rows || []).filter(Array.isArray).slice(0, 6);
  const x0 = 0.7 * IN, tw = W - 2 * x0, y0 = 1.75 * IN, hh = 0.7 * IN;
  const rh = Math.min(0.95 * IN, (6.75 * IN - y0 - hh) / Math.max(rows.length, 1));
  const lens = Array.from({ length: nc }, (_, c) => Math.max(4, ...[cols[c] || "", ...rows.map(r => String(r[c] ?? ""))].map(x => Math.min(60, x.length))));
  const sum = lens.reduce((a, b) => a + b, 0), cw = lens.map(l => tw * Math.max(0.14, l / sum));
  const k = tw / cw.reduce((a, b) => a + b, 0); for (let i = 0; i < nc; i++) cw[i] *= k;
  // Butun jadval uchun bitta shrift o'lchami: eng sig'maydigan katakka qarab
  let fs = 2000;
  const cellFits = sz => rows.every(r => cw.every((w, c) => measure([{ t: String(r[c] ?? ""), sz, b: c === 0 }], w, 64008, 1) <= rh));
  while (fs > 1000 && !cellFits(fs)) fs -= 100;
  let x = x0;
  for (let c = 0; c < nc; c++) {
    s.shape(x, y0, cw[c], hh, { color: c % 2 ? t.accent : t.dark, line: "FFFFFF", lineW: 19050 });
    s.text(x, y0, cw[c], hh, [{ t: cols[c] || "", sz: Math.min(1800, fs + 100), b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 45720, fit: false });
    rows.forEach((r, ri) => {
      const y = y0 + hh + ri * rh;
      s.shape(x, y, cw[c], rh, { color: ri % 2 ? t.soft : "FFFFFF", line: "FFFFFF", lineW: 19050 });
      s.text(x, y, cw[c], rh, [{ t: String(r[c] ?? ""), sz: fs, b: c === 0, color: c === 0 ? t.dark : t.text, align: c === 0 ? "l" : "ctr" }], { anchor: "ctr", inset: 64008, fit: false });
    });
    x += cw[c];
  }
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

function parchEnd(t, d) {
  const s = new Slide(t.light), X = 0.9 * IN, Wt = W * 0.42;
  if (d._fade) { const ih = H, iw = Math.min(W * 0.62, ih * d._fade.w / d._fade.h); s.image(d._fade, W - iw, 0, iw, ih); }
  s.text(X, 1.3 * IN, Wt, 1.8 * IN, [{ t: STR.thx || STR.thanks, sz: 7200, b: true, color: t.dark, font: "Georgia" }], { anchor: "b", inset: 0, fit: false });
  s.text(X, 3.3 * IN, 0.4 * IN, 0.4 * IN, [{ t: "◆", sz: 1600, color: t.accent }], { inset: 0, fit: false });
  s.shape(X + 0.45 * IN, 3.49 * IN, 1.6 * IN, 0.03 * IN, { color: t.accent });
  s.text(X, 3.8 * IN, Wt, 1.0 * IN, [{ t: STR.thanks, sz: 2000, b: true, color: "8A5A2B" }, { t: d.title, sz: 1500, color: t.muted, space: 400 }], { inset: 0 });
  if ((d._credits || []).length) s.text(X, H - 1.3 * IN, Wt, 0.9 * IN, [{ t: `${STR.photos || "Fotosuratlar"}: ${d._credits.join(", ")}`, sz: 900, color: t.muted }], { inset: 0, fit: false });
  return s;
}
function endSlide(t, d) {
  if (d._bgEnd || d._bg) return bgEnd(t, d);
  if (t.style === "cinema") return cineEnd(t, d);
  if (t.style === "dk") return dkEnd(t, d);
  if (t.style === "parchment") return parchEnd(t, d);
  if (t.style === "museum") return museumEnd(t, d);
  const s = new Slide(t.dark);
  if (d._img) { s.image(d._img, 0, 0, W, H); s.grad(0, 0, W, H, [[0, t.dark, 88], [100, t.dark, 70]], 90); }
  s.shape(W / 2 - 0.6 * IN, 2.55 * IN, 1.2 * IN, 0.07 * IN, { color: t.accent });
  s.text(0.9 * IN, 2.8 * IN, W - 1.8 * IN, 1.3 * IN, [{ t: STR.thanks, sz: 4400, b: true, color: "FFFFFF", align: "ctr", font: "Georgia" }], { anchor: "ctr" });
  s.text(0.9 * IN, 4.1 * IN, W - 1.8 * IN, 0.7 * IN, [{ t: d.title, sz: 2000, color: t.sub, align: "ctr" }]);
  if ((d._credits || []).length) s.text(0.9 * IN, H - 0.9 * IN, W - 1.8 * IN, 0.6 * IN, [{ t: `${STR.photos || "Fotosuratlar"}: ${d._credits.join(", ")}`, sz: 1000, color: "C8CED8", align: "ctr" }]);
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
    const _a = s.mark();
    const cx = x0 + i * (cw + gap), col = i % 2 ? t.accent : t.dark;
    s.shape(cx, y, cw, ch, { geom: i === 0 ? "homePlate" : "chevron", color: col, adj: '<a:gd name="adj" fmla="val 30000"/>' });
    s.text(cx + (i === 0 ? 0.15 : 0.45) * IN, y, cw - 0.75 * IN, ch, [{ t: x.name || "", sz: k > 4 ? 1600 : 1800, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
    const r = 0.32 * IN;
    s.shape(cx + cw / 2 - r, y + ch + 0.3 * IN, 2 * r, 2 * r, { geom: "ellipse", color: "FFFFFF", line: col, lineW: 28575 });
    s.text(cx + cw / 2 - r, y + ch + 0.3 * IN, 2 * r, 2 * r, [{ t: String(i + 1), sz: 1800, b: true, color: col, align: "ctr" }], { anchor: "ctr", inset: 0 });
    s.text(cx + 0.05 * IN, y + ch + 1.05 * IN, cw - 0.1 * IN, 2.6 * IN, [{ t: x.text || "", sz: k > 4 ? 1500 : 1700, color: t.text, align: "ctr" }]);
    s.anim(_a);
  });
  return s;
}

function causeEffectSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const colW = 3.75 * IN, top = 1.95 * IN, bottom = 6.6 * IN;
  const lists = [[d.causes || [], 0.6 * IN, STR.causes, t.dark], [d.effects || [], W - 0.6 * IN - colW, STR.effects, t.accent]];
  for (const [items, x, label, col] of lists) {
    s.text(x, top - 0.1 * IN, colW, 0.45 * IN, [{ t: label, sz: 1500, b: true, color: col, align: "ctr" }], { anchor: "ctr" });
    const it = items.slice(0, 3), k = Math.max(it.length, 1), gap = 0.18 * IN;
    const bh = (bottom - (top + 0.5 * IN) - gap * (k - 1)) / k;
    it.forEach((c, i) => {
      const _a = s.mark();
      const by = top + 0.5 * IN + i * (bh + gap);
      s.shape(x, by, colW, bh, { geom: "roundRect", color: "FFFFFF", line: col, lineW: 19050, adj: '<a:gd name="adj" fmla="val 10000"/>' });
      s.shape(x, by, 0.1 * IN, bh, { color: col });
      s.text(x + 0.2 * IN, by, colW - 0.3 * IN, bh, [{ t: c, sz: 1600, color: t.text }], { anchor: "ctr" });
      s.anim(_a);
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
    const _a = s.mark();
    const cx = x0 + i * (cw + gap);
    s.line(cx + cw / 2, busY, cx + cw / 2, cy, t.muted, 19050);
    s.shape(cx, cy, cw, 0.75 * IN, { geom: "round2SameRect", color: t.accent, adj: '<a:gd name="adj1" fmla="val 25000"/><a:gd name="adj2" fmla="val 0"/>' });
    s.text(cx + 0.05 * IN, cy, cw - 0.1 * IN, 0.75 * IN, [{ t: c.name || "", sz: k > 4 ? 1500 : 1700, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 45720 });
    const bh = Math.min(2.6 * IN, 6.65 * IN - cy - 0.75 * IN);
    s.shape(cx, cy + 0.75 * IN, cw, bh, { color: "FFFFFF", line: t.soft });
    s.text(cx + 0.08 * IN, cy + 0.8 * IN, cw - 0.16 * IN, bh - 0.1 * IN, [{ t: c.text || "", sz: k > 4 ? 1500 : 1700, color: t.text, align: "ctr" }]);
    s.anim(_a);
  });
  return s;
}

// ---------------- Tilga bog'liq qat'iy matnlar ----------------
export const STRINGS = {
  uz:  { solved: "Misol", definition: "Ta'rif", example: "Hayotiy misol", case: "Keys", credit: "Rasm: Wikimedia Commons", thanks: "E’tiboringiz uchun rahmat!", causes: "SABABLAR", effects: "OQIBATLAR", quiz: "Mavzu bo‘yicha test", answers: "Test javoblari", q: "savol", answer: "Javob", think: "O‘ylab ko‘ring", plan: "Dars rejasi", closing: "Reflektsiya va uyga vazifa", refl: "Reflektsiya", home: "Uyga vazifa", section: "Bo‘lim", photos: "Fotosuratlar", present: "Taqdimot", doWhat: "O'quvchilar nima qiladi?", fact: "BILASIZMI?", inside: "Ichki tuzilishi", parts: "ta asosiy qism", venn: "Eyler-Venn diagrammasi", swot: "SWOT tahlil", more: "Batafsil", thx: "Rahmat!" },
  uzc: { solved: "Мисол", definition: "Таъриф", example: "Ҳаётий мисол", case: "Кейс", credit: "Расм: Wikimedia Commons", thanks: "Эътиборингиз учун раҳмат!", causes: "САБАБЛАР", effects: "ОҚИБАТЛАР", quiz: "Мавзу бўйича тест", answers: "Тест жавоблари", q: "савол", answer: "Жавоб", think: "Ўйлаб кўринг", plan: "Дарс режаси", closing: "Рефлексия ва уйга вазифа", refl: "Рефлексия", home: "Уйга вазифа", section: "Бўлим", photos: "Фотосуратлар", present: "Тақдимот", doWhat: "Ўқувчилар нима қилади?", fact: "БИЛАСИЗМИ?", inside: "Ички тузилиши", parts: "та асосий қисм", venn: "Эйлер-Венн диаграммаси", swot: "SWOT таҳлил", more: "Батафсил", thx: "Раҳмат!" },
  ru:  { solved: "Пример", definition: "Определение", example: "Пример из жизни", case: "Кейс", credit: "Изображение: Wikimedia Commons", thanks: "Спасибо за внимание!", causes: "ПРИЧИНЫ", effects: "ПОСЛЕДСТВИЯ", quiz: "Тест по теме", answers: "Ответы к тесту", q: "вопрос", answer: "Ответ", think: "Подумайте", plan: "План урока", closing: "Рефлексия и домашнее задание", refl: "Рефлексия", home: "Домашнее задание", section: "Раздел", photos: "Фотографии", present: "Презентация", doWhat: "Что делают ученики?", fact: "А ЗНАЕТЕ ЛИ ВЫ?", inside: "Внутреннее строение", parts: "основных частей", venn: "Диаграмма Эйлера-Венна", swot: "SWOT-анализ", more: "Подробнее", thx: "Спасибо!" },
  en:  { solved: "Example", definition: "Definition", example: "Real-life example", case: "Case", credit: "Image: Wikimedia Commons", thanks: "Thank you for your attention!", causes: "CAUSES", effects: "EFFECTS", quiz: "Topic quiz", answers: "Quiz answers", q: "question", answer: "Answer", think: "Think about it", plan: "Lesson plan", closing: "Reflection and homework", refl: "Reflection", home: "Homework", section: "Section", photos: "Photos", present: "Presentation", doWhat: "What students do", fact: "DID YOU KNOW?", inside: "Inside view", parts: "main parts", venn: "Euler-Venn diagram", swot: "SWOT analysis", more: "Learn more", thx: "Thank you!" },
};
let STR = STRINGS.uz;

// ---------------- Test slaydlari ----------------
const LETTERS = ["A", "B", "C", "D"];
function quizSlide(t, qs, startNo, n, total) {
  const s = new Slide(t.light);
  header(s, t, STR.quiz, n, total);
  const k = qs.length, top = 1.7 * IN, gap = 0.15 * IN, bh = (H - top - 0.75 * IN - gap * (k - 1)) / k;
  qs.forEach((q, i) => {
    const _a = s.mark();
    const y = top + i * (bh + gap), x = 0.7 * IN, w = W - 1.4 * IN;
    s.shape(x, y, w, bh, { geom: "roundRect", color: "FFFFFF", line: t.soft, adj: '<a:gd name="adj" fmla="val 6000"/>' });
    s.shape(x, y, 0.6 * IN, bh, { geom: "rect", color: i % 2 ? t.accent : t.dark });
    s.text(x, y, 0.6 * IN, bh, [{ t: String(startNo + i), sz: 2200, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
    s.text(x + 0.75 * IN, y + 0.05 * IN, w - 0.9 * IN, bh * 0.42, [{ t: q.q || "", sz: k > 2 ? 1700 : 1900, b: true, color: t.text }], { anchor: "ctr" });
    const ow = (w - 0.9 * IN) / 2;
    (q.options || []).slice(0, 4).forEach((o, j) => {
      const ox = x + 0.75 * IN + (j % 2) * ow, oy = y + bh * 0.44 + Math.floor(j / 2) * (bh * 0.27);
      s.text(ox, oy, ow - 0.1 * IN, bh * 0.27, [{ t: `${LETTERS[j]}) ${o}`, sz: k > 2 ? 1500 : 1700, color: t.text }], { anchor: "ctr" });
    });
    s.anim(_a);
  });
  return s;
}

function answersSlide(t, quiz, n, total) {
  const s = new Slide(t.light);
  header(s, t, STR.answers, n, total);
  const k = quiz.length, cols = Math.min(k, 5);
  const cw = (W - 1.6 * IN - 0.3 * IN * (cols - 1)) / cols, ch = 1.5 * IN;
  quiz.forEach((q, i) => {
    const cx = 0.8 * IN + (i % cols) * (cw + 0.3 * IN), cy = (k > 5 ? 2.2 * IN : 2.9 * IN) + Math.floor(i / cols) * (ch + 0.4 * IN);
    const a = Math.max(0, Math.min(3, Number(q.answer) || 0));
    s.shape(cx, cy, cw, ch, { geom: "roundRect", color: i % 2 ? "FFFFFF" : t.dark, line: t.soft, adj: '<a:gd name="adj" fmla="val 10000"/>' });
    s.text(cx, cy + 0.1 * IN, cw, 0.5 * IN, [{ t: `${i + 1}-${STR.q}`, sz: 1500, color: i % 2 ? t.muted : t.sub, align: "ctr" }], { anchor: "ctr" });
    s.text(cx, cy + 0.55 * IN, cw, 0.85 * IN, [{ t: LETTERS[a], sz: 4000, b: true, color: i % 2 ? t.dark : "FFFFFF", align: "ctr", font: "Georgia" }], { anchor: "ctr" });
  });
  return s;
}


// ---------------- Infografikalar ----------------
const mixHex = (a, b, k) => [0, 2, 4].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("").toUpperCase();
const palette = t => [t.dark, t.accent, mixHex(t.dark, t.accent, 0.5), t.muted, mixHex(t.accent, "FFFFFF", 0.45), mixHex(t.dark, "FFFFFF", 0.45)];
const num = v => Number(String(v).replace(/[^\d.,-]/g, "").replace(",", ".")) || 0;
const fmtNum = v => (Math.round(v * 10) / 10).toLocaleString("en-US").replace(/,/g, " ");

// Halqa diagramma (ulushlar, foizlar)
function donutSlide(t, d, n, total) {
  const items = (d.items || []).filter(x => num(x.value) > 0).slice(0, 6);
  if (items.length < 2) return chartSlide(t, d, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const sum = items.reduce((a, x) => a + num(x.value), 0), pal = palette(t);
  const cx = 3.75 * IN, cy = 4.15 * IN, r = 2.25 * IN;
  { const _a = s.mark();
  s.chart({ type: "doughnut", name: d.title || "", labels: items.map(x => String(x.label || "")), values: items.map(x => num(x.value)), colors: pal, bg: t.light, text: t.text, muted: t.muted, grid: t.soft, unit: d.unit }, cx - r - 0.25 * IN, cy - r - 0.25 * IN, 2 * r + 0.5 * IN, 2 * r + 0.5 * IN);
  const ir = r * 0.55;
  s.text(cx - ir, cy - 0.65 * IN, 2 * ir, 0.8 * IN, [{ t: d.center_value || `${fmtNum(sum)}${d.unit === "%" ? "%" : ""}`, sz: 3200, b: true, color: t.dark, align: "ctr", font: "Georgia" }], { anchor: "b", inset: 0 });
  s.text(cx - ir, cy + 0.15 * IN, 2 * ir, 0.7 * IN, [{ t: d.center_label || d.unit || "", sz: 1400, color: t.muted, align: "ctr" }], { anchor: "t", inset: 0 });
  s.anim(_a); }
  const lx = 7.0 * IN, lw = W - lx - 0.7 * IN, rh = Math.min(0.85 * IN, 4.6 * IN / items.length), ly = cy - rh * items.length / 2;
  items.forEach((x, i) => {
    const _a = s.mark(), y = ly + i * rh, pct = Math.round(num(x.value) / sum * 100);
    s.shape(lx, y + rh / 2 - 0.17 * IN, 0.34 * IN, 0.34 * IN, { geom: "roundRect", color: pal[i % pal.length] });
    s.text(lx + 0.5 * IN, y, lw - 1.9 * IN, rh, [{ t: x.label || "", sz: 1800, color: t.text }], { anchor: "ctr" });
    s.text(lx + lw - 1.4 * IN, y, 1.4 * IN, rh, [{ t: d.unit === "%" || !d.unit ? `${pct}%` : `${fmtNum(num(x.value))} ${d.unit}`, sz: 2200, b: true, color: t.dark, align: "r" }], { anchor: "ctr" });
    s.anim(_a);
  });
  return s;
}

// Gorizontal ustunlar (taqqoslash, reyting)
function hbarSlide(t, d, n, total) {
  const items = (d.items || []).filter(x => isFinite(num(x.value)) && x.label).slice(0, 7);
  if (!items.length) return chartSlide(t, d, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const vals = items.map(x => num(x.value)), max = Math.max(...vals);
  if (d.unit) s.text(0.9 * IN, 1.55 * IN, 8 * IN, 0.45 * IN, [{ t: d.unit, sz: 1400, i: true, color: t.muted }]);
  const _a = s.mark();
  s.chart({ type: "bar", name: d.unit || d.title || "", labels: items.map(x => String(x.label)), values: vals, colors: [t.dark, t.accent], highlight: vals.indexOf(max), text: t.text, muted: t.muted, grid: t.soft, unit: d.unit }, 0.7 * IN, 1.95 * IN, W - 1.4 * IN, H - 2.5 * IN);
  s.anim(_a);
  return s;
}

// Aylanma jarayon (sikl): chapda halqa, o'ngda izohlar
function cycleSlide(t, d, n, total) {
  const st = (d.steps || []).filter(x => x?.name).slice(0, 6), k = st.length;
  if (k < 3) return processSlide(t, d, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const cx = 3.55 * IN, cy = 4.15 * IN, R = 1.85 * IN, nr = 0.62 * IN, pal = palette(t);
  s.shape(cx - R, cy - R, 2 * R, 2 * R, { geom: "ellipse", line: t.soft, lineW: 76200 });
  s.shape(cx - 0.95 * IN, cy - 0.95 * IN, 1.9 * IN, 1.9 * IN, { geom: "ellipse", color: "FFFFFF", line: t.soft });
  s.text(cx - 0.9 * IN, cy - 0.9 * IN, 1.8 * IN, 1.8 * IN, [{ t: d.center || d.title, sz: 1500, b: true, color: t.dark, align: "ctr" }], { anchor: "ctr", inset: 45720 });
  st.forEach((x, i) => {
    const _a = s.mark(), a = (-90 + i * 360 / k) * Math.PI / 180, col = pal[i % 3];
    const nx = cx + R * Math.cos(a), ny = cy + R * Math.sin(a);
    // yo'nalish o'qi — keyingi bosqich tomon
    const am = (-90 + (i + 0.5) * 360 / k) * Math.PI / 180, ax = cx + R * Math.cos(am), ay = cy + R * Math.sin(am);
    s.shapeRot(ax - 0.16 * IN, ay - 0.16 * IN, 0.32 * IN, 0.32 * IN, { geom: "triangle", color: t.accent }, (-90 + (i + 0.5) * 360 / k) + 180);
    s.shape(nx - nr, ny - nr, 2 * nr, 2 * nr, { geom: "ellipse", color: col, line: "FFFFFF", lineW: 38100 });
    s.text(nx - nr, ny - nr, 2 * nr, 2 * nr, [{ t: String(i + 1), sz: 2600, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
    const ly = 1.75 * IN + i * (4.85 * IN / k), lh = 4.85 * IN / k;
    s.shape(6.6 * IN, ly + 0.08 * IN, 0.08 * IN, lh - 0.16 * IN, { color: col });
    s.text(6.8 * IN, ly, W - 7.4 * IN, lh, [{ t: `${i + 1}. ${x.name}`, sz: k > 4 ? 1600 : 1800, b: true, color: t.dark }, { t: x.text || "", sz: k > 4 ? 1300 : 1500, color: t.text, space: 200 }], { anchor: "ctr" });
    s.anim(_a);
  });
  return s;
}

// Piramida (ierarxiya: tepadan pastga)
function pyramidSlide(t, d, n, total) {
  const lv = (d.levels || []).filter(x => x?.name).slice(0, 5), k = lv.length;
  if (k < 2) return structureSlide(t, { ...d, root: d.title, children: lv }, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const Ht = 4.9 * IN, Wb = 6.2 * IN, cx = 3.75 * IN, top = 1.7 * IN, gap = 0.07 * IN, h = (Ht - gap * (k - 1)) / k, pal = palette(t);
  lv.forEach((x, i) => {
    const _a = s.mark();
    const y0 = top + i * (h + gap), wTop = Wb * (i * (h + gap)) / Ht, wBot = Wb * (i * (h + gap) + h) / Ht;
    const col = pal[i % pal.length];
    if (i === 0) s.shape(cx - wBot / 2, y0, wBot, h, { geom: "triangle", color: col });
    else {
      const inset = (wBot - wTop) / 2, adj = Math.round(inset / Math.min(wBot, h) * 100000);
      s.shape(cx - wBot / 2, y0, wBot, h, { geom: "trapezoid", color: col, adj: `<a:gd name="adj" fmla="val ${adj}"/>` });
    }
    s.text(cx - wBot / 2 + (i === 0 ? wBot * 0.15 : 0), y0 + (i === 0 ? h * 0.4 : 0), i === 0 ? wBot * 0.7 : wBot, i === 0 ? h * 0.6 : h,
      [{ t: x.name, sz: i === 0 ? 1200 : k > 4 ? 1400 : 1600, b: true, color: i % pal.length === 4 || i % pal.length === 5 ? t.dark : "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
    const ty = y0 + h / 2;
    s.line(cx + wBot / 2 - (wBot - wTop) / 4 + 0.1 * IN, ty, 7.0 * IN, ty, t.soft, 12700);
    s.shape(7.0 * IN - 0.07 * IN, ty - 0.07 * IN, 0.14 * IN, 0.14 * IN, { geom: "ellipse", color: col });
    s.text(7.2 * IN, y0 - 0.1 * IN, W - 7.8 * IN, h + 0.2 * IN, [{ t: x.text || "", sz: k > 4 ? 1400 : 1600, color: t.text }], { anchor: "ctr" });
    s.anim(_a);
  });
  return s;
}

// Venn diagramma: ikki tushuncha va umumiy jihatlar
function vennSlide(t, d, n, total) {
  const L = d.left || {}, Rr = d.right || {}, common = (d.common || []).slice(0, 3);
  if (!L.title || !Rr.title) return comparisonSlide(t, d, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const r = 2.7 * IN, off = 1.95 * IN, cy = 4.4 * IN, cxl = W / 2 - off, cxr = W / 2 + off;
  const bw = 2 * off - 0.75 * IN, bh = 2.5 * IN, by = cy - 0.95 * IN, ink = "FFFFFF";
  const side = (cx, P, color, bul, left) => {
    const _a = s.mark();
    s.shape(cx - r, cy - r, 2 * r, 2 * r, { geom: "ellipse", color, alpha: 80 });
    const x = left ? W / 2 - (r - off) - 0.15 * IN - bw : W / 2 + (r - off) + 0.15 * IN;
    s.text(x, cy - r + 0.4 * IN, bw, 0.75 * IN, [{ t: P.title, sz: 2200, b: true, color: ink, align: "ctr" }], { anchor: "ctr", inset: 0 });
    s.text(x, by, bw, bh, (P.bullets || []).slice(0, 4).map(b => ({ t: b, sz: 1500, color: ink, bullet: bul, space: 500 })), { anchor: "ctr", inset: 0 });
    s.anim(_a);
  };
  side(cxl, L, t.dark, t.accent, true);
  side(cxr, Rr, t.accent, t.dark, false);
  const _a = s.mark(), lw = 2 * r - 2 * off - 0.2 * IN;
  s.text(W / 2 - lw / 2, cy - 1.35 * IN, lw, 0.45 * IN, [{ t: d.common_title || STR.common || "Umumiy", sz: 1500, b: true, color: ink, align: "ctr" }], { anchor: "ctr", inset: 0 });
  s.text(W / 2 - lw / 2, cy - 0.85 * IN, lw, 2.3 * IN, common.map(b => ({ t: b, sz: 1200, color: ink, align: "ctr", space: 400 })), { anchor: "t", inset: 0 });
  s.anim(_a);
  return s;
}

// Tahlil: chapda Eyler-Venn, o'ngda SWOT — bitta slaydda
function vennSwotSlide(t, d, n, total) {
  const v = d.venn || {}, L = v.left || {}, Rr = v.right || {}, q = (d.swot?.quadrants || []).filter(x => x?.title).slice(0, 4);
  if (!L.title || !Rr.title) return q.length === 4 ? swotSlide(t, { ...d, quadrants: q }, n, total) : comparisonSlide(t, d, n, total);
  if (q.length < 4) return vennSlide(t, { ...d, ...v }, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const top = 1.5 * IN, capH = 0.45 * IN, bot = H - 0.55 * IN, split = 7.0 * IN;
  const cap = (x, w, txt) => s.text(x, top, w, capH, [{ t: txt, sz: 1600, b: true, color: t.accent, align: "ctr" }], { anchor: "ctr", inset: 0, fit: false });
  cap(0.4 * IN, split - 0.6 * IN, STR.venn || "Eyler-Venn diagrammasi");
  cap(split + 0.15 * IN, W - split - 0.55 * IN, STR.swot || "SWOT tahlil");
  // Venn
  const areaT = top + capH + 0.05 * IN, cx = 0.4 * IN + (split - 0.6 * IN) / 2, cy = (areaT + bot) / 2;
  const r = Math.min((bot - areaT) / 2, 2.15 * IN), off = r * 0.62, ink = "FFFFFF", common = (v.common || []).slice(0, 3);
  const bw0 = off + r - 0.55 * IN - (r - off) - 0.12 * IN, bh0 = r * 1.45 - 0.66 * IN;
  let vs = 1600; while (vs > 1100 && ![L, Rr].every(P => measure((P.bullets || []).slice(0, 4).map(b => ({ t: b, sz: vs, bullet: true, space: 400 })), bw0, 0, 1) <= bh0)) vs -= 50;
  const side = (ccx, P, color, bul, left) => {
    const _a = s.mark();
    s.shape(ccx - r, cy - r, 2 * r, 2 * r, { geom: "ellipse", color, alpha: 82 });
    const bw = r + off - (r - off) - 0.55 * IN - (r - off) * 0.15, x = left ? cx - off - r + 0.55 * IN : cx + (r - off) + 0.12 * IN;
    const w = (left ? cx - (r - off) - 0.12 * IN : cx + off + r - 0.55 * IN) - x;
    s.text(x, cy - r * 0.78, w, 0.62 * IN, [{ t: P.title, sz: 1800, b: true, color: ink, align: "ctr" }], { anchor: "ctr", inset: 0, fit: false });
    s.text(x, cy - r * 0.78 + 0.66 * IN, w, r * 1.45 - 0.66 * IN, (P.bullets || []).slice(0, 4).map(b => ({ t: b, sz: vs, color: ink, bullet: bul, space: 400 })), { anchor: "t", inset: 0, fit: false });
    s.anim(_a);
  };
  side(cx - off, L, t.dark, t.accent, true);
  side(cx + off, Rr, t.accent, t.dark, false);
  const _c = s.mark(), lw = 2 * (r - off) - 0.12 * IN;
  s.text(cx - lw / 2, cy - 0.95 * IN, lw, 0.4 * IN, [{ t: v.common_title || STR.common || "Umumiy", sz: 1200, b: true, color: ink, align: "ctr" }], { anchor: "ctr", inset: 0 });
  s.text(cx - lw / 2, cy - 0.5 * IN, lw, 1.6 * IN, common.map(b => ({ t: b, sz: 1200, color: ink, align: "ctr", space: 300 })), { anchor: "t", inset: 0 });
  s.anim(_c);
  // SWOT
  const x0 = split + 0.15 * IN, sw = W - split - 0.55 * IN, g = 0.14 * IN, cw = (sw - g) / 2, ch = (bot - areaT - g) / 2;
  const cols = [t.dark, t.accent, mixHex(t.dark, t.accent, 0.5), t.muted || t.dark], letters = d.swot?.letters || ["S", "W", "O", "T"];
  q.forEach((x, i) => {
    const _a = s.mark(), qx = x0 + (i % 2) * (cw + g), qy = areaT + Math.floor(i / 2) * (ch + g), col = cols[i];
    s.shape(qx, qy, cw, ch, { geom: "roundRect", color: "FFFFFF", line: col, lineW: 22225, adj: '<a:gd name="adj" fmla="val 7000"/>' });
    s.shape(qx, qy, cw, 0.62 * IN, { geom: "round2SameRect", color: col, adj: '<a:gd name="adj1" fmla="val 22000"/><a:gd name="adj2" fmla="val 0"/>' });
    s.text(qx + 0.1 * IN, qy, 0.55 * IN, 0.62 * IN, [{ t: letters[i] || String(i + 1), sz: 2600, b: true, color: "FFFFFF", font: "Georgia" }], { anchor: "ctr", inset: 0, fit: false });
    s.text(qx + 0.62 * IN, qy, cw - 0.7 * IN, 0.62 * IN, [{ t: x.title, sz: 1600, b: true, color: "FFFFFF" }], { anchor: "ctr", inset: 0 });
    s.text(qx + 0.15 * IN, qy + 0.72 * IN, cw - 0.3 * IN, ch - 0.82 * IN, (x.bullets || []).slice(0, 3).map(b => ({ t: b, sz: 1650, color: t.text, bullet: col, space: 700 })), { anchor: "ctr", inset: 0 });
    s.anim(_a);
  });
  return s;
}

// Klaster (aqliy xarita): markazda tushuncha, atrofida shoxlar
function clusterSlide(t, d, n, total) {
  const br = (d.branches || []).filter(x => x?.name).slice(0, 6), k = br.length;
  if (k < 3) return structureSlide(t, { ...d, root: d.center, children: br }, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const cx = W / 2, cy = 4.15 * IN, rx = 4.25 * IN, ry = 1.9 * IN, bw = 3.0 * IN, bh = 1.25 * IN, pal = palette(t);
  const pos = br.map((_, i) => { const a = (-90 + i * 360 / k + (k % 2 ? 0 : 180 / k)) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
  pos.forEach(([x, y]) => s.line(cx, cy, x, y, t.soft, 28575));
  s.shape(cx - 1.6 * IN, cy - 0.72 * IN, 3.2 * IN, 1.44 * IN, { geom: "ellipse", color: t.dark, line: t.accent, lineW: 38100 });
  s.text(cx - 1.45 * IN, cy - 0.65 * IN, 2.9 * IN, 1.3 * IN, [{ t: d.center || d.title, sz: 1900, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
  br.forEach((x, i) => {
    const _a = s.mark(), [px, py] = pos[i], col = pal[i % pal.length];
    s.shape(px - bw / 2, py - bh / 2, bw, bh, { geom: "roundRect", color: "FFFFFF", line: col, lineW: 28575, adj: '<a:gd name="adj" fmla="val 14000"/>' });
    s.shape(px - bw / 2, py - bh / 2, bw, 0.42 * IN, { geom: "round2SameRect", color: col, adj: '<a:gd name="adj1" fmla="val 35000"/><a:gd name="adj2" fmla="val 0"/>' });
    s.text(px - bw / 2, py - bh / 2, bw, 0.42 * IN, [{ t: x.name, sz: 1500, b: true, color: i % pal.length >= 4 ? t.dark : "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 45720 });
    s.text(px - bw / 2 + 0.08 * IN, py - bh / 2 + 0.44 * IN, bw - 0.16 * IN, bh - 0.48 * IN, [{ t: x.text || "", sz: 1300, color: t.text, align: "ctr" }], { anchor: "ctr", inset: 27432 });
    s.anim(_a);
  });
  return s;
}


// Voronka: bosqichma-bosqich torayib boruvchi jarayon
function funnelSlide(t, d, n, total) {
  const st = (d.stages || []).filter(x => x?.name).slice(0, 5), k = st.length;
  if (k < 3) return processSlide(t, { ...d, steps: st }, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const top = 1.75 * IN, Ht = 4.85 * IN, gap = 0.08 * IN, h = (Ht - gap * (k - 1)) / k, cx = 3.9 * IN, W0 = 6.4 * IN, W1 = 1.9 * IN, pal = palette(t);
  st.forEach((x, i) => {
    const _a = s.mark(), y = top + i * (h + gap);
    const wT = W0 - (W0 - W1) * (i / k), wB = W0 - (W0 - W1) * ((i + 1) / k), col = pal[i % pal.length];
    const adj = Math.round(((wT - wB) / 2) / Math.min(wT, h) * 100000);
    s.shapeRot(cx - wT / 2, y, wT, h, { geom: "trapezoid", color: col, adj: `<a:gd name="adj" fmla="val ${adj}"/>` }, 180);
    s.text(cx - wB / 2, y, wB, h, [{ t: x.name, sz: 1600, b: true, color: i % pal.length >= 4 ? t.dark : "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
    s.shape(7.4 * IN, y + h / 2 - 0.25 * IN, 0.5 * IN, 0.5 * IN, { geom: "ellipse", color: col });
    s.text(7.4 * IN, y + h / 2 - 0.25 * IN, 0.5 * IN, 0.5 * IN, [{ t: String(i + 1), sz: 1500, b: true, color: i % pal.length >= 4 ? t.dark : "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
    s.text(8.05 * IN, y - 0.05 * IN, W - 8.65 * IN, h + 0.1 * IN, [{ t: x.text || "", sz: k > 4 ? 1400 : 1600, color: t.text }], { anchor: "ctr" });
    s.anim(_a);
  });
  return s;
}

// SWOT / 2×2 matritsa: kuchli, zaif tomonlar, imkoniyat, xavf
function swotSlide(t, d, n, total) {
  const q = (d.quadrants || []).filter(x => x?.title).slice(0, 4);
  if (q.length < 4) return comparisonSlide(t, d, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const x0 = 0.7 * IN, y0 = 1.65 * IN, gap = 0.2 * IN, cw = (W - 2 * x0 - gap) / 2, ch = (H - y0 - 0.65 * IN - gap) / 2;
  const cols = [t.dark, t.accent, mixHex(t.dark, t.accent, 0.5), t.muted], letters = d.letters || ["S", "W", "O", "T"];
  q.forEach((x, i) => {
    const _a = s.mark(), cx = x0 + (i % 2) * (cw + gap), cy = y0 + Math.floor(i / 2) * (ch + gap), col = cols[i];
    s.shape(cx, cy, cw, ch, { geom: "roundRect", color: "FFFFFF", line: col, lineW: 25400, adj: '<a:gd name="adj" fmla="val 6000"/>' });
    s.shape(cx, cy, 1.05 * IN, ch, { geom: "round2SameRect", color: col, adj: '<a:gd name="adj1" fmla="val 0"/><a:gd name="adj2" fmla="val 0"/>' });
    s.text(cx, cy, 1.05 * IN, ch, [{ t: letters[i] || String(i + 1), sz: 4400, b: true, color: "FFFFFF", align: "ctr", font: "Georgia" }], { anchor: "ctr", inset: 0 });
    s.text(cx + 1.2 * IN, cy + 0.1 * IN, cw - 1.35 * IN, 0.5 * IN, [{ t: x.title, sz: 2100, b: true, color: col }], { anchor: "ctr" });
    s.text(cx + 1.2 * IN, cy + 0.6 * IN, cw - 1.35 * IN, ch - 0.7 * IN, (x.bullets || []).slice(0, 3).map(b => ({ t: b, sz: 1600, color: t.text, bullet: col, space: 600 })));
    s.anim(_a);
  });
  return s;
}

// Zinapoya: o'sish, rivojlanish bosqichlari (pastdan yuqoriga)
function stairsSlide(t, d, n, total) {
  const st = (d.steps || []).filter(x => x?.name).slice(0, 5), k = st.length;
  if (k < 3) return processSlide(t, d, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const x0 = 0.7 * IN, base = 6.55 * IN, gap = 0.12 * IN, cw = (W - 2 * x0 - gap * (k - 1)) / k, stepH = 0.62 * IN, pal = palette(t);
  st.forEach((x, i) => {
    const _a = s.mark(), cx = x0 + i * (cw + gap), bh = stepH * (i + 1.4), col = pal[i % 3];
    s.shape(cx, base - bh, cw, bh, { geom: "rect", color: col });
    s.text(cx, base - bh, cw, Math.min(bh, 0.9 * IN), [{ t: String(i + 1).padStart(2, "0"), sz: 2600, b: true, color: "FFFFFF", align: "ctr", font: "Georgia" }], { anchor: "ctr", inset: 0 });
    const ty = base - bh - 1.75 * IN;
    s.text(cx, ty, cw, 0.55 * IN, [{ t: x.name, sz: k > 4 ? 1500 : 1700, b: true, color: t.dark, align: "ctr" }], { anchor: "b" });
    s.text(cx, ty + 0.58 * IN, cw, 1.15 * IN, [{ t: x.text || "", sz: k > 4 ? 1300 : 1500, color: t.text, align: "ctr" }]);
    s.anim(_a);
  });
  return s;
}

// Foiz halqalari: 2-4 ta ko'rsatkich
function ringsSlide(t, d, n, total) {
  const it = (d.items || []).filter(x => isFinite(num(x.value))).slice(0, 4), k = it.length;
  if (k < 2) return statsSlide(t, d, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const gap = 0.3 * IN, x0 = 0.8 * IN, cw = (W - 2 * x0 - gap * (k - 1)) / k, D = Math.min(cw - 0.4 * IN, 2.7 * IN), cy = 1.95 * IN, pal = palette(t);
  it.forEach((x, i) => {
    const _a = s.mark(), cx = x0 + i * (cw + gap) + cw / 2, pct = Math.max(0, Math.min(100, num(x.value))), col = pal[i % 3];
    s.shape(cx - D / 2, cy, D, D, { geom: "donut", color: t.soft, adj: '<a:gd name="adj" fmla="val 14000"/>' });
    if (pct > 0) {
      const st = 270, en = (270 + pct * 3.6) % 360;
      s.shape(cx - D / 2, cy, D, D, { geom: pct >= 99.9 ? "donut" : "blockArc", color: col,
        adj: pct >= 99.9 ? '<a:gd name="adj" fmla="val 14000"/>' : `<a:gd name="adj1" fmla="val ${Math.round(st * 60000)}"/><a:gd name="adj2" fmla="val ${Math.round(en * 60000)}"/><a:gd name="adj3" fmla="val 14000"/>` });
    }
    s.text(cx - D / 2, cy, D, D, [{ t: `${fmtNum(pct)}%`, sz: k > 3 ? 3000 : 3600, b: true, color: t.dark, align: "ctr", font: "Georgia" }], { anchor: "ctr", inset: 0 });
    s.text(cx - cw / 2, cy + D + 0.2 * IN, cw, 0.5 * IN, [{ t: x.label || "", sz: 1800, b: true, color: col, align: "ctr" }], { anchor: "ctr" });
    s.text(cx - cw / 2 + 0.1 * IN, cy + D + 0.7 * IN, cw - 0.2 * IN, 1.2 * IN, [{ t: x.text || "", sz: 1400, color: t.text, align: "ctr" }]);
    s.anim(_a);
  });
  return s;
}

// Afzalliklar va kamchiliklar
function prosconsSlide(t, d, n, total) {
  const pros = (d.pros || []).slice(0, 4), cons = (d.cons || []).slice(0, 4);
  if (!pros.length || !cons.length) return comparisonSlide(t, d, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const green = "2E7D32", red = "C62828", x0 = 0.7 * IN, gap = 0.4 * IN, cw = (W - 2 * x0 - gap) / 2;
  [[pros, d.pros_title || "Afzalliklari", green, "✓"], [cons, d.cons_title || "Kamchiliklari", red, "✕"]].forEach(([arr, ttl, col, mk], c) => {
    const cx = x0 + c * (cw + gap);
    let _a = s.mark();
    s.shape(cx, 1.7 * IN, cw, 0.7 * IN, { geom: "roundRect", color: col, adj: '<a:gd name="adj" fmla="val 20000"/>' });
    s.text(cx, 1.7 * IN, cw, 0.7 * IN, [{ t: `${mk}  ${ttl}`, sz: 2200, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr" });
    s.anim(_a);
    const rh = Math.min(1.0 * IN, 4.0 * IN / arr.length);
    arr.forEach((b, i) => {
      _a = s.mark(); const y = 2.55 * IN + i * (rh + 0.08 * IN);
      s.shape(cx, y, cw, rh, { geom: "roundRect", color: "FFFFFF", line: t.soft, adj: '<a:gd name="adj" fmla="val 12000"/>' });
      s.shape(cx + 0.18 * IN, y + rh / 2 - 0.22 * IN, 0.44 * IN, 0.44 * IN, { geom: "ellipse", color: col });
      s.text(cx + 0.18 * IN, y + rh / 2 - 0.22 * IN, 0.44 * IN, 0.44 * IN, [{ t: mk, sz: 1500, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
      s.text(cx + 0.75 * IN, y, cw - 0.9 * IN, rh, [{ t: b, sz: 1500, color: t.text }], { anchor: "ctr" });
      s.anim(_a);
    });
  });
  return s;
}

// Raqamli ro'yxat: 01, 02, 03 ... — asosiy g'oyalar, qoidalar
function numberedSlide(t, d, n, total) {
  const it = (d.items || []).filter(x => x?.name).slice(0, 6), k = it.length;
  if (k < 2) return imageSlide(t, { title: d.title, bullets: d.bullets || [] }, n, total);
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const cols = k > 3 ? 2 : 1, rows = Math.ceil(k / cols), x0 = 0.75 * IN, gapX = 0.4 * IN, cw = (W - 2 * x0 - gapX * (cols - 1)) / cols;
  const y0 = 1.7 * IN, rh = Math.min(1.5 * IN, (H - y0 - 0.6 * IN) / rows);
  it.forEach((x, i) => {
    const _a = s.mark(), c = cols === 2 ? Math.floor(i / rows) : 0, r = cols === 2 ? i % rows : i;
    const cx = x0 + c * (cw + gapX), cy = y0 + r * rh, col = i % 2 ? t.accent : t.dark;
    s.text(cx, cy, 1.2 * IN, rh - 0.1 * IN, [{ t: String(i + 1).padStart(2, "0"), sz: 4000, b: true, color: col, font: "Georgia" }], { anchor: "ctr", inset: 0 });
    s.shape(cx + 1.2 * IN, cy + 0.2 * IN, 0.05 * IN, rh - 0.5 * IN, { color: t.soft });
    s.text(cx + 1.4 * IN, cy + 0.05 * IN, cw - 1.5 * IN, rh - 0.2 * IN, [{ t: x.name, sz: 1800, b: true, color: t.dark }, { t: x.text || "", sz: 1400, color: t.text, space: 200 }], { anchor: "ctr" });
    s.anim(_a);
  });
  return s;
}


// ---------------- Fanlararo asosiy slaydlar: ta'rif, keyslar, formula ----------------
// Ta'rif: chapda katta atama va ta'rif, o'ngda «hayotiy misol / analogiya» kartochkasi, pastda kalit belgilar
function definitionSlide(t, d, n, total) {
  if (!d.term || !d.text) return imageSlide(t, { title: d.title, bullets: [d.text, d.example].filter(Boolean) }, n, total);
  const s = new Slide(t.light); header(s, t, d.title || STR.definition || "Ta'rif", n, total);
  const x0 = 0.8 * IN, lw = W * 0.55, y0 = 1.85 * IN; let _a = s.mark();
  s.shape(x0, y0, 0.09 * IN, 2.6 * IN, { color: t.accent });
  s.text(x0 + 0.35 * IN, y0, lw - 0.4 * IN, 0.95 * IN, [{ t: d.term, sz: d.term.length > 28 ? 3200 : 4000, b: true, color: t.dark, font: "Georgia" }], { anchor: "b", inset: 0 });
  s.text(x0 + 0.35 * IN, y0 + 1.05 * IN, lw - 0.4 * IN, 1.6 * IN, [{ t: d.text, sz: 2000, color: t.text }], { inset: 0 });
  s.anim(_a);
  const kw = (d.keys || []).filter(Boolean).slice(0, 4);
  if (kw.length) { _a = s.mark(); let cx = x0 + 0.35 * IN; const ky = y0 + 2.95 * IN;
    kw.forEach(k => { const w = Math.min(3.2 * IN, (0.42 + String(k).length * 0.12) * IN);
      s.shape(cx, ky, w, 0.5 * IN, { geom: "roundRect", color: SOFT(t), adj: '<a:gd name="adj" fmla="val 50000"/>' });
      s.text(cx, ky, w, 0.5 * IN, [{ t: String(k), sz: 1400, b: true, color: t.dark, align: "ctr" }], { anchor: "ctr", inset: 0 }); cx += w + 0.15 * IN; });
    s.anim(_a); }
  const rx = x0 + lw + 0.3 * IN, rw = W - rx - 0.8 * IN, ry = 1.85 * IN, rh = H - ry - 0.9 * IN;
  if (d.example) { _a = s.mark();
    s.shape(rx, ry, rw, rh, { geom: "roundRect", color: "FFFFFF", shadow: true, adj: '<a:gd name="adj" fmla="val 7000"/>' });
    const ih = d._side ? Math.round(rh * 0.5) : 0; // rasm — kartaning yuqori qismida
    if (d._side) s.image(d._side, rx, ry, rw, ih + 0.62 * IN, RRECT);
    const hy = ry + ih;
    s.shape(rx, hy, rw, 0.62 * IN, { geom: d._side ? "rect" : "roundRect", color: t.dark, adj: '<a:gd name="adj" fmla="val 30000"/>' });
    s.text(rx + 0.25 * IN, hy, rw - 0.4 * IN, 0.62 * IN, [{ t: `💡 ${STR.example || "Hayotiy misol"}`, sz: 1600, b: true, color: "FFFFFF" }], { anchor: "ctr", inset: 0 });
    s.text(rx + 0.3 * IN, hy + 0.8 * IN, rw - 0.6 * IN, rh - ih - 1.0 * IN, [{ t: d.example, sz: d._side ? 1500 : 1700, color: t.text }], { inset: 0 });
    s.anim(_a); }
  else if (d._side) s.image(d._side, rx, ry, rw, rh, RRECT);
  return s;
}
// Keyslar: 2–3 ta hayotiy vaziyat — vaziyat, savol va javob kaliti (pastda, kichik)
function casesSlide(t, d, n, total) {
  const it = (d.items || []).filter(x => x?.situation && x?.question).slice(0, 3);
  if (!it.length) return numberedSlide(t, { title: d.title, items: (d.items || []).map(x => ({ name: x.question || "", text: x.situation || "" })) }, n, total);
  const s = new Slide(t.light); header(s, t, d.title || "Amaliy keyslar", n, total);
  const k = it.length, gap = 0.35 * IN, x0 = 0.8 * IN, cw = (W - 1.6 * IN - gap * (k - 1)) / k, cy = 1.8 * IN, ch = H - cy - 0.75 * IN, pal = palette(t);
  it.forEach((x, i) => {
    const _a = s.mark(), cx = x0 + i * (cw + gap), col = pal[i % pal.length];
    s.shape(cx, cy, cw, ch, { geom: "roundRect", color: "FFFFFF", shadow: true, adj: '<a:gd name="adj" fmla="val 6000"/>' });
    s.shape(cx, cy, cw, 0.1 * IN, { color: col });
    s.text(cx + 0.3 * IN, cy + 0.25 * IN, cw - 0.6 * IN, 0.45 * IN, [{ t: `${STR.case || "Keys"} ${i + 1}`, sz: 1400, b: true, color: col }], { inset: 0 });
    s.text(cx + 0.3 * IN, cy + 0.7 * IN, cw - 0.6 * IN, ch * 0.42, [{ t: x.situation, sz: k > 2 ? 1400 : 1600, color: t.text }], { inset: 0 });
    s.text(cx + 0.3 * IN, cy + 0.75 * IN + ch * 0.42, cw - 0.6 * IN, ch * 0.24, [{ t: `❓ ${x.question}`, sz: k > 2 ? 1400 : 1600, b: true, color: t.dark }], { inset: 0 });
    if (x.answer) { const ay = cy + ch - 1.05 * IN;
      s.shape(cx + 0.2 * IN, ay, cw - 0.4 * IN, 0.85 * IN, { geom: "roundRect", color: SOFT(t), adj: '<a:gd name="adj" fmla="val 18000"/>' });
      s.text(cx + 0.35 * IN, ay, cw - 0.7 * IN, 0.85 * IN, [{ t: `🔑 ${x.answer}`, sz: 1150, color: t.muted }], { anchor: "ctr", inset: 0 }); }
    s.anim(_a);
  });
  return s;
}
// Formula: markazda katta formula, ostida har bir belgining ma'nosi va birligi, ixtiyoriy misol (aniq fanlar)
function formulaSlide(t, d, n, total) {
  if (!d.formula) return imageSlide(t, { title: d.title, bullets: d.bullets || [] }, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total);
  let _a = s.mark(); const fy = 1.75 * IN, fh = 1.45 * IN;
  s.shape(1.6 * IN, fy, W - 3.2 * IN, fh, { geom: "roundRect", color: SOFT(t), adj: '<a:gd name="adj" fmla="val 18000"/>' });
  s.text(1.6 * IN, fy, W - 3.2 * IN, fh, [{ t: d.formula, sz: d.formula.length > 30 ? 3600 : 4800, b: true, color: t.dark, align: "ctr", font: "Cambria Math" }], { anchor: "ctr" });
  s.anim(_a);
  const vars = (d.vars || []).filter(v => v?.sym).slice(0, 6), y0 = fy + fh + 0.35 * IN;
  const half = d.example ? (W - 1.6 * IN) * 0.55 : W - 1.6 * IN, rh = Math.min(0.62 * IN, (H - y0 - 0.7 * IN) / Math.max(1, vars.length));
  vars.forEach((v, i) => { _a = s.mark(); const y = y0 + i * rh;
    s.text(0.8 * IN, y, 1.1 * IN, rh, [{ t: v.sym, sz: 2200, b: true, color: t.accent, align: "ctr", font: "Cambria Math" }], { anchor: "ctr", inset: 0 });
    s.text(2.0 * IN, y, half - 1.3 * IN, rh, [{ t: `${v.name || ""}${v.unit ? ` — ${v.unit}` : ""}`, sz: 1800, color: t.text }], { anchor: "ctr", inset: 0 });
    s.anim(_a); });
  if (d.example) { _a = s.mark(); const ex = 0.8 * IN + half + 0.3 * IN, ew = W - ex - 0.8 * IN, eh = H - y0 - 0.7 * IN;
    s.shape(ex, y0, ew, eh, { geom: "roundRect", color: "FFFFFF", shadow: true, adj: '<a:gd name="adj" fmla="val 8000"/>' });
    s.text(ex + 0.25 * IN, y0 + 0.15 * IN, ew - 0.5 * IN, 0.45 * IN, [{ t: `✏️ ${STR.solved || "Misol"}`, sz: 1500, b: true, color: t.accent }], { inset: 0 });
    s.text(ex + 0.25 * IN, y0 + 0.65 * IN, ew - 0.5 * IN, eh - 0.8 * IN, [{ t: d.example, sz: 1500, color: t.text }], { inset: 0 });
    s.anim(_a); }
  return s;
}

// ---------------- Zamonaviy infografikalar (tahrirlanadigan) ----------------
const SOFT = t => mixHex(t.accent, "FFFFFF", 0.85);
const iconImg = (name) => { const c = ICON3D[name]; return c && EMOJI3D[c] ? { bytes: b64ToBytes(EMOJI3D[c]), ext: "png", w: 128, h: 128 } : null; };
const disp = (x, unit) => x.display || `${fmtNum(num(x.value))}${unit ? (unit === "%" ? "%" : " " + unit) : ""}`;
const subLine = (s, t, d, y = 1.42) => { if (d.subtitle) s.text(0.8 * IN, y * IN, W - 1.6 * IN, 0.45 * IN, [{ t: d.subtitle, sz: 1500, color: t.muted }]); };

// Reyting: rangli kvadrat, nom, izoh, katta qiymat va ulush chizig'i (+ ixtiyoriy umumiy son)
function rankingSlide(t, d, n, total) {
  const items = (d.items || []).filter(x => x?.name && isFinite(num(x.value))).slice(0, 6);
  if (items.length < 2) return hbarSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total); subLine(s, t, d);
  const pal = palette(t), max = Math.max(...items.map(x => num(x.value))), sum = items.reduce((a, x) => a + num(x.value), 0);
  let x0 = 0.8 * IN, w = W - 1.6 * IN;
  if (d.total?.value) { // chapda katta umumiy son
    const tw = 3.6 * IN; const _a = s.mark();
    s.shape(x0, 2.0 * IN, tw, 4.4 * IN, { geom: "roundRect", color: "FFFFFF", shadow: true, adj: '<a:gd name="adj" fmla="val 8000"/>' });
    s.text(x0 + 0.2 * IN, 2.5 * IN, tw - 0.4 * IN, 1.4 * IN, [{ t: String(d.total.value), sz: 5400, b: true, color: t.dark, align: "ctr", font: "Georgia" }], { anchor: "ctr" });
    s.text(x0 + 0.2 * IN, 3.95 * IN, tw - 0.4 * IN, 1.6 * IN, [{ t: String(d.total.label || "").toUpperCase(), sz: 1400, color: t.muted, align: "ctr" }]);
    s.anim(_a); x0 += tw + 0.5 * IN; w -= tw + 0.5 * IN;
  }
  const rh = Math.min(1.05 * IN, 4.6 * IN / items.length), y0 = 1.95 * IN;
  items.forEach((x, i) => {
    const _a = s.mark(), y = y0 + i * rh, col = pal[i % pal.length], v = num(x.value);
    s.shape(x0, y + 0.12 * IN, 0.22 * IN, 0.22 * IN, { color: col });
    s.text(x0 + 0.35 * IN, y, w * 0.62, 0.48 * IN, [{ t: x.name, sz: 2000, b: true, color: t.text }], { anchor: "ctr", inset: 0 });
    if (x.note) s.text(x0 + 0.35 * IN, y + 0.42 * IN, w * 0.62, 0.3 * IN, [{ t: x.note, sz: 1200, color: t.muted }], { inset: 0 });
    s.text(x0 + w * 0.6, y - 0.05 * IN, w * 0.4, 0.55 * IN, [{ t: disp(x, d.unit), sz: 2800, b: true, color: col, align: "r", font: "Georgia" }], { anchor: "ctr", inset: 0 });
    if (sum > 0 && !d.unit?.includes("%")) s.text(x0 + w * 0.6, y + 0.45 * IN, w * 0.4, 0.28 * IN, [{ t: `${Math.round(v / sum * 1000) / 10}%`, sz: 1100, color: t.muted, align: "r" }], { inset: 0 });
    s.shape(x0, y + rh - 0.24 * IN, w, 0.1 * IN, { geom: "roundRect", color: SOFT(t), adj: '<a:gd name="adj" fmla="val 50000"/>' });
    s.shape(x0, y + rh - 0.24 * IN, Math.max(0.12 * IN, w * v / (max || 1)), 0.1 * IN, { geom: "roundRect", color: col, adj: '<a:gd name="adj" fmla="val 50000"/>' });
    s.anim(_a);
  });
  return s;
}

// Asosiy ko'rsatkichlar: 3–4 ta katta son, 3D ikonka, izoh (ixtiyoriy chapda matn)
function kpiSlide(t, d, n, total) {
  const items = (d.items || []).filter(x => x?.value).slice(0, 4);
  if (!items.length) return statsSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total); subLine(s, t, d);
  const k = items.length, gap = 0.35 * IN, x0 = 0.8 * IN, cw = (W - 1.6 * IN - gap * (k - 1)) / k, cy = d.text ? 3.45 * IN : 2.3 * IN, ch = d.text ? 3.1 * IN : 3.9 * IN, pal = palette(t);
  if (d.text) s.text(x0, 1.95 * IN, W - 1.6 * IN, 1.3 * IN, [{ t: d.text, sz: 1800, color: t.text }]);
  items.forEach((x, i) => {
    const _a = s.mark(), cx = x0 + i * (cw + gap), col = pal[i % 2 ? 1 : 0], ic = iconImg(x.icon);
    s.shape(cx, cy, cw, ch, { geom: "roundRect", color: "FFFFFF", shadow: true, adj: '<a:gd name="adj" fmla="val 9000"/>' });
    s.shape(cx + 0.35 * IN, cy + 0.35 * IN, 1.05 * IN, 1.05 * IN, { geom: "roundRect", color: SOFT(t), adj: '<a:gd name="adj" fmla="val 22000"/>' });
    if (ic) s.image(ic, cx + 0.47 * IN, cy + 0.47 * IN, 0.81 * IN, 0.81 * IN);
    s.text(cx + 0.3 * IN, cy + 1.55 * IN, cw - 0.5 * IN, 0.95 * IN, [{ t: String(x.value), sz: k > 3 ? 3600 : 4200, b: true, color: col, font: "Georgia" }], { anchor: "ctr", inset: 0 });
    s.text(cx + 0.3 * IN, cy + 2.5 * IN, cw - 0.5 * IN, ch - 2.6 * IN, [{ t: x.label || "", sz: 1500, color: t.text }], { inset: 0 });
    s.anim(_a);
  });
  return s;
}

// Shishasimon ustunlar: gradientli yumaloq ustunlar, tepasida izoh va katta qiymat
function glassBarsSlide(t, d, n, total) {
  const items = (d.items || []).filter(x => x?.label && isFinite(num(x.value))).slice(0, 6);
  if (items.length < 2) return chartSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total); subLine(s, t, d);
  const k = items.length, vals = items.map(x => Math.abs(num(x.value))), max = Math.max(...vals) || 1;
  const x0 = 1.1 * IN, gap = 0.45 * IN, bw = (W - 2.2 * IN - gap * (k - 1)) / k, base = H - 0.85 * IN, top = 3.0 * IN, hmax = base - top;
  s.shape(x0 - 0.3 * IN, base, W - 2.2 * IN + 0.6 * IN, 0.03 * IN, { color: mixHex(t.dark, "FFFFFF", 0.8) });
  items.forEach((x, i) => {
    const _a = s.mark(), bx = x0 + i * (bw + gap), h = Math.max(0.5 * IN, hmax * vals[i] / max), by = base - h, fade = 1 - i / (k + 1) * 0.6;
    s.shape(bx, by, bw, h, { geom: "roundRect", adj: '<a:gd name="adj" fmla="val 16000"/>', shadow: t.dark,
      grad: [[0, mixHex(t.accent, "FFFFFF", 0.15 + 0.5 * (1 - fade))], [100, mixHex(t.accent, "FFFFFF", 0.7)]] });
    s.shape(bx + bw * 0.12, by + 0.12 * IN, bw * 0.76, Math.min(0.5 * IN, h * 0.3), { geom: "roundRect", color: "FFFFFF", alpha: 30, adj: '<a:gd name="adj" fmla="val 50000"/>' });
    s.text(bx - 0.15 * IN, by - 1.25 * IN, bw + 0.3 * IN, 0.55 * IN, [{ t: x.label, sz: k > 4 ? 1300 : 1500, color: t.muted, align: "ctr" }], { anchor: "b", inset: 0 });
    s.text(bx - 0.2 * IN, by - 0.72 * IN, bw + 0.4 * IN, 0.65 * IN, [{ t: disp(x, d.unit), sz: k > 4 ? 2600 : 3200, b: true, color: t.dark, align: "ctr" }], { anchor: "ctr", inset: 0 });
    s.anim(_a);
  });
  return s;
}

// O'sish trendi: chapda sarlavha va izoh, o'ngda tahrirlanadigan maydonli chiziq diagrammasi, pastda KPI qatori
function trendSlide(t, d, n, total) {
  const pts = (d.points || []).filter(p => p && isFinite(num(p.y))).slice(0, 12);
  if (pts.length < 3) return chartSlide(t, d, n, total);
  const s = new Slide(t.light), kp = (d.kpis || []).filter(x => x?.value).slice(0, 3);
  s.text(0.8 * IN, 0.75 * IN, 4.4 * IN, 1.9 * IN, [{ t: d.title, sz: 3600, b: true, color: t.dark, font: "Georgia" }], { anchor: "b", inset: 0 });
  if (d.subtitle) s.text(0.8 * IN, 2.7 * IN, 4.4 * IN, 0.5 * IN, [{ t: d.subtitle, sz: 2000, color: t.muted }], { inset: 0 });
  s.shape(0.8 * IN, 3.3 * IN, 0.8 * IN, 0.06 * IN, { color: t.accent });
  if (d.text) s.text(0.8 * IN, 3.55 * IN, 4.3 * IN, kp.length ? 1.5 * IN : 3 * IN, [{ t: d.text, sz: 1500, color: t.text }], { inset: 0 });
  const chH = kp.length ? 4.35 * IN : 5.6 * IN; const _a = s.mark();
  s.chart({ type: "trend", name: d.unit || d.title || "", labels: pts.map(p => String(p.x ?? "")), values: pts.map(p => num(p.y)), colors: [t.accent, t.dark], text: t.text, muted: t.muted, grid: t.soft, unit: d.unit }, 5.4 * IN, 0.75 * IN, W - 6.0 * IN, chH);
  s.anim(_a);
  if (kp.length) {
    const y = H - 1.75 * IN, cw = (W - 1.6 * IN) / kp.length;
    kp.forEach((x, i) => {
      const _b = s.mark(), cx = 0.8 * IN + i * cw, ic = iconImg(x.icon);
      if (i) s.shape(cx - 0.1 * IN, y + 0.1 * IN, 0.02 * IN, 1.0 * IN, { color: SOFT(t) });
      s.shape(cx + 0.1 * IN, y + 0.1 * IN, 0.95 * IN, 0.95 * IN, { geom: "roundRect", color: SOFT(t), adj: '<a:gd name="adj" fmla="val 22000"/>' });
      if (ic) s.image(ic, cx + 0.22 * IN, y + 0.22 * IN, 0.71 * IN, 0.71 * IN);
      s.text(cx + 1.25 * IN, y, cw - 1.4 * IN, 0.7 * IN, [{ t: String(x.value), sz: 3000, b: true, color: t.dark }], { anchor: "b", inset: 0 });
      s.text(cx + 1.25 * IN, y + 0.7 * IN, cw - 1.4 * IN, 0.5 * IN, [{ t: x.label || "", sz: 1400, color: t.muted }], { inset: 0 });
      s.anim(_b);
    });
  }
  return s;
}

// Oldin / keyin: ikki qatorli tahrirlanadigan ustunli diagramma, guruhlar ustida o'sish foizi
function beforeAfterSlide(t, d, n, total) {
  const gs = (d.groups || []).filter(g => g?.label && isFinite(num(g.a)) && isFinite(num(g.b))).slice(0, 5);
  if (!gs.length) return chartSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total); subLine(s, t, d);
  const top = d.subtitle ? 2.4 * IN : 2.0 * IN; const _a = s.mark();
  s.chart({ type: "cols2", labels: gs.map(g => String(g.label)), series: [{ name: d.a_name || "Oldin", values: gs.map(g => num(g.a)), color: mixHex(t.accent, "FFFFFF", 0.55) }, { name: d.b_name || "Keyin", values: gs.map(g => num(g.b)), color: t.dark }], text: t.text, muted: t.muted, grid: t.soft, unit: d.unit }, 0.8 * IN, top, W - 1.6 * IN, H - top - 0.7 * IN);
  s.anim(_a);
  return s;
}

// To'lqinli vaqt chizig'i: voqealar navbat bilan tepada va pastda, 3D ikonka bilan
function milestonesSlide(t, d, n, total) {
  const ev = (d.events || []).filter(e => e?.year || e?.title).slice(0, 6);
  if (ev.length < 3) return timelineSlide(t, { ...d, events: ev.map(e => ({ year: e.year, text: e.title || e.text })) }, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total); subLine(s, t, d);
  const k = ev.length, x0 = 0.9 * IN, x1 = W - 0.9 * IN, mid = 4.35 * IN, amp = 0.28 * IN, step = (x1 - x0) / k;
  const pts = []; for (let i = 0; i <= k * 2; i++) { const x = x0 + (x1 - x0) * i / (k * 2); pts.push([x, mid + (i % 2 ? amp : -amp)]); }
  s.curve(pts, mixHex(t.accent, "FFFFFF", 0.4), 28575);
  ev.forEach((e, i) => {
    const _a = s.mark(), cx = x0 + step * (i + 0.5), up = i % 2 === 0, py = mid + (up ? -amp : amp) * 0.95, col = i % 2 ? t.dark : t.accent, ic = iconImg(e.icon);
    s.shape(cx - 0.17 * IN, py - 0.17 * IN, 0.34 * IN, 0.34 * IN, { geom: "ellipse", color: col, line: "FFFFFF", lineW: 38100 });
    const ly = up ? py - 0.25 * IN : py + 0.25 * IN, ty = up ? 1.95 * IN : py + 1.0 * IN;
    s.line(cx, up ? ty + 1.55 * IN : ly, cx, up ? ly : ty - 0.05 * IN, mixHex(col, "FFFFFF", 0.5), 12700);
    const bx = cx - step / 2 + 0.05 * IN, bw = step - 0.1 * IN;
    s.shape(cx - 0.34 * IN, up ? ty + 0.95 * IN : ty - 0.72 * IN, 0.68 * IN, 0.68 * IN, { geom: "ellipse", color: "FFFFFF", line: SOFT(t), shadow: true });
    if (ic) s.image(ic, cx - 0.24 * IN, (up ? ty + 0.95 * IN : ty - 0.72 * IN) + 0.1 * IN, 0.48 * IN, 0.48 * IN);
    const tb = up ? ty - 0.05 * IN : ty + 0.05 * IN;
    s.text(bx, up ? tb - 0.05 * IN : tb, bw, 0.42 * IN, [{ t: String(e.year || ""), sz: 2000, b: true, color: col, align: "ctr" }], { inset: 0, anchor: up ? "b" : "t" });
    s.text(bx, up ? tb + 0.34 * IN : tb + 0.4 * IN, bw, 0.6 * IN, [{ t: [e.title, e.text].filter(Boolean).join(" — "), sz: k > 5 ? 1100 : 1250, color: t.text, align: "ctr" }], { inset: 0 });
    s.anim(_a);
  });
  return s;
}

// Bosqichlar: raqamli doiralar egri chiziq bo'ylab, yonida kartochka (ikonka, nom, izoh, ko'rsatkich)
function stepsMetricSlide(t, d, n, total) {
  const st = (d.steps || []).filter(x => x?.name).slice(0, 5);
  if (st.length < 2) return processSlide(t, d, n, total);
  const s = new Slide(t.light), k = st.length;
  s.text(0.8 * IN, 1.2 * IN, 4.0 * IN, 2.4 * IN, [{ t: d.title, sz: 3400, b: true, color: t.dark, font: "Georgia" }], { anchor: "b", inset: 0 });
  s.shape(0.8 * IN, 3.8 * IN, 0.7 * IN, 0.06 * IN, { color: t.accent });
  if (d.subtitle || d.text) s.text(0.8 * IN, 4.05 * IN, 3.9 * IN, 2.2 * IN, [{ t: d.subtitle || d.text, sz: 1600, color: t.muted }], { inset: 0 });
  const y0 = 0.7 * IN, rh = (H - 1.3 * IN) / k, nx = 5.3 * IN, cx0 = 6.4 * IN, cw = W - cx0 - 0.6 * IN;
  const P = st.map((_, i) => [nx + (i % 2 ? 0.45 * IN : 0), y0 + rh * (i + 0.5)]);
  if (k > 1) s.curve(P, SOFT(t), 25400);
  st.forEach((x, i) => {
    const _a = s.mark(), [px, py] = P[i], col = mixHex(t.accent, t.dark, i / Math.max(1, k - 1)), ic = iconImg(x.icon), ch = Math.min(1.15 * IN, rh - 0.15 * IN), cy = py - ch / 2;
    s.shape(px - 0.32 * IN, py - 0.32 * IN, 0.64 * IN, 0.64 * IN, { geom: "ellipse", grad: [[0, mixHex(col, "FFFFFF", 0.25)], [100, col]], shadow: true });
    s.text(px - 0.32 * IN, py - 0.32 * IN, 0.64 * IN, 0.64 * IN, [{ t: String(i + 1).padStart(2, "0"), sz: 1500, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
    s.line(px + 0.36 * IN, py, cx0 - 0.08 * IN, py, SOFT(t), 12700);
    s.shape(cx0, cy, cw, ch, { geom: "roundRect", color: "FFFFFF", shadow: true, adj: '<a:gd name="adj" fmla="val 14000"/>' });
    s.shape(cx0 + 0.2 * IN, py - 0.36 * IN, 0.72 * IN, 0.72 * IN, { geom: "ellipse", color: SOFT(t) });
    if (ic) s.image(ic, cx0 + 0.31 * IN, py - 0.25 * IN, 0.5 * IN, 0.5 * IN);
    const mw = x.metric ? 1.7 * IN : 0, tx = cx0 + 1.1 * IN, tw = cw - 1.25 * IN - mw;
    s.text(tx, cy + 0.08 * IN, tw, 0.42 * IN, [{ t: x.name, sz: 1700, b: true, color: t.dark }], { anchor: "b", inset: 0 });
    s.text(tx, cy + 0.5 * IN, tw, ch - 0.55 * IN, [{ t: x.text || "", sz: 1200, color: t.muted }], { inset: 0 });
    if (x.metric) {
      s.text(cx0 + cw - mw - 0.1 * IN, cy + 0.08 * IN, mw, 0.6 * IN, [{ t: String(x.metric), sz: 2600, b: true, color: col, align: "ctr" }], { anchor: "b", inset: 0 });
      s.text(cx0 + cw - mw - 0.1 * IN, cy + 0.68 * IN, mw, 0.35 * IN, [{ t: String(x.metric_label || "").toUpperCase(), sz: 900, color: t.muted, align: "ctr" }], { inset: 0 });
    }
    s.anim(_a);
  });
  return s;
}

// Foizlar: 2–4 ta kichik halqa diagramma (tahrirlanadigan), markazda katta foiz
function percentsSlide(t, d, n, total) {
  const items = (d.items || []).filter(x => x?.label && isFinite(num(x.value))).slice(0, 4);
  if (!items.length) return statsSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total); subLine(s, t, d);
  const k = items.length, cw = (W - 1.6 * IN) / k, r = Math.min(1.45 * IN, cw / 2 - 0.25 * IN), cy = 3.75 * IN, pal = palette(t);
  items.forEach((x, i) => {
    const _a = s.mark(), cx = 0.8 * IN + cw * (i + 0.5), v = Math.max(0, Math.min(100, num(x.value))), col = pal[i % pal.length];
    s.chart({ type: "doughnut", hole: 72, nolabels: true, labels: [x.label, ""], values: [v, 100 - v], colors: [col, mixHex(col, "FFFFFF", 0.82)], bg: t.light, text: t.text, muted: t.muted, grid: t.soft }, cx - r, cy - r, 2 * r, 2 * r);
    s.text(cx - r, cy - 0.45 * IN, 2 * r, 0.9 * IN, [{ t: `${fmtNum(v)}%`, sz: 3200, b: true, color: col, align: "ctr" }], { anchor: "ctr", inset: 0 });
    s.text(cx - cw / 2 + 0.15 * IN, cy + r + 0.2 * IN, cw - 0.3 * IN, 0.5 * IN, [{ t: x.label, sz: 1700, b: true, color: t.dark, align: "ctr" }], { inset: 0 });
    if (x.note) s.text(cx - cw / 2 + 0.15 * IN, cy + r + 0.65 * IN, cw - 0.3 * IN, 0.8 * IN, [{ t: x.note, sz: 1200, color: t.muted, align: "ctr" }], { inset: 0 });
    s.anim(_a);
  });
  return s;
}

// ---------------- Qo'shimcha infografikalar (2-to'plam) ----------------
const items3 = (d, min = 2, max = 8) => (d.items || d.steps || []).filter(x => x && (x.name || x.title || x.text)).slice(0, max).map(x => ({ ...x, name: x.name || x.title || "" }));
const icoIn = (s, name, x, y, sz) => { const ic = iconImg(name); if (ic) s.image(ic, x, y, sz, sz); return !!ic; };
const RND = v => `<a:gd name="adj" fmla="val ${v}"/>`;

// Yo'l xaritasi: egri-bugri yo'l (asfalt, o'rtada uzuq chiziq), bekatlarda 3D ikonka va izoh
function roadmapSlide(t, d, n, total) {
  const it = items3(d, 3, 6); if (it.length < 3) return processSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total);
  const k = it.length, x0 = 0.5 * IN, x1 = W - 0.5 * IN, mid = 4.45 * IN, amp = 0.55 * IN, waves = 1.5;
  const yAt = x => mid + amp * Math.sin((x - x0) / (x1 - x0) * Math.PI * 2 * waves);
  const pts = []; for (let i = 0; i <= 60; i++) { const x = x0 + (x1 - x0) * i / 60; pts.push([x, yAt(x)]); }
  s.curve(pts, "5A6270", 0.55 * IN); s.curve(pts, "FFFFFF", 0.04 * IN, "dash");
  const step = (x1 - x0 - 0.6 * IN) / k;
  it.forEach((x, i) => {
    const _a = s.mark(), px = x0 + 0.3 * IN + step * (i + 0.5), py = yAt(px), up = i % 2 === 0, col = palette(t)[i % 4];
    // pin: doira ichida ikonka, ostida ignasi yo'l ustida
    const ph = 0.8 * IN, pinTop = up ? py - 1.35 * IN : py + 0.55 * IN;
    s.line(px, up ? pinTop + ph : py, px, up ? py : pinTop, col, 25400);
    s.shape(px - 0.1 * IN, py - 0.1 * IN, 0.2 * IN, 0.2 * IN, { geom: "ellipse", color: col, line: "FFFFFF", lineW: 19050 });
    s.shape(px - ph / 2, pinTop, ph, ph, { geom: "ellipse", color: "FFFFFF", line: col, lineW: 50800, shadow: true });
    icoIn(s, x.icon, px - 0.27 * IN, pinTop + 0.13 * IN, 0.54 * IN);
    const bw = Math.min(2.7 * IN, step + 0.5 * IN), bx = Math.max(0.3 * IN, Math.min(W - bw - 0.3 * IN, px - bw / 2));
    const ty = up ? pinTop - 1.35 * IN : pinTop + ph + 0.08 * IN;
    s.text(bx, ty, bw, 0.42 * IN, [{ t: `${String(i + 1).padStart(2, "0")}  ${x.name}`, sz: 1600, b: true, color: col, align: "ctr" }], { inset: 0, anchor: up ? "b" : "t" });
    s.text(bx, ty + 0.42 * IN, bw, 0.9 * IN, [{ t: x.text || "", sz: 1200, color: t.text, align: "ctr" }], { inset: 0 });
    s.anim(_a);
  });
  return s;
}

// Ilonsimon vaqt chizig'i (biografiya): 2 qator, o'ngda U-burilish, har voqea ustida ikonka
function snakeSlide(t, d, n, total) {
  const ev = (d.events || []).filter(e => e && (e.year || e.text)).slice(0, 8);
  if (ev.length < 4) return timelineSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total);
  const per = Math.ceil(ev.length / 2), x0 = 0.9 * IN, x1 = W - 1.5 * IN, r1 = 3.05 * IN, r2 = 5.95 * IN, R_ = (r2 - r1) / 2, col = t.accent;
  const pts = [[0.5 * IN, r1]]; pts.push([x1, r1]);
  for (let i = 1; i < 16; i++) { const a = -Math.PI / 2 + Math.PI * i / 16; pts.push([x1 + R_ * Math.cos(a), (r1 + r2) / 2 + R_ * Math.sin(a)]); }
  pts.push([x1, r2], [0.5 * IN, r2]);
  // to'g'ri qismlar egri bo'lib ketmasligi uchun oraliq nuqtalar
  const dense = []; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], m = Math.hypot(b[0] - a[0], b[1] - a[1]) > IN ? 6 : 1; for (let j = 0; j < m; j++) dense.push([a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m]); } dense.push(pts[pts.length - 1]);
  s.curve(dense, mixHex(col, "FFFFFF", 0.25), 0.1 * IN);
  ev.forEach((e, i) => {
    const _a = s.mark(), row = i < per ? 0 : 1, j = row ? i - per : i, cnt = row ? ev.length - per : per, step = (x1 - x0) / cnt;
    const cx = row ? x1 - step * (j + 0.5) : x0 + step * (j + 0.5), cy = row ? r2 : r1, colr = i % 2 ? t.dark : t.accent;
    s.shape(cx - 0.13 * IN, cy - 0.13 * IN, 0.26 * IN, 0.26 * IN, { geom: "ellipse", color: "FFFFFF", line: colr, lineW: 38100 });
    icoIn(s, e.icon, cx - 0.36 * IN, cy - 0.95 * IN, 0.72 * IN);
    s.text(cx - step / 2, cy + 0.2 * IN, step, 0.38 * IN, [{ t: String(e.year || ""), sz: 1500, b: true, color: colr, align: "ctr" }], { inset: 0 });
    s.text(cx - step / 2 + 0.05 * IN, cy + 0.55 * IN, step - 0.1 * IN, 0.95 * IN, [{ t: e.text || e.title || "", sz: 1100, color: t.text, align: "ctr" }], { inset: 0 });
    s.anim(_a);
  });
  return s;
}

// So'zlar buluti: muhim tushunchalar, vazniga qarab o'lcham (spiral bo'yicha joylashadi)
function wordcloudSlide(t, d, n, total) {
  const ws = (d.words || []).map(w => typeof w === "string" ? { text: w, weight: 2 } : w).filter(w => w?.text).slice(0, 22).sort((a, b) => (b.weight || 1) - (a.weight || 1));
  if (ws.length < 5) return clusterSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total);
  const cx = W / 2, cy = 4.35 * IN, boxes = [], pal = palette(t), hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const _a = s.mark();
  ws.forEach((w, i) => {
    const wt = Math.max(1, Math.min(5, Number(w.weight) || 2)), sz = [0, 1800, 2400, 3200, 4200, 5600][wt], bw = String(w.text).length * sz / 100 * 0.56 / 72 * IN + 0.15 * IN, bh = sz / 100 / 72 * IN * 1.25;
    for (let k = 0; k < 900; k++) {
      const a = k * 0.3, r = 0.05 * IN * a, b = { x: cx + r * 2.1 * Math.cos(a) - bw / 2, y: cy + r * 0.85 * Math.sin(a) - bh / 2, w: bw, h: bh };
      if (b.x < 0.5 * IN || b.x + bw > W - 0.5 * IN || b.y < 1.6 * IN || b.y + bh > H - 0.5 * IN) continue;
      if (boxes.some(o => hit(b, o))) continue;
      boxes.push(b); s.text(b.x, b.y, bw, bh, [{ t: w.text, sz, b: wt >= 3, color: wt >= 4 ? (i % 2 ? t.accent : t.dark) : pal[i % pal.length], align: "ctr", font: wt >= 4 ? "Georgia" : "Calibri" }], { anchor: "ctr", inset: 0 }); break;
    }
  });
  s.anim(_a);
  return s;
}

// Asalari uyasi: olti burchakli kataklar qatori (navbat bilan yuqori/past), ichida 3D ikonka, izohlar tashqarida
function hexagonsSlide(t, d, n, total) {
  const it = items3(d, 3, 7); if (it.length < 3) return processSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total);
  const k = it.length, hw = Math.min(1.7 * IN, (W - 1.6 * IN) / (k * 0.78 + 0.3)), hh = hw * 0.88, x0 = (W - hw * (0.78 * (k - 1) + 1)) / 2, mid = 4.3 * IN, pal = palette(t);
  it.forEach((x, i) => {
    const _a = s.mark(), up = i % 2 === 0, hx = x0 + i * hw * 0.78, hy = up ? mid - hh * 0.78 : mid - hh * 0.22, col = pal[i % pal.length];
    s.shape(hx, hy, hw, hh, { geom: "hexagon", grad: [[0, mixHex(col, "FFFFFF", 0.2)], [100, col]], line: "FFFFFF", lineW: 50800, shadow: true, adj: RND(25000) + '<a:gd name="vf" fmla="val 115470"/>' });
    icoIn(s, x.icon, hx + hw / 2 - hh * 0.28, hy + hh * 0.22, hh * 0.56);
    const tw = Math.max(hw * 1.25, 1.9 * IN), tx = hx + hw / 2 - tw / 2, ty = up ? Math.max(1.55 * IN, hy - 1.5 * IN) : hy + hh + 0.1 * IN;
    const paras = [{ t: x.name, sz: 1500, b: true, color: col, align: "ctr" }, ...(x.text ? [{ t: x.text, sz: 1100, color: t.text, align: "ctr", space: 200 }] : [])];
    s.text(tx, ty, tw, up ? hy - ty - 0.05 * IN : 1.5 * IN, paras, { inset: 0, anchor: up ? "b" : "t" });
    s.anim(_a);
  });
  return s;
}

// Gul barglari: markazda asosiy tushuncha, atrofida rangli barglar (ikonka), izohlar chap va o'ng ustunda
function petalsSlide(t, d, n, total) {
  const it = items3(d, 4, 8); if (it.length < 3) return cycleSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total);
  const k = it.length, cx = W / 2, cy = 4.4 * IN, R0 = 1.55 * IN, pw = 1.2 * IN, ph = 1.6 * IN, pal = palette(t);
  const _c = s.mark();
  it.forEach((x, i) => {
    const a = -90 + 360 * i / k, rad = a * Math.PI / 180, px = cx + Math.cos(rad) * R0 * 0.78, py = cy + Math.sin(rad) * R0 * 0.78, col = pal[i % pal.length];
    s.shapeRot(px - pw / 2, py - ph / 2, pw, ph, { geom: "ellipse", color: col, line: "FFFFFF", lineW: 38100 }, a + 90);
    const ix = cx + Math.cos(rad) * R0 * 1.02, iy = cy + Math.sin(rad) * R0 * 1.02; icoIn(s, x.icon, ix - 0.27 * IN, iy - 0.27 * IN, 0.54 * IN);
  });
  s.shape(cx - 0.95 * IN, cy - 0.95 * IN, 1.9 * IN, 1.9 * IN, { geom: "ellipse", color: "FFFFFF", shadow: true });
  s.text(cx - 0.85 * IN, cy - 0.7 * IN, 1.7 * IN, 1.4 * IN, [{ t: d.center || d.title, sz: 1500, b: true, color: t.dark, align: "ctr" }], { anchor: "ctr", inset: 0 });
  s.anim(_c);
  const half = Math.ceil(k / 2), colW = 3.7 * IN;
  it.forEach((x, i) => {
    const _a = s.mark(), right = i < half, j = right ? i : i - half, cnt = right ? half : k - half, rh = Math.min(1.25 * IN, 4.8 * IN / cnt), y = 1.75 * IN + j * rh + (4.8 * IN - rh * cnt) / 2, col = pal[i % pal.length];
    const tx = right ? W - colW - 0.5 * IN : 0.5 * IN;
    s.shape(right ? tx : tx + colW - 0.42 * IN, y + 0.05 * IN, 0.42 * IN, 0.42 * IN, { geom: "ellipse", color: col });
    s.text(right ? tx : tx + colW - 0.42 * IN, y + 0.05 * IN, 0.42 * IN, 0.42 * IN, [{ t: String(i + 1), sz: 1300, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
    const ttx = right ? tx + 0.55 * IN : tx, tw = colW - 0.6 * IN, al = right ? "l" : "r";
    s.text(ttx, y, tw, 0.45 * IN, [{ t: x.name, sz: 1500, b: true, color: col, align: al }], { inset: 0, anchor: "ctr" });
    s.text(ttx, y + 0.45 * IN, tw, rh - 0.5 * IN, [{ t: x.text || "", sz: 1100, color: t.text, align: al }], { inset: 0 });
    s.anim(_a);
  });
  return s;
}

// Lentali strelkalar: har qator — rangli strelka (raqam, ikonka), yonida sarlavha va izoh
function arrowsSlide(t, d, n, total) {
  const it = items3(d, 3, 5); if (it.length < 2) return numberedSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total);
  const k = it.length, y0 = 1.8 * IN, rh = Math.min(1.15 * IN, (H - y0 - 0.6 * IN) / k), aw = 4.3 * IN, pal = palette(t);
  it.forEach((x, i) => {
    const _a = s.mark(), y = y0 + i * rh, col = pal[i % pal.length], h = rh - 0.18 * IN, ax = 0.7 * IN + (i % 2) * 0.35 * IN;
    s.shape(ax, y, aw, h, { geom: "homePlate", grad: [[0, mixHex(col, "FFFFFF", 0.15)], [100, col]], shadow: true, adj: RND(32000) });
    s.text(ax + 0.2 * IN, y, 0.9 * IN, h, [{ t: String(i + 1).padStart(2, "0"), sz: 2600, b: true, color: "FFFFFF" }], { anchor: "ctr", inset: 0 });
    s.text(ax + 1.05 * IN, y, aw - 2.1 * IN, h, [{ t: x.name, sz: 1700, b: true, color: "FFFFFF" }], { anchor: "ctr", inset: 0 });
    s.shape(ax + aw - 1.2 * IN, y + h / 2 - 0.33 * IN, 0.66 * IN, 0.66 * IN, { geom: "ellipse", color: "FFFFFF" });
    icoIn(s, x.icon, ax + aw - 1.12 * IN, y + h / 2 - 0.25 * IN, 0.5 * IN);
    s.text(ax + aw + 0.35 * IN, y, W - ax - aw - 1.0 * IN, h, [{ t: x.text || "", sz: 1400, color: t.text }], { anchor: "ctr", inset: 0 });
    s.anim(_a);
  });
  return s;
}

// Markaziy g'oya: o'rtada katta 3D ikonka, chap va o'ngda bandlar chiziqlar bilan bog'langan
function hubSlide(t, d, n, total) {
  const it = items3(d, 4, 6); if (it.length < 3) return clusterSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total);
  const k = it.length, cx = W / 2, cy = 4.3 * IN, half = Math.ceil(k / 2), pal = palette(t);
  const _c = s.mark();
  s.shape(cx - 1.45 * IN, cy - 1.45 * IN, 2.9 * IN, 2.9 * IN, { geom: "ellipse", color: SOFT(t) });
  s.shape(cx - 1.1 * IN, cy - 1.1 * IN, 2.2 * IN, 2.2 * IN, { geom: "ellipse", color: "FFFFFF", shadow: true });
  if (!icoIn(s, d.icon || "bulb", cx - 0.6 * IN, cy - 0.85 * IN, 1.2 * IN)) icoIn(s, "bulb", cx - 0.6 * IN, cy - 0.85 * IN, 1.2 * IN);
  s.text(cx - 1.0 * IN, cy + 0.35 * IN, 2.0 * IN, 0.6 * IN, [{ t: d.center || "", sz: 1300, b: true, color: t.dark, align: "ctr" }], { anchor: "t", inset: 0 });
  s.anim(_c);
  it.forEach((x, i) => {
    const _a = s.mark(), left = i < half, j = left ? i : i - half, cnt = left ? half : k - half, rh = 4.9 * IN / cnt, y = 1.85 * IN + j * rh + rh / 2, col = pal[i % pal.length];
    const icx = left ? cx - 2.5 * IN : cx + 2.5 * IN;
    s.line(left ? icx + 0.4 * IN : cx + 1.45 * IN * 0.85, y, left ? cx - 1.45 * IN * 0.85 : icx - 0.4 * IN, y + (cy - y) * 0.5, mixHex(col, "FFFFFF", 0.4), 19050);
    s.shape(icx - 0.4 * IN, y - 0.4 * IN, 0.8 * IN, 0.8 * IN, { geom: "ellipse", color: col });
    icoIn(s, x.icon, icx - 0.27 * IN, y - 0.27 * IN, 0.54 * IN);
    const tw = 3.2 * IN, tx = left ? icx - 0.55 * IN - tw : icx + 0.55 * IN, al = left ? "r" : "l";
    s.text(tx, y - 0.48 * IN, tw, 0.42 * IN, [{ t: x.name, sz: 1500, b: true, color: col, align: al }], { inset: 0, anchor: "b" });
    s.text(tx, y - 0.04 * IN, tw, rh - 0.45 * IN, [{ t: x.text || "", sz: 1100, color: t.text, align: al }], { inset: 0 });
    s.anim(_a);
  });
  return s;
}

// Nishon (maqsad): konsentrik halqalar, markazga yo'nalgan bayroqchalar, o'ngda bandlar
function targetSlide(t, d, n, total) {
  const it = items3(d, 3, 5); if (it.length < 2) return numberedSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total);
  const cx = 3.3 * IN, cy = 4.4 * IN, pal = palette(t);
  const _c = s.mark();
  [[2.4, t.dark], [1.9, "FFFFFF"], [1.4, t.accent], [0.9, "FFFFFF"], [0.45, t.dark]].forEach(([r, c]) => s.shape(cx - r * IN, cy - r * IN, 2 * r * IN, 2 * r * IN, { geom: "ellipse", color: c, shadow: r === 2.4 }));
  if (d.goal) s.text(cx - 2.4 * IN, cy + 2.45 * IN, 4.8 * IN, 0.5 * IN, [{ t: d.goal, sz: 1600, b: true, color: t.dark, align: "ctr" }], { inset: 0 });
  s.anim(_c);
  const k = it.length, x0 = 6.6 * IN, rh = Math.min(1.25 * IN, 5.2 * IN / k), y0 = 1.75 * IN + (5.2 * IN - rh * k) / 2;
  it.forEach((x, i) => {
    const _a = s.mark(), y = y0 + i * rh + rh / 2, col = pal[(i + 1) % pal.length], ang = -55 + 110 * i / Math.max(1, k - 1), rad = ang * Math.PI / 180;
    const ex = cx + Math.cos(rad) * 0.3 * IN, ey = cy + Math.sin(rad) * 0.3 * IN, sx = cx + Math.cos(rad) * 2.85 * IN, sy = cy + Math.sin(rad) * 2.85 * IN;
    s.line(sx, sy, ex, ey, col, 28575);
    s.shape(sx - 0.05 * IN, sy - 0.3 * IN, 0.55 * IN, 0.32 * IN, { geom: "flowChartPunchedTape", color: col });
    s.line(sx + 0.5 * IN, sy - 0.12 * IN, x0 - 0.15 * IN, y, mixHex(col, "FFFFFF", 0.55), 12700);
    s.shape(x0, y - 0.3 * IN, 0.6 * IN, 0.6 * IN, { geom: "ellipse", color: col });
    s.text(x0, y - 0.3 * IN, 0.6 * IN, 0.6 * IN, [{ t: String(i + 1).padStart(2, "0"), sz: 1400, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
    s.text(x0 + 0.8 * IN, y - rh / 2 + 0.05 * IN, W - x0 - 1.4 * IN, 0.42 * IN, [{ t: x.name, sz: 1600, b: true, color: col }], { inset: 0, anchor: "b" });
    s.text(x0 + 0.8 * IN, y - rh / 2 + 0.48 * IN, W - x0 - 1.4 * IN, rh - 0.5 * IN, [{ t: x.text || "", sz: 1200, color: t.text }], { inset: 0 });
    s.anim(_a);
  });
  return s;
}

// Raqamli kartochkalar: katta raqam, sarlavha, izoh (3–6 ta, 3 ustunli to'r)
function tilesSlide(t, d, n, total) {
  const it = items3(d, 3, 6); if (it.length < 2) return numberedSlide(t, d, n, total);
  const s = new Slide(t.light); header(s, t, d.title, n, total);
  const k = it.length, cols = k === 4 ? 2 : Math.min(3, k), rows = Math.ceil(k / cols), gap = 0.3 * IN, x0 = 0.8 * IN, y0 = 1.8 * IN;
  const cw = (W - 1.6 * IN - gap * (cols - 1)) / cols, ch = (H - y0 - 0.6 * IN - gap * (rows - 1)) / rows, pal = palette(t);
  it.forEach((x, i) => {
    const _a = s.mark(), r = Math.floor(i / cols), c = i % cols, bx = x0 + c * (cw + gap), by = y0 + r * (ch + gap), col = pal[i % pal.length], nw = Math.min(1.5 * IN, ch * 0.9);
    s.shape(bx, by, cw, ch, { geom: "roundRect", color: "FFFFFF", shadow: true, adj: RND(8000) });
    s.shape(bx, by, nw, ch, { geom: "roundRect", grad: [[0, mixHex(col, "FFFFFF", 0.15)], [100, col]], adj: RND(16000) });
    s.text(bx, by, nw, ch, [{ t: String(i + 1), sz: Math.min(7200, Math.round(ch / IN * 3800)), b: true, color: "FFFFFF", align: "ctr", font: "Georgia" }], { anchor: "ctr", inset: 0 });
    s.text(bx + nw + 0.2 * IN, by + 0.15 * IN, cw - nw - 0.35 * IN, 0.5 * IN, [{ t: x.name, sz: 1600, b: true, color: col }], { inset: 0, anchor: "t" });
    s.text(bx + nw + 0.2 * IN, by + 0.65 * IN, cw - nw - 0.35 * IN, ch - 0.75 * IN, [{ t: x.text || "", sz: k > 4 ? 1100 : 1300, color: t.text }], { inset: 0 });
    s.anim(_a);
  });
  return s;
}

// Viloyatlar xaritasi: chapda rangli xarita (rasm), o'ngda reyting
function regionsSlide(t, d, n, total) {
  const s = new Slide(t.light); header(s, t, d.title, n, total);
  const rs = (d.regions || []).filter(r => r?.name && isFinite(num(r.value))).sort((a, b) => num(b.value) - num(a.value));
  const mw = W * 0.56, bx = 0.6 * IN, by = 1.55 * IN, bh = H - by - 0.5 * IN;
  if (d._img) { const ir = d._img.w / d._img.h; let w = mw, h = mw / ir; if (h > bh) { h = bh; w = bh * ir; } const _a = s.mark(); s.image(d._img, bx, by + (bh - h) / 2, w, h); s.anim(_a); }
  const x0 = bx + mw + 0.35 * IN, w = W - x0 - 0.6 * IN, top = rs.slice(0, 6), max = num(top[0]?.value) || 1, rh = Math.min(0.85 * IN, (bh - 0.4 * IN) / Math.max(1, top.length));
  s.text(x0, by, w, 0.4 * IN, [{ t: (d.unit ? `${d.legend || "Ko'rsatkich"} · ${d.unit}` : d.legend || "ENG YUQORI").toUpperCase(), sz: 1200, b: true, color: t.muted }], { inset: 0 });
  top.forEach((r, i) => {
    const _a = s.mark(), y = by + 0.5 * IN + i * rh, col = mixHex(t.dark, t.accent, i / Math.max(1, top.length - 1));
    s.text(x0, y, w * 0.62, 0.4 * IN, [{ t: `${String(i + 1).padStart(2, "0")}  ${r.name}`, sz: 1600, b: true, color: t.text }], { anchor: "ctr", inset: 0 });
    s.text(x0 + w * 0.55, y, w * 0.45, 0.4 * IN, [{ t: disp(r, d.unit), sz: 1900, b: true, color: col, align: "r" }], { anchor: "ctr", inset: 0 });
    s.shape(x0, y + 0.45 * IN, w, 0.08 * IN, { geom: "roundRect", color: SOFT(t), adj: '<a:gd name="adj" fmla="val 50000"/>' });
    s.shape(x0, y + 0.45 * IN, Math.max(0.1 * IN, w * num(r.value) / max), 0.08 * IN, { geom: "roundRect", color: col, adj: '<a:gd name="adj" fmla="val 50000"/>' });
    s.anim(_a);
  });
  return s;
}

// ---------------- Bo'lim slaydi va rasmli infografikalar ----------------
function sectionSlide(t, d, n, total) {
  if (t.style === "cinema") return cineSection(t, d, n, total);
  if (t.style === "dk") return dkSection(t, d, n, total);
  if (CUR_BG) return bgSection(t, d, n, total);
  if (t.style === "museum") return museumSection(t, d, n, total);
  const s = new Slide(t.dark);
  if (d._img) { s.image(d._img, 0, 0, W, H); s.grad(0, 0, W, H, [[0, t.dark, 92], [55, t.dark, 75], [100, t.dark, 25]], 0); }
  else s.shape(W * 0.55, -1.5 * IN, 7 * IN, 7 * IN, { geom: "ellipse", color: t.accent, alpha: 14 });
  s.text(0.9 * IN, 1.2 * IN, 4 * IN, 2.2 * IN, [{ t: String(d.num || 1).padStart(2, "0"), sz: 13000, b: true, color: t.accent, font: "Georgia" }], { anchor: "b", inset: 0 });
  s.shape(0.95 * IN, 3.55 * IN, 1.4 * IN, 0.09 * IN, { color: t.accent });
  s.text(0.9 * IN, 3.8 * IN, W * 0.62, 1.8 * IN, [{ t: d.title || "", sz: d.title?.length > 40 ? 3600 : 4400, b: true, color: "FFFFFF", font: "Georgia" }], { anchor: "t", inset: 0 });
  s.text(0.9 * IN, 5.7 * IN, W * 0.6, 0.5 * IN, [{ t: `${STR.section || "Bo‘lim"} ${d.num || 1}`, sz: 1600, color: "DDDDDD" }], { anchor: "t", inset: 0 });
  return s;
}
// Header + markazda rasm (shajara, piktogramma, xarita, fakt kartochkalari)
function visualSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const bx = 0.7 * IN, by = 1.55 * IN, bw = W - 1.4 * IN, bh = H - by - 0.6 * IN;
  if (d._img) { const ir = d._img.w / d._img.h; let w = bw, h = bw / ir; if (h > bh) { h = bh; w = bh * ir; } const _a = s.mark(); s.image(d._img, bx + (bw - w) / 2, by + (bh - h) / 2, w, h); s.anim(_a); }
  else s.text(bx, by, bw, bh, (d._fallback || []).slice(0, 6).map(b => ({ t: b, sz: 1900, color: t.text, bullet: t.accent, space: 1200 })));
  return s;
}

// ---------------- Dars tuzilishi slaydlari (kreativ metodlar) ----------------
// Motivatsiya savoli («Qarmoq» / «Zeyngarnik») va Zeyngarnik javobi
function questionSlide(t, d, n, total) {
  const s = new Slide(t.dark);
  s.shape(W * 0.66, -1.8 * IN, 6.5 * IN, 6.5 * IN, { geom: "ellipse", color: t.accent, alpha: 12 });
  s.shape(-1.2 * IN, H - 2.6 * IN, 4 * IN, 4 * IN, { geom: "ellipse", color: "FFFFFF", alpha: 6 });
  const label = d.answer ? `${STR.answer || "Javob"} · «${d.metod || "Zeyngarnik"}» metodi` : `«${d.metod || "Qarmoq"}» metodi · ${STR.think || "O‘ylab ko‘ring"}`;
  s.shape(0.9 * IN, 0.9 * IN, 5.6 * IN, 0.55 * IN, { geom: "roundRect", color: t.accent, adj: '<a:gd name="adj" fmla="val 50000"/>' });
  s.text(0.9 * IN, 0.9 * IN, 5.6 * IN, 0.55 * IN, [{ t: label, sz: 1600, b: true, color: t.dark, align: "ctr" }], { anchor: "ctr", inset: 0 });
  s.shape(W - 3.3 * IN, 1.6 * IN, 2.3 * IN, 2.3 * IN, { geom: "ellipse", color: t.accent });
  s.text(W - 3.3 * IN, 1.6 * IN, 2.3 * IN, 2.3 * IN, [{ t: d.answer ? "!" : "?", sz: 11000, b: true, color: t.dark, align: "ctr", font: "Georgia" }], { anchor: "ctr", inset: 0 });
  const q = String(d.text || ""), sz = q.length > 200 ? 2600 : q.length > 130 ? 3000 : 3600;
  const _a = s.mark();
  s.text(0.9 * IN, 1.85 * IN, W - 4.9 * IN, 4.2 * IN, [{ t: q, sz, b: !d.answer, color: "FFFFFF", font: "Georgia" }], { anchor: "ctr" });
  s.anim(_a);
  s.text(W - 1.9 * IN, H - 0.55 * IN, 1.5 * IN, 0.4 * IN, [{ t: `${n} / ${total}`, sz: 1100, color: "DDDDDD", align: "r" }], { anchor: "ctr" });
  return s;
}
// Dars rejasi
function agendaSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title || STR.plan || "Dars rejasi", n, total);
  const items = (d.items || []).map(x => typeof x === "string" ? { band: x } : { band: x?.band || x?.nomi || "", savol: x?.savol || x?.izoh || "" }).filter(x => x.band).slice(0, 6);
  const hero = d._hero, pw = hero ? W * 0.3 : 0;
  if (hero) s.image(hero, W - pw - 0.6 * IN, 1.6 * IN, pw, H - 2.25 * IN, { r: 8000, fx: hero.src === "bg" ? 0.82 : 0.5, lineW: 0 }); // Morph: bosh slayddagi rasm shu yerga "uchib" keladi
  const k = items.length, x0 = 0.9 * IN, w = W - 1.8 * IN - (hero ? pw + 0.35 * IN : 0), y0 = 1.65 * IN, gap = 0.16 * IN, rh = Math.min(1.25 * IN, (H - y0 - 0.6 * IN - gap * (k - 1)) / k);
  items.forEach((it, i) => {
    const y = y0 + i * (rh + gap), _a = s.mark(), col = i % 2 ? t.dark : t.accent;
    s.shape(x0, y, w, rh, { geom: "roundRect", color: "FFFFFF", line: t.soft, shadow: true, adj: '<a:gd name="adj" fmla="val 16000"/>' });
    s.shape(x0, y, 1.0 * IN, rh, { geom: "roundRect", color: col, adj: '<a:gd name="adj" fmla="val 16000"/>' });
    s.text(x0, y, 1.0 * IN, rh, [{ t: String(i + 1).padStart(2, "0"), sz: 2600, b: true, color: "FFFFFF", align: "ctr", font: "Georgia" }], { anchor: "ctr", inset: 0, fit: false });
    const tx = x0 + 1.25 * IN, tw = w - 1.45 * IN;
    if (it.savol) {
      s.text(tx, y + 0.06 * IN, tw * 0.42, rh - 0.12 * IN, [{ t: it.band, sz: 2200, b: true, color: t.text }], { anchor: "ctr", inset: 0 });
      s.line(tx + tw * 0.44, y + 0.2 * IN, tx + tw * 0.44, y + rh - 0.2 * IN, t.soft, 19050);
      s.text(tx + tw * 0.47, y + 0.06 * IN, tw * 0.53, rh - 0.12 * IN, [{ t: `❓ ${it.savol}`, sz: 1700, i: true, color: t.muted || t.text }], { anchor: "ctr", inset: 0 });
    } else s.text(tx, y, tw, rh, [{ t: it.band, sz: 2400, b: true, color: t.text }], { anchor: "ctr", inset: 0 });
    s.anim(_a);
  });
  return s;
}
// Interaktiv metod slaydi: topshiriq + rasmli vizual (visuals.js dan chizilgan)
function methodSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  let y = 1.5 * IN;
  if (d.task) {
    s.shape(0.8 * IN, y, W - 1.6 * IN, 0.78 * IN, { geom: "roundRect", color: t.soft, adj: '<a:gd name="adj" fmla="val 30000"/>' });
    s.text(1.0 * IN, y, W - 2.0 * IN, 0.78 * IN, [{ t: `✍ ${d.task}`, sz: d.task.length > 140 ? 1500 : 1700, b: true, color: t.text }], { anchor: "ctr" });
    y += 0.95 * IN;
  }
  const steps = d.steps || [], pw = steps.length ? 4.6 * IN : 0;
  if (steps.length) { // O'quvchi nima qiladi: qadamlar, vaqt, shakl, natija
    const px = W - 0.8 * IN - pw, ph = H - y - 0.7 * IN, _a = s.mark();
    s.shape(px, y, pw, ph, { geom: "roundRect", color: "FFFFFF", line: t.soft, adj: '<a:gd name="adj" fmla="val 5000"/>' });
    s.shape(px, y, pw, 0.55 * IN, { geom: "round2SameRect", color: t.dark, adj: '<a:gd name="adj1" fmla="val 30000"/><a:gd name="adj2" fmla="val 0"/>' });
    s.text(px + 0.2 * IN, y, pw - 0.4 * IN, 0.55 * IN, [{ t: STR.doWhat || "O'quvchilar nima qiladi?", sz: 1500, b: true, color: "FFFFFF" }], { anchor: "ctr", inset: 0, fit: false });
    const meta = [d.shakl && `👥 ${d.shakl}`, d.vaqt && `⏱ ${d.vaqt}`].filter(Boolean).join("   ");
    let yy = y + 0.65 * IN;
    if (meta) { s.text(px + 0.2 * IN, yy, pw - 0.4 * IN, 0.35 * IN, [{ t: meta, sz: 1200, b: true, color: t.accent }], { anchor: "ctr", inset: 0 }); yy += 0.4 * IN; }
    const nh = d.natija ? 0.9 * IN : 0, sh = (y + ph - 0.15 * IN - nh - yy) / steps.length;
    steps.forEach((st, i) => {
      const cy = yy + i * sh;
      s.shape(px + 0.2 * IN, cy + 0.06 * IN, 0.36 * IN, 0.36 * IN, { geom: "ellipse", color: t.accent });
      s.text(px + 0.2 * IN, cy + 0.06 * IN, 0.36 * IN, 0.36 * IN, [{ t: String(i + 1), sz: 1200, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0, fit: false });
      s.text(px + 0.7 * IN, cy, pw - 0.9 * IN, sh - 0.05 * IN, [{ t: st, sz: 1300, color: t.text }], { anchor: "t", inset: 0 });
    });
    if (d.natija) { const ny = y + ph - 0.1 * IN - nh; s.shape(px + 0.15 * IN, ny, pw - 0.3 * IN, nh - 0.05 * IN, { geom: "roundRect", color: t.soft, adj: '<a:gd name="adj" fmla="val 15000"/>' }); s.text(px + 0.3 * IN, ny, pw - 0.6 * IN, nh - 0.05 * IN, [{ t: `🎯 ${d.natija}`, sz: 1250, b: true, color: t.text }], { anchor: "ctr", inset: 0 }); }
    s.anim(_a);
  }
  const bx = 0.8 * IN, bw = W - 1.6 * IN - (pw ? pw + 0.3 * IN : 0), bh = H - y - 0.7 * IN;
  if (d._img) {
    const ir = d._img.w / d._img.h; let w = bw, h = bw / ir; if (h > bh) { h = bh; w = bh * ir; }
    const _a = s.mark(); s.image(d._img, bx + (bw - w) / 2, y + (bh - h) / 2, w, h); s.anim(_a);
  } else {
    s.text(bx, y, bw, bh, (d.items || []).slice(0, 6).map(b => ({ t: b, sz: 1800, color: t.text, bullet: t.accent, space: 1000 })));
  }
  return s;
}
// Reflektsiya va uyga vazifa
function closingSlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title || STR.closing || "Reflektsiya va uyga vazifa", n, total);
  const y = 1.75 * IN, h = H - y - 0.8 * IN, gw = (W - 1.6 * IN - 0.5 * IN) / 2;
  const card = (x, color, title, paras) => { const _a = s.mark();
    s.shape(x, y, gw, h, { geom: "roundRect", color: "FFFFFF", line: t.soft, adj: '<a:gd name="adj" fmla="val 6000"/>' });
    s.shape(x, y, gw, 0.85 * IN, { geom: "roundRect", color, adj: '<a:gd name="adj" fmla="val 30000"/>' });
    s.text(x + 0.3 * IN, y, gw - 0.6 * IN, 0.85 * IN, [{ t: title, sz: 2200, b: true, color: "FFFFFF" }], { anchor: "ctr" });
    s.text(x + 0.3 * IN, y + 1.0 * IN, gw - 0.6 * IN, h - 1.2 * IN, paras); s.anim(_a); };
  card(0.8 * IN, t.dark, `💭 ${STR.refl || "Reflektsiya"}`, (d.refl || []).slice(0, 4).map(b => ({ t: b, sz: 1900, color: t.text, bullet: t.accent, space: 1400 })));
  card(0.8 * IN + gw + 0.5 * IN, t.accent, `🏠 ${STR.home || "Uyga vazifa"}`, [{ t: d.home || "", sz: 1900, color: t.text }]);
  return s;
}

// Bo'lim slaydlari: AI "bolimlar" va har slayddagi "bolim" raqami bo'yicha
export function addSections(data) {
  const B = (data.bolimlar || []).filter(b => b?.nomi).slice(0, 6);
  if (B.length < 2) return data;
  const out = [], seen = new Set();
  data.slides.forEach((sl, i) => {
    const k = Math.round(Number(sl.bolim));
    if (k >= 1 && k <= B.length && !seen.has(k) && i < data.slides.length - 1) { seen.add(k); const b = B[k - 1]; out.push({ layout: "section", num: k, title: b.nomi, image_query: b.image_query, image_prompt: b.image_prompt }); }
    out.push(sl);
  });
  if (seen.size >= 2) { // reja = bo'limlar: prezentatsiya aynan reja bo'yicha boradi
    data.slides = out; const old = (data.reja || []).map(x => typeof x === "string" ? { band: x } : x || {});
    data.reja = B.map((b, i) => ({ band: b.nomi, savol: (old.find(o => String(o.band || "").toLowerCase() === String(b.nomi).toLowerCase()) || old[i] || {}).savol || "" }));
  }
  return data;
}

// AI bergan dars maydonlaridan qo'shimcha slaydlar: motivatsiya → reja → ... interaktiv mashqlar ... → javob → reflektsiya
export function addLessonSlides(data) {
  // Tuzilma: reja → asosiy slaydlar (orasida 2 ta interaktiv metod) → xulosa → Venn+SWOT. Qarmoq/Zeyngarnik savoli va bo'lim slaydlari yo'q.
  const orig = data.slides || [], out = [], inter = (data.interaktiv || []).filter(x => x?.nomi).slice(0, 2);
  if ((data.reja || []).length >= 2) out.push({ layout: "agenda", items: data.reja });
  const mk = m => ({ layout: "method", title: /metod/i.test(m.nomi) ? String(m.nomi) : `«${String(m.nomi).replace(/[«»]/g, "")}» metodi`, task: m.topshiriq || "", steps: (m.bosqichlar || []).filter(Boolean).slice(0, 4).map(String), vaqt: m.vaqt, shakl: m.shakl, natija: m.natija, items: (m.vizual || []).map(x => typeof x === "string" ? x : Object.values(x || {}).join(" — ")), _mt: m });
  const put = m => { const tf = /avtofokus/i.test(m.nomi); if (tf) { out.push(mk({ ...m, _hide: true })); out.push({ ...mk(m), title: `${mk(m).title} — ${STR.answer || "Javob"}`, task: "" }); } else out.push(mk(m)); };
  // Xulosa va tahlil slaydlari oxirida qoladi; metodlar asosiy qismga teng taqsimlanadi (joyi berilgan bo'lsa — o'sha yerda)
  const tailN = orig.filter((s, i) => i >= orig.length - 2 && ["venn_swot", "venn", "swot"].includes(s.layout)).length + 1;
  const body = Math.max(1, orig.length - tailN), placed = new Set();
  const spot = inter.map((m, k) => { const j = Math.round(Number(m.joy)); return j >= 2 && j < body ? j : Math.round(body * (k + 1) / (inter.length + 1)); });
  orig.forEach((sl, i) => {
    out.push(sl);
    inter.forEach((m, k) => { if (!placed.has(k) && i + 1 === spot[k] && i < body) { put(m); placed.add(k); } });
  });
  inter.forEach((m, k) => { if (!placed.has(k)) { out.splice(Math.max(1, out.length - tailN), 0, mk(m)); placed.add(k); } });
  data.slides = out;
  return data;
}

// Vaziyat / Natija paneli: qalin yorliq + matn
function infoBar(s, t, x, y, w, h, label, text, kind) {
  const navy = kind === "natija";
  s.shape(x, y, w, h, { geom: "roundRect", color: navy ? t.dark : "221D18", line: navy ? t.accent : null, lineW: 28575, shadow: true, adj: '<a:gd name="adj" fmla="val 18000"/>' });
  s.text(x + 0.2 * IN, y, w - 0.4 * IN, h, [{ sz: 1700, color: "FFFFFF", align: navy ? "ctr" : "l", runs: [{ t: label + ": ", b: true, color: navy ? "F3D27A" : "FFFFFF" }, { t: text }] }], { anchor: "ctr", inset: 0 });
}
// Hikoya: vaziyat → 3 bosqich (oltin medalyon) → natija, orqada fonga erigan rasm
function storySlide(t, d, n, total) {
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const pic = d._fade || null;
  if (pic) { const ih = H - 1.3 * IN, iw = Math.min(W * 0.62, ih * pic.w / pic.h); s.image(pic, W - iw, 1.2 * IN, iw, ih); }
  const steps = (d.steps || []).slice(0, 4).map(x => typeof x === "string" ? { name: "", text: x } : x), k = Math.max(1, steps.length);
  let y = 1.55 * IN;
  if (d.vaziyat) { const _a = s.mark(); infoBar(s, t, 0.8 * IN, y, W - 1.6 * IN, 0.62 * IN, STR.vaziyat || "Vaziyat", d.vaziyat, "vaziyat"); s.anim(_a); y += 0.95 * IN; }
  const gap = 0.55 * IN, cw = (W - 1.6 * IN - (k - 1) * gap) / k, top = y + 0.38 * IN, bottom = d.natija ? H - 1.45 * IN : H - 0.75 * IN, ch = bottom - top;
  steps.forEach((st, i) => {
    const _a = s.mark(), x = 0.8 * IN + i * (cw + gap), m = 0.72 * IN;
    s.shape(x, top, cw, ch, { geom: "roundRect", color: "FFFBF2", line: t.accent, lineW: 15875, shadow: true, adj: '<a:gd name="adj" fmla="val 7000"/>' });
    s.shape(x + cw / 2 - m / 2, top - m / 2, m, m, { geom: "ellipse", grad: [[0, "F3D27A"], [55, t.accent], [100, "7A5A12"]], gradAng: 45, line: "FFF4D6", lineW: 19050, shadow: true });
    s.text(x + cw / 2 - m / 2, top - m / 2, m, m, [{ t: String(i + 1), sz: 2200, b: true, color: "FFFFFF", align: "ctr", font: "Georgia" }], { anchor: "ctr", inset: 0, fit: false });
    s.text(x + 0.2 * IN, top + m / 2 + 0.12 * IN, cw - 0.4 * IN, 0.6 * IN, [{ t: st.name || "", sz: 2000, b: true, color: t.text, align: "ctr" }], { anchor: "ctr", inset: 0 });
    s.text(x + 0.25 * IN, top + m / 2 + 0.75 * IN, cw - 0.5 * IN, ch - m / 2 - 0.95 * IN, [{ t: st.text || "", sz: 1600, color: t.text, align: "ctr" }], { inset: 0 });
    if (i < k - 1) s.shape(x + cw + 0.08 * IN, top + ch / 2 - 0.2 * IN, gap - 0.16 * IN, 0.4 * IN, { geom: "rightArrow", color: t.accent });
    s.anim(_a);
  });
  if (d.natija) { const _a = s.mark(); infoBar(s, t, 0.8 * IN, H - 1.2 * IN, W - 1.6 * IN, 0.62 * IN, STR.natija || "Natija", d.natija, "natija"); s.anim(_a); }
  return s;
}

// Tushuntirish: markazda ichki tuzilish rasmi, ikki yonda chiziqli o'zbekcha belgilar
function explainSlide(t, d, n, total) {
  const s = new Slide(t.light), ex = d._ex, im = d._exImg;
  const top = 1.45 * IN, bot = H - (d.text ? 1.25 : 0.7) * IN, sz = Math.min(bot - top, 5.3 * IN), ix = (W - sz) / 2, iy = top + (bot - top - sz) / 2;
  if (t.style === "cinema-dark") cineDeco(s, t, { x: W / 2, y: iy + sz * 0.92, r: sz * 0.55 });
  header(s, t, d.title || ex.title, n, total);
  s.image(im, ix, iy, sz, sz);
  const parts = ex.parts.map((p, i) => ({ ...p, i, px: ix + p.x * sz, py: iy + p.y * sz }));
  const sides = [parts.filter(p => p.x < 0.5).sort((a, b) => a.py - b.py), parts.filter(p => p.x >= 0.5).sort((a, b) => a.py - b.py)];
  if (!sides[0].length || !sides[1].length) { const all = parts.sort((a, b) => a.py - b.py), h = Math.ceil(all.length / 2); sides[0] = all.slice(0, h); sides[1] = all.slice(h); }
  const colW = ix - 0.75 * IN, ink = t.dark, acc = t.accent;
  sides.forEach((list, side) => {
    const k = list.length; if (!k) return;
    const slot = (bot - top) / k, lx = side ? ix + sz + 0.35 * IN : 0.45 * IN;
    list.forEach((p, j) => {
      const _a = s.mark(), cy = top + slot * j + slot / 2, bh = Math.min(slot - 0.12 * IN, 1.25 * IN), by = cy - bh / 2;
      const ax = side ? lx - 0.05 * IN : lx + colW + 0.05 * IN;
      s.line(p.px, p.py, ax, cy, acc, 15875);
      s.shape(p.px - 0.07 * IN, p.py - 0.07 * IN, 0.14 * IN, 0.14 * IN, { geom: "ellipse", color: acc, line: "FFFFFF", lineW: 15875 });
      if (t.style !== "dk") s.shape(lx, by, colW, bh, { geom: "roundRect", color: t.card || "FFFFFF", line: acc, lineW: 12700, shadow: true, adj: '<a:gd name="adj" fmla="val 12000"/>' });
      s.shape(side ? lx : lx + colW - 0.09 * IN, by + 0.12 * IN, 0.09 * IN, bh - 0.24 * IN, { color: acc });
      s.text(lx + 0.2 * IN, by + 0.05 * IN, colW - 0.4 * IN, bh - 0.1 * IN, [{ t: p.n, sz: 1700, b: true, color: ink, align: side ? "l" : "r" }, { t: p.d, sz: 1250, color: t.muted || t.text, align: side ? "l" : "r", space: 200 }], { anchor: "ctr", inset: 0 });
      s.anim(_a);
    });
  });
  if (d.text) s.text(0.8 * IN, H - 1.1 * IN, W - 1.6 * IN, 0.5 * IN, [{ t: d.text, sz: 1500, color: t.text, align: "ctr", i: true }], { anchor: "ctr", inset: 0 });
  return s;
}

// Tushuntirishdan oldingi "kirish": obyekt katta ko'rinadi, keyingi slaydda (Morph) kichrayib, qismlari ochiladi
function explainIntroSlide(t, d, n, total) {
  const s = new Slide(t.light), ex = d._ex, im = d._exImg, sz = 5.9 * IN, ix = W - sz - 0.7 * IN, iy = (H - sz) / 2 + 0.2 * IN;
  if (t.style === "cinema-dark") cineDeco(s, t, { x: ix + sz / 2, y: iy + sz * 0.9, r: sz * 0.6 });
  else s.shape(ix - 0.3 * IN, iy - 0.1 * IN, sz + 0.6 * IN, sz + 0.2 * IN, { geom: "ellipse", color: t.soft, alpha: 55 });
  s.image(im, ix, iy, sz, sz);
  const X = 0.85 * IN, Wt = ix - X - 0.4 * IN;
  s.text(X, 1.3 * IN, Wt, 0.45 * IN, [{ t: (STR.inside || "Ichki tuzilishi").toUpperCase(), sz: 1400, b: true, color: t.accent }], { inset: 0, fit: false });
  s.text(X, 1.8 * IN, Wt, 2.0 * IN, [{ t: d.title || ex.title, sz: 4400, b: true, color: t.dark, font: "Georgia" }], { anchor: "t", inset: 0 });
  s.shape(X, 4.05 * IN, 1.1 * IN, 0.06 * IN, { color: t.accent });
  const names = (ex.parts || []).slice(0, 6).map(p => p.n).join(" · ");
  s.text(X, 4.3 * IN, Wt, 1.6 * IN, [{ t: `${(ex.parts || []).length} ${STR.parts || "ta asosiy qism"}`, sz: 2000, b: true, color: t.text }, { t: names, sz: 1500, color: t.muted || t.text, space: 300 }], { inset: 0 });
  footer(s, t, n, total);
  return s;
}
function cineTitle(t, d) {
  const s = new Slide(CINE.bg), X = 0.85 * IN, has = !!d._img, Wt = has ? W * 0.44 : W - 1.7 * IN;
  cineDeco(s, t, has ? { x: W * 0.74, y: H * 0.86, r: 3.2 * IN } : null);
  if (has) s.image(d._img, W * 0.53, 0.9 * IN, W * 0.4, H - 1.8 * IN, { r: 6000, lineW: 0 });
  s.text(X, 1.0 * IN, Wt, 0.4 * IN, [{ t: (STR.present || "Taqdimot").toUpperCase(), sz: 1300, b: true, color: t.accent }], { inset: 0, fit: false });
  const tl = String(d.title || "").length, lw = Math.max(...String(d.title || "").split(/\s+/).map(w => w.length), 1);
  const tsz = Math.min(tl > 60 ? 4000 : tl > 36 ? 4800 : 5600, Math.floor(Wt / IN * 72 / (lw * 0.64)) * 100);
  s.text(X, 1.5 * IN, Wt, 3.0 * IN, [{ t: d.title, sz: tsz, b: true, color: CINE.ink, font: "Georgia" }], { anchor: "b", inset: 0 });
  s.shape(X, 4.75 * IN, 1.2 * IN, 0.07 * IN, { color: t.accent });
  s.text(X, 5.0 * IN, Wt, 1.2 * IN, [{ t: d.subtitle || "", sz: 2000, color: CINE.sub }], { inset: 0 });
  s._full = true; return s;
}
function cineSection(t, d, n, total) {
  const s = new Slide(CINE.bg), X = 0.85 * IN;
  cineDeco(s, t, d._img ? { x: W * 0.76, y: H * 0.85, r: 2.8 * IN } : null);
  if (d._img) s.image(d._img, W * 0.56, 1.1 * IN, W * 0.37, H - 2.2 * IN, { r: 6000, lineW: 0 });
  s.text(X, 1.2 * IN, 6 * IN, 0.4 * IN, [{ t: `${STR.section || "Bo‘lim"} ${d.num || 1}`.toUpperCase(), sz: 1300, b: true, color: t.accent }], { inset: 0, fit: false });
  s.text(X - 0.05 * IN, 1.6 * IN, 6 * IN, 2.1 * IN, [{ t: String(d.num || 1).padStart(2, "0"), sz: 12000, b: true, color: CINE.ink, font: "Georgia" }], { anchor: "t", inset: 0, fit: false });
  s.text(X, 3.9 * IN, d._img ? W * 0.45 : W - 1.7 * IN, 1.8 * IN, [{ t: d.title, sz: 3600, b: true, color: CINE.ink, font: "Georgia" }], { anchor: "t", inset: 0 });
  s.text(W - 1.9 * IN, H - 0.55 * IN, 1.5 * IN, 0.4 * IN, [{ t: `${n} / ${total}`, sz: 1100, color: CINE.sub, align: "r" }], { anchor: "ctr" });
  s._full = true; return s;
}
function cineEnd(t, d) {
  const s = new Slide(CINE.bg), X = 0.85 * IN;
  cineDeco(s, t, { x: W / 2, y: H * 0.9, r: 4 * IN });
  s.text(X, 2.0 * IN, W - 1.7 * IN, 1.8 * IN, [{ t: STR.thx || STR.thanks, sz: 8000, b: true, color: CINE.ink, align: "ctr", font: "Georgia" }], { anchor: "b", inset: 0, fit: false });
  s.shape(W / 2 - 0.6 * IN, 4.05 * IN, 1.2 * IN, 0.07 * IN, { color: t.accent });
  s.text(X, 4.3 * IN, W - 1.7 * IN, 1.0 * IN, [{ t: STR.thanks, sz: 2000, b: true, color: CINE.sub, align: "ctr" }, { t: d.title, sz: 1500, color: CINE.sub, align: "ctr", space: 400 }], { inset: 0 });
  s._full = true; return s;
}

const LAYOUTS = { definition: definitionSlide, cases: casesSlide, formula: formulaSlide, explain_intro: explainIntroSlide, venn_swot: vennSwotSlide, explain: explainSlide, story: storySlide, roadmap: roadmapSlide, snake: snakeSlide, wordcloud: wordcloudSlide, hexagons: hexagonsSlide, petals: petalsSlide, arrows: arrowsSlide, hub: hubSlide, target: targetSlide, tiles: tilesSlide, ranking: rankingSlide, kpi: kpiSlide, glass_bars: glassBarsSlide, trend: trendSlide, before_after: beforeAfterSlide, milestones: milestonesSlide, steps: stepsMetricSlide, percents: percentsSlide, regions: regionsSlide, section: sectionSlide, person: visualSlide, tree: visualSlide, pictogram: visualSlide, map: visualSlide, facts: visualSlide, question: questionSlide, agenda: agendaSlide, method: methodSlide, closing: closingSlide, process: processSlide, cause_effect: causeEffectSlide, structure: structureSlide,  image: imageSlide, timeline: timelineSlide, stats: statsSlide, chart: chartSlide, comparison: comparisonSlide, quote: quoteSlide, table: tableSlide, hero: heroSlide, gallery: gallerySlide,
  donut: donutSlide, hbar: hbarSlide, cycle: cycleSlide, pyramid: pyramidSlide, venn: vennSlide, cluster: clusterSlide,
  funnel: funnelSlide, swot: swotSlide, stairs: stairsSlide, rings: ringsSlide, proscons: prosconsSlide, numbered: numberedSlide };

// ---------------- PPTX paketi ----------------
const THEME_XML = HDR + `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Bot"><a:themeElements><a:clrScheme name="Bot"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F3A5F"/></a:dk2><a:lt2><a:srgbClr val="EEECE1"/></a:lt2><a:accent1><a:srgbClr val="1F3A5F"/></a:accent1><a:accent2><a:srgbClr val="C9A227"/></a:accent2><a:accent3><a:srgbClr val="0F4C5C"/></a:accent3><a:accent4><a:srgbClr val="6B1D1D"/></a:accent4><a:accent5><a:srgbClr val="5B6472"/></a:accent5><a:accent6><a:srgbClr val="F59E0B"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Bot"><a:majorFont><a:latin typeface="Georgia"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Bot"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
const REL_NS = `xmlns="http://schemas.openxmlformats.org/package/2006/relationships"`;
const RT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";


// ---------------- Ma'ruzachi matni (speaker notes) ----------------
const NOTES_MASTER = () => HDR + `<p:notesMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${GRP}` +
  `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="381000" y="685800"/><a:ext cx="6096000" cy="3429000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:sp>` +
  `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="uz-Latn-UZ"/></a:p></p:txBody></p:sp>` +
  `</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:notesStyle><a:lvl1pPr marL="0" algn="l"><a:defRPr sz="1400"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:notesStyle></p:notesMaster>`;

const notesSlide = text => HDR + `<p:notes ${NS}><p:cSld><p:spTree>${GRP}` +
  `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>` +
  `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>` +
  String(text).split(/\n+/).filter(Boolean).map(p => `<a:p><a:r><a:rPr lang="uz-Latn-UZ" sz="1400" dirty="0"/><a:t>${esc(p)}</a:t></a:r></a:p>`).join("") +
  `</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`;

// data: { title, subtitle, slides:[...], notes_title?, quiz?:[{q, options[4], answer}] }
// opts: { theme, lang, notes: bool, quiz: bool }
export async function buildPptx(data, opts = {}) {
  cleanDeep(data);
  STR = STRINGS[opts.lang] || STRINGS.uz;
  CUR_BG = data._bg || null;
  const t = THEMES[(opts.theme || 0) % THEMES.length];
  const quiz = opts.quiz ? (data.quiz || []).filter(q => q?.q && q?.options?.length >= 2).slice(0, 6) : [];
  const qChunks = [];
  for (let i = 0; i < quiz.length; i += 3) qChunks.push(quiz.slice(i, i + 3));
  const total = data.slides.length + qChunks.length + (quiz.length ? 1 : 0);

  const slides = [titleSlide(t, data)];
  const notes = [data.notes || data.subtitle || ""];
  const B = data.bolimlar || []; let sec = "";
  data.slides.forEach((d, i) => {
    const fn = LAYOUTS[d.layout] || imageSlide;
    if (d.layout === "section") sec = d.title; else if (B[Math.round(Number(d.bolim)) - 1]?.nomi) sec = B[Math.round(Number(d.bolim)) - 1].nomi;
    let tt = t.style ? { ...t, _eb: sec || data.title } : t;
    if (t.style === "cinema" && (d.layout === "explain" || d.layout === "explain_intro")) tt = cineTheme(t);
    let sl;
    if (d.layout === "agenda" && d._side && !d._hero) d._hero = d._side; // reja slaydida rasm o'ng tomonda (o'z joyi bor)
    const side = d._side && SIDE_LAYOUTS.has(d.layout) && !["definition", "agenda"].includes(d.layout) ? d._side : null;
    if (side) W = Math.round(W0 * sideK(d.layout));
    try { sl = fn(tt, d, i + 1, total); } catch { W = W0; sl = imageSlide(t, { title: d.title, bullets: d.bullets || [], _img: side }, i + 1, total); } finally { W = W0; }
    if (side && sl.images.every(x => x.img !== side)) sidePanel(sl, t, side, sideK(d.layout));
    slides.push(sl); notes.push(d.notes || "");
  });
  let n = data.slides.length;
  qChunks.forEach((qs, ci) => { slides.push(quizSlide(t, qs, ci * 3 + 1, ++n, total)); notes.push(""); });
  if (quiz.length) { slides.push(answersSlide(t, quiz, ++n, total)); notes.push(quiz.map((q, i) => `${i + 1}. ${LETTERS[Number(q.answer) || 0]}) ${(q.options || [])[Number(q.answer) || 0] || ""}`).join("\n")); }
  slides.push(endSlide(t, data)); notes.push("");
  // Morph: har slayddagi eng katta rasm "!!pic" nomini oladi — PowerPoint uni keyingi slaydga silliq ko'chiradi
  for (const sl of slides) {
    if (sl.shapes.some(x => x.includes('name="!!pic"'))) continue; // 3D model allaqachon nomlangan
    let best = -1, area = 0;
    sl.shapes.forEach((x, i) => { if (!x.startsWith("<p:pic>")) return; const m = x.match(/<a:ext cx="(\d+)" cy="(\d+)"/); const a = m ? +m[1] * +m[2] : 0; if (a > area) { area = a; best = i; } });
    if (best >= 0) sl.shapes[best] = sl.shapes[best].replace(/name="[^"]*"/, 'name="!!pic"');
  }
  if (t.style === "parchment" && data._tex) for (const sl of slides) if (sl.bg === t.light && !sl._full) { sl.image(data._tex, 0, 0, W, H); sl.shapes.unshift(sl.shapes.pop()); }

  const withNotes = !!opts.notes;
  const files = {};
  const media = new Map(), charts = [], xlsxJobs = []; let chartN = 0;
  // EdCore suv belgisi: har bir slayd pastida, o'rtada — kichik va xira (fon rangiga moslab)
  if (!opts.noBrand) slides.forEach(s => {
    const c = String(s.bg || "FFFFFF").replace("#", ""), lum = (parseInt(c.slice(0, 2), 16) * 299 + parseInt(c.slice(2, 4), 16) * 587 + parseInt(c.slice(4, 6), 16) * 114) / 1000 || 255;
    const bh = 0.27 * IN, bw = bh * BADGE.w / BADGE.h; void lum;
    s.image(BADGE_IMG, W / 2 - bw / 2, H - bh - 0.07 * IN, bw, bh);
  });
  if (opts.watermark) slides.forEach(s => {
    s.shape(W - 2.2 * IN, 0.18 * IN, 1.9 * IN, 0.5 * IN, { geom: "roundRect", color: "C62828" });
    s.text(W - 2.2 * IN, 0.18 * IN, 1.9 * IN, 0.5 * IN, [{ t: opts.watermark, sz: 1500, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
  });
  slides.forEach((s, i) => {
    let rels = `<Relationship Id="rId1" Type="${RT}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`;
    for (const im of s.images) {
      if (im.glb) { // 3D model fayli
        if (!media.has(im.glb.glb)) { const nm = `model3d${media.size + 1}.glb`; media.set(im.glb.glb, nm); files[`ppt/media/${nm}`] = im.glb.glb; }
        rels += `<Relationship Id="${im.rid}" Type="http://schemas.microsoft.com/office/2017/06/relationships/model3d" Target="../media/${media.get(im.glb.glb)}"/>`; continue;
      }
      if (!media.has(im.img)) { const nm = `image${media.size + 1}.${im.img.ext === "png" ? "png" : "jpeg"}`; media.set(im.img, nm); files[`ppt/media/${nm}`] = im.img.bytes; }
      rels += `<Relationship Id="${im.rid}" Type="${RT}/image" Target="../media/${media.get(im.img)}"/>`;
    }
    for (const ch of s.charts) {
      const k = ++chartN; charts.push(k);
      files[`ppt/charts/chart${k}.xml`] = chartXml(ch.spec);
      files[`ppt/charts/_rels/chart${k}.xml.rels`] = HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/package" Target="../embeddings/Microsoft_Excel_Worksheet${k}.xlsx"/></Relationships>`;
      xlsxJobs.push(chartXlsx(ch.spec).then(b => { files[`ppt/embeddings/Microsoft_Excel_Worksheet${k}.xlsx`] = b; }));
      rels += `<Relationship Id="${ch.rid}" Type="${RT}/chart" Target="../charts/chart${k}.xml"/>`;
    }
    if (withNotes) {
      rels += `<Relationship Id="rId100" Type="${RT}/notesSlide" Target="../notesSlides/notesSlide${i + 1}.xml"/>`;
      files[`ppt/notesSlides/notesSlide${i + 1}.xml`] = notesSlide(notes[i] || " ");
      files[`ppt/notesSlides/_rels/notesSlide${i + 1}.xml.rels`] = HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/notesMaster" Target="../notesMasters/notesMaster1.xml"/><Relationship Id="rId2" Type="${RT}/slide" Target="../slides/slide${i + 1}.xml"/></Relationships>`;
    }
    files[`ppt/slides/slide${i + 1}.xml`] = s.xml();
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = HDR + `<Relationships ${REL_NS}>${rels}</Relationships>`;
  });

  const ns = slides.length;
  files["[Content_Types].xml"] = HDR + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Default Extension="glb" ContentType="model/gltf.binary"/><Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
    slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("") +
    charts.map(k => `<Override PartName="/ppt/charts/chart${k}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`).join("") +
    (withNotes ? `<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/><Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
      slides.map((_, i) => `<Override PartName="/ppt/notesSlides/notesSlide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`).join("") : "") +
    `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;
  files["_rels/.rels"] = HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${RT}/extended-properties" Target="docProps/app.xml"/></Relationships>`;
  files["docProps/core.xml"] = HDR + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(data.title)}</dc:title><dc:creator>Slayd Core</dc:creator></cp:coreProperties>`;
  files["docProps/app.xml"] = HDR + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Slayd Core</Application><Slides>${ns}</Slides></Properties>`;
  const nmRel = withNotes ? `<Relationship Id="rId${ns + 3}" Type="${RT}/notesMaster" Target="notesMasters/notesMaster1.xml"/>` : "";
  files["ppt/presentation.xml"] = HDR + `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
    (withNotes ? `<p:notesMasterIdLst><p:notesMasterId r:id="rId${ns + 3}"/></p:notesMasterIdLst>` : "") + `<p:sldIdLst>` +
    slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join("") +
    `</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
  files["ppt/_rels/presentation.xml.rels"] = HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="${RT}/theme" Target="theme/theme1.xml"/>` +
    slides.map((_, i) => `<Relationship Id="rId${i + 3}" Type="${RT}/slide" Target="slides/slide${i + 1}.xml"/>`).join("") + nmRel + `</Relationships>`;
  files["ppt/slideMasters/slideMaster1.xml"] = HDR + `<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${GRP}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
  files["ppt/slideMasters/_rels/slideMaster1.xml.rels"] = HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${RT}/theme" Target="../theme/theme1.xml"/></Relationships>`;
  files["ppt/slideLayouts/slideLayout1.xml"] = HDR + `<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${GRP}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  files["ppt/slideLayouts/_rels/slideLayout1.xml.rels"] = HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`;
  files["ppt/theme/theme1.xml"] = THEME_XML;
  if (withNotes) {
    files["ppt/notesMasters/notesMaster1.xml"] = NOTES_MASTER();
    files["ppt/notesMasters/_rels/notesMaster1.xml.rels"] = HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/theme" Target="../theme/theme2.xml"/></Relationships>`;
    files["ppt/theme/theme2.xml"] = THEME_XML;
  }
  await Promise.all(xlsxJobs);
  return { bytes: await zip(files), count: ns };
}
