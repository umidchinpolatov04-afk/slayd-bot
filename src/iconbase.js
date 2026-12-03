// Maxsus 3D ikonkalar bazasi: PNG fayllar Workers Assets'da (public/icons).
// Prezentatsiyada ishlatilgan ikonkalargina yuklanadi va ICON3D/EMOJI3D xaritasiga qo'shiladi.
import { ICON3D, EMOJI3D } from "./icons3d.js";
import { CUSTOM_ICONS } from "./iconlist.js";

const CUSTOM = new Set(CUSTOM_ICONS);

function b64(buf) {
  const u = new Uint8Array(buf); let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}

function wanted(data) {
  const out = new Set();
  const walk = o => {
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) {
      if ((k === "icon" || k === "icons") && v) { for (const n of [].concat(v)) if (typeof n === "string" && CUSTOM.has(n)) out.add(n); }
      else walk(v);
    }
  };
  walk(data);
  return out;
}

export async function loadCustomIcons(env, data) {
  if (!env?.ASSETS) return 0;
  let n = 0;
  await Promise.all([...wanted(data)].map(async name => {
    const code = "c:" + name;
    if (!EMOJI3D[code]) {
      try {
        const r = await env.ASSETS.fetch(new Request(`https://assets.local/icons/${name}.png`));
        if (!r.ok) return;
        EMOJI3D[code] = b64(await r.arrayBuffer());
      } catch (e) { console.log("icon", name, e?.message); return; }
    }
    ICON3D[name] = code; n++;
  }));
  return n;
}
