// Umumiy yordamchi funksiyalar: matn, vaqt, ZIP (pptx/docx uchun)

// Telefonda joylanganda tahrirlovchi qator boshlariga bo'sh joy qo'shib yuborishi mumkin — tozalaymiz
export const tidy = s => String(s).replace(/\n[ \t]+/g, "\n").replace(/[ \t]{2,}/g, " ");

export const esc = s => String(s ?? "")
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const HDR = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;

export const nowLocal = () => new Date(Date.now() + 5 * 3600e3).toISOString().replace("T", " ").slice(0, 16); // Toshkent vaqti
export const today = () => nowLocal().slice(0, 10);
export const num = (v, d) => (v != null && v !== "" && !isNaN(Number(v)) ? Number(v) : d);
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export function b64ToBytes(b64) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64);
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function toB64(bytes) {
  if (bytes.toBase64) return bytes.toBase64();
  let s = ""; const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}

// ---------------- ZIP ----------------
// XML fayllar siqiladi (gzip orqali), rasmlar siqilmasdan saqlanadi (ular allaqachon siqilgan — CPU tejaladi)
async function gzipParts(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
  const gz = new Uint8Array(await new Response(stream).arrayBuffer());
  const dv = new DataView(gz.buffer, gz.byteOffset, gz.byteLength);
  return { data: gz.subarray(10, gz.length - 8), crc: dv.getUint32(gz.length - 8, true) };
}

const CRC_T = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return t;
})();
function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }

export async function zip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const entries = await Promise.all(Object.entries(files).map(async ([name, content]) => {
    const raw = typeof content === "string" ? enc.encode(content) : content;
    if (typeof content !== "string") return { nb: enc.encode(name), raw, data: raw, crc: crc32(raw), store: true };
    const { data, crc } = await gzipParts(raw);
    return { nb: enc.encode(name), raw, data, crc, store: false };
  }));
  for (const { nb, raw, data, crc, store } of entries) {
    const m = store ? 0 : 8;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, m, true);
    lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, raw.length, true);
    lh.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(lh.buffer), nb, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, m, true);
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

// .docx ichidagi matnni ajratib olish (manba sifatida yuborilgan Word fayllar uchun)
async function inflateRaw(data) {
  const st = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(st).arrayBuffer());
}

export async function docxText(bytes) {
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
