// PowerPoint (.pptx) yasash: slayd turlari, rasmlar, ma'ruza matni, test slaydlari
import { esc, HDR, zip, b64ToBytes } from "./util.js";

const W = 12192000, H = 6858000, IN = 914400;

export const THEMES = [
  { name: "Tarixiy",   dark: "1F3A5F", accent: "C9A227", light: "F7F4EC", text: "1E1E1E", muted: "5B6472", soft: "E9E1CC", sub: "E8D9A8" },
  { name: "Zamonaviy", dark: "0F4C5C", accent: "F59E0B", light: "F8FAFC", text: "1F2937", muted: "64748B", soft: "DCEFF2", sub: "FDE7B0" },
  { name: "Klassik",   dark: "6B1D1D", accent: "D4A373", light: "FFFBF5", text: "292524", muted: "78716C", soft: "F3E3D3", sub: "FDE7D0" },
  { name: "Tabiat",    dark: "1B4332", accent: "74C69D", light: "F4FAF6", text: "1B2420", muted: "5F6F66", soft: "D8EFE2", sub: "C7EBD6" },
  { name: "Ilmiy",     dark: "2E1A47", accent: "E76F51", light: "F8F6FB", text: "201A2B", muted: "6B6478", soft: "E6DFF0", sub: "F6C9BC" },
  { name: "Okean",     dark: "0B3954", accent: "08A4BD", light: "F3FAFC", text: "102A36", muted: "5A7482", soft: "D3EEF4", sub: "B5E6F0" },
  { name: "Quyosh",    dark: "7C2D12", accent: "F59E0B", light: "FFF9F0", text: "2B1A10", muted: "7A6355", soft: "FBE6CC", sub: "FDE2B0" },
  { name: "Minimal",   dark: "1F2937", accent: "2563EB", light: "FFFFFF", text: "111827", muted: "6B7280", soft: "E5E7EB", sub: "BFDBFE" },
];
const PALETTE = ["accent", "dark", "muted"];

// ---------------- Rasmlar (Wikipedia / Wikimedia) ----------------
const UA = { "User-Agent": "PrezentatsiyaBot/2.0 (Telegram education bot)" };

async function wikiPages(api) {
  const r = await fetch(api, { headers: UA });
  const d = await r.json();
  return Object.values(d?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
}
const usedImages = new Set(); // bitta prezentatsiyada bir xil rasm takrorlanmasin

async function findImage(query, big) {
  if (!query) return null;
  const size = big ? 1600 : 1100;
  const base = `https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages&piprop=thumbnail&pithumbsize=${size}`;
  try {
    // 1) aniq maqola nomi, 2) qidiruv
    const pages = [
      ...(await wikiPages(`${base}&redirects=1&titles=${encodeURIComponent(query)}`)),
      ...(await wikiPages(`${base}&generator=search&gsrlimit=4&gsrsearch=${encodeURIComponent(query)}`)),
    ];
    for (const p of pages) {
      const th = p.thumbnail;
      if (!th?.source || usedImages.has(th.source)) continue;
      if (!/\.(jpe?g|png)$/i.test(th.source.split("?")[0]) && !/\.svg\.png$/i.test(th.source)) continue;
      if (th.width < 300 || th.height < 220) continue;
      const ir = await fetch(th.source, { headers: UA });
      if (!ir.ok) continue;
      const type = ir.headers.get("content-type") || "";
      const ext = type.includes("png") ? "png" : type.includes("jpeg") || type.includes("jpg") ? "jpeg" : null;
      if (!ext) continue;
      const bytes = new Uint8Array(await ir.arrayBuffer());
      if (bytes.length > 2_500_000) continue;
      usedImages.add(th.source);
      return { bytes, ext, w: th.width, h: th.height, src: "wiki" };
    }
  } catch (e) { /* rasm topilmasa — AI chizadi */ }
  return null;
}

// AI rasm chizadi (Cloudflare Workers AI): avval FLUX.2 [klein], xato bo'lsa FLUX.1 schnell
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

async function getImage(env, query, prompt, style, big) {
  const p = prompt ? `${prompt}${style ? `, ${style}` : ""}` : null;
  return (await findImage(query, big)) || (await drawImage(env, p, big));
}

const IMAGE_LAYOUTS = new Set(["image", "quote", "hero"]);
export async function attachImages(env, data) {
  usedImages.clear();
  const style = data.visual_style || "";
  const jobs = [getImage(env, data.image_query, data.image_prompt, style, true).then(img => { data._img = img; })];
  for (const s of data.slides) {
    if (IMAGE_LAYOUTS.has(s.layout) || !LAYOUTS[s.layout]) {
      const prompt = s.image_prompt || (s.title ? `${s.title}, ${data.title}, detailed educational illustration` : null);
      jobs.push(getImage(env, s.image_query, prompt, style, s.layout === "hero").then(img => { s._img = img; }));
    }
    if (s.layout === "gallery") for (const it of (s.items || []).slice(0, 3))
      jobs.push(getImage(env, it.image_query, it.image_prompt || `${it.name}, ${data.title}`, style).then(img => { it._img = img; }));
  }
  await Promise.all(jobs);
}

// ---------------- XML yordamchilari ----------------
const NS = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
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
  // gradient qatlam: stops = [[pos 0-100, color, alpha 0-100], ...], ang — gradus
  grad(x, y, w, h, stops, ang = 0) {
    const gs = stops.map(([pos, c, a]) => `<a:gs pos="${pos * 1000}"><a:srgbClr val="${c}"><a:alpha val="${a * 1000}"/></a:srgbClr></a:gs>`).join("");
    this.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id++}" name="G"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${R(x)}" y="${R(y)}"/><a:ext cx="${R(w)}" cy="${R(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:gradFill rotWithShape="1"><a:gsLst>${gs}</a:gsLst><a:lin ang="${ang * 60000}" scaled="0"/></a:gradFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`);
  }
  // rasm ramkani to'liq to'ldiradi (ortiqchasi kesiladi); frame — yumaloq burchak, oq hoshiya va soya
  image(img, x, y, w, h, frame) {
    const rid = `rId${this.images.length + 2}`;
    this.images.push({ rid, img });
    const fr = w / h, ir = img.w / img.h;
    let l = 0, t = 0;
    if (ir > fr) l = R((1 - fr / ir) / 2 * 100000); else t = R((1 - ir / fr) / 2 * 100000);
    this.shapes.push(`<p:pic><p:nvPicPr><p:cNvPr id="${this.id++}" name="Rasm"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:srcRect l="${l}" t="${t}" r="${l}" b="${t}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${R(x)}" y="${R(y)}"/><a:ext cx="${R(w)}" cy="${R(h)}"/></a:xfrm>${frame
      ? `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${frame.r ?? 6000}"/></a:avLst></a:prstGeom>${frame.lineW === 0 ? "<a:ln><a:noFill/></a:ln>" : `<a:ln w="${frame.lineW ?? 38100}"><a:solidFill><a:srgbClr val="${frame.line || "FFFFFF"}"/></a:solidFill></a:ln>`}<a:effectLst><a:outerShdw blurRad="190500" dist="63500" dir="5400000" algn="t" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="30000"/></a:srgbClr></a:outerShdw></a:effectLst>`
      : `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`}</p:spPr></p:pic>`);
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

// Wikipedia rasmlari uchun kichik manba yozuvi
function credit(s, img, x, y, w, light) {
  if (img?.src !== "wiki") return;
  s.text(x, y, w, 0.3 * IN, [{ t: "Rasm: Wikimedia Commons", sz: 900, color: light ? "FFFFFF" : "8A8A8A", align: "r" }], { anchor: "ctr", inset: 0 });
}

function titleSlide(t, d) {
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
  const s = new Slide(t.light);
  header(s, t, d.title, n, total);
  const k = items.length, gap = 0.4 * IN, x0 = 0.75 * IN, cw = (W - 2 * x0 - gap * (k - 1)) / k, y = 1.75 * IN, ih = 3.0 * IN;
  items.forEach((it, i) => {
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
  });
  if (items.some(it => it._img?.src === "wiki")) credit(s, { src: "wiki" }, W - 3.4 * IN, H - 0.55 * IN, 1.4 * IN + 0.6 * IN);
  return s;
}

function imageSlide(t, d, n, total) {
  const s = new Slide(t.light);
  const bullets = (d.bullets || []).slice(0, 5);
  const sz = bulletSize(bullets);
  if (d._img && n % 3 === 2) { // ramkali rasm varianti
    const right = n % 2 === 0, iw = W * 0.4, ih = 4.9 * IN, ix = right ? W - iw - 0.7 * IN : 0.7 * IN, iy = 1.55 * IN;
    header(s, t, d.title, n, total);
    s.shape(right ? ix + 0.25 * IN : ix - 0.25 * IN, iy + 0.25 * IN, iw, ih, { geom: "roundRect", color: t.accent, alpha: 35, adj: '<a:gd name="adj" fmla="val 6000"/>' });
    s.image(d._img, ix, iy, iw, ih, {});
    const tx = right ? 0.8 * IN : ix + iw + 0.6 * IN, tw = W - iw - 2.1 * IN;
    s.text(tx, 1.75 * IN, tw, 4.9 * IN, bullets.map(b => ({ t: b, sz, color: t.text, bullet: t.accent, space: 1400 })));
    credit(s, d._img, ix, iy + ih + 0.05 * IN, iw);
  } else if (d._img) {
    const right = n % 2 === 1, iw = W * 0.42;
    const ix = right ? W - iw : 0, tx = right ? 0.8 * IN : iw + 0.6 * IN, tw = W - iw - 1.4 * IN;
    s.image(d._img, ix, 0, iw, H);
    s.shape(right ? ix : ix + iw - 0.1 * IN, 0, 0.1 * IN, H, { color: t.accent });
    s.shape(tx, 0.75 * IN, 0.12 * IN, 0.75 * IN, { color: t.accent });
    s.text(tx + 0.25 * IN, 0.55 * IN, tw - 0.25 * IN, 1.15 * IN, [{ t: d.title, sz: 3000, b: true, color: t.dark, font: "Georgia" }], { anchor: "ctr" });
    s.text(tx, 1.95 * IN, tw, 4.9 * IN, bullets.map(b => ({ t: b, sz, color: t.text, bullet: t.accent, space: 1400 })));
    s.text(right ? tx : W - 1.9 * IN, H - 0.55 * IN, 1.5 * IN, 0.4 * IN, [{ t: `${n} / ${total}`, sz: 1100, color: t.muted, align: right ? "l" : "r" }], { anchor: "ctr" });
    credit(s, d._img, ix + iw - 3.1 * IN, H - 0.45 * IN, 2.95 * IN, true);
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
  const longest = Math.max(...rows.flat().map(x => String(x ?? "").length), 1);
  const fs = longest > 70 ? 1300 : longest > 45 ? 1500 : 1700;
  let x = x0;
  for (let c = 0; c < nc; c++) {
    s.shape(x, y0, cw[c], hh, { color: c % 2 ? t.accent : t.dark, line: "FFFFFF", lineW: 19050 });
    s.text(x, y0, cw[c], hh, [{ t: cols[c] || "", sz: 1600, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 45720 });
    rows.forEach((r, ri) => {
      const y = y0 + hh + ri * rh;
      s.shape(x, y, cw[c], rh, { color: ri % 2 ? t.soft : "FFFFFF", line: "FFFFFF", lineW: 19050 });
      s.text(x, y, cw[c], rh, [{ t: String(r[c] ?? ""), sz: fs, b: c === 0, color: c === 0 ? t.dark : t.text, align: c === 0 ? "l" : "ctr" }], { anchor: "ctr", inset: 64008 });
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

function endSlide(t, d) {
  const s = new Slide(t.dark);
  if (d._img) { s.image(d._img, 0, 0, W, H); s.grad(0, 0, W, H, [[0, t.dark, 88], [100, t.dark, 70]], 90); }
  s.shape(W / 2 - 0.6 * IN, 2.55 * IN, 1.2 * IN, 0.07 * IN, { color: t.accent });
  s.text(0.9 * IN, 2.8 * IN, W - 1.8 * IN, 1.3 * IN, [{ t: STR.thanks, sz: 4400, b: true, color: "FFFFFF", align: "ctr", font: "Georgia" }], { anchor: "ctr" });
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
  const lists = [[d.causes || [], 0.6 * IN, STR.causes, t.dark], [d.effects || [], W - 0.6 * IN - colW, STR.effects, t.accent]];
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

// ---------------- Tilga bog'liq qat'iy matnlar ----------------
export const STRINGS = {
  uz:  { thanks: "E’tiboringiz uchun rahmat!", causes: "SABABLAR", effects: "OQIBATLAR", quiz: "Mavzu bo‘yicha test", answers: "Test javoblari", q: "savol" },
  uzc: { thanks: "Эътиборингиз учун раҳмат!", causes: "САБАБЛАР", effects: "ОҚИБАТЛАР", quiz: "Мавзу бўйича тест", answers: "Тест жавоблари", q: "савол" },
  ru:  { thanks: "Спасибо за внимание!", causes: "ПРИЧИНЫ", effects: "ПОСЛЕДСТВИЯ", quiz: "Тест по теме", answers: "Ответы к тесту", q: "вопрос" },
  en:  { thanks: "Thank you for your attention!", causes: "CAUSES", effects: "EFFECTS", quiz: "Topic quiz", answers: "Quiz answers", q: "question" },
};
let STR = STRINGS.uz;

// ---------------- Test slaydlari ----------------
const LETTERS = ["A", "B", "C", "D"];
function quizSlide(t, qs, startNo, n, total) {
  const s = new Slide(t.light);
  header(s, t, STR.quiz, n, total);
  const k = qs.length, top = 1.7 * IN, gap = 0.15 * IN, bh = (H - top - 0.75 * IN - gap * (k - 1)) / k;
  qs.forEach((q, i) => {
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

const LAYOUTS = { process: processSlide, cause_effect: causeEffectSlide, structure: structureSlide,  image: imageSlide, timeline: timelineSlide, stats: statsSlide, chart: chartSlide, comparison: comparisonSlide, quote: quoteSlide, table: tableSlide, hero: heroSlide, gallery: gallerySlide };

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
  STR = STRINGS[opts.lang] || STRINGS.uz;
  const t = THEMES[(opts.theme || 0) % THEMES.length];
  const quiz = opts.quiz ? (data.quiz || []).filter(q => q?.q && q?.options?.length >= 2).slice(0, 6) : [];
  const qChunks = [];
  for (let i = 0; i < quiz.length; i += 3) qChunks.push(quiz.slice(i, i + 3));
  const total = data.slides.length + qChunks.length + (quiz.length ? 1 : 0);

  const slides = [titleSlide(t, data)];
  const notes = [data.notes || data.subtitle || ""];
  data.slides.forEach((d, i) => {
    const fn = LAYOUTS[d.layout] || imageSlide;
    let sl;
    try { sl = fn(t, d, i + 1, total); } catch { sl = imageSlide(t, { title: d.title, bullets: d.bullets || [] }, i + 1, total); }
    slides.push(sl); notes.push(d.notes || "");
  });
  let n = data.slides.length;
  qChunks.forEach((qs, ci) => { slides.push(quizSlide(t, qs, ci * 3 + 1, ++n, total)); notes.push(""); });
  if (quiz.length) { slides.push(answersSlide(t, quiz, ++n, total)); notes.push(quiz.map((q, i) => `${i + 1}. ${LETTERS[Number(q.answer) || 0]}) ${(q.options || [])[Number(q.answer) || 0] || ""}`).join("\n")); }
  slides.push(endSlide(t, data)); notes.push("");

  const withNotes = !!opts.notes;
  const files = {};
  const media = new Map();
  if (opts.watermark) slides.forEach(s => {
    s.shape(W - 2.2 * IN, 0.18 * IN, 1.9 * IN, 0.5 * IN, { geom: "roundRect", color: "C62828" });
    s.text(W - 2.2 * IN, 0.18 * IN, 1.9 * IN, 0.5 * IN, [{ t: opts.watermark, sz: 1500, b: true, color: "FFFFFF", align: "ctr" }], { anchor: "ctr", inset: 0 });
  });
  slides.forEach((s, i) => {
    let rels = `<Relationship Id="rId1" Type="${RT}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`;
    for (const im of s.images) {
      if (!media.has(im.img)) { const nm = `image${media.size + 1}.${im.img.ext === "png" ? "png" : "jpeg"}`; media.set(im.img, nm); files[`ppt/media/${nm}`] = im.img.bytes; }
      rels += `<Relationship Id="${im.rid}" Type="${RT}/image" Target="../media/${media.get(im.img)}"/>`;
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
  files["[Content_Types].xml"] = HDR + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
    slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("") +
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
  return { bytes: await zip(files), count: ns };
}
