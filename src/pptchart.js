// PowerPoint'ning o'z (tahrirlanadigan) diagrammalari: c:chartSpace XML + ichiga joylangan Excel jadval
import { esc, HDR, zip } from "./util.js";

const C_NS = `xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"`;
const fill = c => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`;
const txPr = (sz, color, b = 0) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}" b="${b}">${fill(color)}<a:latin typeface="Calibri"/></a:defRPr></a:pPr><a:endParaRPr lang="uz-Latn-UZ"/></a:p></c:txPr>`;
const strCache = arr => `<c:strCache><c:ptCount val="${arr.length}"/>${arr.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v)}</c:v></c:pt>`).join("")}</c:strCache>`;
const numCache = arr => `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${arr.length}"/>${arr.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join("")}</c:numCache>`;

// spec: { type: "col" | "bar" | "doughnut", name, labels[], values[], colors[], highlight (indeks), text, muted, grid, unit }
const COLS = "BCDEFGH";
const serXml = (spec, i, name, values, extra = "") => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:strRef><c:f>Sheet1!$${COLS[i]}$1</c:f>${strCache([name])}</c:strRef></c:tx>${extra}<c:cat><c:strRef><c:f>Sheet1!$A$2:$A$${spec.labels.length + 1}</c:f>${strCache(spec.labels)}</c:strRef></c:cat><c:val><c:numRef><c:f>Sheet1!$${COLS[i]}$2:$${COLS[i]}$${spec.labels.length + 1}</c:f>${numCache(values)}</c:numRef></c:val>`;
const noLine = `<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>`;
const axes = (spec, { delVal = false, grid = true, catBold = false } = {}) => `<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="12700">${fill(spec.grid)}</a:ln></c:spPr>${txPr(1400, spec.text, catBold ? 1 : 0)}<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
  `<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="${delVal ? 1 : 0}"/><c:axPos val="l"/>${grid ? `<c:majorGridlines><c:spPr><a:ln w="9525">${fill(spec.grid)}</a:ln></c:spPr></c:majorGridlines>` : ""}<c:numFmt formatCode="#,##0.##" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${txPr(1100, spec.muted)}<c:crossAx val="111"/><c:crosses val="autoZero"/><c:crossBetween val="${spec.type === "trend" ? "midCat" : "between"}"/></c:valAx>`;
const valLbls = (spec, color, pos = "t") => `<c:dLbls><c:numFmt formatCode="${spec.unit === "%" ? '0&quot;%&quot;' : "#,##0.##"}" sourceLinked="0"/>${noLine}${txPr(1400, color, 1)}<c:dLblPos val="${pos}"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`;

export function chartXml(spec) {
  const wrap = plot => HDR + `<c:chartSpace ${C_NS}><c:date1904 val="0"/><c:roundedCorners val="0"/><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/>${plot}${noLine}</c:plotArea>${spec.series ? `<c:legend><c:legendPos val="t"/><c:overlay val="0"/>${txPr(1400, spec.text)}</c:legend>` : ""}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>${noLine}${txPr(1400, spec.text)}<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>`;
  if (spec.type === "trend") { // maydon (shaffof) + silliq chiziq, nuqtalarda qiymatlar
    const c = spec.colors[0];
    const area = `<c:areaChart><c:grouping val="standard"/><c:varyColors val="0"/>${serXml(spec, 0, spec.name || "Qiymat", spec.values, `<c:spPr><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:srgbClr val="${c}"><a:alpha val="38000"/></a:srgbClr></a:gs><a:gs pos="100000"><a:srgbClr val="${c}"><a:alpha val="4000"/></a:srgbClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill><a:ln><a:noFill/></a:ln></c:spPr>`)}</c:ser><c:axId val="111"/><c:axId val="222"/></c:areaChart>`;
    const line = `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${serXml(spec, 0, spec.name || "Qiymat", spec.values, `<c:spPr><a:ln w="38100" cap="rnd">${fill(c)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="9"/><c:spPr>${fill("FFFFFF")}<a:ln w="28575">${fill(c)}</a:ln></c:spPr></c:marker>${valLbls(spec, spec.colors[1] || spec.text)}`)}<c:smooth val="1"/></c:ser><c:marker val="1"/><c:axId val="111"/><c:axId val="222"/></c:lineChart>`;
    return wrap(area + line + axes(spec, { grid: true }));
  }
  if (spec.type === "cols2") { // ikki va undan ko'p qatorli ustunlar
    const sers = spec.series.map((sr, i) => serXml(spec, i, sr.name, sr.values, `<c:spPr>${fill(sr.color)}</c:spPr><c:invertIfNegative val="0"/>${valLbls(spec, spec.text, "outEnd")}`) + "</c:ser>").join("");
    return wrap(`<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${sers}<c:gapWidth val="80"/><c:overlap val="-10"/><c:axId val="111"/><c:axId val="222"/></c:barChart>` + axes(spec, { delVal: true, grid: false, catBold: true }));
  }
  const n = spec.labels.length, last = n + 1, cols = spec.colors;
  const tx = `<c:tx><c:strRef><c:f>Sheet1!$B$1</c:f>${strCache([spec.name || "Qiymat"])}</c:strRef></c:tx>`;
  const cat = `<c:cat><c:strRef><c:f>Sheet1!$A$2:$A$${last}</c:f>${strCache(spec.labels)}</c:strRef></c:cat>`;
  const val = `<c:val><c:numRef><c:f>Sheet1!$B$2:$B$${last}</c:f>${numCache(spec.values)}</c:numRef></c:val>`;
  const fmt = spec.unit === "%" ? `<c:numFmt formatCode="0&quot;%&quot;" sourceLinked="0"/>` : `<c:numFmt formatCode="#,##0.##" sourceLinked="0"/>`;
  let plot;
  if (spec.type === "doughnut") {
    const dpts = spec.labels.map((_, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr>${fill(cols[i % cols.length])}<a:ln w="38100">${fill(spec.bg || "FFFFFF")}</a:ln></c:spPr></c:dPt>`).join("");
    const dl = `<c:dLbls><c:numFmt formatCode="0%" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txPr(1600, "FFFFFF", 1)}<c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="0"/></c:dLbls>`;
    plot = `<c:doughnutChart><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/>${tx}${dpts}${spec.nolabels ? "" : dl}${cat}${val}</c:ser><c:firstSliceAng val="0"/><c:holeSize val="${spec.hole || 58}"/></c:doughnutChart>`;
  } else {
    const hor = spec.type === "bar";
    const dpts = spec.values.map((_, i) => `<c:dPt><c:idx val="${i}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr>${fill(i === spec.highlight ? cols[1] : cols[0])}</c:spPr></c:dPt>`).join("");
    const dl = `<c:dLbls>${fmt}<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txPr(1800, spec.text, 1)}<c:dLblPos val="outEnd"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`;
    const ax = `<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="${hor ? "maxMin" : "minMax"}"/></c:scaling><c:delete val="0"/><c:axPos val="${hor ? "l" : "b"}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="19050">${fill(spec.muted)}</a:ln></c:spPr>${txPr(n > 5 ? 1400 : 1600, spec.text, hor ? 1 : 0)}<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
      `<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="${hor ? 1 : 0}"/><c:axPos val="${hor ? "b" : "l"}"/>${hor ? "" : `<c:majorGridlines><c:spPr><a:ln w="9525">${fill(spec.grid)}</a:ln></c:spPr></c:majorGridlines>`}${fmt}<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${txPr(1200, spec.muted)}<c:crossAx val="111"/><c:crosses val="${hor ? "autoZero" : "autoZero"}"/><c:crossBetween val="between"/></c:valAx>`;
    plot = `<c:barChart><c:barDir val="${hor ? "bar" : "col"}"/><c:grouping val="clustered"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/>${tx}<c:spPr>${fill(cols[0])}</c:spPr><c:invertIfNegative val="0"/>${dpts}${dl}${cat}${val}</c:ser><c:gapWidth val="${hor ? 45 : 70}"/><c:axId val="111"/><c:axId val="222"/></c:barChart>${ax}`;
  }
  return HDR + `<c:chartSpace ${C_NS}><c:date1904 val="0"/><c:roundedCorners val="0"/><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/>${plot}<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txPr(1400, spec.text)}<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>`;
}

// Diagramma ma'lumotlari — PowerPoint'da "Ma'lumotlarni tahrirlash" bosilganda ochiladigan Excel fayl
export async function chartXlsx(spec) {
  const cell = (r, c, v) => typeof v === "number" ? `<c r="${c}${r}"><v>${v}</v></c>` : `<c r="${c}${r}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`;
  const ser = spec.series || [{ name: spec.name || "Qiymat", values: spec.values }];
  const rows = [`<row r="1">${cell(1, "A", " ")}${ser.map((x, j) => cell(1, COLS[j], x.name || "Qiymat")).join("")}</row>`, ...spec.labels.map((l, i) => `<row r="${i + 2}">${cell(i + 2, "A", String(l))}${ser.map((x, j) => cell(i + 2, COLS[j], x.values[i])).join("")}</row>`)];
  const R = `xmlns="http://schemas.openxmlformats.org/package/2006/relationships"`, RT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  return zip({
    "[Content_Types].xml": HDR + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    "_rels/.rels": HDR + `<Relationships ${R}><Relationship Id="rId1" Type="${RT}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": HDR + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${RT}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": HDR + `<Relationships ${R}><Relationship Id="rId1" Type="${RT}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    "xl/worksheets/sheet1.xml": HDR + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.join("")}</sheetData></worksheet>`,
  });
}
