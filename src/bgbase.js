// Fan foni: public/bg/<fan>.jpg (Workers Assets). Bosh, bo'lim va yakuniy slaydlarda ishlatiladi.
import { BG_LIST, BG_FREE, BG_COLOR } from "./bglist.js";

export const FANLAR = ["tarix", "tarix-jahon", "ona-tili", "adabiyot", "chet-tili", "matematika", "fizika", "kimyo", "biologiya", "geografiya", "informatika", "huquq", "iqtisodiyot", "texnologiya", "musiqa", "san-at", "jismoniy-tarbiya", "astronomiya", "tarbiya", "umumiy"];
export const NEAR = { "tarix": ["tarix-jahon"], "tarix-jahon": ["tarix"], "adabiyot": ["ona-tili"], "ona-tili": ["adabiyot"], "astronomiya": ["fizika"], "fizika": ["astronomiya"], "geografiya": ["biologiya"], "biologiya": ["kimyo"], "kimyo": ["biologiya"], "texnologiya": ["informatika"], "iqtisodiyot": ["huquq"] };
// AI "fan" bermasa — sarlavhadan taxmin
const GUESS = [
  ["tarix-jahon", /jahon tarix|qadimgi dunyo|rim |yunon|misr|o'rta asrlar yevropa|world history/i],
  ["tarix", /tarix|temur|somoniy|xonlig|sulola|davlati|amir |sohibqiron|history/i],
  ["adabiyot", /adabiyot|she'r|doston|navoiy|g'azal|roman|hikoya|literature/i],
  ["ona-tili", /ona tili|grammatika|so'z turkum|fe'l|ot so'z|imlo|punktuatsiya|gap bo'lak/i],
  ["chet-tili", /ingliz|english|rus tili|nemis|fransuz|grammar/i],
  ["matematika", /matematika|algebra|geometri|tenglama|funksiya|kasr|son |math/i],
  ["fizika", /fizika|kuch |energiya|elektr|optika|mexanika|physics/i],
  ["kimyo", /kimyo|kislota|element|reaksiya|molekula|chemistry/i],
  ["biologiya", /biologiya|hujayra|o'simlik|hayvon|organizm|biology/i],
  ["geografiya", /geografiya|iqlim|materik|okean|daryo|tog'|aholi|geography/i],
  ["informatika", /informatika|kompyuter|dastur|algoritm|internet|computer/i],
  ["huquq", /huquq|qonun|konstitutsiya|davlat va huquq|law/i],
  ["iqtisodiyot", /iqtisod|bozor|moliya|soliq|biznes|economy/i],
  ["astronomiya", /astronomiya|koinot|sayyora|yulduz|quyosh tizimi/i],
  ["tarbiya", /tarbiya|odob|axloq|oila|mehr/i],
];

export function pickFan(data) {
  let f = String(data.fan || "").toLowerCase().replace(/[‘’'`]/g, "").replace(/\s+/g, "-").replace("sanat", "san-at");
  if (!FANLAR.includes(f)) f = (GUESS.find(([, re]) => re.test(`${data.title} ${data.subtitle || ""}`)) || [])[0] || "umumiy";
  return f;
}

export async function loadBg(env, data, exclude = null) {
  if (!env?.ASSETS || !BG_LIST.length) return null;
  const f = pickFan(data);
  // Har fanda bir nechta variant bo'lishi mumkin: tarix.jpg, tarix-2.jpg, tarix-3.jpg — tasodifiy tanlanadi
  const variants = b => BG_LIST.filter(n => new RegExp(`^${b}(-\\d+)?$`).test(n));
  const base = [f, ...(NEAR[f] || []), "umumiy"].find(n => variants(n).length);
  if (!base) return null;
  const all = variants(base), vs = all.length > 1 && exclude ? all.filter(n => n !== exclude) : all, name = vs[Math.floor(Math.random() * vs.length)];
  try {
    const r = await env.ASSETS.fetch(new Request(`https://assets.local/bg/${name}.jpg`));
    if (!r.ok) return null;
    return { bytes: new Uint8Array(await r.arrayBuffer()), ext: "jpeg", w: 1920, h: 1080, src: "bg", dark: base === "astronomiya", name, free: BG_FREE?.[name] || 0.55, color: BG_COLOR?.[name] };
  } catch (e) { console.log("bg", e?.message); return null; }
}
