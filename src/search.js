// EdCore — sayt ichidagi qidiruv: /qidiruv?q=...  (?f=json — tezkor takliflar uchun)
// Qidiriladi: darsliklar, darslik mavzulari, ommaviy materiallar, savol to'plamlari, o'yinlar va xizmatlar.
import { CATALOG } from "./catalog.js";
import { GAMES } from "./game.js";
import { KINDS } from "./db.js";
import { page, esc } from "./library.js";
import { SERVICES } from "./home.js";

const norm = s => String(s || "").toLowerCase().replace(/[ʻʼ‘’`´']/g, "'").replace(/\s+/g, " ").trim();
// So'zni LIKE uchun tayyorlash: % va _ qochiriladi, har xil apostrof (' ʻ ‘ ’) bitta "_" bilan mos keladi
const likeWord = w => "%" + w.replace(/[\\%_]/g, c => "\\" + c).replace(/'/g, "_") + "%";
const words = q => norm(q).split(" ").filter(w => w.length >= 2 || /\d/.test(w)).slice(0, 5);
const sinfL = s => s ? (s === "Oliy" ? "Oliy ta'lim" : `${s}-sinf`) : "";

async function find(env, q, lim) {
  const ws = words(q); if (!ws.length) return null;
  const sinf = (norm(q).match(/\b(1[01]|[1-9])\s*-?\s*sinf/) || [])[1] || "";
  const textWs = ws.filter(w => !/^(1[01]|[1-9])(-?sinf\w*)?-?$/.test(w) && !/^sinf/.test(w)); // "7-sinf" so'zi alohida filtr
  const has = (txt, list = textWs) => { const t = norm(txt); return list.every(w => t.includes(w)); };
  const like = (cols, list = textWs) => ({ sql: list.map(() => `(${cols.map(c => `LOWER(${c}) LIKE ? ESCAPE '\\'`).join(" OR ")})`).join(" AND ") || "1=1", args: list.flatMap(w => cols.map(() => likeWord(w))) });

  // 1) Darsliklar (katalog)
  const books = CATALOG.map((b, i) => ({ i, b })).filter(({ b }) => (!sinf || String(b[0]) === sinf) && (textWs.length ? has(`${b[1]} ${b[2]} ${b[3]}`) : !!sinf)).slice(0, lim.books);

  // 2) Darslik mavzulari
  let topics = [];
  if (textWs.length) {
    const l = like(["t.title", "t.keys", "t.chapter"]);
    const sq = sinf ? " AND b.sinf = ?" : "";
    topics = (await env.DB.prepare(`SELECT t.id, t.num, t.title, t.page_from, t.page_to, b.sinf, b.fan, b.cat FROM tb_topics t JOIN tb_books b ON b.id = t.book_id WHERE b.ready = 1 AND ${l.sql}${sq} ORDER BY CASE WHEN LOWER(t.title) LIKE ? ESCAPE '\\' THEN 0 ELSE 1 END, CAST(b.sinf AS INTEGER), t.ord LIMIT ?`)
      .bind(...l.args, ...(sinf ? [sinf] : []), likeWord(textWs[0]).slice(1), lim.topics).all().catch(() => ({ results: [] }))).results || [];
  }

  // 3) Ommaviy materiallar
  let works = [];
  if (textWs.length) {
    const l = like(["w.title"]);
    works = (await env.DB.prepare(`SELECT w.id, w.kind, w.title, w.views, w.file_name, (SELECT 1 FROM work_thumbs t WHERE t.work_id = w.id) AS th, u.display_name FROM works w JOIN users u ON u.id = w.user_id WHERE w.vis = 'public' AND ${l.sql} ORDER BY w.views DESC, w.id DESC LIMIT ?`)
      .bind(...l.args, lim.works).all().catch(() => ({ results: [] }))).results || [];
  }

  // 4) Savol to'plamlari
  let sets = [];
  if (textWs.length) {
    const l = like(["s.title", "s.topic", "s.fan"]);
    const sq = sinf ? " AND s.sinf = ?" : "";
    sets = (await env.DB.prepare(`SELECT s.id, s.title, s.sinf, s.fan, s.type, s.plays FROM qsets s WHERE s.vis = 'public' AND ${l.sql}${sq} ORDER BY s.plays DESC, s.id DESC LIMIT ?`)
      .bind(...l.args, ...(sinf ? [sinf] : []), lim.sets).all().catch(() => ({ results: [] }))).results || [];
  }

  // 5) O'yin turlari va 6) xizmatlar
  const games = textWs.length ? Object.entries(GAMES).filter(([, g]) => has(`${g.label} ${g.about || ""} o'yin oyin game`)).slice(0, lim.games) : [];
  const svcs = textWs.length ? Object.entries(SERVICES).filter(([sl, s]) => has(`${s.h1} ${s.lead} ${sl.replace(/-/g, " ")}`)).slice(0, 4) : [];

  return { books, topics, works, sets, games, svcs, total: books.length + topics.length + works.length + sets.length + games.length + svcs.length };
}

const bookName = b => `${b[0]}-sinf ${b[1]}`;
const topicBook = t => t.cat != null && CATALOG[t.cat] ? bookName(CATALOG[t.cat]) : `${sinfL(t.sinf)} ${t.fan || ""}`.trim();
const pages = t => t.page_from ? `${t.page_from}${t.page_to && t.page_to > t.page_from ? `–${t.page_to}` : ""}-bet` : "";

// Tezkor takliflar (sarlavha ostida ochiladigan ro'yxat)
function suggest(r) {
  const out = [];
  r.topics.slice(0, 5).forEach(t => out.push({ ic: "📑", t: t.title, s: [topicBook(t), pages(t)].filter(Boolean).join(" · "), u: `/mavzu/${t.id}` }));
  r.books.slice(0, 3).forEach(({ i, b }) => out.push({ ic: "📚", t: bookName(b), s: "Darslik", u: `/darslik/k/${i}` }));
  r.works.slice(0, 3).forEach(w => out.push({ ic: KINDS[w.kind]?.icon || "📄", t: w.title, s: `${KINDS[w.kind]?.label || "Material"} · ${w.display_name || "Muallif"}`, u: `/w/${w.id}`, img: w.th ? `/w/${w.id}/thumb.jpg` : "" }));
  r.sets.slice(0, 2).forEach(s => out.push({ ic: "🧩", t: s.title, s: `Savol to'plami${s.sinf ? " · " + sinfL(s.sinf) : ""}`, u: `/toplam/${s.id}` }));
  r.games.slice(0, 2).forEach(([id, g]) => out.push({ ic: g.icon, t: g.label, s: "Sinf o'yini", u: `/play/sample/${id}` }));
  r.svcs.slice(0, 2).forEach(([sl, s]) => out.push({ ic: s.icon, t: s.h1, s: "Xizmat", u: `/${sl}` }));
  return out.slice(0, 10);
}

const CSS = `<style>.qs{position:relative;max-width:760px}.qs form{display:flex;gap:8px;background:#fff;border:2px solid var(--line);border-radius:18px;padding:6px 6px 6px 14px;align-items:center}.qs form:focus-within{border-color:var(--acc)}
.qs input{flex:1;border:0;outline:0;font:600 17px Inter,sans-serif;min-width:0;background:none;padding:8px 0}.qs button{border:0;background:var(--acc);color:#fff;border-radius:12px;padding:10px 16px;font-weight:800;cursor:pointer}
.qh{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 0}.qh a{background:#fff;border:1px solid var(--line);border-radius:20px;padding:6px 12px;font-size:13.5px;font-weight:700;text-decoration:none;color:var(--ink)}
.qg{margin:26px 0 8px;display:flex;align-items:baseline;gap:8px}.qg h2{margin:0;font-size:20px;text-align:left}.qg small{color:var(--mut);font-weight:700}
.ql{display:grid;gap:8px}.ql a{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid var(--line);border-radius:16px;padding:12px 14px;text-decoration:none;color:inherit}.ql a:hover{border-color:#c9d3ff;background:#fafbff}
.ql i{font-style:normal;font-size:22px;width:40px;height:40px;border-radius:12px;background:#f1f4ff;display:grid;place-items:center;flex:none}.ql span{min-width:0;flex:1}.ql b{display:block;font-size:15px;line-height:1.3}.ql small{color:var(--mut);font-size:13px}.ql em{font-style:normal;color:var(--acc);font-weight:900}
.qw{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}.qw a{text-decoration:none;color:inherit;background:#fff;border:1px solid var(--line);border-radius:16px;overflow:hidden;display:grid}.qw .im{aspect-ratio:16/9;background:linear-gradient(135deg,#3a5bff,#8fb0ff);display:grid;place-items:center;font-size:34px}.qw img{width:100%;aspect-ratio:16/9;object-fit:cover;display:block}.qw b{padding:10px 12px 2px;font-size:14px;line-height:1.3}.qw small{padding:0 12px 10px;color:var(--mut);font-size:12.5px}
.q0{text-align:center;padding:30px 10px;color:var(--mut)}.q0 b{display:block;font-size:19px;color:var(--ink);margin-bottom:6px}
mark{background:#fff3b0;color:inherit;border-radius:3px;padding:0 1px}</style>`;

const hl = (text, ws) => { let h = esc(text); for (const w of ws) { if (w.length < 2) continue; const re = new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "['ʻʼ‘’`]")})`, "gi"); h = h.replace(re, "<mark>$1</mark>"); } return h; };
const HINTS = ["Amir Temur", "Kasrlar", "Fotosintez", "7-sinf tarix", "Present Simple", "Arqon tortish"];

export async function searchPage(request, env, url, me) {
  const q = String(url.searchParams.get("q") || "").slice(0, 80).trim();
  if (url.searchParams.get("f") === "json") {
    const r = q.length >= 2 ? await find(env, q, { books: 3, topics: 5, works: 3, sets: 2, games: 2 }) : null;
    return new Response(JSON.stringify({ q, items: r ? suggest(r) : [] }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60" } });
  }
  const r = q ? await find(env, q, { books: 12, topics: 40, works: 24, sets: 12, games: 8 }) : null;
  const ws = words(q);
  const sec = (title, n, html) => n ? `<div class="qg"><h2>${title}</h2><small>${n} ta</small></div>${html}` : "";
  const body = !q ? `<div class="q0"><b>Nima qidiramiz?</b>Mavzu, darslik, o'yin yoki material nomini yozing.</div>`
    : !r || !r.total ? `<div class="q0"><b>«${esc(q)}» bo'yicha hech narsa topilmadi</b>Boshqacha yozib ko'ring yoki shu mavzuda o'zingiz material yarating.<p style="margin-top:14px"><a class="btn" href="/yaratish?topic=${encodeURIComponent(q)}">✨ «${esc(q.slice(0, 40))}» bo'yicha material yaratish</a></p></div>`
    : sec("📑 Darslik mavzulari", r.topics.length, `<div class="ql">${r.topics.map(t => `<a href="/mavzu/${t.id}"><i>📑</i><span><b>${hl(t.title, ws)}</b><small>${esc([topicBook(t), t.num, pages(t)].filter(Boolean).join(" · "))}</small></span><em>›</em></a>`).join("")}</div>`)
      + sec("🗂 Ommaviy materiallar", r.works.length, `<div class="qw">${r.works.map(w => `<a href="/w/${w.id}">${w.th ? `<img src="/w/${w.id}/thumb.jpg" alt="" loading="lazy">` : `<span class="im">${KINDS[w.kind]?.icon || "📄"}</span>`}<b>${hl(w.title, ws)}</b><small>${esc(KINDS[w.kind]?.label || "Material")} · 👤 ${esc(w.display_name || "Muallif")}</small></a>`).join("")}</div>`)
      + sec("📚 Darsliklar", r.books.length, `<div class="ql">${r.books.map(({ i, b }) => `<a href="/darslik/k/${i}"><i>📚</i><span><b>${hl(bookName(b), ws)}</b><small>${esc(b[3] || "Darslik")} · mavzularidan material yarating</small></span><em>›</em></a>`).join("")}</div>`)
      + sec("🧩 Savol to'plamlari", r.sets.length, `<div class="ql">${r.sets.map(s => `<a href="/toplam/${s.id}"><i>🧩</i><span><b>${hl(s.title, ws)}</b><small>${esc([sinfL(s.sinf), s.fan, `▶ ${s.plays || 0} marta o'ynalgan`].filter(Boolean).join(" · "))}</small></span><em>›</em></a>`).join("")}</div>`)
      + sec("🎮 Sinf o'yinlari", r.games.length, `<div class="ql">${r.games.map(([id, g]) => `<a href="/play/sample/${id}" target="_blank" rel="noopener"><i>${g.icon}</i><span><b>${hl(g.label, ws)}</b><small>${esc(g.about || "Interaktiv sinf o'yini")}</small></span><em>▶</em></a>`).join("")}</div>`)
      + sec("✨ Xizmatlar", r.svcs.length, `<div class="ql">${r.svcs.map(([sl, s]) => `<a href="/${sl}"><i>${s.icon}</i><span><b>${esc(s.h1)}</b><small>${esc(s.lead)}</small></span><em>›</em></a>`).join("")}</div>`)
      + `<p class="mut" style="text-align:center;margin-top:26px">Kerakli narsa topilmadimi? <a href="/yaratish?topic=${encodeURIComponent(q)}" style="color:var(--acc);font-weight:800">«${esc(q.slice(0, 40))}» bo'yicha material yarating →</a></p>`;
  return page(q ? `«${q}» — qidiruv` : "Qidiruv", `${CSS}<h1 style="margin-bottom:12px">🔎 Qidiruv</h1>
<div class="qs" data-qs><form action="/qidiruv" role="search"><span style="font-size:20px">🔎</span><input name="q" value="${esc(q)}" placeholder="Mavzu, darslik, o'yin yoki material…" autocomplete="off" ${q ? "" : "autofocus"} enterkeyhint="search"><button>Qidirish</button></form></div>
${q ? `<p class="mut" style="margin:10px 0 0">${r?.total ? `«<b>${esc(q)}</b>» bo'yicha natijalar` : ""}</p>` : `<div class="qh">${HINTS.map(h => `<a href="/qidiruv?q=${encodeURIComponent(h)}">${esc(h)}</a>`).join("")}</div>`}
${body}`, { me, user: !!me, canonical: "/qidiruv", desc: "EdCore'da qidiruv: darslik mavzulari, prezentatsiyalar, sinf o'yinlari va savol to'plamlari.", head: '<meta name="robots" content="noindex,follow">' });
}
