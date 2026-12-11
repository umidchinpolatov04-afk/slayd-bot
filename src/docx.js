import { cleanText, cleanDeep } from "./clean.js";
import { BADGE } from "./brand.js";
// Word (.docx) hujjat yasash: kurs ishi, mustaqil ish, dars ishlanmasi
// Standart: Times New Roman 14, 1.5 interval, chap 3 sm, o'ng 1.5 sm, yuqori/past 2 sm, xatboshi 1.25 sm
import { esc, HDR, zip } from "./util.js";

const W_NS = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"`;
const REL_NS = `xmlns="http://schemas.openxmlformats.org/package/2006/relationships"`;
const RT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

// **qalin** belgilarini Word formatiga o'giradi
function runs(text, { b = false, i = false, sz = 28, caps = false, color } = {}) {
  const out = [];
  String(text ?? "").split(/(\*\*[^*]+\*\*)/g).filter(Boolean).forEach(seg => {
    const bold = b || /^\*\*.*\*\*$/.test(seg);
    const t = seg.replace(/^\*\*|\*\*$/g, "");
    const rpr = `<w:rPr>${bold ? "<w:b/>" : ""}${i ? "<w:i/>" : ""}${caps ? "<w:caps/>" : ""}${color ? `<w:color w:val="${color}"/>` : ""}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr>`;
    t.split("\n").forEach((line, k) => {
      if (k) out.push(`<w:r>${rpr}<w:br/></w:r>`);
      out.push(`<w:r>${rpr}<w:t xml:space="preserve">${esc(line)}</w:t></w:r>`);
    });
  });
  return out.join("");
}

function para(text, { align = "both", indent = true, left = 0, b, i, sz, caps, color, before = 0, after = 0, line = 360, keepNext = false, pageBreakBefore = false, style } = {}) {
  const ppr = `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${keepNext ? "<w:keepNext/>" : ""}${pageBreakBefore ? "<w:pageBreakBefore/>" : ""}` +
    `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>` +
    `${left ? `<w:ind w:left="${left}"/>` : indent ? '<w:ind w:firstLine="709"/>' : ""}<w:jc w:val="${align}"/></w:pPr>`;
  return `<w:p>${ppr}${runs(text, { b, i, sz, caps, color })}</w:p>`;
}

const empty = (n = 1) => Array(n).fill('<w:p><w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:p>').join("");

let TH = null; // joriy hujjat mavzusi (ranglar) — null bo'lsa klassik oq-qora uslub
function table(rows, { widths, header = true, center = false, zebra = true } = {}) {
  const cols = Math.max(...rows.map(r => r.length));
  const total = 9354; // matn kengligi (twips)
  const ws = widths && widths.length === cols ? widths.map(w => Math.round(total * w)) : Array(cols).fill(Math.round(total / cols));
  const border = `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="${TH ? TH.line : "000000"}"/>`).join("")}</w:tblBorders>`;
  const grid = `<w:tblGrid>${ws.map(w => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>`;
  const trs = rows.map((r, ri) => `<w:tr>${ri === 0 && header ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}` +
    Array.from({ length: cols }, (_, ci) => {
      const cell = r[ci] ?? "";
      const head = ri === 0 && header;
      const fill = head ? (TH ? TH.main : "E7E6E6") : (TH && zebra && ri % 2 === 0 ? TH.soft : null);
      const shade = fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : "";
      const ps = String(cell).split(/\n+/).map(line => para(line, { align: head || center ? "center" : "left", indent: false, b: head, sz: 24, line: 276, color: head && TH ? "FFFFFF" : undefined })).join("");
      return `<w:tc><w:tcPr><w:tcW w:w="${ws[ci]}" w:type="dxa"/>${shade}</w:tcPr>${ps || para("", { indent: false })}</w:tc>`;
    }).join("") + `</w:tr>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/>${border}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>${grid}${trs}</w:tbl>` + empty();
}

// Mundarija: Word'ning TOC maydoni (Word'da «Обновить поле» bilan aniq raqamlar), ichida taxminiy sahifa raqamlari
function toc(items) {
  const tabs = '<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9354"/></w:tabs>';
  const line = (it, k) => {
    const first = k === 0 ? '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-2" \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>' : "";
    const last = k === items.length - 1 ? '<w:r><w:fldChar w:fldCharType="end"/></w:r>' : "";
    const rpr = `<w:rPr>${it.level ? "" : "<w:b/>"}<w:sz w:val="28"/></w:rPr>`;
    return `<w:p><w:pPr>${tabs}<w:spacing w:before="0" w:after="60" w:line="300" w:lineRule="auto"/>${it.level ? '<w:ind w:left="567"/>' : ""}<w:jc w:val="left"/></w:pPr>${first}` +
      `<w:r>${rpr}<w:t xml:space="preserve">${esc(it.text)}</w:t></w:r><w:r>${rpr}<w:tab/></w:r><w:r>${rpr}<w:t>${it.page ?? ""}</w:t></w:r>${last}</w:p>`;
  };
  return items.map(line).join("");
}

// Sahifalarni taxminiy hisoblash (Times New Roman 14, 1.5 interval, A4, maydonlar 3/1.5/2/2 sm)
const CPL = 80, LPP = 31;
export function estimatePages(blocks) {
  let page = 1, line = 0;
  const at = [];
  const add = n => { line += n; while (line > LPP) { page++; line -= LPP; } };
  const newPage = () => { if (line > 0) { page++; line = 0; } };
  const lines = (txt, ind = 4) => String(txt || "").split(/\n\s*\n|\n/).map(x => x.trim()).filter(Boolean)
    .reduce((a, x) => a + Math.ceil((x.length + ind) / CPL), 0);
  blocks.forEach((bl, i) => {
    if (bl.t === "break" || (bl.t === "h1" && bl.newPage !== false)) newPage();
    if ((bl.t === "h1" || bl.t === "h2") && line > LPP - 4) newPage();
    at[i] = page;
    switch (bl.t) {
      case "h1": add(Math.ceil(String(bl.text).length / 40) + 1); break;
      case "h2": add(Math.ceil(String(bl.text).length / 50) + 1); break;
      case "text": add(lines(bl.text)); break;
      case "list": add((bl.items || []).reduce((a, x) => a + Math.ceil((String(x).length + 8) / CPL), 0)); break;
      case "toc": add((bl.items || []).length * 1.1); break;
      case "space": add(bl.n || 1); break;
      case "table": add((bl.rows || []).length * 1.6 + 1); break;
      case "break": break;
      default: add(Math.max(1, lines(bl.text, 0)) * ((bl.sz || 28) > 30 ? 1.4 : 1));
    }
  });
  return at;
}


// ---------------- Word infografikalari (jadval asosida — Word, WPS, LibreOffice'da bir xil ko'rinadi) ----------------
const NOB = '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>';
const cellXml = (w, inner, { fill, border, valign = "center" } = {}) =>
  `<w:tc><w:tcPr><w:tcW w:w="${Math.round(w)}" w:type="dxa"/>${border ? `<w:tcBorders>${["top", "left", "bottom", "right"].map(x => `<w:${x} w:val="single" w:sz="8" w:space="0" w:color="${border}"/>`).join("")}</w:tcBorders>` : ""}${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ""}<w:vAlign w:val="${valign}"/></w:tcPr>${inner || para("", { indent: false, line: 240 })}</w:tc>`;
const gridTbl = (widths, rowsXml, { gap = true, mar = 80 } = {}) =>
  `<w:tbl><w:tblPr><w:tblW w:w="9354" w:type="dxa"/><w:jc w:val="center"/>${NOB}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="${mar}" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="${mar}" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${Math.round(w)}"/>`).join("")}</w:tblGrid>${rowsXml}</w:tbl>` + (gap ? empty() : "");
const cText = (t, o = {}) => String(t ?? "").split(/\n+/).map(x => para(x, { align: "center", indent: false, sz: o.sz || 22, b: o.b, color: o.color, line: 260 })).join("");
const pal = () => { const c = TH || { main: "1F3A5F", accent: "C9A227", soft: "F1F4F8", line: "9DB2C9" }; return c; };

// Oqim: [katak, ➜, katak, ➜, ...] — jarayon yoki sabab → voqea → oqibat
function flow(bl) {
  const c = pal(), cells = bl.cells || [], arrows = cells.filter(x => x.arrow).length, boxes = cells.length - arrows;
  const aw = 520, bw = (9354 - arrows * aw) / Math.max(boxes, 1);
  const tds = cells.map(x => x.arrow
    ? cellXml(aw, cText("➜", { sz: 36, b: true, color: c.accent }))
    : cellXml(bw, (x.title ? cText(x.title, { sz: 20, b: true, color: x.main ? "FFFFFF" : c.main }) : "") + cText(x.text, { sz: x.main ? 24 : 21, b: x.main, color: x.main ? "FFFFFF" : undefined }),
      { fill: x.main ? c.main : (x.blank ? "FFFFFF" : c.soft), border: x.main ? c.main : c.line })).join("");
  return gridTbl(cells.map(x => (x.arrow ? aw : bw)), `<w:tr><w:trPr><w:trHeight w:val="900"/></w:trPr>${tds}</w:tr>`);
}

// Ustunli diagramma: har bir qator — nomi, rangli ustun, qiymati
function barchart(bl) {
  const c = pal(), items = (bl.items || []).filter(x => isFinite(Number(x.value))).slice(0, 8);
  if (!items.length) return "";
  const max = Math.max(...items.map(x => Number(x.value)), 1), LW = 2600, VW = 1300, BW = 9354 - LW - VW;
  const cols = [c.main, c.accent, c.line];
  return items.map((x, i) => {
    const v = Number(x.value), fw = Math.max(120, Math.round(BW * v / max)), rw = BW - fw;
    const widths = rw > 60 ? [LW, fw, rw, VW] : [LW, BW, VW];
    const tds = cellXml(LW, para(x.label || "", { align: "right", indent: false, sz: 22, b: true, line: 240 })) +
      cellXml(rw > 60 ? fw : BW, "", { fill: cols[i % 3] }) + (rw > 60 ? cellXml(rw, "", { fill: c.soft }) : "") +
      cellXml(VW, para(`${String(Math.round(v * 10) / 10).replace(/\B(?=(\d{3})+(?!\d))/g, " ")}${bl.unit ? (bl.unit === "%" ? "%" : " " + bl.unit) : ""}`, { align: "left", indent: false, sz: 22, b: true, color: c.main, line: 240 }));
    return gridTbl(widths, `<w:tr><w:trPr><w:trHeight w:val="380"/></w:trPr>${tds}</w:tr>`, { gap: false, mar: 30 }) +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="120" w:lineRule="exact"/></w:pPr></w:p>`;
  }).join("") + empty();
}

// Klaster: markazda tushuncha, atrofida 4-8 ta shox (3×3 panjara)
function cluster(bl) {
  const c = pal(), br = (bl.branches || []).slice(0, 8), w = 9354 / 3;
  const pos = [[0, 1], [1, 0], [1, 2], [2, 1], [0, 0], [0, 2], [2, 0], [2, 2]], grid = [[null, null, null], [null, "C", null], [null, null, null]];
  br.forEach((b, i) => { const [r, k] = pos[i]; grid[r][k] = b; });
  const rows = grid.map((row, r) => `<w:tr><w:trPr><w:trHeight w:val="800"/></w:trPr>${row.map(x => x === "C"
    ? cellXml(w, cText(bl.center, { sz: 26, b: true, color: "FFFFFF" }), { fill: c.main, border: c.accent })
    : x == null ? cellXml(w, "")
    : cellXml(w, typeof x === "string" ? cText(x, { sz: 22 }) : cText(x.name, { sz: 22, b: true, color: c.main }) + (x.text ? cText(x.text, { sz: 19 }) : ""), { fill: x.blank ? "FFFFFF" : c.soft, border: c.line })).join("")}</w:tr>`).join("");
  return gridTbl([w, w, w], rows);
}


// Kesiladigan kartochkalar: punktir chiziqli to'r (2 ustun), har bir kartada rangli tasma, rasm va matn
function picXml(img, cm, ratio) {
  IMGS.push(img);
  // ratio berilsa — rasm shu nisbatga kesiladi (barcha kartochkalar bir xil balandlikda)
  const ir = (img.h || 3) / (img.w || 4), r = ratio || ir;
  let crop = "";
  if (ratio) { if (ir > r) { const k = Math.round((1 - r / ir) / 2 * 100000); crop = `<a:srcRect t="${k}" b="${k}"/>`; } else { const k = Math.round((1 - ir / r) / 2 * 100000); crop = `<a:srcRect l="${k}" r="${k}"/>`; } }
  const rid = `rIdImg${IMGS.length}`, cx = Math.round(cm * 360000), cy = Math.round(cx * r);
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${IMGS.length}" name="Rasm ${IMGS.length}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${IMGS.length}" name="rasm${IMGS.length}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/>${crop || "<a:srcRect/>"}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}
// Rang yordamchilari: oqartirish, qoraytirish, matn rangi (oq yoki qora)
const hexRgb = h => [0, 2, 4].map(i => parseInt(String(h).slice(i, i + 2), 16) || 0);
const rgbHex = a => a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase();
export const tint = (h, t) => rgbHex(hexRgb(h).map(v => v + (255 - v) * t));
export const shade = (h, t) => rgbHex(hexRgb(h).map(v => v * (1 - t)));
const lum = h => { const [r, g, b] = hexRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const onColor = h => lum(h) > 0.62 ? "222222" : "FFFFFF";

function cards(bl) {
  const c = pal(), cols = bl.cols || 2, list = bl.cards || [], cw = 9354 / cols;
  const dash = (col, sz = 8) => `<w:tcBorders>${["top", "left", "bottom", "right"].map(x => `<w:${x} w:val="dashed" w:sz="${sz}" w:space="0" w:color="${col}"/>`).join("")}</w:tcBorders>`;
  const card = k => {
    if (!k) return `<w:tc><w:tcPr><w:tcW w:w="${Math.round(cw)}" w:type="dxa"/>${dash("BBBBBB")}</w:tcPr>${para("", { indent: false })}</w:tc>`;
    const col = k.color || k.bandColor || c.main, dark = lum(col) > 0.62 ? shade(col, 0.45) : col;
    const fill = k.color ? tint(col, bl.tint ?? 0.9) : null;
    const band = k.band ? `<w:p><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="${col}"/><w:spacing w:before="0" w:after="80" w:line="${bl.bandLine || 300}" w:lineRule="auto"/><w:jc w:val="${k.bandAlign || "center"}"/></w:pPr>${runs(k.band, { b: true, sz: bl.bandSz || 22, color: onColor(col) })}</w:p>` : "";
    const big = k.big ? para(k.big, { align: "center", indent: false, b: true, sz: k.bigSz || 56, color: dark, before: 20, after: 0, line: 240 }) : "";
    const img = k.img?.bytes ? `<w:p><w:pPr><w:spacing w:before="60" w:after="60"/><w:jc w:val="center"/></w:pPr>${picXml(k.img, k.imgCm || 6.2, k.ratio || 0.66)}</w:p>` : "";
    const title = k.title ? para(k.title, { align: "center", indent: false, b: true, sz: k.titleSz || 28, color: k.color ? dark : c.main, before: 60, after: 60, line: 280 }) : "";
    const text = String(k.text || "").split(/\n+/).filter(Boolean).map(x => para(x, { align: k.left ? "left" : "center", indent: false, sz: k.textSz || 23, line: 290 })).join("");
    const foot = k.foot ? para(k.foot, { align: "right", indent: false, sz: 19, b: !!k.color, i: true, color: k.color ? dark : "888888", before: 60 }) : "";
    const shd = fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : "";
    return `<w:tc><w:tcPr><w:tcW w:w="${Math.round(cw)}" w:type="dxa"/>${dash(k.color ? tint(col, 0.35) : c.line, k.color ? 12 : 8)}${shd}</w:tcPr>${band}${big}${img}${title}${text}${foot}${band || img || title || text || big ? "" : para("", {})}</w:tc>`;
  };
  let rows = "";
  for (let i = 0; i < list.length; i += cols) {
    const row = Array.from({ length: cols }, (_, j) => card(list[i + j]));
    rows += `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${bl.rowH || 2600}" w:hRule="atLeast"/></w:trPr>${row.join("")}</w:tr>`;
  }
  return `<w:tbl><w:tblPr><w:tblW w:w="9354" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="140" w:type="dxa"/><w:left w:w="160" w:type="dxa"/><w:bottom w:w="140" w:type="dxa"/><w:right w:w="160" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${Array(cols).fill(`<w:gridCol w:w="${Math.round(cw)}"/>`).join("")}</w:tblGrid>${rows}</w:tbl>` + empty();
}

// Rangli sarlavha lavhasi (butun kenglikdagi bitta katak)
function banner(bl) {
  const c = TH || { main: "1F3A5F", accent: "C9A227" };
  const ps = para(bl.kicker || "", { align: "center", indent: false, sz: 22, b: true, color: c.accentText || "F5E3A1", after: 40 }) +
    para(bl.text, { align: "center", indent: false, sz: bl.sz || 34, b: true, color: "FFFFFF", line: 300 }) +
    (bl.sub ? para(bl.sub, { align: "center", indent: false, sz: 22, color: "E8EEF5", before: 60 }) : "");
  return `<w:tbl><w:tblPr><w:tblW w:w="9354" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="36" w:space="0" w:color="${c.accent}"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/></w:tblBorders><w:tblCellMar><w:top w:w="160" w:type="dxa"/><w:left w:w="200" w:type="dxa"/><w:bottom w:w="160" w:type="dxa"/><w:right w:w="200" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="9354"/></w:tblGrid>` +
    `<w:tr><w:tc><w:tcPr><w:tcW w:w="9354" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${c.main}"/></w:tcPr>${ps}</w:tc></w:tr></w:tbl>` + empty();
}

// Eslatma qutisi: «Muhim!», «Eslab qoling», «Qiziqarli fakt»
function callout(bl) {
  const c = TH || { main: "1F3A5F", accent: "C9A227", soft: "F3F3F3" };
  const col = bl.color || c.accent;
  const body = [bl.title ? para(bl.title, { align: "left", indent: false, b: true, sz: 26, color: c.main, after: 40 }) : "",
    ...(Array.isArray(bl.items) ? bl.items.map(x => para(`• ${x}`, { align: "left", indent: false, sz: 25, line: 300 })) : String(bl.text || "").split(/\n+/).filter(Boolean).map(x => para(x, { align: "both", indent: false, sz: 25, line: 300 })))].join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="9354" w:type="dxa"/><w:tblBorders><w:left w:val="single" w:sz="36" w:space="0" w:color="${col}"/><w:top w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/></w:tblBorders><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="220" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="160" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="9354"/></w:tblGrid>` +
    `<w:tr><w:tc><w:tcPr><w:tcW w:w="9354" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${bl.fill || c.soft || "F3F3F3"}"/></w:tcPr>${body || para("", {})}</w:tc></w:tr></w:tbl>` + empty();
}

// Rasm (JPEG/PNG) va uning izohi
let IMGS = [];
function image(bl) {
  const img = bl.img; if (!img?.bytes) return "";
  IMGS.push(img);
  const rid = `rIdImg${IMGS.length}`, maxW = (bl.cm || 12) * 360000, ratio = (img.h || 3) / (img.w || 4);
  const cx = Math.round(maxW), cy = Math.round(maxW * ratio);
  const pic = `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${IMGS.length}" name="Rasm ${IMGS.length}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${IMGS.length}" name="rasm${IMGS.length}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  return `<w:p><w:pPr>${bl.loose ? "" : "<w:keepNext/>"}${bl.pb ? "<w:pageBreakBefore/>" : ""}<w:spacing w:before="${bl.pb ? 0 : 120}" w:after="40" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${pic}</w:p>` +
    (bl.caption ? para(bl.caption, { align: "center", indent: false, i: true, sz: 22, color: "555555", after: 160 }) : "");
}

// Matn ichida o'ngga suzuvchi rasm (matn atrofidan oqib o'tadi — bo'sh joy qolmaydi)
function floatPic(img, cm) {
  IMGS.push(img);
  const n = IMGS.length, rid = `rIdImg${n}`, cx = Math.round(cm * 360000), cy = Math.round(cx * (img.h || 3) / (img.w || 4));
  return `<w:r><w:drawing><wp:anchor distT="0" distB="72000" distL="144000" distR="0" simplePos="0" relativeHeight="${n}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="0"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:align>right</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapSquare wrapText="bothSides"/><wp:docPr id="${n}" name="Rasm ${n}"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="rasm${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
}

// blocks: [{t:"title"|"h1"|"h2"|"p"|"list"|"table"|"center"|"break"|"space"|"right", ...}]
function render(blocks) {
  return blocks.map(bl => {
    switch (bl.t) {
      case "h1": return para(bl.text, { align: "center", indent: false, b: true, caps: true, before: 0, after: 240, keepNext: true, pageBreakBefore: bl.newPage !== false, style: "Heading1" });
      case "h2": return para(bl.text, { align: "center", indent: false, b: true, before: 240, after: 120, keepNext: true, style: "Heading2" });
      case "h3": return TH
        ? para(bl.text, { align: "left", indent: false, b: true, sz: 28, color: TH.main, before: bl.pb ? 0 : 200, after: 80, keepNext: true, pageBreakBefore: !!bl.pb })
        : para(bl.text, { align: "left", indent: true, b: true, before: 120, after: 60, keepNext: true, pageBreakBefore: !!bl.pb });
      case "center": return para(bl.text, { align: "center", indent: false, b: bl.b, sz: bl.sz, caps: bl.caps, color: bl.color, before: bl.before || 0, after: bl.after || 0, keepNext: !!bl.keep, pageBreakBefore: !!bl.pb });
      case "right": return para(bl.text, { align: "right", indent: false, b: bl.b, sz: bl.sz });
      case "left": return para(bl.text, { align: "left", indent: false, b: bl.b, sz: bl.sz });
      case "q": return para(bl.text, { align: "left", indent: false, b: true, before: 120, keepNext: true });
      case "opts": return String(bl.text).split("\n").map(l => para(l, { align: "left", left: 567, line: 276 })).join("");
      case "space": return empty(bl.n || 1);
      case "break": return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      case "list": return (bl.items || []).map((it, k) => para(`${bl.numbered ? `${k + 1}. ` : "– "}${it}`, { indent: true })).join("");
      case "table": return table(bl.rows || [], bl);
      case "toc": return toc(bl.items || []);
      case "banner": return banner(bl);
      case "callout": return callout(bl);
      case "image": return image(bl);
      case "flow": return flow(bl);
      case "barchart": return barchart(bl);
      case "cluster": return cluster(bl);
      case "cards": return cards(bl);
      case "text": return String(bl.text || "").split(/\n\s*\n|\n/).map(s => s.trim()).filter(Boolean)
        .map(s => /^[•\-–]\s+/.test(s) ? para("– " + s.replace(/^[•\-–]\s+/, ""), {}) : para(s, {}))
        .map((p, k) => (k === 0 && bl.float?.bytes ? p.replace(/(<\/w:pPr>)/, "$1" + floatPic(bl.float, bl.floatCm || 7)) : p)).join("");
      default: return para(bl.text || "", {});
    }
  }).join("");
}

const STYLES = HDR + `<w:styles ${W_NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="28"/><w:szCs w:val="28"/><w:lang w:val="uz-Latn-UZ"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
  `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
  `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>` +
  `<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>` +
  `<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/></w:style></w:styles>`;

// EdCore suv belgisi: har sahifada och kulrang qiya yozuv (sarlavha qismida, matn ortida)
const WM_HEADER = () => HDR + `<w:hdr ${W_NS} xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w10="urn:schemas-microsoft-com:office:word"><w:p><w:pPr><w:pStyle w:val="Header"/><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:noProof/></w:rPr><w:pict><v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" path="m@7,l@8,m@5,21600l@6,21600e"><v:formulas><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 1"/><v:f eqn="sum 21600 0 @1"/><v:f eqn="sum 0 0 @2"/><v:f eqn="sum 21600 0 @3"/><v:f eqn="if @0 @3 0"/><v:f eqn="if @0 21600 @1"/><v:f eqn="if @0 0 @2"/><v:f eqn="if @0 @4 21600"/><v:f eqn="mid @5 @6"/><v:f eqn="mid @8 @5"/><v:f eqn="mid @7 @8"/><v:f eqn="mid @6 @7"/><v:f eqn="sum @6 0 @5"/></v:formulas><v:path textpathok="t" o:connecttype="custom" o:connectlocs="@9,0;@10,10800;@11,21600;@12,10800" o:connectangles="270,180,90,0"/><v:textpath on="t" fitshape="t"/><o:lock v:ext="edit" text="t" shapetype="t"/></v:shapetype><v:shape id="EdCoreWM" o:spid="_x0000_s2049" type="#_x0000_t136" style="position:absolute;margin-left:0;margin-top:0;width:380pt;height:95pt;rotation:315;z-index:-251654144;mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin" o:allowincell="f" fillcolor="#c8cdd8" stroked="f"><v:fill opacity=".22"/><v:textpath style="font-family:&quot;Arial&quot;;font-size:1pt;font-weight:bold" string="Edcore"/><w10:wrap anchorx="margin" anchory="margin"/></v:shape></w:pict></w:r><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="1005840" cy="275214"/><wp:docPr id="9001" name="Edcore logo"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="9001" name="edcore.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1005840" cy="275214"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p></w:hdr>`;
const FOOTER = (mark = "") => HDR + `<w:ftr ${W_NS}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:jc w:val="center"/></w:pPr>${mark ? `<w:r><w:rPr><w:b/><w:color w:val="C62828"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${mark} · </w:t></w:r>` : ""}<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;

// Hujjat ranglari (o'qituvchi materiallari uchun). Akademik ishlar (kurs, mustaqil, referat) — klassik.
export const DOC_THEMES = [
  { main: "1F3A5F", accent: "C9A227", soft: "F1F4F8", line: "9DB2C9" },
  { main: "0F4C5C", accent: "F59E0B", soft: "EEF6F7", line: "94BFC6" },
  { main: "6B1D1D", accent: "B85C5C", soft: "F7F2F2", line: "C9A9A9" },
  { main: "1B4332", accent: "74C69D", soft: "EEF7F1", line: "9CC7AE" },
  { main: "4A148C", accent: "F06292", soft: "F6EEF9", line: "C3A6D6" },
  { main: "0D47A1", accent: "FF7043", soft: "EEF3FB", line: "9DB6DD" },
  { main: "3E2723", accent: "8D6E63", soft: "F5F3F2", line: "BCAAA4" },
  { main: "004D40", accent: "FFCA28", soft: "ECF6F4", line: "8EC3B9" },
];
// Mavzuga qarab rang: har xil mavzu — har xil ko'rinish (bir mavzu doim bir xil)
export const pickTheme = (title = "", salt = 0) => { let h = salt; for (const ch of String(title)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return DOC_THEMES[h % DOC_THEMES.length]; };

export async function buildDocx({ title, blocks, landscape = false, watermark = "", theme = null, brand = true }) {
  title = cleanText(title); cleanDeep(blocks);
  TH = theme; IMGS = [];
  const pg = landscape ? `<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>` : `<w:pgSz w:w="11906" w:h="16838"/>`;
  const sect = `<w:sectPr>${brand ? `<w:headerReference w:type="default" r:id="rIdWm"/><w:headerReference w:type="first" r:id="rIdWm"/>` : ""}<w:footerReference w:type="default" r:id="rId3"/>${pg}<w:pgMar w:top="1134" w:right="851" w:bottom="1134" w:left="1701" w:header="709" w:footer="567" w:gutter="0"/><w:titlePg/></w:sectPr>`;
  const files = {
    "[Content_Types].xml": HDR + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`,
    "_rels/.rels": HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${RT}/extended-properties" Target="docProps/app.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${RT}/settings" Target="settings.xml"/><Relationship Id="rId3" Type="${RT}/footer" Target="footer1.xml"/>${brand ? `<Relationship Id="rIdWm" Type="${RT}/header" Target="header1.xml"/>` : ""}</Relationships>`,
    "word/document.xml": HDR + `<w:document ${W_NS} xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${render(blocks)}${sect}</w:body></w:document>`,
    "word/styles.xml": STYLES,
    "word/settings.xml": HDR + `<w:settings ${W_NS}><w:defaultTabStop w:val="709"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    "word/footer1.xml": FOOTER(watermark),
    ...(brand ? { "word/header1.xml": WM_HEADER(), "word/_rels/header1.xml.rels": HDR + `<Relationships ${REL_NS}><Relationship Id="rIdLogo" Type="${RT}/image" Target="media/edcore-logo.png"/></Relationships>`, "word/media/edcore-logo.png": BADGE.bytes } : {}),
    "docProps/core.xml": HDR + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>Edcore · edcore.uz</dc:creator></cp:coreProperties>`,
    "docProps/app.xml": HDR + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>EdCore</Application></Properties>`,
  };
  // rasmlar
  IMGS.forEach((img, i) => { files[`word/media/img${i + 1}.${img.ext === "png" ? "png" : "jpeg"}`] = img.bytes; });
  if (IMGS.length) {
    files["word/_rels/document.xml.rels"] = files["word/_rels/document.xml.rels"].replace("</Relationships>",
      IMGS.map((img, i) => `<Relationship Id="rIdImg${i + 1}" Type="${RT}/image" Target="media/img${i + 1}.${img.ext === "png" ? "png" : "jpeg"}"/>`).join("") + "</Relationships>");
    files["[Content_Types].xml"] = files["[Content_Types].xml"].replace('<Default Extension="xml"', '<Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Default Extension="xml"');
  }
  TH = null; IMGS = [];
  return zip(files);
}
