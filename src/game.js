// Sinf o'yinlari: shablonlar (src/games/*.html), AI topshiriqlari va ma'lumotni tekshirish.
// Har bir o'yin oflayn ishlaydigan bitta HTML fayl bo'lib chiqadi.
import KIM from "./games/kim.html";
import BELLASHUV from "./games/bellashuv.html";
import ARQON from "./games/arqon.html";
import KROSSVORD from "./games/krossvord.html";
import MOJIZA from "./games/mojiza.html";
import TOGRI from "./games/togri.html";
import KARTOCHKA from "./games/kartochka.html";

const escHtml = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const S = v => String(v ?? "").trim();
const oneWord = w => S(w).replace(/\s+/g, "");

const mcq = arr => (arr || [])
  .filter(x => x && x.q && x.correct && Array.isArray(x.wrong) && x.wrong.length >= 3)
  .map(x => ({ q: S(x.q), correct: S(x.correct), wrong: x.wrong.slice(0, 3).map(S), note: S(x.note) }));

export const GAMES = {
  kim: {
    label: "Kim a'lochi bo'ladi?", icon: "👑", tpl: KIM,
    about: "10 ta bosqichli savol, baholash zinapoyasi (2→5), 50:50 va boshqa yordamlar",
    schema: `Savollar 3 darajada (Blum taksonomiyasi bo'yicha):
- "easy" — 10 ta, BILISH VA ESLAB QOLISH: sanalar, shaxslar, joylar, atamalar.
- "medium" — 11 ta, TUSHUNISH VA QO'LLASH: sabab, jarayon, raqamlar, voqealar mazmuni.
- "hard" — 9 ta, TAHLIL VA STRATEGIYA: nima uchun, qanday oqibat, taqqoslash, baho berish.
Har bir savol: "q" — savol; "correct" — to'g'ri javob; "wrong" — 3 ta ishonarli, lekin aniq noto'g'ri variant (to'g'ri javobga uzunligi va uslubi o'xshash); "note" — 1-2 gaplik metodik izoh.
JSON: {"title":"...","subtitle":"...","easy":[{"q":"...","correct":"...","wrong":["...","...","..."],"note":"..."}],"medium":[...],"hard":[...]}`,
    check(d) {
      const E = mcq(d.easy), M = mcq(d.medium), H = mcq(d.hard);
      if (E.length < 3 || M.length < 4 || H.length < 3) throw new Error("AI yetarlicha savol tuzmadi, qayta urinib ko'ring");
      return { data: { E, M, H }, n: E.length + M.length + H.length };
    },
  },
  bellashuv: {
    label: "Savol-javob bellashuvi", icon: "🏆", tpl: BELLASHUV,
    about: "5 kategoriya × 100–500 ball, jamoalar bellashadi",
    schema: `5 ta kategoriya (mavzuning turli jihatlari: shaxslar, sanalar, joylar, atamalar, voqealar va h.k.), har birida 5 ta savol: "v" — 100, 200, 300, 400, 500 ball (ball oshgani sari savol qiyinlashadi). "q" — savol, "a" — qisqa aniq javob (1-8 so'z). "name" — kategoriya nomi (1-3 so'z).
JSON: {"title":"...","subtitle":"...","categories":[{"name":"...","questions":[{"v":100,"q":"...","a":"..."}]}]}`,
    check(d) {
      const cats = (d.categories || []).map(c => ({ name: S(c.name), questions: (c.questions || []).filter(q => q?.q && q?.a)
        .map((q, i) => ({ v: Number(q.v) || (i + 1) * 100, q: S(q.q), a: S(q.a) })).sort((a, b) => a.v - b.v).slice(0, 5) }))
        .filter(c => c.name && c.questions.length >= 3).slice(0, 6);
      if (cats.length < 3) throw new Error("AI yetarlicha savol tuzmadi, qayta urinib ko'ring");
      return { data: { categories: cats }, n: cats.reduce((s, c) => s + c.questions.length, 0) };
    },
  },
  arqon: {
    label: "Arqon tortish", icon: "🪢", tpl: ARQON,
    about: "2 jamoa: to'g'ri javob arqonni o'z tomoniga tortadi",
    schema: `20 ta tezkor test savoli: "q" — qisqa savol; "options" — 4 ta qisqa variant (1-5 so'z); "answer" — to'g'ri variant indeksi 0-3 (har xil o'rinlarda bo'lsin); "note" — 1 gaplik izoh.
JSON: {"title":"...","subtitle":"...","questions":[{"q":"...","options":["...","...","...","..."],"answer":0,"note":"..."}]}`,
    check(d) {
      const qs = (d.questions || []).filter(q => q?.q && Array.isArray(q.options) && q.options.length >= 2)
        .map(q => ({ q: S(q.q), options: q.options.slice(0, 4).map(S), answer: Math.min(Math.max(Number(q.answer) || 0, 0), Math.min(q.options.length, 4) - 1), note: S(q.note) }));
      if (qs.length < 8) throw new Error("AI yetarlicha savol tuzmadi, qayta urinib ko'ring");
      return { data: { questions: qs }, n: qs.length };
    },
  },
  krossvord: {
    label: "Krossvord", icon: "🧩", tpl: KROSSVORD,
    about: "Mavzu atamalaridan krossvord: ekranda yechiladi yoki chop etiladi",
    schema: `15 ta so'z: mavzuga oid atamalar, shaxslar ismi, joy nomlari. "word" — BITTA so'z, bo'sh joysiz va chiziqchasiz, 3-12 harf (masalan "Samarqand", "Qurultoy", "Temur"); so'zlarda umumiy harflar ko'p bo'lsin. "clue" — krossvord savoli (so'zning o'zini ishlatmasdan, 5-15 so'z).
JSON: {"title":"...","subtitle":"...","words":[{"word":"...","clue":"..."}]}`,
    check(d) {
      const seen = new Set();
      const words = (d.words || []).map(w => ({ word: oneWord(w.word), clue: S(w.clue) }))
        .filter(w => w.word.length >= 3 && w.word.length <= 16 && w.clue && !seen.has(w.word.toUpperCase()) && seen.add(w.word.toUpperCase()));
      if (words.length < 6) throw new Error("AI yetarlicha so'z tuzmadi, qayta urinib ko'ring");
      return { data: { words }, n: words.length };
    },
  },
  mojiza: {
    label: "Mo'jizalar maydoni", icon: "🎡", tpl: MOJIZA,
    about: "Baraban aylantiriladi, harflar ochilib yashirin so'z topiladi",
    schema: `6 ta raund. Har birida: "word" — topiladigan BITTA so'z (bo'sh joysiz, 5-12 harf: atama, shaxs, joy nomi); "clue" — topishmoq uslubidagi savol (so'zni aytmasdan, 10-25 so'z); "note" — 1 gaplik qo'shimcha ma'lumot.
JSON: {"title":"...","subtitle":"...","rounds":[{"word":"...","clue":"...","note":"..."}]}`,
    check(d) {
      const rounds = (d.rounds || []).map(r => ({ word: oneWord(r.word), clue: S(r.clue), note: S(r.note) })).filter(r => r.word.length >= 3 && r.clue);
      if (rounds.length < 3) throw new Error("AI yetarlicha raund tuzmadi, qayta urinib ko'ring");
      return { data: { rounds: rounds.slice(0, 8) }, n: rounds.length };
    },
  },
  togri: {
    label: "To'g'ri yoki noto'g'ri", icon: "⚖️", tpl: TOGRI,
    about: "Tezkor raund: tarixiy tasdiq to'g'rimi yoki noto'g'ri?",
    schema: `20 ta tasdiq: "s" — bitta aniq tasdiq (1 gap); "t" — true (to'g'ri) yoki false (noto'g'ri), taxminan yarmi noto'g'ri bo'lsin (noto'g'rilarida sana, ism yoki joyni o'zgartir); "note" — 1 gaplik izoh: noto'g'ri bo'lsa to'g'risini ayt.
JSON: {"title":"...","subtitle":"...","items":[{"s":"...","t":true,"note":"..."}]}`,
    check(d) {
      const items = (d.items || []).filter(x => x?.s && typeof x.t !== "undefined").map(x => ({ s: S(x.s), t: x.t === true || x.t === "true", note: S(x.note) }));
      if (items.length < 8) throw new Error("AI yetarlicha tasdiq tuzmadi, qayta urinib ko'ring");
      return { data: { items }, n: items.length };
    },
  },
  kartochka: {
    label: "Kartochkalar", icon: "🃏", tpl: KARTOCHKA,
    about: "Ikki tomonli kartochkalar: takrorlash va chop etib kesish uchun",
    schema: `20 ta kartochka: "front" — atama, sana, shaxs yoki qisqa savol (1-8 so'z); "back" — aniq javob yoki izoh (1-2 gap).
JSON: {"title":"...","subtitle":"...","cards":[{"front":"...","back":"..."}]}`,
    check(d) {
      const cards = (d.cards || []).filter(c => c?.front && c?.back).map(c => ({ front: S(c.front), back: S(c.back) }));
      if (cards.length < 6) throw new Error("AI yetarlicha kartochka tuzmadi, qayta urinib ko'ring");
      return { data: { cards }, n: cards.length };
    },
  },
};

// AI javobidan tayyor HTML yasash. opts: { players, teams, mp, watermark }
export function buildGame(gameId, d, opts = {}) {
  const g = GAMES[gameId] || GAMES.kim;
  const { data, n } = g.check(d);
  if (gameId === "kim") data.players = opts.players || 7;
  if (gameId === "bellashuv") data.teams = opts.teams || 3;
  if (gameId === "mojiza") data.players = opts.mp || 3;
  const json = JSON.stringify(data).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ");
  const wm = opts.watermark;
  const html = g.tpl
    .replace("__DATA__", () => json)
    .replace("__TITLE__", () => escHtml((wm ? wm + ": " : "") + d.title))
    .replace("__SUB__", () => (wm ? `<b style="color:#ff8a80">${escHtml(wm)}</b> · ` : "") + escHtml(d.subtitle || d.title))
    .replace("__N__", () => String(opts.players || 7));
  return { html, n };
}

// Eski nom bilan moslik
export const buildGameHtml = (d, opts = {}) => buildGame("kim", { ...d, easy: d.easy, medium: d.medium, hard: d.hard }, opts).html;
