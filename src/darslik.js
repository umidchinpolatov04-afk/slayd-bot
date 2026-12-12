// ======================================================================
//  EdCore — Darsliklar bazasi: Sinf → Fan → Darslik → §-mavzu → material
//  To'liq matn faqat ichkarida (material tayyorlash uchun) saqlanadi;
//  saytda mavzular ro'yxati, qisqa tavsif va asosiy tushunchalar ko'rinadi.
// ======================================================================
import { page, esc } from "./library.js";
import { sessionFrom } from "./site.js";
import { ensureSchema } from "./db.js";
import { llmJson } from "./ai.js";
import { nowLocal } from "./util.js";
import { CATALOG } from "./catalog.js";

export async function ensureBooks(env) {
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS tb_books (id INTEGER PRIMARY KEY AUTOINCREMENT, sinf TEXT, fan TEXT, title TEXT, authors TEXT, year TEXT, rtm_url TEXT, ord INTEGER DEFAULT 0, created TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS tb_topics (id INTEGER PRIMARY KEY AUTOINCREMENT, book_id INTEGER, ord INTEGER, num TEXT, chapter TEXT, title TEXT, summary TEXT, keys TEXT, text TEXT)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS tb_topics_book ON tb_topics(book_id, ord)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS tb_chunks (book_id INTEGER, n INTEGER, data BLOB, PRIMARY KEY (book_id, n))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS tb_pages (book_id INTEGER, page INTEGER, text TEXT, PRIMARY KEY (book_id, page))"),
  ]);
  const want = { kind: "TEXT DEFAULT 'Darslik'", pages: "INTEGER DEFAULT 0", size: "INTEGER DEFAULT 0", ready: "INTEGER DEFAULT 0", views: "INTEGER DEFAULT 0", downloads: "INTEGER DEFAULT 0", cover: "TEXT", lang: "TEXT DEFAULT 'uz'", cat: "INTEGER", redo: "INTEGER DEFAULT 0", err: "TEXT" };
  const have = new Set(((await env.DB.prepare("PRAGMA table_info(tb_books)").all()).results || []).map(r => r.name));
  for (const [k, v] of Object.entries(want)) if (!have.has(k)) await env.DB.prepare(`ALTER TABLE tb_books ADD COLUMN ${k} ${v}`).run().catch(() => {});
  const ht = new Set(((await env.DB.prepare("PRAGMA table_info(tb_topics)").all()).results || []).map(r => r.name));
  for (const k of ["page_from", "page_to"]) if (!ht.has(k)) await env.DB.prepare(`ALTER TABLE tb_topics ADD COLUMN ${k} INTEGER`).run().catch(() => {});
}
export const CHUNK = 1048576; // PDF D1 da 1 MB lik bo'laklarda saqlanadi
// PDF faylini Range so'rovlari bilan beradi (pdf.js kerakli qismini o'zi so'raydi)
async function servePdf(env, request, b, download) {
  const size = Number(b.size) || 0; if (!size || !b.ready) return new Response("", { status: 404 });
  let start = 0, end = size - 1, status = 200;
  const rg = (request.headers.get("range") || "").match(/bytes=(\d*)-(\d*)/);
  if (rg && !download) { if (rg[1]) start = +rg[1]; if (rg[2]) end = Math.min(+rg[2], size - 1); if (!rg[1] && rg[2]) { start = Math.max(0, size - +rg[2]); end = size - 1; } status = 206; }
  if (status === 206 && end - start > 4 * CHUNK) end = start + 4 * CHUNK - 1; // bitta javobda ko'pi bilan 4 MB
  const c0 = Math.floor(start / CHUNK), c1 = Math.floor(end / CHUNK);
  const headers = { "content-type": "application/pdf", "accept-ranges": "bytes", "cache-control": "private, max-age=3600", "content-disposition": "inline", "x-robots-tag": "noindex" };
  if (download) headers["content-disposition"] = `attachment; filename="${encodeURIComponent((b.title || "darslik").slice(0, 80))}.pdf"`;
  if (status === 200) { // to'liq fayl — bo'laklarni ketma-ket oqim bilan
    const { readable, writable } = new TransformStream(); const w = writable.getWriter();
    (async () => { for (let n = 0; n * CHUNK < size; n++) { const r = await env.DB.prepare("SELECT data FROM tb_chunks WHERE book_id = ? AND n = ?").bind(b.id, n).first(); if (!r) break; await w.write(new Uint8Array(r.data)); } await w.close(); })().catch(() => w.abort());
    return new Response(readable, { headers: { ...headers, "content-length": String(size) } });
  }
  const rows = (await env.DB.prepare("SELECT n, data FROM tb_chunks WHERE book_id = ? AND n BETWEEN ? AND ? ORDER BY n").bind(b.id, c0, c1).all()).results || [];
  const out = new Uint8Array(end - start + 1); let o = 0;
  for (const r of rows) { const d = new Uint8Array(r.data), base = r.n * CHUNK, a = Math.max(start - base, 0), z = Math.min(end - base + 1, d.length); out.set(d.subarray(a, z), o); o += z - a; }
  return new Response(out, { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(out.length) } });
}
export async function booksExist(env) {
  try { return !!(await env.DB.prepare("SELECT 1 FROM tb_books LIMIT 1").first()); } catch { return false; }
}
// Material tayyorlash uchun mavzu matni (faqat server ichida)
export async function topicSource(env, id) {
  await ensureBooks(env);
  const ids = [...new Set(String(id || "").split(",").map(Number).filter(n => n > 0))].slice(0, 8);
  if (!ids.length) return null;
  const rows = ((await env.DB.prepare(`SELECT t.id, t.ord, t.num, t.title, t.text, t.page_from, b.sinf, b.fan, b.title AS book, b.id AS book_id FROM tb_topics t JOIN tb_books b ON b.id = t.book_id WHERE t.id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results || []).sort((a, b) => a.book_id - b.book_id || a.ord - b.ord);
  if (!rows.length) return null;
  if (rows.length === 1) return rows[0];
  const f = rows[0], per = Math.floor(38000 / rows.length), nums = rows.map(r => r.num).filter(Boolean);
  return { id: rows.map(r => r.id).join(","), num: nums.length ? (nums.length > 2 ? `${nums[0]}–${nums[nums.length - 1]}` : nums.join(", ")) : "", sinf: f.sinf, fan: f.fan, book: f.book,
    title: rows.map(r => r.title).join("; ").slice(0, 200),
    text: rows.map(r => `=== ${r.num ? r.num + " " : ""}${r.title} ===\n${String(r.text || "").slice(0, per)}`).join("\n\n") };
}
// Mavzu(lar) betlari: "kitob:dan-gacha;…" — prezentatsiyaga darslikdagi rasmlarni olish uchun
export async function topicPages(env, id) {
  const ids = [...new Set(String(id || "").split(",").map(Number).filter(n => n > 0))].slice(0, 8);
  if (!ids.length) return "";
  const rows = (await env.DB.prepare(`SELECT book_id, page_from, page_to FROM tb_topics WHERE id IN (${ids.map(() => "?").join(",")}) AND page_from IS NOT NULL ORDER BY ord`).bind(...ids).all().catch(() => ({ results: [] }))).results || [];
  return rows.map(r => `${r.book_id}:${r.page_from}-${Math.min(r.page_from + 7, Math.max(r.page_from, r.page_to || r.page_from + 2))}`).join(";");
}
export const topicLabel = t => `${t.sinf}-sinf ${t.fan}${t.num ? `, ${t.num}` : ""}`;

const sinfL = s => s === "Oliy" ? "Oliy ta'lim" : `${s}-sinf`;
const FAN_IC = { "O'zbekiston tarixi": ["🏰", "#fff3d6"], "Jahon tarixi": ["🌍", "#e6f0ff"], "Ona tili": ["📖", "#e7f8ef"], "Adabiyot": ["✒️", "#f4ecff"], "Matematika": ["➗", "#eaf0ff"], "Algebra": ["➗", "#eaf0ff"], "Geometriya": ["📐", "#eaf0ff"], "Fizika": ["⚛️", "#e6f6ff"], "Kimyo": ["🧪", "#ffeef5"], "Biologiya": ["🧬", "#e7f8ef"], "Geografiya": ["🗺", "#fff0e0"], "Ingliz tili": ["🇬🇧", "#eef1ff"], "Rus tili": ["🔤", "#fdeaea"], "Informatika": ["💻", "#e9f0ff"], "Huquq": ["⚖️", "#f1ebff"], "Davlat va huquq asoslari": ["⚖️", "#f1ebff"], "Tarbiya": ["🌱", "#e7f8ef"] };
const ic = f => FAN_IC[f] || ["📘", "#eef3ff"];
const CSS = `<style>
.dh{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-end}.dh h1{margin:0}
.sn{display:flex;gap:6px;overflow-x:auto;padding:4px 0 10px;margin:14px 0 6px;scrollbar-width:none}.sn a{flex:none;padding:9px 16px;border-radius:30px;border:1.5px solid var(--line);background:#fff;text-decoration:none;color:var(--ink);font-weight:800}.sn a.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.bks{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px}.bkc{background:#fff;border:1px solid var(--line);border-radius:20px;overflow:hidden;text-decoration:none;color:var(--ink);display:flex;flex-direction:column;transition:transform .2s,box-shadow .2s}
.bkc:hover{transform:translateY(-4px);box-shadow:0 22px 40px -28px rgba(20,33,61,.6)}.bkc .cv{height:170px;padding:12px 0;display:grid;place-items:center;font-size:52px;position:relative}.bkc .cv em{position:absolute;left:10px;top:10px;font-style:normal;font-size:12px;font-weight:800;background:#fff;border-radius:20px;padding:3px 10px}
.bkc .cv{overflow:hidden}.bkc .cv img{height:146px;width:auto;max-width:86%;object-fit:contain;box-shadow:0 10px 24px -10px rgba(0,0,0,.45);border-radius:4px}.bkc .bd3{padding:14px;display:grid;gap:4px}.bt{display:flex;gap:6px}.bt i{font-style:normal;font-size:11.5px;font-weight:800;background:#eaf0ff;color:#3a5bff;border-radius:20px;padding:2px 9px}.bt i.fr{background:#e7f8ef;color:#12855a}.rd{font-style:normal;color:var(--acc);font-weight:800;font-size:14px}.bkc b{font:900 17px Nunito,sans-serif}.bkc small{color:var(--mut)}
.tc{background:#fff;border:1px solid var(--line);border-radius:20px;padding:6px 16px;margin-bottom:14px}.tc h3{margin:12px 0 4px;font:900 16px Nunito,sans-serif;color:var(--mut)}
.tp{display:flex;gap:12px;align-items:center;padding:11px 4px;border-top:1px dashed var(--line);text-decoration:none;color:var(--ink)}.tp:first-of-type{border-top:0}.tp i{font-style:normal;flex:none;min-width:44px;height:34px;border-radius:10px;background:#eef2ff;color:var(--acc);display:grid;place-items:center;font-weight:900;font-size:13px;padding:0 6px}.tp b{flex:1;font-weight:700}.tp em{font-style:normal;color:var(--acc);font-weight:800}.tp:hover b{color:var(--acc)}
.acts2{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 16px}.mz{display:grid;grid-template-columns:1.5fr 1fr;gap:18px;align-items:start}.mz>*{min-width:0}.mzb{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}.mzb a{display:flex;gap:10px;align-items:center;background:#fff;border:1.5px solid var(--line);border-radius:16px;padding:12px;text-decoration:none;color:var(--ink);transition:border-color .2s,transform .2s}.mzb a:hover{border-color:var(--acc);transform:translateY(-3px)}
.mzb span{font-size:26px;width:46px;height:46px;border-radius:14px;background:#f4f6ff;display:grid;place-items:center;flex:none}.mzb b{display:block}.mzb small{color:var(--mut);font-size:12.5px}
.kw2{display:flex;flex-wrap:wrap;gap:6px}.kw2 span{background:#f1f4fb;border-radius:20px;padding:5px 11px;font-size:13.5px;font-weight:600}
.ctgs{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px}.ctgs>*{min-width:0}.ctg{display:flex;gap:12px;background:#fff;border:1px solid var(--line);border-radius:18px;padding:12px}.ci{width:48px;height:48px;border-radius:14px;display:grid;place-items:center;font-size:24px;flex:none}.cb{min-width:0;flex:1;display:grid;gap:2px}.cb b{font:800 15.5px Nunito,sans-serif}.cb small{color:var(--mut);font-size:12.5px}.ctg{text-decoration:none;color:var(--ink);transition:border-color .2s,transform .2s}.ctg:hover{border-color:var(--acc);transform:translateY(-2px)}.ctg .cvi{width:48px;height:64px;object-fit:cover;border-radius:4px;box-shadow:0 6px 14px -6px rgba(0,0,0,.45);flex:none}.ctg.rl{border-color:#bcd0ff}.cb .rt{color:#12855a!important;font-weight:700}
.all{display:flex;gap:6px;align-items:center;font-weight:800;color:var(--acc);cursor:pointer}.all input,.tq input{width:20px;height:20px;accent-color:var(--acc);flex:none}
.tq{display:flex;gap:10px;align-items:center;padding:11px 4px;border-top:1px dashed var(--line);cursor:pointer}.tc .tq:first-of-type{border-top:0}.tq i{font-style:normal;flex:none;min-width:44px;height:32px;border-radius:10px;background:#eef2ff;color:var(--acc);display:grid;place-items:center;font-weight:900;font-size:13px;padding:0 6px}.tq b{flex:1;font-weight:700;min-width:0}.tq a{flex:none;font-size:12.5px;font-weight:800;color:var(--acc);background:#f1f4fb;border-radius:20px;padding:5px 10px;text-decoration:none;white-space:nowrap}.tq:has(input:checked){background:#f3f6ff;border-radius:12px}
.sel{position:sticky;bottom:10px;z-index:3;display:none;background:var(--ink);color:#fff;border-radius:16px;padding:12px 16px;margin:12px 0;box-shadow:0 14px 30px -14px rgba(0,0,0,.6)}.sel.on{display:block}.sel .mut{color:#c9d3ff}
.cb .mk{font-style:normal;font-size:13px;font-weight:800;color:var(--acc);margin-top:4px}
@media(max-width:900px){.mz{grid-template-columns:1fr}.mzb{grid-template-columns:1fr}}</style>`;

const bookCard = b => { const [i, bg] = ic(b.fan);
  return `<a class="bkc" href="/darslik/${b.id}"><span class="cv" style="background:${bg}">${b.cover ? `<img src="${b.cover}" alt="" loading="lazy">` : i}<em>${sinfL(b.sinf)}</em></span><span class="bd3"><span class="bt"><i>${esc(b.kind || "Darslik")}</i><i class="fr">Bepul</i></span><b>${esc(b.title || b.fan)}</b><small>${esc(b.authors || b.fan)}</small><small>👁 ${b.views || 0} · ⬇ ${b.downloads || 0}${b.n ? ` · 📑 ${b.n} mavzu` : ""}</small><em class="rd">Mavzular →</em></span></a>`; };

// ---------- Darsga tayyorlanadigan materiallar (fokus: darsni mazmunli tashkil etish) ----------
const LESSON = [
  { k: "pres", t: "Dars prezentatsiyasi", d: "15–20 slayd: tushuncha, misollar, xulosa va mustahkamlash savollari", tag: "⭐ Ko'p tanlanadi" },
  { k: "oyin", t: "Sinf o'yini", d: "Elektron doskada jamoaviy o'yin — mavzuni mustahkamlash uchun", tag: "🔥 Faollik" },
  { k: "dars", t: "Dars ishlanmasi", d: "Maqsad, jihozlar, 45 daqiqalik dars borishi va uyga vazifa" },
  { k: "test", t: "Test", d: "Variantli savollar, to'g'ri javoblar kaliti bilan" },
  { k: "tarqatma", t: "Tarqatma varaq", d: "O'quvchilar uchun chop etiladigan mashq varag'i" },
  { k: "toplam", t: "Savol to'plami", d: "Bir marta savol — 14 xil o'yin va 16 xil varaq" },
];
const short = (x, n) => { x = String(x || ""); return x.length > n ? x.slice(0, n - 1) + "…" : x; };
// Har bir material uchun kichik «preview» — natija qanday ko'rinishini oldindan ko'rsatadi
function preview(k, title, keys = []) {
  const t = esc(short(title, 46)), kw = keys.slice(0, 3).map(x => esc(short(x, 18)));
  if (k === "pres") return `<div class="pv pv-pres"><i>1 / 18</i><b>${t}</b>${(kw.length ? kw : ["Asosiy tushuncha", "Misollar", "Xulosa"]).map(x => `<s>${x}</s>`).join("")}</div>`;
  if (k === "oyin") return `<div class="pv pv-oyin"><em>${t}</em><div>${[100, 200, 300, 100, 200, 300].map((n, i) => `<u class="c${i % 3}">${n}</u>`).join("")}</div></div>`;
  if (k === "dars") return `<div class="pv pv-doc"><b>Dars ishlanmasi</b><small>${t}</small><p>🎯 Maqsad</p><p>🧰 Jihozlar</p><p>⏱ Dars borishi · 45 daq</p><p>🏠 Uyga vazifa</p></div>`;
  if (k === "test") return `<div class="pv pv-doc"><b>Test</b><small>${t}</small>${[1, 2, 3].map(n => `<p>${n}. ▬▬▬▬▬▬ <span>Ⓐ Ⓑ Ⓒ Ⓓ</span></p>`).join("")}</div>`;
  if (k === "tarqatma") return `<div class="pv pv-doc"><b>Mashq varag'i</b><small>${t}</small><p class="ln"></p><p class="ln"></p><div class="bx2"><span></span><span></span><span></span></div></div>`;
  return `<div class="pv pv-set"><span>🎮</span><span>🧩</span><span>🖨</span><b>14 o'yin · 16 varaq</b></div>`;
}
const lessonCards = (title, keys, href) => `<div class="lc">${LESSON.map(o => `<a class="lci" ${href(o.k)}>${preview(o.k, title, keys)}<span class="lt">${o.tag ? `<em class="tg2">${o.tag}</em>` : ""}<b>${KIND_IC[o.k]} ${o.t}</b><small>${o.d}</small><i>Tayyorlash →</i></span></a>`).join("")}</div>`;
const KIND_IC = { pres: "📊", oyin: "🎮", dars: "📋", test: "🧪", tarqatma: "🗂", toplam: "🧩" };
// pdf.js orqali bet rasmlari (kichik nusxa) — faqat ko'rinadiganlari chiziladi
const THUMB_JS = `<script src="/vendor/pdfjs/pdf.min.js"></script><script>(()=>{const els=[...document.querySelectorAll('canvas[data-pdf]')];if(!els.length||!window.pdfjsLib)return;pdfjsLib.GlobalWorkerOptions.workerSrc='/vendor/pdfjs/pdf.worker.min.js';const docs={};const get=id=>docs[id]||(docs[id]=pdfjsLib.getDocument({url:'/kitob/'+id+'.pdf',rangeChunkSize:262144,disableAutoFetch:true,disableStream:true}).promise);let q=Promise.resolve();
function draw(c){q=q.then(async()=>{try{const d=await get(c.dataset.pdf),pg=await d.getPage(+c.dataset.page),w=+c.dataset.w||150,v0=pg.getViewport({scale:1}),r=Math.min(2,devicePixelRatio||1),v=pg.getViewport({scale:w*r/v0.width});c.width=v.width;c.height=v.height;await pg.render({canvasContext:c.getContext('2d'),viewport:v}).promise;c.classList.add('ok');if(c.dataset.save)fetch('/admin/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'book_cover',id:+c.dataset.pdf,cover:c.toDataURL('image/jpeg',.72)})}).catch(()=>{})}catch(e){c.classList.add('bad')}})}
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){io.unobserve(e.target);draw(e.target)}}),{rootMargin:'300px'});els.forEach(c=>io.observe(c));
document.querySelectorAll('a[data-zp]').forEach(a=>a.onclick=ev=>{ev.preventDefault();const c0=a.querySelector('canvas'),ov=document.createElement('div');ov.style.cssText='position:fixed;inset:0;background:rgba(15,20,35,.88);z-index:99;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:54px 10px 20px;cursor:zoom-out';ov.innerHTML='<b style="position:fixed;top:12px;right:16px;color:#fff;font-size:30px;line-height:1">×</b>';const c=document.createElement('canvas');c.dataset.pdf=c0.dataset.pdf;c.dataset.page=c0.dataset.page;c.dataset.w=String(Math.min(900,innerWidth-20));c.style.cssText='max-width:100%;height:auto;background:#fff;border-radius:6px;box-shadow:0 20px 60px rgba(0,0,0,.5)';ov.appendChild(c);ov.onclick=()=>ov.remove();document.body.appendChild(ov);draw(c)})})()</script>`;
const coverEl = (book, w, bg, ico) => book?.cover ? `<img class="bcv" src="${book.cover}" alt="" style="width:${w}px">` : book ? `<canvas class="bcv th" data-pdf="${book.id}" data-page="1" data-w="${w}" data-save="1" style="width:${w}px"></canvas>` : `<span class="bci" style="background:${bg}">${ico}</span>`;
const UX_CSS = `<style>
.bh{display:flex;gap:16px;align-items:center;margin:4px 0 16px}.bh h1{margin:0;font-size:clamp(22px,5.4vw,32px)}.bh .mut{margin:4px 0 0}.bcv{border-radius:6px;box-shadow:0 14px 28px -14px rgba(10,20,50,.55);flex:none;display:block;background:#eef1f8;aspect-ratio:.72}.bci{width:72px;height:72px;border-radius:22px;display:grid;place-items:center;font-size:38px;flex:none}
.th{background:linear-gradient(100deg,#eef1f8 30%,#f7f8fc 50%,#eef1f8 70%);background-size:300% 100%;animation:sh 1.3s infinite}.th.ok{animation:none;background:#fff}@keyframes sh{to{background-position:-100% 0}}
.steps3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:0 0 16px}.steps3 div{background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px;font-size:13px;font-weight:700;display:flex;gap:8px;align-items:center}.steps3 b{flex:none;width:26px;height:26px;border-radius:50%;background:var(--acc);color:#fff;display:grid;place-items:center;font-size:13px}
.srch{width:100%;padding:13px 16px 13px 42px;border:1.5px solid var(--line);border-radius:16px;font:inherit;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='18' fill='none' stroke='%238a94a8' stroke-width='2.2'%3E%3Ccircle cx='8' cy='8' r='6'/%3E%3Cpath d='m13 13 4 4'/%3E%3C/svg%3E") 14px 50% no-repeat;margin:0 0 12px}
.ch2{background:#fff;border:1px solid var(--line);border-radius:20px;margin:0 0 12px;overflow:hidden}.ch2>summary{list-style:none;cursor:pointer;padding:14px 16px;display:flex;justify-content:space-between;gap:10px;align-items:center;font:900 16px Nunito,sans-serif}.ch2>summary::-webkit-details-marker{display:none}.ch2>summary small{color:var(--mut);font:700 13px Inter,sans-serif;flex:none}.ch2>summary:after{content:"⌄";color:var(--mut);font-size:20px;line-height:1;transition:transform .2s}.ch2[open]>summary:after{transform:rotate(180deg)}
.tr{display:flex;gap:12px;align-items:center;padding:12px 16px;border-top:1px solid #eef1f6;text-decoration:none;color:var(--ink);transition:background .15s}.tr:active,.tr:hover{background:#f5f7ff}.tr i{font-style:normal;flex:none;width:40px;height:40px;border-radius:12px;background:#eef2ff;color:var(--acc);display:grid;place-items:center;font:900 14px Nunito,sans-serif}.tr span{flex:1;min-width:0;display:grid;gap:2px}.tr b{font-weight:700;line-height:1.3}.tr small{color:var(--mut);font-size:12.5px}.tr em{font-style:normal;color:#b8c0d4;font-size:22px;flex:none}
.tbar{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:0 0 8px}.tbar a{text-decoration:none;font-weight:800;font-size:14px;color:var(--acc)}.tbar .nv{display:flex;gap:6px}.tbar .nv a{width:40px;height:40px;border-radius:12px;background:#fff;border:1px solid var(--line);display:grid;place-items:center;font-size:18px}.tbar .nv a.off{opacity:.35;pointer-events:none}
.thero{background:linear-gradient(135deg,#1f2d5c,#3a5bff);color:#fff;border-radius:24px;padding:20px;margin:0 0 16px;position:relative;overflow:hidden}.thero:after{content:"";position:absolute;right:-40px;top:-40px;width:160px;height:160px;border-radius:50%;background:rgba(255,255,255,.08)}.thero small{opacity:.8;font-weight:700;font-size:13px}.thero h1{color:#fff;margin:6px 0 10px;font-size:clamp(22px,5.6vw,30px);line-height:1.2}.thero .chips{display:flex;gap:6px;flex-wrap:wrap}.thero .chips span{background:rgba(255,255,255,.16);border-radius:20px;padding:5px 11px;font-size:13px;font-weight:700}
.sec{margin:0 0 18px}.sec>h2{font-size:19px;margin:0 0 4px}.sec>p.mut{margin:0 0 10px;font-size:14px}
.pgs{display:flex;gap:10px;overflow-x:auto;padding:4px 2px 12px;scroll-snap-type:x mandatory;scrollbar-width:thin}.pgs a{flex:none;scroll-snap-align:start;text-decoration:none;color:var(--ink);text-align:center;font-size:12.5px;font-weight:800}.pgs canvas{display:block;width:132px;border-radius:8px;border:1px solid var(--line);box-shadow:0 10px 22px -16px rgba(0,0,0,.6);margin-bottom:6px;aspect-ratio:.72}
.cnf{display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#f3f6ff;border-radius:14px;padding:10px 12px;font-size:14px}.cnf b{flex:1;min-width:160px}.cnf a{font-weight:800;font-size:13.5px;text-decoration:none;border-radius:20px;padding:7px 13px}.cnf .y{background:var(--acc);color:#fff}.cnf .n{background:#fff;color:var(--ink);border:1px solid var(--line)}
.sm2{background:#fff;border:1px solid var(--line);border-radius:18px;padding:14px 16px}.sm2 p{margin:0 0 10px;line-height:1.6;font-size:15.5px}
.lc{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.lc>*{min-width:0}.lci{position:relative;display:flex;flex-direction:column;background:#fff;border:1.5px solid var(--line);border-radius:20px;overflow:hidden;text-decoration:none;color:var(--ink);transition:transform .2s,border-color .2s,box-shadow .2s;cursor:pointer}.lci:hover{transform:translateY(-3px);border-color:var(--acc);box-shadow:0 18px 34px -24px rgba(58,91,255,.7)}
.lci .tg2{font-style:normal;font-size:11px;font-weight:800;background:#fff4d6;color:#8a5a00;border-radius:20px;padding:2px 8px;width:max-content}
.lt{display:grid;gap:4px;padding:12px}.lt b{font:900 15.5px Nunito,sans-serif}.lt small{color:var(--mut);font-size:12.5px;line-height:1.4}.lt i{font-style:normal;color:var(--acc);font-weight:800;font-size:13.5px;margin-top:2px}
.pv{height:118px;padding:12px;background:#f3f5fb;position:relative;overflow:hidden;font-size:10px;flex:none}.pv>*{flex:none}.pv-pres b{line-height:1.25}
.pv-pres{background:linear-gradient(135deg,#3a5bff,#7a4dff);color:#fff;display:flex;flex-direction:column;gap:5px}.pv-pres i{font-style:normal;opacity:.7;font-size:9px}.pv-pres b{font:900 13px/1.2 Nunito,sans-serif;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.pv-pres s{text-decoration:none;background:rgba(255,255,255,.2);border-radius:6px;padding:2px 7px;width:max-content;max-width:90%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pv-oyin{background:#14213d;color:#fff}.pv-oyin em{display:block;font-style:normal;font-weight:800;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:6px;opacity:.85}.pv-oyin div{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}.pv-oyin u{text-decoration:none;border-radius:7px;height:34px;display:grid;place-items:center;font:900 13px Nunito,sans-serif}.pv-oyin .c0{background:#ffb703;color:#14213d}.pv-oyin .c1{background:#3a86ff}.pv-oyin .c2{background:#ff006e}
.pv-doc{background:#e9edf6;display:flex;flex-direction:column;gap:3px;padding:10px 18px}.pv-doc:before{content:"";position:absolute;inset:8px 12px -20px;background:#fff;border-radius:6px;box-shadow:0 6px 16px -10px rgba(0,0,0,.4)}.pv-doc>*{position:relative;margin:0}.pv-doc b{font:900 11px Nunito,sans-serif;color:var(--acc);margin-top:6px}.pv-doc small{font-size:9px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pv-doc p{font-size:9.5px;font-weight:700;color:#4a5570;display:flex;justify-content:space-between;gap:4px}.pv-doc p span{color:#9aa4bd}.pv-doc .ln{height:7px;border-bottom:1px dashed #c4cbe0}.pv-doc .bx2{position:relative;display:flex;gap:5px;margin-top:5px}.pv-doc .bx2 span{flex:1;height:22px;border:1.5px solid #c4cbe0;border-radius:5px}
.pv-set{background:linear-gradient(135deg,#fff3d6,#ffe1ec);display:flex;gap:6px;align-items:center;justify-content:center;flex-wrap:wrap;align-content:center}.pv-set span{font-size:30px;width:48px;height:48px;background:#fff;border-radius:14px;display:grid;place-items:center;box-shadow:0 8px 16px -10px rgba(0,0,0,.4)}.pv-set b{width:100%;text-align:center;font:900 12px Nunito,sans-serif}
.kin{display:flex;gap:8px;margin:0 0 12px}.kin input{flex:1;min-width:0;padding:13px 14px;border:1.5px solid var(--line);border-radius:14px;font:inherit}
@media(max-width:760px){.lc{grid-template-columns:repeat(2,1fr);gap:10px}.pv{height:104px;padding:10px}.steps3{gap:6px}.steps3 div{flex-direction:column;text-align:center;padding:8px 6px;font-size:11.5px;gap:5px;line-height:1.25}.lt{padding:10px}.lt small{display:none}.pv-pres{gap:4px}.pv-pres b{font-size:12px}.pv-pres s:nth-of-type(n+3){display:none}.pv-oyin u{height:27px;font-size:12px}.pv-set span{font-size:22px;width:36px;height:36px;border-radius:11px}.pv-set b{font-size:11px}.cnf b{width:100%}}
</style>`;

const meOf = async (env, request) => { const s = await sessionFrom(env, request); return s ? env.DB.prepare("SELECT id, name, display_name, credits, plan, plan_until, plan_left, akey, avatar_v FROM users WHERE id = ?").bind(s.id).first() : null; };
const back = (href, l) => `<p><a href="${href}" style="color:var(--acc);text-decoration:none;font-weight:700">← ${l}</a></p>`;

export async function handleBooks(request, env, url) {
  await ensureSchema(env); await ensureBooks(env);
  const p = url.pathname, me = await meOf(env, request);

  if (p === "/darsliklar") {
    const books = (await env.DB.prepare("SELECT b.id, b.sinf, b.fan, b.title, b.authors, b.kind, b.pages, b.views, b.downloads, b.cover, b.cat, (SELECT COUNT(*) FROM tb_topics t WHERE t.book_id = b.id) AS n FROM tb_books b WHERE b.ready = 1 ORDER BY b.id DESC").all()).results || [];
    const cur = /^(1[01]?|[2-9])$/.test(url.searchParams.get("sinf") || "") ? url.searchParams.get("sinf") : "";
    const linked = {}; for (const b of books) if (b.cat != null && !(b.cat in linked)) linked[b.cat] = b;
    const mine = (cur ? books.filter(b => b.sinf === cur) : books).filter(b => b.cat == null);
    const rows = CATALOG.map((r, i) => ({ r, i })).filter(x => !cur || String(x.r[0]) === cur);
    const groups = []; for (const x of rows) { const g = groups[groups.length - 1]; if (!g || g.s !== x.r[0]) groups.push({ s: x.r[0], items: [x] }); else g.items.push(x); }
    const card = ({ r, i }) => { const [ico, bg] = ic(r[2]), lb = linked[i]; return `<a class="ctg${lb ? " rl" : ""}" href="/darslik/k/${i}">${lb?.cover ? `<img class="cvi" src="${lb.cover}" alt="" loading="lazy">` : lb ? `<canvas class="cvi th" data-pdf="${lb.id}" data-page="1" data-w="48" data-save="1"></canvas>` : `<span class="ci" style="background:${bg}">${ico}</span>`}<span class="cb"><b>${esc(r[1])}</b><small>${r[0]}-sinf · ${esc(r[3])}</small>${lb ? `<small class="rt">📑 ${lb.n} ta mavzu · ${lb.pages || "?"} bet</small>` : ""}<em class="mk">${lb ? "📑 Mavzuni tanlash →" : "✨ Dars tayyorlash →"}</em></span></a>`; };
    return page("Darsliklar", `${CSS}<div class="dh"><div><h1>📚 Darslik asosida dars tayyorlash</h1><p class="mut" style="margin:6px 0 0;max-width:680px">1–11-sinf, barcha fanlar. Darslikni oching, mavzuni tanlang — EdCore shu mavzu bo'yicha dars prezentatsiyasi, sinf o'yini, dars ishlanmasi va test tayyorlaydi.</p></div></div>
<div class="sn"><a href="/darsliklar" class="${cur ? "" : "on"}">Hammasi</a>${Array.from({ length: 11 }, (_, k) => String(k + 1)).map(s => `<a href="/darsliklar?sinf=${s}" class="${s === cur ? "on" : ""}">${s}-sinf</a>`).join("")}</div>
${mine.length ? `<h2 style="margin:10px 0">⭐ Mavzulari ajratilgan darsliklar</h2><div class="bks" style="margin-bottom:18px">${mine.map(bookCard).join("")}</div>` : ""}
${groups.map(g => `<h2 style="margin:18px 0 10px">${g.s}-sinf <small class="mut" style="font-size:15px">· ${g.items.length} ta</small></h2><div class="ctgs">${g.items.map(card).join("")}</div>`).join("")}
<p class="mut" style="font-size:13px;margin-top:22px">Ro'yxat amaldagi maktab darsliklari bo'yicha tuzilgan. Darsliklarning mualliflik huquqi mualliflar va nashriyotlarga tegishli; EdCore darslik mavzusi asosida dars uchun yangi o'quv materiallari tayyorlaydi.</p>${Object.keys(linked).length ? UX_CSS + THUMB_JS : ""}`,
      { me, user: !!me, desc: "1–11-sinf maktab darsliklari barcha fanlardan: mavzuni tanlang va undan prezentatsiya, sinf o'yini, test tayyorlang.", canonical: "https://edcore.uz/darsliklar" + (cur ? "?sinf=" + cur : "") });
  }

  let k = p.match(/^\/darslik\/k\/(\d+)(\/go)?$/);
  if (k) {
    const idx = Number(k[1]), r = CATALOG[idx];
    if (!r) return page("Topilmadi", `<div class="empty">Darslik topilmadi.</div>`, { me, status: 404 });
    const lbl = `${r[0]}-sinf ${r[1]}`;
    await env.DB.batch([env.DB.prepare("CREATE TABLE IF NOT EXISTS tb_ktopics (item INTEGER, key TEXT, topic TEXT, n INTEGER DEFAULT 0, last TEXT, PRIMARY KEY (item, key))"), env.DB.prepare("CREATE TABLE IF NOT EXISTS tb_ktopic_u (item INTEGER, key TEXT, uid INTEGER, PRIMARY KEY (item, key, uid))")]);
    if (k[2]) { // mavzuni hisobga olib, yaratish sahifasiga o'tkazadi
      if (!me) return Response.redirect(new URL("/kirish?next=" + encodeURIComponent(p + url.search), url).toString(), 302);
      const kind = ["pres", "oyin", "toplam", "dars", "test", "tarqatma", "mustaqil", "referat", "kurs"].includes(url.searchParams.get("k")) ? url.searchParams.get("k") : "pres";
      const ids = (url.searchParams.get("ids") || "").split(",").map(Number).filter(n => n > 0).slice(0, 8).join(",");
      if (ids) return Response.redirect(new URL(kind === "toplam" ? `/toplam/yangi?mavzu=${ids}` : `/yaratish?k=${kind}&mavzu=${ids}`, url).toString(), 302);
      const t = (url.searchParams.get("t") || "").replace(/\s+/g, " ").trim().slice(0, 160);
      if (t.length >= 3 && !/https?:|www\.|t\.me|@/i.test(t)) {
        const key = t.toLowerCase().replace(/[^\p{L}\p{N}§ ]/gu, "").replace(/\s+/g, " ").trim().slice(0, 120);
        if (key.length >= 3) {
          const ins = await env.DB.prepare("INSERT OR IGNORE INTO tb_ktopic_u (item, key, uid) VALUES (?, ?, ?)").bind(idx, key, me.id).run();
          if (ins.meta?.changes) await env.DB.prepare("INSERT INTO tb_ktopics (item, key, topic, n, last) VALUES (?, ?, ?, 1, ?) ON CONFLICT(item, key) DO UPDATE SET n = n + 1, last = excluded.last").bind(idx, key, t, nowLocal()).run();
        }
      }
      const topic = t ? `${lbl}: ${t}` : lbl;
      const to = kind === "toplam" ? `/toplam/yangi?topic=${encodeURIComponent(topic)}` : `/yaratish?k=${kind}&topic=${encodeURIComponent(topic)}`;
      return Response.redirect(new URL(to, url).toString(), 302);
    }
    const book = await env.DB.prepare("SELECT id, title, authors, year, pages, cover FROM tb_books WHERE cat = ? AND ready = 1 ORDER BY id DESC LIMIT 1").bind(idx).first();
    const tops = book ? (await env.DB.prepare("SELECT t.id, t.num, t.chapter, t.title, t.page_from, t.page_to, (SELECT COUNT(*) FROM works w WHERE w.topic_id = t.id AND w.vis = 'public') AS nw FROM tb_topics t WHERE t.book_id = ? ORDER BY t.ord").bind(book.id).all().catch(() => env.DB.prepare("SELECT id, num, chapter, title, page_from, page_to FROM tb_topics WHERE book_id = ? ORDER BY ord").bind(book.id).all())).results || [] : [];
    const [ico, bg] = ic(r[2]);
    const same = CATALOG.map((x, i) => ({ x, i })).filter(o => o.x[0] === r[0] && o.i !== idx && !/daftar|metodika/i.test(o.x[1])).slice(0, 30);
    const pgs = t => t.page_from ? `${t.page_from}${t.page_to && t.page_to > t.page_from ? `–${t.page_to}` : ""}-bet` : "";
    const head = `${CSS}${UX_CSS}${back(`/darsliklar?sinf=${r[0]}`, `${r[0]}-sinf darsliklari`)}
<div class="bh">${coverEl(book, 92, bg, ico)}<div><h1>${esc(lbl)}</h1><p class="mut">${book ? `${book.pages || "?"} bet${tops.length ? ` · ${tops.length} ta mavzu` : ""}` : esc(r[3])}</p></div></div>`;
    const tail = same.length ? `<h3 style="margin:24px 0 10px">${r[0]}-sinfning boshqa darsliklari</h3><div class="kw2">${same.map(o => `<a href="/darslik/k/${o.i}" style="background:#fff;border:1px solid var(--line);border-radius:20px;padding:7px 13px;font-size:13.5px;font-weight:700;text-decoration:none;color:var(--ink)">${esc(o.x[1])}</a>`).join("")}</div>` : "";
    const meta = { me, user: !!me, desc: `${lbl}: ${tops.length ? `${tops.length} ta mavzu, betlari bilan. ` : ""}Har bir mavzudan dars prezentatsiyasi, sinf o'yini, dars ishlanmasi va test tayyorlang.`, canonical: `https://edcore.uz/darslik/k/${idx}` };
    if (tops.length) {
      const groups = []; for (const t of tops) { const g = groups[groups.length - 1]; if (!g || g.ch !== (t.chapter || "")) groups.push({ ch: t.chapter || "", items: [t] }); else g.items.push(t); }
      return page(lbl, `${head}
<div class="steps3"><div><b>1</b>Mavzuni tanlang</div><div><b>2</b>Darslik betlarini tekshiring</div><div><b>3</b>Darsga material tanlang</div></div>
<input class="srch" id="q" type="search" placeholder="Mavzuni qidiring: masalan, kasr" autocomplete="off">
<div id="tl">${groups.map((g, gi) => `<details class="ch2" ${gi < 2 || groups.length < 4 ? "open" : ""}><summary><span>${esc(g.ch || "Mavzular")}</span><small>${g.items.length} ta</small></summary>${g.items.map(t => `<a class="tr" href="/mavzu/${t.id}" data-s="${esc(`${t.num || ""} ${t.title}`.toLowerCase())}"><i>${esc(String(t.num || "•").replace(/-?mavzu/i, "").replace(/^§\s*/, "§").trim() || "•")}</i><span><b>${esc(t.title)}</b><small>${pgs(t)}${t.nw ? ` · <span class="rdyb">📂 ${t.nw} ta tayyor material</span>` : ""}</small></span><em>›</em></a>`).join("")}</details>`).join("")}</div>
<p id="nf" class="mut" style="display:none;text-align:center;padding:16px">Hech narsa topilmadi.</p>${tail}
<script>(()=>{const q=document.getElementById('q'),rows=[...document.querySelectorAll('#tl .tr')],ds=[...document.querySelectorAll('#tl details')],nf=document.getElementById('nf');q.oninput=()=>{const v=q.value.trim().toLowerCase();let n=0;rows.forEach(r=>{const ok=!v||r.dataset.s.includes(v);r.style.display=ok?'':'none';if(ok)n++});ds.forEach(d=>{const vis=[...d.querySelectorAll('.tr')].some(r=>r.style.display!=='none');d.style.display=vis?'':'none';if(v&&vis)d.open=true});nf.style.display=n?'none':'block'}})()</script>${THUMB_JS}`, meta);
    }
    const pop = (await env.DB.prepare("SELECT topic FROM tb_ktopics WHERE item = ? AND n >= 2 ORDER BY n DESC, last DESC LIMIT 10").bind(idx).all()).results || [];
    return page(lbl, `${head}
<div class="sec"><h2>1️⃣ Mavzuni yozing</h2><p class="mut">Bu darslikning mundarijasi hali qo'shilmagan — darslikdagi mavzu nomini yozing.</p>
<div class="kin"><input id="kt" maxlength="160" placeholder="Masalan: Kasrlarni qo'shish va ayirish"></div>
${pop.length ? `<p class="mut" style="margin:0 0 6px;font-size:13.5px">🔥 Boshqa o'qituvchilar tanlagan mavzular:</p><div class="kw2" id="pop">${pop.map(o => `<span role="button" style="cursor:pointer">${esc(o.topic)}</span>`).join("")}</div>` : ""}</div>
<div class="sec"><h2>2️⃣ Darsga nima tayyorlaymiz?</h2><p class="mut" id="kerr">Material ${esc(lbl)} darajasiga moslab tayyorlanadi.</p>${lessonCards("Mavzu nomi", [], k => `data-k="${k}"`)}</div>${tail}
<script>(()=>{const t=document.getElementById('kt'),er=document.getElementById('kerr');document.querySelectorAll('#pop span').forEach(s=>s.onclick=()=>{t.value=s.textContent;t.dispatchEvent(new Event('input'))});t.oninput=()=>document.querySelectorAll('.lci .pv b:not(.k), .pv-oyin em, .pv-doc small').forEach(el=>{if(el.closest('.pv-set')||(el.closest('.pv-doc')&&el.tagName==='B'))return;el.textContent=t.value.trim()||'Mavzu nomi'});document.querySelectorAll('[data-k]').forEach(a=>a.onclick=e=>{e.preventDefault();const v=t.value.trim();if(v.length<3){t.focus();t.style.borderColor='#e5484d';er.textContent='☝️ Avval mavzu nomini yozing';er.style.color='#e5484d';scrollTo({top:t.getBoundingClientRect().top+scrollY-120,behavior:'smooth'});return}location.href='/darslik/k/${idx}/go?k='+a.dataset.k+'&t='+encodeURIComponent(v)})})()</script>${THUMB_JS}`, meta);
  }

  let m = p.match(/^\/darslik\/(\d+)$/);
  if (m) {
    const b = await env.DB.prepare("SELECT id, sinf, fan, title, authors, year, kind, pages, size, views, downloads, ready, cover, cat FROM tb_books WHERE id = ?").bind(Number(m[1])).first();
    if (!b || !b.ready) return page("Topilmadi", `<div class="empty">Darslik topilmadi.</div>`, { me, status: 404 });
    if (b.cat != null && CATALOG[b.cat]) return Response.redirect(new URL(`/darslik/k/${b.cat}`, url).toString(), 301);
    const ts = (await env.DB.prepare("SELECT t.id, t.num, t.chapter, t.title, t.page_from, (SELECT COUNT(*) FROM works w WHERE w.topic_id = t.id AND w.vis = 'public') AS nw FROM tb_topics t WHERE t.book_id = ? ORDER BY t.ord").bind(b.id).all()).results || [];
    const groups = []; for (const t of ts) { const g = groups[groups.length - 1]; if (!g || g.ch !== (t.chapter || "")) groups.push({ ch: t.chapter || "", items: [t] }); else g.items.push(t); }
    const [i, bg] = ic(b.fan);
    return page(`${sinfL(b.sinf)} ${b.fan}`, `${CSS}${back("/darsliklar", "Darsliklar")}<div style="display:flex;gap:14px;align-items:center;margin-bottom:14px">${b.cover ? `<img src="${b.cover}" alt="" style="width:92px;border-radius:6px;box-shadow:0 12px 26px -12px rgba(0,0,0,.5);flex:none">` : `<span style="width:70px;height:70px;border-radius:22px;background:${bg};display:grid;place-items:center;font-size:38px;flex:none">${i}</span>`}<div><h1 style="margin:0">${sinfL(b.sinf)} · ${esc(b.fan)}</h1><p class="mut" style="margin:4px 0 0">${esc([b.title, b.authors, b.year].filter(Boolean).join(" · "))}${ts.length ? ` · ${ts.length} ta mavzu` : ""}</p></div></div>
<div class="acts2"><span class="mut">👁 ${b.views || 0} · ${b.pages || "?"} bet</span></div>
${groups.map(g => `<div class="tc">${g.ch ? `<h3>${esc(g.ch)}</h3>` : ""}${g.items.map(t => `<a class="tp" href="/mavzu/${t.id}"><i>${esc(t.num || "•")}</i><b>${esc(t.title)}${t.nw ? ` <small style="color:#0a7a5a;font-weight:800">📂 ${t.nw}</small>` : ""}</b>${t.page_from ? `<small class="mut">${t.page_from}-bet</small>` : ""}<em>›</em></a>`).join("")}</div>`).join("")}`,
      { me, user: !!me, desc: `${sinfL(b.sinf)} ${b.fan} darsligi mavzulari: har bir mavzudan prezentatsiya, sinf o'yini va test tayyorlang.`, canonical: `https://edcore.uz/darslik/${b.id}` });
  }

  m = p.match(/^\/kitob\/(\d+)(?:\.pdf|\/(fayl))?$/);
  if (m) {
    const b = await env.DB.prepare("SELECT id, sinf, fan, title, kind, pages, size, ready, cat FROM tb_books WHERE id = ?").bind(Number(m[1])).first();
    if (!b || !b.ready) return page("Topilmadi", `<div class="empty">Darslik topilmadi.</div>`, { me, status: 404 });
    if (m[2] === "fayl" || p.endsWith(".pdf")) return servePdf(env, request, b, false);
    // Darslikni varaqlash hozircha o'chirilgan — faqat admin ochadi (mundarijani tekshirish uchun)
    if (!(env.ADMIN_ID && String(me?.id) === String(env.ADMIN_ID))) return Response.redirect(new URL(b.cat != null ? `/darslik/k/${b.cat}` : `/darslik/${b.id}`, url).toString(), 302);
    await env.DB.prepare("UPDATE tb_books SET views = views + 1 WHERE id = ?").bind(b.id).run();
    const ts = (await env.DB.prepare("SELECT id, num, title, page_from FROM tb_topics WHERE book_id = ? AND page_from IS NOT NULL ORDER BY ord").bind(b.id).all()).results || [];
    return new Response(viewerHtml(b, ts), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
  }

  m = p.match(/^\/mavzu\/(\d+)$/);
  if (m) {
    const t = await env.DB.prepare("SELECT t.id, t.book_id, t.ord, t.num, t.chapter, t.title, t.summary, t.keys, t.page_from, t.page_to, b.sinf, b.fan, b.title AS book, b.cat, b.pages FROM tb_topics t JOIN tb_books b ON b.id = t.book_id WHERE t.id = ?").bind(Number(m[1])).first();
    if (!t) return page("Topilmadi", `<div class="empty">Mavzu topilmadi.</div>`, { me, status: 404 });
    const nb = await env.DB.batch([env.DB.prepare("SELECT id, num, title FROM tb_topics WHERE book_id = ? AND ord < ? ORDER BY ord DESC LIMIT 1").bind(t.book_id, t.ord), env.DB.prepare("SELECT id, num, title FROM tb_topics WHERE book_id = ? AND ord > ? ORDER BY ord LIMIT 1").bind(t.book_id, t.ord)]);
    const prev = nb[0].results?.[0], next = nb[1].results?.[0];
    let keys = []; try { keys = JSON.parse(t.keys || "[]"); } catch {}
    const bookName = t.cat != null && CATALOG[t.cat] ? `${CATALOG[t.cat][0]}-sinf ${CATALOG[t.cat][1]}` : `${sinfL(t.sinf)} ${t.fan}`;
    const bookUrl = t.cat != null ? `/darslik/k/${t.cat}` : `/darslik/${t.book_id}`;
    const from = t.page_from || 0, to = Math.max(from, t.page_to || from + 1), pl = from ? Array.from({ length: Math.min(6, to - from + 1) }, (_, i) => from + i).filter(n => !t.pages || n <= t.pages) : [];
    const go = h => me ? h : `/kirish?next=${encodeURIComponent(h)}`;
    const href = k => `href="${go(k === "toplam" ? `/toplam/yangi?mavzu=${t.id}` : `/yaratish?k=${k}&mavzu=${t.id}`)}"`;
    const num = String(t.num || "").trim();
    const ready = (await env.DB.prepare("SELECT w.id, w.kind, w.title, w.file_name, w.views, u.display_name, u.cred FROM works w JOIN users u ON u.id = w.user_id WHERE w.topic_id = ? AND w.vis = 'public' ORDER BY w.views DESC, w.id DESC LIMIT 12").bind(t.id).all().catch(() => ({ results: [] }))).results || [];
    return page(`${num ? num + ". " : ""}${t.title} — ${bookName}`, `${CSS}${UX_CSS}<style>.rdyb{color:#0a7a5a;font-weight:800}.rdys{border:2px solid #bfe8da;background:#f2fbf7}.rdyl{display:grid;gap:8px;margin-top:10px}.rdyl a{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #d7efe5;border-radius:14px;padding:12px 14px;text-decoration:none;color:inherit}.rdyl i{font-style:normal;font-size:26px}.rdyl span{flex:1;min-width:0}.rdyl b{display:block}.rdyl small{color:#5b6680}.rdyl em{font-style:normal;font-weight:800;color:#0a7a5a;white-space:nowrap}</style>
<div class="tbar"><a href="${bookUrl}">← ${esc(bookName)}</a><span class="nv"><a class="${prev ? "" : "off"}" href="${prev ? `/mavzu/${prev.id}` : "#"}" title="Oldingi mavzu">‹</a><a class="${next ? "" : "off"}" href="${next ? `/mavzu/${next.id}` : "#"}" title="Keyingi mavzu">›</a></span></div>
<div class="thero"><small>${esc(t.chapter || bookName)}</small><h1>${esc(t.title)}</h1><div class="chips">${num ? `<span>${esc(num)}</span>` : ""}<span>📘 ${esc(bookName)}</span>${from ? `<span>📄 ${from}${to > from ? `–${to}` : ""}-bet</span>` : ""}</div></div>
${pl.length ? `<div class="sec"><h2>📖 Shu betlarni nazarda tutyapsizmi?</h2><p class="mut">Material aynan shu betlardagi matn asosida tayyorlanadi. Betni bossangiz — kattalashtirib ko'rasiz.</p>
<div class="pgs">${pl.map(n => `<a href="#" data-zp="${n}"><canvas class="th" data-pdf="${t.book_id}" data-page="${n}" data-w="132"></canvas>${n}-bet</a>`).join("")}</div>
<div class="cnf"><b>To'g'ri mavzumi?</b><a class="y" href="#tayyorlash">✅ Ha, davom etish</a><a class="n" href="${bookUrl}">↩ Boshqa mavzu</a></div></div>` : ""}
${t.summary || keys.length ? `<div class="sec"><h2>💡 Mavzu qisqacha</h2><div class="sm2">${t.summary ? `<p>${esc(t.summary)}</p>` : ""}${keys.length ? `<div class="kw2">${keys.map(k => `<span>${esc(k)}</span>`).join("")}</div>` : ""}</div></div>` : ""}
${ready.length ? `<div class="sec rdys"><h2>📂 Shu mavzu bo'yicha tayyor materiallar</h2><p class="mut">O'qituvchilar tayyorlagan — saytning o'zida ochiladi.</p><div class="rdyl">${ready.map(w => `<a href="/w/${w.id}"><i>${w.kind === "pres" ? "📊" : w.kind === "test" ? "✅" : w.kind === "dars" ? "📝" : "📄"}</i><span><b>${esc(w.title)}</b><small>${esc(w.display_name || "Edcore")}${w.cred ? ` · ${esc(w.cred)}` : ""} · ${/\.pdf$/i.test(w.file_name || "") ? "PDF" : "Slaydlar"} · 👁 ${w.views || 0}</small></span><em>Ochish ›</em></a>`).join("")}</div></div>` : ""}
<div class="sec" id="tayyorlash"><h2>✨ Darsingiz uchun nima tayyorlaymiz?</h2><p class="mut">Tanlang — material «${esc(short(t.title, 60))}» mavzusi va darslik matni asosida tayyorlanadi.</p>${lessonCards(t.title, keys, href)}</div>
<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:8px">${prev ? `<a class="btn alt" href="/mavzu/${prev.id}">‹ ${esc(short(prev.title, 34))}</a>` : "<span></span>"}${next ? `<a class="btn alt" href="/mavzu/${next.id}">${esc(short(next.title, 34))} ›</a>` : ""}</div>${THUMB_JS}`,
      { me, user: !!me, desc: `${bookName}: ${t.title}. ${String(t.summary || "").slice(0, 110)} — dars prezentatsiyasi, sinf o'yini, dars ishlanmasi va test.`, canonical: `https://edcore.uz/mavzu/${t.id}` });
  }
  if (p.startsWith("/kitob/")) return new Response("Topilmadi", { status: 404 });
  return null;
}

// ---------------- Darslik ko'rgichi (pdf.js, saytning o'zidan) ----------------
function viewerHtml(b, ts) {
  const name = `${sinfL(b.sinf)} ${b.fan}`;
  return `<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=5"><title>${esc(b.title || name)} — EdCore</title><meta name="robots" content="noindex">
<style>*{box-sizing:border-box}html,body{margin:0;height:100%;background:#1b2033;font-family:Inter,system-ui,sans-serif;color:#fff;overflow:hidden}
.top{position:fixed;top:0;left:0;right:0;height:54px;display:flex;align-items:center;gap:10px;padding:0 12px;background:#141826;z-index:5}.top a.lg{color:#fff;font-weight:900;text-decoration:none;font-size:18px}.top .t{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85;font-size:14px}
.top button,.top a.b{background:#2a3150;border:0;color:#fff;border-radius:10px;height:38px;min-width:38px;padding:0 10px;font-size:16px;cursor:pointer;text-decoration:none;display:grid;place-items:center}
#st{position:fixed;inset:54px 0 70px 0;overflow:auto;-webkit-overflow-scrolling:touch;display:flex;justify-content:center;align-items:flex-start;padding:14px}#st canvas{background:#fff;box-shadow:0 10px 40px rgba(0,0,0,.5);border-radius:4px;max-width:none}
.bot{position:fixed;left:0;right:0;bottom:12px;display:flex;justify-content:center;z-index:5}.pg{display:flex;align-items:center;gap:6px;background:#3a5bff;border-radius:30px;padding:6px;box-shadow:0 10px 30px rgba(0,0,0,.4)}.pg button{background:none;border:0;color:#fff;font-size:20px;width:42px;height:38px;cursor:pointer}.pg input{width:52px;text-align:center;border:0;border-radius:8px;padding:6px;font:800 16px Inter,sans-serif}.pg span{font-weight:800;padding-right:6px}
#ld{position:fixed;inset:0;display:grid;place-items:center;font-weight:700;opacity:.8}.toc{position:fixed;top:54px;left:0;bottom:0;width:min(86vw,340px);background:#fff;color:#14213d;z-index:6;overflow:auto;transform:translateX(-105%);transition:transform .25s;padding:12px;box-shadow:20px 0 50px rgba(0,0,0,.4)}.toc.on{transform:none}
.toc a{display:flex;gap:10px;padding:10px 8px;border-radius:10px;color:#14213d;text-decoration:none;font-weight:600;font-size:14px}.toc a:hover{background:#f1f4ff}.toc i{font-style:normal;color:#3a5bff;font-weight:800;min-width:38px}.toc small{margin-left:auto;color:#8a94a8}
.wm{position:fixed;right:12px;bottom:76px;font:700 11px Inter;opacity:.5}</style></head><body>
<div class="top"><a class="lg" href="${b.cat != null ? `/darslik/k/${b.cat}` : `/darslik/${b.id}`}">←</a>${ts.length ? `<button onclick="document.getElementById('toc').classList.toggle('on')" title="Mundarija">☰</button>` : ""}<div class="t">${esc(b.title || name)} · ${esc(name)}</div><button onclick="zoom(-1)">−</button><button onclick="zoom(1)">+</button></div>
${ts.length ? `<div class="toc" id="toc">${ts.map(t => `<a href="#p=${t.page_from}" onclick="go(${t.page_from});document.getElementById('toc').classList.remove('on');return false"><i>${esc(t.num || "")}</i><span>${esc(t.title)}</span><small>${t.page_from}</small></a>`).join("")}</div>` : ""}
<div id="st"><canvas id="cv"></canvas></div><div id="ld">⏳ Darslik yuklanmoqda…</div>
<div class="bot"><div class="pg"><button onclick="go(cur-1)">◀</button><input id="pn" type="number" min="1" value="1" onchange="go(+this.value)"><span>/ <b id="pt">${b.pages || "…"}</b></span><button onclick="go(cur+1)">▶</button></div></div><div class="wm">EdCore · edcore.uz</div>
<script src="/vendor/pdfjs/pdf.min.js"></script><script>
pdfjsLib.GlobalWorkerOptions.workerSrc='/vendor/pdfjs/pdf.worker.min.js';document.addEventListener('contextmenu',e=>e.preventDefault());addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&/^[sp]$/i.test(e.key))e.preventDefault()});
let doc=null,cur=1,scale=0,busy=false,want=0;const cv=document.getElementById('cv'),st=document.getElementById('st');
function fit(pg){const v=pg.getViewport({scale:1});return Math.min((st.clientWidth-28)/v.width,(st.clientHeight-28)/v.height*(innerWidth<700?2:1))}
async function draw(n){if(busy){want=n;return}busy=true;const pg=await doc.getPage(n);if(!scale)scale=fit(pg);const dpr=Math.min(devicePixelRatio||1,2),v=pg.getViewport({scale:scale*dpr});
cv.width=v.width;cv.height=v.height;cv.style.width=(v.width/dpr)+'px';cv.style.height=(v.height/dpr)+'px';await pg.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;st.scrollTop=0;busy=false;if(want&&want!==n){const w=want;want=0;draw(w)}else want=0}
function go(n){if(!doc)return;n=Math.max(1,Math.min(doc.numPages,n|0));cur=n;document.getElementById('pn').value=n;history.replaceState(null,'','#p='+n);draw(n)}
function zoom(d){scale*=d>0?1.2:1/1.2;draw(cur)}
let sx=0;st.addEventListener('touchstart',e=>{sx=e.touches[0].clientX},{passive:true});st.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-sx;if(Math.abs(dx)>70&&st.scrollWidth<=st.clientWidth+2)go(cur+(dx<0?1:-1))});
addEventListener('keydown',e=>{if(e.key==='ArrowRight')go(cur+1);if(e.key==='ArrowLeft')go(cur-1)});
pdfjsLib.getDocument({url:'/kitob/${b.id}.pdf',rangeChunkSize:524288,disableAutoFetch:true,disableStream:true}).promise.then(d=>{doc=d;document.getElementById('ld').remove();document.getElementById('pt').textContent=d.numPages;const m=location.hash.match(/p=(\\d+)/);go(m?+m[1]:1)}).catch(e=>{document.getElementById('ld').textContent='⚠️ Darslikni ochib bo‘lmadi. Sahifani yangilang.'});
</script></body></html>`;
}

// ---------------- Admin: darslik yuklash va mavzularga ajratish ----------------
export async function bookChunk(env, id, n, buf) {
  await ensureBooks(env);
  if (!buf.byteLength || buf.byteLength > CHUNK) return { error: "bo'lak hajmi noto'g'ri" };
  await env.DB.prepare("INSERT OR REPLACE INTO tb_chunks (book_id, n, data) VALUES (?, ?, ?)").bind(id, n, buf).run();
  return { ok: true };
}
export async function bookApi(env, action, b) {
  await ensureBooks(env);
  const S = v => String(v ?? "").replace(/\s+/g, " ").trim();
  const id = Number(b.id) || 0;
  if (action === "book_tlist") return { items: (await env.DB.prepare("SELECT id, num, title, chapter FROM tb_topics WHERE book_id = ? ORDER BY ord").bind(Number(b.id)).all()).results || [] };
  if (action === "books") return { items: (await env.DB.prepare("SELECT b.id, b.sinf, b.fan, b.title, b.kind, b.cat, (b.cover IS NOT NULL AND b.cover != '') AS hascover, (SELECT COUNT(*) FROM tb_pages pp WHERE pp.book_id = b.id AND length(pp.text) > 40) AS textpages, b.pages, b.size, b.ready, b.views, b.downloads, (SELECT COUNT(*) FROM tb_topics t WHERE t.book_id = b.id) AS topics, (SELECT COUNT(*) FROM tb_topics t WHERE t.book_id = b.id AND t.summary IS NULL) AS nosum, (SELECT COUNT(*) FROM tb_pages p WHERE p.book_id = b.id AND length(p.text) > 40) AS textp FROM tb_books b ORDER BY b.id DESC").all()).results || [] };
  if (action === "book_new") {
    if (!(b.cat !== "" && b.cat != null && CATALOG[Number(b.cat)]) && (!S(b.sinf) || !S(b.fan))) return { error: "Sinf va darslikni tanlang" };
    const cat = Number.isInteger(Number(b.cat)) && CATALOG[Number(b.cat)] && b.cat !== "" ? Number(b.cat) : null, c = cat != null ? CATALOG[cat] : null;
    const r = await env.DB.prepare("INSERT INTO tb_books (sinf, fan, title, authors, year, kind, ready, created, cat) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?) RETURNING id")
      .bind(c ? String(c[0]) : S(b.sinf).slice(0, 10), c ? c[2] : S(b.fan).slice(0, 60), S(b.title || (c && `${c[0]}-sinf ${c[1]}`)).slice(0, 160), S(b.authors).slice(0, 160), S(b.year).slice(0, 10), c ? c[3] : S(b.kind || "Darslik").slice(0, 30), nowLocal(), cat).first();
    await env.DB.prepare("DELETE FROM tb_chunks WHERE book_id = ?").bind(r.id).run();
    return { ok: true, id: r.id, chunk: CHUNK };
  }
  if (action === "book_pages") {
    const ps = (b.pages || []).slice(0, 40).map(x => env.DB.prepare("INSERT OR REPLACE INTO tb_pages (book_id, page, text) VALUES (?, ?, ?)").bind(id, Number(x.p) || 0, String(x.t || "").slice(0, 20000)));
    if (ps.length) await env.DB.batch(ps);
    return { ok: true };
  }
  if (action === "book_done") {
    const got = (await env.DB.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(length(data)), 0) AS s FROM tb_chunks WHERE book_id = ?").bind(id).first());
    if (Number(got.s) !== Number(b.size)) return { error: `Fayl to'liq yuklanmadi (${got.s} / ${b.size} bayt). Qayta urinib ko'ring.` };
    await env.DB.prepare("UPDATE tb_books SET size = ?, pages = ?, cover = ?, ready = 1 WHERE id = ?").bind(Number(b.size), Number(b.pages) || 0, String(b.cover || "").slice(0, 120000) || null, id).run();
    // betlar matni, mundarija va tavsiflar — serverda (telefon brauzeri og'ir ishni qilmaydi)
    const bk = await env.DB.prepare("SELECT cat FROM tb_books WHERE id = ?").bind(id).first();
    if (env.BOOKS && env.ADMIN_ID && bk?.cat != null) {
      await env.BOOKS.create({ params: { book: id, cat: bk.cat, chat: Number(env.ADMIN_ID), redo: true } });
      return { ok: true, server: true };
    }
    return { ok: true };
  }
  if (action === "book_meta") {
    await env.DB.prepare("UPDATE tb_books SET sinf = ?, fan = ?, title = ?, authors = ?, kind = ? WHERE id = ?").bind(S(b.sinf), S(b.fan), S(b.title), S(b.authors), S(b.kind || "Darslik"), id).run();
    return { ok: true };
  }
  if (action === "book_cover") {
    const c = String(b.cover || ""); if (!c.startsWith("data:image/jpeg;base64,") || c.length > 120000) return { error: "Muqova noto'g'ri" };
    await env.DB.prepare("UPDATE tb_books SET cover = ? WHERE id = ?").bind(c, id).run(); return { ok: true };
  }
  if (action === "book_cat") {
    const cat = b.cat === "" || b.cat == null ? null : Number(b.cat), c = cat != null ? CATALOG[cat] : null;
    if (cat != null && !c) return { error: "Katalogda topilmadi" };
    await env.DB.prepare("UPDATE tb_books SET cat = ?, sinf = COALESCE(?, sinf), fan = COALESCE(?, fan) WHERE id = ?").bind(cat, c ? String(c[0]) : null, c ? c[2] : null, id).run();
    return { ok: true };
  }
  if (action === "book_toc_get") {
    const rows = (await env.DB.prepare("SELECT num, title, page_from, chapter FROM tb_topics WHERE book_id = ? ORDER BY ord").bind(id).all()).results || [];
    return { ok: true, text: rows.map(t => [t.num || "", t.title, t.page_from || "", t.chapter || ""].join(" | ")).join("\n") };
  }
  if (action === "book_toc") { // mundarijani qo'lda tuzatish: «§ | nom | bet | bob» har qatorda
    const tops = String(b.text || "").split("\n").map(l => l.split("|").map(S)).filter(a => a.length >= 3 && a[1] && Number(a[2]) > 0)
      .map(a => ({ num: a[0].slice(0, 12), title: a[1].slice(0, 200), page: Number(a[2]), chapter: (a[3] || "").slice(0, 160) })).sort((x, y) => x.page - y.page);
    if (!tops.length) return { error: "Qatorlar «§1 | Mavzu nomi | 12 | Bob nomi» ko'rinishida bo'lsin" };
    const pages = (await env.DB.prepare("SELECT page, text FROM tb_pages WHERE book_id = ? ORDER BY page").bind(id).all()).results || [];
    const byPage = Object.fromEntries(pages.map(p => [p.page, p.text || ""])), last = pages.length ? pages[pages.length - 1].page : tops[tops.length - 1].page;
    const old = Object.fromEntries(((await env.DB.prepare("SELECT title, summary, keys FROM tb_topics WHERE book_id = ?").bind(id).all()).results || []).map(r => [r.title, r]));
    await env.DB.prepare("DELETE FROM tb_topics WHERE book_id = ?").bind(id).run();
    const st = tops.map((t, i) => { const to = Math.max(t.page, (tops[i + 1]?.page || last + 1) - 1); let text = ""; for (let p = t.page; p <= to && text.length < 30000; p++) text += (byPage[p] || "") + "\n";
      const o = old[t.title]; return env.DB.prepare("INSERT INTO tb_topics (book_id, ord, num, chapter, title, text, page_from, page_to, summary, keys) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, i + 1, t.num, t.chapter, t.title, text.slice(0, 30000), t.page, to, o?.summary ?? null, o?.keys ?? null); });
    for (let i = 0; i < st.length; i += 40) await env.DB.batch(st.slice(i, i + 40));
    return { ok: true, n: tops.length };
  }
  if (action === "book_del") {
    await env.DB.batch(["tb_chunks", "tb_pages", "tb_topics"].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE book_id = ?`).bind(id)).concat(env.DB.prepare("DELETE FROM tb_books WHERE id = ?").bind(id)));
    return { ok: true };
  }
  if (action === "book_topics") { // mavzular: avval darslikning o'z MUNDARIJASIdan, topilmasa — betlar bo'yicha
    const pages = (await env.DB.prepare("SELECT page, text FROM tb_pages WHERE book_id = ? ORDER BY page").bind(id).all()).results || [];
    const withText = pages.filter(p => (p.text || "").length > 40);
    if (!pages.length && env.BOOKS && env.ADMIN_ID) { // betlar matni umuman o'qilmagan (yuklash chala qolgan) — serverda qayta o'qiymiz
      const bk = await env.DB.prepare("SELECT cat FROM tb_books WHERE id = ?").bind(id).first();
      const has = await env.DB.prepare("SELECT COUNT(*) AS c FROM tb_chunks WHERE book_id = ?").bind(id).first();
      if (bk?.cat != null && has?.c) { await env.BOOKS.create({ params: { book: id, cat: bk.cat, chat: Number(env.ADMIN_ID), reprocess: true } }); return { error: "Bu darslik betlari hali o'qilmagan ekan — serverda o'qish boshlandi. 3–5 daqiqada bot xabar beradi va mavzular o'zi ajratiladi." }; }
    }
    if (withText.length < 5) return { error: "Darslikdan matn olinmadi — u skanerlangan (rasm) bo'lishi mumkin. Mavzularni qo'lda kiritish kerak." };
    let tops = await tocTopics(env, pages), how = "mundarija";
    if (!tops || tops.length < 3) {
      how = "betlar";
      const lines = withText.map(p => `[${p.page}] ${String(p.text).replace(/\s+/g, " ").slice(0, 170)}`).join("\n");
      const d = await llmJson(env, { maxTokens: 12000, prompt: `Quyida maktab darsligining har bir sahifasi boshlanishi berilgan ([sahifa raqami] matn). Darslikdagi har bir DARS MAVZUSI (paragraf, §, "N-mavzu", "N-dars") qaysi sahifada BOSHLANISHINI aniqla. Faqat sarlavhali yangi mavzular; savollar, topshiriqlar, rubrikalar («Bilasizmi?», «Savol va topshiriqlar», «Amaliy ish» ichidagi bandlar), rasmlar izohi mavzu EMAS. Mundarija, so'zboshi, adabiyotlar, lug'at, javoblar — kiritilmasin. Bob nomini "chapter"ga yoz.
JSON: {"topics":[{"page":12,"num":"§3","title":"Mavzu nomi","chapter":"I bob. ..."}]} — sahifa tartibida.
SAHIFALAR:
${lines.slice(0, 60000)}` });
      tops = (d?.topics || []).map(t => ({ page: Number(t.page) || 0, num: S(t.num).slice(0, 16), title: S(t.title).slice(0, 200), chapter: S(t.chapter).slice(0, 160) })).filter(t => t.page && t.title).sort((a, b) => a.page - b.page);
    }
    if (!tops || tops.length < 2) return { error: "Mavzularni aniqlab bo'lmadi. Qayta urinib ko'ring yoki mundarijani qo'lda kiriting." };
    const byPage = Object.fromEntries(pages.map(p => [p.page, p.text || ""])), last = pages.length ? pages[pages.length - 1].page : 0;
    const old = Object.fromEntries(((await env.DB.prepare("SELECT title, summary, keys FROM tb_topics WHERE book_id = ?").bind(id).all()).results || []).map(r => [r.title, r]));
    await env.DB.prepare("DELETE FROM tb_topics WHERE book_id = ?").bind(id).run();
    const st = tops.map((t, i) => { const to = Math.max(t.page, (tops[i + 1]?.page || last + 1) - 1); let text = ""; for (let p = t.page; p <= to && text.length < 30000; p++) text += (byPage[p] || "") + "\n";
      const o = old[t.title]; return env.DB.prepare("INSERT INTO tb_topics (book_id, ord, num, chapter, title, text, page_from, page_to, summary, keys) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, i + 1, t.num, t.chapter, t.title, text.slice(0, 30000), t.page, to, o?.summary ?? null, o?.keys ?? null); });
    for (let i = 0; i < st.length; i += 40) await env.DB.batch(st.slice(i, i + 40));
    return { ok: true, n: tops.length, how };
  }
  if (action === "book_sum") { // 3 tadan mavzuga qisqa tavsif va tushunchalar
    const rows = (await env.DB.prepare("SELECT id, title, text FROM tb_topics WHERE book_id = ? AND summary IS NULL ORDER BY ord LIMIT 3").bind(id).all()).results || [];
    await Promise.all(rows.map(async r => {
      let d = null; try { d = await llmJson(env, { maxTokens: 1500, prompt: `Darslik mavzusi: «${r.title}». Matn asosida o'qituvchi uchun: "summary" — mavzu nimalar haqida ekanini 2-3 gapda O'Z SO'ZLARING bilan yoz (matnni ko'chirma); "keys" — 5-8 ta asosiy tushuncha, shaxs, sana yoki joy (qisqa). O'zbek tilida (lotin).
JSON: {"summary":"...","keys":["..."]}
MATN:
${String(r.text || "").slice(0, 9000)}` }); } catch {}
      await env.DB.prepare("UPDATE tb_topics SET summary = ?, keys = ? WHERE id = ?").bind(S(d?.summary).slice(0, 700) || "", JSON.stringify((d?.keys || []).map(S).filter(Boolean).slice(0, 10)), r.id).run();
    }));
    const left = (await env.DB.prepare("SELECT COUNT(*) AS c FROM tb_topics WHERE book_id = ? AND summary IS NULL").bind(id).first())?.c || 0;
    return { ok: true, left };
  }
  return null;
}


// ---------------- Mundarija (TOC) asosida mavzularni aniqlash ----------------
const S = v => String(v ?? "").trim();
const nz = x => String(x || "").toLowerCase().replace(/[ʻʼ’‘`´']/g, "").replace(/[^\p{L}\p{N}]+/gu, "");
const DOTLINE = /(\.{4,}|…{2,}|_{4,})\s*\d{0,3}\s*$/;
const NUMLINE = /\S\s*(\.{3,}|…+|\s{2,})\s*\d{1,3}\s*$/;
export function findToc(pages) {
  const n = pages.length;
  const score = p => { const L = String(p.text || "").split("\n"); return { dots: L.filter(l => DOTLINE.test(l.trim())).length, nums: L.filter(l => NUMLINE.test(l.trim())).length, kw: /mundarija|мундарижа|содержание|оглавление|mundarija/.test(nz(p.text).slice(0, 400)) }; };
  const sc = pages.map(p => ({ p, ...score(p) }));
  const good = x => x.dots + x.nums >= 4;
  const pos = i => i < 12 || i >= n - 15; // mundarija odatda boshida yoki oxirida
  let start = sc.findIndex((x, i) => x.kw && pos(i) && good(x));
  if (start < 0) { let best = -1, bs = 0; sc.forEach((x, i) => { if (pos(i) && x.dots + x.nums >= 6 && x.dots + x.nums > bs) { bs = x.dots + x.nums; best = i; } }); start = best; while (start > 0 && pos(start - 1) && good(sc[start - 1])) start--; }
  if (start < 0) return null;
  const out = [sc[start].p]; for (let i = start + 1; i < n && good(sc[i]); i++) out.push(sc[i].p);
  return out;
}
// Bosma bet raqami → PDF sahifa: ko'p sahifalarda raqam matn boshida yoki oxirida turadi
function pageOffset(pages) {
  const votes = {};
  for (const p of pages) {
    const t = String(p.text || "").trim(); const m = t.match(/^(\d{1,3})(?=\s)/) || t.match(/\s(\d{1,3})$/);
    if (m) { const off = p.page - Number(m[1]); if (Math.abs(off) < 40) votes[off] = (votes[off] || 0) + 1; }
  }
  const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 5 ? Number(best[0]) : null;
}
export function parseToc(text) {
  const SKIP = /^(mundarija|so.?z\s?boshi|foydalanilgan|adabiyotlar|lug.?at|javoblar|ilova|respublika|ta.?lim markazi|test javob|shartli belgi)|atamalar izohi|izohli lug/i;
  const LEADER = /[.…_]{3,}\s*([0-9Il]{1,3}|no)?\s*$/;
  const TAILNUM = /\S\s{2,}(\d{1,3})\s*$/;
  const CHAP = /(^|\s)(BOB|BO.?LI\s*M|QISM|БОБ|РАЗДЕЛ)(\s|\.|$)/i;
  const clean = s => String(s).replace(/Ò/g, "T").replace(/ò/g, "t").replace(/\s+/g, " ").replace(/\s*([‘’ʻʼ'])\s*/g, "$1").replace(/(^|\s)0(?=[‘’ʻʼ'])/g, "$1O").replace(/“\s+/g, "“").replace(/\s+”/g, "”").replace(/\s+([,.:;!?])/g, "$1").replace(/\(\s+/g, "(").replace(/[.…_]{2,}.*$/, "").replace(/\s*-\s*$/, "").replace(/[\s*\\,;:.]+$/, "").replace(/(^|\.\s)(\p{Ll})\s(?=\p{Ll}{2})/gu, (m, a, c) => a + c.toUpperCase()).trim();
  const pnum = t => { if (!t) return 0; const n = Number(String(t).replace(/[Il]/g, "1")); return n > 0 && n < 1000 ? n : 0; };
  const upperish = s => { const L = s.replace(/[^\p{L}]/gu, ""); return L.length >= 4 && L.replace(/[^\p{Lu}]/gu, "").length / L.length > 0.8; };
  const lines = String(text).split("\n").map(l => l.replace(/ /g, " ")).filter(l => l.trim());
  const items = []; let chapter = "", buf = [], pendingChap = "", lastChap = false, newChap = false;
  const descLine = l => /^\s*[“"«(]/.test(l) || /^\s*\p{Ll}/u.test(l) && !buf.length;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], l = raw.trim();
    if (/^\d{1,3}$/.test(l) || /^m\s*u\s*n\s*d\s*a\s*r\s*i\s*j\s*a$/i.test(l.replace(/\s+/g, " ")) || /^[IVX]{1,4}$/.test(l)) continue;
    const lead = l.match(LEADER), tail = !lead && raw.match(TAILNUM);
    if (CHAP.test(l) || (!lead && upperish(l))) { // bob / bo'lim sarlavhasi
      let c = clean(l.replace(LEADER, "").replace(/\s+(\d{1,3}|no|[Il]{1,3})\s*$/, "")).replace(/^(?![IVX]+[\s.])\S\s+(?=\p{Lu}[\p{Lu}‘’']{1})/u, "");
      if (/^(BOB|BO.?LIM)$/i.test(c)) { pendingChap = c; continue; }
      if (/BO.?LI\s*M/i.test(l) && !/BOB/i.test(l)) { buf = []; continue; } // bo'lim — bobdan yuqori daraja, bob nomi keyin keladi
      newChap = true; chapter = clean(pendingChap ? `${pendingChap} ${c}` : (lastChap && chapter ? `${chapter} ${c}` : c)); pendingChap = ""; buf = []; lastChap = true; continue;
    }
    if (lead || tail) {
      lastChap = false;
      let part = lead ? l.slice(0, lead.index) : raw.slice(0, raw.length - tail[0].length + 1);
      // oldingi qatorlar: tavsif (oldingi mavzuga) yoki sarlavha boshlanishi
      const head = [];
      const shortEntry = part.replace(/[.…_\s]+$/, "").trim().length < 32; // «Abdusaid Ko'chimov ....39» kabi qisqa (muallif) qator — oldingi qatorlar oldingi mavzu tavsifi
      for (const b of buf) { if (items.length && !head.length && (/^\s*[“"«(]/.test(b) || (shortEntry && !newChap && !/-\s*$/.test(b) && !/^\s*\d|§|^\s*(eslang|takrorla)/i.test(b) && items[items.length - 1].pp))) items[items.length - 1].desc.push(b); else head.push(b); }
      let title = clean([...head.filter(h => h.trim().length > 30 || /-\s*$/.test(h)), part].join(" ").replace(/(\p{L})-\s+(?=\p{Ll})/gu, "$1"));
      buf = [];
      let num = "";
      const m = title.match(/^(§\s*\d{1,3}\.?|\d{1,3}\s*-\s*§\.?|\d{1,3}(?:\s*-\s*\d{1,3})?\s*-\s*(?:mavzu|dars)\s*[:.]?|\d{1,3}\s*[.)])\s*/i);
      if (m) { num = m[1].replace(/\s+/g, "").replace(/[.:]$/, ""); title = title.slice(m[0].length).trim(); }
      if (!title || SKIP.test(title)) continue;
      const pp = pnum(lead ? lead[1] : tail[1]), pv = items[items.length - 1];
      if (!num && pv && pv.num && pp && pv.pp === pp && title.length < 60) { pv.title = `${pv.title} ${title}`; continue; } // bo'lingan sarlavha davomi
      items.push({ num, title, chapter, pp, desc: [] }); newChap = false;
      continue;
    }
    buf.push(l);
  }
  // oxirgi mavzudan keyingi tavsif qatorlari
  for (const b of buf) if (items.length && /^\s*[“"«(]/.test(b)) items[items.length - 1].desc.push(b);
  const sent = c => c ? c.charAt(0) + c.slice(1).toLowerCase() : "";
  for (const t of items) if (/^(eslang|takrorla(sh|ng)|matnli masalalar|masalalar yechish|o.?ylab ko.?ring|mashqlar|test(lar)?)\b/i.test(t.title) && t.chapter && !t.desc.length) t.title = `${t.title} (${sent(t.chapter.replace(/^[IVX]+\s*\.?\s*BOB\.?\s*/i, ""))})`;
  return items.map(t => ({ num: t.num, title: (t.desc.length ? `${t.title}: ${clean(t.desc.join(" "))}` : t.title).slice(0, 200), chapter: t.chapter.slice(0, 160), pp: t.pp }));
}

async function tocTopics(env, pages) {
  const toc = findToc(pages); if (!toc) return null;
  const tocSet = new Set(toc.map(p => p.page));
  const parsed = parseToc(toc.map(p => p.text).join("\n"));
  const d = parsed.length >= 5 ? { items: parsed.map(t => ({ ...t, page: t.pp })) } : await llmJson(env, { maxTokens: 12000, prompt: `Quyida maktab darsligining MUNDARIJASI (PDF dan olingan matn, qatorlar buzilgan bo'lishi mumkin). Uni tartibli ro'yxatga aylantir.
Qoidalar:
- Faqat DARS MAVZULARINI kirit: paragraflar (§), "N-mavzu", "N-dars", "Kirish", amaliy/laboratoriya mashg'ulotlari, takrorlash darslari, masalalar yechish darslari.
- Kiritma: "Mundarija", "So'zboshi", "Foydalanilgan adabiyotlar", "Lug'at", "Javoblar", "Ilovalar", bo'lim/bob sarlavhalarining o'zi.
- Bob/bo'lim sarlavhasini (masalan "I BOB. MODDALAR") keyingi mavzularning "chapter" maydoniga yoz.
- Bir necha qatorga bo'lingan sarlavhani bitta qilib qo'sh. Matndagi OCR xatolarini (masalan "u glevodlar" → "Uglevodlar", "o qsillar" → "Oqsillar") tuzat, lekin mazmunni o'zgartirma.
- "num": kitobdagi raqami qanday bo'lsa ("§21", "3-mavzu", "2-3-mavzu", "1-dars", "5"), yo'q bo'lsa "".
- "page": mundarijadagi bet raqami (son). Bet raqami ko'rsatilmagan bo'lsa — null.
JSON: {"items":[{"num":"§1","title":"...","chapter":"I bob. ...","page":5}]}
MUNDARIJA:
${toc.map(p => p.text).join("\n").slice(0, 24000)}` });
  let items = (d?.items || []).map(t => ({ num: S(t.num).slice(0, 16), title: S(t.title).replace(/\s*\.{3,}.*$/, "").slice(0, 200), chapter: S(t.chapter).slice(0, 160), pp: Number(t.page) || 0 })).filter(t => t.title && !/^(mundarija|so.?zboshi|foydalanilgan|lug.?at|javoblar|ilova)/i.test(t.title));
  if (items.length < 3) return null;
  const body = pages.filter(p => !tocSet.has(p.page)), nzText = Object.fromEntries(body.map(p => [p.page, nz(p.text)]));
  const has = (pg, t) => { const k = nz(t.title).slice(0, 22); return k.length >= 6 && (nzText[pg] || "").includes(k); };
  const lastPage = pages[pages.length - 1].page;
  let off = pageOffset(body);
  if (off == null) { // sarlavhalarni matndan topib, siljishni aniqlaymiz
    const v = {}; for (const t of items.filter(t => t.pp)) for (const p of body) if (Math.abs(p.page - t.pp) < 40 && has(p.page, t)) { v[p.page - t.pp] = (v[p.page - t.pp] || 0) + 1; break; }
    const b = Object.entries(v).sort((a, b) => b[1] - a[1])[0]; off = b ? Number(b[0]) : 0;
  }
  let prev = 0;
  for (const t of items) {
    let pg = 0;
    if (t.pp) { const e = t.pp + off; pg = [e, e + 1, e - 1, e + 2].find(x => has(x, t)) || e; }
    else { const f = body.find(p => p.page > prev && has(p.page, t)); pg = f ? f.page : 0; }
    if (pg < 1 || pg > lastPage || tocSet.has(pg)) pg = 0;
    t.page = pg; if (pg) prev = pg;
  }
  // bet topilmaganlarini qo'shnilari orasiga joylash
  items.forEach((t, i) => { if (!t.page) { const a = items.slice(0, i).reverse().find(x => x.page)?.page || 1; t.page = a; } });
  items = items.filter((t, i) => i === 0 || t.page >= items[i - 1].page);
  return items.map(t => ({ page: t.page, num: t.num, title: t.title, chapter: t.chapter }));
}
