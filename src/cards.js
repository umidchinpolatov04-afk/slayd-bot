// Satori (Vercel) yordamida flex-maketli kartalar: HTML/CSS → SVG → PNG (resvg)
import satori, { init } from "./vendor/satori.mjs";
import LAYOUT_WASM from "./vendor/satori.wasm";
import F400 from "./fonts/nunito-400.ttf";
import F800 from "./fonts/nunito-800.ttf";
import { ICONS } from "./icons.js";
import { ICON3D, EMOJI3D } from "./icons3d.js";

let ready = null;
const fonts = () => [{ name: "Nunito", data: F400.buffer ? F400.buffer.slice(F400.byteOffset, F400.byteOffset + F400.byteLength) : F400, weight: 400, style: "normal" },
  { name: "Nunito", data: F800.buffer ? F800.buffer.slice(F800.byteOffset, F800.byteOffset + F800.byteLength) : F800, weight: 800, style: "normal" }];
// JSX o'rniga oddiy yordamchi: h("div", {style}, ...bolalar)
const h = (type, style = {}, ...children) => ({ type, props: { style: { display: type === "div" ? "flex" : undefined, ...style }, children: children.flat().filter(c => c !== null && c !== undefined && c !== false) } });
const img = (src, style) => ({ type: "img", props: { src, style, width: style.width, height: style.height } });
const hex = c => "#" + String(c || "333333").replace("#", "");
const b64 = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
const icon3dUri = name => ICON3D[name] && EMOJI3D[ICON3D[name]] ? `data:image/png;base64,${EMOJI3D[ICON3D[name]]}` : null;
const iconUri = (name, color) => "data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.sparkles}</svg>`);

async function render(node, w, h_) {
  ready ||= init(LAYOUT_WASM);
  await ready;
  const svg = await satori(node, { width: w, height: h_, fonts: fonts() });
  return { svg, w, h: h_ };
}

// Shaxs kartochkasi: portret, ism, yillar, kim bo'lgan, 3-4 ta fakt ikonka bilan, iqtibos
export async function personCardSvg(d, photo, colors) {
  try { return await personCard(d, photo, colors); } catch (e) { if (!photo) throw e; console.log("person photo", e?.message); return personCard(d, null, colors); }
}
async function personCard(d, photo, colors) {
  const c1 = hex(colors?.[0]), c2 = hex(colors?.[1]), W = 1600, H = 760;
  const facts = (d.facts || []).filter(f => f && (f.text || typeof f === "string")).slice(0, 4).map(f => typeof f === "string" ? { text: f } : f);
  const mime = photo?.bytes ? (photo.bytes[0] === 0x89 ? "png" : photo.bytes[0] === 0xff ? "jpeg" : null) : null;
  const pic = mime ? img(`data:image/${mime};base64,${b64(photo.bytes)}`, { width: 340, height: 340, borderRadius: 170, objectFit: "cover", border: `10px solid ${c1}` })
    : h("div", { width: 340, height: 340, borderRadius: 170, background: c2, alignItems: "center", justifyContent: "center", border: `10px solid ${c1}` }, img(iconUri("user", "#ffffff"), { width: 160, height: 160 }));
  const left = h("div", { flexDirection: "column", alignItems: "center", justifyContent: "center", width: 470, height: H - 20 - 60, padding: "30px 20px", background: c2, borderRadius: 36, color: "#fff" },
    pic,
    h("div", { fontSize: 46, fontWeight: 800, marginTop: 26, textAlign: "center", lineHeight: 1.1 }, String(d.name || d.title || "")),
    d.years ? h("div", { marginTop: 14, padding: "6px 22px", borderRadius: 30, background: c1, color: c2, fontSize: 28, fontWeight: 800 }, String(d.years)) : null,
    d.role ? h("div", { marginTop: 16, fontSize: 26, textAlign: "center", color: "#e8edf3", lineHeight: 1.3 }, String(d.role)) : null);
  const rows = facts.map((f, i) => h("div", { alignItems: "center", background: "#ffffff", borderRadius: 24, padding: "18px 26px", marginBottom: 16, border: `3px solid ${i % 2 ? "#e6ebf1" : "#f1e7c8"}` },
    (() => { const nm = ICONS[f.icon] || ICON3D[f.icon] ? f.icon : ["star", "bulb", "flag", "book"][i], d3 = icon3dUri(nm);
      return d3 ? h("div", { width: 84, height: 84, minWidth: 84, borderRadius: 42, background: i % 2 ? "#eef2f7" : "#fbf3dc", alignItems: "center", justifyContent: "center", marginRight: 22 }, img(d3, { width: 64, height: 64 }))
        : h("div", { width: 78, height: 78, minWidth: 78, borderRadius: 39, background: i % 2 ? c2 : c1, alignItems: "center", justifyContent: "center", marginRight: 24 }, img(iconUri(nm, "#ffffff"), { width: 44, height: 44 })); })(),
    h("div", { fontSize: facts.length > 3 ? 27 : 30, color: "#263238", lineHeight: 1.3, width: 1000 - 52 - 106 - 20 }, String(f.text || ""))));
  const quote = d.quote ? h("div", { marginTop: 4, padding: "16px 26px", borderLeft: `8px solid ${c1}`, background: "#fbf6e6", borderRadius: 16, fontSize: 27, fontStyle: "normal", color: "#37474f", fontWeight: 800 }, `«${String(d.quote).replace(/^[«"“]+|[»"”]+$/g, "")}»`) : null;
  const right = h("div", { flexDirection: "column", width: 1000, marginLeft: 36, justifyContent: "center" }, ...rows, quote);
  return render(h("div", { width: W, height: H, padding: 10, fontFamily: "Nunito" }, left, right), W, H);
}

// «Bilasizmi?» kartochkalari (Satori: matn avtomatik o'raladi, balandlik tenglashadi)
export async function factCardsSvg(items, colors) {
  const it = items.filter(x => x && (x.fact || x.text)).slice(0, 4), W = 1600;
  const pal = [hex(colors?.[0]), hex(colors?.[1]), "#43a047", "#8e24aa"];
  const sz = it.length > 3 ? 29 : 33, cw = (W - 6 - 28 * (it.length - 1)) / Math.max(1, it.length) - 60, cpl = Math.max(8, Math.floor(cw / (sz * 0.5)));
  const lines = Math.max(...it.map(x => Math.ceil(String(x.fact || x.text).length * 1.15 / cpl) + 1)), H = Math.round(66 + 92 + 60 + lines * sz * 1.4 + 60);
  return render(h("div", { width: W, height: H, fontFamily: "Nunito", alignItems: "flex-start", paddingTop: 66, paddingLeft: 3, paddingRight: 3 },
    ...it.map((x, i) => h("div", { flex: 1, height: H - 66 - 10 - 118 - 8, flexDirection: "column", alignItems: "center", background: "#ffffff", borderRadius: 34, border: `4px solid ${pal[i]}55`, marginLeft: i ? 28 : 0, padding: "92px 26px 26px", position: "relative" },
      (() => { const nm = ICONS[x.icon] || ICON3D[x.icon] ? x.icon : "bulb", d3 = icon3dUri(nm);
        return d3 ? h("div", { position: "absolute", top: -62, width: 124, height: 124, borderRadius: 62, background: "#ffffff", border: `6px solid ${pal[i]}`, alignItems: "center", justifyContent: "center" }, img(d3, { width: 84, height: 84 }))
          : h("div", { position: "absolute", top: -62, width: 124, height: 124, borderRadius: 62, background: pal[i], border: "8px solid #ffffff", alignItems: "center", justifyContent: "center" }, img(iconUri(nm, "#ffffff"), { width: 62, height: 62 })); })(),
      h("div", { fontSize: 26, fontWeight: 800, color: pal[i], marginBottom: 14, letterSpacing: 1 }, "BILASIZMI?"),
      h("div", { fontSize: sz, color: "#263238", lineHeight: 1.32, textAlign: "center" }, String(x.fact || x.text))))), W, H);
}
