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

function table(rows, { widths, header = true, center = false } = {}) {
  const cols = Math.max(...rows.map(r => r.length));
  const total = 9354; // matn kengligi (twips)
  const ws = widths && widths.length === cols ? widths.map(w => Math.round(total * w)) : Array(cols).fill(Math.round(total / cols));
  const border = `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join("")}</w:tblBorders>`;
  const grid = `<w:tblGrid>${ws.map(w => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>`;
  const trs = rows.map((r, ri) => `<w:tr>${ri === 0 && header ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}` +
    Array.from({ length: cols }, (_, ci) => {
      const cell = r[ci] ?? "";
      const shade = ri === 0 && header ? '<w:shd w:val="clear" w:color="auto" w:fill="E7E6E6"/>' : "";
      const ps = String(cell).split(/\n+/).map(line => para(line, { align: (ri === 0 && header) || center ? "center" : "left", indent: false, b: ri === 0 && header, sz: 24, line: 276 })).join("");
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

// blocks: [{t:"title"|"h1"|"h2"|"p"|"list"|"table"|"center"|"break"|"space"|"right", ...}]
function render(blocks) {
  return blocks.map(bl => {
    switch (bl.t) {
      case "h1": return para(bl.text, { align: "center", indent: false, b: true, caps: true, before: 0, after: 240, keepNext: true, pageBreakBefore: bl.newPage !== false, style: "Heading1" });
      case "h2": return para(bl.text, { align: "center", indent: false, b: true, before: 240, after: 120, keepNext: true, style: "Heading2" });
      case "h3": return para(bl.text, { align: "left", indent: true, b: true, before: 120, after: 60, keepNext: true });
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

export async function buildDocx({ title, blocks, landscape = false, watermark = "" }) {
  const pg = landscape ? `<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>` : `<w:pgSz w:w="11906" w:h="16838"/>`;
  const sect = `<w:sectPr><w:footerReference w:type="default" r:id="rId3"/>${pg}<w:pgMar w:top="1134" w:right="851" w:bottom="1134" w:left="1701" w:header="709" w:footer="567" w:gutter="0"/><w:titlePg/></w:sectPr>`;
  const files = {
    "[Content_Types].xml": HDR + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`,
    "_rels/.rels": HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${RT}/extended-properties" Target="docProps/app.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": HDR + `<Relationships ${REL_NS}><Relationship Id="rId1" Type="${RT}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${RT}/settings" Target="settings.xml"/><Relationship Id="rId3" Type="${RT}/footer" Target="footer1.xml"/></Relationships>`,
    "word/document.xml": HDR + `<w:document ${W_NS}><w:body>${render(blocks)}${sect}</w:body></w:document>`,
    "word/styles.xml": STYLES,
    "word/settings.xml": HDR + `<w:settings ${W_NS}><w:defaultTabStop w:val="709"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    "word/footer1.xml": FOOTER(watermark),
    "docProps/core.xml": HDR + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>Slayd yasovchi bot</dc:creator></cp:coreProperties>`,
    "docProps/app.xml": HDR + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Slayd yasovchi bot</Application></Properties>`,
  };
  return zip(files);
}
