// O'qituvchi yuborgan fayllarni o'qish: PDF (unpdf / PDF.js) va Word (mammoth) — matn va rasmlar
import { extractText, getDocumentProxy, extractImages, mammoth } from "./vendor/docread.mjs";

// --- PNG kodlovchi (PDF ichidagi rasm piksellari uchun) ---
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
async function zlib(bytes) { const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate")); return new Uint8Array(await new Response(s).arrayBuffer()); }
function chunk(type, data) {
  const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
  dv.setUint32(0, data.length); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8); dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length))); return out;
}
// pixels: RGB yoki RGBA (channels 3/4), kerak bo'lsa kichraytiriladi (maxW)
export async function encodePng(pixels, w, h, ch, maxW = 1200) {
  let sw = w, sh = h, src = pixels, step = 1;
  if (w > maxW) { step = w / maxW; sw = maxW; sh = Math.max(1, Math.round(h / step)); }
  const oc = ch === 4 ? 4 : 3, raw = new Uint8Array(sh * (sw * oc + 1));
  for (let y = 0; y < sh; y++) {
    const sy = Math.min(h - 1, Math.floor(y * step)), ro = y * (sw * oc + 1); raw[ro] = 0;
    for (let x = 0; x < sw; x++) {
      const sx = Math.min(w - 1, Math.floor(x * step)), si = (sy * w + sx) * ch, di = ro + 1 + x * oc;
      if (ch === 1) { raw[di] = raw[di + 1] = raw[di + 2] = src[si]; } else { raw[di] = src[si]; raw[di + 1] = src[si + 1]; raw[di + 2] = src[si + 2]; if (oc === 4) raw[di + 3] = src[si + 3]; }
    }
  }
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, sw); dv.setUint32(4, sh); ihdr[8] = 8; ihdr[9] = oc === 4 ? 6 : 2;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", await zlib(raw)), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return { bytes: out, ext: "png", w: sw, h: sh };
}

// --- PDF ---
export async function pdfText(bytes, maxChars = 80000) {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  const pages = (Array.isArray(text) ? text : [text]).map((t, i) => `[${i + 1}-bet]\n${String(t || "").replace(/[ \t]+\n/g, "\n").trim()}`);
  const out = pages.join("\n\n").slice(0, maxChars);
  const letters = (out.match(/\p{L}/gu) || []).length;
  return { text: out, pages: totalPages, scanned: letters < Math.max(150, totalPages * 40) }; // matn qatlami yo'q — skaner
}
// Darslik rasmlari (kichik bezaklar tashlab yuboriladi)
export async function pdfImages(bytes, { max = 8, maxPages = 30, minW = 280, minH = 200, pages = null } = {}) {
  const pdf = await getDocumentProxy(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)), out = [];
  const list = pages ? pages.filter(p => p >= 1 && p <= pdf.numPages) : Array.from({ length: Math.min(pdf.numPages, maxPages) }, (_, i) => i + 1);
  const seen = new Set();
  for (const p of list) { if (out.length >= max) break;
    let imgs = []; try { imgs = await extractImages(pdf, p); } catch { continue; }
    for (const im of imgs) {
      if (out.length >= max) break;
      if (!im?.data || im.width < minW || im.height < minH || im.width / im.height > 4 || im.height / im.width > 4) continue;
      const sig = `${im.width}x${im.height}:${im.data[0]},${im.data[im.data.length >> 1]},${im.data[im.data.length - 1]}`; if (seen.has(sig)) continue; seen.add(sig); // bir xil bezak qayta-qayta
      try { const png = await encodePng(im.data, im.width, im.height, im.channels || Math.round(im.data.length / (im.width * im.height))); if (png.bytes.length < 2_400_000) out.push({ ...png, src: "doc", page: p }); } catch {}
    }
  }
  return out;
}

// --- Word: sarlavha, ro'yxat va jadvallar saqlangan matn + ichidagi rasmlar ---
const unhtml = s => s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
export async function docxRead(bytes, { maxChars = 80000, wantImages = false } = {}) {
  const imgs = [];
  const r = await mammoth.convertToHtml({ arrayBuffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }, {
    convertImage: mammoth.images.imgElement(async (image) => {
      if (wantImages && imgs.length < 8 && /png|jpe?g/.test(image.contentType || "")) {
        try { const b = new Uint8Array(await image.read()); if (b.length > 15000 && b.length < 2_400_000) imgs.push({ bytes: b, ext: /png/.test(image.contentType) ? "png" : "jpeg" }); } catch {}
      }
      return { src: "" };
    }),
  });
  let h = r.value || "";
  h = h.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g, (_, n, t) => `\n${"#".repeat(+n)} ${unhtml(t)}\n`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/g, (_, t) => `\n- ${unhtml(t)}`)
    .replace(/<tr[^>]*>([\s\S]*?)<\/tr>/g, (_, t) => `\n| ${[...t.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => unhtml(m[1]).trim()).join(" | ")} |`)
    .replace(/<\/p>/g, "\n").replace(/<br\s*\/?>/g, "\n");
  const text = unhtml(h).replace(/\n{3,}/g, "\n\n").trim().slice(0, maxChars);
  // o'lchamlarni JPEG/PNG sarlavhasidan olamiz
  for (const im of imgs) Object.assign(im, imgSize(im.bytes), { src: "doc" });
  return { text, images: imgs.filter(i => i.w >= 280 && i.h >= 200) };
}
export function imgSize(b) {
  if (b[0] === 0x89) { const dv = new DataView(b.buffer, b.byteOffset); return { w: dv.getUint32(16), h: dv.getUint32(20) }; }
  let i = 2; while (i < b.length - 9) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] }; i += 2 + len; }
  return { w: 0, h: 0 };
}
