// EdCore — Matematik o'yinlar (savol to'plamisiz, bepul):
//   /matematika                 — tanlash sahifasi
//   /matematika/mental          — Mental arifmetika (flesh va misollar)
//   /matematika/oyin?g=arqon&ops=+-&lvl=1 — Arqon tortish, Poyga, Sirli quti, Omad charxi, X va O — misollar bilan
import { page, esc } from "./library.js";
import { GAMES, buildGame } from "./game.js";
import { withKit } from "./games/kit.js";
import MENTAL from "./games/mental.html";

export const MATH_GAMES = ["arqon", "poyga", "sirli", "charx", "xo"];
const OPS = { "+": "➕ Qo'shish", "-": "➖ Ayirish", "*": "✖ Ko'paytirish", "/": "➗ Bo'lish" };
const LVL = { 1: "1 xonali sonlar", 2: "2 xonali sonlar", 3: "3 xonali sonlar" };
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Bitta misol va 3 ta ishonarli xato javob
function example(op, L) {
  const rng = L === 1 ? [1, 9] : L === 2 ? [10, 99] : [100, 999];
  let x, y, ans, t;
  if (op === "+") { x = R(...rng); y = R(...rng); ans = x + y; t = `${x} + ${y}`; }
  else if (op === "-") { x = R(...rng); y = R(...rng); if (y > x) [x, y] = [y, x]; ans = x - y; t = `${x} − ${y}`; }
  else if (op === "*") { x = L === 1 ? R(2, 9) : R(11, 99); y = L === 3 ? R(11, 99) : R(2, 9); ans = x * y; t = `${x} × ${y}`; }
  else { y = L === 3 ? R(11, 49) : R(2, 9); ans = L === 1 ? R(2, 9) : R(11, 99); x = y * ans; t = `${x} ÷ ${y}`; }
  const wrong = new Set(), cand = [ans + 1, ans - 1, ans + 10, ans - 10, ans + 2, ans - 2, ans + (op === "*" ? y : 5), ans - (op === "*" ? y : 5)];
  for (const c of shuffle(cand)) { if (c >= 0 && c !== ans) wrong.add(c); if (wrong.size === 3) break; }
  while (wrong.size < 3) { const c = ans + R(3, 20); if (c !== ans) wrong.add(c); }
  const options = shuffle([ans, ...wrong]).map(String);
  return { q: `${t} = ?`, options, answer: options.indexOf(String(ans)), note: `${t} = ${ans}` };
}
export function mathData(ops, L, n = 30) {
  const list = ops.length ? ops : ["+"], seen = new Set(), questions = [];
  for (let k = 0; questions.length < n && k < n * 5; k++) { const e = example(list[k % list.length], L); if (!seen.has(e.q)) { seen.add(e.q); questions.push(e); } }
  return { title: "Matematika", subtitle: `${list.map(o => OPS[o]).join(", ")} · ${LVL[L]}`, questions };
}

const parseOps = s => [...new Set(String(s || "+").split("").filter(c => OPS[c]))];

export async function handleMath(request, env, url, me) {
  const p = url.pathname.replace(/\/+$/, "") || "/";
  const htmlRes = h => new Response(h, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
  if (p === "/matematika/mental") {
    const h = MENTAL.replace("__DATA__", "{}").replace("__TITLE__", "Mental arifmetika").replace("__SUB__", "Xayolda hisoblash mashqi");
    return htmlRes(withKit(h, "mental", url.origin));
  }
  if (p === "/matematika/oyin") {
    const g = MATH_GAMES.includes(url.searchParams.get("g")) ? url.searchParams.get("g") : "arqon";
    const L = Math.min(3, Math.max(1, Number(url.searchParams.get("lvl")) || 1));
    const { html } = buildGame(g, mathData(parseOps(url.searchParams.get("ops")), L), { teams: 2, imgBase: url.origin });
    return htmlRes(html);
  }
  if (p !== "/matematika") return null;
  const CSS = `<style>.mz{display:grid;gap:16px}.mz .bx{background:#fff;border:1px solid var(--line);border-radius:22px;padding:20px}.mz h2{margin:0 0 6px;font-size:22px;text-align:left}
.mz .mt{display:flex;gap:16px;align-items:center;flex-wrap:wrap}.mz .mt .ic{font-size:54px;width:84px;height:84px;border-radius:22px;background:linear-gradient(135deg,#eef2ff,#fff3e0);display:grid;place-items:center;flex:none}
.ch{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 12px}.ch label{cursor:pointer}.ch input{display:none}.ch span{display:inline-block;padding:9px 14px;border-radius:30px;border:2px solid var(--line);background:#f6f8fc;font-weight:800;font-size:14.5px}
.ch input:checked+span{border-color:var(--acc);background:#eef2ff;color:var(--acc)}.gg{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:8px 0 14px}
.gg label{cursor:pointer}.gg input{display:none}.gg span{display:flex;flex-direction:column;align-items:center;gap:4px;padding:14px 8px;border-radius:16px;border:2px solid var(--line);background:#fff;font-weight:800;text-align:center}.gg span i{font-style:normal;font-size:34px}
.gg input:checked+span{border-color:var(--acc);background:#eef2ff;box-shadow:0 8px 18px -12px rgba(58,91,255,.6)}.lb{font-weight:800;font-size:14px;color:#3b4766}</style>`;
  const body = `${CSS}<h1>🧮 Matematik o'yinlar</h1><p class="mut">Savol yozish shart emas — misollar o'zi tuziladi. Elektron doskada yoki telefonda, bepul.</p>
<div class="mz">
<div class="bx mt"><img src="/art/games/card-mental.webp" alt="" style="width:110px;height:110px;border-radius:22px;object-fit:cover;flex:none"><div style="flex:1;min-width:220px"><h2>Mental arifmetika</h2><p class="mut" style="margin:0 0 10px">Sonlar ekranda birin-ketin chaqnaydi yoki misol chiqadi — o'quvchilar xayolda hisoblaydi. Amal, sonlar xonasi, tezlik va raundlarni o'yin ichida tanlaysiz.</p>
<a class="btn" href="/matematika/mental" target="_blank" rel="noopener">▶ O'ynash</a></div></div>
<form class="bx" action="/matematika/oyin" target="_blank" onsubmit="this.ops.value=[...this.querySelectorAll('[name=op]:checked')].map(x=>x.value).join('')||'+'">
<h2>🏁 Misollar bilan jamoaviy o'yin</h2><p class="mut" style="margin:0 0 6px">Ikki jamoa misollar yechib bellashadi: to'g'ri javob — arqon tortiladi, karvon yuradi, quti ochiladi.</p>
<div class="lb">O'yin:</div><div class="gg">${MATH_GAMES.map((g, i) => `<label><input type="radio" name="g" value="${g}"${i ? "" : " checked"}><span><i>${GAMES[g].icon}</i>${esc(GAMES[g].label)}</span></label>`).join("")}</div>
<div class="lb">Amallar:</div><div class="ch">${Object.entries(OPS).map(([k, l], i) => `<label><input type="checkbox" name="op" value="${k}"${i < 2 ? " checked" : ""}><span>${l}</span></label>`).join("")}</div>
<div class="lb">Sonlar:</div><div class="ch">${Object.entries(LVL).map(([k, l]) => `<label><input type="radio" name="lvl" value="${k}"${k === "1" ? " checked" : ""}><span>${l}</span></label>`).join("")}</div>
<input type="hidden" name="ops" value="+-"><button class="btn">▶ O'yinni boshlash</button></form>
</div>`;
  return page("Matematik o'yinlar", body, { me, user: !!me, canonical: "/matematika", desc: "Matematik sinf o'yinlari: mental arifmetika, misollar bilan arqon tortish, poyga va boshqalar — bepul, savol to'plamisiz." });
}
