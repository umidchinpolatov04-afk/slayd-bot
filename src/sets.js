// ======================================================================
//  EdCore — Savol to'plamlari (bitta to'plam → ko'p o'yin + chop etiladigan varaqlar)
//  /toplamlar            — kutubxona (sinf, fan, qidiruv, ko'p o'ynalganlar)
//  /toplam/yangi         — yangi to'plam (AI tuzadi yoki o'zim yozaman)
//  /toplam/:id           — to'plam sahifasi: o'yinlar, varaqlar, baho va izohlar
//  /toplam/:id/tahrir    — muharrir (faqat egasi)
//  /toplam/:id/oyin/:g   — tanlangan o'yinda o'ynash
//  /toplam/:id/chop/:t   — chop etish / PDF (test, kalit, kartochka, moslash, anagram, so'z qidirish, kod-kalit)
// ======================================================================
import { page, esc, avHtml, hubTabs } from "./library.js";
import { sessionFrom } from "./site.js";
import { GAMES, buildGame } from "./game.js";
import { llmJson } from "./ai.js";
import { planCovers, costOf, spend, ensureSchema } from "./db.js";
import { nowLocal } from "./util.js";
import { topicSource, topicLabel } from "./darslik.js";

export const FANLAR = ["O'zbekiston tarixi", "Jahon tarixi", "Ona tili", "Adabiyot", "Matematika", "Fizika", "Kimyo", "Biologiya", "Geografiya", "Ingliz tili", "Rus tili", "Informatika", "Huquq", "Tarbiya", "Boshlang'ich ta'lim", "Boshqa"];
export const SINFLAR = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "Oliy"];
const sinfL = s => s ? (s === "Oliy" ? "Oliy ta'lim" : `${s}-sinf`) : "";
const S = v => String(v ?? "").replace(/\s+/g, " ").trim();
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8" } });
const redirect = (url, to) => Response.redirect(`${url.origin}${to}`, 303);

export async function ensureSets(env) {
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS qsets (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, title TEXT, topic TEXT, sinf TEXT, fan TEXT, type TEXT DEFAULT 'test', items TEXT, vis TEXT DEFAULT 'private', plays INTEGER DEFAULT 0, rsum INTEGER DEFAULT 0, rn INTEGER DEFAULT 0, src_id INTEGER, ai INTEGER DEFAULT 0, created TEXT, updated TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS qset_reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, set_id INTEGER, user_id INTEGER, rating INTEGER, text TEXT, created TEXT, UNIQUE(set_id, user_id))"),
  ]);
}

// ---------------- Savollarni normallashtirish ----------------
function cleanItems(type, items) {
  if (type === "juftlik") return (items || []).map(p => ({ a: S(p?.a).slice(0, 120), b: S(p?.b).slice(0, 300) })).filter(p => p.a && p.b).slice(0, 60);
  return (items || []).map(q => {
    const options = (Array.isArray(q?.options) ? q.options : []).map(o => S(o).slice(0, 160)).filter(Boolean).slice(0, 4);
    return { q: S(q?.q).slice(0, 400), options, answer: Math.min(Math.max(Number(q?.answer) || 0, 0), Math.max(options.length - 1, 0)), note: S(q?.note).slice(0, 300), key: S(q?.key).replace(/\s+/g, "").slice(0, 16) };
  }).filter(q => q.q && q.options.length >= 2).slice(0, 60);
}
const shuffle = (a, seed = 7) => { const r = [...a]; let s = seed; for (let i = r.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor(s / 233280 * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
// Har qanday to'plamdan: test savollari, juftliklar va bir so'zli javoblar
function mcqOf(set) {
  if (set.type !== "juftlik") return set.items.filter(q => q.options.length >= 2);
  const P = set.items; if (P.length < 4) return [];
  return P.map((p, i) => { const others = shuffle(P.filter((_, j) => j !== i), i + 3).slice(0, 3).map(x => x.a); const opts = shuffle([p.a, ...others], i + 11);
    return { q: p.b, options: opts, answer: opts.indexOf(p.a), note: "" }; });
}
const pairsOf = set => set.type === "juftlik" ? set.items : set.items.map(q => ({ a: q.options[q.answer], b: q.q }));
const oneWord = w => /^[\p{L}ʻʼ'‘’-]{3,14}$/u.test(w) ? w.replace(/[ʻʼ'‘’-]/g, "") : "";
function wordsOf(set) {
  const seen = new Set(), out = [];
  for (const p of pairsOf(set)) {
    const q = set.type === "juftlik" ? null : set.items.find(x => x.q === p.b);
    const w = oneWord(q?.key || "") || oneWord(S(p.a));
    if (w && w.length >= 3 && !seen.has(w.toUpperCase())) { seen.add(w.toUpperCase()); out.push({ word: w, clue: p.b }); }
  }
  return out;
}

// To'plam → o'yin ma'lumoti (mos kelmasa null)
function toGame(set, gid) {
  const Q = mcqOf(set), P = pairsOf(set), W = wordsOf(set), base = { title: set.title, subtitle: [sinfL(set.sinf), set.fan].filter(Boolean).join(" · ") || set.title };
  const asOld = q => ({ q: q.q, correct: q.options[q.answer], wrong: q.options.filter((_, i) => i !== q.answer).concat(["—", "—", "—"]).slice(0, 3), note: q.note });
  let d = null;
  if (["arqon", "sirli", "charx", "poyga", "xo", "test"].includes(gid)) d = { questions: Q };
  else if (gid === "kim") { const k = Q.filter(q => q.options.length === 4).map(asOld), t = Math.ceil(k.length / 3); d = { easy: k.slice(0, t), medium: k.slice(t, 2 * t), hard: k.slice(2 * t) }; }
  else if (gid === "bellashuv") { const k = Math.min(6, Math.max(3, Math.ceil(Q.length / 5))), sz = Math.min(5, Math.floor(Q.length / k)), cats = [];
    for (let c = 0; c < k && sz >= 3; c++) cats.push({ name: `${c + 1}-bo'lim`, questions: Q.slice(c * sz, c * sz + sz).map((q, j) => ({ v: (j + 1) * 100, q: q.q, a: q.options[q.answer] })) }); d = { categories: cats }; }
  else if (gid === "togri") d = { items: Q.map((q, i) => { const wrong = q.options.find((_, j) => j !== q.answer); const t = i % 2 === 0 || !wrong; return { s: `${q.q.replace(/\?$/, "")} — ${t ? q.options[q.answer] : wrong}`, t, note: t ? q.note : `To'g'ri javob: ${q.options[q.answer]}` }; }) };
  else if (gid === "kartochka") d = { cards: P.map(p => ({ front: p.a, back: p.b })) };
  else if (gid === "moslash") d = { pairs: P.filter(p => p.a.length <= 60 && p.b.length <= 160).slice(0, 12) };
  else if (["krossvord", "yashirin", "plitka"].includes(gid)) d = { words: W.map(w => ({ ...w, hints: [], note: "" })) };
  else if (gid === "mojiza") d = { rounds: W.slice(0, 8).map(w => ({ ...w, note: "" })) };
  if (!d) return null;
  try { GAMES[gid].check(d); return { ...base, ...d }; } catch { return null; }
}
export const SET_GAMES = ["test", "arqon", "sirli", "charx", "poyga", "kim", "bellashuv", "xo", "togri", "kartochka", "moslash", "krossvord", "yashirin", "plitka", "mojiza"];
const PLAYERS = { test: "1–4 jamoa", arqon: "2 jamoa", sirli: "Jamoa", charx: "Butun sinf", poyga: "Jamoa", kim: "1–40", bellashuv: "2–4 jamoa", xo: "2 jamoa", togri: "Butun sinf", kartochka: "Yakka", moslash: "Jamoa", krossvord: "Butun sinf", yashirin: "Jamoa", plitka: "Jamoa", mojiza: "1–3 o'yinchi" };
const gameCard = (sid, gid, on) => `<a class="gc${on ? "" : " off"}" ${on ? `href="/toplam/${sid}/oyin/${gid}" target="_blank" rel="noopener"` : ""}><span class="gi"><img src="/art/games/card-${gid}.webp" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:'${GAMES[gid].icon}'}))"></span><b>${esc(GAMES[gid].label.replace(/\?$/, ""))}</b><small>${on ? `👥 ${PLAYERS[gid] || ""}` : "Bu to'plamga mos emas"}</small></a>`;

// ---------------- Chop etiladigan varaqlar ----------------
// [kalit, belgi, nom, guruh, tavsif]
const PRINTS = [
  ["test", "📝", "Test varag'i", "nazorat", "Savollar va A–D variantlar"], ["variant", "🅰️", "Test: 2 variant", "nazorat", "A va B variant — ko'chirishga yo'l qo'ymaydi"],
  ["blank", "⭕", "Javoblar blanki", "nazorat", "O'quvchi doirachani bo'yaydi, tez tekshiriladi"], ["kalit", "🔑", "Javoblar kaliti", "nazorat", "O'qituvchi uchun: harflar va izohlar"],
  ["qisqa", "✍️", "Ochiq savollar", "nazorat", "Variantsiz, javob uchun chiziqlar"], ["togri", "✅", "To'g'ri / Noto'g'ri", "nazorat", "Tasdiqlar: T yoki N belgilanadi"],
  ["exit", "🎟", "Chiqish chiptasi", "nazorat", "Dars oxirida 3 savollik kichik varaqcha (4 tadan)"],
  ["krossvord", "🧩", "Krossvord", "oyin", "Haqiqiy kesishuvchi krossvord va ishoralar"], ["soz", "🔍", "So'z qidirish", "oyin", "Harflar to'ridan javoblarni topish"],
  ["anagram", "🔀", "Anagram", "oyin", "Harflari aralashgan so'zlar"], ["kod", "🔢", "Kod kaliti", "oyin", "Raqamlarni harfga aylantirib javobni ochish"],
  ["bingo", "🎱", "Bingo kartalari", "oyin", "Har o'quvchiga boshqa karta, o'qituvchi savol o'qiydi"],
  ["kartochka", "🃏", "Kartochkalar", "kesib", "Old tomoni — savol, orqasi — javob"], ["domino", "🁫", "Domino", "kesib", "Javob — savol zanjiri, butun sinf bilan"],
  ["moslash", "🔗", "Moslashtirish", "kesib", "Ikki ustunni bog'lash"], ["lugat", "📖", "Tushunchalar lug'ati", "takror", "Atama va izohlar jadvali"],
];
const PGROUPS = [["nazorat", "📋 Test va nazorat"], ["oyin", "🎲 O'yinli varaqlar"], ["kesib", "✂️ Qirqib ishlatiladigan"], ["takror", "📚 Takrorlash"]];
const L4 = "ABCD";
function crossword(words) {
  const W = words.map(w => ({ ...w, w: w.word.toUpperCase() })).filter(w => w.w.length >= 3 && w.w.length <= 14).sort((a, b) => b.w.length - a.w.length).slice(0, 14);
  if (W.length < 3) return null;
  const g = new Map(), key = (r, c) => r + "," + c, placed = [];
  const can = (w, r, c, d) => { let hit = 0;
    for (let i = 0; i < w.length; i++) { const rr = r + (d ? i : 0), cc = c + (d ? 0 : i), x = g.get(key(rr, cc));
      if (x && x !== w[i]) return -1; if (x) hit++;
      else { const n1 = d ? key(rr, cc - 1) : key(rr - 1, cc), n2 = d ? key(rr, cc + 1) : key(rr + 1, cc); if (g.has(n1) || g.has(n2)) return -1; } }
    const b4 = d ? key(r - 1, c) : key(r, c - 1), af = d ? key(r + w.length, c) : key(r, c + w.length); if (g.has(b4) || g.has(af)) return -1; return hit; };
  const put = (o, r, c, d) => { for (let i = 0; i < o.w.length; i++) g.set(key(r + (d ? i : 0), c + (d ? 0 : i)), o.w[i]); placed.push({ ...o, r, c, d }); };
  put(W[0], 0, 0, 0);
  for (const o of W.slice(1)) { let best = null;
    for (const p of placed) for (let i = 0; i < p.w.length; i++) for (let j = 0; j < o.w.length; j++) if (p.w[i] === o.w[j]) {
      const d = p.d ? 0 : 1, r = p.d ? p.r + i : p.r - j, c = p.d ? p.c - j : p.c + i, h = can(o.w, r, c, d); if (h > 0 && (!best || h > best.h)) best = { r, c, d, h }; }
    if (best) put(o, best.r, best.c, best.d); }
  if (placed.length < 3) return null;
  const rs = [...g.keys()].map(k => +k.split(",")[0]), cs = [...g.keys()].map(k => +k.split(",")[1]), r0 = Math.min(...rs), c0 = Math.min(...cs);
  const R = Math.max(...rs) - r0 + 1, C = Math.max(...cs) - c0 + 1;
  const starts = [...new Set(placed.map(p => key(p.r, p.c)))].sort((a, b) => { const [ar, ac] = a.split(",").map(Number), [br, bc] = b.split(",").map(Number); return ar - br || ac - bc; });
  const num = Object.fromEntries(starts.map((k, i) => [k, i + 1]));
  return { R, C, cell: (r, c) => g.get(key(r + r0, c + c0)) || "", numAt: (r, c) => num[key(r + r0, c + c0)] || "", across: placed.filter(p => !p.d).map(p => ({ n: num[key(p.r, p.c)], ...p })).sort((a, b) => a.n - b.n), down: placed.filter(p => p.d).map(p => ({ n: num[key(p.r, p.c)], ...p })).sort((a, b) => a.n - b.n) };
}
function printable(set, t, opt = {}) {
  const Q = mcqOf(set), P = pairsOf(set), W = wordsOf(set);
  const sub = esc([sinfL(set.sinf), set.fan].filter(Boolean).join(" · "));
  const head = (extra = "") => `<div class="ph"><b>${esc(set.title)}${extra}</b><span>${sub}</span>${opt.noname ? "" : `<div class="nm">F.I.Sh: ______________________ &nbsp; Sinf: ______ &nbsp; Sana: ________</div>`}</div>`;
  const key = s => `<div class="key">🔑 ${s}</div>`;
  const testBody = (qs, seed, title = "") => { const items = seed ? shuffle(qs, seed).map((q, i) => { const o = shuffle(q.options.map((x, j) => ({ x, ok: j === q.answer })), seed + i); return { q: q.q, options: o.map(y => y.x), answer: o.findIndex(y => y.ok) }; }) : qs;
    return { html: head(title) + `<ol class="tq">${items.map(q => `<li><b>${esc(q.q)}</b><div class="op">${q.options.map((o, i) => `<span class="${i === q.answer ? "ok" : ""}">${L4[i]}) ${esc(o)}</span>`).join("")}</div></li>`).join("")}</ol>`, keys: items.map((q, i) => `${i + 1}-${L4[q.answer]}`).join(", ") }; };
  let body = "", title = PRINTS.find(p => p[0] === t)?.[2] || "Varaq", hasAns = false;
  if (t === "test") { const r = testBody(Q, 0); body = r.html; hasAns = true; }
  else if (t === "variant") { const a = testBody(Q, 17, " — A variant"), bb = testBody(Q, 53, " — B variant"); body = a.html + `<div class="pb"></div>` + bb.html + `<div class="pb"></div><div class="ph"><b>🔑 Kalitlar</b></div><p><b>A:</b> ${a.keys}</p><p><b>B:</b> ${bb.keys}</p>`; hasAns = true; }
  else if (t === "blank") body = head(" — javoblar blanki") + `<p>Har bir savol uchun to'g'ri javob doirachasini to'liq bo'yang.</p><div class="bk">${Q.map((q, i) => `<div><b>${i + 1}</b>${q.options.map((_, j) => `<span class="${j === q.answer ? "ok" : ""}">${L4[j]}</span>`).join("")}</div>`).join("")}</div>`, hasAns = true;
  else if (t === "kalit") body = `<div class="ph"><b>🔑 Javoblar kaliti — ${esc(set.title)}</b><span>${sub}</span></div><table class="kt"><tr>${Q.map((q, i) => `<td><small>${i + 1}</small><b>${L4[q.answer]}</b></td>${(i + 1) % 10 === 0 ? "</tr><tr>" : ""}`).join("")}</tr></table><ol class="ka">${Q.map(q => `<li><b>${esc(q.options[q.answer])}</b>${q.note ? ` <i>— ${esc(q.note)}</i>` : ""}</li>`).join("")}</ol>`;
  else if (t === "qisqa") body = head() + `<p>Savollarga qisqa va aniq javob yozing.</p><ol class="qs">${P.map(p => `<li><b>${esc(p.b)}</b><div class="ln2"><span class="ans">${esc(p.a)}</span></div></li>`).join("")}</ol>`, hasAns = true;
  else if (t === "togri") { const st = Q.map((q, i) => { const w = q.options.find((_, j) => j !== q.answer), ok = i % 2 === 0 || !w; return { s: `${q.q.replace(/\?$/, "")} — ${ok ? q.options[q.answer] : w}`, ok }; });
    body = head() + `<p>Har bir tasdiq to'g'ri bo'lsa <b>T</b>, noto'g'ri bo'lsa <b>N</b> harfini aylantiring.</p><ol class="tf">${st.map(x => `<li><span>${esc(x.s)}</span><em class="${x.ok ? "ok" : ""}">T</em><em class="${x.ok ? "" : "ok"}">N</em></li>`).join("")}</ol>`; hasAns = true; }
  else if (t === "exit") { const groups = [0, 1, 2, 3].map(k => shuffle(Q, 31 + k).slice(0, 3));
    body = `<div class="ex">${groups.map((g, k) => `<div class="et"><b>🎟 Chiqish chiptasi ${k + 1}</b><small>${esc(set.title)}</small><div class="nm2">Ism: ________________</div><ol>${g.map(q => `<li>${esc(q.q)}<div class="op2">${q.options.map((o, i) => `<span class="${i === q.answer ? "ok" : ""}">${L4[i]}) ${esc(o)}</span>`).join("")}</div></li>`).join("")}</ol><div class="emo">Bugungi dars: 😀 🙂 😐 🙁</div></div>`).join("")}</div>`; hasAns = true; }
  else if (t === "krossvord") { const cw = crossword(W);
    if (cw) { const cell = Math.max(22, Math.min(36, Math.floor(680 / Math.max(cw.C, cw.R))));
      body = head() + `<table class="cw" style="--c:${cell}px">${Array.from({ length: cw.R }, (_, r) => `<tr>${Array.from({ length: cw.C }, (_, c) => { const ch = cw.cell(r, c); return ch ? `<td class="on">${cw.numAt(r, c) ? `<sup>${cw.numAt(r, c)}</sup>` : ""}<span class="ans">${ch}</span></td>` : "<td></td>"; }).join("")}</tr>`).join("")}</table>
<div class="cl2"><div><b>➡️ Gorizontal</b><ol>${cw.across.map(x => `<li value="${x.n}">${esc(x.clue)} <span class="mut2">(${x.w.length})</span></li>`).join("")}</ol></div><div><b>⬇️ Vertikal</b><ol>${cw.down.map(x => `<li value="${x.n}">${esc(x.clue)} <span class="mut2">(${x.w.length})</span></li>`).join("")}</ol></div></div>`; hasAns = true; } }
  else if (t === "soz") { const g = wordSearch(W.map(w => w.word.toUpperCase()).filter(w => w.length <= 12).slice(0, 12)); body = head() + `<p>Jadvaldan quyidagi savollarning javoblarini toping (gorizontal va vertikal).</p><table class="ws">${g.grid.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</table><ol class="cl">${W.filter(w => g.placed.includes(w.word.toUpperCase())).map(w => `<li>${esc(w.clue)} <span class="mut2">(${w.word.length} harf)</span></li>`).join("")}</ol>` + key(g.placed.join(", ")); }
  else if (t === "anagram") body = head() + `<p>Harflari aralashtirilgan so'zlarni to'g'ri yozing.</p><ol class="an">${W.map((w, i) => `<li><span class="sc">${esc(shuffle([...w.word.toUpperCase()], i + 2).join(" "))}</span> <small>(${esc(w.clue)})</small><div class="ln2"><span class="ans">${esc(w.word)}</span></div></li>`).join("")}</ol>`, hasAns = true;
  else if (t === "kod") { const AB = [..."ABDEFGHIJKLMNOPQRSTUVXYZ"]; const code = shuffle(AB.map((_, i) => i + 1), 9), map = Object.fromEntries(AB.map((c, i) => [c, code[i]]));
    const enc = w => [...w.toUpperCase()].map(c => map[c] ? `<span class="kc"><small>${map[c]}</small><i><span class="ans">${c}</span></i></span>` : `<span class="kc"><small>${c}</small><i>${c}</i></span>`).join("");
    body = head() + `<p>Kod jadvalidan foydalanib, har bir raqam o'rniga harfni yozing va javoblarni oching.</p><table class="kk"><tr>${AB.map(c => `<td><b>${c}</b><small>${map[c]}</small></td>`).join("")}</tr></table><ol class="kw">${W.slice(0, 10).map(w => `<li><div>${esc(w.clue)}</div><div class="kr">${enc(w.word)}</div></li>`).join("")}</ol>`; hasAns = true; }
  else if (t === "bingo") { const ans = [...new Set(P.map(p => p.a))]; if (ans.length >= 9) { const N = ans.length >= 16 ? 4 : 3;
    body = `<div class="bg">${Array.from({ length: 6 }, (_, k) => { const c = shuffle(ans, 70 + k * 7).slice(0, N * N); return `<div class="bc"><b>🎱 BINGO · ${k + 1}-karta</b><table style="--n:${N}">${Array.from({ length: N }, (_, r) => `<tr>${c.slice(r * N, r * N + N).map(x => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</table></div>`; }).join("")}</div>
<div class="pb"></div><div class="ph"><b>🎤 O'qituvchi uchun savollar</b><span>Savolni o'qing — javobi kartada bo'lgan o'quvchi uni belgilaydi. Qator to'lsa — BINGO!</span></div><ol class="ka">${shuffle(P, 5).map(p => `<li>${esc(p.b)} <i>— ${esc(p.a)}</i></li>`).join("")}</ol>`; } }
  else if (t === "domino") { const ps = P.slice(0, 20); if (ps.length >= 4) body = `<div class="ph"><b>🁫 Domino — ${esc(set.title)}</b><span>Kartalarni qirqing va o'quvchilarga tarqating. «Boshlash» kartasi egasi savolni o'qiydi, javobi bor o'quvchi o'z kartasini o'qib davom ettiradi.</span></div><div class="dm">${ps.map((p, i) => `<div class="dk"><div class="da"><small>Menda:</small>${i === 0 ? "<b>▶ BOSHLASH</b>" : esc(ps[i - 1].a)}</div><div class="dq"><small>Kimda:</small>${esc(p.b)}</div></div>`).join("")}<div class="dk"><div class="da"><small>Menda:</small>${esc(ps[ps.length - 1].a)}</div><div class="dq"><b>🏁 TAMOM</b></div></div></div>`; }
  else if (t === "kartochka") body = `<div class="ph"><b>🃏 ${esc(set.title)}</b><span>Qirqib, o'rtasidan buklab ishlating: bir tomoni — savol, ikkinchisi — javob</span></div><div class="cards">${P.map(p => `<div class="cd"><div>${esc(p.b)}</div><div class="bk2">${esc(p.a)}</div></div>`).join("")}</div>`;
  else if (t === "moslash") { const ps = P.slice(0, 15), r = shuffle(ps.map((p, i) => ({ ...p, i })), 5); body = head() + `<p>Chap ustundagi har bir tushunchani o'ng ustundagi mos javob harfi bilan bog'lang.</p><div class="ms"><ol>${ps.map((p, i) => `<li>${esc(p.b)} <span class="ln">____ <span class="ans">${"ABCDEFGHIJKLMNO"[r.findIndex(x => x.i === i)]}</span></span></li>`).join("")}</ol><ol type="A">${r.map(p => `<li>${esc(p.a)}</li>`).join("")}</ol></div>`; hasAns = true; }
  else if (t === "lugat") body = `<div class="ph"><b>📖 Tushunchalar lug'ati — ${esc(set.title)}</b><span>${sub}</span></div><table class="lg"><tr><th>№</th><th>Tushuncha</th><th>Izoh</th></tr>${P.map((p, i) => `<tr><td>${i + 1}</td><td><b>${esc(p.a)}</b></td><td>${esc(p.b)}</td></tr>`).join("")}</table>`;
  if (/<ol[^>]*><\/ol>/.test(body) || /<div class="(bk|cards|dm)"><\/div>/.test(body)) body = "";
  return `<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} — ${esc(set.title)}</title><style>
@page{size:A4;margin:13mm}body{font:13.5px/1.45 Arial,sans-serif;color:#111;max-width:780px;margin:0 auto;padding:14px}body.big{font-size:16px}body.sm{font-size:12px}
.bar{position:sticky;top:0;background:#fff;padding:10px 0;display:flex;gap:6px;flex-wrap:wrap;align-items:center;border-bottom:1px solid #ddd;margin-bottom:12px;z-index:5}.bar button,.bar a,.bar label{font:700 13.5px Arial;padding:9px 13px;border-radius:10px;border:0;background:#eef1f6;color:#111;text-decoration:none;cursor:pointer}.bar .pr{background:#3a5bff;color:#fff}.bar label input{margin-right:6px}
.ph{border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:12px}.ph b{display:block;font-size:1.3em}.ph span{color:#555}.nm{margin-top:8px}.pb{break-after:page;height:20px}
.tq li{margin-bottom:10px;break-inside:avoid}.op{display:grid;grid-template-columns:1fr 1fr;gap:2px 16px;margin-top:4px}
.ans{visibility:hidden}body.sa .ans{visibility:visible;color:#c62828;font-weight:700}body.sa .ok{color:#c62828;font-weight:700;text-decoration:underline}
.kt{border-collapse:collapse;margin-bottom:14px}.kt td{border:1px solid #333;width:48px;text-align:center;padding:4px}.kt small{display:block;color:#666}.ka li{margin-bottom:4px}.ka i{color:#555}
.bk{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 30px}.bk div{display:flex;gap:10px;align-items:center}.bk b{width:24px;text-align:right}.bk span{width:24px;height:24px;border:1.5px solid #333;border-radius:50%;display:grid;place-items:center;font-size:11px}body.sa .bk .ok{background:#c62828;color:#fff;text-decoration:none}
.qs li{margin-bottom:14px;break-inside:avoid}.ln2{border-bottom:1px solid #999;height:24px;margin-top:6px}
.tf li{display:flex;gap:10px;align-items:center;margin-bottom:8px;break-inside:avoid}.tf span{flex:1}.tf em{font-style:normal;font-weight:700;width:26px;height:26px;border:1.5px solid #333;border-radius:50%;display:grid;place-items:center;flex:none}body.sa .tf em.ok{background:#c62828;color:#fff;text-decoration:none}
.ex{display:grid;grid-template-columns:1fr 1fr;gap:0}.et{border:1px dashed #888;padding:12px;break-inside:avoid;font-size:.92em}.et b{display:block}.et small{color:#666}.nm2{margin:6px 0}.et ol{padding-left:18px;margin:6px 0}.op2{display:grid;grid-template-columns:1fr 1fr;color:#333}.emo{margin-top:6px;font-size:1.1em}
.cw{border-collapse:collapse;margin:8px auto}.cw td{width:var(--c);height:var(--c);padding:0;position:relative;text-align:center;font:700 calc(var(--c)*.5) Arial}.cw td.on{border:1.5px solid #111}.cw sup{position:absolute;left:2px;top:0;font-size:9px;font-weight:400}
.cl2{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:10px}.cl2 li{margin-bottom:4px}.mut2{color:#888}
.ws{border-collapse:collapse;margin:8px 0}.ws td{width:26px;height:26px;border:1px solid #bbb;text-align:center;font:700 14px monospace}
.an li{margin-bottom:12px}.sc{font:700 16px monospace;letter-spacing:2px}
.kk{border-collapse:collapse;margin:8px 0}.kk td{border:1px solid #999;text-align:center;padding:3px 5px}.kk small{display:block;color:#3a5bff;font-weight:700}
.kw li{margin-bottom:12px}.kr{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}.kc{display:inline-flex;flex-direction:column;align-items:center}.kc small{font-size:10px;color:#3a5bff}.kc i{width:22px;height:24px;border-bottom:1.5px solid #111;font-style:normal;text-align:center}
.bg{display:grid;grid-template-columns:1fr 1fr;gap:14px}.bc{border:2px solid #111;border-radius:10px;padding:8px;break-inside:avoid}.bc b{display:block;text-align:center;margin-bottom:6px}.bc table{width:100%;border-collapse:collapse;table-layout:fixed}.bc td{border:1px solid #444;height:56px;text-align:center;font-size:.85em;padding:3px;word-break:break-word}
.dm{display:grid;grid-template-columns:1fr 1fr;gap:0}.dk{display:grid;grid-template-columns:1fr 1.4fr;border:1px dashed #777;min-height:80px;break-inside:avoid}.dk div{padding:8px}.dk small{display:block;color:#888;font-size:.8em}.da{border-right:2px solid #111;font-weight:700;display:flex;flex-direction:column;justify-content:center}.dq{display:flex;flex-direction:column;justify-content:center}
.cards{display:grid;grid-template-columns:1fr 1fr;gap:0}.cd{border:1px dashed #888;display:grid;grid-template-rows:1fr 1fr;min-height:120px;break-inside:avoid}.cd div{padding:10px;display:flex;align-items:center;justify-content:center;text-align:center}.cd .bk2{border-top:1px dotted #bbb;font-weight:700;transform:rotate(180deg)}
.ms{display:grid;grid-template-columns:1.4fr 1fr;gap:20px}.ms li{margin-bottom:8px}.ln{color:#888}
.lg{width:100%;border-collapse:collapse}.lg th,.lg td{border:1px solid #999;padding:6px 8px;text-align:left;vertical-align:top}.lg th{background:#f1f3f8}
.key{margin-top:24px;padding-top:8px;border-top:1px dashed #aaa;font-size:11px;color:#666}
.wmk{position:fixed;bottom:4mm;left:0;right:0;text-align:center;font:700 9px Arial;color:#9aa3b8;letter-spacing:.5px}
@media print{.bar{display:none}body{padding:0}}@media(max-width:600px){.op,.op2,.ex,.bg,.dm,.cards,.cl2,.bk{grid-template-columns:1fr}}</style></head>
<body class="${opt.sa ? "sa" : ""}"><div class="bar"><button class="pr" onclick="print()">🖨 Chop etish / PDF</button>${hasAns ? `<label><input type="checkbox" ${opt.sa ? "checked" : ""} onchange="document.body.classList.toggle('sa',this.checked)">Javoblar bilan</label>` : ""}<button onclick="document.body.classList.remove('sm');document.body.classList.toggle('big')">A+</button><button onclick="document.body.classList.remove('big');document.body.classList.toggle('sm')">A−</button><a href="/toplam/${set.id}#chop">← Orqaga</a></div>
${body || `<p style="padding:20px;background:#fff7d6;border-radius:12px">Bu to'plamdan «${esc(title)}» tuzib bo'lmadi: ${["krossvord", "soz", "anagram", "kod"].includes(t) ? "javobi bitta so'zdan iborat savollar kam" : "savollar soni yetarli emas"}. To'plamga savol qo'shing.</p>`}<div class="wmk"><img src="/art/brand/logo.png" alt="Edcore" style="height:16px;vertical-align:middle"> <span>edcore.uz</span></div></body></html>`;
}
function wordSearch(words) {
  const N = Math.max(10, Math.min(14, Math.max(0, ...words.map(w => w.length)) + 2)), g = Array.from({ length: N }, () => Array(N).fill("")), placed = [];
  let s = 13; const rnd = n => { s = (s * 9301 + 49297) % 233280; return Math.floor(s / 233280 * n); };
  for (const w of words) for (let t = 0; t < 80; t++) {
    const dir = rnd(2), r = rnd(dir ? N - w.length + 1 : N), c = rnd(dir ? N : N - w.length + 1);
    if (r < 0 || c < 0) break;
    if ([...w].every((ch, i) => { const x = g[r + (dir ? i : 0)][c + (dir ? 0 : i)]; return !x || x === ch; })) { [...w].forEach((ch, i) => { g[r + (dir ? i : 0)][c + (dir ? 0 : i)] = ch; }); placed.push(w); break; }
  }
  const AB = "ABDEFGHIJKLMNOPQRSTUVXYZ";
  return { grid: g.map(r => r.map(x => x || AB[rnd(AB.length)])), placed };
}

// ---------------- AI bilan to'plam tuzish ----------------
async function aiItems(env, { topic, sinf, fan, type, n, src }) {
  const where = [sinf && sinfL(sinf), fan].filter(Boolean).join(", ");
  const base = src ? `\n\nMANBA — darslikdagi mavzu matni. Savollarni FAQAT shu matndagi faktlar asosida tuz, matnda yo'q narsani qo'shma:\n"""\n${String(src).slice(0, 30000)}\n"""` : "";
  const prompt = type === "juftlik"
    ? `Sen tajribali o'qituvchisan. "${topic}" mavzusi${where ? ` (${where})` : ""} bo'yicha ${n} ta "atama — ta'rif" juftligi tuz. "a" — atama, shaxs, sana yoki joy nomi (1-4 so'z), "b" — uning aniq, qisqa ta'rifi yoki izohi (6-20 so'z, atamaning o'zini takrorlamasdan). Faqat aniq va ishonchli faktlar, o'zbek tilida (lotin yozuvida).
JSON: {"title":"to'plam nomi (qisqa)","items":[{"a":"...","b":"..."}]}` + base
    : `Sen tajribali o'qituvchi va metodistsan. "${topic}" mavzusi${where ? ` (${where})` : ""} bo'yicha ${n} ta test savoli tuz. Savollar osonidan qiyiniga, mavzuning turli jihatlarini qamrasin, faqat aniq va ishonchli faktlar, o'zbek tilida (lotin yozuvida).
Har bir savol: "q" — savol (5-20 so'z); "options" — 4 ta qisqa variant (1-6 so'z), uzunligi va uslubi o'xshash; "answer" — to'g'ri variant indeksi 0-3 (har xil o'rinlarda); "note" — 1 gaplik izoh; "key" — javobni ifodalovchi BITTA so'z (3-12 harf, bo'sh joysiz; mos so'z bo'lmasa bo'sh qoldir).
JSON: {"title":"to'plam nomi (qisqa)","items":[{"q":"...","options":["...","...","...","..."],"answer":0,"note":"...","key":"..."}]}` + base;
  const d = await llmJson(env, { prompt, maxTokens: 12000 });
  const items = cleanItems(type, d?.items);
  if (items.length < Math.min(6, n)) throw new Error("EdCore yetarlicha savol tuza olmadi. Mavzuni aniqroq yozib, qayta urinib ko'ring.");
  return { title: S(d?.title).slice(0, 120), items };
}

// ---------------- Sahifalar ----------------
const CSS = `<style>
.tl-h{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.tl-h h1{margin:0}
.flt2{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.flt2 select,.flt2 input{padding:10px 12px;border:1.5px solid var(--line);border-radius:12px;font:inherit;background:#fff}.flt2 input{flex:1;min-width:180px}
.sg2{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}.sc2{background:#fff;border:1px solid var(--line);border-radius:20px;overflow:hidden;text-decoration:none;color:var(--ink);display:flex;flex-direction:column;transition:transform .2s,box-shadow .2s}
.sc2:hover{transform:translateY(-4px);box-shadow:0 22px 40px -28px rgba(20,33,61,.6)}.sc2 .cv{height:110px;display:grid;place-items:center;font-size:46px;position:relative}.sc2 .cv em{position:absolute;left:10px;top:10px;font-style:normal;font-size:12px;font-weight:800;background:#fff;border-radius:20px;padding:3px 9px}
.sc2 .bd2{padding:14px;display:flex;flex-direction:column;gap:6px;flex:1}.sc2 b{font:900 16.5px Nunito,sans-serif;line-height:1.25}.sc2 small{color:var(--mut)}.tags{display:flex;gap:5px;flex-wrap:wrap;margin-top:auto}.tags span{background:#f1f4fb;border-radius:20px;padding:3px 9px;font-size:12px;font-weight:700}
.sh2{display:grid;grid-template-columns:1.6fr 1fr;gap:18px;align-items:start}.sh2>*{min-width:0}.kvt div{display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px dashed var(--line)}.kvt div:last-child{border:0}
.gg{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.gc{background:#fff;border:1.5px solid var(--line);border-radius:18px;padding:10px;text-decoration:none;color:var(--ink);display:flex;flex-direction:column;gap:4px;text-align:center;transition:transform .2s}.gc:hover{transform:translateY(-4px);border-color:var(--acc)}
.gc .gi{height:96px;border-radius:14px;background:linear-gradient(135deg,#eef3ff,#f5ecff);display:grid;place-items:center;overflow:hidden}.gc .gi img{width:100%;height:100%;object-fit:cover}.gc .gi b{font-size:44px}.gc>b{font-size:13.5px;line-height:1.2}.gc small{color:var(--mut);font-size:12px}.gc.off{opacity:.45;pointer-events:none}
.prog{height:10px;border-radius:10px;background:#eef1fb;overflow:hidden;margin:8px 0}.prog i{display:block;height:100%;background:linear-gradient(90deg,#12b76a,#3ccf91)}
.pgh{margin:14px 0 8px;font:800 14px Inter,sans-serif;color:var(--mut)}.pl2{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.pl2 a{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px 12px;text-decoration:none;color:var(--ink);transition:border-color .2s,transform .2s}.pl2 a:hover{border-color:var(--acc);transform:translateY(-2px)}.pl2 span{font-size:24px;width:40px;height:40px;border-radius:12px;background:#f4f6ff;display:grid;place-items:center;flex:none}.pl2 b{display:block;font-size:14.5px}.pl2 small{color:var(--mut);font-size:12px;line-height:1.3}.pl2 em{margin-left:auto;font-style:normal;font-weight:800;color:var(--acc);font-size:12px}
.pl{display:grid;gap:8px}.pl a{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px 12px;text-decoration:none;color:var(--ink);font-weight:700}.pl a span{font-size:24px}.pl a em{margin-left:auto;font-style:normal;color:var(--acc)}
.rv2{border-top:1px dashed var(--line);padding:10px 0}.rv2 .st{color:#ffb800}.stars{display:flex;flex-direction:row-reverse;justify-content:flex-end;gap:4px}.stars input{display:none}.stars label{font-size:30px;color:#dfe3ec;cursor:pointer}.stars input:checked~label,.stars label:hover,.stars label:hover~label{color:#ffb800}
.fm2{display:grid;gap:12px}.fm2>*,.chs>*{min-width:0}.fm2 input:not([type=radio]),.fm2 select,.fm2 textarea{width:100%;box-sizing:border-box}.fm2 label{display:grid;gap:6px;font-weight:800}.fm2 input,.fm2 select,.fm2 textarea{padding:12px 14px;border:1.5px solid var(--line);border-radius:12px;font:inherit;font-weight:500;background:#fff}
.chs{display:grid;grid-template-columns:1fr 1fr;gap:10px}.fm2 .ch,.ch{border:2px solid var(--line);border-radius:16px;padding:12px;cursor:pointer;display:flex;gap:10px;align-items:flex-start;font-weight:500}.ch input{margin-top:4px}.ch b{display:block}.ch small{color:var(--mut)}.ch:has(input:checked){border-color:var(--acc);background:#f4f6ff}
.seg{display:flex;gap:6px}.seg label{flex:1}.seg input{display:none}.seg span{display:block;text-align:center;border:2px solid var(--line);border-radius:12px;padding:9px;font-weight:800;cursor:pointer}.seg input:checked+span{border-color:var(--acc);background:#f4f6ff;color:var(--acc)}
.qe{background:#fff;border:1px solid var(--line);border-radius:16px;padding:12px;display:grid;gap:8px;margin-bottom:10px}.qe .hd{display:flex;justify-content:space-between;align-items:center;font-weight:800}.qe textarea,.qe input[type=text]{width:100%;box-sizing:border-box;padding:9px 11px;border:1.5px solid var(--line);border-radius:10px;font:inherit}
.qe .o{display:flex;gap:8px;align-items:center}.qe .o input[type=radio]{width:20px;height:20px;flex:none}.rm{border:0;background:#fdecea;color:#c0392b;border-radius:10px;padding:5px 10px;font-weight:800;cursor:pointer}
.acts{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.btn.gry{background:#eef1f6;color:var(--ink);box-shadow:none}
@media(max-width:600px){.pl2{grid-template-columns:1fr}}@media(max-width:900px){.sh2{grid-template-columns:1fr}.chs{grid-template-columns:1fr}.gg{grid-template-columns:repeat(2,1fr)}}
</style>`;
const COVER = { "O'zbekiston tarixi": ["🏰", "#fff3d6"], "Jahon tarixi": ["🌍", "#e6f0ff"], "Ona tili": ["📖", "#e7f8ef"], "Adabiyot": ["✒️", "#f4ecff"], "Matematika": ["➗", "#eaf0ff"], "Fizika": ["⚛️", "#e6f6ff"], "Kimyo": ["🧪", "#ffeef5"], "Biologiya": ["🧬", "#e7f8ef"], "Geografiya": ["🗺", "#fff0e0"], "Ingliz tili": ["🇬🇧", "#eef1ff"], "Rus tili": ["🔤", "#fdeaea"], "Informatika": ["💻", "#e9f0ff"], "Huquq": ["⚖️", "#f1ebff"], "Tarbiya": ["🌱", "#e7f8ef"], "Boshlang'ich ta'lim": ["🎒", "#fff7d6"] };
const cover = f => COVER[f] || ["🧩", "#f1f4ff"];
const stars = (sum, n) => n ? `⭐ ${(sum / n).toFixed(1)} (${n})` : "";
const setCard = r => { const [ic, bg] = cover(r.fan), n = JSON.parse(r.items || "[]").length;
  return `<a class="sc2" href="/toplam/${r.id}"><span class="cv" style="background:${bg}"><em>${n} ${r.type === "juftlik" ? "juftlik" : "savol"}</em>${ic}</span><span class="bd2"><b>${esc(r.title)}</b><small>${esc([sinfL(r.sinf), r.fan].filter(Boolean).join(" · "))}</small><small>${avHtml(r, "xs")} ${esc(r.display_name || "Muallif")} · ▶️ ${r.plays || 0}${r.rn ? ` · ${stars(r.rsum, r.rn)}` : ""}</small></span></a>`; };

async function meOf(env, request) {
  const s = await sessionFrom(env, request);
  return s ? await env.DB.prepare("SELECT id, name, display_name, credits, plan, plan_until, plan_left, akey, avatar_v, bio FROM users WHERE id = ?").bind(s.id).first() : null;
}
const getSet = async (env, id) => { const r = await env.DB.prepare("SELECT s.*, u.display_name, u.akey, u.avatar_v, u.cred FROM qsets s LEFT JOIN users u ON u.id = s.user_id WHERE s.id = ?").bind(Number(id)).first(); if (r) r.items = JSON.parse(r.items || "[]"); return r; };
const okOrigin = (request, url) => { const o = request.headers.get("origin"); return !o || o === url.origin; };

export async function handleSets(request, env, url) {
  await ensureSchema(env); await ensureSets(env);
  const p = url.pathname, me = await meOf(env, request);

  // ---- Kutubxona ----
  if (p === "/toplamlar") {
    const q = S(url.searchParams.get("q")).slice(0, 60), sinf = url.searchParams.get("sinf") || "", fan = url.searchParams.get("fan") || "", sort = url.searchParams.get("s") === "new" ? "s.id DESC" : "s.plays DESC, s.id DESC";
    const where = ["s.vis = 'public'"], args = [];
    if (q) { where.push("(s.title LIKE ? OR s.topic LIKE ?)"); args.push(`%${q}%`, `%${q}%`); }
    if (SINFLAR.includes(sinf)) { where.push("s.sinf = ?"); args.push(sinf); }
    if (FANLAR.includes(fan)) { where.push("s.fan = ?"); args.push(fan); }
    const rows = (await env.DB.prepare(`SELECT s.id, s.title, s.sinf, s.fan, s.type, s.items, s.plays, s.rsum, s.rn, u.display_name, u.akey, u.avatar_v, u.cred FROM qsets s LEFT JOIN users u ON u.id = s.user_id WHERE ${where.join(" AND ")} ORDER BY ${sort} LIMIT 60`).bind(...args).all()).results || [];
    return page("Savol to'plamlari", `${CSS}${hubTabs("games", "/toplamlar")}<div class="tl-h"><div><h1>📚 Savol to'plamlari</h1><p class="mut" style="margin:6px 0 0">O'qituvchilar tuzgan to'plamlar — bittasini tanlang va ${SET_GAMES.length} xil o'yinda o'ynang yoki chop eting.</p></div><a class="btn" href="/toplam/yangi">➕ To'plam yaratish</a></div>
<form class="flt2"><input name="q" value="${esc(q)}" placeholder="🔍 Mavzu yoki to'plam nomi"><select name="sinf" onchange="this.form.submit()"><option value="">Barcha sinflar</option>${SINFLAR.map(s => `<option value="${s}"${s === sinf ? " selected" : ""}>${sinfL(s)}</option>`).join("")}</select>
<select name="fan" onchange="this.form.submit()"><option value="">Barcha fanlar</option>${FANLAR.map(f => `<option${f === fan ? " selected" : ""}>${esc(f)}</option>`).join("")}</select><select name="s" onchange="this.form.submit()"><option value="">🔥 Ko'p o'ynalganlar</option><option value="new"${sort.startsWith("s.id") ? " selected" : ""}>🆕 Yangilari</option></select><button class="btn">Qidirish</button></form>
${rows.length ? `<div class="sg2">${rows.map(setCard).join("")}</div>` : `<div class="empty"><img src="/art/site/owl.webp" alt="" style="height:110px;display:block;margin:0 auto 8px">Hozircha bu bo'limda to'plam yo'q. Birinchi bo'lib yarating!<br><a class="btn" style="margin-top:12px" href="/toplam/yangi">➕ To'plam yaratish</a></div>`}`,
      { me, user: !!me, desc: "O'qituvchilar uchun tayyor savol to'plamlari: sinf o'yinlari, test varaqlari, krossvord va kartochkalar. Sinf va fan bo'yicha qidiring.", canonical: "https://edcore.uz/toplamlar" });
  }

  // ---- Yangi to'plam ----
  if (p === "/toplam/yangi") {
    if (!me) return redirect(url, "/kirish?next=" + encodeURIComponent(url.pathname + url.search));
    let err = "";
    const MZOK = v => /^\d+(,\d+)*$/.test(String(v || ""));
    const mz = MZOK(url.searchParams.get("mavzu")) ? await topicSource(env, url.searchParams.get("mavzu")) : null;
    if (request.method === "POST" && okOrigin(request, url)) {
      const f = await request.formData(), mzt = MZOK(f.get("mavzu")) ? await topicSource(env, f.get("mavzu")) : null;
      const topic = S(f.get("topic")).slice(0, 200) || mzt?.title || "", sinf = SINFLAR.includes(f.get("sinf")) ? f.get("sinf") : (mzt && SINFLAR.includes(mzt.sinf) ? mzt.sinf : ""), fan = FANLAR.includes(f.get("fan")) ? f.get("fan") : (mzt && FANLAR.includes(mzt.fan) ? mzt.fan : "");
      const type = f.get("type") === "juftlik" ? "juftlik" : "test", mode = f.get("mode") === "self" ? "self" : "ai", n = [10, 15, 20].includes(Number(f.get("n"))) ? Number(f.get("n")) : 15;
      let title = S(f.get("title")).slice(0, 120);
      if (topic.length < 3) err = "Mavzuni yozing.";
      else {
        let items = [];
        if (mode === "ai") {
          const u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(me.id).first();
          if (!planCovers(u, "oyin") && Number(u?.credits || 0) < costOf(env, "oyin")) return redirect(url, "/kabinet?t=balans");
          try { const r = await aiItems(env, { topic, sinf, fan, type, n, src: mzt?.text }); items = r.items; title = title || r.title || topic; await spend(env, me.id, "oyin", `To'plam: ${topic}`, items.length, costOf(env, "oyin")); }
          catch (e) { err = String(e?.message || e).slice(0, 200) || "EdCore hozir javob bera olmadi, qayta urinib ko'ring."; }
        }
        if (!err) {
          const id = (await env.DB.prepare("INSERT INTO qsets (user_id, title, topic, sinf, fan, type, items, vis, ai, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, 'private', ?, ?, ?) RETURNING id")
            .bind(me.id, title || topic, topic, sinf, fan, type, JSON.stringify(items), mode === "ai" ? 1 : 0, nowLocal(), nowLocal()).first())?.id;
          return redirect(url, mode === "ai" ? `/toplam/${id}?yangi=1` : `/toplam/${id}/tahrir`);
        }
      }
    }
    return page("Yangi savol to'plami", `${CSS}<p><a href="/toplamlar" style="color:var(--acc);text-decoration:none;font-weight:700">← To'plamlar</a></p>
<div class="sh2"><form method="post" class="box fm2" onsubmit="this.querySelector('button').disabled=true;this.querySelector('button').textContent=this.mode.value==='ai'?'⏳ EdCore savollarni tuzmoqda… (taxminan 1 daqiqa)':'⏳…'">
<h1 style="margin:0">🧩 Yangi savol to'plami</h1><p class="mut" style="margin:0">Mavzuni tanlang — savollarni EdCore tuzadi yoki o'zingiz yozasiz. Bitta to'plam bilan ${SET_GAMES.length} xil o'yin o'ynaysiz va varaqlar chop etasiz.</p>${err ? `<p class="err">${esc(err)}</p>` : ""}
${mz ? `<input type="hidden" name="mavzu" value="${mz.id}"><div style="background:#eef6ff;border:1.5px solid #bcd6ff;border-radius:12px;padding:10px 12px">📘 <b>Darslik asosida:</b> ${esc(topicLabel(mz))} — savollar shu mavzu matnidan tuziladi <a href="/toplam/yangi" style="float:right;color:var(--mut);text-decoration:none;font-weight:800">✕</a></div>` : ""}
<label>Mavzu *<input name="topic" required maxlength="200" value="${esc(mz?.title || S(url.searchParams.get("topic")).slice(0, 200))}" placeholder="Masalan: Amir Temur davlatining tashkil topishi"></label>
<div class="chs" style="grid-template-columns:1fr 1fr"><label>Sinf<select name="sinf"><option value="">Tanlanmagan</option>${SINFLAR.map(s => `<option value="${s}"${mz?.sinf === s ? " selected" : ""}>${sinfL(s)}</option>`).join("")}</select></label><label>Fan<select name="fan"><option value="">Tanlanmagan</option>${FANLAR.map(f => `<option${mz?.fan === f ? " selected" : ""}>${esc(f)}</option>`).join("")}</select></label></div>
<div><b>To'plam turi</b> <small class="mut">— qaysi o'yinlar ochilishini belgilaydi</small><div class="chs" style="margin-top:6px"><label class="ch"><input type="radio" name="type" value="test" checked><span><b>📝 Test</b><small>Savol va 4 ta javob varianti</small></span></label><label class="ch"><input type="radio" name="type" value="juftlik"><span><b>🔗 Juftlik</b><small>Atama va uning ta'rifi</small></span></label></div></div>
<div><b>Savollarni kim tuzadi?</b><div class="chs" style="margin-top:6px"><label class="ch"><input type="radio" name="mode" value="ai" checked><span><b>✨ EdCore tuzib bersin</b><small>Tayyor savollar, keyin tahrirlaysiz · 1 ta material</small></span></label><label class="ch"><input type="radio" name="mode" value="self"><span><b>✍️ O'zim yozaman</b><small>Muharrirda o'zingiz kiritasiz · bepul</small></span></label></div></div>
<div><b>Savollar soni</b><div class="seg" style="margin-top:6px">${[10, 15, 20].map(n => `<label><input type="radio" name="n" value="${n}"${n === 15 ? " checked" : ""}><span>${n}</span></label>`).join("")}</div></div>
<label>To'plam nomi <small class="mut">(ixtiyoriy)</small><input name="title" maxlength="120" placeholder="Masalan: Temuriylar davri — 7-sinf"></label>
<button class="btn">✨ To'plam yaratish</button></form>
<div class="box"><h3 style="margin-top:0">Bitta to'plam — ko'p imkoniyat</h3><div class="pl">${["🎮 Arqon tortish, Sirli qutilar, Omad charxi, Poyga va boshqa o'yinlar", "📝 Test varag'i va javoblar kaliti", "🃏 Chop etiladigan kartochkalar", "🔍 So'z qidirish, anagram, kod kaliti", "🌍 Kutubxonada ulashish, baho va izohlar"].map(x => `<a style="pointer-events:none">${x}</a>`).join("")}</div></div></div>`, { me, user: true });
  }

  let m = p.match(/^\/toplam\/(\d+)(?:\/(tahrir|oyin|chop|nusxa|baho|vis|ochir)(?:\/([a-z]+))?)?$/);
  if (!m) return null;
  const set = await getSet(env, m[1]);
  const mine = set && me && set.user_id === me.id;
  if (!set || (!mine && set.vis === "private")) return page("Topilmadi", `<div class="empty">To'plam topilmadi yoki muallif uni yashirgan.</div>`, { me, status: 404 });
  const act = m[2], arg = m[3];

  // ---- O'yin ----
  if (act === "oyin") {
    const d = GAMES[arg] && SET_GAMES.includes(arg) ? toGame(set, arg) : null;
    if (!d) return redirect(url, `/toplam/${set.id}`);
    if (!mine) await env.DB.prepare("UPDATE qsets SET plays = plays + 1 WHERE id = ?").bind(set.id).run();
    let html = buildGame(arg, d, { imgBase: url.origin }).html;
    if (set.vis === "public" && set.display_name) html = html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `<div style="position:fixed;left:50%;transform:translateX(-50%);bottom:8px;z-index:99999;white-space:nowrap;background:rgba(255,255,255,.92);color:#1b2240;font:700 13px/1.2 system-ui,sans-serif;padding:6px 12px;border-radius:20px;box-shadow:0 6px 16px rgba(0,0,0,.18);pointer-events:none">👤 ${esc(set.display_name)}${set.cred ? ` · ${esc(set.cred)}` : ""} · EdCore</div></body>`);
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
  }
  // ---- Chop etish ----
  if (act === "chop") return new Response(printable(set, arg, { sa: url.searchParams.get("javob") === "1" }), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });

  // ---- Nusxa olib tahrirlash ----
  if (act === "nusxa" && request.method === "POST" && okOrigin(request, url)) {
    if (!me) return redirect(url, `/kirish?next=/toplam/${set.id}`);
    const id = (await env.DB.prepare("INSERT INTO qsets (user_id, title, topic, sinf, fan, type, items, vis, src_id, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, 'private', ?, ?, ?) RETURNING id")
      .bind(me.id, `${set.title} (nusxa)`.slice(0, 120), set.topic, set.sinf, set.fan, set.type, JSON.stringify(set.items), set.id, nowLocal(), nowLocal()).first())?.id;
    return redirect(url, `/toplam/${id}/tahrir`);
  }
  // ---- Baho va izoh ----
  if (act === "baho" && request.method === "POST" && okOrigin(request, url)) {
    if (!me) return redirect(url, `/kirish?next=/toplam/${set.id}`);
    if (!mine && set.vis !== "private") {
      const f = await request.formData(), rating = Math.max(1, Math.min(5, Number(f.get("rating")) || 5)), text = S(f.get("text")).slice(0, 500).replace(/https?:\S+/g, "");
      await env.DB.prepare("INSERT INTO qset_reviews (set_id, user_id, rating, text, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT(set_id, user_id) DO UPDATE SET rating = excluded.rating, text = excluded.text, created = excluded.created").bind(set.id, me.id, rating, text, nowLocal()).run();
      const a = await env.DB.prepare("SELECT COALESCE(SUM(rating), 0) AS s, COUNT(*) AS n FROM qset_reviews WHERE set_id = ?").bind(set.id).first();
      await env.DB.prepare("UPDATE qsets SET rsum = ?, rn = ? WHERE id = ?").bind(a.s, a.n, set.id).run();
    }
    return redirect(url, `/toplam/${set.id}#izohlar`);
  }
  // ---- Egasi uchun: ko'rinish, o'chirish ----
  if (act === "vis" && mine && request.method === "POST" && okOrigin(request, url)) {
    const v = (await request.formData()).get("vis");
    if (["private", "link", "public"].includes(v)) {
      if (v === "public" && !me.display_name) return redirect(url, `/kabinet?t=profil&next=/toplam/${set.id}`);
      await env.DB.prepare("UPDATE qsets SET vis = ?, updated = ? WHERE id = ?").bind(v, nowLocal(), set.id).run();
    }
    return redirect(url, `/toplam/${set.id}`);
  }
  if (act === "ochir" && mine && request.method === "POST" && okOrigin(request, url)) {
    await env.DB.batch([env.DB.prepare("DELETE FROM qsets WHERE id = ?").bind(set.id), env.DB.prepare("DELETE FROM qset_reviews WHERE set_id = ?").bind(set.id)]);
    return redirect(url, "/kabinet?t=toplam");
  }

  // ---- Muharrir ----
  if (act === "tahrir") {
    if (!mine) return redirect(url, `/toplam/${set.id}`);
    if (request.method === "POST" && okOrigin(request, url)) {
      const b = await request.json().catch(() => ({}));
      const items = cleanItems(set.type, b.items);
      await env.DB.prepare("UPDATE qsets SET title = ?, sinf = ?, fan = ?, items = ?, updated = ? WHERE id = ?")
        .bind(S(b.title).slice(0, 120) || set.title, SINFLAR.includes(b.sinf) ? b.sinf : "", FANLAR.includes(b.fan) ? b.fan : "", JSON.stringify(items), nowLocal(), set.id).run();
      return json({ ok: true, n: items.length });
    }
    const data = JSON.stringify({ type: set.type, items: set.items }).replace(/</g, "\\u003c");
    return page("Tahrirlash", `${CSS}<p><a href="/toplam/${set.id}" style="color:var(--acc);text-decoration:none;font-weight:700">← To'plamga qaytish</a></p><h1 style="margin:4px 0 12px">✏️ To'plamni tahrirlash</h1>
<div class="box fm2" style="margin-bottom:14px"><label>Nomi<input id="tt" value="${esc(set.title)}" maxlength="120"></label><div class="chs"><label>Sinf<select id="ss"><option value="">Tanlanmagan</option>${SINFLAR.map(s => `<option value="${s}"${s === set.sinf ? " selected" : ""}>${sinfL(s)}</option>`).join("")}</select></label><label>Fan<select id="ff"><option value="">Tanlanmagan</option>${FANLAR.map(f => `<option${f === set.fan ? " selected" : ""}>${esc(f)}</option>`).join("")}</select></label></div></div>
<div id="qs"></div><div class="acts"><button class="btn gry" onclick="add()">➕ ${set.type === "juftlik" ? "Juftlik" : "Savol"} qo'shish</button><button class="btn" id="sv" onclick="save()">💾 Saqlash</button><span id="msg" class="mut" style="align-self:center"></span></div>
<script>
const D=${data},E=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));let dirty=false;
function draw(){document.getElementById('qs').innerHTML=D.items.map((q,i)=>D.type==='juftlik'
?'<div class="qe"><div class="hd">'+(i+1)+'-juftlik <button class="rm" onclick="rm('+i+')">🗑</button></div><input type="text" placeholder="Atama" value="'+E(q.a)+'" oninput="D.items['+i+'].a=this.value;dirty=true"><textarea rows="2" placeholder="Ta\\'rif" oninput="D.items['+i+'].b=this.value;dirty=true">'+E(q.b)+'</textarea></div>'
:'<div class="qe"><div class="hd">'+(i+1)+'-savol <button class="rm" onclick="rm('+i+')">🗑</button></div><textarea rows="2" placeholder="Savol" oninput="D.items['+i+'].q=this.value;dirty=true">'+E(q.q)+'</textarea>'+[0,1,2,3].map(j=>'<div class="o"><input type="radio" name="a'+i+'" title="To\\'g\\'ri javob" '+(q.answer===j?'checked':'')+' onchange="D.items['+i+'].answer='+j+';dirty=true"><input type="text" placeholder="'+'ABCD'[j]+' variant" value="'+E((q.options||[])[j]||'')+'" oninput="(D.items['+i+'].options=D.items['+i+'].options||[])['+j+']=this.value;dirty=true"></div>').join('')+'<small class="mut">⚪ belgisi — to\\'g\\'ri javob</small></div>').join('')||'<div class="empty">Hali savol yo\\'q — «Qo\\'shish» tugmasini bosing.</div>'}
function add(){D.items.push(D.type==='juftlik'?{a:'',b:''}:{q:'',options:['','','',''],answer:0});draw();dirty=true;window.scrollTo(0,document.body.scrollHeight)}
function rm(i){if(confirm('O\\'chirilsinmi?')){D.items.splice(i,1);draw();dirty=true}}
async function save(){const b=document.getElementById('sv');b.disabled=true;const items=D.items.map(q=>D.type==='juftlik'?q:{...q,options:(q.options||[]).filter(o=>String(o).trim())});
const r=await fetch(location.pathname,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({title:document.getElementById('tt').value,sinf:document.getElementById('ss').value,fan:document.getElementById('ff').value,items})}).then(r=>r.json()).catch(()=>null);
b.disabled=false;if(r&&r.ok){dirty=false;document.getElementById('msg').textContent='✅ Saqlandi: '+r.n+' ta';setTimeout(()=>location.href='/toplam/${set.id}',700)}else document.getElementById('msg').textContent='⚠️ Saqlanmadi, qayta urinib ko\\'ring'}
window.onbeforeunload=()=>dirty?'':undefined;if(!D.items.length)add();else draw();
</script>`, { me, user: true });
  }

  // ---- To'plam sahifasi ----
  const ok = SET_GAMES.filter(g => toGame(set, g));
  const revs = (await env.DB.prepare("SELECT r.rating, r.text, r.created, u.display_name, u.akey, u.avatar_v FROM qset_reviews r LEFT JOIN users u ON u.id = r.user_id WHERE r.set_id = ? ORDER BY r.id DESC LIMIT 30").bind(set.id).all()).results || [];
  const myRev = me ? await env.DB.prepare("SELECT rating, text FROM qset_reviews WHERE set_id = ? AND user_id = ?").bind(set.id, me.id).first() : null;
  const share = `${url.origin}/toplam/${set.id}`, [ic, bg] = cover(set.fan);
  const visL = { private: "🔒 Maxfiy — faqat siz", link: "🔗 Havola orqali", public: "🌍 Ommaviy — kutubxonada" };
  return page(set.title, `${CSS}<p><a href="/toplamlar" style="color:var(--acc);text-decoration:none;font-weight:700">← Savol to'plamlari</a></p>
${url.searchParams.get("yangi") ? `<p class="okm" style="background:#e7f8ef;color:#12855a;border-radius:12px;padding:10px 14px;font-weight:700">✅ To'plam tayyor: ${set.items.length} ta ${set.type === "juftlik" ? "juftlik" : "savol"}. Tekshirib chiqing va o'ynang!</p>` : ""}
<div class="sh2"><div><div style="display:flex;gap:14px;align-items:center"><span style="width:64px;height:64px;border-radius:20px;background:${bg};display:grid;place-items:center;font-size:34px;flex:none">${ic}</span><div><h1 style="margin:0;font-size:clamp(22px,3vw,32px)">${esc(set.title)}</h1><p class="mut" style="margin:4px 0 0">${esc([sinfL(set.sinf), set.fan, `${set.items.length} ${set.type === "juftlik" ? "juftlik" : "savol"}`].filter(Boolean).join(" · "))}</p></div></div>
<div class="acts"><button class="btn gry" onclick="navigator.clipboard.writeText('${share}');this.textContent='✅ Nusxalandi'">🔗 Havolani nusxalash</button><a class="btn gry" href="https://t.me/share/url?url=${encodeURIComponent(share)}&text=${encodeURIComponent(set.title)}" target="_blank" rel="noopener">✈️ Telegram'da ulashish</a>
${mine ? `<a class="btn" href="/toplam/${set.id}/tahrir">✏️ Tahrirlash</a>` : `<form method="post" action="/toplam/${set.id}/nusxa" style="margin:0"><button class="btn gry">📋 Nusxa olib tahrirlash</button></form>`}</div>
<div class="box" style="margin:0 0 16px"><h3 style="margin-top:0">🎮 Bu to'plam bilan o'ynash mumkin</h3><b style="font:900 26px Nunito,sans-serif;color:#12b76a">${ok.length}</b> <span class="mut">/ ${SET_GAMES.length} o'yin ochiq</span><div class="prog"><i style="width:${Math.round(ok.length / SET_GAMES.length * 100)}%"></i></div>
${ok.length < SET_GAMES.length ? `<p class="mut" style="font-size:13px;margin:0 0 10px">${set.type === "juftlik" ? "Ko'proq juftlik qo'shsangiz" : "Javobi bitta so'zdan iborat savollar va kamida 10 ta savol bo'lsa"}, ko'proq o'yin ochiladi.</p>` : ""}
<div class="gg">${ok.map(g => gameCard(set.id, g, true)).join("")}${SET_GAMES.filter(g => !ok.includes(g)).map(g => gameCard(set.id, g, false)).join("")}</div></div>
<div class="box" id="chop" style="margin:0 0 16px"><h3 style="margin-top:0">🖨 Chop etish va PDF <span class="mut" style="font-size:14px;font-weight:600">· ${PRINTS.length} xil varaq</span></h3>${PGROUPS.map(([g, gl]) => `<h4 class="pgh">${gl}</h4><div class="pl2">${PRINTS.filter(x => x[3] === g).map(([k, i, l, , d]) => `<a href="/toplam/${set.id}/chop/${k}" target="_blank" rel="noopener"><span>${i}</span><div><b>${l}</b><small>${d}</small></div><em>A4</em></a>`).join("")}</div>`).join("")}
<p class="mut" style="font-size:13px;margin:12px 0 0">💡 Varaqni ochib «🖨 Chop etish / PDF» tugmasini bosing — telefonda «PDF sifatida saqlash»ni tanlasangiz, fayl bo'lib saqlanadi. «Javoblar bilan» belgisi o'qituvchi nusxasini chiqaradi.</p></div>
<div class="box" id="izohlar" style="margin:0"><h3 style="margin-top:0">💬 Izohlar ${set.rn ? `<span class="mut" style="font-size:15px">${stars(set.rsum, set.rn)}</span>` : ""}</h3>
${!mine && set.vis !== "private" ? (me ? `<form method="post" action="/toplam/${set.id}/baho" class="fm2"><div class="stars">${[5, 4, 3, 2, 1].map(n => `<input type="radio" name="rating" value="${n}" id="r${n}"${(myRev?.rating || 5) === n ? " checked" : ""}><label for="r${n}">★</label>`).join("")}</div><textarea name="text" rows="2" maxlength="500" placeholder="Fikringiz (ixtiyoriy)">${esc(myRev?.text || "")}</textarea><button class="btn" style="justify-self:start">${myRev ? "Yangilash" : "Baho berish"}</button></form>` : `<p><a href="/kirish?next=/toplam/${set.id}">Kiring</a> va baho bering.</p>`) : ""}
${revs.length ? revs.map(r => `<div class="rv2"><div style="display:flex;gap:8px;align-items:center">${avHtml(r, "xs")}<b>${esc(r.display_name || "Foydalanuvchi")}</b><span class="st">${"★".repeat(r.rating)}</span><small class="mut">${esc(String(r.created || "").slice(0, 10))}</small></div>${r.text ? `<p style="margin:6px 0 0">${esc(r.text)}</p>` : ""}</div>`).join("") : `<p class="mut">Hali izoh yo'q.</p>`}</div></div>
<div><div class="box" style="margin:0 0 14px"><h3 style="margin-top:0">📋 To'plam haqida</h3><div class="kvt"><div><span class="mut">Turi</span><b>${set.type === "juftlik" ? "Juftlik" : "Test"}, ${set.items.length} ta</b></div>${set.sinf ? `<div><span class="mut">Sinf</span><b>${sinfL(set.sinf)}</b></div>` : ""}${set.fan ? `<div><span class="mut">Fan</span><b>${esc(set.fan)}</b></div>` : ""}
<div><span class="mut">Muallif</span><b>${set.akey && set.vis === "public" ? `<a href="/m/${set.akey}" style="color:var(--acc);text-decoration:none">${esc(set.display_name || "Muallif")}</a>` : esc(set.display_name || "Muallif")}</b>${set.cred && set.vis === "public" ? `<small style="display:block;color:#12855a;font-weight:700;font-size:12.5px">🏫 ${esc(set.cred)}</small>` : ""}</div><div><span class="mut">O'ynalgan</span><b>${set.plays || 0} marta</b></div><div><span class="mut">Baho</span><b>${set.rn ? (set.rsum / set.rn).toFixed(1) + ` (${set.rn})` : "—"}</b></div><div><span class="mut">Yangilangan</span><b>${esc(String(set.updated || set.created || "").slice(0, 10))}</b></div></div></div>
${mine ? `<div class="box" style="margin:0 0 14px"><h3 style="margin-top:0">👁 Kim ko'radi?</h3><form method="post" action="/toplam/${set.id}/vis" class="fm2"><select name="vis" onchange="this.form.submit()">${Object.entries(visL).map(([k, l]) => `<option value="${k}"${k === (set.vis || "private") ? " selected" : ""}>${l}</option>`).join("")}</select></form><p class="mut" style="font-size:13px">Ommaviy to'plamni boshqalar kutubxonada ko'radi, o'ynaydi va nusxa olib o'zlari tahrirlaydi.</p>
<form method="post" action="/toplam/${set.id}/ochir" onsubmit="return confirm('To\\'plam butunlay o\\'chirilsinmi?')"><button class="btn gry" style="color:#c0392b">🗑 O'chirish</button></form></div>` : ""}
<div class="box" style="margin:0"><h3 style="margin-top:0">✨ O'zingiz yarating</h3><p class="mut">Istalgan mavzuda EdCore bir daqiqada to'plam tuzib beradi.</p><a class="btn" href="/toplam/yangi">➕ Yangi to'plam</a></div></div></div>`,
    { me, user: !!me, desc: `«${set.title}» — ${set.items.length} ta savol. ${ok.length} xil sinf o'yinida o'ynang, test varag'i va kartochkalarni chop eting.`, canonical: share });
}

// Kabinet uchun: foydalanuvchining to'plamlari
export async function mySets(env, uid) {
  await ensureSets(env);
  return (await env.DB.prepare("SELECT s.id, s.title, s.sinf, s.fan, s.type, s.items, s.plays, s.rsum, s.rn, s.vis, u.display_name, u.akey, u.avatar_v FROM qsets s LEFT JOIN users u ON u.id = s.user_id WHERE s.user_id = ? ORDER BY s.id DESC LIMIT 100").bind(uid).all()).results || [];
}
export { setCard, CSS as SETS_CSS };
