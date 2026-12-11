// AI matnidagi begona alifbo harflari (arman, gruzin, ivrit, hind, xitoy...) — tasodifiy "glitch"lar
// Arman harflari lotin o'xshashiga almashtiriladi ("tաջik" → "tajik"), qolganlari olib tashlanadi
const ARM = { "ա": "a", "բ": "b", "գ": "g", "դ": "d", "ե": "e", "զ": "z", "է": "e", "ը": "", "թ": "t", "ժ": "j", "ի": "i", "լ": "l", "խ": "x", "ծ": "ts", "կ": "k", "հ": "h", "ձ": "dz", "ղ": "g'", "ճ": "ch", "մ": "m", "յ": "y", "ն": "n", "շ": "sh", "ո": "o", "չ": "ch", "պ": "p", "ջ": "j", "ռ": "r", "ս": "s", "վ": "v", "տ": "t", "ր": "r", "ց": "ts", "ւ": "u", "փ": "p", "ք": "q", "օ": "o", "ֆ": "f" };
const BAD = /[԰-֏֐-׿ऀ-෿฀-๿Ⴀ-ჿᲐ-Ჿ぀-ヿ㐀-鿿가-힯]/g;
export const cleanText = s => typeof s !== "string" || !BAD.test(s) ? s : (BAD.lastIndex = 0, s.replace(BAD, c => ARM[c.toLowerCase()] ?? "").replace(/ {2,}/g, " "));
export function cleanDeep(o, depth = 0) {
  if (depth > 8 || !o || typeof o !== "object" || o instanceof Uint8Array) return o;
  for (const k of Object.keys(o)) {
    if (k.startsWith("_")) continue; // rasm va ichki maydonlar
    const v = o[k];
    if (typeof v === "string") o[k] = cleanText(v); else if (v && typeof v === "object") cleanDeep(v, depth + 1);
  }
  return o;
}
