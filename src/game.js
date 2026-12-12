// Sinf o'yinlari: shablonlar (src/games/*.html), AI topshiriqlari va ma'lumotni tekshirish.
// Har bir o'yin oflayn ishlaydigan bitta HTML fayl bo'lib chiqadi.
import { attachGameImages } from "./gameimg.js";
import KIM from "./games/kim.html";
import BELLASHUV from "./games/bellashuv.html";
import ARQON from "./games/arqon.html";
import KROSSVORD from "./games/krossvord.html";
import MOJIZA from "./games/mojiza.html";
import TOGRI from "./games/togri.html";
import KARTOCHKA from "./games/kartochka.html";
import MUZEY from "./games/muzey.html";
import YASHIRIN from "./games/yashirin.html";
import PLITKA from "./games/plitka.html";
import KIMMEN from "./games/kimmen.html";
import SIRLI from "./games/sirli.html";
import CHARX from "./games/charx.html";
import POYGA from "./games/poyga.html";
import MOSLASH from "./games/moslash.html";
import XRONOLOGIYA from "./games/xronologiya.html";
import XO from "./games/xo.html";
import TEST from "./games/test.html";
import GAPTUZ from "./games/gaptuz.html";
import BOSHJOY from "./games/boshjoy.html";

const escHtml = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const S = v => String(v ?? "").trim();
const oneWord = w => S(w).replace(/\s+/g, "");

// 4 variantli test savollari (sirli, charx, poyga, xo uchun umumiy)
const mcqSchema = (n, hint) => `${n} ta test savoli (${hint}): "q" — savol (3-15 so'z); "options" — 4 ta qisqa variant (1-6 so'z); "answer" — to'g'ri variant indeksi 0-3 (har xil o'rinlarda bo'lsin); "note" — 1 gaplik qiziqarli izoh.
JSON: {"title":"...","subtitle":"...","questions":[{"q":"...","options":["...","...","...","..."],"answer":0,"note":"..."}]}`;
const mcqCheck = min => d => {
  const qs = (d.questions || []).filter(q => q?.q && Array.isArray(q.options) && q.options.length >= 2)
    .map(q => ({ q: S(q.q), options: q.options.slice(0, 4).map(S), answer: Math.min(Math.max(Number(q.answer) || 0, 0), Math.min(q.options.length, 4) - 1), note: S(q.note) }));
  if (qs.length < min) throw new Error("AI yetarlicha savol tuzmadi, qayta urinib ko'ring");
  return { data: { questions: qs }, n: qs.length };
};
// Jamoa sonini tanlash mumkin bo'lgan o'yinlar
export const TEAM_GAMES = ["test", "gaptuz", "boshjoy", "bellashuv", "muzey", "yashirin", "plitka", "kimmen", "sirli", "charx", "poyga", "moslash", "xronologiya"];

const mcq = arr => (arr || [])
  .filter(x => x && x.q && x.correct && Array.isArray(x.wrong) && x.wrong.length >= 3)
  .map(x => ({ q: S(x.q), correct: S(x.correct), wrong: x.wrong.slice(0, 3).map(S), note: S(x.note) }));

import { withKit } from "./games/kit.js";
// O'yin kartochkalari uchun 3D rasmlar (public/art/games/card-<id>.webp)
export const CARD_IMG = new Set(["plitka", "kimmen", "charx", "sirli", "poyga", "xo", "moslash", "xronologiya", "test", "boshjoy", "mental", "kim", "bellashuv", "arqon", "krossvord", "togri", "kartochka", "mojiza", "muzey", "yashirin"]);
export const cardImg = id => CARD_IMG.has(id) ? `/art/games/card-${id}.webp` : "";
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
    about: "2 jamoa doskada: har biriga alohida savol, bir vaqtda bosib bellashadi",
    schema: `30 ta tezkor test savoli (ekranda 2 jamoaga alohida-alohida chiqadi, shuning uchun savollar takrorlanmasin va qisqa bo'lsin — 3-12 so'z): "q" — qisqa savol; "options" — 4 ta qisqa variant (1-5 so'z); "answer" — to'g'ri variant indeksi 0-3 (har xil o'rinlarda bo'lsin); "note" — 1 gaplik izoh.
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
    schema: `15 ta so'z: mavzuga oid atamalar, shaxslar ismi, joy nomlari. "word" — BITTA so'z, bo'sh joysiz va chiziqchasiz, 3-12 harf (masalan "Samarqand", "Fotosintez", "Kasr", "Kelishik"); so'zlarda umumiy harflar ko'p bo'lsin. "clue" — krossvord savoli (so'zning o'zini ishlatmasdan, 5-15 so'z).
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
    about: "Tezkor raund: tasdiq to'g'rimi yoki noto'g'ri? Har javobdan keyin izoh",
    schema: `20 ta tasdiq: "s" — bitta aniq tasdiq (1 gap); "t" — true (to'g'ri) yoki false (noto'g'ri), taxminan yarmi noto'g'ri bo'lsin (noto'g'rilarida son, sana, ism, atama yoki joyni o'zgartir); "note" — 1 gaplik izoh: noto'g'ri bo'lsa to'g'risini ayt.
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
  muzey: {
    label: "Muzey yig'amiz", icon: "🏛", tpl: MUZEY,
    about: "Jamoa buyumni tanlaydi, savolga javob berib uni o'z muzeyiga oladi (2–4 jamoa)",
    schema: `12 ta muzey buyumi (mavzuga oid: tarixda — ashyo, obida, hujjat, tanga; biologiyada — hayvon, o'simlik, a'zo; fizika-kimyoda — asbob, modda, element; tillarda — kitob, so'z, qoida va h.k.): "name" — buyum nomi (1-4 so'z); "emoji" — unga mos BITTA emoji; "v" — qiymati: 4 tasi 100, 4 tasi 200, 4 tasi 300 (ball oshgani sari savol qiyinlashadi); "q" — shu buyum yoki mavzu bo'yicha savol; "options" — 4 ta qisqa variant; "answer" — to'g'ri variant indeksi 0-3 (har xil o'rinlarda); "note" — 1 gaplik qiziqarli ma'lumot.
JSON: {"title":"...","subtitle":"...","items":[{"name":"...","emoji":"🏺","v":100,"q":"...","options":["...","...","...","..."],"answer":0,"note":"..."}]}`,
    check(d) {
      const items = (d.items || []).filter(x => x?.name && x?.q && Array.isArray(x.options) && x.options.length >= 2)
        .map((x, i) => ({ name: S(x.name), emoji: S(x.emoji).slice(0, 8) || "🏺", v: [100, 200, 300].includes(Number(x.v)) ? Number(x.v) : [100, 200, 300][Math.floor(i / 4) % 3], q: S(x.q), options: x.options.slice(0, 4).map(S), answer: Math.min(Math.max(Number(x.answer) || 0, 0), Math.min(x.options.length, 4) - 1), note: S(x.note) }))
        .slice(0, 16);
      if (items.length < 6) throw new Error("AI yetarlicha buyum tuzmadi, qayta urinib ko'ring");
      return { data: { items }, n: items.length };
    },
  },
  yashirin: {
    label: "Yashirin so'zlar", icon: "🔤", tpl: YASHIRIN,
    about: "Harflar to'rida mavzu so'zlari yashiringan, har so'zga savol-ishora",
    schema: `10 ta so'z: "word" — BITTA so'z, bo'sh joysiz va chiziqchasiz, 3-10 harf (atama, shaxs, joy nomi); "clue" — shu so'zni topishga yordam beradigan savol-ishora (so'zning o'zini aytmasdan, 5-15 so'z).
JSON: {"title":"...","subtitle":"...","words":[{"word":"...","clue":"..."}]}`,
    check(d) {
      const seen = new Set();
      const words = (d.words || []).map(w => ({ word: oneWord(w.word), clue: S(w.clue) }))
        .filter(w => w.word.length >= 3 && w.word.length <= 12 && w.clue && !seen.has(w.word.toUpperCase()) && seen.add(w.word.toUpperCase())).slice(0, 10);
      if (words.length < 5) throw new Error("AI yetarlicha so'z tuzmadi, qayta urinib ko'ring");
      return { data: { words }, n: words.length };
    },
  },
  plitka: {
    label: "Tarqoq plitkalar", icon: "🧩", tpl: PLITKA,
    about: "Aralash harf plitkalaridan so'z tuziladi, kam ishora — ko'p ball",
    schema: `10 ta so'z: "word" — BITTA so'z, bo'sh joysiz, 4-10 harf (atama, shaxs, joy nomi); "clue" — savol yoki ta'rif (so'zni aytmasdan, 6-15 so'z); "hints" — 2 ta qo'shimcha ishora (masalan davri, kimga tegishli, nechta bo'g'in); "note" — 1 gaplik izoh.
JSON: {"title":"...","subtitle":"...","words":[{"word":"...","clue":"...","hints":["...","..."],"note":"..."}]}`,
    check(d) {
      const seen = new Set();
      const words = (d.words || []).map(w => ({ word: oneWord(w.word), clue: S(w.clue), hints: (Array.isArray(w.hints) ? w.hints : []).slice(0, 3).map(S).filter(Boolean), note: S(w.note) }))
        .filter(w => w.word.length >= 3 && w.word.length <= 12 && w.clue && !seen.has(w.word.toUpperCase()) && seen.add(w.word.toUpperCase())).slice(0, 12);
      if (words.length < 5) throw new Error("AI yetarlicha so'z tuzmadi, qayta urinib ko'ring");
      return { data: { words }, n: words.length };
    },
  },
  kimmen: {
    label: "Kim men?", icon: "❓", tpl: KIMMEN,
    about: "Shaxs yoki tushuncha o'zi haqida 4 ta ishora aytadi, erta topgan jamoa ko'proq ball oladi",
    schema: `6 ta topishmoq-qahramon (mavzuga oid: tarix va adabiyotda — shaxslar; boshqa fanlarda — tushuncha, jism, hayvon, o'simlik, mamlakat, son yoki qoida): "name" — to'liq nomi; "clues" — 4 ta ishora, BIRINCHI SHAXSDA ("Men ... edim" / "Men ...man"), qiyinidan osoniga: 1-ishora juda umumiy, 4-ishora deyarli aniq ko'rsatadi; ishoralarda ismning o'zi bo'lmasin; "note" — 1 gaplik qo'shimcha ma'lumot.
JSON: {"title":"...","subtitle":"...","persons":[{"name":"...","clues":["...","...","...","..."],"note":"..."}]}`,
    check(d) {
      const persons = (d.persons || []).filter(p => p?.name && Array.isArray(p.clues) && p.clues.filter(Boolean).length >= 3)
        .map(p => ({ name: S(p.name), clues: p.clues.filter(Boolean).slice(0, 4).map(S), note: S(p.note) })).slice(0, 8);
      if (persons.length < 3) throw new Error("AI yetarlicha shaxs tuzmadi, qayta urinib ko'ring");
      return { data: { persons }, n: persons.length };
    },
  },
  sirli: {
    label: "Sirli qutilar", icon: "🎁", tpl: SIRLI,
    about: "Quti tanlanadi, savolga javob berilsa ochiladi: ball, ×2, o'g'irlash, bomba, sovg'a…",
    schema: mcqSchema(20, "har xil qiyinlikda, takrorlanmasin"),
    check: mcqCheck(8),
  },
  charx: {
    label: "Omad charxi", icon: "🎡", tpl: CHARX,
    about: "Charx aylantiriladi: 100–500 ball, ×2, bankrot, sovg'a — keyin savol",
    schema: mcqSchema(20, "har xil qiyinlikda, takrorlanmasin"),
    check: mcqCheck(8),
  },
  poyga: {
    label: "Karvon poygasi", icon: "🐪", tpl: POYGA,
    about: "Jamoalar karvoni marra sari: birinchi to'g'ri javob — bir qadam oldinga",
    schema: mcqSchema(25, "qisqa va tez javob beriladigan, takrorlanmasin"),
    check: mcqCheck(10),
  },
  xo: {
    label: "X va O", icon: "⭕", tpl: XO,
    about: "2 jamoa: katak tanlab savolga javob beradi, 3 ta belgini qatorga tizgan yutadi",
    schema: mcqSchema(27, "har xil qiyinlikda, takrorlanmasin"),
    check: mcqCheck(9),
  },
  moslash: {
    label: "Juftini top", icon: "🔗", tpl: MOSLASH,
    about: "Atama va uning jufti (sana, shaxs, ta'rif) moslashtiriladi, tezlik bonusi bilan",
    schema: `15 ta juftlik: "a" — atama, shaxs, sana yoki voqea (1-5 so'z); "b" — uning jufti: ta'rifi, sanasi, asari, joyi yoki natijasi (1-8 so'z). Juftliklar bir-biriga aralashib ketmasin — har "b" faqat bitta "a"ga mos bo'lsin.
JSON: {"title":"...","subtitle":"...","pairs":[{"a":"...","b":"..."}]}`,
    check(d) {
      const seen = new Set();
      const pairs = (d.pairs || []).filter(p => p?.a && p?.b).map(p => ({ a: S(p.a), b: S(p.b) }))
        .filter(p => !seen.has(p.b.toLowerCase()) && seen.add(p.b.toLowerCase())).slice(0, 20);
      if (pairs.length < 5) throw new Error("AI yetarlicha juftlik tuzmadi, qayta urinib ko'ring");
      return { data: { pairs }, n: pairs.length };
    },
  },
  test: {
    label: "Izohli test", icon: "📝", tpl: TEST,
    about: "4 variantli savollar, har javobdan keyin izoh: nega aynan shu javob to'g'ri",
    schema: `15 ta test savoli (osondan qiyinga, takrorlanmasin): "q" — savol (3-20 so'z); "options" — 4 ta variant (1-8 so'z, hammasi ishonarli); "answer" — to'g'ri variant indeksi 0-3 (har xil o'rinlarda bo'lsin); "note" — 1-2 gaplik IZOH: nega aynan shu javob to'g'ri (o'quvchi o'rganadigan qilib).
JSON: {"title":"...","subtitle":"...","questions":[{"q":"...","options":["...","...","...","..."],"answer":0,"note":"..."}]}`,
    check: mcqCheck(5),
  },
  gaptuz: {
    label: "Gap tuzish", icon: "🧱", tpl: GAPTUZ,
    about: "Aralash so'zlardan to'g'ri gap tuziladi: ishora va izoh bilan",
    schema: `12 ta gap (mavzu bo'yicha muhim fikrlar): "s" — to'g'ri tuzilgan bitta gap (5-12 so'z, oxirida nuqta bo'lmasin, so'zlar tartibi aniq bo'lsin); "note" — 1 gaplik izoh yoki qo'shimcha ma'lumot.
JSON: {"title":"...","subtitle":"...","sentences":[{"s":"...","note":"..."}]}`,
    check(d) {
      const sentences = (d.sentences || []).map(x => ({ s: S(x?.s).replace(/[.!?…]+$/, ""), note: S(x?.note) })).filter(x => { const n = x.s.split(/\s+/).length; return n >= 3 && n <= 16; }).slice(0, 20);
      if (sentences.length < 4) throw new Error("AI yetarlicha gap tuzmadi, qayta urinib ko'ring");
      return { data: { sentences }, n: sentences.length };
    },
  },
  boshjoy: {
    label: "Bo'sh joy", icon: "✏️", tpl: BOSHJOY,
    about: "Gapdagi tushib qolgan so'zni variantlardan topish, izoh bilan",
    schema: `15 ta gap: "s" — bitta so'zi (yoki qisqa ibora) "___" bilan almashtirilgan gap (6-18 so'z, "___" faqat bir marta); "options" — 4 ta variant, ulardan bittasi bo'sh joyga mos; "answer" — to'g'ri variant indeksi 0-3; "note" — 1 gaplik izoh.
JSON: {"title":"...","subtitle":"...","items":[{"s":"... ___ ...","options":["...","...","...","..."],"answer":0,"note":"..."}]}`,
    check(d) {
      const items = (d.items || []).filter(x => x?.s && /_{2,}/.test(x.s) && Array.isArray(x.options) && x.options.length >= 2)
        .map(x => ({ s: S(x.s).replace(/_{2,}/, "___"), options: x.options.slice(0, 4).map(S), answer: Math.min(Math.max(Number(x.answer) || 0, 0), Math.min(x.options.length, 4) - 1), note: S(x.note) }));
      if (items.length < 5) throw new Error("AI yetarlicha gap tuzmadi, qayta urinib ko'ring");
      return { data: { items }, n: items.length };
    },
  },
  xronologiya: {
    label: "Tartib tasmasi", icon: "📜", tpl: XRONOLOGIYA,
    about: "Voqealar yoki jarayon bosqichlarini to'g'ri tartibda tasmaga joylash",
    schema: `15 ta voqea yoki bosqich (mavzuga oid): "text" — voqea qisqacha (3-10 so'z, sanasiz!); "label" — ko'rsatiladigan sana yoki bosqich (masalan "1370-yil", "XIV asr oxiri", "3-bosqich"); "n" — tartiblash uchun SON (yil, masalan 1370; miloddan avvalgilar manfiy, masalan -329; tarixiy bo'lmagan mavzuda jarayon bosqichi tartib raqami). Har xil "n" bo'lsin.
JSON: {"title":"...","subtitle":"...","events":[{"text":"...","label":"...","n":1370}]}`,
    check(d) {
      const events = (d.events || []).filter(e => e?.text && e.n != null && !isNaN(Number(e.n)))
        .map(e => ({ text: S(e.text), label: S(e.label) || String(e.n), n: Number(e.n) })).slice(0, 24);
      if (new Set(events.map(e => e.n)).size < 5) throw new Error("AI yetarlicha voqea tuzmadi, qayta urinib ko'ring");
      return { data: { events }, n: events.length };
    },
  },
};

// AI javobidan tayyor HTML yasash. opts: { players, teams, mp, watermark }
// G'olib uchun diplom: natijalar oynasi chiqqanda «🎖 Diplom» tugmasi qo'shiladi (barcha o'yinlarda umumiy)
const DIPLOMA = `<style>
#dpl{position:fixed;inset:0;background:rgba(0,0,0,.75);display:none;align-items:center;justify-content:center;z-index:9999;padding:12px}
#dpl .card{background:#fffdf6;color:#3a2a10;width:min(900px,100%);aspect-ratio:1.414;border:14px double #c9a227;border-radius:10px;padding:4% 6%;text-align:center;font-family:Georgia,serif;display:flex;flex-direction:column;justify-content:center;box-shadow:0 10px 40px rgba(0,0,0,.4)}
#dpl h1{font-size:clamp(28px,6vw,64px);letter-spacing:.2em;color:#9a7b12;margin:0}
#dpl .who{font-size:clamp(22px,4.4vw,46px);font-weight:bold;border-bottom:2px solid #c9a227;margin:3% auto;padding:0 4%;min-width:50%;outline:none;color:#1f3a5f}
#dpl p{font-size:clamp(13px,2.2vw,22px);margin:.5% 0}
#dpl .sig{display:flex;justify-content:space-between;margin-top:5%;font-size:clamp(11px,1.8vw,18px)}
#dpl .bar{position:fixed;bottom:14px;left:0;right:0;display:flex;gap:10px;justify-content:center}
#dpl .bar button{font-size:16px;padding:10px 18px;border-radius:10px;border:0;cursor:pointer;background:#c9a227;color:#222;font-weight:bold}
@media print{body>*:not(#dpl){display:none!important}#dpl{position:static;background:none;display:flex!important;padding:0}#dpl .bar{display:none}#dpl .card{box-shadow:none;width:100%}@page{size:A4 landscape;margin:8mm}}
</style>
<div id="dpl"><div class="card"><div style="font-size:clamp(30px,6vw,60px)">🏆</div><h1>__D_TITLE__</h1><p>__D_L1__</p>
<div class="who" id="dplName" contenteditable="true">__D_WIN__</div>
<p>__D_L2__</p><p>__D_L3__</p><p>__D_L4__</p>
<div class="sig"><span id="dplDate"></span><span>__D_TEACHER__: ____________</span></div></div>
<div class="bar"><button onclick="window.print()">🖨 __D_PRINT__</button><button onclick="document.getElementById('dpl').style.display='none'">✖ __D_CLOSE__</button></div></div>
<script>(function(){
function winner(r){var els=r.querySelectorAll("h2,p");for(var i=0;i<els.length;i++){var e=els[i],t=e.textContent||"";if(/G['’‘]olib:/.test(t)){var b=e.querySelector("b");return (b?b.textContent:t.split(/G['’‘]olib:/)[1]).trim()}}var tb=r.querySelector("table.tbl");if(tb&&/O['’‘]rin/.test(tb.textContent)){var c=tb.querySelector("tr:nth-child(2) td:nth-child(2)");return c?c.textContent.trim():null}return null}
function add(r){if(r.dataset.dpl)return;var w=winner(r);if(!w)return;r.dataset.dpl=1;var row=r.querySelector(".row")||r;var b=document.createElement("button");b.className="btn";b.textContent="🎖 __D_BTN__";b.onclick=function(){document.getElementById("dplName").textContent=w;document.getElementById("dplDate").textContent=(function(d){return ("0"+d.getDate()).slice(-2)+"."+("0"+(d.getMonth()+1)).slice(-2)+"."+d.getFullYear()+"-yil"})(new Date());document.getElementById("dpl").style.display="flex"};row.appendChild(b)}
new MutationObserver(function(){document.querySelectorAll(".res").forEach(add)}).observe(document.body,{childList:true,subtree:true});
})();</script>`;

const DPL = {
  uz: { title: "DIPLOM", l1: "ushbu diplom bilan", win: "G'olib", l2: "«<b>__GAME__</b>» o'yinida", l3: "«<b>__TOPIC__</b>» mavzusi bo'yicha", l4: "<b>G'OLIB</b> bo'lgani uchun taqdirlanadi!", teacher: "O'qituvchi", print: "Chop etish", close: "Yopish", btn: "G'olibga diplom" },
  uzc: { title: "ДИПЛОМ", l1: "ушбу диплом билан", win: "Ғолиб", l2: "«<b>__GAME__</b>» ўйинида", l3: "«<b>__TOPIC__</b>» мавзуси бўйича", l4: "<b>ҒОЛИБ</b> бўлгани учун тақдирланади!", teacher: "Ўқитувчи", print: "Чоп этиш", close: "Ёпиш", btn: "Ғолибга диплом" },
  ru: { title: "ДИПЛОМ", l1: "награждается", win: "Победитель", l2: "за победу в игре «<b>__GAME__</b>»", l3: "по теме «<b>__TOPIC__</b>»", l4: "<b>ПОБЕДИТЕЛЬ!</b>", teacher: "Учитель", print: "Печать", close: "Закрыть", btn: "Диплом победителю" },
  en: { title: "CERTIFICATE", l1: "is awarded to", win: "Winner", l2: "for winning the game «<b>__GAME__</b>»", l3: "on the topic «<b>__TOPIC__</b>»", l4: "<b>CONGRATULATIONS!</b>", teacher: "Teacher", print: "Print", close: "Close", btn: "Certificate for the winner" },
};
const dipl = lang => { const x = DPL[lang] || DPL.uz; return DIPLOMA.replace("__D_TITLE__", x.title).replace("__D_L1__", x.l1).replace("__D_WIN__", x.win).replace("__D_L2__", x.l2).replace("__D_L3__", x.l3).replace("__D_L4__", x.l4).replace("__D_TEACHER__", x.teacher).replace("__D_PRINT__", x.print).replace("__D_CLOSE__", x.close).replace("__D_BTN__", x.btn); };

// Namuna o'yinlar tepasidagi qizil ramkali ogohlantirish va «Yaratish» tugmasi.
// Mini App ichida (iframe) — ilovaga xabar yuboradi; alohida faylda — botga havola (t.me/bot?start=g_<o'yin>).
function sampleBanner(gameId, g, bot) {
  const link = bot ? `https://t.me/${bot}?start=g_${gameId}` : "";
  return `<div id="nmn" style="position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:2147483000;width:min(94vw,980px);background:#fff;border:3px solid #e53935;border-radius:18px;padding:10px 14px;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;box-shadow:0 12px 30px -10px rgba(229,57,53,.55);font-family:Inter,'Segoe UI',Roboto,Arial,sans-serif;animation:nmnIn .5s both">
<style>@keyframes nmnIn{from{transform:translate(-50%,-30px);opacity:0}to{transform:translate(-50%,0);opacity:1}}#nmn button,#nmn a{font:inherit}@media(max-width:600px){#nmn .nt{order:3;flex-basis:100%!important}}@media print{#nmn{display:none}}</style>
<span style="flex:0 0 auto;background:#e53935;color:#fff;font-weight:900;border-radius:10px;padding:6px 10px;font-size:15px;letter-spacing:1px;margin-right:auto">NAMUNA</span>
<span class="nt" style="flex:1 1 300px;color:#c62828;font-weight:800;font-size:clamp(13px,1.5vw,17px);line-height:1.3">Bu namuna o'yin. O'zingizning mavzuingizga shunday ${escHtml(g.icon)} «${escHtml(g.label)}» o'yinini yaratmoqchi bo'lsangiz — «Yaratish» tugmasini bosing.</span>
<a id="nmnGo" href="${link || "#"}" target="_blank" rel="noopener" style="flex:0 0 auto;background:linear-gradient(135deg,#e53935,#ff6b3d);color:#fff;text-decoration:none;font-weight:900;border-radius:12px;padding:10px 16px;font-size:clamp(14px,1.5vw,17px);white-space:nowrap">✨ Yaratish</a>
<button onclick="document.getElementById('nmn').style.display='none';document.body.style.paddingTop='0'" title="Yopish" style="flex:0 0 auto;border:0;background:#f5f5f5;border-radius:10px;width:34px;height:34px;cursor:pointer;font-weight:900;color:#999">✕</button>
<script>(function(){var n=document.getElementById('nmn'),pad=function(){if(n.style.display!=='none')document.body.style.paddingTop=(n.offsetHeight+18)+'px'};pad();addEventListener('resize',pad);var b=document.getElementById('nmnGo');b.addEventListener('click',function(e){if(window.parent!==window){e.preventDefault();try{window.parent.postMessage({type:'slayd:create',game:${JSON.stringify(gameId)}},'*')}catch(x){}}else if(!${JSON.stringify(!!link)}){e.preventDefault();alert("Botga qayting va «✨ Yangi ish yaratish» → «🎮 Sinf o'yini» ni tanlang.")}});})();<\/script></div>`;
}

export function buildGame(gameId, d, opts = {}) {
  const g = GAMES[gameId] || GAMES.kim;
  const { data, n } = g.check(d);
  if (opts.imgBase) attachGameImages(gameId, data, { base: opts.imgBase, topic: `${d.title || ""} ${d.subtitle || ""}` }); // bazadagi portret va obyekt rasmlari
  if (gameId === "kim") data.players = opts.players || 7;
  if (TEAM_GAMES.includes(gameId)) data.teams = opts.teams || (gameId === "bellashuv" ? 3 : 2);
  if (gameId === "xo") data.teams = 2;
  if (gameId === "mojiza") data.players = opts.mp || 3;
  const json = JSON.stringify(data).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ");
  const wm = opts.watermark;
  const banner = wm ? sampleBanner(gameId, g, opts.bot) : "";
  const html = g.tpl
    .replace("</body>", () => banner + dipl(opts.lang).replace("__GAME__", escHtml(g.label)).replace("__TOPIC__", escHtml(d.title || "")) + "</body>")
    .replace("__DATA__", () => json)
    .replace("__TITLE__", () => escHtml((wm ? wm + ": " : "") + d.title))
    .replace("__SUB__", () => (wm ? `<b style="color:#ff8a80">${escHtml(wm)}</b> · ` : "") + escHtml(d.subtitle || d.title))
    .replace("__N__", () => String(opts.players || 7));
  return { html: withKit(html, gameId, opts.imgBase), n };
}

// Eski nom bilan moslik
export const buildGameHtml = (d, opts = {}) => buildGame("kim", { ...d, easy: d.easy, medium: d.medium, hard: d.hard }, opts).html;
