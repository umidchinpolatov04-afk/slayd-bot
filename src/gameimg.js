// O'yinlarga bazadagi rasmlar: tarixiy shaxs portretlari va kesilgan obyektlar (public/obj/*.png).
// Rasm manzili to'liq (https://.../obj/<id>.png) — o'yin alohida HTML fayl bo'lsa ham internet bo'lsa ko'rinadi;
// rasm yuklanmasa, o'yin avvalgidek emoji / belgi bilan ishlaydi.
import { OBJECTS } from "./objects.js";
import { pickFan, NEAR } from "./bgbase.js";

const norm = x => String(x || "").toLowerCase().replace(/[ʻʼ’‘`']/g, "'");
const SUF = "(?=$|[^a-z']|(lar|lari|ning|ni|ga|da|dan|i|si|s|es)(?![a-z']))";
const esc = k => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hit = (t, keys) => Math.max(0, ...keys.map(k => new RegExp(`(^|[^a-z'])${esc(k)}${k.length < 6 ? SUF : ""}`).test(t) ? k.length : 0));

// list ichidan matnga eng mos (eng uzun kalit) obyekt; min — kalitning eng kam uzunligi (tasodifiy moslikdan saqlanish)
function best(list, text, used, min = 4) {
  const t = norm(text); let b = null, bs = 0;
  for (const o of list) { if (used.has(o.id)) continue; const v = hit(t, o.keys); if (v > bs) { bs = v; b = o; } }
  return bs >= min ? b : null;
}

// 3D modellar (.glb, Tripo AI) — public/obj/<id>.glb qo'yilib, id shu ro'yxatga yozilsa, rasm o'rnida aylanadigan 3D chiqadi
export const GLB3D = new Set([]);
export function attachGameImages(gameId, data, { base, topic = "" } = {}) {
  if (!base) return data;
  const fan = pickFan({ title: topic }), fanOk = f => !f || fan === "umumiy" || f === fan || (NEAR[fan] || []).includes(f) || (NEAR[f] || []).includes(fan);
  const persons = OBJECTS.filter(o => o.person), objs = OBJECTS.filter(o => !o.person && fanOk(o.fan)), all = [...persons, ...objs];
  const used = new Set(), url = o => `${base}/obj/${o.id}.${GLB3D.has(o.id) ? "glb" : "png"}`;
  const put = (x, list, text, min) => { const o = best(list, text, used, min); if (o) { used.add(o.id); x.img = url(o); } };
  if (gameId === "kimmen") (data.persons || []).forEach(p => put(p, persons, p.name, 3));            // «Kim men?» — portret
  if (gameId === "muzey") (data.items || []).forEach(x => put(x, all, x.name, 4));                    // muzey eksponati — obyekt rasmi
  if (gameId === "kartochka") (data.cards || []).forEach(x => put(x, all, x.front, 5));               // kartochka old tomoni
  if (gameId === "xronologiya") (data.events || []).forEach(x => put(x, all, x.text, 5));            // tarix tasmasi voqeasi
  if (gameId === "moslash") (data.pairs || []).forEach(x => put(x, all, x.a, 5));                     // juftliklar: chap tomon
  if (gameId === "arqon") data.art = `${base}/art/arqon`;                                              // 3D qahramon rasmlari (bo'lsa)
  return data;
}
