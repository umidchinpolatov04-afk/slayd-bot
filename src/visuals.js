// Dars ishlanmasi uchun rasmli kartalar: har metod o'ziga xos uslubda (SVG → PNG).
import { ICONS } from "./icons.js";
import { ILLUS } from "./illus.js";
import { ICON3D, EMOJI3D } from "./icons3d.js";
import { CUSTOM_ICONS } from "./iconlist.js";
import { findMethod, VIS } from "./methods.js";

let W = 1200; const PAD = 40;
export const PALETTE = ["#1e88e5", "#e53935", "#43a047", "#8e24aa", "#f08c00", "#00897b", "#d81b60", "#3949ab"];
const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const tint = (h, t) => "#" + hx(h).map(v => Math.round(v + (255 - v) * t).toString(16).padStart(2, "0")).join("");
const shade = (h, t) => "#" + hx(h).map(v => Math.round(v * (1 - t)).toString(16).padStart(2, "0")).join("");

// So'z bo'yicha qatorlarga bo'lish (Nunito o'rtacha harf kengligi ≈ 0.53em, qalin ≈ 0.6em)
export function wrap(text, width, size, bold = false, maxLines = 8) {
  const cpl = Math.max(4, Math.floor(width / (size * (bold ? 0.6 : 0.53))));
  const words = String(text ?? "").replace(/\s+/g, " ").trim().split(" "), lines = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= cpl) cur += " " + w;
    else { lines.push(cur); cur = w; }
    while (cur.length > cpl) { lines.push(cur.slice(0, cpl - 1) + "-"); cur = cur.slice(cpl - 1); }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "…"; }
  return lines;
}
// Matn bloki: x, y — birinchi qatorning yuqori chegarasi
function T(x, y, lines, { size = 22, bold = false, fill = "#263238", anchor = "start", lh = 1.28 } = {}) {
  if (!Array.isArray(lines)) lines = [lines];
  return `<text x="${x}" y="${y + size * 0.95}" font-family="Nunito" font-size="${size}" font-weight="${bold ? 800 : 400}" fill="${fill}" text-anchor="${anchor}">${lines.map((l, i) => `<tspan x="${x}" dy="${i ? size * lh : 0}">${esc(l)}</tspan>`).join("")}</text>`;
}
const TH = (lines, size, lh = 1.28) => lines.length * size * lh;
export function icon(name, x, y, s = 40, color = "#fff", sw = 2) {
  const d = ICONS[name] || ICONS.sparkles;
  return `<g transform="translate(${x},${y}) scale(${s / 24})" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${d}</g>`;
}
const box = (x, y, w, h, r, fill, stroke = "none", sw = 0, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;
// Matn qutisi (balandligi matnga qarab)
function textBox(x, y, w, text, { size = 21, bold = false, fill = "#fff", stroke = "#ddd", color = "#263238", pad = 16, r = 16, title = "", tcolor = null, maxLines = 7 } = {}) {
  const tl = title ? wrap(title, w - pad * 2, size, true, 2) : [], bl = wrap(text, w - pad * 2, size, bold, maxLines);
  const h = pad * 2 + (tl.length ? TH(tl, size) + 4 : 0) + TH(bl, size);
  return { h, s: box(x, y, w, h, r, fill, stroke, 2) + (tl.length ? T(x + pad, y + pad, tl, { size, bold: true, fill: tcolor || color }) : "") + T(x + pad, y + pad + (tl.length ? TH(tl, size) + 4 : 0), bl, { size, bold, fill: color }) };
}
const splitKV = s => { const m = String(s).match(/^(.{1,60}?)\s*(?:—|–|:| - )\s*(.+)$/); return m ? [m[1].trim(), m[2].trim()] : [String(s), ""]; };
const arrow = (x1, y1, x2, y2, c = "#90a4ae", sw = 4) => { const a = Math.atan2(y2 - y1, x2 - x1), L = 14; return `<line x1="${x1}" y1="${y1}" x2="${x2 - Math.cos(a) * 4}" y2="${y2 - Math.sin(a) * 4}" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/><path d="M${x2},${y2} L${x2 - L * Math.cos(a - 0.45)},${y2 - L * Math.sin(a - 0.45)} L${x2 - L * Math.cos(a + 0.45)},${y2 - L * Math.sin(a + 0.45)} Z" fill="${c}"/>`; };

// ---------------- Uslublar: (els, ctx) => {s, h} ----------------
const R = {
  notes(els, { c }) {
    const cols = els.length <= 4 ? 2 : 3, gw = (W - PAD * 2 - (cols - 1) * 22) / cols, cl = ["#fff59d", "#ffcc80", "#a5d6a7", "#90caf9", "#f48fb1", "#ce93d8"];
    let s = "", y = 0, rowH = 0;
    els.forEach((e, i) => {
      const col = i % cols, x = PAD + col * (gw + 22); if (col === 0 && i) { y += rowH + 22; rowH = 0; }
      const lines = wrap(e, gw - 44, 22, false, 6), h = Math.max(120, TH(lines, 22) + 70), rot = (i % 3 - 1) * 1.2;
      s += `<g transform="rotate(${rot} ${x + gw / 2} ${y + h / 2})">${box(x + 4, y + 6, gw, h, 6, "rgba(0,0,0,.08)")}${box(x, y, gw, h, 6, cl[i % cl.length])}<path d="M${x + gw - 34},${y + h} L${x + gw},${y + h - 34} L${x + gw},${y + h} Z" fill="rgba(0,0,0,.08)"/>
      <circle cx="${x + 30}" cy="${y + 30}" r="17" fill="${c}"/>${T(x + 30, y + 17, String(i + 1), { size: 20, bold: true, fill: "#fff", anchor: "middle" })}${T(x + 22, y + 56, lines, { size: 22 })}</g>`;
      rowH = Math.max(rowH, h);
    });
    return { s, h: y + rowH + 10 };
  },
  tokens(els, { c, m }) {
    const coin = m?.n === "Daromad", star = m?.n === "Baholash";
    let s = "", y = 0;
    els.forEach((e, i) => {
      const [k, v] = splitKV(e), lines = wrap(v || k, 560, 22, false, 3), kl = wrap(v ? k : "", 380, 23, true, 3), h = Math.max(78, Math.max(TH(lines, 22), TH(kl, 23)) + 34);
      s += box(PAD, y, W - PAD * 2, h, 18, i % 2 ? "#fff" : tint(c, 0.9), tint(c, 0.6), 2);
      s += `<circle cx="${PAD + 44}" cy="${y + h / 2}" r="27" fill="${coin ? "#f9a825" : star ? "#ffb300" : c}"/>` + (coin ? `<circle cx="${PAD + 44}" cy="${y + h / 2}" r="19" fill="none" stroke="#fff3c4" stroke-width="3"/>${T(PAD + 44, y + h / 2 - 13, "$", { size: 22, bold: true, fill: "#fff", anchor: "middle" })}` : icon(star ? "star" : (VIS[m?.n]?.i || "check"), PAD + 30, y + h / 2 - 14, 28, "#fff"));
      if (v) { s += T(PAD + 90, y + h / 2 - TH(kl, 23) / 2, kl, { size: 23, bold: true, fill: shade(c, 0.3) }); s += T(PAD + 500, y + h / 2 - TH(lines, 22) / 2, lines, { size: 22 }); s += `<line x1="${PAD + 480}" y1="${y + 14}" x2="${PAD + 480}" y2="${y + h - 14}" stroke="${tint(c, 0.5)}" stroke-width="2" stroke-dasharray="5 5"/>`; }
      else s += T(PAD + 90, y + h / 2 - TH(lines, 22) / 2, lines, { size: 22 });
      if (coin) { const n = Math.min(5, Number((String(v || e).match(/(\d+)\s*tanga/) || [])[1]) || 0); for (let j = 0; j < n; j++) s += `<circle cx="${W - PAD - 30 - j * 26}" cy="${y + h / 2}" r="14" fill="#fbc02d" stroke="#f57f17" stroke-width="2"/>`; }
      y += h + 12;
    });
    return { s, h: y };
  },
  speech(els, { c, m }) {
    const lb = VIS[m?.n]?.lb || null; let s = "", y = 0;
    els.forEach((e, i) => {
      const left = i % 2 === 0, w = 760, lines = wrap(e.replace(/^(A|B|Muxbir|Javob)\s*[:—-]\s*/i, ""), w - 60, 22, false, 5), h = TH(lines, 22) + 40, x = left ? PAD + 90 : W - PAD - 90 - w, col = left ? c : "#546e7a";
      s += `<circle cx="${left ? PAD + 38 : W - PAD - 38}" cy="${y + 34}" r="34" fill="${col}"/>` + (lb ? T(left ? PAD + 38 : W - PAD - 38, y + 20, lb[i % 2].slice(0, 6), { size: lb[i % 2].length > 2 ? 15 : 28, bold: true, fill: "#fff", anchor: "middle" }) : icon(i % 2 ? "users" : (VIS[m?.n]?.i || "microphone"), (left ? PAD + 38 : W - PAD - 38) - 16, y + 18, 32, "#fff"));
      s += box(x, y, w, h, 24, left ? tint(c, 0.88) : "#eceff1") + `<path d="M${left ? x : x + w},${y + 22} l${left ? -18 : 18},10 l${left ? 18 : -18},12 Z" fill="${left ? tint(c, 0.88) : "#eceff1"}"/>` + T(x + 30, y + 20, lines, { size: 22 });
      y += Math.max(h, 70) + 14;
    });
    return { s, h: y };
  },
  bubble(els, { c, m }) {
    const lb = VIS[m?.n]?.lb || []; let s = "", y = 0;
    if (els.length >= 2) {
      const w = (W - PAD * 2 - 160) / 2, A = wrap(els[0], w - 60, 24, true, 7), B = wrap(els[1], w - 60, 23, false, 7), h = Math.max(TH(A, 24), TH(B, 23)) + 90;
      s += box(PAD, 0, w, h, 34, tint(c, 0.85), c, 3) + T(PAD + 30, 22, lb[0] || "", { size: 18, bold: true, fill: c }) + T(PAD + 30, 54, A, { size: 24, bold: true, fill: shade(c, 0.4) });
      s += icon("hourglass", W / 2 - 30, h / 2 - 30, 60, c) + T(W / 2, h / 2 + 36, "…dars davomida", { size: 16, fill: "#78909c", anchor: "middle" });
      s += box(W - PAD - w, 0, w, h, 34, "#e8f5e9", "#43a047", 3) + T(W - PAD - w + 30, 22, lb[1] || "", { size: 18, bold: true, fill: "#2e7d32" }) + T(W - PAD - w + 30, 54, B, { size: 23 });
      return { s, h: h + 10 };
    }
    const L = wrap(els[0] || "", W - PAD * 2 - 260, 27, true, 8), h = TH(L, 27) + 90;
    s += `<ellipse cx="${PAD + 95}" cy="${h / 2}" rx="88" ry="88" fill="${tint(c, 0.85)}"/>` + icon(VIS[m?.n]?.i || "bulb", PAD + 50, h / 2 - 45, 90, c, 1.6);
    s += box(PAD + 220, 0, W - PAD * 2 - 220, h, 40, "#fff", c, 4) + `<path d="M${PAD + 222},${h / 2 - 16} l-34,16 l34,16 Z" fill="${c}"/>` + T(PAD + 255, 18, lb[0] || "", { size: 18, bold: true, fill: c }) + T(PAD + 255, 50, L, { size: 27, bold: true, fill: "#263238" });
    return { s, h: h + 6 };
  },
  quad(els, { c, m }) {
    const lb = VIS[m?.n]?.lb || ["1", "2", "3", "4"], w = (W - PAD * 2 - 24) / 2, cl = [c, ...["#43a047", "#f08c00", "#8e24aa", "#1e88e5", "#e53935"].filter(x => x !== c)];
    const cells = [0, 1, 2, 3].map(i => wrap(els[i] || "", w - 50, 23, false, 6)), rh = [Math.max(TH(cells[0], 23), TH(cells[1], 23)) + 90, Math.max(TH(cells[2], 23), TH(cells[3], 23)) + 90];
    let s = "";
    [0, 1, 2, 3].forEach(i => { const x = PAD + (i % 2) * (w + 24), y = i < 2 ? 0 : rh[0] + 24, h = rh[i < 2 ? 0 : 1];
      s += box(x, y, w, h, 22, tint(cl[i], 0.88), cl[i], 3) + box(x, y, w, 50, 22, cl[i]) + box(x, y + 26, w, 24, 0, cl[i]) + T(x + 24, y + 11, lb[i], { size: 24, bold: true, fill: "#fff" }) + T(x + 24, y + 66, cells[i], { size: 23 }); });
    if (m?.n === "Fokus") s += `<circle cx="${W / 2}" cy="${rh[0] + 12}" r="44" fill="#fff" stroke="${c}" stroke-width="5"/>` + icon("zoom-in", W / 2 - 24, rh[0] - 12, 48, c);
    return { s, h: rh[0] + rh[1] + 30 };
  },
  chain(els, { c, m }) {
    const lb = VIS[m?.n]?.lb || els.map((_, i) => `${i + 1}`), n = els.length, gap = 46, w = (W - PAD * 2 - gap * (n - 1)) / n, cl = PALETTE;
    const L = els.map(e => wrap(e, w - 30, n > 4 ? 19 : 22, false, 9)), sz = n > 4 ? 19 : 22, h = Math.max(...L.map(l => TH(l, sz))) + 110;
    let s = "";
    els.forEach((e, i) => { const x = PAD + i * (w + gap), col = cl[(i + PALETTE.indexOf(c) + 1) % cl.length], ll = wrap(lb[i] || "", w - 20, n > 4 ? 18 : 22, true, 2);
      s += box(x, 0, w, h, 22, tint(col, 0.88), col, 3) + box(x, 0, w, 70, 22, col) + box(x, 40, w, 30, 0, col) + T(x + w / 2, 35 - TH(ll, n > 4 ? 18 : 22) / 2, ll, { size: n > 4 ? 18 : 22, bold: true, fill: "#fff", anchor: "middle" }) + T(x + 15, 86, L[i], { size: sz });
      if (i < n - 1) s += arrow(x + w + 6, h / 2, x + w + gap - 6, h / 2, "#78909c", 5); });
    return { s, h: h + 6 };
  },
  dig(els, { c }) {
    let s = "", y = 0;
    els.forEach((e, i) => { const ind = i * 60, w = W - PAD * 2 - ind - 70, col = shade(c, i * 0.14), [q, a] = splitKV(e), L = wrap(q, w - 40, 22, true, 3), A = a ? wrap(a, w - 40, 21, false, 4) : [], h = TH(L, 22) + TH(A, 21) + 34;
      s += box(PAD + ind + 70, y, w, h, 18, tint(col, 0.86 - i * 0.08), col, 3) + `<circle cx="${PAD + ind + 34}" cy="${y + h / 2}" r="28" fill="${col}"/>` + T(PAD + ind + 34, y + h / 2 - 15, `${i + 1}`, { size: 24, bold: true, fill: "#fff", anchor: "middle" }) + T(PAD + ind + 90, y + 14, L, { size: 22, bold: true, fill: shade(col, 0.2) }) + T(PAD + ind + 90, y + 18 + TH(L, 22), A, { size: 21 });
      if (i < els.length - 1) s += `<path d="M${PAD + ind + 34},${y + h / 2 + 30} q0,${h / 2 + 4} 56,${h / 2 + 14}" fill="none" stroke="#b0bec5" stroke-width="4" stroke-dasharray="7 6"/>`;
      y += h + 16; });
    s += icon("shovel", W - PAD - 70, 0, 60, tint(c, 0.4), 1.6);
    return { s, h: y };
  },
  stairs(els, { c }) {
    const n = els.length, sw = (W - PAD * 2) / n, stepH = 54, L = els.map(e => wrap(e, sw - 30, 21, false, 6)), tH = Math.max(...L.map(l => TH(l, 21))) + 60, h = tH + stepH * n + 20;
    let s = "";
    els.forEach((e, i) => { const x = PAD + i * sw, top = h - stepH * (i + 1), col = PALETTE[(i + 2) % PALETTE.length];
      s += box(x, top, sw - 6, stepH * (i + 1), 10, tint(col, 0.2)) + box(x, top, sw - 6, 16, 6, col) + T(x + (sw - 6) / 2, top + 26, `${i + 1}-qadam`, { size: 22, bold: true, fill: "#fff", anchor: "middle" });
      s += textBox(x, top - TH(L[i], 21) - 46, sw - 12, e, { size: 21, fill: "#fff", stroke: col, maxLines: 6 }).s; });
    s += icon("trophy", W - PAD - 70, 0, 60, "#f9a825", 1.8);
    return { s, h };
  },
  route(els, { c }) {
    const n = els.length, gw = (W - PAD * 2) / n, cards = els.map(e => splitKV(e)), mid = 210;
    let path = `M${PAD},${mid}`; for (let i = 0; i < n; i++) { const x = PAD + gw * (i + 0.5); path += ` Q${x - gw / 2},${i % 2 ? mid + 70 : mid - 70} ${x},${mid}`; } path += ` L${W - PAD},${mid}`;
    let s = `<path d="${path}" fill="none" stroke="${tint(c, 0.5)}" stroke-width="10" stroke-linecap="round" stroke-dasharray="2 18"/>`;
    cards.forEach(([k, v], i) => { const x = PAD + gw * (i + 0.5), up = i % 2 === 0, col = PALETTE[(i + 1) % PALETTE.length];
      s += `<path d="M${x},${mid + 2} c-26,-30 -26,-62 0,-62 c26,0 26,32 0,62 Z" fill="${col}"/><circle cx="${x}" cy="${mid - 38}" r="13" fill="#fff"/>` + T(x, mid - 49, `${i + 1}`, { size: 17, bold: true, fill: col, anchor: "middle" });
      const tb = textBox(x - gw / 2 + 8, 0, gw - 16, v || k, { size: 19, title: v ? k : "", tcolor: col, stroke: col, maxLines: 5 });
      s += `<g transform="translate(0,${up ? mid + 40 : mid - 80 - tb.h})">${tb.s}</g>`; });
    s += icon("map-pin", PAD - 10, mid - 30, 40, c) + icon("trophy", W - PAD - 30, mid - 26, 44, "#f9a825");
    // balandlikni tekshirish: yuqoridagi kartalar uchun joy
    const topNeed = Math.max(...cards.map(([k, v], i) => i % 2 ? textBox(0, 0, gw - 16, v || k, { size: 19, title: v ? k : "", maxLines: 5 }).h + 80 - mid : 0), 0);
    const botNeed = Math.max(...cards.map(([k, v], i) => i % 2 ? 0 : textBox(0, 0, gw - 16, v || k, { size: 19, title: v ? k : "", maxLines: 5 }).h + mid + 40), mid + 60);
    return { s: `<g transform="translate(0,${Math.max(0, topNeed)})">${s}</g>`, h: botNeed + Math.max(0, topNeed) + 10 };
  },
  puzzle(els, { c }) {
    const w = (W - PAD * 2) / 2, cells = els.slice(0, 4).map(e => splitKV(e)), L = cells.map(([k, v]) => [wrap(v ? k : "", w - 120, 24, true, 2), wrap(v || k, w - 120, 21, false, 6)]);
    const rh = [0, 2].map(i => Math.max(...[i, i + 1].filter(j => L[j]).map(j => TH(L[j][0], 24) + TH(L[j][1], 21))) + 110);
    let s = "", cl = ["#ef5350", "#42a5f5", "#66bb6a", "#ffca28"];
    cells.forEach((_, i) => { const x = PAD + (i % 2) * w, y = i < 2 ? 0 : rh[0], h = rh[i < 2 ? 0 : 1], col = cl[i];
      // bo'lak: to'rtburchak + do'mboqcha
      s += box(x + 6, y + 6, w - 12, h - 12, 18, tint(col, 0.78), col, 4) + icon("puzzle", x + w - 70, y + h - 70, 48, tint(col, 0.35), 1.6);
      s += `<circle cx="${x + 50}" cy="${y + 52}" r="26" fill="${col}"/>` + T(x + 50, y + 38, `${i + 1}`, { size: 24, bold: true, fill: "#fff", anchor: "middle" }) + T(x + 92, y + 34, L[i][0], { size: 24, bold: true, fill: shade(col, 0.45) }) + T(x + 92, y + 40 + TH(L[i][0], 24), L[i][1], { size: 21 }); });
    return { s, h: rh[0] + (cells.length > 2 ? rh[1] : 0) + 10 };
  },
  tf(els, { hide } = {}) {
    let s = "", y = 0;
    els.forEach(e => { const ok = !/^\s*[-−–]/.test(e), txt = e.replace(/^\s*[+\-−–]\s*/, ""), L = wrap(txt, W - PAD * 2 - 250, 22, false, 3), h = TH(L, 22) + 34, col = ok ? "#1e63d6" : "#e53935";
      s += box(PAD, y, W - PAD * 2, h, 16, "#fff", "#e0e0e0", 2) + T(PAD + 24, y + 17, L, { size: 22 });
      if (hide) s += box(W - PAD - 170, y + h / 2 - 30, 70, 60, 8, "#cfd8dc") + T(W - PAD - 135, y + h / 2 - 15, "?", { size: 30, bold: true, fill: "#fff", anchor: "middle" }) + T(W - PAD - 70, y + h / 2 - 13, "?", { size: 20, bold: true, fill: "#90a4ae" });
      else s += `<g transform="rotate(${ok ? -6 : 6} ${W - PAD - 100} ${y + h / 2})">${box(W - PAD - 170, y + h / 2 - 30, 70, 60, 8, col)}</g>` + T(W - PAD - 70, y + h / 2 - 13, ok ? "Ko'k" : "Qizil", { size: 20, bold: true, fill: col }) + icon(ok ? "check" : "x", W - PAD - 152, y + h / 2 - 17, 34, "#fff", 3);
      y += h + 10; });
    return { s, h: y };
  },
  compare(els, { c }) {
    const rows = els.map(e => String(e).split("|").map(x => x.trim())), head = rows[0]?.length >= 3 ? rows.shift() : ["Mezon", "A", "B"], cw = [0.26, 0.37, 0.37].map(f => f * (W - PAD * 2));
    let s = "", y = 0; const cl = ["#546e7a", c, "#f08c00"];
    head.slice(0, 3).forEach((hd, j) => { const x = PAD + cw.slice(0, j).reduce((a, b) => a + b, 0); s += box(x + 3, y, cw[j] - 6, 60, 14, cl[j]) + T(x + cw[j] / 2, y + 16, wrap(hd, cw[j] - 20, 22, true, 1), { size: 22, bold: true, fill: "#fff", anchor: "middle" }); });
    y += 70;
    rows.forEach((r, i) => { const L = [0, 1, 2].map(j => wrap(r[j] || "", cw[j] - 30, 21, j === 0, 4)), h = Math.max(...L.map(l => TH(l, 21))) + 28;
      [0, 1, 2].forEach(j => { const x = PAD + cw.slice(0, j).reduce((a, b) => a + b, 0); s += box(x + 3, y, cw[j] - 6, h, 12, j ? tint(cl[j], 0.88) : "#eceff1") + T(x + 18, y + 14, L[j], { size: 21, bold: j === 0 }); });
      y += h + 8; });
    return { s, h: y };
  },
  pairs(els, { c }) {
    let s = "", y = 0; const w = 420;
    const P = els.map(e => splitKV(e)), order = P.map((_, i) => i).sort((a, b) => ((a * 7 + 3) % P.length) - ((b * 7 + 3) % P.length));
    const rowsH = P.map(([a, b]) => Math.max(TH(wrap(a, w - 40, 21, true, 3), 21), TH(wrap(b, w - 40, 21, false, 3), 21)) + 30);
    const ys = []; rowsH.forEach((h, i) => { ys.push(y); y += h + 14; });
    P.forEach(([a, b], i) => { const col = PALETTE[i % PALETTE.length], j = order.indexOf(i);
      s += box(PAD, ys[i], w, rowsH[i], 14, tint(col, 0.85), col, 3) + T(PAD + 20, ys[i] + 14, wrap(a, w - 40, 21, true, 3), { size: 21, bold: true });
      s += box(W - PAD - w, ys[j], w, rowsH[j], 14, "#fff", col, 3) + T(W - PAD - w + 20, ys[j] + 14, wrap(b, w - 40, 21, false, 3), { size: 21 });
      s += `<path d="M${PAD + w},${ys[i] + rowsH[i] / 2} C${W / 2},${ys[i] + rowsH[i] / 2} ${W / 2},${ys[j] + rowsH[j] / 2} ${W - PAD - w},${ys[j] + rowsH[j] / 2}" fill="none" stroke="${col}" stroke-width="3" stroke-dasharray="8 6"/><circle cx="${PAD + w}" cy="${ys[i] + rowsH[i] / 2}" r="7" fill="${col}"/><circle cx="${W - PAD - w}" cy="${ys[j] + rowsH[j] / 2}" r="7" fill="${col}"/>`; });
    return { s, h: y };
  },
  hats(els) {
    const H = [["Oq", "#ffffff", "#263238"], ["Qizil", "#e53935", "#fff"], ["Qora", "#263238", "#fff"], ["Sariq", "#fdd835", "#263238"], ["Yashil", "#43a047", "#fff"], ["Ko'k", "#1e88e5", "#fff"]];
    const w = (W - PAD * 2 - 40) / 3, L = els.slice(0, 6).map(e => wrap(e, w - 40, 21, false, 6)), rh = [Math.max(...L.slice(0, 3).map(l => TH(l, 21))) + 170, Math.max(...L.slice(3, 6).map(l => TH(l, 21)), 0) + 170];
    let s = "";
    H.forEach(([nm, col, fg], i) => { if (!els[i]) return; const x = PAD + (i % 3) * (w + 20), y = i < 3 ? 0 : rh[0] + 20, h = rh[i < 3 ? 0 : 1], cx = x + w / 2;
      s += box(x, y, w, h, 22, i === 0 ? "#f5f5f5" : tint(col, 0.86), i === 0 ? "#b0bec5" : col, 3);
      s += `<ellipse cx="${cx}" cy="${y + 96}" rx="78" ry="16" fill="${col}" stroke="#455a64" stroke-width="3"/><path d="M${cx - 48},${y + 94} L${cx - 42},${y + 26} Q${cx},${y + 14} ${cx + 42},${y + 26} L${cx + 48},${y + 94} Z" fill="${col}" stroke="#455a64" stroke-width="3"/><rect x="${cx - 46}" y="${y + 70}" width="92" height="14" fill="${i === 2 ? "#e53935" : "#263238"}" opacity=".85"/>`;
      s += T(cx, y + 118, `${nm} shlyapa`, { size: 22, bold: true, fill: i === 0 ? "#455a64" : shade(col, 0.25), anchor: "middle" }) + T(x + 20, y + 152, L[i], { size: 21 }); });
    return { s, h: rh[0] + (els.length > 3 ? rh[1] + 20 : 0) };
  },
  triangle(els, { c }) {
    const V = els.slice(0, 3), E = els.slice(3, 6), cx = W / 2, top = 70, base = 520, lx = 250, rx = W - 250, P = [[cx, top], [rx, base], [lx, base]];
    let s = `<path d="M${P[0]} L${P[1]} L${P[2]} Z" fill="${tint(c, 0.9)}" stroke="${c}" stroke-width="6" stroke-linejoin="round"/>`;
    // tomonlar: 1–2 (o'ng), 2–3 (past), 3–1 (chap)
    [[0, 1], [1, 2], [2, 0]].forEach(([a, b], k) => { if (!E[k]) return; const mx = (P[a][0] + P[b][0]) / 2, my = (P[a][1] + P[b][1]) / 2, w = 300, tb = textBox(0, 0, w, E[k], { size: 19, fill: "#fff", stroke: tint(c, 0.4), maxLines: 4 });
      const ox = k === 0 ? 30 : k === 2 ? -w - 30 : -w / 2, oy = k === 1 ? 26 : -tb.h / 2; s += `<g transform="translate(${mx + ox},${my + oy})">${tb.s}</g>`; });
    V.forEach((v, i) => { const [x, y] = P[i], col = PALETTE[(i + 1) % PALETTE.length], L = wrap(v, 220, 22, true, 2);
      s += `<circle cx="${x}" cy="${y}" r="34" fill="${col}" stroke="#fff" stroke-width="5"/>` + T(x, y - 14, `${i + 1}`, { size: 26, bold: true, fill: "#fff", anchor: "middle" }) + T(i === 0 ? x : x + (i === 1 ? 50 : -50), i === 0 ? y - 74 - (L.length - 1) * 28 : y - 10, L, { size: 22, bold: true, fill: shade(col, 0.2), anchor: i === 0 ? "middle" : i === 1 ? "start" : "end" }); });
    return { s: `<g transform="translate(0,${20 + (wrap(V[0] || "", 220, 22, true, 2).length - 1) * 28})">${s}</g>`, h: base + 150 };
  },
  wheel(els, { c }) {
    const n = Math.max(3, Math.min(10, els.length)), R0 = 190, cx = PAD + R0 + 10, cy = R0 + 20; let s = "";
    for (let i = 0; i < n; i++) { const a0 = (i / n) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2, col = PALETTE[i % PALETTE.length], am = (a0 + a1) / 2;
      s += `<path d="M${cx},${cy} L${cx + R0 * Math.cos(a0)},${cy + R0 * Math.sin(a0)} A${R0},${R0} 0 0 1 ${cx + R0 * Math.cos(a1)},${cy + R0 * Math.sin(a1)} Z" fill="${col}" stroke="#fff" stroke-width="3"/>` + T(cx + R0 * 0.68 * Math.cos(am), cy + R0 * 0.68 * Math.sin(am) - 18, `${i + 1}`, { size: 30, bold: true, fill: "#fff", anchor: "middle" }); }
    s += `<circle cx="${cx}" cy="${cy}" r="${R0 + 8}" fill="none" stroke="#37474f" stroke-width="8"/><circle cx="${cx}" cy="${cy}" r="34" fill="#fff" stroke="#37474f" stroke-width="6"/><path d="M${cx - 18},${cy - R0 - 30} L${cx + 18},${cy - R0 - 30} L${cx},${cy - R0 + 6} Z" fill="#37474f"/>`;
    let y = 0; const x0 = cx + R0 + 60, w = W - PAD - x0;
    els.slice(0, n).forEach((e, i) => { const L = wrap(e, w - 70, 21, false, 3), h = TH(L, 21) + 20, col = PALETTE[i % PALETTE.length];
      s += `<circle cx="${x0 + 20}" cy="${y + h / 2}" r="19" fill="${col}"/>` + T(x0 + 20, y + h / 2 - 12, `${i + 1}`, { size: 19, bold: true, fill: "#fff", anchor: "middle" }) + T(x0 + 54, y + 10, L, { size: 21 }); y += h + 4; });
    return { s, h: Math.max(y, cy + R0 + 30) };
  },
  pyramid(els, { c, m }) {
    const lb = VIS[m?.n]?.lb || ["3", "2", "1"], n = 3, Lw = 520, lh = 120; let s = "";
    // pastdan yuqoriga: Tahlil (els[0]) eng pastda
    for (let k = 0; k < n; k++) { const lvl = n - 1 - k, y = k * lh, wTop = Lw * (k / n), wBot = Lw * ((k + 1) / n), cx = PAD + Lw / 2, col = PALETTE[(k + 3) % PALETTE.length];
      s += `<path d="M${cx - wTop / 2 - 20 * (k > 0)},${y + 4} L${cx + wTop / 2 + 20 * (k > 0)},${y + 4} L${cx + wBot / 2 + 20},${y + lh} L${cx - wBot / 2 - 20},${y + lh} Z" fill="${col}" stroke="#fff" stroke-width="4"/>` + T(cx, y + lh / 2 - 12, lb[k] || "", { size: k ? 22 : 18, bold: true, fill: "#fff", anchor: "middle" });
      const tb = textBox(PAD + Lw + 60, y + 6, W - PAD * 2 - Lw - 60, els[lvl] || "", { size: 20, stroke: col, title: lb[k] || "", tcolor: col, maxLines: 3 }); s += tb.s + `<line x1="${cx + wBot / 2 + 20}" y1="${y + lh / 2}" x2="${PAD + Lw + 60}" y2="${y + lh / 2}" stroke="${col}" stroke-width="3" stroke-dasharray="6 5"/>`; }
    return { s, h: n * lh + 20 };
  },
  letter(els, { c }) {
    const L = els.flatMap((e, i) => wrap(e, 760, 23, i === 0, 4)), h = TH(L, 23, 1.45) + 70; let s = "";
    s += `<g transform="rotate(-2 ${W / 2} ${h / 2})">${box(PAD + 150, 0, W - PAD * 2 - 220, h, 8, "#fffdf5", "#d7ccc8", 2)}`;
    for (let k = 0; k < L.length; k++) s += `<line x1="${PAD + 185}" y1="${48 + (k + 1) * 23 * 1.45}" x2="${W - PAD - 110}" y2="${48 + (k + 1) * 23 * 1.45}" stroke="#e3f2fd" stroke-width="2"/>`;
    s += T(PAD + 190, 40, L, { size: 23, lh: 1.45, fill: "#3e2723" }) + `</g>`;
    s += `<g transform="translate(${PAD},${h / 2 - 60})">${box(0, 0, 170, 120, 10, "#d7b98e", "#a1887f", 3)}<path d="M0,0 L85,62 L170,0" fill="none" stroke="#8d6e63" stroke-width="4"/><circle cx="85" cy="70" r="18" fill="#c62828"/></g>`;
    return { s, h: h + 20 };
  },
  mindmap(els, { c, center }) {
    const ctr = center || els[0] || "", br = (center ? els : els.slice(1)).slice(0, 8), n = br.length, cx = W / 2, H = n > 6 ? 640 : 560, cy = H / 2;
    let s = "", nodes = "";
    const CL = wrap(ctr, 230, 26, true, 3), ch = TH(CL, 26) + 40;
    br.forEach((b, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2 + (n % 2 ? 0 : Math.PI / n), rx = 400, ry = H / 2 - 80, x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a), col = PALETTE[i % PALETTE.length];
      const [k, v] = splitKV(b), w = 290, tb = textBox(0, 0, w, v || k, { size: 19, title: v ? k : "", tcolor: "#fff", fill: col, stroke: col, color: "#fff", maxLines: 4 });
      s += `<path d="M${cx},${cy} Q${cx + (x - cx) * 0.5},${cy + (y - cy) * 0.1} ${x},${y}" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round" opacity=".75"/>`;
      nodes += `<g transform="translate(${Math.min(Math.max(x - w / 2, 6), W - w - 6)},${Math.min(Math.max(y - tb.h / 2, 4), H - tb.h - 4)})">${tb.s}</g>`; });
    s += nodes + `<ellipse cx="${cx}" cy="${cy}" rx="150" ry="${Math.max(62, ch / 2 + 10)}" fill="#fff" stroke="${c}" stroke-width="7"/>` + T(cx, cy - TH(CL, 26) / 2, CL, { size: 26, bold: true, fill: shade(c, 0.35), anchor: "middle" });
    return { s, h: H };
  },
};

// Bitta metod kartasi: sarlavha + o'ziga xos vizual + "Qanday o'tkaziladi" qadamlari
const L10 = { uz: ["Qanday o'tkaziladi", "metodi", "Darsning xaritasi", "daqiqa"], uzc: ["Қандай ўтказилади", "методи", "Дарснинг харитаси", "дақиқа"], ru: ["Как проводится", "метод", "Карта урока", "минут"], en: ["How to run it", "method", "Lesson map", "minutes"] };
export function methodCardSvg(mt, idx = 0, lang = "uz", width = 1200) {
  W = width;
  try { return cardInner(mt, idx, lang); } finally { W = 1200; }
}
function cardInner(mt, idx, lang) {
  const LL = L10[lang] || L10.uz;
  const m = findMethod(mt.nomi), v = VIS[m?.n] || {}, c = PALETTE[idx % PALETTE.length];
  const style = R[v.v] ? v.v : "notes", els = (Array.isArray(mt.vizual) ? mt.vizual : []).map(x => typeof x === "string" ? x : Object.values(x || {}).join(" — ")).filter(Boolean);
  const title = m && (lang === "uz") ? `«${m.n}» metodi` : String(mt.nomi || (m ? `«${m.n}» ${LL[1]}` : "Metod"));
  let s = "", y = 0;
  // sarlavha
  s += box(0, 0, W, 120, 0, c) + `<circle cx="${PAD + 46}" cy="60" r="44" fill="#fff"/>` + icon(v.i || "sparkles", PAD + 18, 32, 56, c, 2.2);
  s += T(PAD + 112, 22, wrap(title, 760, 38, true, 1), { size: 38, bold: true, fill: "#fff" }) + T(PAD + 114, 74, wrap(mt.bosqich || (m ? m.d.split(":")[0] : ""), 820, 20, false, 1), { size: 20, fill: tint(c, 0.75) });
  if (mt.vaqt) s += box(W - PAD - 150, 38, 150, 44, 22, "rgba(255,255,255,.22)") + icon("clock", W - PAD - 138, 48, 24, "#fff") + T(W - PAD - 62, 47, mt.vaqt, { size: 20, bold: true, fill: "#fff", anchor: "middle" });
  y = 150;
  if (els.length) { const r = R[style](els, { c, m }); s += `<g transform="translate(0,${y})">${r.s}</g>`; y += r.h + 30; }
  // qadamlar
  const steps = (mt.qadamlar || []).filter(Boolean).slice(0, 5);
  if (steps.length) {
    s += T(PAD, y, LL[0], { size: 24, bold: true, fill: c }); y += 44;
    const cw = (W - PAD * 2 - 20) / 2; let ly = [y, y];
    steps.forEach((st, i) => { const col = i % 2, x = PAD + col * (cw + 20), L = wrap(st, cw - 70, 21, false, 4), h = Math.max(54, TH(L, 21) + 22), yy = ly[col];
      s += box(x, yy, cw, h, 14, tint(c, 0.93)) + `<circle cx="${x + 30}" cy="${yy + h / 2}" r="18" fill="${c}"/>` + T(x + 30, yy + h / 2 - 12, `${i + 1}`, { size: 19, bold: true, fill: "#fff", anchor: "middle" }) + T(x + 60, yy + 11, L, { size: 21 }); ly[col] += h + 10; });
    y = Math.max(...ly) + 10;
    if (mt.qollash) { const L = wrap(mt.qollash, W - PAD * 2 - 90, 21, false, 6), h = TH(L, 21) + 30;
      s += box(PAD, y, W - PAD * 2, h, 16, "#f4f6f9", "#cfd8e3", 2) + icon("bulb", PAD + 18, y + h / 2 - 18, 36, c) + T(PAD + 70, y + 15, L, { size: 21, fill: "#37474f" }); y += h + 14; }
  } else if (mt.qollash) { const tb = textBox(PAD, y, W - PAD * 2, mt.qollash, { size: 21, fill: tint(c, 0.94), stroke: tint(c, 0.7), maxLines: 10 }); s += tb.s; y += tb.h + 20; }
  const H = y + 24, inner = `${box(0, 0, W, H, 0, "#ffffff")}${s}${box(1, 1, W - 2, H - 2, 0, "none", tint(c, 0.6), 2)}`;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${inner}</svg>`, inner, w: W, h: H };
}

// Darsning xaritasi: bosqichlar vaqt chizig'i
export function lessonMapSvg(stages, minutes = 45, lang = "uz") {
  const LL = L10[lang] || L10.uz;
  const tot = stages.reduce((a, b) => a + (parseInt(b.vaqt) || 0), 0) || minutes, avail = W - PAD * 2, n = stages.length || 1;
  let ws = stages.map(b => avail / n * 0.55 + avail * 0.45 * (parseInt(b.vaqt) || 1) / tot); const k = avail / ws.reduce((a, b) => a + b, 0); ws = ws.map(w => w * k);
  let s = T(PAD, 18, LL[2], { size: 30, bold: true, fill: "#263238" }) + T(W - PAD, 24, `${minutes} ${LL[3]}`, { size: 22, bold: true, fill: "#78909c", anchor: "end" });
  let x = PAD; const y = 80; let maxH = 0;
  const parts = stages.map((b, i) => { const col = PALETTE[i % PALETTE.length], w = ws[i], m = findMethod(String(b.metod || "").split(/[,;]/)[0]), nl = wrap(b.nomi || "", w - 20, 19, true, 3), ml = wrap(String(b.metod || "").replace(/metodi/gi, "").trim(), w - 20, 18, false, 3);
    const h = 150 + TH(nl, 19) + TH(ml, 18); maxH = Math.max(maxH, h); return { col, w, m, nl, ml }; });
  parts.forEach((p, i) => { const { col, w, m, nl, ml } = p;
    s += `<path d="M${x},${y} h${w - 18} l18,30 l-18,30 h${-(w - 18)} ${i ? "l18,-30 z" : "z"}" fill="${col}"/>` + T(x + w / 2 + (i ? 6 : 0), y + 17, stages[i].vaqt || "", { size: 18, bold: true, fill: "#fff", anchor: "middle" });
    s += `<circle cx="${x + w / 2}" cy="${y + 108}" r="34" fill="${tint(col, 0.85)}" stroke="${col}" stroke-width="3"/>` + icon(VIS[m?.n]?.i || ["school", "book", "bulb", "target", "star", "check"][i % 6], x + w / 2 - 20, y + 88, 40, col);
    s += T(x + w / 2, y + 152, nl, { size: 19, bold: true, fill: shade(col, 0.3), anchor: "middle" }) + T(x + w / 2, y + 158 + TH(nl, 19), ml, { size: 18, fill: "#546e7a", anchor: "middle" });
    x += w; });
  const H = y + maxH + 20;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${box(0, 0, W, H, 0, "#fff")}${s}</svg>`, w: W, h: H };
}

// Mavzuning aql xaritasi
export function topicMapSvg(center, branches) {
  const c = PALETTE[0], r = R.mindmap(branches.map(b => typeof b === "string" ? b : `${b.nomi || b.name || ""}: ${b.izoh || b.text || ""}`), { c, center }), H = r.h + 20;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${box(0, 0, W, H, 0, "#fff")}<g transform="translate(0,10)">${r.s}</g></svg>`, w: W, h: H };
}

// Mavzu aql xaritasi kartasi (sarlavhali), kengligi o'zgaruvchan
export function topicCardSvg(title, center, branches, width = 1200) {
  W = width;
  try {
    const c = "#3949ab", r = R.mindmap(branches.map(b => typeof b === "string" ? b : `${b.nomi || b.name || ""}: ${b.izoh || b.text || ""}`), { c, center });
    let s = box(0, 0, W, 100, 0, c) + `<circle cx="${PAD + 40}" cy="50" r="36" fill="#fff"/>` + icon("affiliate", PAD + 17, 27, 46, c, 2.2) + T(PAD + 96, 24, wrap(title, W - 200, 36, true, 1), { size: 36, bold: true, fill: "#fff" });
    s += `<g transform="translate(0,120)">${r.s}</g>`;
    const H = 120 + r.h + 20, inner = box(0, 0, W, H, 0, "#fff") + s + box(1, 1, W - 2, H - 2, 0, "none", tint(c, 0.6), 2);
    return { inner, w: W, h: H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${inner}</svg>` };
  } finally { W = 1200; }
}

// Metod kartalarini sahifalarga zich joylash: har sahifa bitta rasm, bo'sh joy qolmaydi.
// pageCm — sahifadagi rasm uchun bo'sh balandlik (sm), widthCm — rasm kengligi (sm).
export function packMethodPages(mts, lang = "uz", { widthCm = 16.5, firstCm = 23.2, pageCm = 24.6, gap = 24 } = {}) {
  const WS = []; for (let w = 760; w <= 1700; w += 20) WS.push(w);
  const card = (i, w) => mts[i]._topic ? topicCardSvg(mts[i]._topic.title, mts[i]._topic.center, mts[i]._topic.branches, w) : methodCardSvg(mts[i], i - (mts[0]?._topic ? 1 : 0), lang, w);
  const hCache = new Map(), hOf = (i, w) => { const k = i + ":" + w; if (!hCache.has(k)) hCache.set(k, card(i, w).h); return hCache.get(k); };
  const cm = (idxs, w) => (idxs.reduce((a, i) => a + hOf(i, w), 0) + gap * (idxs.length - 1)) / w * widthCm;
  // guruh uchun eng mos kenglik: sahifaga sig'adigan eng katta to'ldirish
  const best = (idxs, target) => { let b = null; for (const w of WS) { const h = cm(idxs, w); if (h <= target && (!b || h > b.h)) b = { w, h }; } return b; };
  const n = mts.length, memo = new Map();
  // dp: i-kartadan boshlab sahifalarga bo'lish, jarima = bo'sh qolgan joy kvadrati
  const go = (i, first) => { if (i >= n) return { cost: 0, pages: [] }; const key = i + ":" + first; if (memo.has(key)) return memo.get(key);
    let res = { cost: Infinity, pages: [] }; const target = first ? firstCm : pageCm;
    for (let j = i + 1; j <= Math.min(n, i + 3); j++) { const idxs = []; for (let k = i; k < j; k++) idxs.push(k);
      const b = best(idxs, target); if (!b) continue; const rest = go(j, false), cost = (target - b.h) ** 2 + rest.cost;
      if (cost < res.cost) res = { cost, pages: [{ idxs, w: b.w, h: b.h }, ...rest.pages] }; }
    if (res.cost === Infinity) { const r2 = go(i + 1, false); res = { cost: r2.cost + 100, pages: [{ idxs: [i], w: WS.at(-1), h: cm([i], WS.at(-1)) }, ...r2.pages] }; }
    memo.set(key, res); return res; };
  return go(0, true).pages.map(pg => {
    let y = 0, body = ""; for (const i of pg.idxs) { const c = card(i, pg.w); body += `<g transform="translate(0,${y})">${c.inner}</g>`; y += c.h + gap; }
    const H = y - gap; return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${pg.w}" height="${H}" viewBox="0 0 ${pg.w} ${H}">${body}</svg>`, w: pg.w, h: H, cm: pg.h };
  });
}

// Prezentatsiya slaydi uchun faqat metod vizuali (sarlavha va qadamlarsiz), oq panelda
export function methodVisualSvg(mt, idx = 0, width = 1300) {
  W = width;
  try {
    const m = findMethod(mt.nomi), v = VIS[m?.n] || {}, c = PALETTE[idx % PALETTE.length];
    const style = R[v.v] ? v.v : "notes", els = (Array.isArray(mt.vizual) ? mt.vizual : []).map(x => typeof x === "string" ? x : Object.values(x || {}).join(" — ")).filter(Boolean);
    if (!els.length) return null;
    const r = R[style](els, { c, m, hide: !!mt._hide }), H = r.h + 50;
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${box(0, 0, W, H, 28, "#ffffff")}<g transform="translate(0,25)">${r.s}</g></svg>`, w: W, h: H };
  } finally { W = 1200; }
}

// ================= Prezentatsiya infografikalari (rasm sifatida) =================
export const ICON_NAMES = [...new Set([...CUSTOM_ICONS, ...Object.keys(ICONS), ...Object.keys(ICON3D)])].filter(k => k !== "hat");
const hexIn = c => "#" + String(c || "333333").replace("#", "");
// Punkt yonidagi ikonka: rangli doira ichida oq belgi
export function iconBadgeSvg(name, color, size = 160) {
  const c = hexIn(color);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="${c}"/>${icon(ICONS[name] ? name : "sparkles", 22, 22, 56, "#fff", 2)}</svg>`;
}
const svgWrap = (w, h, body) => ({ svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`, w, h });

// Sulola / shajara daraxti: nodes [{name, years, note, parent}] (parent — ota tugun indeksi yoki -1)
export function treeSvg(nodes, colors) {
  const c1 = hexIn(colors?.[0] || "#1e88e5"), c2 = hexIn(colors?.[1] || "#f08c00");
  const N = nodes.slice(0, 12).map((n, i) => ({ ...n, i, p: Number.isInteger(+n.parent) && +n.parent >= 0 && +n.parent < i ? +n.parent : (i ? 0 : -1), kids: [] }));
  N.forEach(n => n.p >= 0 && N[n.p].kids.push(n));
  const depth = n => (n.p < 0 ? 0 : depth(N[n.p]) + 1); N.forEach(n => n.d = depth(n));
  const levels = Math.max(...N.map(n => n.d)) + 1, Wd = 1600, rowH = 230, H = levels * rowH + 30, bw = 270, bh = 175;
  // barglar bo'yicha x tartibi
  let leafX = 0; const place = n => { if (!n.kids.length) { n.x = leafX++; return; } n.kids.forEach(place); n.x = (n.kids[0].x + n.kids[n.kids.length - 1].x) / 2; };
  N.filter(n => n.p < 0).forEach(place);
  const span = Math.max(1, leafX), sx = x => 40 + bw / 2 + (Wd - 80 - bw) * (span === 1 ? 0.5 : x / (span - 1));
  let s = "";
  N.forEach(n => { if (n.p >= 0) { const a = N[n.p], x1 = sx(a.x), y1 = a.d * rowH + 15 + bh, x2 = sx(n.x), y2 = n.d * rowH + 15; s += `<path d="M${x1},${y1} V${(y1 + y2) / 2} H${x2} V${y2}" fill="none" stroke="#b0bec5" stroke-width="5"/>`; } });
  N.forEach(n => { const x = sx(n.x) - bw / 2, y = n.d * rowH + 15, col = n.d % 2 ? c2 : c1, nl = wrap(n.name || "", bw - 24, 28, true, 2), yl = n.years ? [String(n.years)] : [], ntl = wrap(n.note || "", bw - 24, 21, false, 2);
    s += box(x, y, bw, bh, 22, "#fff", col, 4) + box(x, y, bw, 12, 6, col) + T(x + bw / 2, y + 20, nl, { size: 28, bold: true, fill: shade(col, 0.25), anchor: "middle" }) + T(x + bw / 2, y + 22 + TH(nl, 28), yl, { size: 21, bold: true, fill: "#78909c", anchor: "middle" }) + T(x + bw / 2, y + 28 + TH(nl, 28) + (yl.length ? 28 : 0), ntl, { size: 21, fill: "#455a64", anchor: "middle" }); });
  return svgWrap(Wd, H, s);
}

// Raqamlar piktogrammasi: items [{value, label, icon}] — har biri belgilar qatori bilan
export function pictoSvg(items, colors) {
  const it = items.slice(0, 3), Wd = 1600, rowH = 190, H = it.length * rowH + 10; let s = "";
  it.forEach((x, i) => { const col = hexIn(colors?.[i % (colors?.length || 1)] || PALETTE[i]), v = Number(String(x.value).replace(/[^\d.]/g, "")) || 0, y = i * rowH;
    const unit = v <= 20 ? 1 : [2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 50000, 100000, 1e6, 1e7].find(u => v / u <= 20) || 1e8, cnt = Math.min(20, Math.max(1, Math.round(v / unit))), ic = ICONS[x.icon] ? x.icon : "user";
    s += box(0, y, Wd, rowH - 20, 26, tint(col, 0.9)) + T(40, y + 22, String(x.value), { size: 66, bold: true, fill: col }) + T(42, y + 104, wrap(x.label || "", 360, 25, true, 2), { size: 25, bold: true, fill: "#37474f" });
    const d3 = ICON3D[x.icon] && EMOJI3D[ICON3D[x.icon]];
    for (let k = 0; k < cnt; k++) { const cx = 440 + (k % 20) * 56; s += d3 ? `<image href="data:image/png;base64,${d3}" x="${cx - 2}" y="${y + 59}" width="52" height="52"/>` : `<circle cx="${cx + 22}" cy="${y + 85}" r="25" fill="${col}"/>` + icon(ic, cx + 6, y + 69, 32, "#fff", 2); }
    if (unit > 1) s += T(Wd - 40, y + rowH - 62, [`1 belgi = ${unit.toLocaleString("ru-RU")}`], { size: 20, bold: true, fill: "#78909c", anchor: "end" }); });
  return svgWrap(Wd, H, s);
}

// Xarita sxemasi: points [{name, x, y (0-100), note}], routes [[i, j], ...]
// Xarita ustidagi yo'llar, pinlar va yorliqlar (sxematik va haqiqiy xarita uchun umumiy)
export function pinLayer(P, routes, Wd, H, c1, c2) {
  let s = "";
  (routes || []).slice(0, 10).forEach(r => { const a = P[+r?.[0]], b = P[+r?.[1]]; if (!a || !b || a === b) return; const dx = b.X - a.X, dy = b.Y - a.Y, mx = (a.X + b.X) / 2 - dy * 0.18, my = (a.Y + b.Y) / 2 + dx * 0.18 * (dx > 0 ? -1 : 1) - 10;
    s += `<path d="M${a.X},${a.Y} Q${mx},${my} ${b.X},${b.Y}" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity="0.7"/><path d="M${a.X},${a.Y} Q${mx},${my} ${b.X},${b.Y}" fill="none" stroke="${c2}" stroke-width="7" stroke-dasharray="16 10" stroke-linecap="round"/>`;
    const ang = Math.atan2(b.Y - my, b.X - mx), L = 28; s += `<path d="M${b.X - Math.cos(ang) * 22},${b.Y - Math.sin(ang) * 22} l${-L * Math.cos(ang - 0.45)},${-L * Math.sin(ang - 0.45)} l${L * Math.cos(ang - 0.45) - L * Math.cos(ang + 0.45)},${L * Math.sin(ang - 0.45) - L * Math.sin(ang + 0.45)} Z" fill="${c2}"/>`; });
  let lines = "", lbl = "";
  const boxes = P.map(p => ({ x: p.X - 26, y: p.Y - 56, w: 52, h: 58 })), hit = (a, b) => a.x < b.x + b.w + 8 && b.x < a.x + a.w + 8 && a.y < b.y + b.h + 8 && b.y < a.y + a.h + 8;
  P.forEach(p => { s += `<path d="M${p.X},${p.Y} c-22,-26 -22,-52 0,-52 c22,0 22,26 0,52 Z" fill="${c1}" stroke="#fff" stroke-width="3"/><circle cx="${p.X}" cy="${p.Y - 32}" r="9" fill="#fff"/>`; });
  P.forEach(p => { const nl = wrap(p.name || "", 230, 26, true, 2), noteL = wrap(p.note || "", 230, 19, false, 2), bw = 250, bh = TH(nl, 26) + TH(noteL, 19) + 24;
    const cand = [];
    for (const d of [0, 70, 150, 240]) cand.push([p.X + 30 + d, p.Y - 30 - bh / 2], [p.X - 30 - bw - d, p.Y - 30 - bh / 2], [p.X - bw / 2, p.Y - 64 - bh - d], [p.X - bw / 2, p.Y + 12 + d], [p.X + 30 + d, p.Y + 10 + d], [p.X - 30 - bw - d, p.Y + 10 + d], [p.X + 30 + d, p.Y - 70 - bh - d], [p.X - 30 - bw - d, p.Y - 70 - bh - d]);
    const C = cand.map(([x, y]) => ({ x: Math.min(Wd - bw - 10, Math.max(10, x)), y: Math.min(H - bh - 10, Math.max(10, y)), w: bw, h: bh }));
    const b = C.find(c => !boxes.some(o => hit(c, o))) || C.reduce((m, c) => { const n = boxes.filter(o => hit(c, o)).length; return n < m.n ? { c, n } : m; }, { c: C[0], n: 1e9 }).c;
    boxes.push(b);
    const lx = Math.min(b.x + bw, Math.max(b.x, p.X)), ly = Math.min(b.y + bh, Math.max(b.y, p.Y - 32));
    if (Math.hypot(lx - p.X, ly - p.Y + 32) > 45) lines += `<line x1="${p.X}" y1="${p.Y - 32}" x2="${lx}" y2="${ly}" stroke="${c1}" stroke-width="3"/>`;
    lbl += box(b.x, b.y, bw, bh, 14, "rgba(255,255,255,0.95)", c1, 2) + T(b.x + bw / 2, b.y + 10, nl, { size: 26, bold: true, fill: shade(c1, 0.3), anchor: "middle" }) + T(b.x + bw / 2, b.y + 14 + TH(nl, 26), noteL, { size: 19, fill: "#455a64", anchor: "middle" }); });
  return s + lines + lbl;
}
// Sxematik xarita (koordinatasiz): points [{name, x, y (0-100), note}]
export function mapSvg(points, routes, colors) {
  const Wd = 1600, H = 700, c1 = hexIn(colors?.[0] || "#1e88e5"), c2 = hexIn(colors?.[1] || "#e53935");
  const P = points.slice(0, 10).map(p => ({ ...p, X: 90 + (Wd - 180) * Math.min(100, Math.max(0, +p.x || 50)) / 100, Y: 70 + (H - 140) * Math.min(100, Math.max(0, +p.y || 50)) / 100 }));
  let s = box(0, 0, Wd, H, 30, "#eef4f7");
  [[300, 200, 260, 140], [1150, 450, 330, 170], [800, 260, 220, 120], [520, 520, 280, 120]].forEach(([x, y, rx, ry]) => s += `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#e3ede6"/>`);
  for (let gx = 100; gx < Wd; gx += 140) s += `<line x1="${gx}" y1="0" x2="${gx}" y2="${H}" stroke="#dde7ec" stroke-width="2"/>`;
  for (let gy = 100; gy < H; gy += 140) s += `<line x1="0" y1="${gy}" x2="${Wd}" y2="${gy}" stroke="#dde7ec" stroke-width="2"/>`;
  s += pinLayer(P, routes, Wd, H, c1, c2) + icon("compass", Wd - 110, 30, 70, "#90a4ae", 1.6);
  return svgWrap(Wd, H, s);
}

// «Bilasizmi?» fakt kartochkalari: items [{icon, fact}]
export function factsSvg(items, colors) {
  const it = items.slice(0, 4), n = it.length, Wd = 1600, gap = 30, cw = (Wd - gap * (n - 1)) / n;
  const sz = n > 3 ? 31 : 35, L = it.map(x => wrap(x.fact || x.text || "", cw - 50, sz, false, 9)), H = Math.max(...L.map(l => TH(l, sz))) + 240;
  let s = "";
  it.forEach((x, i) => { const col = hexIn(colors?.[i % (colors?.length || 1)] || PALETTE[i]), X = i * (cw + gap);
    s += box(X, 40, cw, H - 40, 30, "#fff", tint(col, 0.5), 3) + `<circle cx="${X + cw / 2}" cy="70" r="62" fill="${col}" stroke="#fff" stroke-width="8"/>` + icon(ICONS[x.icon] ? x.icon : "bulb", X + cw / 2 - 34, 36, 68, "#fff", 2);
    s += T(X + cw / 2, 150, ["Bilasizmi?"], { size: 26, bold: true, fill: col, anchor: "middle" }) + T(X + 25, 198, L[i], { size: sz, fill: "#263238" }); });
  return svgWrap(Wd, H, s);
}

// ================= Rangli illyustratsiyalar (Fluent Emoji, MIT) =================
export const ILLUS_NAMES = Object.keys(ILLUS);
const ILLUS_KW = [[/qo.?shin|jang|urush|yurish|harbiy|battle|war|войн|битв/i, "crossed-swords"], [/hukmdor|podsho|xon\b|amir|taxt|sulola|king|ruler|царь/i, "crown"], [/qal.?a|shahar|poytaxt|castle|city|город/i, "castle"],
  [/masjid|madrasa|islom|mosque|мечет/i, "mosque"], [/savdo|karvon|ipak|trade|торг/i, "camel"], [/qonun|tuzuk|huquq|sud|law|закон/i, "balance-scale"], [/kitob|asar|adabiyot|book|книг/i, "books"], [/ilm|olim|fan\b|science|наук/i, "microscope"],
  [/xarita|hudud|geografiya|map|карт/i, "world-map"], [/dengiz|okean|suv|daryo|water|sea|вод|мор/i, "water-wave"], [/o.?simlik|daraxt|o.?rmon|tree|plant|растен|лес/i, "deciduous-tree"], [/hayvon|animal|живот/i, "lion"],
  [/dehqon|ekin|bug.?doy|hosil|agri|зерн/i, "sheaf-of-rice"], [/pul|iqtisod|soliq|bank|money|деньг|эконом/i, "money-bag"], [/kompyuter|internet|dastur|axborot|computer|компьют/i, "laptop"], [/kimyo|chemistr|хими/i, "test-tube"],
  [/fizika|energiya|elektr|physic|энерг/i, "high-voltage"], [/matematika|son|hisob|math|матем/i, "abacus"], [/tibbiyot|kasallik|salomatlik|health|медиц/i, "stethoscope"], [/sport|o.?yin|sport|спорт/i, "soccer-ball"],
  [/musiqa|music|музык/i, "musical-notes"], [/san.?at|rassom|art|искусств/i, "artist-palette"], [/maktab|ta.?lim|o.?quvchi|school|школ/i, "graduation-cap"], [/koinot|sayyora|kosmos|space|космос/i, "rocket"], [/vaqt|yil|asr|davr|time|время/i, "hourglass-done"]];
export function guessIllus(text, pick) { if (pick && ILLUS[pick]) return pick; for (const [re, n] of ILLUS_KW) if (re.test(text || "")) return n; return "light-bulb"; }
// Rasm topilmaganda: yumshoq fonda katta rangli illyustratsiya
export function illusSvg(name, color) {
  const c = hexIn(color), body = ILLUS[name] || ILLUS["light-bulb"];
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900" viewBox="0 0 900 900"><rect width="900" height="900" fill="${tint(c, 0.86)}"/><circle cx="450" cy="450" r="330" fill="${tint(c, 0.7)}"/><circle cx="450" cy="450" r="250" fill="#ffffff" fill-opacity="0.65"/><g transform="translate(250,250) scale(12.5)">${body}</g></svg>`, w: 900, h: 900 };
}
