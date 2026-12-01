// Kichik PNG chizgich: Eyler-Venn diagrammasi (canvas'siz, Cloudflare Worker ichida)

const FONT = { // 5×7 bitmap harflar
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"], "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"], "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"], "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"], "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"], "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
};

let CRC;
function crc32(buf) {
  if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
  let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0;
}
async function deflate(data) {
  const cs = new CompressionStream("deflate"), w = cs.writable.getWriter(); w.write(data); w.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}
async function encodePng(W, H, rgb) {
  const raw = new Uint8Array(H * (W * 3 + 1));
  for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; raw.set(rgb.subarray(y * W * 3, (y + 1) * W * 3), y * (W * 3 + 1) + 1); }
  const idat = await deflate(raw);
  const chunk = (type, data) => {
    const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
    dv.setUint32(0, data.length); out.set(new TextEncoder().encode(type), 4); out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length))); return out;
  };
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W); dv.setUint32(4, H); ihdr.set([8, 2, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", new Uint8Array())];
  const total = parts.reduce((a, p) => a + p.length, 0), png = new Uint8Array(total);
  let o = 0; for (const p of parts) { png.set(p, o); o += p.length; }
  return png;
}

const hex = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];

// sets: 2 yoki 3. Sohalar raqamlanadi: 2 ta to'plam — 1 (faqat A), 2 (faqat B), 3 (umumiy);
// 3 ta to'plam — 1 (A), 2 (B), 3 (C), 4 (A∩B), 5 (A∩C), 6 (B∩C), 7 (A∩B∩C)
export async function vennPng(sets = 2, colors = ["1F3A5F", "C9A227", "2E7D5B"]) {
  const W = 900, H = sets === 3 ? 640 : 480, S = 2; // 2× superdiskretlash (silliq chiziqlar)
  const circles = sets === 3
    ? [[330, 250, 175], [570, 250, 175], [450, 430, 175]]
    : [[340, 250, 190], [560, 250, 190]];
  const cols = colors.map(hex), rgb = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const px = x + (sx + 0.5) / S, py = y + (sy + 0.5) / S;
      let cr = 255, cg = 255, cb = 255, edge = false;
      circles.forEach(([cx, cy, R], i) => {
        const dd = Math.hypot(px - cx, py - cy);
        if (dd <= R) { const c = cols[i]; cr = cr * 0.72 + c[0] * 0.28; cg = cg * 0.72 + c[1] * 0.28; cb = cb * 0.72 + c[2] * 0.28; }
        if (Math.abs(dd - R) < 2.2) edge = i + 1;
      });
      if (edge) { const c = cols[edge - 1]; cr = c[0]; cg = c[1]; cb = c[2]; }
      r += cr; g += cg; b += cb;
    }
    const k = (y * W + x) * 3; rgb[k] = r / (S * S); rgb[k + 1] = g / (S * S); rgb[k + 2] = b / (S * S);
  }
  // matn: sohalar raqami (doira ichida, oq fonda) va to'plam harflari
  const glyph = (ch, cx, cy, sc, color, bg) => {
    const f = FONT[ch]; if (!f) return;
    const w = 5 * sc, h = 7 * sc, x0 = Math.round(cx - w / 2), y0 = Math.round(cy - h / 2);
    if (bg) { const R = Math.max(w, h) * 0.95; for (let y = cy - R; y < cy + R; y++) for (let x = cx - R; x < cx + R; x++) if (Math.hypot(x - cx, y - cy) < R && x >= 0 && y >= 0 && x < W && y < H) { const k = (Math.round(y) * W + Math.round(x)) * 3; rgb[k] = bg[0]; rgb[k + 1] = bg[1]; rgb[k + 2] = bg[2]; } }
    for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (f[r][c] === "1")
      for (let yy = 0; yy < sc; yy++) for (let xx = 0; xx < sc; xx++) { const x = x0 + c * sc + xx, y = y0 + r * sc + yy; if (x >= 0 && y >= 0 && x < W && y < H) { const k = (y * W + x) * 3; rgb[k] = color[0]; rgb[k + 1] = color[1]; rgb[k + 2] = color[2]; } }
  };
  const ink = [30, 30, 30], white = [255, 255, 255];
  const marks = sets === 3
    ? [["1", 260, 200], ["2", 640, 200], ["3", 450, 520], ["4", 450, 165], ["5", 345, 385], ["6", 555, 385], ["7", 450, 310]]
    : [["1", 230, 250], ["2", 670, 250], ["3", 450, 250]];
  marks.forEach(([ch, x, y]) => glyph(ch, x, y, 7, ink, white));
  const letters = sets === 3 ? [["A", 175, 85], ["B", 725, 85], ["C", 235, 520]] : [["A", 175, 60], ["B", 725, 60]];
  letters.forEach(([ch, x, y], i) => glyph(ch, x, y, 8, hex(colors[i])));
  return { bytes: await encodePng(W, H, rgb), ext: "png", w: W, h: H };
}
