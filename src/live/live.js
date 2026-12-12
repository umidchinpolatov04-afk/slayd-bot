// Jonli sinf rejimi (Kahoot kabi): o'qituvchi ekranida savol va reyting, o'quvchilar telefondan javob beradi.
// Har bir xona — alohida Durable Object (WebSocket bilan). Manzillar:
//   /live            — kodni kiritish sahifasi (o'quvchi)
//   /live/<kod>      — o'quvchi sahifasi
//   /live/host/<kod>?t=... — o'qituvchi (doska) sahifasi
//   /live/ws/<kod>   — WebSocket
import { DurableObject } from "cloudflare:workers";
import HOST_HTML from "./host.html";
import PLAY_HTML from "./play.html";
import QRLIB from "./qrlib.txt";
import { attachGameImages } from "../gameimg.js";

const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
async function sign(env, s) {
  const k = await crypto.subtle.importKey("raw", enc.encode(env.BOT_TOKEN || "x"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(s))).slice(0, 24);
}
export const hostToken = (env, code) => sign(env, `live:${code}`);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const S = v => String(v ?? "").trim();

// O'yin yoki test ma'lumotidan 4 variantli savollar ro'yxati
export function liveQuestions(kind, d, game, base = "") {
  // Bazadagi portret/obyekt rasmlari (bo'lsa) savolga qo'shiladi: d nusxasiga yoziladi
  d = JSON.parse(JSON.stringify(d || {}));
  if (base && kind !== "test") attachGameImages(game, d, { base, topic: `${d.title || ""} ${d.subtitle || ""}` });
  const mk = (q, correct, wrong, img) => {
    const w = [...new Set(wrong.map(S).filter(x => x && x !== S(correct)))].slice(0, 3);
    if (!S(q) || !S(correct) || w.length < 1) return null;
    const options = shuffle([S(correct), ...w]);
    return { q: S(q), options, answer: options.indexOf(S(correct)), ...(img ? { img } : {}) };
  };
  const fromPool = (list, qf, af) => list.map((x, i) => mk(qf(x), af(x), shuffle(list.filter((_, j) => j !== i).map(af)).slice(0, 3), x.img));
  let qs = [];
  if (kind === "test") qs = (d.questions || []).filter(q => Array.isArray(q.options) && q.options.length >= 2).map(q => mk(q.q, q.options[q.answer] ?? q.options[0], q.options.filter((_, i) => i !== q.answer)));
  else switch (game) {
    case "kim": qs = [...(d.easy || []), ...(d.medium || []), ...(d.hard || [])].map(x => mk(x.q, x.correct, x.wrong || [])); break;
    case "boshjoy": qs = (d.items || []).map(x => mk(x.s, x.options?.[x.answer], (x.options || []).filter((_, i) => i !== x.answer))); break;
    case "test": case "sirli": case "charx": case "poyga": case "xo":
    case "arqon": qs = (d.questions || []).map(x => mk(x.q, x.options?.[x.answer], (x.options || []).filter((_, i) => i !== x.answer))); break;
    case "muzey": qs = (d.items || []).map(x => mk(x.q, x.options?.[x.answer], (x.options || []).filter((_, i) => i !== x.answer), x.img)); break;
    case "togri": qs = (d.items || []).map(x => ({ q: S(x.s), options: ["✅ To'g'ri", "❌ Noto'g'ri"], answer: x.t === true || x.t === "true" ? 0 : 1 })); break;
    case "bellashuv": { const all = (d.categories || []).flatMap(c => (c.questions || []).map(q => ({ q: q.q, a: q.a }))); qs = fromPool(all, x => x.q, x => x.a); break; }
    case "kartochka": qs = fromPool(d.cards || [], x => x.front, x => x.back); break;
    case "kimmen": qs = fromPool(d.persons || [], x => `Kim bu? ${(x.clues || []).slice(0, 2).join(" ")}`, x => x.name); break;
    case "mojiza": qs = fromPool(d.rounds || [], x => x.clue, x => x.word); break;
    case "moslash": qs = fromPool(d.pairs || [], x => x.a, x => x.b); break;
    case "xronologiya": qs = fromPool(d.events || [], x => `${x.text} — qachon?`, x => x.label); break;
    default: qs = fromPool(d.words || [], x => x.clue, x => x.word); // krossvord, yashirin, plitka
  }
  return shuffle(qs.filter(Boolean)).slice(0, 20);
}

// Yangi xona: kod (5 raqam), savollar DO ichiga yoziladi
export async function createRoom(env, { title, questions, ownerId }) {
  for (let i = 0; i < 6; i++) {
    const code = String(10000 + Math.floor(Math.random() * 90000));
    const stub = env.LIVE.get(env.LIVE.idFromName(code));
    const r = await stub.fetch("https://do/init", { method: "POST", body: JSON.stringify({ code, title, questions, ownerId }) });
    if (r.ok) return { code, token: await hostToken(env, code) };
  }
  throw new Error("Xona ochib bo'lmadi");
}

const html = (s, extra = {}) => new Response(s, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", ...extra } });
export async function handleLive(request, env, url) {
  const parts = url.pathname.split("/").filter(Boolean); // ["live", ...]
  if (parts[1] === "ws" && parts[2]) {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("WebSocket kerak", { status: 426 });
    const code = parts[2].replace(/\D/g, "");
    const role = url.searchParams.get("role") === "host" ? "host" : "player";
    if (role === "host" && url.searchParams.get("t") !== await hostToken(env, code)) return new Response("forbidden", { status: 403 });
    const stub = env.LIVE.get(env.LIVE.idFromName(code));
    const u = new URL("https://do/ws"); u.searchParams.set("role", role);
    u.searchParams.set("name", (url.searchParams.get("name") || "").slice(0, 24)); u.searchParams.set("pid", (url.searchParams.get("pid") || "").slice(0, 40));
    return stub.fetch(new Request(u, request));
  }
  if (parts[1] === "host" && parts[2]) return html(HOST_HTML.replace("/*QRLIB*/", () => QRLIB));
  return html(PLAY_HTML);
}

// ---------------- Xona (Durable Object) ----------------
const LIMIT = 20; // har savolga soniya
export class LiveRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.s = null;
    ctx.blockConcurrencyWhile(async () => { this.s = (await ctx.storage.get("s")) || null; });
  }
  save() { return this.ctx.storage.put("s", this.s); }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/init") {
      if (this.s && Date.now() - this.s.created < 6 * 3600e3) return new Response("band", { status: 409 });
      const b = await request.json();
      this.s = { code: b.code, title: b.title, questions: b.questions, owner: b.ownerId, created: Date.now(), phase: "lobby", qi: -1, startedAt: 0, players: {}, answers: {}, stats: {} };
      await this.save();
      await this.ctx.storage.setAlarm(Date.now() + 8 * 3600e3); // 8 soatdan keyin xona tozalanadi
      return new Response("ok");
    }
    if (url.pathname === "/ws") {
      if (!this.s) return new Response("Xona topilmadi", { status: 404 });
      const pair = new WebSocketPair();
      const role = url.searchParams.get("role");
      let pid = url.searchParams.get("pid") || crypto.randomUUID().slice(0, 8);
      const name = (url.searchParams.get("name") || "").trim().slice(0, 20);
      if (role === "player") {
        if (!name) return new Response("ism kerak", { status: 400 });
        if (!this.s.players[pid]) {
          if (Object.keys(this.s.players).length >= 80) return new Response("xona to'la", { status: 403 });
          this.s.players[pid] = { name, score: 0, streak: 0 };
          await this.save();
        }
      }
      this.ctx.acceptWebSocket(pair[1], [role]);
      pair[1].serializeAttachment({ role, pid });
      this.broadcast();
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    return new Response("not found", { status: 404 });
  }

  async webSocketMessage(ws, raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const a = ws.deserializeAttachment() || {}, s = this.s;
    if (!s) return;
    if (a.role === "host") {
      if (m.t === "next") {
        if (s.qi + 1 >= s.questions.length) { s.phase = "final"; }
        else { s.qi++; s.phase = "question"; s.startedAt = Date.now(); s.answers = {}; await this.ctx.storage.setAlarm(Date.now() + LIMIT * 1000 + 500); }
      } else if (m.t === "reveal" && s.phase === "question") this.reveal();
      else if (m.t === "board" && s.phase === "reveal") s.phase = "board";
      else if (m.t === "end") s.phase = "final";
      if (s.phase === "final" && !s.sent) { s.sent = true; this.ctx.waitUntil(this.report().catch(() => {})); }
      else if (m.t === "kick" && s.players[m.id]) { delete s.players[m.id]; for (const w of this.ctx.getWebSockets("player")) if ((w.deserializeAttachment() || {}).pid === m.id) try { w.close(4001, "kick"); } catch {} }
      else if (m.t === "restart") { s.phase = "lobby"; s.qi = -1; s.answers = {}; s.stats = {}; s.sent = false; for (const p of Object.values(s.players)) { p.score = 0; p.streak = 0; } }
      await this.save(); this.broadcast(); return;
    }
    if (a.role === "player" && m.t === "ans" && s.phase === "question" && s.players[a.pid] && s.answers[a.pid] === undefined) {
      const q = s.questions[s.qi], el = (Date.now() - s.startedAt) / 1000;
      if (el > LIMIT + 1) return;
      const i = Number(m.i), ok = i === q.answer, p = s.players[a.pid];
      p.streak = ok ? p.streak + 1 : 0;
      const pts = ok ? Math.round(500 + 500 * Math.max(0, 1 - el / LIMIT)) + Math.min(p.streak - 1, 3) * 50 : 0;
      p.score += pts; p.last = { ok, pts };
      s.answers[a.pid] = i;
      if (Object.keys(s.answers).length >= Object.keys(s.players).length) this.reveal();
      await this.save(); this.broadcast();
    }
  }
  reveal() {
    const s = this.s; s.phase = "reveal";
    const q = s.questions[s.qi], ans = Object.values(s.answers);
    if (q) { s.stats = s.stats || {}; s.stats[s.qi] = { ok: ans.filter(a => a === q.answer).length, n: Object.keys(s.players).length }; }
    for (const [id, p] of Object.entries(s.players)) if (s.answers[id] === undefined) { p.last = { ok: false, pts: 0, none: true }; p.streak = 0; }
  }
  async alarm() {
    const s = this.s;
    if (!s) return;
    if (Date.now() - s.created > 7.5 * 3600e3) { await this.ctx.storage.deleteAll(); this.s = null; return; }
    if (s.phase === "question" && Date.now() - s.startedAt >= LIMIT * 1000) { this.reveal(); await this.save(); this.broadcast(); }
    await this.ctx.storage.setAlarm(s.created + 8 * 3600e3);
  }
  async webSocketClose(ws) { this.broadcast(); }
  async webSocketError(ws) { this.broadcast(); }

  view(role, pid) {
    const s = this.s, q = s.questions[s.qi], rank = Object.entries(s.players).map(([id, p]) => ({ id, name: p.name, score: p.score, streak: p.streak || 0, pts: (p.last && p.last.pts) || 0 })).sort((a, b) => b.score - a.score);
    // reyting o'zgarishi (Kahoot/Rahoot kabi): oxirgi savoldan oldingi o'rin bilan solishtirish
    if (s.phase !== "question") { const before = rank.map(r => ({ id: r.id, sc: r.score - r.pts })).sort((a, b) => b.sc - a.sc).map(r => r.id); rank.forEach((r, i) => { r.move = before.indexOf(r.id) - i; }); }
    const online = new Set(this.ctx.getWebSockets("player").map(w => (w.deserializeAttachment() || {}).pid));
    const base = { t: "state", phase: s.phase, title: s.title, code: s.code, qi: s.qi, total: s.questions.length, limit: LIMIT, startedAt: s.startedAt, now: Date.now(), answered: Object.keys(s.answers).length, players: rank.length };
    if (role === "host") {
      const counts = q ? q.options.map((_, i) => Object.values(s.answers).filter(a => a === i).length) : [];
      return { ...base, q: q ? { q: q.q, img: q.img || null, options: q.options, answer: ["reveal", "board", "final"].includes(s.phase) ? q.answer : null } : null, counts, hard: s.phase === "final" ? this.hard() : null, rank: rank.slice(0, 50).map(r => ({ ...r, on: online.has(r.id) })) };
    }
    const me = s.players[pid], myRank = rank.findIndex(r => r.id === pid) + 1;
    return { ...base, q: q ? { q: q.q, img: q.img || null, options: q.options, answer: s.phase === "question" ? null : q.answer } : null, pid, me: me ? { name: me.name, score: me.score, rank: myRank, streak: me.streak || 0, move: (rank[myRank - 1] || {}).move || 0, last: s.phase !== "question" ? me.last : null, answered: s.answers[pid] } : null, top: s.phase === "final" ? rank.slice(0, 5) : [] };
  }
  // Eng qiyin savollar: to'g'ri javoblar ulushi bo'yicha (kamidan)
  hard() {
    const s = this.s;
    return Object.entries(s.stats || {}).map(([i, st]) => ({ q: s.questions[i]?.q || "", a: s.questions[i]?.options?.[s.questions[i]?.answer] || "", pct: st.n ? Math.round(st.ok / st.n * 100) : 0 }))
      .sort((a, b) => a.pct - b.pct).slice(0, 3);
  }
  // Natijalarni o'qituvchiga Telegram orqali yuborish (botdan ochilgan xona bo'lsa)
  async report() {
    const s = this.s; if (!s?.owner || !this.env.BOT_TOKEN) return;
    const rank = Object.values(s.players).sort((a, b) => b.score - a.score);
    const st = Object.values(s.stats || {}), avg = st.length ? Math.round(st.reduce((t, x) => t + (x.n ? x.ok / x.n : 0), 0) / st.length * 100) : 0;
    const medal = ["🥇", "🥈", "🥉"];
    const text = `🔴 Jonli bellashuv yakunlandi: «${s.title}»\n\n👥 Qatnashdi: ${rank.length} o'quvchi · o'rtacha to'g'ri javob: ${avg}%\n\n🏆 G'oliblar:\n${rank.slice(0, 5).map((p, i) => `${medal[i] || `${i + 1}.`} ${p.name} — ${p.score} ball`).join("\n") || "—"}${this.hard().length ? `\n\n⚠️ Sinf eng ko'p xato qilgan savollar:\n${this.hard().map(h => `• ${h.q.slice(0, 120)} — ${h.pct}% to'g'ri (javob: ${h.a})`).join("\n")}` : ""}`;
    await fetch(`https://api.telegram.org/bot${this.env.BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: s.owner, text: text.slice(0, 4000) }) });
  }
  broadcast() {
    if (!this.s) return;
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() || {};
      try { ws.send(JSON.stringify(this.view(a.role, a.pid))); } catch {}
    }
  }
}

// Tayyor ishdan (o'yin yoki test) jonli xona ochish
export async function roomFromWork(env, workId, userId) {
  if (!env.LIVE) return { error: "Jonli rejim hali ulanmagan" };
  const w = await env.DB.prepare("SELECT id, kind, title, data FROM works WHERE id = ? AND user_id = ?").bind(Number(workId), userId).first();
  if (!w || !["oyin", "test"].includes(w.kind)) return { error: "Faqat o'yin yoki test uchun" };
  let st = null; try { st = JSON.parse(w.data || "null"); } catch {}
  if (!st?.d) return { error: "Bu ish ma'lumotlari saqlanmagan, uni qayta yasang" };
  const base = String((await env.DB.prepare("SELECT v FROM kv WHERE k = 'app:url'").first())?.v || "").replace(/\/app$/, "");
  const questions = liveQuestions(w.kind, st.d, st.opts?.game, base);
  if (questions.length < 3) return { error: "Jonli rejim uchun savollar yetarli emas" };
  const { code, token } = await createRoom(env, { title: st.d.title || w.title, questions, ownerId: userId });
  return { code, host: `/live/host/${code}?t=${token}`, join: `/live/${code}`, n: questions.length };
}

// Katalogdagi ommaviy (yoki havola orqali) o'yinni istalgan o'qituvchi jonli o'ynashi — natija Telegramga yuborilmaydi
export async function roomFromPublic(env, w) {
  if (!env.LIVE) return { error: "Jonli rejim hali ulanmagan" };
  let st = null; try { st = JSON.parse(w.data || "null"); } catch {}
  if (!st?.d || !["oyin", "test"].includes(w.kind)) return { error: "Bu material jonli rejimda o'ynalmaydi" };
  const base = String((await env.DB.prepare("SELECT v FROM kv WHERE k = 'app:url'").first())?.v || "").replace(/\/app$/, "");
  const questions = liveQuestions(w.kind, st.d, st.opts?.game, base);
  if (questions.length < 3) return { error: "Jonli rejim uchun savollar yetarli emas" };
  const { code, token } = await createRoom(env, { title: st.d.title || w.title, questions, ownerId: 0 });
  return { host: `/live/host/${code}?t=${token}` };
}
