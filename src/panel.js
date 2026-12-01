// Admin uchun statistika paneli: bitta HTML fayl, grafiklar bilan (/panel buyrug'i)
import { KINDS } from "./db.js";

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

function days(n) {
  const out = [], now = Date.now() + 5 * 3600e3;
  for (let i = n - 1; i >= 0; i--) out.push(new Date(now - i * 86400e3).toISOString().slice(0, 10));
  return out;
}

// Ustunli grafik (bitta qator ma'lumot, vaqt bo'yicha) — SVG, hover tooltip bilan
function columns(id, series, unit) {
  const W = 760, H = 220, P = { l: 44, r: 8, t: 12, b: 26 };
  const max = Math.max(1, ...series.map(s => s.v));
  const step = (W - P.l - P.r) / series.length, bw = Math.max(3, step - 2);
  const nice = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.max(4, Math.ceil(max / nice) * nice, Math.ceil(max / 4) * 4 * (max < 20 ? 1 : 0)); // butun sonli bo'linmalar
  const y = v => P.t + (H - P.t - P.b) * (1 - v / top);
  let g = "";
  for (let k = 0; k <= 4; k++) {
    const v = top * k / 4, yy = y(v);
    g += `<line x1="${P.l}" x2="${W - P.r}" y1="${yy}" y2="${yy}" class="grid"/><text x="${P.l - 6}" y="${yy + 4}" class="ax" text-anchor="end">${fmt(v)}</text>`;
  }
  const bars = series.map((s, i) => {
    const x = P.l + i * step + 1, h = Math.max(0, y(0) - y(s.v)), yy = y(s.v);
    const r = Math.min(4, bw / 2, h);
    const path = h > 0 ? `M${x},${y(0)} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + bw - r} Q${x + bw},${yy} ${x + bw},${yy + r} V${y(0)} Z` : "";
    return `<g class="hit" data-tip="${esc(s.l)}: ${fmt(s.v)} ${unit}"><rect x="${x - 1}" y="${P.t}" width="${step}" height="${H - P.t - P.b}" fill="transparent"/>${path ? `<path d="${path}" class="bar"/>` : ""}</g>`;
  }).join("");
  const labels = series.map((s, i) => (i % 5 === 0 || i === series.length - 1)
    ? `<text x="${P.l + i * step + step / 2}" y="${H - 8}" class="ax" text-anchor="middle">${esc(s.l.slice(5))}</text>` : "").join("");
  return `<svg id="${id}" viewBox="0 0 ${W} ${H}" role="img">${g}<line x1="${P.l}" x2="${W - P.r}" y1="${y(0)}" y2="${y(0)}" class="base"/>${bars}${labels}</svg>`;
}

// Gorizontal ustunlar (kategoriyalar bo'yicha)
function hbars(rows, unit) {
  const max = Math.max(1, ...rows.map(r => r.v));
  return `<div class="hb">${rows.map(r => `<div class="hr" data-tip="${esc(r.l)}: ${fmt(r.v)} ${unit}"><span class="hl">${esc(r.l)}</span><span class="ht"><i style="width:${(r.v / max * 100).toFixed(1)}%"></i></span><span class="hv">${fmt(r.v)}</span></div>`).join("")}</div>`;
}

export async function statsPanel(env) {
  const q = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results;
  const one = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).first()) || {};
  const D = days(30), since = D[0], d7 = D[23];

  const t = await one(`SELECT
    (SELECT COUNT(*) FROM users) AS users,
    (SELECT COUNT(*) FROM users WHERE joined >= ?) AS new7,
    (SELECT COUNT(DISTINCT user_id) FROM logs WHERE ok = 1 AND created >= ?) AS active7,
    (SELECT COUNT(*) FROM logs WHERE ok = 1) AS works,
    (SELECT COUNT(*) FROM logs WHERE ok = 0 AND created >= ?) AS fails7,
    (SELECT COUNT(DISTINCT user_id) FROM payments) AS payers,
    (SELECT COALESCE(SUM(som), 0) FROM payments) AS som,
    (SELECT COALESCE(SUM(stars), 0) FROM payments) AS stars,
    (SELECT COUNT(*) FROM users WHERE ref_by IS NOT NULL) AS refs,
    (SELECT COUNT(*) FROM checks WHERE status = 'pending') AS checks`, d7, d7, d7);

  const byDay = async sql => { const m = Object.fromEntries((await q(sql, since)).map(r => [r.d, r.c])); return D.map(d => ({ l: d, v: m[d] || 0 })); };
  const newUsers = await byDay("SELECT substr(joined, 1, 10) AS d, COUNT(*) AS c FROM users WHERE joined >= ? GROUP BY d");
  const made = await byDay("SELECT substr(created, 1, 10) AS d, COUNT(*) AS c FROM logs WHERE ok = 1 AND created >= ? GROUP BY d");
  const revenue = await byDay("SELECT substr(created, 1, 10) AS d, SUM(som) AS c FROM payments WHERE created >= ? GROUP BY d");
  const kinds = (await q("SELECT COALESCE(kind, 'pres') AS k, COUNT(*) AS c, COALESCE(SUM(cost), 0) AS s FROM logs WHERE ok = 1 GROUP BY k ORDER BY c DESC"))
    .map(r => ({ l: `${KINDS[r.k]?.icon || "•"} ${KINDS[r.k]?.label || r.k}`, v: r.c, s: r.s }));
  const topics = await q("SELECT topic, COUNT(*) AS c FROM logs WHERE ok = 1 AND created >= ? GROUP BY lower(topic) ORDER BY c DESC LIMIT 10", since);
  const topUsers = await q("SELECT name, username, total, credits FROM users ORDER BY total DESC LIMIT 10");
  const errs = await q("SELECT created, kind, substr(topic, 1, 40) AS topic, substr(err, 1, 140) AS err FROM logs WHERE ok = 0 ORDER BY id DESC LIMIT 8");
  const conv = t.users ? Math.round(t.payers / t.users * 1000) / 10 : 0;
  const stamp = new Date(Date.now() + 5 * 3600e3).toISOString().replace("T", " ").slice(0, 16);

  const tile = (label, value, sub = "") => `<div class="tile"><div class="tl">${label}</div><div class="tv">${value}</div>${sub ? `<div class="ts">${sub}</div>` : ""}</div>`;
  const table = (head, rows) => `<table><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${head.length}" class="muted">Hali ma'lumot yo'q</td></tr>`}</tbody></table>`;

  return `<!DOCTYPE html><html lang="uz"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Statistika — Slayd yasovchi bot</title>
<style>
.viz-root{color-scheme:light;--surface-0:#f4f5f7;--surface-1:#ffffff;--text-primary:#191919;--text-secondary:#666666;--grid:#e6e6e6;--axis:#bdbdbd;--series-1:#257de0}
@media (prefers-color-scheme: dark){.viz-root{color-scheme:dark;--surface-0:#111111;--surface-1:#191919;--text-primary:#efefef;--text-secondary:#9c9c9c;--grid:#2c2c2c;--axis:#555555;--series-1:#338ced}}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Segoe UI',Tahoma,sans-serif}
.viz-root{background:var(--surface-0);color:var(--text-primary);min-height:100vh;padding:16px}
h1{font-size:1.4rem;margin-bottom:2px}.muted{color:var(--text-secondary)}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin:14px 0}
.tile{background:var(--surface-1);border-radius:12px;padding:12px 14px}
.tl{color:var(--text-secondary);font-size:.85rem}.tv{font-size:1.7rem;font-weight:700;margin-top:2px}.ts{color:var(--text-secondary);font-size:.8rem}
.card{background:var(--surface-1);border-radius:12px;padding:14px;margin-bottom:12px}
.card h2{font-size:1rem;margin-bottom:8px}
svg{width:100%;height:auto;display:block}
.grid{stroke:var(--grid);stroke-width:1}.base{stroke:var(--axis);stroke-width:1}
.ax{fill:var(--text-secondary);font-size:11px}
.bar{fill:var(--series-1)}.hit:hover .bar{opacity:.75}
.hb .hr{display:grid;grid-template-columns:170px 1fr 56px;gap:8px;align-items:center;margin:6px 0}
.hl{font-size:.9rem}.hv{text-align:right;font-variant-numeric:tabular-nums}
.ht{background:var(--grid);border-radius:4px;height:14px;overflow:hidden}.ht i{display:block;height:100%;background:var(--series-1);border-radius:0 4px 4px 0}
.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
table{width:100%;border-collapse:collapse;font-size:.9rem}th,td{text-align:left;padding:7px 6px;border-bottom:1px solid var(--grid)}th{color:var(--text-secondary);font-weight:600}
#tip{position:fixed;pointer-events:none;white-space:nowrap;background:var(--text-primary);color:var(--surface-1);padding:5px 9px;border-radius:6px;font-size:.85rem;display:none;z-index:9}
@media(max-width:760px){.two{grid-template-columns:1fr}.hb .hr{grid-template-columns:120px 1fr 44px}}
</style></head><body><div class="viz-root">
<h1>📊 Slayd yasovchi bot — statistika</h1><div class="muted">Holat: ${stamp} (Toshkent vaqti) · oxirgi 30 kun</div>
<div class="tiles">
${tile("Foydalanuvchilar", fmt(t.users), `oxirgi 7 kunda +${fmt(t.new7)}`)}
${tile("Faol (7 kun)", fmt(t.active7), "kamida 1 ta ish yasagan")}
${tile("Jami ishlar", fmt(t.works), `xatolar (7 kun): ${fmt(t.fails7)}`)}
${tile("Daromad", fmt(t.som) + " so'm", `+ ${fmt(t.stars)} ⭐`)}
${tile("To'lovchilar", fmt(t.payers), `konversiya: ${conv}%`)}
${tile("Taklif orqali", fmt(t.refs), "do'st havolasi bilan kelgan")}
${tile("Kutilayotgan cheklar", fmt(t.checks), "karta orqali to'lov")}
</div>
<div class="card"><h2>Yangi foydalanuvchilar — kunlik</h2>${columns("c1", newUsers, "ta")}</div>
<div class="card"><h2>Yaratilgan ishlar — kunlik</h2>${columns("c2", made, "ta")}</div>
<div class="card"><h2>Daromad (karta orqali) — kunlik, so'm</h2>${columns("c3", revenue, "so'm")}</div>
<div class="two">
<div class="card"><h2>Xizmatlar bo'yicha (jami ishlar)</h2>${kinds.length ? hbars(kinds, "ta") : '<div class="muted">Hali ma\'lumot yo\'q</div>'}</div>
<div class="card"><h2>Sarflangan kreditlar — xizmatlar bo'yicha</h2>${kinds.length ? hbars(kinds.map(k => ({ l: k.l, v: k.s })).sort((a, b) => b.v - a.v), "kredit") : '<div class="muted">Hali ma\'lumot yo\'q</div>'}</div>
</div>
<div class="two">
<div class="card"><h2>Mashhur mavzular (30 kun)</h2>${table(["Mavzu", "Soni"], topics.map(r => [esc(r.topic), r.c]))}</div>
<div class="card"><h2>Eng faol foydalanuvchilar</h2>${table(["Ism", "Ishlar", "Balans"], topUsers.map(r => [esc(r.name || "") + (r.username ? ` <span class="muted">@${esc(r.username)}</span>` : ""), r.total || 0, r.credits || 0]))}</div>
</div>
<div class="card"><h2>Oxirgi xatolar</h2>${table(["Vaqt", "Xizmat", "Mavzu", "Sabab"], errs.map(r => [esc(r.created), esc(KINDS[r.kind]?.label || r.kind || ""), esc(r.topic), esc(r.err || "—")]))}</div>
<div id="tip"></div>
</div>
<script>
const tip=document.getElementById('tip');
document.querySelectorAll('[data-tip]').forEach(el=>{
  el.addEventListener('mousemove',e=>{tip.textContent=el.dataset.tip;tip.style.display='block';const w=tip.offsetWidth;tip.style.left=(e.clientX+12+w>innerWidth?e.clientX-w-12:e.clientX+12)+'px';tip.style.top=(e.clientY-34)+'px'});
  el.addEventListener('mouseleave',()=>tip.style.display='none');
  el.addEventListener('touchstart',e=>{const t=e.touches[0];tip.textContent=el.dataset.tip;tip.style.display='block';tip.style.left=(t.clientX+12)+'px';tip.style.top=(t.clientY-40)+'px'},{passive:true});
});
</script></body></html>`;
}
