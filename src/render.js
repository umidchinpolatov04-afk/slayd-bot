// SVG → PNG (resvg-wasm, Nunito shrifti). Dars ishlanmasi rasmli kartalari uchun.
import { initWasm, Resvg } from "./vendor/resvg.mjs";
import WASM from "./vendor/resvg.wasm";
import F400 from "./fonts/nunito-400.ttf";
import F800 from "./fonts/nunito-800.ttf";

let ready = null, fonts = null;
export async function svgPng(svg, width = 1200, bg = "#ffffff") {
  if (!ready) ready = initWasm(WASM);
  await ready;
  fonts ||= [new Uint8Array(F400), new Uint8Array(F800)];
  const r = new Resvg(svg, { fitTo: { mode: "width", value: width }, font: { fontBuffers: fonts, defaultFontFamily: "Nunito", loadSystemFonts: false }, background: bg });
  const img = r.render(), png = img.asPng(), out = { bytes: png, w: img.width, h: img.height, ext: "png" };
  img.free?.(); r.free?.();
  return out;
}
// Xatoga chidamli: rasm chizilmasa — null (hujjat baribir yasaladi)
export async function safePng(make, width) { try { const { svg } = make(); return await svgPng(svg, width); } catch (e) { console.log("svgPng", e?.message); return null; } }
