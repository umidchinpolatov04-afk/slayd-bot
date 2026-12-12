// Telegram xabarlari: menyu, sozlamalar tugmalari, manbalar, to'lov, admin
import { tg, say, DOCX_MIME } from "./tg.js";
import { importOffer, importCallback } from "./bookimport.js";
import { num } from "./util.js";
import { THEMES } from "./pptx.js";
import { LANGS, DOC_SIZES, ESSE_SIZES, TEST_LEVELS, parseTitleInfo, CARD_DESIGNS } from "./content.js";
import { statsPanel } from "./panel.js";
import { aiTest } from "./ai.js";
import { sendSample, sendGameSampleMenu, ensureFullSamples } from "./samples.js";
import { GAMES, TEAM_GAMES } from "./game.js";
import { roomFromWork } from "./live/live.js";
import { libraryCallback, libraryText, askName, visRow, VIS, workUrl, playUrl } from "./library.js";
import { autoPayOn, clickOn, paymeOn, createOrder, payLinks } from "./pay.js";
import {
  ensureSchema, getUser, quota, dailyFree, welcomeCredits, priceList, lockUser, unlockUser, countToday, KINDS, costOf,
  getDraft, saveDraft, clearDraft, pendingSources, addNote, clearSources, packages, addPayment, som, refBonus, refFriendBonus, EDIT_COST, cardAmount, usePromo,
  payTest, illusSom, pkgName, paidText, planActive, planCovers, planUntilText,
} from "./db.js";

// ---------------- Klaviatura va matnlar ----------------
export const MAIN_KB = {
  keyboard: [
    [{ text: "✨ Yangi ish yaratish" }, { text: "📄 Fayldan yaratish" }],
    [{ text: "📂 Mening ishlarim" }, { text: "👤 Hisobim" }],
    [{ text: "💰 Hisobni to'ldirish" }, { text: "🎁 Do'stlarni taklif" }],
    [{ text: "❓ Yordam" }, { text: "💬 Aloqa" }],
  ],
  resize_keyboard: true,
  is_persistent: true,
};

// Xizmatlar tanlash oynasi (tartib: o'qituvchilar uchun, keyin talabalar uchun)
const SERVICE_ROWS = [["toplam"], ["pres", "oyin"], ["dars", "test"], ["tarqatma", "konspekt"], ["mustaqil", "referat"], ["kurs", "esse"]];
export const DESC = {
  toplam: "ishlanma + prezentatsiya + test + tarqatma + o'yin, 6 000 so'm tejaladi",
  pres: "rasmli, sxemali, jadvalli PowerPoint", oyin: `${Object.keys(GAMES).length} xil interaktiv o'yin, g'olibga diplom`, dars: "42 ta kreativ metod, bosqichlar jadvali",
  test: "variantlar, javoblar varaqasi va kaliti", tarqatma: "kesiladigan rasmli kartochkalar yoki ish varag'i", konspekt: "qisqa va lo'nda mavzu bayoni",
  mustaqil: "titul, reja, 10–15 bet", referat: "titul, reja, 10–15 bet", kurs: "titul, mundarija, 25–35 bet", esse: "1–5 betlik fikr-mulohaza",
};
const pickerKb = () => ({ inline_keyboard: SERVICE_ROWS.map(r => r.map(k => ({ text: k === "toplam" ? `${KINDS[k].icon} ${KINDS[k].label} — 5 ta material birdan` : `${KINDS[k].icon} ${KINDS[k].label}`, callback_data: `k:${k}` }))) });
const pickerText = topic => `${topic ? `📝 «${topic}»\n\n` : ""}Nima tayyorlaymiz? 👇

🎒 Dars to'plami — bitta mavzuga hamma narsa birdan
👩‍🏫 O'qituvchilar uchun — keyingi 3 qator
🎓 Talabalar uchun — pastdagi 2 qator

📄 Darslik faylingiz bo'lsa (PDF, Word, rasm) — shunchaki shu chatga yuboring.`;

const KIND_BY_TEXT = {
  "📊 Prezentatsiya": "pres", "📋 Dars ishlanmasi": "dars", "📝 Mustaqil ish": "mustaqil", "📚 Kurs ishi": "kurs", "🎮 Sinf o'yini": "oyin",
  "🧪 Test to'plami": "test", "🗂 Tarqatma": "tarqatma", "📄 Referat": "referat", "✍️ Esse": "esse", "📒 Konspekt": "konspekt",
};
const OLD_BUTTONS = new Set([...Object.keys(KIND_BY_TEXT), "💎 Paketlar", "📊 Limitim", "ℹ️ Yordam", "💬 Aloqa"]);
const NEEDS_TITUL = new Set(["kurs", "mustaqil", "referat", "esse", "dars", "toplam"]);

const help = (env, u) => `👋 Assalomu alaykum! Men o'qituvchi va talabalar uchun AI yordamchiman.

Qanday ishlaydi — 3 qadam:
1️⃣ «✨ Yangi ish yaratish» → kerakli xizmatni tanlang
2️⃣ Mavzuni yozing yoki darslik faylini (PDF, Word, rasm) yuboring
3️⃣ «🚀 Yasash» ni bosing — 1–5 daqiqada tayyor fayl keladi

💡 Mavzuni shunchaki yozib yuborsangiz ham bo'ladi — bot nima tayyorlashni so'raydi.
📋 O'z savollaringiz yoki darslik matnini to'g'ridan-to'g'ri chatga yozib (nusxalab) yuborishingiz mumkin.
✏️ Tayyor faylni «Tahrirlash» tugmasi bilan o'zgartirasiz: «3-slaydni qisqartir», «yana 5 ta savol qo'sh».
👀 Har bir xizmatda «Namuna ko'rish» tugmasi bor.
💬 Savol yoki taklif bo'lsa — «💬 Aloqa» tugmasi orqali adminga yozing.
${u ? (planActive(u) ? `\n📦 Obuna: ${u.plan_left} ta material, ${planUntilText(u)} gacha` : `\n💰 Balansingiz: ${som(quota(env, u).total)}`) : ""}`;

const helpKb = env => ({ inline_keyboard: [
  [{ text: "✨ Yangi ish yaratish", callback_data: "new" }],
  [{ text: "📋 Xizmatlar va narxlar", callback_data: "svc" }],
  [{ text: "💬 Admin bilan bog'lanish", callback_data: "support" }],
] });

const servicesText = env => `📋 Xizmatlar va narxlar

${SERVICE_ROWS.flat().map(k => `${KINDS[k].icon} ${KINDS[k].label} — ${DESC[k]} · ${som(costOf(env, k))}`).join("\n")}

${dailyFree(env) ? `🎁 Har kuni ${som(dailyFree(env))} bepul.` : `🎁 Yangi foydalanuvchiga ${som(welcomeCredits(env))} sovg'a.`} Hisobni to'ldirish — «💰 Hisobni to'ldirish».`;

const terms = env => `📜 Foydalanish qoidalari

1. Bot materiallarni sun'iy intellekt yordamida yaratadi.
2. AI ba'zan xato qilishi mumkin: sanalar, raqamlar, adabiyotlar ro'yxati va rasmlarni foydalanishdan oldin tekshirib chiqing.
3. Kurs va mustaqil ishlar namuna va yordam sifatida beriladi — ularni o'qib, o'z fikringiz bilan to'ldiring.
4. Yangi foydalanuvchiga sinov uchun bir martalik bepul ${som(welcomeCredits(env))} beriladi. Hisobga to'langan pul muddatsiz saqlanadi.
5. Botdan noqonuniy, haqoratli yoki siyosiy tashviqot mazmunidagi materiallar uchun foydalanish taqiqlanadi.
${env.SUPPORT ? `\nSavollar uchun: ${env.SUPPORT}` : ""}`;

const ASK_TOPIC = {
  pres: "📊 Prezentatsiya mavzusini yozing.\nMasalan: Amir Temur davlati\n\n📖 Yoki darslik faylini (PDF, Word, rasm) yuboring.",
  dars: "📋 Dars mavzusini yozing, sinf yoki fanni ham qo'shsangiz yaxshi.\nMasalan: 7-sinf O'zbekiston tarixi. Amir Temur davlatining tashkil topishi",
  mustaqil: "📝 Mustaqil ish mavzusini yozing.\nMasalan: Buyuk ipak yo'lining iqtisodiy ahamiyati",
  kurs: "📚 Kurs ishi mavzusini yozing.\nMasalan: Temuriylar davrida ilm-fan va madaniyat rivoji",
  test: "🧪 Test mavzusini yozing.\nMasalan: 7-sinf O'zbekiston tarixi. Temuriylar davlati\n\n📖 Yoki darslik paragrafini yuboring — savollar faqat shu matndan tuziladi.",
  tarqatma: "🗂 Tarqatma material mavzusini yozing.\nMasalan: Buyuk ipak yo'li\n\n📖 Yoki darslik paragrafini yuboring.\n\nKeyingi qadamda tanlaysiz: 🃏 kesiladigan rasmli kartochkalar yoki 📄 ish varag'i.",
  referat: "📄 Referat mavzusini yozing.\nMasalan: Mirzo Ulug'bekning ilmiy merosi",
  esse: "✍️ Esse mavzusini yozing.\nMasalan: Tarixni bilmagan kelajakni qura olmaydi",
  konspekt: "📒 Konspekt mavzusini yozing yoki darslik paragrafini yuboring.\nMasalan: Amir Temur davlatining tashkil topishi",
  toplam: "🎒 Dars to'plami — bitta mavzu bo'yicha 5 ta material birdan:\n📋 dars ishlanmasi · 📊 prezentatsiya · 🧪 test (2 variant) · 🗂 tarqatma · 🎮 sinf o'yini\n\nDars mavzusini yozing, sinfni ham qo'shsangiz yaxshi.\nMasalan: 7-sinf. Amir Temur davlatining tashkil topishi\n\n📖 Yoki darslik paragrafini (PDF, Word, rasm) yuboring.",
  oyin: `🎮 O'yin mavzusini yozing.\nMasalan: Amir Temurning harbiy yurishlari\n\n📖 Yoki darslik paragrafini (PDF, Word, rasm) yuboring — savollar faqat shu matndan tuziladi.\n\nKeyingi qadamda ${Object.keys(GAMES).length} xil o'yindan birini tanlaysiz.\n\n📋 O'z savollaringiz bo'lsa — ularni shu yerga yozib (nusxalab) yuboring, o'yin aynan shulardan tuziladi.`,
};

const DEFAULTS = {
  pres: { count: 18, theme: Math.max(0, THEMES.findIndex(x => x.style === "dk")), lang: "uz", quiz: false, metod: false }, // standart: DK (ilmiy-ensiklopedik) uslub
  dars: { minutes: 45, lang: "uz" },
  mustaqil: { size: "std", lang: "uz" },
  kurs: { size: "std", lang: "uz" },
  oyin: { game: "kim", players: 7, teams: 3, mp: 3, lang: "uz" },
  test: { count: 20, variants: 1, level: "mix", lang: "uz" },
  toplam: { game: "bellashuv", theme: 0, minutes: 45, lang: "uz" },
  tarqatma: { format: "cards", lang: "uz" },
  referat: { size: "std", lang: "uz" },
  esse: { size: "m", lang: "uz" },
  konspekt: { lang: "uz" },
};

const TITUL_HELP = `🧾 Titul varaq uchun ma'lumotlarni yozing, har birini yangi qatordan (keraklilarini):

FIO: Aliyeva Mohinur
Guruh: 21-01
Muassasa: Toshkent pedagogika texnikumi
Rahbar: Karimov A.
Fan: O'zbekiston tarixi
Shahar: Toshkent

Bir marta yozsangiz, keyingi ishlarda ham ishlatiladi.`;

// ---------------- Sozlamalar oynasi ----------------
const QUICK_LANGS = [["uz", "🇺🇿 O‘zbek"], ["ru", "🇷🇺 Русский"], ["en", "🇬🇧 English"]];
const mark = (on, label) => (on ? `✅ ${label}` : label);

// Tanlangan sozlamalarning qisqa tavsifi: "10 slayd · Tarixiy dizayn · test bilan · O‘zbek"
function summaryOf(d) {
  const o = d.opts, lang = LANGS[o.lang]?.label || "O‘zbek", parts = [];
  if (d.kind === "pres") parts.push(`${o.count} slayd`, `${THEMES[o.theme % THEMES.length].name} dizayn`, o.quiz ? "test savollari bilan" : "", o.metod ? "interfaol metodlar bilan" : "", o.illus ? "🎨 AI chizmalar" : "");
  if (d.kind === "oyin") { const g = GAMES[o.game] || GAMES.kim; parts.push(`${g.icon} ${g.label}`); if (o.game === "kim") parts.push(`${o.players} o'quvchi`); if (TEAM_GAMES.includes(o.game)) parts.push(`${o.teams} jamoa`); if (o.game === "mojiza") parts.push(`${o.mp} o'yinchi`); }
  if (d.kind === "dars") parts.push(`${o.minutes} daqiqa`);
  if (d.kind === "tarqatma") parts.push(o.format === "sheet" ? "📄 Ish varag'i" : `🃏 Rasmli kartochkalar · ${Number.isInteger(o.design) && CARD_DESIGNS[o.design] ? `${CARD_DESIGNS[o.design].icon} ${CARD_DESIGNS[o.design].name} dizayn` : "🎨 dizayn mavzuga qarab"}`);
  if (d.kind === "test") parts.push(`${o.count} ta savol`, `${o.variants || 1} variant`, `${TEST_LEVELS[o.level]?.label || "Aralash"} daraja`);
  if (d.kind === "toplam") { const g = GAMES[o.game] || GAMES.bellashuv; parts.push(`5 ta material`, `o'yin: ${g.icon} ${g.label}`, `${THEMES[(o.theme || 0) % THEMES.length].name} dizayn`); }
  if (d.kind === "esse") parts.push(ESSE_SIZES[o.size]?.label || "");
  if (DOC_SIZES[d.kind]) parts.push(DOC_SIZES[d.kind][o.size]?.label || "");
  parts.push(lang);
  return parts.filter(Boolean).join(" · ");
}

// Narx: xizmat narxi + AI chizmalar qo'shimchasi (prezentatsiya)
const priceOf = (env, d) => costOf(env, d.kind) + ((d.kind === "pres" || d.kind === "toplam") && d.opts?.illus ? illusSom(env) : 0);

function optionsView(env, d, nSources, info) {
  const k = KINDS[d.kind], o = d.opts;
  const hasInfo = info && Object.keys(info).length;
  const head = `${k.icon} ${k.label}
📝 Mavzu: ${d.topic || "darslik faylidan aniqlanadi"}${nSources ? `\n📎 Manba: ${nSources} ta (fayl yoki matn)` : ""}
⚙️ ${summaryOf(d)}${NEEDS_TITUL.has(d.kind) ? `\n🧾 ${d.kind === "dars" || d.kind === "toplam" ? "O'qituvchi" : "Titul"}: ${hasInfo ? [info.name, info.group, info.institution].filter(Boolean).join(", ") || "kiritilgan" : "kiritilmagan"}` : ""}
💳 Narxi: ${som(priceOf(env, d))}${d.opts?.illus ? ` (🎨 AI chizmalar bilan)` : ""}`;
  if (!o._adv) {
    const rows = [];
    if (d.kind === "tarqatma") rows.push([["cards", "🃏 Kesiladigan kartochkalar"], ["sheet", "📄 Ish varag'i"]].map(([k, l]) => ({ text: mark((o.format || "cards") === k, l), callback_data: `c:format:${k}` })));
    if (d.kind === "tarqatma" && (o.format || "cards") === "cards")
      rows.push(CARD_DESIGNS.map((x, i) => ({ text: o.design === i ? `✅${x.icon}` : x.icon, callback_data: `c:design:${i}` })));
    if (d.kind === "oyin" || d.kind === "toplam") { // o'yin turi — asosiy tanlov, shuning uchun doim ko'rinadi
      const ids = Object.keys(GAMES);
      for (let i = 0; i < ids.length; i += 2)
        rows.push(ids.slice(i, i + 2).map(id => ({ text: mark(o.game === id, `${GAMES[id].icon} ${GAMES[id].label}`), callback_data: `c:game:${id}` })));
    }
    if (d.kind === "pres") rows.push([12, 18, 20].map(n => ({ text: mark(o.count === n, `${n} slayd`), callback_data: `c:count:${n}` })), [{ text: o.quiz ? "✅ Test savollari" : "➕ Test savollari", callback_data: "c:quiz" }, { text: o.metod ? "✅ Interfaol metodlar" : "➕ Interfaol metodlar", callback_data: "c:metod" }]);
    rows.push(QUICK_LANGS.map(([key, label]) => ({ text: mark(o.lang === key, label), callback_data: `c:lang:${key}` })));
    rows.push([{ text: "🚀 Yasash", callback_data: "go" }], [{ text: "⚙️ Sozlamalarni o'zgartirish", callback_data: "adv" }]);
    if (NEEDS_TITUL.has(d.kind) && !hasInfo) rows.push([{ text: d.kind === "dars" || d.kind === "toplam" ? "🧾 Ismingiz va fan (ixtiyoriy)" : d.kind === "esse" ? "🧾 Ism va guruh (ixtiyoriy)" : "🧾 Titul varaq ma'lumotlari", callback_data: "titul" }]);
    rows.push([{ text: "❌ Bekor qilish", callback_data: "cancel" }]);
    const tip = d.kind === "pres" && (!o.quiz || !o.metod) ? `\n\n💡 Taklif: ${[!o.quiz && "oxiriga test savollari", !o.metod && "2 ta interfaol metod"].filter(Boolean).join(" va ")} qo'shsangiz, dars to'liqroq bo'ladi — «➕» tugmasini bosing.` : "";
    return { text: `${head}${tip}\n\nHammasi to'g'ri bo'lsa — «🚀 Yasash» ni bosing.`, reply_markup: { inline_keyboard: rows } };
  }
  return fullOptions(env, d, head, info);
}

function fullOptions(env, d, head, info) {
  const k = KINDS[d.kind], o = d.opts, rows = [];
  if (d.kind === "pres") {
    rows.push([12, 18, 20].map(n => ({ text: mark(o.count === n, `${n} slayd`), callback_data: `c:count:${n}` })));
    for (let i = 0; i < THEMES.length; i += 4)
      rows.push(THEMES.slice(i, i + 4).map((t, j) => ({ text: mark(o.theme === i + j, t.name), callback_data: `c:theme:${i + j}` })));
  } else if (d.kind === "oyin") {
    const ids = Object.keys(GAMES);
    for (let i = 0; i < ids.length; i += 2)
      rows.push(ids.slice(i, i + 2).map(id => ({ text: mark(o.game === id, `${GAMES[id].icon} ${GAMES[id].label}`), callback_data: `c:game:${id}` })));
    if (o.game === "kim") rows.push([5, 7, 10].map(n => ({ text: mark(o.players === n, `${n} o'quvchi`), callback_data: `c:players:${n}` })));
    if (TEAM_GAMES.includes(o.game)) rows.push([2, 3, 4].map(n => ({ text: mark(o.teams === n, `${n} jamoa`), callback_data: `c:teams:${n}` })));
    if (o.game === "mojiza") rows.push([2, 3, 4].map(n => ({ text: mark(o.mp === n, `${n} o'yinchi`), callback_data: `c:mp:${n}` })));
  } else if (d.kind === "toplam") {
    const ids = Object.keys(GAMES);
    for (let i = 0; i < ids.length; i += 2)
      rows.push(ids.slice(i, i + 2).map(id => ({ text: mark(o.game === id, `${GAMES[id].icon} ${GAMES[id].label}`), callback_data: `c:game:${id}` })));
    for (let i = 0; i < THEMES.length; i += 4)
      rows.push(THEMES.slice(i, i + 4).map((t, j) => ({ text: mark(o.theme === i + j, t.name), callback_data: `c:theme:${i + j}` })));
    rows.push([45, 80].map(m => ({ text: mark(o.minutes === m, m === 80 ? "80 daqiqa" : `${m} daqiqa`), callback_data: `c:minutes:${m}` })));
  } else if (d.kind === "dars") {
    rows.push([45, 80].map(m => ({ text: mark(o.minutes === m, m === 80 ? "80 daqiqa (juftlik)" : `${m} daqiqa`), callback_data: `c:minutes:${m}` })));
  } else if (d.kind === "test") {
    rows.push([10, 20, 30].map(n => ({ text: mark(o.count === n, `${n} ta savol`), callback_data: `c:count:${n}` })));
    rows.push([1, 2, 4].map(n => ({ text: mark((o.variants || 1) === n, `${n} variant`), callback_data: `c:variants:${n}` })));
    rows.push(Object.entries(TEST_LEVELS).map(([key, l]) => ({ text: mark((o.level || "mix") === key, l.label), callback_data: `c:level:${key}` })));
  } else if (d.kind === "esse") {
    rows.push(Object.entries(ESSE_SIZES).map(([key, s]) => ({ text: mark(o.size === key, s.label), callback_data: `c:size:${key}` })));
  } else if (DOC_SIZES[d.kind]) {
    rows.push(Object.entries(DOC_SIZES[d.kind]).map(([key, s]) => ({ text: mark(o.size === key, s.label), callback_data: `c:size:${key}` })));
  }
  rows.push(Object.entries(LANGS).map(([key, l]) => ({ text: mark(o.lang === key, l.label), callback_data: `c:lang:${key}` })));
  if (d.kind === "pres") rows.push([{ text: o.quiz ? "✅ Test savollari" : "➕ Test savollari", callback_data: "c:quiz" }, { text: o.metod ? "✅ Interfaol metodlar" : "➕ Interfaol metodlar", callback_data: "c:metod" }]);
  if (NEEDS_TITUL.has(d.kind)) rows.push([{ text: d.kind === "dars" || d.kind === "toplam" ? "🧾 O'qituvchi, fan, sinf" : d.kind === "esse" ? "🧾 Ism va guruh" : "🧾 Titul varaq ma'lumotlari", callback_data: "titul" }]);
  rows.push([{ text: "✅ Tayyor", callback_data: "adv" }]);
  return { text: `${head}\n\nKerakli sozlamalarni tanlang, so'ng «✅ Tayyor» ni bosing.`, reply_markup: { inline_keyboard: rows } };
}

const titleInfoOf = u => { try { return JSON.parse(u.title_info || "{}"); } catch { return {}; } };

async function showOptions(env, chatId, u, d, editMsgId) {
  const rows = (await pendingSources(env, u.id)).filter(r => r.mime !== "note" && r.mime !== "x/darslik");
  const v = optionsView(env, d, rows.length, titleInfoOf(u));
  if (editMsgId) {
    const r = await tg(env, "editMessageText", { chat_id: chatId, message_id: editMsgId, ...v });
    if (r.ok || /not modified/i.test(r.description || "")) { d.msg_id = editMsgId; await saveDraft(env, u.id, d); return; }
  }
  const r = await say(env, chatId, v.text, { reply_markup: v.reply_markup });
  d.msg_id = r?.result?.message_id || null;
  await saveDraft(env, u.id, d);
}

// ---------------- Hisob va paketlar ----------------
async function accountText(env, u) {
  const q = quota(env, u);
  return `👤 Hisobim

${q.daily ? `🎁 Bugungi bepul: ${som(q.free)} / ${som(q.daily)}\n` : ""}${planActive(u) ? `📦 Obuna: ${u.plan_left} ta material qoldi (${planUntilText(u)} gacha)\n` : ""}💰 Balans: ${som(q.credits)}
🗂 Jami yaratilgan: ${u.total || 0}

💳 Narxlar:
${priceList(env)}
🆔 ID raqamingiz: ${u.id}`;
}

function packagesView(env, u) {
  const test = payTest(env), admin = !!env.ADMIN_ID && String(u?.id) === String(env.ADMIN_ID);
  const auto = autoPayOn(env), pk = packages(env), online = (!!env.PAY_TOKEN && !test) || auto; // sinov kaliti bo'lsa onlayn tugmalar umuman ko'rinmaydi
  const prov = auto ? [clickOn(env) && "Click", paymeOn(env) && "Payme"].filter(Boolean).join(" / ") : env.PAY_NAME || "Click / Payme";
  const rows = [];
  if (auto) pk.filter(p => p.som).forEach(p => rows.push([{ text: `⚡ ${p.name || ""} — ${som(p.som)}`, callback_data: `auto:${p.id}` }]));
  else if (online) pk.forEach(p => rows.push([{ text: `${test ? "🧪 SINOV · " : "⚡ "}${p.name || ""} — ${som(p.som)}`, callback_data: `uzs:${p.id}` }]));
  if (env.CARD_INFO) {
    if (online) rows.push([{ text: "💳 Karta o'tkazmasi (chek bilan)", callback_data: "card" }]);
    else pk.forEach(p => rows.push([{ text: `💳 ${p.name || ""} — ${som(p.som)}`, callback_data: `cardpkg:${p.id}` }]));
  }
  rows.push([{ text: "⭐ Telegram Stars bilan", callback_data: "stars" }]);
  rows.push([{ text: "🎟 Promokod kiritish", callback_data: "promo" }]);
  return {
    text: `💳 Obuna sotib olish

${pk.map(p => `📦 ${p.name} — ${som(p.som)}: ${p.items} ta material, ${p.days} kun`).join("\n")}

Obuna davomida prezentatsiya, mustaqil ish, kurs ishi, o'yin va boshqa materiallarni limit tugaguncha yaratasiz (dars to'plami — 5 ta hisoblanadi, tahrirlash — bepul). Obuna bor paytda yana olsangiz, muddat va limit qo'shiladi.${u && planActive(u) ? `\n\n✅ Sizda faol obuna: ${u.plan_left} ta qoldi, ${planUntilText(u)} gacha.` : ""}

To'lash usullari:
${online ? `⚡ ${prov} — darhol, pul hisobga avtomatik tushadi (chek shart emas)\n` : ""}${env.CARD_INFO ? "💳 Karta o'tkazmasi — chek yuborasiz, admin tasdiqlagach qo'shiladi\n" : ""}⭐ Telegram Stars — darhol`,
    reply_markup: { inline_keyboard: rows },
  };
}

const starsView = env => ({
  text: "⭐ Telegram Stars bilan to'lash\n\nStars'ni Telegram ichida (Google Play, App Store yoki @PremiumBot orqali) sotib olish mumkin.",
  reply_markup: { inline_keyboard: [...packages(env).map(p => [{ text: `⭐ ${p.stars} — ${pkgName(p)}`, callback_data: `buy:${p.id}` }]), [{ text: "⬅️ Orqaga", callback_data: "pkgs" }]] },
});

// ---------------- Karta orqali to'lov (chek bilan) ----------------
const CHECK_TTL = 3 * 3600e3;

function cardPackagesView(env) {
  return {
    text: "💳 Karta orqali to'lov\n\nHisobingizga qancha to'ldirasiz?",
    reply_markup: { inline_keyboard: [
      ...packages(env).filter(p => p.som).map(p => [{ text: `${p.name || ""} — ${som(p.som)}`, callback_data: `cardpkg:${p.id}` }]),
      [{ text: "⬅️ Orqaga", callback_data: "pkgs" }],
    ] },
  };
}

async function onCheck(env, msg, u, src) {
  const pkg = packages(env).find(p => p.id === u.pending_pkg);
  if (!pkg) {
    await env.DB.prepare("UPDATE users SET pending_pkg = NULL, pending_at = 0 WHERE id = ?").bind(u.id).run();
    return say(env, msg.chat.id, "Summa topilmadi, «💰 Hisobni to'ldirish» dan qayta tanlang.");
  }
  if (!/^image\//.test(src.mime) && src.mime !== "application/pdf")
    return say(env, msg.chat.id, "🧾 Chekni rasm (skrinshot) yoki PDF ko'rinishida yuboring.");
  // Bir xil chekni qayta yuborishni to'xtatish
  const key = src.uid || src.file_id;
  const dup = await env.DB.prepare("SELECT id, status FROM checks WHERE file_uid = ? OR file_id = ? LIMIT 1").bind(key, src.file_id).first();
  if (dup) return say(env, msg.chat.id, `⚠️ Bu chek avval yuborilgan (#${dup.id}). Bitta chek faqat bir marta qabul qilinadi.\n\nYangi to'lov qilgan bo'lsangiz, o'sha to'lovning chekini yuboring.`);
  await env.DB.prepare("UPDATE users SET pending_pkg = NULL, pending_at = 0 WHERE id = ?").bind(u.id).run();
  await env.DB.prepare("INSERT INTO checks (user_id, pkg, credits, som, file_id, file_uid, status, created) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)")
    .bind(u.id, pkg.id, pkg.credits, cardAmount(pkg, u.id), src.file_id, key, new Date(Date.now() + 5 * 3600e3).toISOString().replace("T", " ").slice(0, 16)).run();
  const id = (await env.DB.prepare("SELECT MAX(id) AS id FROM checks WHERE user_id = ?").bind(u.id).first()).id;
  if (env.ADMIN_ID) {
    const prev = await env.DB.prepare("SELECT COUNT(*) AS n, SUM(status = 'ok') AS ok FROM checks WHERE user_id = ? AND id < ?").bind(u.id, id).first();
    const hist = prev?.n ? `\n📋 Bu foydalanuvchining oldingi cheklari: ${prev.n} ta (tasdiqlangan: ${prev.ok || 0})` : "";
    const caption = `🧾 TO'LOV CHEKI #${id} — tasdiqlashingiz kutilmoqda\n\n👤 ${u.name || ""}${msg.from.username ? ` (@${msg.from.username})` : ""}\n🆔 ${u.id}\n📦 Hisobga: ${pkgName(pkg)}\n💰 Kutilgan summa: ${som(cardAmount(pkg, u.id))}${hist}\n\n❗ Avval bank ilovangizda shu summa kartangizga haqiqatan tushganini (vaqti va summasi) tekshiring. Tushgan bo'lsa — ✅, tushmagan bo'lsa — ❌.\nSiz ✅ bosmaguningizcha hisobga pul tushmaydi.`;
    const kb = { inline_keyboard: [[{ text: "✅ Pul tushdi — tasdiqlash", callback_data: `chk:ok:${id}` }], [{ text: "❌ Pul tushmagan — rad etish", callback_data: `chk:no:${id}` }]] };
    const isPhoto = !!msg.photo;
    await tg(env, isPhoto ? "sendPhoto" : "sendDocument", { chat_id: Number(env.ADMIN_ID), [isPhoto ? "photo" : "document"]: src.file_id, caption, reply_markup: kb });
  }
  return say(env, msg.chat.id, `🧾 Chekingiz adminga yuborildi (#${id}).\n\n⏳ Admin to'lov kartaga tushganini tekshiradi. Tasdiqlangach, hisobingizga ${pkgName(pkg)} tushadi va sizga xabar keladi.${env.SUPPORT ? `\n\nSavol bo'lsa: ${env.SUPPORT}` : ""}`, { reply_markup: MAIN_KB });
}

// Chekni tasdiqlash/rad etish (chat tugmasi va Mini App admin paneli uchun umumiy)
export async function decideCheck(env, id, ok) {
  const c = await env.DB.prepare("SELECT * FROM checks WHERE id = ?").bind(id).first();
  if (!c) return { error: "Chek topilmadi" };
  if (c.status !== "pending") return { error: `Bu chek allaqachon ${c.status === "ok" ? "tasdiqlangan" : "rad etilgan"}` };
  const upd = await env.DB.prepare("UPDATE checks SET status = ? WHERE id = ? AND status = 'pending'").bind(ok ? "ok" : "no", id).run();
  if (!upd.meta?.changes) return { error: "Bu chek allaqachon ko'rib chiqilgan" };
  if (ok) {
    await addPayment(env, c.user_id, { id: c.pkg, credits: c.credits, stars: 0, som: c.som }, `card:${id}`, "card");
    const u = await env.DB.prepare("SELECT credits FROM users WHERE id = ?").bind(c.user_id).first();
    await say(env, c.user_id, await paidText(env, c.user_id, packages(env).find(p => p.id === c.pkg) || { credits: c.credits }));
  } else {
    await say(env, c.user_id, `❌ Chek #${id} tasdiqlanmadi: to'lov topilmadi yoki summa mos kelmadi.${env.SUPPORT ? `\nSavol bo'lsa: ${env.SUPPORT}` : ""}`);
  }
  return { status: ok ? "✅ Tasdiqlandi" : "❌ Rad etildi" };
}

async function reviewCheck(env, cq, ok, id) {
  const ack = (text = "") => tg(env, "answerCallbackQuery", { callback_query_id: cq.id, text });
  if (!env.ADMIN_ID || String(cq.from.id) !== String(env.ADMIN_ID)) return ack("Faqat admin uchun");
  const r = await decideCheck(env, id, ok);
  if (r.error) return ack(r.error);
  await tg(env, "editMessageCaption", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, caption: `${cq.message.caption || ""}\n\n${r.status}` });
  return ack(r.status);
}

// Admin paneldan murojaatga matnli javob
export async function adminReply(env, id, text) {
  const r = await env.DB.prepare("SELECT * FROM support WHERE id = ?").bind(id).first();
  if (!r) return { error: "Murojaat topilmadi" };
  if (Number(r.user_id) < -800000000000000) { // sayt foydalanuvchisi: javob «Aloqa» sahifasida ko'rinadi
    await env.DB.prepare("UPDATE support SET status = 'answered', answer = ? WHERE id = ?").bind(text.slice(0, 2000), id).run();
    return { ok: true };
  }
  const res = await tg(env, "sendMessage", { chat_id: r.user_id, text: `💬 Admin javobi (#${id}):\n\n${text}`, reply_markup: { inline_keyboard: [[{ text: "💬 Yana yozish", callback_data: "support" }]] } });
  if (!res.ok) return { error: res.description || "Yuborilmadi: foydalanuvchi botni bloklagan bo'lishi mumkin" };
  await env.DB.prepare("UPDATE support SET status = 'answered', answer = ? WHERE id = ?").bind(text.slice(0, 2000), id).run();
  return { ok: true };
}

// ---------------- Aloqa: foydalanuvchi ↔ admin ----------------
const MENU_TEXTS = new Set(["✨ Yangi ish yaratish", "📄 Fayldan yaratish", "📂 Mening ishlarim", "👤 Hisobim", "💎 Kredit olish", "💰 Hisobni to'ldirish", "🎁 Do'stlarni taklif", "❓ Yordam", "💬 Aloqa"]);

async function startSupport(env, chatId, u) {
  await saveDraft(env, u.id, { kind: "support", step: "support", topic: "", opts: {} });
  return say(env, chatId, `💬 Aloqa

Savol, taklif yoki muammoingizni yozing. Skrinshot yoki fayl ham yuborishingiz mumkin.
Admin javobi shu chatga keladi.`, { reply_markup: { inline_keyboard: [[{ text: "❌ Bekor qilish", callback_data: "supcancel" }]] } });
}

async function sendSupport(env, msg, u) {
  const chatId = msg.chat.id;
  await clearDraft(env, u.id);
  if (!env.ADMIN_ID) return say(env, chatId, "😔 Aloqa hozircha sozlanmagan.", { reply_markup: MAIN_KB });
  const recent = (await env.DB.prepare("SELECT COUNT(*) AS c FROM support WHERE user_id = ? AND created > ?").bind(u.id, Date.now() - 3600e3).first()).c;
  if (recent >= 5) return say(env, chatId, "⏳ Bir soatda ko'pi bilan 5 ta murojaat yuborish mumkin. Admin javobini kuting 🙂", { reply_markup: MAIN_KB });
  const body = (msg.text || msg.caption || "[fayl]").slice(0, 2000);
  const r = await env.DB.prepare("INSERT INTO support (user_id, text, created) VALUES (?, ?, ?)").bind(u.id, body, Date.now()).run();
  const id = r.meta?.last_row_id;
  const admin = Number(env.ADMIN_ID), q = quota(env, u);
  await say(env, admin, `💬 Murojaat #${id}\n👤 ${u.name || ""}${msg.from.username ? ` (@${msg.from.username})` : ""}\n🆔 ${u.id} · 💰 ${som(q.total)} · 🗂 ${u.total || 0} ta ish`);
  const c = await tg(env, "copyMessage", { chat_id: admin, from_chat_id: chatId, message_id: msg.message_id,
    reply_markup: { inline_keyboard: [[{ text: "↩️ Javob berish", callback_data: `rep:${u.id}:${id}` }]] } });
  if (c.ok) await env.DB.prepare("UPDATE support SET admin_msg = ? WHERE id = ?").bind(c.result.message_id, id).run();
  return say(env, chatId, `✅ Xabaringiz adminga yuborildi (#${id}).\nJavob shu yerga keladi — odatda bir necha soat ichida.`, { reply_markup: MAIN_KB });
}

// Admin javobi: «↩️ Javob berish» tugmasi yoki murojaat xabariga «Reply» qilib yozish
async function sendReply(env, msg, to, id) {
  await say(env, to, `💬 Admin javobi${id ? ` (#${id})` : ""}:`);
  const c = await tg(env, "copyMessage", { chat_id: to, from_chat_id: msg.chat.id, message_id: msg.message_id,
    reply_markup: { inline_keyboard: [[{ text: "💬 Yana yozish", callback_data: "support" }]] } });
  if (id) await env.DB.prepare("UPDATE support SET status = 'answered', answer = ? WHERE id = ?").bind((msg.text || msg.caption || "[fayl]").slice(0, 2000), id).run();
  return say(env, msg.chat.id, c.ok ? `✅ Javob yuborildi${id ? ` (#${id})` : ""}.` : `❌ Yuborilmadi: ${c.description || "foydalanuvchi botni bloklagan bo'lishi mumkin"}`);
}

// ---------------- Mening ishlarim ----------------
const WORKS_PAGE = 8;
async function showWorks(env, chatId, u, offset = 0, editId) {
  const total = (await env.DB.prepare("SELECT COUNT(*) AS c FROM works WHERE user_id = ?").bind(u.id).first()).c;
  if (!total) return say(env, chatId, "📂 Hali ishlaringiz yo'q.\n\nMenyudan xizmatni tanlang — yasalgan har bir fayl shu yerda saqlanadi va istalgan vaqt bepul qayta yuklab olasiz.");
  const rows = (await env.DB.prepare("SELECT id, kind, title, created, vis FROM works WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?").bind(u.id, WORKS_PAGE, offset).all()).results;
  const kb = rows.map(w => [{ text: `${(VIS[w.vis] || VIS.private).icon}${KINDS[w.kind]?.icon || "📄"} ${String(w.title || "").slice(0, 36)} · ${String(w.created).slice(5, 10)}`, callback_data: `w:${w.id}` }]);
  const nav = [];
  if (offset > 0) nav.push({ text: "⬅️ Oldingi", callback_data: `wp:${Math.max(0, offset - WORKS_PAGE)}` });
  if (offset + WORKS_PAGE < total) nav.push({ text: "Keyingi ➡️", callback_data: `wp:${offset + WORKS_PAGE}` });
  if (nav.length) kb.push(nav);
  const text = `📂 Mening ishlarim — jami ${total} ta\n\nFaylni qayta olish uchun ustiga bosing (bepul).\n🔒 maxfiy · 🔗 havola orqali · 🌍 ommaviy — ish ostidagi tugmalar bilan o'zgartirasiz.`;
  if (editId) return tg(env, "editMessageText", { chat_id: chatId, message_id: editId, text, reply_markup: { inline_keyboard: kb } });
  return say(env, chatId, text, { reply_markup: { inline_keyboard: kb } });
}

// ---------------- Do'stlarni taklif qilish ----------------
let botUsername = null;
async function getBotUsername(env) {
  if (!botUsername) { const r = await tg(env, "getMe", {}); botUsername = r?.result?.username || null; }
  return botUsername;
}
async function showInvite(env, chatId, u) {
  const un = await getBotUsername(env);
  const link = un ? `https://t.me/${un}?start=ref_${u.id}` : `(havola tayyor emas)`;
  const st = await env.DB.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(ref_paid), 0) AS p FROM users WHERE ref_by = ?").bind(u.id).first();
  const text = `🎁 Do'stlaringizni taklif qiling!

Har bir do'stingiz uchun — ${som(refBonus(env))} (do'stingiz birinchi ishini yasaganda).
Do'stingizga ham ${som(refFriendBonus(env))} qo'shimcha sovg'a + ${som(welcomeCredits(env))} boshlang'ich sovg'a.

🔗 Sizning havolangiz:
${link}

👥 Taklif qilganlaringiz: ${st.c} ta
✅ Bonus berilgani: ${st.p} ta (${som(st.p * refBonus(env))})`;
  const share = un ? `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent("O'qituvchi va talabalar uchun AI yordamchi: prezentatsiya, dars ishlanmasi, test, sinf o'yinlari — bir necha daqiqada! 🎁 Havola orqali kirsangiz, hisobingizga bonus pul tushadi.")}` : null;
  return say(env, chatId, text, share ? { reply_markup: { inline_keyboard: [[{ text: "📤 Do'stlarga yuborish", url: share }]] } } : {});
}

// ---------------- Admin ----------------
async function adminCommand(env, chatId, text, msg) {
  const [cmd, a, b] = text.split(/\s+/);
  if (cmd === "/xabar") {
    const body = text.replace(/^\/xabar\s*/, "").trim();
    const reply = msg?.reply_to_message;
    if (!body && !reply) return say(env, chatId, "📣 Xabar tarqatish:\n• /xabar matn — barcha foydalanuvchilarga matn yuboriladi\n• yoki tayyor xabarga (rasm, video, matn) javob qilib /xabar deb yozing — xabar aynan shunday nusxalanadi.");
    const n = (await env.DB.prepare("SELECT COUNT(*) AS c FROM users WHERE blocked = 0 AND COALESCE(blocked_bot, 0) = 0").first()).c;
    const job = reply ? { fromChat: chatId, msgId: reply.message_id } : { text: body };
    await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES ('bc:pending', ?)").bind(JSON.stringify(job)).run();
    if (!reply) await say(env, chatId, body);
    return say(env, chatId, `👆 Shu xabar ${n} ta foydalanuvchiga yuboriladi. Tasdiqlaysizmi?`,
      { reply_markup: { inline_keyboard: [[{ text: `✅ Yuborish (${n} ta)`, callback_data: "bc:ok" }, { text: "❌ Bekor", callback_data: "bc:no" }]] } });
  }
  if (cmd === "/aitest") {
    await say(env, chatId, "🔎 AI provayderlar tekshirilmoqda...");
    return say(env, chatId, "🤖 AI holati:\n" + await aiTest(env));
  }
  if (cmd === "/panel") {
    await tg(env, "sendChatAction", { chat_id: chatId, action: "upload_document" });
    const html = await statsPanel(env);
    const fd = new FormData();
    fd.append("chat_id", String(chatId)); fd.append("caption", "📊 Statistika paneli — faylni brauzerda oching");
    fd.append("document", new Blob([html], { type: "text/html" }), `statistika-${new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10)}.html`);
    return fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendDocument`, { method: "POST", body: fd });
  }
  const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
  if (cmd === "/stat") {
    const one = async (q, ...args) => (await env.DB.prepare(q).bind(...args).first())?.c ?? 0;
    const users = await one("SELECT COUNT(*) AS c FROM users");
    const newToday = await one("SELECT COUNT(*) AS c FROM users WHERE joined >= ?", today);
    const active = await one("SELECT COUNT(DISTINCT user_id) AS c FROM logs WHERE created >= ?", today);
    const all = await one("SELECT COUNT(*) AS c FROM logs WHERE ok = 1");
    const fails = await one("SELECT COUNT(*) AS c FROM logs WHERE ok = 0 AND created >= ?", today);
    const byKind = (await env.DB.prepare("SELECT COALESCE(NULLIF(kind, ''), 'pres') AS kind, COUNT(*) AS c FROM logs WHERE ok = 1 GROUP BY 1 ORDER BY c DESC").all()).results
      .map(r => `${KINDS[r.kind || "pres"]?.icon || "•"} ${KINDS[r.kind || "pres"]?.label || r.kind}: ${r.c}`).join("\n");
    const pay = await env.DB.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(stars),0) AS s, COALESCE(SUM(som),0) AS m FROM payments").first();
    const waiting = await one("SELECT COUNT(*) AS c FROM checks WHERE status = 'pending'");
    const openSup = await one("SELECT COUNT(*) AS c FROM support WHERE status = 'open'");
    const top = await env.DB.prepare("SELECT topic FROM logs WHERE ok = 1 ORDER BY id DESC LIMIT 5").all();
    const since = new Date(Date.now() + 5 * 3600e3 - 6 * 864e5).toISOString().slice(0, 10);
    const aiRows = (await env.DB.prepare("SELECT k, v FROM kv WHERE k LIKE 'aiuse:%' AND substr(k, 7, 10) >= ?").bind(since).all()).results || [];
    const aiMap = {}; for (const r of aiRows) { const m = r.k.slice(17); aiMap[m] = (aiMap[m] || 0) + Number(r.v || 0); }
    const aiLine = Object.entries(aiMap).sort((a, b) => b[1] - a[1]).map(([m, c]) => `${m.startsWith("cf:") ? "🟠 zaxira " : "🟢 "}${m}: ${c}`).join("\n") || "hali ma'lumot yo'q";
    return say(env, chatId, `📈 Statistika (${today})

👥 Foydalanuvchilar: ${users} (bugun +${newToday})
🟢 Bugun faol: ${active}
📊 Bugun yaratilgan: ${await countToday(env)} / ${num(env.GLOBAL_DAILY, 300)}, xatolar: ${fails}
🗂 Jami yaratilgan: ${all}
${byKind}

💰 To'lovlar: ${pay?.c || 0} ta — ${som(pay?.m)} + ${pay?.s || 0} ⭐
🧾 Tekshirilmagan cheklar: ${waiting}
💬 Javobsiz murojaatlar: ${openSup} (/murojaatlar)

🤖 AI so'rovlari (7 kun):
${aiLine}

Oxirgi mavzular:
${top.results.map(r => "• " + r.topic).join("\n") || "—"}`);
  }
  if (cmd === "/promo") {
    const [, code, cr, uses] = text.split(/\s+/);
    if (!code) {
      const rows = (await env.DB.prepare("SELECT * FROM promos ORDER BY created DESC LIMIT 20").all()).results;
      return say(env, chatId, `🎟 Promokodlar:\n${rows.map(r => `• ${r.code} — ${som(r.credits)}, ishlatildi ${r.used}, qoldi ${r.uses_left}`).join("\n") || "hali yo'q"}\n\nYangi: /promo KOD SUMMA SONI\nMasalan: /promo USTOZ 3000 100\nO'chirish: /promo KOD 0 0`);
    }
    const c = code.toUpperCase();
    if (!/^[A-Z0-9_]{3,20}$/.test(c)) return say(env, chatId, "❌ Kod faqat lotin harf va raqamlardan (3–20 belgi) bo'lsin.");
    await env.DB.prepare("INSERT INTO promos (code, credits, uses_left, used, created) VALUES (?, ?, ?, 0, ?) ON CONFLICT(code) DO UPDATE SET credits = excluded.credits, uses_left = excluded.uses_left")
      .bind(c, Number(cr) || 0, Number(uses ?? 100) || 0, new Date().toISOString().slice(0, 16)).run();
    return say(env, chatId, Number(uses) === 0 ? `🗑 ${c} o'chirildi.` : `✅ Promokod ${c}: ${som(Number(cr) || 0)}, ${Number(uses ?? 100)} marta ishlatish mumkin.\nFoydalanuvchilar «💰 Hisobni to'ldirish» → «🎟 Promokod kiritish» orqali kiritadi.`);
  }
  if (cmd === "/namunalar") { // referat, mustaqil, kurs namunalarini qaytadan to'liq yasash
    await env.DB.prepare("DELETE FROM kv WHERE k LIKE 'samplefull:%' OR k LIKE 'samplegen:%'").run();
    await ensureFullSamples(env, true);
    return say(env, chatId, "🔄 Referat, mustaqil ish va kurs ishi namunalari to'liq hajmda qaytadan yozilmoqda (5–10 daqiqa). Tayyor bo'lgach, «Namuna ko'rish» yangisini yuboradi.");
  }
  if (cmd === "/murojaatlar") {
    const rows = (await env.DB.prepare("SELECT s.id, s.user_id, s.text, s.created, u.name FROM support s LEFT JOIN users u ON u.id = s.user_id WHERE s.status = 'open' ORDER BY s.id DESC LIMIT 10").all()).results;
    if (!rows.length) return say(env, chatId, "✅ Javobsiz murojaatlar yo'q.");
    await say(env, chatId, `💬 Javobsiz murojaatlar: ${rows.length} ta (oxirgi 10 tasi)`);
    for (const r of rows) await say(env, chatId, `#${r.id} · ${r.name || r.user_id}\n${String(r.text).slice(0, 500)}`,
      { reply_markup: { inline_keyboard: [[{ text: "↩️ Javob berish", callback_data: `rep:${r.user_id}:${r.id}` }, { text: "✅ Yopish", callback_data: `supclose:${r.id}` }]] } });
    return true;
  }
  if (cmd === "/add" && a && b) {
    await env.DB.prepare("UPDATE users SET credits = credits + ? WHERE id = ?").bind(Number(b), Number(a)).run();
    const u = await env.DB.prepare("SELECT name, credits FROM users WHERE id = ?").bind(Number(a)).first();
    if (u && Number(b) > 0) await say(env, Number(a), `🎁 Hisobingizga ${som(b)} tushdi! Balans: ${som(u.credits)}`);
    return say(env, chatId, u ? `✅ ${u.name}: balans ${som(u.credits)}` : "❌ Bunday foydalanuvchi topilmadi");
  }
  if ((cmd === "/block" || cmd === "/unblock") && a) {
    await env.DB.prepare("UPDATE users SET blocked = ? WHERE id = ?").bind(cmd === "/block" ? 1 : 0, Number(a)).run();
    return say(env, chatId, `✅ ${a} ${cmd === "/block" ? "bloklandi" : "blokdan chiqarildi"}`);
  }
  if (cmd === "/admin") {
    return say(env, chatId, `🛠 Admin buyruqlari:
/stat — qisqa statistika
/aitest — AI kalitlar ishlayaptimi (Gemini, Groq, OpenRouter)
/murojaatlar — javobsiz murojaatlar (aloqa)
/promo — promokodlar (yaratish: /promo KOD SUMMA SONI)
/panel — grafikli to'liq statistika paneli (HTML)
/xabar matn — barcha foydalanuvchilarga xabar tarqatish
/add ID SUMMA — foydalanuvchi hisobiga so'm qo'shish (masalan /add 12345 10000; ayirish: /add 12345 -3000)
/block ID — bloklash
/unblock ID — blokdan chiqarish

Sozlamalar (Cloudflare → Variables, ixtiyoriy):
WELCOME_SOM — yangi foydalanuvchiga sovg'a (hozir ${som(welcomeCredits(env))})
DAILY_FREE_SOM — kunlik bepul summa (hozir ${som(dailyFree(env))})
TOPUPS — to'ldirish summalari, masalan [{"id":"s10","credits":10000,"som":10000,"stars":75}]
PRICES — narxlar so'mda, masalan {"pres":3000,"oyin":10000}
EDIT_SOM, REF_BONUS_SOM, REF_FRIEND_SOM — tahrirlash narxi va taklif bonuslari
CARD_INFO — karta raqami va egasi (karta orqali to'lov uchun)
CLICK_SERVICE_ID, CLICK_MERCHANT_ID, CLICK_SECRET_KEY — Click avtomatik to'lovi (${clickOn(env) ? "✅ ulangan" : "o'chiq"})
PAYME_MERCHANT_ID, PAYME_KEY — Payme avtomatik to'lovi (${paymeOn(env) ? "✅ ulangan" : "o'chiq"})`);
  }
  return null;
}

// ---------------- Kanal obunasi ----------------
async function isSubscribed(env, userId) {
  if (!env.CHANNEL) return true;
  const r = await tg(env, "getChatMember", { chat_id: env.CHANNEL, user_id: userId });
  if (!r.ok) return true; // bot kanalda admin bo'lmasa — tekshiruvni o'tkazib yuboramiz
  return ["creator", "administrator", "member"].includes(r.result.status);
}

// ---------------- Manbalar ----------------
const MAX_SOURCES = 3, MAX_FILE = 15 * 1024 * 1024;
const OK_MIME = m => m === "application/pdf" || m === DOCX_MIME || m === "text/plain" || /^image\/(jpeg|png|webp|heic|heif)$/.test(m);

function sourceOf(msg) {
  if (msg.photo?.length) {
    const ph = msg.photo[msg.photo.length - 1];
    return { file_id: ph.file_id, uid: ph.file_unique_id, mime: "image/jpeg", name: "rasm.jpg", size: ph.file_size || 0 };
  }
  if (msg.document) {
    const d = msg.document; let mime = d.mime_type || "";
    const nm = (d.file_name || "").toLowerCase();
    if (!mime || mime === "application/octet-stream") {
      mime = nm.endsWith(".pdf") ? "application/pdf" : nm.endsWith(".docx") ? DOCX_MIME : nm.endsWith(".txt") ? "text/plain" : mime;
    }
    return { file_id: d.file_id, uid: d.file_unique_id, mime, name: d.file_name || "fayl", size: d.file_size || 0 };
  }
  return null;
}

// Eski uslub: "Mavzu, 10 #2" — slayd soni va dizayn
function parseLegacy(text, opts) {
  let topic = text;
  const th = topic.match(/#([1-8])\s*$/);
  if (th) { opts.theme = Number(th[1]) - 1; topic = topic.slice(0, th.index).trim(); }
  const cm = topic.match(/[,;]\s*(\d{1,2})\s*$/);
  if (cm) { opts.count = Math.min(15, Math.max(4, Number(cm[1]))); topic = topic.slice(0, cm.index).trim(); }
  return topic;
}

const LONG_TEXT = 350;
const EDIT_HINTS = {
  pres: "• «3-slaydni qisqartir»\n• «Xulosadan oldin Ulug'bek haqida slayd qo'sh»\n• «Test savollarini osonroq qil»",
  test: "• «Yana 5 ta savol qo'sh»\n• «7-savolni almashtir»\n• «Savollarni osonroq qil»",
  oyin: "• «Savollarni osonroq qil»\n• «Sanalarga oid savollarni ko'paytir»",
  dars: "• «Uyga vazifani o'zgartir»\n• «Guruhlarda ishlash bosqichini qo'sh»",
  tarqatma: "• «Moslashtirish topshirig'ini kengaytir»\n• «Savollarni 5-sinf darajasiga moslashtir»",
  konspekt: "• «Sanalar jadvalini kengaytir»\n• «Xulosani qisqartir»",
  esse: "• «Kirish qismini qiziqarliroq qil»\n• «Shaxsiy fikrni ko'paytir»",
  doc: "• «2-bo'limni kengaytir»\n• «Kirishga dolzarblikni qo'sh»\n• «Adabiyotlarga 2019 yildan keyingi kitoblar qo'sh»",
};

async function startEdit(env, chatId, u, d, instruction) {
  const cost = EDIT_COST(env);
  if (!planActive(u) && quota(env, u).total < cost)
    return say(env, chatId, `⏳ Tahrirlash uchun ${som(cost)} kerak, hisobingizda ${som(quota(env, u).total)}.`, { reply_markup: { inline_keyboard: [[{ text: "💰 Hisobni to'ldirish", callback_data: "pkgs" }]] } });
  if (!(await lockUser(env, u.id)))
    return say(env, chatId, "⏳ Oldingi so'rovingiz hali tayyorlanmoqda. U tugagach, qayta yozing.");
  const wait = await say(env, chatId, `✏️ O'zgartirilmoqda...\n«${instruction.slice(0, 120)}»\n\nBu 30–90 soniya davom etadi.`);
  try {
    if (!env.JOBS) throw new Error("Workflows (JOBS) ulanmagan");
    await env.JOBS.create({ params: { kind: "edit", chatId, userId: u.id, topic: instruction.slice(0, 1500), workId: d.opts.workId, opts: {}, cost, waitMsgId: wait?.result?.message_id || null, info: titleInfoOf(u) } });
    await clearDraft(env, u.id);
  } catch (e) {
    await unlockUser(env, u.id);
    await say(env, chatId, `❌ Tahrirlashni boshlab bo'lmadi: ${String(e?.message || e).slice(0, 200)}`);
  }
}

// ---------------- Ishni boshlash ----------------
async function startJob(env, chatId, u, d, api = false) {
  const stop = (text, extra) => api ? { error: text } : say(env, chatId, text, extra);
  const cost = priceOf(env, d), k = KINDS[d.kind];
  const editOr = (text, extra = {}) => d.msg_id
    ? tg(env, "editMessageText", { chat_id: chatId, message_id: d.msg_id, text, ...extra })
    : say(env, chatId, text, extra);

  if (!(await isSubscribed(env, u.id))) {
    return stop("📢 Botdan foydalanish uchun kanalimizga obuna bo'ling, so'ng «🚀 Yasash» tugmasini qayta bosing.",
      { reply_markup: { inline_keyboard: [[{ text: "➕ Obuna bo'lish", url: `https://t.me/${String(env.CHANNEL).replace("@", "")}` }]] } });
  }
  const q = quota(env, u);
  if (!planCovers(u, d.kind) && q.total < cost) {
    return stop(`⏳ Hisobingizda mablag' yetarli emas: ${k.label} — ${som(cost)}, hisobingizda ${som(q.total)}.\n\nYana ${som(cost - q.total)} kerak. Hisobni to'ldiring 👇`,
      { reply_markup: { inline_keyboard: [[{ text: "💰 Hisobni to'ldirish", callback_data: "pkgs" }]] } });
  }
  if ((await countToday(env)) >= num(env.GLOBAL_DAILY, 300))
    return stop("😔 Bugun bot juda band, kunlik umumiy limit tugadi. Iltimos, ertaga urinib ko'ring.");

  const all = await pendingSources(env, u.id);
  const rows = all.filter(r => r.mime !== "note");
  const notes = all.filter(r => r.mime === "note").map(r => r.name).join(". ");
  const topic = [notes, d.topic].filter(Boolean).join(". ").slice(0, 300);
  if (!rows.length && topic.length < 3) return stop("Mavzuni to'liqroq yozing 🙂");

  if (!(await lockUser(env, u.id)))
    return stop("⏳ Oldingi so'rovingiz hali tayyorlanmoqda. U tugagach, «🚀 Yasash» tugmasini qayta bosing.");

  const long = d.kind === "kurs" || d.kind === "mustaqil" || d.kind === "toplam";
  const wait = await editOr(`⏳ ${k.icon} ${k.label} tayyorlanmoqda\n\n▱▱▱▱▱▱▱▱▱▱ 0%\n📝 ${topic || "manba asosida"}\n\n⏱ Taxminan ${long ? "3–6 daqiqa" : "1–2 daqiqa"}. Tayyor bo'lgach, fayl shu yerga keladi.`);
  const waitMsgId = d.msg_id || wait?.result?.message_id || null;
  try {
    if (!env.JOBS) throw new Error("Workflows (JOBS) ulanmagan");
    await env.JOBS.create({
      params: {
        kind: d.kind, chatId, userId: u.id, topic, opts: d.opts, cost, waitMsgId,
        rows: rows.map(r => ({ file_id: r.file_id, mime: r.mime, name: r.name })),
        info: titleInfoOf(u),
      },
    });
    await clearDraft(env, u.id);
    return { ok: true };
  } catch (e) {
    await unlockUser(env, u.id);
    await say(env, chatId, `❌ Ishni boshlab bo'lmadi: ${String(e?.message || e).slice(0, 200)}`);
    if (env.ADMIN_ID) await say(env, Number(env.ADMIN_ID), `⚠️ Workflow xatosi: ${String(e?.message || e).slice(0, 500)}`);
    return { error: "Ishni boshlab bo'lmadi" };
  }
}

// ---------------- Mini App uchun ----------------
// Ilovadan kelgan buyurtma: xuddi «🚀 Yasash» bosilgandek ishlaydi, natija chatga keladi
export async function appCreate(env, from, { kind, topic, opts }) {
  await ensureSchema(env);
  const u = await getUser(env, from);
  if (u.blocked) return { error: "⛔ Siz bloklangansiz" };
  if (!KINDS[kind] || !DEFAULTS[kind]) return { error: "Xizmat topilmadi" };
  const clean = { ...DEFAULTS[kind], lang: u.lang || DEFAULTS[kind].lang };
  for (const [k, v] of Object.entries(opts || {})) if (k in clean || ["design", "format", "teams", "players", "mp", "game", "level", "variants", "size", "count", "theme", "minutes", "quiz", "metod", "illus", "lang"].includes(k)) clean[k] = v;
  if (clean.lang && LANGS[clean.lang]) await env.DB.prepare("UPDATE users SET lang = ? WHERE id = ?").bind(clean.lang, u.id).run();
  const d = { kind, step: "options", topic: String(topic || "").trim().slice(0, 300), opts: clean };
  if (kind === "pres" && d.topic) d.topic = parseLegacy(d.topic, d.opts);
  return startJob(env, u.id, u, d, true);
}
// Karta orqali to'lov: chatga odatdagi yo'riqnoma (karta raqami, summa, chek) yuboriladi
export async function appCardPay(env, from, pkgId) {
  await ensureSchema(env);
  return handleCallback(env, { id: "app", from, data: `cardpkg:${pkgId}`, message: { chat: { id: from.id }, message_id: 0 } });
}
export const appDefaults = () => DEFAULTS;

// Xizmat tanlanganda: mavzu oldindan yozilgan bo'lsa — darhol sozlamalar, aks holda mavzuni so'raymiz
async function chooseKind(env, chatId, u, kind, editId, extra = {}) {
  const d = extra.fresh ? null : await getDraft(env, u.id);
  const hasSrc = (await pendingSources(env, u.id)).some(r => r.mime !== "note" && r.mime !== "x/darslik");
  if (d && !d.kind && (d.topic || hasSrc)) {
    const nd = { kind, step: "options", topic: d.topic || "", opts: { ...DEFAULTS[kind], lang: u.lang || DEFAULTS[kind].lang } };
    if (kind === "pres" && nd.topic) nd.topic = parseLegacy(nd.topic, nd.opts);
    return showOptions(env, chatId, u, nd, editId);
  }
  await saveDraft(env, u.id, { kind, step: "topic", opts: { ...DEFAULTS[kind], lang: u.lang || DEFAULTS[kind].lang, ...(extra.opts || {}) } });
  const text = `${extra.note ? extra.note + "\n\n" : ""}${ASK_TOPIC[kind]}\n\n💳 Narxi: ${som(costOf(env, kind))}`;
  const kb = { inline_keyboard: [[{ text: "👀 Namuna ko'rish", callback_data: `sample:${kind}` }, { text: "⬅️ Orqaga", callback_data: "new" }]] };
  if (editId) { const r = await tg(env, "editMessageText", { chat_id: chatId, message_id: editId, text, reply_markup: kb }); if (r.ok) return; }
  return say(env, chatId, text, { reply_markup: kb });
}

// ---------------- Xabarlar ----------------
export async function handleMessage(env, msg) {
  if (msg.chat.type !== "private") return;
  const chatId = msg.chat.id, from = msg.from;
  await ensureSchema(env);

  if (msg.successful_payment) return onPaid(env, msg);

  const src = sourceOf(msg);
  const text = (msg.text || msg.caption || "").trim();
  if (!text && !src) return say(env, chatId, "Menyudan tanlang yoki mavzuni yozing 🙂", { reply_markup: MAIN_KB });

  const isAdmin = env.ADMIN_ID && String(from.id) === String(env.ADMIN_ID);
  if (isAdmin && text.startsWith("/")) { const r = await adminCommand(env, chatId, text, msg); if (r) return r; }
  // admin kanaldan darslik PDF ni forward qilsa (yoki izohga #darslik yozsa) — saytga import
  if (isAdmin && msg.document && (src?.mime === "application/pdf") && (msg.forward_origin || msg.forward_from_chat || msg.forward_from || msg.forward_date || /#darslik/i.test(msg.caption || ""))) return importOffer(env, chatId, msg);

  const u = await getUser(env, from);
  if (u.blocked) return say(env, chatId, "⛔ Siz bloklangansiz.");
  if (u.blocked_bot) await env.DB.prepare("UPDATE users SET blocked_bot = 0 WHERE id = ?").bind(u.id).run();

  // --- aloqa: murojaat yozish yoki admin javobi ---
  const d0 = await getDraft(env, u.id);
  if (d0?.step === "name") { // kutubxona: muallif ismi
    if (MENU_TEXTS.has(text) || text.startsWith("/")) await clearDraft(env, u.id);
    else if (await libraryText(env, chatId, u, d0, text, say, clearDraft)) return;
  }
  if (d0?.step === "promo") {
    await clearDraft(env, u.id);
    if (!MENU_TEXTS.has(text) && !text.startsWith("/") && text) {
      const r = await usePromo(env, u.id, text);
      if (r.error) return say(env, chatId, r.error, { reply_markup: { inline_keyboard: [[{ text: "🎟 Qayta kiritish", callback_data: "promo" }]] } });
      const nu = await env.DB.prepare("SELECT credits FROM users WHERE id = ?").bind(u.id).first();
      return say(env, chatId, `🎉 Promokod qabul qilindi! +${som(r.credits)}.\n💰 Balans: ${som(nu?.credits)}`, { reply_markup: MAIN_KB });
    }
  }
  if (d0?.step === "support") {
    if (MENU_TEXTS.has(text) || text.startsWith("/")) await clearDraft(env, u.id);
    else return sendSupport(env, msg, u);
  }
  if (isAdmin) {
    if (d0?.step === "reply" && !MENU_TEXTS.has(text) && !text.startsWith("/")) { await clearDraft(env, u.id); return sendReply(env, msg, d0.opts.to, d0.opts.id); }
    const rt = msg.reply_to_message;
    if (rt && !text.startsWith("/")) {
      const t = await env.DB.prepare("SELECT id, user_id FROM support WHERE admin_msg = ?").bind(rt.message_id).first();
      if (t) return sendReply(env, msg, t.user_id, t.id);
    }
  }

  // --- taklif havolasi orqali kelgan yangi foydalanuvchi ---
  const ref = text.match(/^\/start\s+ref_(\d+)/);
  if (u._new && ref && Number(ref[1]) !== u.id) {
    const inviter = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(Number(ref[1])).first();
    if (inviter) {
      const fb = refFriendBonus(env);
      await env.DB.prepare("UPDATE users SET ref_by = ?, credits = credits + ? WHERE id = ?").bind(inviter.id, fb, u.id).run();
      await say(env, chatId, `🎁 Siz do'stingiz taklifi bilan keldingiz — qo'shimcha ${som(fb)} sovg'a!`);
      await say(env, inviter.id, `👋 Havolangiz orqali yangi do'st qo'shildi: ${u.name || "foydalanuvchi"}. U birinchi ishini yasagach, hisobingizga ${som(refBonus(env))} tushadi.`);
    }
  }

  // --- to'lov cheki ---
  if (src && u.pending_pkg && Date.now() - (u.pending_at || 0) < CHECK_TTL) return onCheck(env, msg, u, src);

  // --- manba (fayl, rasm) ---
  if (src) {
    if (!OK_MIME(src.mime))
      return say(env, chatId, "❌ Bu turdagi fayl qabul qilinmaydi.\nQabul qilinadi: PDF, Word (.docx), .txt yoki rasm (darslik sahifasining surati).");
    if (src.size > MAX_FILE)
      return say(env, chatId, "❌ Fayl juda katta (15 MB gacha). Kerakli paragraf sahifalarini alohida yuboring.");
    const rows = (await pendingSources(env, u.id)).filter(r => r.mime !== "note");
    if (rows.length >= MAX_SOURCES)
      return say(env, chatId, `⚠️ Bitta ish uchun ko'pi bilan ${MAX_SOURCES} ta fayl/rasm. Endi mavzu yoki izohni yozing yoki "tayyor" deb yuboring.`);
    await env.DB.prepare("INSERT INTO sources (user_id, file_id, mime, name, size, group_id, created) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(u.id, src.file_id, src.mime, src.name, src.size, msg.media_group_id || null, Date.now()).run();
    let d = await getDraft(env, u.id);
    if (!d || (d.step !== "topic" && d.step !== "pick" && d.step !== "options")) { d = { kind: null, step: "pick", opts: {} }; await saveDraft(env, u.id, d); }
    if (text && !msg.media_group_id) {
      d.topic = text.slice(0, 300);
      if (!d.kind) { await saveDraft(env, u.id, d); return say(env, chatId, `📎 Manba qabul qilindi.\n\n${pickerText(d.topic)}`, { reply_markup: pickerKb() }); }
      d.step = "options";
      return showOptions(env, chatId, u, d);
    }
    if (msg.media_group_id && text) await addNote(env, u.id, text);
    if (msg.media_group_id && rows.some(r => r.group_id === msg.media_group_id)) return;
    if (!d.kind) return say(env, chatId, `📎 Manba qabul qilindi (${rows.length + 1}/${MAX_SOURCES}).\n\nYana fayl yuborishingiz yoki hozir tanlashingiz mumkin — nima tayyorlaymiz? 👇`, { reply_markup: pickerKb() });
    if (d.step === "options") return showOptions(env, chatId, u, d);
    return say(env, chatId, `📎 Manba qabul qilindi (${rows.length + 1}/${MAX_SOURCES}) — ${KINDS[d.kind].label} uchun.

Endi mavzu yoki izohni yozing, masalan: "3-paragraf"
yoki shunchaki "tayyor" deb yuboring — mavzu fayldan aniqlanadi.`);
  }

  // --- eski menyu tugmasi bosilsa — yangi menyuni ham yuboramiz ---
  if (text === "💎 Kredit olish") await say(env, chatId, "💰 Yangilik: kredit o'rniga endi hisob so'mda! Avvalgi har bir kreditingiz 1 000 so'mga aylantirildi.", { reply_markup: MAIN_KB });
  if (OLD_BUTTONS.has(text)) await say(env, chatId, "✨ Menyu yangilandi — endi hammasi «✨ Yangi ish yaratish» tugmasida.", { reply_markup: MAIN_KB });

  // --- buyruqlar va menyu ---
  if (text.startsWith("/start")) {
    const gp = text.match(/^\/start\s+g_([a-z]+)/); // namuna o'yindagi «Yaratish» tugmasidan
    if (gp && GAMES[gp[1]]) { await clearDraft(env, u.id); return chooseKind(env, chatId, u, "oyin", undefined, { fresh: true, opts: { game: gp[1] }, note: `${GAMES[gp[1]].icon} «${GAMES[gp[1]].label}» o'yinini yaratamiz!` }); }
    await say(env, chatId, help(env, u), { reply_markup: MAIN_KB });
    if (u._new && welcomeCredits(env) > 0) await say(env, chatId, `🎁 Xush kelibsiz! Sizga sovg'a — hisobingizga ${som(welcomeCredits(env))} tushdi.\nBu pulga, masalan, ${Math.floor(welcomeCredits(env) / costOf(env, "pres"))} ta prezentatsiya yoki ${Math.floor(welcomeCredits(env) / costOf(env, "dars"))} ta dars ishlanmasi yasay olasiz.`);
    const appUrl = (await env.DB.prepare("SELECT v FROM kv WHERE k = 'app:url'").first())?.v;
    const kb = pickerKb();
    if (appUrl) kb.inline_keyboard.unshift([{ text: "📱 Ilovada ochish — qulayroq", web_app: { url: appUrl } }]);
    return say(env, chatId, "👇 Boshlash uchun xizmatni tanlang:", { reply_markup: kb });
  }
  if (text === "❓ Yordam" || text === "ℹ️ Yordam" || text === "/help") return say(env, chatId, help(env, u), { reply_markup: helpKb(env) });
  if (text === "✨ Yangi ish yaratish" || text === "/yangi") { await clearDraft(env, u.id); return say(env, chatId, pickerText(), { reply_markup: pickerKb() }); }
  if (text === "📄 Fayldan yaratish" || text === "/fayl") {
    await clearDraft(env, u.id); await saveDraft(env, u.id, { kind: null, step: "pick", topic: "", opts: {} });
    return say(env, chatId, `📄 <b>Fayldan yaratish</b>

Darslik paragrafini, qo'llanma yoki konspektni yuboring — bot faktlarni AYNAN shu matndan oladi, o'zidan to'qimaydi.

📎 Qabul qilinadi:
• PDF (matnli yoki skanerlangan)
• Word (.docx) — sarlavha va jadvallari bilan
• .txt fayl
• Darslik sahifasining surati (rasm)

Bitta ish uchun ${MAX_SOURCES} tagacha fayl yuborish mumkin. Fayl ichidagi rasmlar prezentatsiya slaydlariga ham qo'yiladi 🖼

Faylni hozir shu chatga yuboring 👇 (izohga mavzuni yoki "3-paragraf" deb yozsangiz ham bo'ladi)`, { parse_mode: "HTML" });
  }
  if (text === "📜 Qoidalar" || text === "/terms") return say(env, chatId, terms(env));
  if (text === "💬 Aloqa" || text === "/support") return startSupport(env, chatId, u);
  if (text === "📂 Mening ishlarim" || text === "/ishlarim") return showWorks(env, chatId, u, 0);
  if (text === "/profil") return askName(env, chatId, u, say, saveDraft);
  if (text === "/katalog") {
    const o = String((await env.DB.prepare("SELECT v FROM kv WHERE k = 'app:url'").first())?.v || "").replace(/\/app$/, "");
    return say(env, chatId, `🌍 Ommaviy materiallar katalogi — o'qituvchilar ulashgan o'yin va prezentatsiyalar (o'ynash bepul):\n${o}/katalog`, { reply_markup: { inline_keyboard: [[{ text: "🌍 Katalogni ochish", url: `${o}/katalog` }]] } });
  }
  if (text === "🎁 Do'stlarni taklif" || text === "/taklif") return showInvite(env, chatId, u);
  if (text === "👤 Hisobim" || text === "📊 Limitim" || text === "/hisob" || text === "/balans")
    return say(env, chatId, await accountText(env, u), { reply_markup: { inline_keyboard: [[{ text: "💰 Hisobni to'ldirish", callback_data: "pkgs" }], [{ text: "📋 Xizmatlar va narxlar", callback_data: "svc" }]] } });
  if (text === "💰 Hisobni to'ldirish" || text === "💎 Kredit olish" || text === "💎 Paketlar" || text === "/paketlar") { const v = packagesView(env, u); return say(env, chatId, v.text, { reply_markup: v.reply_markup }); }
  if (text === "/bekor") {
    await clearSources(env, u.id); await clearDraft(env, u.id);
    return say(env, chatId, "🗑 Joriy so'rov va yuborilgan fayllar o'chirildi.", { reply_markup: MAIN_KB });
  }
  if (KIND_BY_TEXT[text]) return chooseKind(env, chatId, u, KIND_BY_TEXT[text]); // eski menyu tugmalari
  if (text.startsWith("/")) return say(env, chatId, help(env, u), { reply_markup: MAIN_KB });

  // --- qoralama bosqichlari ---
  let d = await getDraft(env, u.id);
  if (d?.step === "titul") {
    const info = { ...titleInfoOf(u), ...parseTitleInfo(text) };
    await env.DB.prepare("UPDATE users SET title_info = ? WHERE id = ?").bind(JSON.stringify(info), u.id).run();
    u.title_info = JSON.stringify(info);
    d.step = "options";
    await say(env, chatId, "✅ Saqlandi.");
    return showOptions(env, chatId, u, d);
  }
  if (d?.step === "edit") {
    if (text.length < 4) return say(env, chatId, "Nimani o'zgartirish kerakligini to'liqroq yozing 🙂");
    return startEdit(env, chatId, u, d, text);
  }
  // Uzun matn (o'qituvchining savollari, darslik paragrafi) — manba sifatida saqlanadi
  if (text.length > LONG_TEXT) {
    const rows = (await pendingSources(env, u.id)).filter(r => r.mime !== "note");
    if (rows.length >= MAX_SOURCES)
      return say(env, chatId, `⚠️ Bitta ish uchun ko'pi bilan ${MAX_SOURCES} ta manba. Endi «🚀 Yasash» ni bosing yoki /bekor bilan qaytadan boshlang.`);
    await env.DB.prepare("INSERT INTO sources (user_id, file_id, mime, name, size, group_id, created) VALUES (?, ?, 'text/inline', ?, ?, NULL, ?)")
      .bind(u.id, text.slice(0, 40000), "matn", text.length, Date.now()).run();
    if (!d || !d.kind) {
      await saveDraft(env, u.id, { kind: null, step: "pick", topic: "", opts: {} });
      return say(env, chatId, `📋 Matningiz qabul qilindi (${rows.length + 1}/${MAX_SOURCES}) — material aynan shu matn asosida tuziladi.\n\nNima tayyorlaymiz? 👇`, { reply_markup: pickerKb() });
    }
    d.step = "options";
    await say(env, chatId, `📋 Matningiz qabul qilindi — ${KINDS[d.kind].label} aynan shu matn asosida tuziladi.`);
    return showOptions(env, chatId, u, d);
  }
  const ready = /^(tayyor|boshla|ok|ha)$/i.test(text);
  // Xizmat hali tanlanmagan — mavzuni eslab qolib, nima tayyorlashni so'raymiz
  if (!d || !d.kind) {
    if (ready) return say(env, chatId, "Nima tayyorlaymiz? 👇", { reply_markup: pickerKb() });
    if (text.length < 3) return say(env, chatId, "Mavzuni to'liqroq yozing 🙂");
    await saveDraft(env, u.id, { kind: null, step: "pick", topic: text.slice(0, 300), opts: {} });
    return say(env, chatId, pickerText(text.slice(0, 300)), { reply_markup: pickerKb() });
  }
  d.topic = ready ? "" : (d.kind === "pres" ? parseLegacy(text, d.opts) : text).slice(0, 300);
  d.step = "options";
  if (!ready && d.topic.length < 3) return say(env, chatId, "Mavzuni to'liqroq yozing 🙂");
  if (ready && !(await pendingSources(env, u.id)).some(r => r.mime !== "note" && r.mime !== "x/darslik"))
    return say(env, chatId, "Avval mavzuni yozing yoki darslik faylini yuboring 🙂");
  return showOptions(env, chatId, u, d);
}

// ---------------- Tugmalar ----------------
export async function handleCallback(env, cq) {
  await ensureSchema(env);
  const chatId = cq.message?.chat?.id, data = cq.data || "";
  const ack = (text = "") => tg(env, "answerCallbackQuery", { callback_query_id: cq.id, text });
  if (!chatId) return ack();
  const u = await getUser(env, cq.from);
  if (u.blocked) return ack("⛔ Siz bloklangansiz");

  if (data.startsWith("vis")) { if (await libraryCallback(env, cq, u, data, ack, say, saveDraft)) return; }
  if (data.startsWith("sample:")) {
    const kind = data.slice(7);
    if (kind.startsWith("g:")) { await ack("Namuna tayyorlanmoqda..."); return sendSample(env, chatId, "oyin", costOf(env, "oyin"), kind.slice(2)); }
    if (kind === "oyin") { await ack(); return sendGameSampleMenu(env, chatId); }
    if (!KINDS[kind]) return ack();
    await ack("Namuna tayyorlanmoqda...");
    return sendSample(env, chatId, kind, costOf(env, kind));
  }
  if (data === "bc:ok" || data === "bc:no") {
    if (!env.ADMIN_ID || String(cq.from.id) !== String(env.ADMIN_ID)) return ack("Faqat admin uchun");
    const row = await env.DB.prepare("SELECT v FROM kv WHERE k = 'bc:pending'").first();
    await env.DB.prepare("DELETE FROM kv WHERE k = 'bc:pending'").run();
    if (data === "bc:no" || !row) { await ack("Bekor qilindi"); return tg(env, "editMessageText", { chat_id: chatId, message_id: cq.message.message_id, text: "❌ Xabar tarqatish bekor qilindi." }); }
    await ack("Boshlandi");
    if (!env.BCAST) return say(env, chatId, "❌ Xabar tarqatish (BCAST) ulanmagan.");
    await env.BCAST.create({ params: { ...JSON.parse(row.v), adminChat: chatId } });
    return tg(env, "editMessageText", { chat_id: chatId, message_id: cq.message.message_id, text: "📣 Xabar tarqatish boshlandi. Tugagach, hisobot keladi." });
  }
  if (data === "new") { await ack(); await clearDraft(env, u.id); return tg(env, "editMessageText", { chat_id: chatId, message_id: cq.message.message_id, text: pickerText(), reply_markup: pickerKb() }).then(r => r.ok ? r : say(env, chatId, pickerText(), { reply_markup: pickerKb() })); }
  if (data === "svc") { await ack(); return say(env, chatId, servicesText(env), { reply_markup: { inline_keyboard: [[{ text: "✨ Yangi ish yaratish", callback_data: "new" }]] } }); }
  if (/^bk[icsx]:/.test(data)) return importCallback(env, cq, data, ack);
  if (data.startsWith("k:")) { const kind = data.slice(2); await ack(); if (!KINDS[kind]) return; return chooseKind(env, chatId, u, kind, cq.message.message_id); }
  if (data === "support") { await ack(); return startSupport(env, chatId, u); }
  if (data.startsWith("supclose:")) {
    if (!env.ADMIN_ID || String(cq.from.id) !== String(env.ADMIN_ID)) return ack("Faqat admin uchun");
    await env.DB.prepare("UPDATE support SET status = 'closed' WHERE id = ?").bind(Number(data.slice(9))).run();
    await ack("Yopildi");
    return tg(env, "editMessageReplyMarkup", { chat_id: chatId, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
  }
  if (data === "supcancel") { await clearDraft(env, u.id); await ack("Bekor qilindi"); return tg(env, "editMessageText", { chat_id: chatId, message_id: cq.message.message_id, text: "❌ Bekor qilindi." }); }
  if (data.startsWith("rep:")) {
    if (!env.ADMIN_ID || String(cq.from.id) !== String(env.ADMIN_ID)) return ack("Faqat admin uchun");
    const [, to, id] = data.split(":");
    await saveDraft(env, u.id, { kind: "reply", step: "reply", topic: "", opts: { to: Number(to), id: Number(id) } });
    await ack();
    return say(env, chatId, `✍️ #${id} murojaatga javobingizni yozing (matn, rasm yoki fayl).\nBekor qilish: /bekor`);
  }
  if (data.startsWith("ed:")) {
    const w = await env.DB.prepare("SELECT id, kind, title, data IS NOT NULL AS ok FROM works WHERE id = ? AND user_id = ?").bind(Number(data.slice(3)), u.id).first();
    if (!w?.ok) return ack("Bu faylni tahrirlab bo'lmaydi");
    await ack();
    await saveDraft(env, u.id, { kind: "edit", step: "edit", topic: "", opts: { workId: w.id, of: w.kind } });
    return say(env, chatId, `✏️ «${w.title}» — nimani o'zgartiramiz?

Iltimosingizni oddiy so'z bilan yozing. Masalan:
${EDIT_HINTS[w.kind] || EDIT_HINTS.doc}

💳 Narxi: ${som(EDIT_COST(env))}. Yangi fayl alohida keladi, eskisi ham saqlanib qoladi.`, { reply_markup: { inline_keyboard: [[{ text: "❌ Bekor qilish", callback_data: "edcancel" }]] } });
  }
  if (data === "edcancel") { await clearDraft(env, u.id); await ack("Bekor qilindi"); return tg(env, "editMessageText", { chat_id: chatId, message_id: cq.message.message_id, text: "❌ Tahrirlash bekor qilindi." }); }
  if (data.startsWith("wp:")) { await ack(); return showWorks(env, chatId, u, Number(data.slice(3)) || 0, cq.message.message_id); }
  if (data.startsWith("w:")) {
    const w = await env.DB.prepare("SELECT * FROM works WHERE id = ? AND user_id = ?").bind(Number(data.slice(2)), u.id).first();
    if (!w) return ack("Fayl topilmadi");
    await ack();
    const v = VIS[w.vis] || VIS.private;
    if (w.kind === "oyin" && /\.html?$/i.test(w.file_name || "")) // o'yin — faqat brauzerda
      return tg(env, "sendMessage", { chat_id: chatId, text: `🎮 ${w.title}\n🕓 ${w.created}\n${v.icon} ${v.label} — ${v.note}`,
        reply_markup: { inline_keyboard: [[{ text: "▶️ Brauzerda o'ynash", url: await playUrl(env, w) }], ...(w.data ? [[{ text: `✏️ Tahrirlash (${som(EDIT_COST(env))})`, callback_data: `ed:${w.id}` }]] : []), visRow(w.id, w.vis || "private")] } });
    const r = await tg(env, "sendDocument", { chat_id: chatId, document: w.file_id, caption: `📂 ${w.title}\n🕓 ${w.created}\n${v.icon} ${v.label} — ${v.note}${w.vis && w.vis !== "private" ? `\n${await workUrl(env, w)}` : ""}`,
      reply_markup: { inline_keyboard: [...(w.data ? [[{ text: `✏️ Tahrirlash (${som(EDIT_COST(env))})`, callback_data: `ed:${w.id}` }]] : []), visRow(w.id, w.vis || "private")] } });
    if (!r.ok) return say(env, chatId, "❌ Faylni qayta yuborib bo'lmadi. Uni qaytadan yasashingiz kerak bo'ladi.");
    return;
  }
  if (data === "stars") { await ack(); const v = starsView(env); return say(env, chatId, v.text, { reply_markup: v.reply_markup }); }
  if (data === "promo") {
    await ack();
    await saveDraft(env, u.id, { kind: "promo", step: "promo", topic: "", opts: {} });
    return say(env, chatId, "🎟 Promokodni yozing:", { reply_markup: { inline_keyboard: [[{ text: "❌ Bekor qilish", callback_data: "supcancel" }]] } });
  }
  if (data.startsWith("mkg:")) { // namunadan «Shunday o'yin yaratish»
    const g = data.slice(4); await ack();
    if (!GAMES[g]) return;
    await clearDraft(env, u.id);
    return chooseKind(env, chatId, u, "oyin", undefined, { fresh: true, opts: { game: g }, note: `${GAMES[g].icon} «${GAMES[g].label}» o'yinini yaratamiz!` });
  }
  if (data.startsWith("live:")) { // jonli sinf xonasi
    await ack("Xona ochilmoqda...");
    const r = await roomFromWork(env, data.slice(5), u.id);
    if (r.error) return say(env, chatId, `❌ ${r.error}`);
    const origin = String((await env.DB.prepare("SELECT v FROM kv WHERE k = 'app:url'").first())?.v || "").replace(/\/app$/, "");
    return say(env, chatId, `🔴 Jonli sinf xonasi ochildi\n\n🔢 Kod: ${r.code}\n❓ ${r.n} ta savol\n\n1️⃣ «Doskada ochish» ni proyektor/kompyuterda oching.\n2️⃣ O'quvchilar telefondan ${origin}/live saytiga kirib kodni yozadi yoki doskadagi QR-kodni skanerlaydi.\n3️⃣ «▶ Boshlash» — har savolga 20 soniya, tez javob — ko'p ball.`,
      { reply_markup: { inline_keyboard: [[{ text: "🖥 Doskada ochish", url: origin + r.host }], [{ text: "📱 O'quvchi havolasi", url: origin + r.join }]] } });
  }
  if (data.startsWith("auto:")) { // Click / Payme: buyurtma ochiladi, to'lov sahifasiga havola beriladi
    if (!autoPayOn(env)) return ack("Bu usul hozircha mavjud emas");
    const order = await createOrder(env, u.id, data.slice(5));
    await ack();
    if (!order) return;
    const links = await payLinks(env, order);
    return say(env, chatId, `⚡ Hisobni to'ldirish — ${som(order.pkg.som)}

Quyidagi tugmani bosing va ${links.map(l => l.name).join(" yoki ")} orqali to'lang. To'lov o'tishi bilan pul hisobingizga avtomatik tushadi — chek yuborish shart emas.

🧾 Buyurtma №${order.id}`, { reply_markup: { inline_keyboard: [...links.map(l => [{ text: `💳 ${l.name} orqali to'lash — ${som(order.pkg.som)}`, url: l.url }]), [{ text: "⬅️ Orqaga", callback_data: "pkgs" }]] } });
  }
  if (data.startsWith("uzs:")) {
    const pkg = packages(env).find(p => p.id === data.slice(4));
    if (!pkg || !env.PAY_TOKEN || payTest(env)) return ack("Bu usul hozircha mavjud emas");
    await ack();
    const r = await tg(env, "sendInvoice", {
      chat_id: chatId, title: `Hisobni to'ldirish — ${pkgName(pkg)}`,
      description: `Slayd Core hisobiga ${pkgName(pkg)}: prezentatsiya, dars ishlanmasi, test, o'yin va boshqa materiallar uchun. Muddatsiz.`,
      payload: `uzs:${pkg.id}:${u.id}`, provider_token: env.PAY_TOKEN, currency: "UZS",
      prices: [{ label: `Hisobga ${pkgName(pkg)}`, amount: Math.round(pkg.som * 100) }],
    });
    if (!r.ok) return say(env, chatId, `❌ To'lov oynasini ochib bo'lmadi: ${r.description || ""}\nKarta orqali to'lashingiz mumkin.`, { reply_markup: { inline_keyboard: [[{ text: "💳 Karta orqali", callback_data: "card" }]] } });
    return;
  }
  if (data === "pkgs") { await ack(); const v = packagesView(env, u); return say(env, chatId, v.text, { reply_markup: v.reply_markup }); }
  if (data === "card") { await ack(); const v = cardPackagesView(env); return say(env, chatId, v.text, { reply_markup: v.reply_markup }); }
  if (data.startsWith("cardpkg:")) {
    const pkg = packages(env).find(p => p.id === data.slice(8));
    await ack();
    if (!pkg) return;
    if (!env.CARD_INFO) return say(env, chatId, `💳 Karta orqali to'lov hozircha sozlanmagan.${env.SUPPORT ? ` Admin bilan bog'laning: ${env.SUPPORT}` : ""}`);
    await env.DB.prepare("UPDATE users SET pending_pkg = ?, pending_at = ? WHERE id = ?").bind(pkg.id, Date.now(), u.id).run();
    const amt = cardAmount(pkg, u.id);
    const cardNo = (String(env.CARD_NUMBER || env.CARD_INFO).match(/\d[\d ]{14,22}\d/) || [""])[0].replace(/\s+/g, "");
    const kb = [];
    if (env.PAY_LINK) kb.push([{ text: `💳 To'lov qilish — ${som(amt)}`, url: env.PAY_LINK }]);
    if (cardNo) kb.push([{ text: `📋 Karta raqamini nusxalash`, copy_text: { text: cardNo } }]);
    kb.push([{ text: `📋 Summani nusxalash (${som(amt)})`, copy_text: { text: String(amt) } }]);
    kb.push([{ text: "❌ Bekor qilish", callback_data: "cardcancel" }]);
    const H = x => String(x ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const cardLine = H(env.CARD_INFO).replace(/\d[\d ]{14,22}\d/, m => `<b>${m}</b>`);
    return say(env, chatId, `💳 Hisobni to'ldirish — <b>${H(som(amt))}</b>${amt !== pkg.credits ? ` (hisobga ${H(pkgName(pkg))})` : ""}

${env.PAY_LINK ? "1️⃣ «💳 To'lov qilish» tugmasini bosing" : "1️⃣ Karta raqami va summani tugmalar bilan nusxalang, Click yoki Payme ilovasida «Kartaga o'tkazma» qiling"}:
💳 ${cardLine}
💰 Summa: <b>${H(som(amt))}</b>

2️⃣ To'lov chekini (skrinshot) shu yerga yuboring — admin tasdiqlagach pul hisobingizga tushadi.`, { parse_mode: "HTML", reply_markup: { inline_keyboard: kb } });
  }
  if (data === "cardcancel") {
    await env.DB.prepare("UPDATE users SET pending_pkg = NULL, pending_at = 0 WHERE id = ?").bind(u.id).run();
    await ack("Bekor qilindi");
    return tg(env, "editMessageText", { chat_id: chatId, message_id: cq.message.message_id, text: "❌ To'lov bekor qilindi." });
  }
  if (data.startsWith("chk:")) { const [, act, id] = data.split(":"); return reviewCheck(env, cq, act === "ok", Number(id)); }
  if (data.startsWith("buy:")) {
    const pkg = packages(env).find(p => p.id === data.slice(4));
    if (!pkg) return ack("Paket topilmadi");
    await ack();
    const r = await tg(env, "sendInvoice", {
      chat_id: chatId, title: `Hisobga ${pkgName(pkg)}`,
      description: `Slayd Core hisobiga ${pkgName(pkg)}: prezentatsiya, dars ishlanmasi, o'yin, mustaqil va kurs ishlari uchun. Muddatsiz.`,
      payload: `${pkg.id}:${u.id}`, provider_token: "", currency: "XTR",
      prices: [{ label: `Hisobga ${pkgName(pkg)}`, amount: pkg.stars }],
    });
    if (!r.ok) return say(env, chatId, `❌ To'lov oynasini ochib bo'lmadi: ${r.description || ""}`);
    return;
  }

  const d = await getDraft(env, u.id);
  if (!d || !d.kind || ["edit", "support", "reply", "promo"].includes(d.kind) || d.step === "topic") { await ack("Bu so'rov eskirgan"); return say(env, chatId, "Menyudan qaytadan tanlang 🙂", { reply_markup: MAIN_KB }); }
  d.msg_id = cq.message.message_id;

  if (data === "cancel") {
    await clearDraft(env, u.id); await clearSources(env, u.id); await ack("Bekor qilindi");
    return tg(env, "editMessageText", { chat_id: chatId, message_id: d.msg_id, text: "❌ Bekor qilindi." });
  }
  if (data === "titul") {
    d.step = "titul"; await saveDraft(env, u.id, d); await ack();
    const info = titleInfoOf(u);
    const cur = Object.keys(info).length ? `\n\nHozirgi ma'lumotlar:\n${Object.values(info).join("\n")}` : "";
    return say(env, chatId, TITUL_HELP + cur);
  }
  if (data === "go") { await ack("Boshlandi"); return startJob(env, chatId, u, d); }
  if (data === "adv") { d.opts._adv = !d.opts._adv; await saveDraft(env, u.id, d); await ack(); return showOptions(env, chatId, u, d, d.msg_id); }

  if (data.startsWith("c:")) {
    const [, key, val] = data.split(":");
    if (key === "quiz") d.opts[key] = !d.opts[key];
    else if (key === "metod") d.opts.metod = !d.opts.metod;
    else if (key === "illus") d.opts.illus = !d.opts.illus;
    else if (key === "lang" || key === "size" || key === "game" || key === "level" || key === "format") d.opts[key] = val;
    else d.opts[key] = Number(val);
    if (key === "lang" && LANGS[val]) await env.DB.prepare("UPDATE users SET lang = ? WHERE id = ?").bind(val, u.id).run();
    d.step = "options";
    await saveDraft(env, u.id, d);
    await ack();
    return showOptions(env, chatId, u, d, d.msg_id);
  }
  return ack();
}

// ---------------- To'lov ----------------
export async function handlePreCheckout(env, pq) {
  const parts = String(pq.invoice_payload || "").split(":"), uzs = parts[0] === "uzs";
  const pkg = packages(env).find(p => p.id === (uzs ? parts[1] : parts[0]));
  if (uzs && payTest(env))
    return tg(env, "answerPreCheckoutQuery", { pre_checkout_query_id: pq.id, ok: false, error_message: "Onlayn to'lov hozircha sinov rejimida. Karta o'tkazmasi orqali to'lang." });
  const ok = !!pkg && (uzs
    ? pq.currency === "UZS" && Number(pq.total_amount) === Math.round(pkg.som * 100)
    : pq.currency === "XTR" && Number(pq.total_amount) === Number(pkg.stars));
  return tg(env, "answerPreCheckoutQuery", ok
    ? { pre_checkout_query_id: pq.id, ok: true }
    : { pre_checkout_query_id: pq.id, ok: false, error_message: "Paket narxi o'zgargan. Iltimos, «💰 Hisobni to'ldirish» dan qayta tanlang." });
}

async function onPaid(env, msg) {
  const sp = msg.successful_payment, chatId = msg.chat.id;
  const parts = String(sp.invoice_payload || "").split(":"), uzs = parts[0] === "uzs";
  const pid = uzs ? parts[1] : parts[0];
  const pkg = packages(env).find(p => p.id === pid) || { id: pid, credits: 0, stars: sp.total_amount };
  await getUser(env, msg.from);
  if (uzs && payTest(env)) { // sinov to'lovi: pul yechilmagan — hisobga ham qo'shilmaydi
    await say(env, chatId, `🧪 Bu SINOV to'lovi edi (test token). Kartadan pul yechilmaydi, shuning uchun hisobga ham hech narsa qo'shilmadi.\nHaqiqiy to'lov uchun BotFather'dan «Live» token olib, PAY_TOKEN ga qo'ying.`, { reply_markup: MAIN_KB });
    return;
  }
  const added = await addPayment(env, msg.from.id, uzs ? { ...pkg, som: sp.total_amount / 100 } : pkg, sp.telegram_payment_charge_id, uzs ? "online" : "stars");
  if (added) await say(env, chatId, await paidText(env, msg.from.id, pkg), { reply_markup: MAIN_KB });
  if (env.ADMIN_ID) await say(env, Number(env.ADMIN_ID), `💰 Yangi to'lov: ${msg.from.first_name || ""} (${msg.from.id}) — ${uzs ? som(sp.total_amount / 100) + " (onlayn)" : sp.total_amount + " ⭐"}, hisobga ${pkgName(pkg)}`);
}
