// Darsliklar PDF fayllari: R2 (FILES) — asosiy joy; D1 dagi eski 1 MB lik bo'laklar (tb_chunks) — vaqtinchalik zaxira.
// Ko'chirish cron'da o'zi bajariladi: avval R2 ga nusxa (hajmi tekshiriladi), 24 soatdan keyin D1 dagi bo'laklar o'chiriladi.
import { nowLocal } from "./util.js";

const CHUNK = 1048576;
export const bookKey = id => `books/${id}.pdf`;

const head = async (env, id) => env.FILES ? await env.FILES.head(bookKey(id)).catch(() => null) : null;

// Faylning hajmi va qayerdaligi
export async function bookSize(env, id) {
  const h = await head(env, id);
  if (h) return { size: h.size, r2: true };
  const g = await env.DB.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(length(data)), 0) AS s FROM tb_chunks WHERE book_id = ?").bind(id).first();
  return { size: Number(g?.s) || 0, chunks: Number(g?.c) || 0, r2: false };
}

// Butun fayl (max dan katta bo'lsa — null)
export async function bookBytes(env, id, max = Infinity) {
  if (env.FILES) {
    const o = await env.FILES.get(bookKey(id)).catch(() => null);
    if (o) { if (o.size > max) return null; return new Uint8Array(await o.arrayBuffer()); }
  }
  const g = await env.DB.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(length(data)), 0) AS s FROM tb_chunks WHERE book_id = ?").bind(id).first();
  const size = Number(g?.s) || 0; if (!size || size > max) return null;
  const out = new Uint8Array(size); let o = 0;
  for (let n = 0; n < (g.c || 0); n++) { // bittadan: D1 javobi JSON, katta bo'lib ketmasin
    const r = await env.DB.prepare("SELECT data FROM tb_chunks WHERE book_id = ? AND n = ?").bind(id, n).first();
    if (r?.data) { const u = new Uint8Array(r.data); out.set(u.subarray(0, Math.min(u.length, size - o)), o); o += u.length; }
  }
  return o >= size ? out : out.subarray(0, o);
}

// Faylning bir qismi [start, end] (end kiradi)
export async function bookRange(env, id, start, end) {
  if (env.FILES) {
    const o = await env.FILES.get(bookKey(id), { range: { offset: start, length: end - start + 1 } }).catch(() => null);
    if (o) return new Uint8Array(await o.arrayBuffer());
  }
  const c0 = Math.floor(start / CHUNK), c1 = Math.floor(end / CHUNK);
  const rows = (await env.DB.prepare("SELECT n, data FROM tb_chunks WHERE book_id = ? AND n BETWEEN ? AND ? ORDER BY n").bind(id, c0, c1).all()).results || [];
  const out = new Uint8Array(end - start + 1); let o = 0;
  for (const r of rows) { const d = new Uint8Array(r.data), base = r.n * CHUNK, a = Math.max(start - base, 0), z = Math.min(end - base + 1, d.length); out.set(d.subarray(a, z), o); o += z - a; }
  return o === out.length ? out : out.subarray(0, o);
}

// Butun fayl oqim sifatida (yuklab olish / to'liq ko'rish)
export async function bookStream(env, id, size) {
  if (env.FILES) { const o = await env.FILES.get(bookKey(id)).catch(() => null); if (o) return o.body; }
  const { readable, writable } = new TransformStream(); const w = writable.getWriter();
  (async () => { for (let n = 0; n * CHUNK < size; n++) { const r = await env.DB.prepare("SELECT data FROM tb_chunks WHERE book_id = ? AND n = ?").bind(id, n).first(); if (!r) break; await w.write(new Uint8Array(r.data)); } await w.close(); })().catch(() => w.abort());
  return readable;
}

// Yangi faylni saqlash: R2 bo'lsa — R2 ga (D1 bo'laklari o'chiriladi), bo'lmasa — eskicha D1 ga
export async function bookPut(env, id, buf) {
  if (env.FILES) {
    await env.FILES.put(bookKey(id), buf, { httpMetadata: { contentType: "application/pdf" } });
    const h = await head(env, id);
    if (h?.size === buf.length) {
      await env.DB.prepare("DELETE FROM tb_chunks WHERE book_id = ?").bind(id).run();
      await env.DB.prepare("UPDATE tb_books SET r2 = ? WHERE id = ?").bind(nowLocal(), id).run().catch(() => {});
      return true;
    }
  }
  await env.DB.prepare("DELETE FROM tb_chunks WHERE book_id = ?").bind(id).run();
  for (let n = 0; n * CHUNK < buf.length; n++) await env.DB.prepare("INSERT INTO tb_chunks (book_id, n, data) VALUES (?, ?, ?)").bind(id, n, buf.subarray(n * CHUNK, (n + 1) * CHUNK)).run();
  return true;
}

export async function bookDelete(env, id) {
  if (env.FILES) await env.FILES.delete(bookKey(id)).catch(() => {});
}

// Cron: D1 dagi darsliklarni R2 ga ko'chirish (har safar 2 tadan) va 24 soatdan keyin eski bo'laklarni tozalash
export async function r2Migrate(env) {
  if (!env.FILES) return { off: true };
  const done = [], cleaned = [];
  const todo = (await env.DB.prepare("SELECT id, size FROM tb_books WHERE ready = 1 AND r2 IS NULL AND size > 0 ORDER BY id LIMIT 2").all().catch(() => ({ results: [] }))).results || [];
  for (const b of todo) {
    const h = await head(env, b.id);
    if (h?.size === Number(b.size)) { await env.DB.prepare("UPDATE tb_books SET r2 = ? WHERE id = ?").bind(nowLocal(), b.id).run(); done.push(b.id); continue; }
    const buf = await bookBytes(env, b.id);
    if (!buf || buf.length !== Number(b.size)) { console.log("r2Migrate: hajm mos emas", b.id, buf?.length, b.size); continue; }
    await env.FILES.put(bookKey(b.id), buf, { httpMetadata: { contentType: "application/pdf" } });
    const h2 = await head(env, b.id);
    if (h2?.size === buf.length) { await env.DB.prepare("UPDATE tb_books SET r2 = ? WHERE id = ?").bind(nowLocal(), b.id).run(); done.push(b.id); }
  }
  // tozalash: R2 dagi nusxa 24 soatdan beri ishlab turgan va hajmi to'g'ri bo'lsa
  const cut = new Date(Date.now() + 5 * 3600e3 - 24 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
  const old = (await env.DB.prepare("SELECT b.id, b.size FROM tb_books b WHERE b.r2 IS NOT NULL AND b.r2 < ? AND EXISTS (SELECT 1 FROM tb_chunks c WHERE c.book_id = b.id) LIMIT 1").bind(cut).all().catch(() => ({ results: [] }))).results || [];
  for (const b of old) {
    const h = await head(env, b.id);
    if (h?.size === Number(b.size)) { await env.DB.prepare("DELETE FROM tb_chunks WHERE book_id = ?").bind(b.id).run(); cleaned.push(b.id); }
  }
  if (done.length || cleaned.length) console.log("r2Migrate", { done, cleaned });
  return { done, cleaned };
}
