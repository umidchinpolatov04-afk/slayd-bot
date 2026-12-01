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
  return `<w:p><w:pPr><w:keepNext/><w:spacing w:before="120" w:after="40"/><w:jc w:val="center"/></w:pPr>${pic}</w:p>` +
    (bl.caption ? para(bl.caption, { align: "center", indent: false, i: true, sz: 22, color: "555555", after: 160 }) : "");
}

// blocks: [{t:"title"|"h1"|"h2"|"p"|"list"|"table"|"center"|"break"|"space"|"right", ...}]
function render(blocks) {
  return blocks.map(bl => {
    switch (bl.t) {
      case "h1": return para(bl.text, { align: "center", indent: false, b: true, caps: true, before: 0, after: 240, keepNext: true, pageBreakBefore: bl.newPage !== false, style: "Heading1" });
      case "h2": return para(bl.text, { align: "center", indent: false, b: true, before: 240, after: 120, keepNext: true, style: "Heading2" });
      case "h3": return TH
        ? para(bl.text, { align: "left", indent: false, b: true, sz: 28, color: TH.main, before: 200, after: 80, keepNext: true })
        : para(bl.text, { align: "left", indent: true, b: true, before: 120, after: 60, keepNext: true });
      case "center": return para(bl.text, { align: "center", indent: false, b: bl.b, sz: bl.sz, caps: bl.caps, color: bl.color, before: bl.before || 0, after: bl.after || 0 });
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
      case "text": return String(bl.text || "").split(/\n\s*\n|\n/).map(s => s.trim()).filter(Boolean)
        .map(s => /^[•\-–]\s+/.test(s) ? para("– " + s.replace(/^[•\-–]\s+/, ""), {}) : para(s, {})).join("");
      default: return para(bl.text || "", {});
    }
  }).join("");
}

const STYLES = HDR + `<w:styles ${W_NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="28"/><w:szCs w:val="28"/><w:lang w:val="uz-Latn-UZ"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
  `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
  `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>` +
  `<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>` +
  `<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/></w:style></w:styles>`;

const FOOTER = (mark = "") => HDR + `<w:ftr ${W_NS}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:jc w:val="center"/></w:pPr>${mark ? `<w:r><w:rPr><w:b/><w:color w:val="C62828"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${mark} · </w:t></w:r>` : ""}<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;

// Hujjat ranglari (o'qituvchi materiallari uchun). Akademik ishlar (kurs, mustaqil, referat) — klassik.
export const DOC_THEMES = [
  { main: "1F3A5F", accent: "C9A227", soft: "F1F4F8", line: "9DB2C9" },
  { main: "0F4C5C", accent: "F59E0B", soft: "EEF6F7", line: "94BFC6" },
  { main: "6B1D1D", accent: "D4A373", soft: "FBF4EC", line: "C9A98F" },
  { main: "1B4332", accent: "74C69D", soft: "EEF7F1", line: "9CC7AE" },
];

export async function buildDocx({ title, blocks, landscape = false, watermark = "", theme = null }) {
  TH = theme; IMGS = [];
  const pg = landscape ? `<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>` : `<w:pgSz w:w="11906" w:h="16838"/>`;
  const sect = `<w:sectPr><w:footerReference w:type="default" r:id="rId3"/>${pg}<w:pgMar w:top="1134" w:right="851" w:bottom="1134" w:left="1701" w:header="709" w:footer="567" w:gutter="0"/><w:titlePg/></w:sectPr>`;
  const files = {
    "[Content_Types].xml": HDR + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`,
    "_rels/.rels": HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${RT}/extended-properties" Target="docProps/app.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${RT}/settings" Target="settings.xml"/><Relationship Id="rId3" Type="${RT}/footer" Target="footer1.xml"/></Relationships>`,
    "word/document.xml": HDR + `<w:document ${W_NS} xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${render(blocks)}${sect}</w:body></w:document>`,
    "word/styles.xml": STYLES,
    "word/settings.xml": HDR + `<w:settings ${W_NS}><w:defaultTabStop w:val="709"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    "word/footer1.xml": FOOTER(watermark),
    "docProps/core.xml": HDR + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>Slayd Core</dc:creator></cp:coreProperties>`,
    "docProps/app.xml": HDR + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Slayd Core</Application></Properties>`,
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
