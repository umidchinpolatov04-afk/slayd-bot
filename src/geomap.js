// Haqiqiy geografik xarita: Natural Earth (davlatlar, ko'llar, daryolar) + d3-geo
import { geoMercator, geoPath, geoGraticule10, feature } from "./vendor/geo.mjs";
import WORLD from "./vendor/countries-50m.json";
import WATER from "./vendor/water-50m.json";
import { pinLayer, icon, wrap } from "./visuals.js";

let COUNTRIES = null;
const countries = () => (COUNTRIES ||= feature(WORLD, WORLD.objects.countries).features);
// d3 tashqi halqani soat yo'nalishida kutadi — aks holda butun sharni bo'yab yuboradi
const WCACHE = new WeakMap();
const ringsToFeature = (rings, q) => { if (WCACHE.has(rings)) return WCACHE.get(rings);
  const c = []; let a = 0; for (let i = 0; i < rings.length; i += 2) c.push([rings[i] * q, rings[i + 1] * q]); c.push(c[0]);
  for (let i = 0; i < c.length - 1; i++) a += c[i][0] * c[i + 1][1] - c[i + 1][0] * c[i][1]; if (a > 0) c.reverse();
  const f = { type: "Feature", geometry: { type: "Polygon", coordinates: [c] } }; WCACHE.set(rings, f); return f; };
const hexIn = c => "#" + String(c || "333333").replace("#", "");
const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const num = v => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
export const hasGeo = points => (points || []).filter(p => num(p.lat) !== null && num(p.lon) !== null && Math.abs(num(p.lat)) <= 85 && Math.abs(num(p.lon)) <= 180).length >= 2;

// points [{name, lat, lon, note}], routes [[i,j]], highlight — hozirgi davlatlar (inglizcha nomi), area [[lon,lat]...] — tarixiy hudud
export function geoMapSvg({ points, routes, highlight, area, areaName }, colors) {
  const Wd = 1600, H = 760, c1 = hexIn(colors?.[0] || "#1e88e5"), c2 = hexIn(colors?.[1] || "#e53935");
  const pts = points.slice(0, 10).filter(p => num(p.lat) !== null && num(p.lon) !== null).map(p => ({ ...p, lat: num(p.lat), lon: num(p.lon) }));
  const ar = (Array.isArray(area) ? area : []).map(a => [num(a?.[0]), num(a?.[1])]).filter(a => a[0] !== null && a[1] !== null && Math.abs(a[1]) <= 85);
  const all = [...pts.map(p => [p.lon, p.lat]), ...ar];
  let x0 = Math.min(...all.map(a => a[0])), x1 = Math.max(...all.map(a => a[0])), y0 = Math.min(...all.map(a => a[1])), y1 = Math.max(...all.map(a => a[1]));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, ext = Math.max(x1 - x0, (y1 - y0) * 1.6, 10) * 1.35;
  x0 = cx - ext / 2; x1 = cx + ext / 2; y0 = Math.max(-80, cy - ext / 3.2); y1 = Math.min(82, cy + ext / 3.2);
  const frame = { type: "MultiPoint", coordinates: [[x0, y0], [x1, y1], [x0, y1], [x1, y0]] };
  const pr = geoMercator().fitExtent([[40, 40], [Wd - 40, H - 40]], frame), path = geoPath(pr);
  const hl = new Set((highlight || []).map(x => String(x).toLowerCase()));
  let s = `<rect width="${Wd}" height="${H}" fill="#cfe3ef"/><g>`;
  s += `<path d="${path(geoGraticule10())}" fill="none" stroke="#b9d3e3" stroke-width="1.4"/>`;
  const inView = f => { const b = path.bounds(f); return b[1][0] > -50 && b[0][0] < Wd + 50 && b[1][1] > -50 && b[0][1] < H + 50; };
  for (const f of countries()) { if (!inView(f)) continue; const on = hl.has(String(f.properties?.name || "").toLowerCase());
    s += `<path d="${path(f)}" fill="${on ? "#f3dca3" : "#f4efe3"}" stroke="#c4b79c" stroke-width="1.3" stroke-linejoin="round"/>`; }
  for (const r of WATER.lakes) { const f = ringsToFeature(r, WATER.q); if (inView(f)) s += `<path d="${path(f)}" fill="#cfe3ef" stroke="#a9c8dc" stroke-width="1"/>`; }
  for (const r of WATER.rivers) { const f = ringsToFeature(r, WATER.q); if (inView(f)) s += `<path d="${path(f)}" fill="#8fbcd9" stroke="#8fbcd9" stroke-width="1.6"/>`; }
  if (ar.length >= 3) { const d = "M" + ar.map(a => pr(a).map(v => v.toFixed(1)).join(",")).join("L") + "Z";
    s += `<path d="${d}" fill="${c2}" fill-opacity="0.16" stroke="${c2}" stroke-width="4" stroke-dasharray="14 8" stroke-linejoin="round"/>`;
 }
  const P = pts.map(p => { const [X, Y] = pr([p.lon, p.lat]); return { ...p, X: Math.round(X), Y: Math.round(Y) }; });
  s += pinLayer(P, routes, Wd, H, c1, c2) + "</g>";
  if (ar.length >= 3 && areaName) { const nm = wrap(areaName, 420, 24, true, 1)[0], lw = Math.max(200, nm.length * 14 + 110);
    s += `<rect x="24" y="${H - 84}" width="${lw}" height="60" rx="14" fill="#ffffff" fill-opacity="0.94" stroke="#9fbfd2" stroke-width="2"/><rect x="42" y="${H - 68}" width="44" height="28" rx="5" fill="${c2}" fill-opacity="0.2" stroke="${c2}" stroke-width="3" stroke-dasharray="8 5"/><text x="100" y="${H - 45}" font-family="Nunito" font-size="24" font-weight="800" fill="#263238">${esc(nm)}</text>`; }
  s += `<rect x="1.5" y="1.5" width="${Wd - 3}" height="${H - 3}" fill="none" stroke="#9fbfd2" stroke-width="3"/>` + icon("compass", Wd - 110, 30, 70, "#5f7f93", 1.6);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${Wd}" height="${H}" viewBox="0 0 ${Wd} ${H}">${s}</svg>`, w: Wd, h: H };
}
