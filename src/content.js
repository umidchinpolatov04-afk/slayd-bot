// AI uchun topshiriqlar (promptlar) va hujjatlarni yig'ish
import { llm, llmJson, cleanText } from "./ai.js";
import { buildDocx, estimatePages, DOC_THEMES, pickTheme, tint } from "./docx.js";
import { GAMES } from "./game.js";
import { T as TRL } from "./i18n.js";
import { vennPng } from "./png.js";
import { safePng } from "./render.js";
import { lessonMapSvg, packMethodPages, ICON_NAMES, ILLUS_NAMES } from "./visuals.js";
import { explainPrompt } from "./explain.js";
import { pickFan } from "./bgbase.js";

export const LANGS = {
  uz:  { label: "O‘zbek", rule: "Til: faqat o'zbek tili, lotin yozuvi (o‘, g‘ harflarida ‘ belgisi; tutuq belgisi uchun ’)." },
  uzc: { label: "Ўзбек", rule: "Til: o'zbek tili, faqat KIRILL yozuvida (ў, қ, ғ, ҳ harflari bilan). Lotin harflarini ishlatma." },
  ru:  { label: "Русский", rule: "ЯЗЫК ОТВЕТА: ТОЛЬКО РУССКИЙ. Весь текст — заголовки, пункты, вопросы, варианты ответов, таблицы, подписи, имена и термины — пиши на русском языке, даже если тема и источники на узбекском (переводи их). Узбекских слов не используй." },
  en:  { label: "English", rule: "OUTPUT LANGUAGE: ENGLISH ONLY. Write every piece of text — titles, bullets, questions, answer options, tables, captions, names and terms — in English, even if the topic and sources are in Uzbek (translate them). Do not use Uzbek words." },
};
const langRule = l => (LANGS[l] || LANGS.uz).rule;
// Javob tili haqida yakuniy eslatma — prompt oxirida (uzun o'zbekcha topshiriqdan keyin ham til to'g'ri bo'lsin)
const LANGS_NAME = l => ({ uz: "o'zbek (lotin)", uzc: "o'zbek (kirill)", ru: "rus", en: "ingliz", kk: "qozoq", kaa: "qoraqalpoq" })[l] || "o'zbek (lotin)";
const LANG_END = l => l === "ru" ? "\n\nНАПОМИНАНИЕ: все текстовые значения в ответе — ТОЛЬКО на русском языке (ключи JSON не меняй)."
  : l === "en" ? "\n\nREMINDER: every text value in the answer must be in ENGLISH only (keep JSON keys unchanged)."
  : l === "uzc" ? "\n\nESLATMA: barcha matn faqat o'zbek KIRILL yozuvida bo'lsin (JSON kalitlarini o'zgartirma)." : "";

// Wikipedia ma'lumotnomasi (foydalanuvchi o'z manbasini yubormagan bo'lsa) — faktlarni aniqlashtirish uchun
const REF_RULE = "\n\nYuqoridagi MA'LUMOTNOMA'dan (Wikipedia) sanalar, ismlar, raqamlar va atamalarni aniqlashtirish uchun foydalan; maktab darsligiga mos, ishonchli faktlarni tanla. Agar ma'lumotnoma mavzuning o'zi haqida emas (masalan, shu nomdagi muzey, tashkilot, kitob yoki film haqida) bo'lsa — uni E'TIBORSIZ qoldir va faqat mavzuning o'zini yoz.";
const R = (prompt, parts, wiki, lang) => wiki && !parts.length
  ? { prompt: prompt + REF_RULE + LANG_END(lang), parts: [{ text: `--- MA'LUMOTNOMA (Wikipedia) ---\n${wiki}` }] }
  : { prompt: prompt + LANG_END(lang), parts };

// ---------------- Hujjatlar uchun infografikalar ----------------
const IG_RULE = (n) => `"infographics" — ${n} ta infografika/sxema, mavzuga eng moslarini tanla (har xil turda):
  {"type":"cause_effect","title":"...","causes":["2-3 ta sabab, 3-8 so'z"],"event":"markaziy voqea 2-5 so'z","effects":["2-3 ta oqibat, 3-8 so'z"]}
  {"type":"process","title":"...","steps":["3-5 bosqich, har biri 2-6 so'z"]}
  {"type":"compare","title":"...","columns":["Mezon","A","B"],"rows":[["mezon","A haqida","B haqida"]]}  — 3-5 qator, qiyoslash jadvali
  {"type":"timeline","title":"...","events":[{"year":"...","text":"6-14 so'z"}]}  — 3-6 ta
  {"type":"bars","title":"...","unit":"...","items":[{"label":"...","value":0}]}  — 3-6 ta, FAQAT ishonchli sonlar bo'lsa
  {"type":"cluster","title":"...","center":"1-3 so'z","branches":[{"name":"1-3 so'z","text":"6-14 so'z"}]}  — 4-8 ta shox`;

export function igBlocks(ig, { blank = false, lang = "uz" } = {}) {
  const tt = TRL(lang);
  if (!ig?.type) return [];
  const head = ig.title ? [{ t: "center", text: ig.title, b: true, sz: 24, color: "333333", after: 80, keep: true }] : [];
  const B = "____________";
  switch (ig.type) {
    case "cause_effect": {
      const ca = (ig.causes || []).slice(0, 3), ef = (ig.effects || []).slice(0, 3);
      if (!ca.length || !ig.event) return [];
      return [...head, { t: "flow", cells: [
        { title: tt("SABABLAR"), text: ca.map(x => `• ${x}`).join("\n") }, { arrow: true },
        { main: true, text: ig.event }, { arrow: true },
        { title: tt("OQIBATLAR"), text: blank ? ef.map((_, i) => `${i + 1}. ${B}`).join("\n") : ef.map(x => `• ${x}`).join("\n"), blank }] }];
    }
    case "process": {
      const st = (ig.steps || []).map(x => (typeof x === "string" ? x : x?.name || "")).filter(Boolean).slice(0, 5);
      if (st.length < 2) return [];
      const cells = []; st.forEach((x, i) => { if (i) cells.push({ arrow: true }); cells.push({ title: `${i + 1}`, text: blank && i % 2 ? B : x, blank: blank && i % 2 }); });
      return [...head, { t: "flow", cells }];
    }
    case "compare": {
      const cols = (ig.columns || []).slice(0, 4).map(String), rows = (ig.rows || []).filter(Array.isArray).slice(0, 6);
      if (cols.length < 2 || !rows.length) return [];
      return [...head, { t: "table", rows: [cols, ...rows.map(r => cols.map((_, i) => (blank && i > 0 ? "" : String(r[i] ?? ""))))] }];
    }
    case "timeline": {
      const ev = (ig.events || []).filter(x => x?.year).slice(0, 6);
      if (ev.length < 2) return [];
      return [...head, { t: "table", center: true, zebra: false, rows: [ev.map(x => String(x.year)), ev.map(x => (blank ? "" : x.text || ""))] }];
    }
    case "bars": {
      const it = (ig.items || []).filter(x => isFinite(Number(x.value)) && x.label).slice(0, 8);
      if (it.length < 2) return [];
      return [...head, { t: "barchart", items: it, unit: ig.unit || "" }];
    }
    case "cluster": {
      const br = (ig.branches || []).map(x => (typeof x === "string" ? { name: x } : x)).filter(x => x?.name).slice(0, 8);
      if (br.length < 3 || !ig.center) return [];
      return [...head, { t: "cluster", center: ig.center, branches: blank ? br.map(() => ({ name: B, blank: true })) : br }];
    }
  }
  return [];
}

const srcRule = hasSrc => hasSrc
  ? "MUHIM: yuqoridagi MANBA(lar)dan foydalan. Faktlar, sanalar, ismlar va ta'riflarni manbadan ol, manbada yo'q faktni o'ylab topma. Manba boshqa tilda bo'lsa ham ko'rsatilgan tilda yoz."
  : "Faktlar aniq va ishonchli bo'lsin, sanalar va raqamlarni o'ylab topma.";

// ---------------- Prezentatsiya ----------------
// Fanga mos asosiy qism: qaysi infografikalar shu fanning tabiiy tili (mavzudan taxmin qilinadi, AI "fan" ni ham o'zi aniqlaydi)
const FAN_TUZILMA = {
  tarix: `ALBATTA 1 ta "map" slaydi (mavzudagi davlatlar, shaharlar, poytaxtlar aniq koordinatalar bilan; "hudud" — tarixiy davlat hududi), voqealar ketma-ketligi "timeline"/"milestones", sabab-oqibat "cause_effect", hudud va yurishlar "map", shaxslar "person"/"gallery", davlat boshqaruvi "structure"/"pyramid", taqqoslash "table", madaniyat va obidalar "gallery"/"explain"`,
  geografiya: `joylashuv "map", tabiiy jarayon "cycle"/"process", ko'rsatkichlar (maydon, aholi, balandlik) "kpi"/"ranking"/"hbar" — faqat aniq raqamlar bilan, tasnif "tree"/"structure", hududlar taqqoslash "table"/"comparison", O'zbekiston viloyatlari bo'yicha ma'lumot "regions"`,
  biologiya: `tuzilish "explain" (ichki tuzilish rasmi), tasnif "tree"/"structure", hayotiy jarayon "cycle"/"process"/"steps", organlar/qismlar vazifasi "table", taqqoslash (o'simlik va hayvon hujayrasi kabi) "comparison"/"venn", sabab-oqibat "cause_effect"`,
  kimyo: `ta'rif "definition", reaksiya va qonun "formula", modda tuzilishi "explain"/"structure", tasnif "tree", jarayon (tajriba bosqichlari) "steps", xossalar taqqoslash "table", hayotiy qo'llanilishi "gallery"/"tiles"`,
  fizika: `ta'rif "definition", qonun va formula "formula" (belgilar va birliklar bilan), jarayon "process"/"cycle", qurilma tuzilishi "explain", kattaliklar taqqoslash "table", masala yechish namunasi "formula" (example bilan), qo'llanilishi "gallery"/"tiles"`,
  matematika: `ta'rif "definition", formula va xossa "formula" (belgilar ma'nosi bilan), yechish algoritmi "steps"/"numbered", turlar tasnifi "tree"/"structure", misol va yechim "formula" (example bilan), taqqoslash "table", xato va to'g'ri usul "before_after"`,
  informatika: `ta'rif "definition", algoritm "steps"/"process", tizim tuzilishi "structure"/"hub", qurilma "explain", tasnif "tree", taqqoslash "table"/"comparison", xavfsizlik qoidalari "numbered"`,
  "ona-tili": `qoida "definition" (misol bilan), tasnif (so'z turkumlari, gap bo'laklari) "tree"/"structure", qoida bosqichlari "steps", to'g'ri va noto'g'ri qo'llash "before_after"/"comparison", misollar jadvali "table", mashq "cases"`,
  adabiyot: `muallif "person", hayot yo'li "timeline", asarlar "gallery"/"tiles", asar tahlili (mavzu, g'oya, obrazlar) "cluster"/"hub", obrazlar taqqoslash "table"/"venn", iqtibos "quote"`,
  "chet-tili": `qoida "definition" (misollar bilan), shakllar jadvali "table", tasnif "tree", qo'llash bosqichlari "steps", to'g'ri va noto'g'ri "before_after", lug'at "tiles"`,
  huquq: `tushuncha "definition", huquq tizimi va organlar "structure"/"pyramid", huquq va burchlar "comparison"/"table", qonun moddasi "quote" (manbasi bilan), tartib-taomil "steps"/"process", hayotiy vaziyatlar "cases"`,
  iqtisodiyot: `tushuncha "definition", bozor mexanizmi "cycle"/"cause_effect", ko'rsatkichlar "kpi"/"chart" (faqat aniq raqamlar), tasnif "tree", taqqoslash "table", hayotiy vaziyatlar "cases"`,
  astronomiya: `ta'rif "definition", tuzilish "explain", jarayon "cycle", ko'rsatkichlar "kpi"/"ranking" (faqat aniq raqamlar), tasnif "tree", taqqoslash "table"`,
  tarbiya: `tushuncha "definition", qadriyatlar "hexagons"/"petals"/"hub", hayotiy vaziyatlar "cases", odob qoidalari "numbered", to'g'ri va noto'g'ri xulq "before_after", iqtibos (hikmat) "quote"`,
};
FAN_TUZILMA["tarix-jahon"] = FAN_TUZILMA.tarix;
const UNIVERSAL = `tasnif "tree"/"structure", iyerarxiya "pyramid", jarayon "steps"/"process"/"timeline", taqqoslash "table"/"comparison", real misollar "gallery"/"tiles"`;

export function presentationPrompt({ topic, count, hasSrc, lang, notes, quiz, methods, illus, sections, avoid = [], tahlil = true }) {
  const task = hasSrc
    ? `Yuqoridagi MANBA(lar) (darslik, qo'llanma yoki konspekt) asosida ${count} ta asosiy slayddan iborat chiroyli, ko'rgazmali o'quv prezentatsiyasi tuz.
${topic ? `O'qituvchining izohi / mavzu: "${topic}"` : "Mavzuni manbaning o'zidan aniqla."}
MUHIM: faktlar, sanalar, ismlar, raqamlar va ta'riflarni FAQAT manbadan ol. Manbada yo'q faktni qo'shma. Manba tartibiga va asosiy tushunchalariga amal qil.
TO'LIQLIK: manbadagi BARCHA asosiy shaxslar (ismi bilan), muhim sanalar, joy nomlari, poytaxtlar va atamalar slaydlarda bo'lsin — birortasi tushib qolmasin (o'qituvchi shu prezentatsiya bilan butun mavzuni o'tadi). Har bir reja bandi kamida bitta slaydda yoritilsin. Ismlar, joy nomlari va sanalarni manbadagidek AYNAN ko'chir (imlosini o'zgartirma). Xalq va sulolalarning kelib chiqishini manbadagidek yoz: turli kelib chiqishdagi sulolalarni bitta guruhga («turkiy sulolalar» kabi) qo'shib yuborma. Bir faktni ikki slaydda takrorlama.`
    : `"${topic}" mavzusida ${count} ta asosiy slayddan iborat chiroyli, ko'rgazmali o'quv prezentatsiyasi tuz.`;
  const gFan = pickFan({ title: topic || "" }), fanRule = FAN_TUZILMA[gFan];
  return `Sen tajribali metodist, fan mutaxassisi va professional taqdimot dizaynerisan. ${task}

${langRule(lang)}
Faktlar aniq va to'g'ri bo'lsin. Raqamlarni o'ylab topma: aniq bilmasang, "chart" ishlatma.

Har bir slayd uchun "layout" tanla va ularni ARALASHTIR (bir xil layout ketma-ket 2 martadan ortiq kelmasin):
- "image": rasm + 3-4 ta punkt, ixtiyoriy "natija" (1 gaplik xulosa). Kamida 3 ta slayd shu bo'lsin.
- "hero": butun slayd katta rasm, ustida sarlavha va 1-2 gaplik "text" (25-45 so'z). Eng ta'sirli voqea, shaxs yoki obida uchun. 8+ slaydli prezentatsiyada 1-2 ta bo'lsin.
- "story": hikoya — voqea qanday kechganini tushuntiradi: "vaziyat" (boshlang'ich holat, 1 gap, 12-25 so'z), "steps": aynan 3 ta {name — 1-3 so'z, text — 12-25 so'z}, "natija" (oqibat, 1 gap, 10-20 so'z), "image_query", "image_prompt". Jang, yurish, islohot, kashfiyot, tajriba yoki jarayon uchun. 8+ slaydli prezentatsiyada 2-3 ta bo'lsin.
- "explain": TUSHUNTIRISH — obyektning ichki tuzilishini ko'rsatadigan tayyor ilmiy 3D rasm, qismlari o'zbekcha nom va izoh bilan avtomatik belgilanadi: {"layout":"explain","explain":"id","title":"...","text":"1-2 gaplik umumiy izoh (15-30 so'z)"}. Bu prezentatsiyaning ENG MUHIM qismi: ro'yxatda mavzuga yoki uning biror qismiga (organ, hujayra, qurilma, inshoot, obida, qurol, mashina, sayyora va h.k.) mos rasm bo'lsa, ALBATTA qo'y — 5 ta (har id bir marta, mavzuning tegishli joyida). "text" — obyekt nima uchun muhimligi va qanday ishlashini aniq tushuntirsin. Faqat shu ro'yxatdagi id (mos kelmasa explain slayd qo'yma): ${explainPrompt(topic)}.
- "definition": TA'RIF — {"layout":"definition","title":"...","term": atama (1-5 so'z),"text": aniq, sodda ilmiy ta'rif (15-30 so'z),"example": tushunishni osonlashtiradigan hayotiy misol yoki analogiya (15-30 so'z),"keys": 2-4 ta kalit belgi (1-3 so'z)}. Mavzuning asosiy tushunchasi uchun, reja slaydidan keyin birinchi bo'lib keladi.
- "cases": AMALIY KEYSLAR — "items": 2-3 ta {situation — real hayotiy vaziyat (15-30 so'z), question — o'quvchini fikrlashga undaydigan savol (6-15 so'z), answer — qisqa javob kaliti (6-20 so'z)}. Faqat mavzudagi faktlarga asoslansin.
- "formula": FORMULA / QONUN — "formula": formula matni Unicode belgilar bilan (masalan "F = m · a", "v = s / t", "a² + b² = c²", "2H₂ + O₂ → 2H₂O"), "vars": belgilar [{sym, name — ma'nosi (2-6 so'z), unit — o'lchov birligi yoki ""}], "example": ixtiyoriy yechilgan misol (1-3 qisqa qator). Faqat aniq fanlarda (matematika, fizika, kimyo, informatika, iqtisodiyot) va formula haqiqatan bo'lsa.
- "gallery": 3 ta rasmli kartochka — "items": [{name — 1-4 so'z, text — 8-16 so'z, image_query, image_prompt}]. Mavzuda 3 ta aniq shaxs, obida, shahar yoki buyum bo'lsa, 1 ta qo'sh.
- "timeline": xronologiya, 3-6 ta voqea (year — qisqa yil/sana, text — 7-16 so'z). Tarixiy mavzuda albatta 1 ta bo'lsin.
- "process": jarayon bosqichlari, 3-5 ta qadam (name — 1-3 so'z, text — 8-16 so'z).
- "cause_effect": sabab → voqea → oqibat sxemasi (event — markaziy voqea 2-5 so'z, causes va effects — har biri 2-3 ta, 4-10 so'z).
- "structure": tuzilma/ierarxiya sxemasi (root — bosh bo'g'in, children — 2-5 ta {name, text}).
- "stats": 3-4 ta katta raqam/fakt kartochkasi (value — qisqa: "1370", "27 ta", "35 yil"; label — 2-6 so'z).
- "chart": ustunli diagramma, 3-7 ta element (value — faqat son). Faqat ishonchli sonli ma'lumot bo'lsa.
- "comparison": ikki ustunli taqqoslash (left/right, har birida title va 3-4 punkt, har biri 5-12 so'z).
- "table": jadval — 2-4 ustun ("columns" — ustun nomlari), 3-6 qator ("rows"; katakchalar qisqa, 1-8 so'z). Masalan: hukmdor — hukmronlik yillari — asosiy ishlari; atama — ta'rif.
- "quote": mashhur, haqiqiy iqtibos va muallifi.
INFOGRAFIKA va SXEMALAR (ko'rgazmalilik uchun eng muhimi):
- "cluster": klaster / aqliy xarita — "center" (markaziy tushuncha, 1-4 so'z) va "branches": 4-6 ta {name — 1-3 so'z, text — 8-18 so'z}. Tushunchaning tarkibiy qismlari, xususiyatlari uchun.
- "cycle": aylanma jarayon — "center" (1-3 so'z) va "steps": 3-6 ta {name, text — 8-18 so'z}. Takrorlanuvchi jarayonlar (suv aylanishi, iqtisodiy sikl, hayot sikli).
- "pyramid": piramida — "levels": 3-5 ta {name — 1-3 so'z, text — 8-16 so'z}, tepadan (eng yuqori/eng kichik) pastga. Ijtimoiy tabaqalar, boshqaruv ierarxiyasi, ehtiyojlar.
- "venn_swot": TAHLIL slaydi — bitta slaydda chapda Eyler-Venn diagrammasi, o'ngda SWOT tahlil: "venn": {"left": {title — 1-3 so'z, bullets: 3 ta (3-7 so'z)}, "right": xuddi shunday, "common": 2 ta (2-4 so'z)}, "swot": {"quadrants": aynan 4 ta {title: Kuchli tomonlar | Zaif tomonlar | Imkoniyatlar | Xavflar, bullets: 2 ta (3-8 so'z)}}.
- "venn": Venn diagrammasi — "left" va "right" {title, bullets: 3-4 ta (5-12 so'z)}, "common": 2-3 ta umumiy jihat (2-5 so'z). Ikki narsani taqqoslash.
- "donut": halqa diagramma — "items": 2-6 ta {label, value — son}, "unit" ("%" yoki birlik), "center_value" va "center_label" (ixtiyoriy). Ulushlar, foizlar, tarkib. Faqat ishonchli sonlar bilan.
- "hbar": gorizontal ustunlar — "items": 3-6 ta {label, value — son}, "unit". Reyting, taqqoslash (aholi, maydon, yillar). Faqat ishonchli sonlar bilan.
- "funnel": voronka — "stages": 3-5 ta {name — 1-3 so'z, text — 8-16 so'z}, kengdan torga. Saralash, qaror qabul qilish, tanlov jarayoni.
- "swot": 2×2 matritsa — "quadrants": aynan 4 ta {title, bullets: 2-3 ta qisqa}, "letters" (ixtiyoriy, masalan ["S","W","O","T"]). Kuchli/zaif tomonlar, imkoniyat/xavf yoki 4 ta guruhga ajratish.
- "stairs": zinapoya — "steps": 3-5 ta {name — qisqa (yil yoki 1-3 so'z), text — 7-16 so'z}, pastdan yuqoriga. O'sish, yuksalish, rivojlanish bosqichlari.
- "rings": foiz halqalari — "items": 2-4 ta {label, value — 0-100 foiz, text — 8-18 so'z}. Faqat ishonchli foizlar bilan.
- "proscons": afzallik va kamchiliklar — "pros": 2-4, "cons": 2-4 (har biri 6-14 so'z), "pros_title", "cons_title" (ixtiyoriy).
- "numbered": raqamli ro'yxat 01, 02... — "items": 3-6 ta {name — 1-3 so'z, text — 8-18 so'z}. Asosiy qoidalar, g'oyalar, xususiyatlar.
ZAMONAVIY INFOGRAFIKALAR (raqamli ma'lumot bo'lsa — albatta ishlat; faqat ISHONCHLI raqamlar):
- "kpi": bir qarashda — "items": 3-4 ta {value — katta son/qisqa ("37,5 mln", "+48%", "1370"), label — 2-5 so'z, icon}, "text" (ixtiyoriy 1 gap). Mavzuning asosiy raqamlari.
- "ranking": reyting — "items": 3-6 ta {name, value — son, note — ixtiyoriy 2-5 so'z}, "unit", "total": {value, label} (ixtiyoriy). Eng katta shaharlar, viloyatlar, davlatlar, hosil va h.k.
- "glass_bars": katta ustunlar — "items": 3-5 ta {label — 2-4 so'z, value — son, display — ko'rinadigan matn ("+48%")}, "subtitle". O'sish, natija, solishtirish.
- "trend": vaqt bo'yicha o'zgarish — "points": 4-10 ta {x — yil, y — son}, "unit", "subtitle" ("1991 – 2024"), "text" (1 gap xulosa), "kpis": 2-3 ta {value, label, icon} (ixtiyoriy). Aholi, ishlab chiqarish, hudud o'zgarishi.
- "before_after": oldin/keyin — "a_name", "b_name" (masalan "1913", "1940"), "groups": 2-5 ta {label, a — son, b — son}, "unit".
- "milestones": to'lqinli vaqt chizig'i — "events": 4-6 ta {year, title — 1-4 so'z, text — 4-10 so'z, icon}. Asosiy sanalar (oddiy "timeline" dan ko'ra ko'proq ishlat).
- "steps": bosqichlar — "steps": 3-5 ta {name — 1-3 so'z, text — 7-16 so'z, icon, metric — ixtiyoriy son, metric_label — 1-2 so'z}, "subtitle". Jarayon, tartib, qonun qabul qilish, tajriba bosqichlari.
- "percents": foiz halqalari — "items": 2-4 ta {label, value — 0-100 orasidagi son, note — ixtiyoriy}. Ulushlar, foiz ko'rsatkichlari.
- "regions": O'ZBEKISTON VILOYATLARI rangli xaritasi — "regions": 6-14 ta {name — viloyat nomi (Samarqand, Buxoro, Xorazm, Qoraqalpog'iston, Toshkent shahri, Toshkent viloyati, Farg'ona, Andijon, Namangan, Sirdaryo, Jizzax, Qashqadaryo, Surxondaryo, Navoiy), value — son}, "unit", "legend" (ko'rsatkich nomi). Faqat O'zbekiston viloyatlari bo'yicha ma'lumot bo'lsa.
SXEMALI INFOGRAFIKALAR (matnli g'oyalar uchun — oddiy ro'yxat o'rniga ishlat):
- "roadmap": yo'l xaritasi — "items": 3-6 ta {name — joy/bosqich 1-3 so'z, text — 6-14 so'z, icon}. Sayohat, yo'nalish, rivojlanish yo'li, savdo yo'li.
- "snake": ilonsimon vaqt chizig'i — "events": 4-8 ta {year, text — 6-14 so'z, icon}. Shaxs biografiyasi, ko'p sanali voqealar.
- "wordcloud": so'zlar buluti — "words": 10-18 ta {text — 1-2 so'z, weight — 1-5 (muhimligi)}. Mavzuning kalit tushunchalari, takrorlash.
- "hexagons": olti burchakli kataklar — "items": 3-6 ta {name, text — 2-5 so'z, icon}. Tarmoqlar, sohalar, tarkibiy qismlar.
- "petals": gul barglari — "center" (markaziy tushuncha), "items": 4-7 ta {name, text — 2-6 so'z, icon}. Bitta tushunchaning qirralari (ijod, meros, xususiyatlar).
- "arrows": lentali strelkalar — "items": 3-5 ta {name — 1-2 so'z, text — 8-18 so'z, icon}. Islohotlar, chora-tadbirlar, yo'nalishlar.
- "hub": markaziy g'oya — "center", "icon", "items": 4-6 ta {name, text — 2-6 so'z, icon}. Ahamiyati, ta'siri, bog'liqliklar.
- "target": maqsad nishoni — "goal" (bosh maqsad), "items": 3-5 ta {name, text — 7-16 so'z}. Dars maqsadlari, vazifalar.
- "tiles": raqamli kartochkalar — "items": 3-6 ta {name — 1-3 so'z, text — 3-10 so'z}. Sabablar, omillar, qoidalar.
RASMLI INFOGRAFIKALAR (yangi, juda ko'rgazmali — mavzuga mos kelsa albatta ishlat):
- "tree": sulola / shajara / tasnif daraxti — "nodes": 3-10 ta {name — 1-3 so'z, years — ixtiyoriy ("1370–1405"), note — 2-6 so'z, parent — ota tugun indeksi (birinchisi -1)}. Sulolalar, hukmdorlar avlodi, tasnif.
- "pictogram": raqamlar piktogrammasi — "items": 2-3 ta {value — son ("200 000", "27"), label — 2-6 so'z, icon — ikonka nomi}. Qo'shin soni, aholi, shaharlar soni kabi ISHONCHLI raqamlar.
- "map": HAQIQIY geografik xarita (davlat chegaralari, daryo, ko'llar avtomatik chiziladi) — "points": 3-8 ta {name — joy nomi, lat, lon — ANIQ geografik koordinatalar (o'nli kasr, masalan Samarqand: 39.65, 66.96), note — 2-6 so'z}, "routes": [[0,1],[1,2]] — yurish/savdo yo'llari (ixtiyoriy), "hudud": tarixiy davlat/hudud chegarasi — 6-14 ta [lon, lat] nuqtadan iborat ko'pburchak (ixtiyoriy, taxminiy), "hudud_nomi": shu hudud nomi, "highlight": hozirgi davlatlarning inglizcha nomlari (masalan ["Uzbekistan"]) — ajratib ko'rsatish uchun (ixtiyoriy). Yurishlar, savdo yo'llari, davlat hududi, shaharlar, geografik obyektlar.
- "person": shaxs kartochkasi — "name", "years" ("1336–1405"), "role" (kim bo'lgan, 4-10 so'z), "facts": 3-4 ta {icon, text — 10-20 so'z}, "quote" (ixtiyoriy, haqiqiy iqtibos), "image_query" (shaxsning inglizcha Wikipedia nomi), "image_prompt". Mavzuda muhim shaxs bo'lsa 1-2 ta qo'sh.
- "facts": «Bilasizmi?» kartochkalari — "items": 3-4 ta {icon, fact — qiziqarli, kam ma'lum fakt (12-25 so'z)}. Har prezentatsiyada 1 ta bo'lsin.
Prezentatsiya ko‘rgazmali va rasmlarga boy bo‘lsin: rasmli slaydlar (image, hero, gallery, story, person) taxminan 45-50%, qolgani — sxema va infografika. O‘QILISHI (proyektorda orqa partadan ham o‘qilsin): bir slaydda jami 50 so‘zdan oshmasin, punkt 6-14 so‘z, sxema/infografika kataklarida 3-10 so‘z; uzun gap o‘rniga aniq fakt (sana, ism, joy). Kam matn = katta shrift. BIRORTA SLAYD RASMSIZ BO‘LMAYDI: har bir slaydga (layout qanday bo‘lishidan qat’i nazar) "image_query" (rasm qidirish uchun aniq inglizcha nom: shaxs, obida, buyum, joy) va "image_prompt" (mavzuga mos rasm tavsifi, inglizcha) yoz — sxemali slaydlarda rasm yon tomonga qo‘yiladi. Sxema/infografikalardan kamida 5 xilini ishlat (cluster, cycle, pyramid, venn, funnel, swot, stairs, rings, proscons, numbered, process, cause_effect, structure, timeline, stats, table, donut, hbar, chart); mavzuga eng mosini tanla, har safar boshqacha to'plam bo'lsin. Har bir prezentatsiyada kamida 1 ta "cluster" bo'lsin. Ishonchli sonli ma'lumot bo'lsa, "chart" (diagramma) ham qo'sh.
«Xulosa» slaydi — layout "numbered", sarlavhasi "Xulosa", aynan 3 ta {name — asosiy xulosa (2-6 so'z), text — izohi (10-20 so'z)}.
NISBAT QOIDASI (qat'iy): har ketma-ket 5 ta slaydda kamida 2 tasi rasmli (image, hero, gallery, quote) va kamida 2 tasi sxema/infografika bo'lsin; bir xil layout ketma-ket KELMASIN. Fanga mos infografikalarni ishlat (quyidagi FAN TUZILMASI) — tarixga xos "map", "person", "timeline" ni boshqa fanlarda faqat mavzuga haqiqatan mos bo'lsa qo'y. Raqamli ma'lumoti bor mavzularda "kpi", "ranking", "glass_bars", "trend", "percents" dan kamida 2 tasini ishlat; sanalar bo'lsa "milestones", jarayon bo'lsa "steps". Oddiy matnli ro'yxat o'rniga imkon qadar "roadmap", "snake", "hexagons", "petals", "arrows", "hub", "target", "tiles", "wordcloud" dan mosini tanla (prezentatsiyada kamida 3 xil sxema). Ishonchli sonli ma'lumot bo'lsa "chart"/"hbar"/"donut" — ular PowerPoint'da tahrirlanadigan haqiqiy diagramma bo'ladi.
${topic ? `MAVZUDAN CHETGA CHIQMA: prezentatsiya AYNAN «${topic}» haqida — mavzuning o'zi (voqealar, shaxslar, davr, hodisa, tushunchalar) yoritilsin; shu nomdagi muzey, tashkilot, kitob, film yoki bugungi kundagi muassasa haqida YOZMA. Reja, metod topshiriqlari va test savollari ham shu mavzuning asosiy mazmuni bo'yicha bo'lsin.
` : ""}TUZILMA (qat'iy tartib, bo'lim slaydlari YO'Q):
1) "reja" — mavzuning ${sections || "3-5"} ta aniq bandi, darslikdagi kabi mantiqiy ketma-ketlikda (tarixda: vujudga kelishi, rivojlanishi, voqealar va shaxslar, madaniyat, ahamiyati; aniq fanlarda: tushuncha, turlari, qonuniyat/formula, qo'llanilishi; tilda: qoida, turlari, qo'llanishi, mashq).
2) birinchi asosiy slayd — "definition": mavzuning asosiy tushunchasi, sodda ta'rif va hayotiy misol/analogiya bilan.
3) asosiy qism AYNAN reja tartibida, har bir band 2-4 ta slaydda; har slaydga "reja": shu slayd tegishli band raqami (1, 2, 3...). Har bir slaydda faqat BITTA asosiy g'oya.
4) FAN TUZILMASI — asosiy qism shu fanning tabiiy infografikalari bilan quriladi: ${fanRule ? `bu mavzu (${gFan}) uchun: ${fanRule}` : `fanni o'zing aniqla; universal: ${UNIVERSAL}`}. Boshqa fanlar uchun: tarix — timeline, cause_effect, map, person; biologiya — explain, tree, cycle; fizika/matematika/kimyo — definition, formula, steps; ona tili — definition, tree, before_after; huquq — definition, structure, cases.
5) "explain" (ichki tuzilish rasmi) — ro'yxatda mavzuga mosi bo'lsa 5 tagacha, tegishli band ichida; mos rasm yo'q fanlarda explain qo'yma.
6) amaliy qism — 1 ta "cases" slaydi (2-3 ta keys, javob kaliti bilan).
7) «Xulosa» — "numbered", aynan 3 ta asosiy xulosa.
8) eng oxirida "venn_swot" (Eyler-Venn va SWOT tahlil).
FAN: yuqori darajadagi "fan" — mavzu qaysi fanga tegishli, FAQAT shulardan biri: tarix (O'zbekiston va Markaziy Osiyo tarixi), tarix-jahon (jahon va qadimgi dunyo tarixi), ona-tili, adabiyot, chet-tili, matematika, fizika, kimyo, biologiya, geografiya, informatika, huquq, iqtisodiyot, texnologiya, musiqa, san-at, jismoniy-tarbiya, astronomiya, tarbiya, umumiy.
IKONKALAR: "image" slaydida "icons" — har bir punkt uchun bittadan ikonka nomi (punktlar soniga teng massiv); "pictogram" va "facts" elementlarida "icon". Faqat shu ro'yxatdan: ${ICON_NAMES.join(", ")}.
${illus ? `AI CHIZMA: har bir "image" slaydiga "chizma" qo'sh — shu slayd mazmunini KO'RGAZMALI TUSHUNTIRADIGAN rasm uchun: {"tasvir": inglizcha 1-3 gap — nimani chizish kerak (jarayon, sabab→oqibat, taqqoslash, tuzilma, tarixiy sahna, obyekt qismlari...), qaysi obyektlar, strelkalar, bosqichlar; "yozuvlar": rasm ustiga yoziladigan 2-5 ta JUDA qisqa yorliq (1-3 so'z) ${LANGS_NAME(lang)} tilida}. Rasm mazmunni tushuntirsin, shunchaki bezak bo'lmasin.
` : ""}FOTO: rasmli slaydlarda (image, hero, gallery elementlari, person) "photo_query" — fotobank uchun inglizcha 2-4 so'z (masalan "wheat field harvest", "chemistry laboratory"); faqat zamonaviy, tabiat, fan, texnika obyektlari uchun, tarixiy voqea/shaxs uchun null.
"image" slaydiga "illus" — rasm topilmasa chiziladigan rangli illyustratsiya nomi, shu ro'yxatdan: ${ILLUS_NAMES.join(", ")}.
"timeline" voqealariga "image_query" qo'sh (shu voqea/shaxs/obidaning inglizcha Wikipedia nomi yoki null) — rasmli vaqt chizig'i bo'ladi.

MATN ZICHLIGI: slaydni matnga to'ldirib tashlama — bitta slaydda o'rtacha 30-50 so'z. Punktlar qisqa va lo'nda tezis (har biri 8-16 so'z, bitta aniq fakt: nima, qachon, kim, nima uchun muhim), asosiy slaydda 3-4 ta punkt, 5 tadan ortiq emas. Uzun paragraf yozma; umumiy, bo'sh gaplar yozma — har bir punkt yangi fakt bersin.
TIL: 100% sof, adabiy o'zbek tili (lotin). Ruscha, turkcha, inglizcha so'zlarni o'rinsiz aralashtirma (o'zbekcha muqobili bo'lsa — o'shani yoz), g'aliz tarjima va imlo xatolari bo'lmasin. Raqamlash (1, 2, 3...) izchil bo'lsin.
VIZUAL MOSLIK: har bir rasm, ikonka, sxema va diagramma aynan shu slayd mazmuniga mos bo'lsin; mavzuga aloqasiz bezak ishlatma.
USLUB: ilmiy (ensiklopedik) — aniq atamalar, ta'riflar, sabab-oqibat, raqam va dalillar; so'zlashuv va bo'sh maqtovlarsiz.
ANIQLIK: faqat ishonchli, darslikdagi faktlarni yoz. Aniq bilmagan raqam, sana, joy va sonlarni O'YLAB TOPMA — bunday holda umumiy ifoda ishlat. To'qima statistika va asossiz foizlar («85% samaradorlik» kabi) QAT'IYAN taqiqlanadi: "chart", "kpi", "percents", "donut" faqat hammaga ma'lum, tekshiriladigan raqamlar bilan. O'zbekistonga oid mavzularda (qonunchilik, ta'lim, iqtisodiyot) faqat amaldagi ma'lumotlarga tayan; qonun nomi va moddasini aniq bilmasang, raqamsiz yoz. Shaxs mavzusida uning asosiy asarlari/ishlari NOMI bilan albatta keltirilsin (masalan, shoir — asosiy asarlari, olim — kashfiyotlari). Test variantlari faqat o'zbek (lotin) yozuvida.
MAJBURIY ELEMENTLAR (har prezentatsiyada albatta bo'lsin): 1 ta "definition" (birinchi asosiy slayd), 1 ta "cases", kamida 1 ta "table" (jadval: 3-4 ustun, 4-6 qator, katakchalar 3-12 so'z, aniq faktlar bilan), ${tahlil ? `aynan 1 ta "venn_swot" (Eyler-Venn va SWOT BITTA slaydda; u ENG OXIRGI slayd — «Xulosa»dan KEYIN turadi; alohida "venn" va "swot" slaydlarini ishlatma)` : `"venn", "swot" va "venn_swot" ishlatma — tahlil slaydi keyingi qismda`}. "explain" slaydlari — ro'yxatda mosi bo'lsa 5 tagacha.

"visual_style" — butun prezentatsiya rasmlari uchun yagona uslub (inglizcha, 8-15 so'z). Tarix uchun: "classical oil painting style, warm golden light, historically accurate"; tabiiy fanlar uchun: "realistic high quality photo, natural light"; boshqa mavzularda mosini tanla.
Rasm maydonlari ("image", "hero", "quote", "gallery" elementlari hamda bosh sahifa uchun):
- "image_query": RASM SLAYD MAZMUNIGA AYNAN MOS bo'lishi shart. Slaydda aniq shaxs, bino, shahar, jang, hayvon, o'simlik yoki asbob bo'lsa — SHU OBYEKTNING inglizcha Wikipedia maqolasining aniq nomi ("Timur", "Registan", "Bibi-Khanym Mosque", "Battle of Ankara", "Gur-e-Amir", "Photosynthesis"). Umumiy mavzu nomini (masalan har slaydga "Timurid Empire") QO'YMA — har slayd o'z obyektiga ega bo'lsin, bir xil image_query takrorlanmasin. Slayd mavhum g'oya haqida bo'lsa (sabablar, ahamiyat, xulosa) — null (rasmni AI image_prompt bo'yicha chizadi). Bir xil nomli boshqa shaxs bilan adashtirma: zarur bo'lsa aniqlashtir ("Babur", "Ulugh Beg", "Alisher Navoi").
- "image_prompt": har doim inglizcha yoz: AYNAN shu slayd mazmunini ko'rsatadigan sahna (kim, nima qilyapti, qayerda, qaysi davr — 25-50 so'z), uslub: "detailed educational illustration, historically accurate clothing and architecture, cinematic lighting, no text, no letters".
${notes ? `
TUSHUNTIRISH: har bir slaydga "notes" maydoni qo'sh — o'qituvchi shu slaydni ko'rsatayotganda o'quvchilarga aytadigan tushuntirish (2-3 gap, slayddagi punktlarni takrorlamay, ularni kengaytirib: nima uchun, qanday, misol). Bosh sahifa uchun yuqori darajadagi "notes" — darsga kirish so'zi (2 gap).` : ""}

"reja" — dars rejasi, ${sections || "3-5"} ta band: har biri {"band": mavzuning aniq qismi (2-5 so'z), "savol": shu qismda javob topiladigan aniq muammoli savol (5-12 so'z)}. Bandlar umumiy bo'lmasin ("Kirish", "Asosiy qism" EMAS). Slaydlar aynan shu bandlar tartibida boradi.
${methods ? `
DARS TUZILISHI (prezentatsiya darsda ishlatiladi — quyidagi maydonlarni ham to'ldir, ular alohida slaydlarga aylanadi):
"interaktiv" — aynan 2 ta (har xil) interaktiv mashq slaydi, faqat quyidagi ro'yxatdagi metodlardan (mavzuga eng mosini tanla). Metod NOMI emas, o'quvchi NIMA QILISHI aniq ko'rsatilsin:
${slideMethodPicks(4, avoid)}
  Har biri: {"nomi": "«...» metodi", "joy": qaysi asosiy slayddan keyin qo'yiladi (1..${count} raqam, mavzu tushuntirilgandan keyin), "topshiriq": shu mavzu bo'yicha 1 gaplik aniq vazifa, "bosqichlar": 3-4 ta qadam — o'quvchi ketma-ket NIMA qiladi (har biri 6-14 so'z, fe'l bilan boshlansin: «O'qing...», «Yozing...», «Taqqoslang...»), "vaqt": "5 daqiqa" kabi, "shakl": "yakka" | "juftlikda" | "guruhda (4-5 kishi)", "natija": o'quvchilar oxirida nimani taqdim etadi (6-14 so'z), "vizual": shu metodning VIZUAL ko'rsatmasiga AYNAN mos massiv, SHU MAVZUDAN aniq faktlar bilan}.
` : ""}
${quiz ? `
Test: "quiz" maydoniga mavzu bo'yicha 5 ta test savoli yoz: {"q": savol, "options": [4 ta variant], "answer": to'g'ri variant indeksi 0-3}. To'g'ri javoblar har xil o'rinlarda bo'lsin, variantlar qisqa (1-6 so'z).` : ""}

Faqat JSON qaytar:
{"title":"...","subtitle":"...","fan":"...","visual_style":"...","image_query":"...","image_prompt":"...",${notes ? '"notes":"...",' : ""}"reja":[{"band":"...","savol":"..."}],
 "slides":[
  {"layout":"image","reja":1,"title":"...","bullets":["..."],"icons":["..."],"illus":"...",${illus ? '"chizma":{"tasvir":"...","yozuvlar":["..."]},' : ""}"image_query":"... yoki null","photo_query":"... yoki null","image_prompt":"..."${notes ? ',"notes":"..."' : ""}},
  {"layout":"hero","title":"...","text":"...","image_query":"... yoki null","image_prompt":"..."},
  {"layout":"gallery","title":"...","items":[{"name":"...","text":"...","image_query":"...","image_prompt":"..."}]},
  {"layout":"process","title":"...","steps":[{"name":"...","text":"..."}]},
  {"layout":"cause_effect","title":"...","causes":["..."],"event":"...","effects":["..."]},
  {"layout":"structure","title":"...","root":"...","children":[{"name":"...","text":"..."}]},
  {"layout":"timeline","title":"...","events":[{"year":"...","text":"...","image_query":"..."}]},
  {"layout":"tree","title":"...","nodes":[{"name":"...","years":"...","note":"...","parent":-1}]},
  {"layout":"pictogram","title":"...","items":[{"value":"...","label":"...","icon":"..."}]},
  {"layout":"map","title":"...","points":[{"name":"...","lat":0,"lon":0,"note":"..."}],"routes":[[0,1]],"hudud":[[0,0]],"hudud_nomi":"...","highlight":["..."]},
  {"layout":"person","title":"...","name":"...","years":"...","role":"...","facts":[{"icon":"...","text":"..."}],"quote":"...","image_query":"...","photo_query":null,"image_prompt":"..."},
  {"layout":"facts","title":"Bilasizmi?","items":[{"icon":"...","fact":"..."}]},
  {"layout":"kpi","title":"...","items":[{"value":"...","label":"...","icon":"..."}]},
  {"layout":"milestones","title":"...","events":[{"year":"...","title":"...","text":"...","icon":"..."}]},
  {"layout":"steps","title":"...","steps":[{"name":"...","text":"...","icon":"...","metric":"...","metric_label":"..."}]},
  {"layout":"stats","title":"...","stats":[{"value":"...","label":"..."}]},
  {"layout":"chart","title":"...","unit":"...","items":[{"label":"...","value":0}]},
  {"layout":"comparison","title":"...","left":{"title":"...","bullets":["..."]},"right":{"title":"...","bullets":["..."]}},
  {"layout":"table","title":"...","columns":["...","..."],"rows":[["...","..."]]},
  {"layout":"cluster","title":"...","center":"...","branches":[{"name":"...","text":"..."}]},
  {"layout":"cycle","title":"...","center":"...","steps":[{"name":"...","text":"..."}]},
  {"layout":"pyramid","title":"...","levels":[{"name":"...","text":"..."}]},
  {"layout":"venn_swot","title":"...","venn":{"left":{"title":"...","bullets":["..."]},"right":{"title":"...","bullets":["..."]},"common":["..."]},"swot":{"quadrants":[{"title":"...","bullets":["..."]}]}},
  {"layout":"venn","title":"...","left":{"title":"...","bullets":["..."]},"right":{"title":"...","bullets":["..."]},"common":["..."]},
  {"layout":"donut","title":"...","unit":"%","center_value":"...","center_label":"...","items":[{"label":"...","value":0}]},
  {"layout":"hbar","title":"...","unit":"...","items":[{"label":"...","value":0}]},
  {"layout":"funnel","title":"...","stages":[{"name":"...","text":"..."}]},
  {"layout":"swot","title":"...","quadrants":[{"title":"...","bullets":["..."]}]},
  {"layout":"stairs","title":"...","steps":[{"name":"...","text":"..."}]},
  {"layout":"rings","title":"...","items":[{"label":"...","value":0,"text":"..."}]},
  {"layout":"proscons","title":"...","pros":["..."],"cons":["..."]},
  {"layout":"numbered","title":"...","items":[{"name":"...","text":"..."}]},
  {"layout":"quote","title":"...","quote":"...","author":"...","image_query":"...","image_prompt":"..."}
 ]${quiz ? ',\n "quiz":[{"q":"...","options":["...","...","...","..."],"answer":0}]' : ""}${methods ? ',\n "interaktiv":[{"nomi":"...","joy":3,"topshiriq":"...","bosqichlar":["..."],"vaqt":"...","shakl":"...","natija":"...","vizual":["..."]}]' : ""}}`;
}

export async function makePresentationData(env, { topic, count, lang, notes, quiz, methods, illus, parts, key, wiki, sections, avoid }) {
  const ref = !parts.length && wiki ? [{ text: `--- MA'LUMOTNOMA (Wikipedia, faktlarni tekshirish uchun) ---\n${wiki}` }] : [];
  const p = presentationPrompt({ topic, count, hasSrc: parts.length > 0, lang, notes, quiz, methods, illus, sections, avoid }) +
    (ref.length ? "\n\nYuqoridagi MA'LUMOTNOMA'dan sanalar, ismlar va raqamlarni aniqlashtirish uchun foydalan (maktab darsligiga mos bo'lsin). Ma'lumotnoma mavzuning o'zi haqida bo'lmasa (masalan, shu nomdagi muzey, tashkilot, kitob haqida) — uni E'TIBORSIZ qoldir." : "") + LANG_END(lang);
  const tail = (ref.length ? "\n\nYuqoridagi MA'LUMOTNOMA'dan sanalar, ismlar va raqamlarni aniqlashtirish uchun foydalan (maktab darsligiga mos bo'lsin). Ma'lumotnoma mavzuning o'zi haqida bo'lmasa (masalan, shu nomdagi muzey, tashkilot, kitob haqida) — uni E'TIBORSIZ qoldir." : "") + LANG_END(lang);
  if (count <= 16) {
    const data = await llmJson(env, { prompt: p, parts: [...parts, ...ref], key, maxTokens: methods ? 20000 : 16000 });
    if (!data?.slides?.length) throw new Error("AI bo'sh javob qaytardi");
    return data;
  }
  // Katta prezentatsiya (17-30 slayd) ikki qismda yoziladi — javob uzilib qolmasligi uchun
  const data = await makePresPart(env, { topic, count, lang, notes, quiz, methods, illus, parts, key, wiki }, 1);
  await makePresPart(env, { topic, count, lang, notes, quiz, methods, illus, parts, key, wiki }, 2, data);
  return data;
}

// Katta prezentatsiyaning bir qismi (workflow'da har qism alohida qadam — vaqt chegarasiga sig'ishi uchun)
export async function makePresPart(env, { topic, count, lang, notes, quiz, methods, illus, parts, key, wiki, sections, avoid }, part, data = null) {
  const ref = !parts.length && wiki ? [{ text: `--- MA'LUMOTNOMA (Wikipedia, faktlarni tekshirish uchun) ---\n${wiki}` }] : [];
  const tail = (ref.length ? "\n\nYuqoridagi MA'LUMOTNOMA'dan sanalar, ismlar va raqamlarni aniqlashtirish uchun foydalan (maktab darsligiga mos bo'lsin). Ma'lumotnoma mavzuning o'zi haqida bo'lmasa (masalan, shu nomdagi muzey, tashkilot, kitob haqida) — uni E'TIBORSIZ qoldir." : "") + LANG_END(lang);
  const c1 = Math.ceil(count / 2), c2 = count - c1;
  if (part === 1) {
  const p1 = presentationPrompt({ topic, count: c1, hasSrc: parts.length > 0, lang, notes, quiz, methods, illus, sections, avoid, tahlil: false }) +
    `\n\nMUHIM: bu ${count} slaydlik prezentatsiyaning 1-QISMI. Faqat dastlabki ${c1} ta asosiy slaydni yoz (mavzuning birinchi yarmi), «Xulosa» slaydini YOZMA — u 2-qismda bo'ladi. "reja" — butun ${count} slaydlik prezentatsiya uchun 4-5 band.` + tail;
    const data = await llmJson(env, { prompt: p1, parts: [...parts, ...ref], key, maxTokens: methods ? 20000 : 16000 });
    if (!data?.slides?.length) throw new Error("AI bo'sh javob qaytardi");
    return data;
  }
  const titles = data.slides.map((x, i) => `${i + 1}. ${x.title} (${x.layout})`).join("; ");
  const p2 = presentationPrompt({ topic, count: c2, hasSrc: parts.length > 0, lang, notes, quiz: false, methods: false, illus }) +
    `\n\nMUHIM: bu prezentatsiyaning 2-QISMI (davomi). 1-qismdagi slaydlar: ${titles}. Ularni TAKRORLAMA — mavzuning qolgan qismini davom ettir, layoutlarni ham imkon qadar boshqacha tanla.${(data.reja || []).length ? ` Reja: ${data.reja.map((b, i) => `${i + 1}. ${b.band || b}`).join("; ")} — har slaydga mos "reja" raqamini qo'y (1-qism tugagan banddan davom et), "reja" ni qayta yozma.` : ""} «Xulosa» dan keyin eng oxirida "venn_swot" slaydi. title, subtitle, visual_style va bosh sahifa rasm maydonlari kerak emas — faqat {"slides":[...]} qaytar.` + tail;
  try {
    const d2 = await llmJson(env, { prompt: p2, parts: [...parts, ...ref], key, maxTokens: 16000 });
    if (d2?.slides?.length) data.slides.push(...d2.slides);
  } catch (e) { console.log("pres part2", e?.message); }
  return data;
}

// Wikipedia'dan mavzu bo'yicha ma'lumot (o'zbek, keyin ingliz) — AI faktlarni shu bilan tekshiradi
// Topilgan maqola mavzuning o'zimi? Sarlavhada mavzuda yo'q «tur» so'zi (muzey, universitet, film...) bo'lsa yoki umumiy so'zlar kam bo'lsa — yo'q
const OTHER = /muze|museum|музе|universit|институт|institut|kutubxona|library|библиот|film|фильм|kino|gazeta|newspaper|jurnal|magazine|stadion|stadium|metro|bekat|station|klub|club|partiya|party|kompaniya|company|maktab|school|litsey|teatr|theatre|theater|театр|ko'chasi|street|улиц|orden|medal|mukofot|award|album|qo'shiq|song|serial|aeroport|airport|bog'i|tuman|district|район|mahalla|qishlog'i|village/i;
const stem = w => w.toLowerCase().replace(/[ʻʼ’‘`']/g, "").slice(0, 5);
function wikiFits(q, title) {
  if (OTHER.test(title) && !OTHER.test(q)) return false;
  const split = x => x.split(/[\s,.:;()«»-]+/).filter(w => w.length > 3).map(stem);
  const qw = split(q), tw = new Set(split(title));
  return !qw.length || qw.filter(w => tw.has(w)).length / qw.length >= 0.3;
}

export async function wikiFacts(topic, lang = "uz") {
  const q = String(topic || "").replace(/\d+\s*-?\s*sinf\.?/gi, "").replace(/mavzusi(da)?|haqida|prezentatsiya/gi, "").replace(/[«»"“”]/g, "").trim().slice(0, 120);
  if (q.length < 3) return "";
  const UA = { "User-Agent": "SlaydCoreBot/1.0 (Telegram education bot)" };
  const one = async host => {
    try {
      const s = await (await fetch(`https://${host}/w/api.php?action=query&format=json&list=search&srlimit=1&srsearch=${encodeURIComponent(q)}`, { headers: UA })).json();
      const title = s?.query?.search?.[0]?.title;
      if (!title || !wikiFits(q, title)) return ""; // boshqa narsa haqidagi maqola (masalan, «… muzeyi») — ishlatmaymiz
      const e = await (await fetch(`https://${host}/w/api.php?action=query&format=json&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(title)}`, { headers: UA })).json();
      const pg = Object.values(e?.query?.pages || {})[0];
      return pg?.extract ? `[${host}: ${title}]\n${pg.extract.replace(/\n{2,}/g, "\n").slice(0, 12000)}` : "";
    } catch { return ""; }
  };
  const hosts = lang === "ru" ? ["ru.wikipedia.org", "en.wikipedia.org"] : lang === "en" ? ["en.wikipedia.org"] : ["uz.wikipedia.org", "en.wikipedia.org"];
  return (await Promise.all(hosts.map(one))).filter(Boolean).join("\n\n");
}

// ---------------- Jina AI: havolani o'qish (r.jina.ai) va internetdan qidirish (s.jina.ai) ----------------
// JINA_KEY (Cloudflare Secret) bo'lsa — qidiruv ham ishlaydi; kalitsiz faqat havola o'qiladi (daqiqasiga 20 ta)
const jinaHead = env => ({ Accept: "application/json", "X-Retain-Images": "none", ...(env?.JINA_KEY ? { Authorization: `Bearer ${env.JINA_KEY}` } : {}) });
export async function jinaRead(env, url) {
  const r = await fetch(`https://r.jina.ai/${url}`, { headers: jinaHead(env), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`Jina Reader HTTP ${r.status}`);
  const j = await r.json(), d = j?.data || {};
  return { title: String(d.title || "").trim(), text: String(d.content || "").replace(/\n{3,}/g, "\n\n").slice(0, 20000) };
}
export async function jinaSearch(env, q, lang = "uz") {
  if (!env?.JINA_KEY) return "";
  try {
    const r = await fetch(`https://s.jina.ai/?q=${encodeURIComponent(q)}${lang === "ru" ? "&hl=ru" : ""}`, { headers: { ...jinaHead(env), "X-Engine": "direct" }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) return "";
    const res = ((await r.json())?.data || []).filter(x => x?.content && wikiFits(q, `${x.title || ""}`) );
    return res.slice(0, 3).map(x => `[${x.url}] ${x.title}\n${String(x.content).replace(/\n{3,}/g, "\n\n").slice(0, 4000)}`).join("\n\n");
  } catch { return ""; }
}
// Mavzu bo'yicha ma'lumotnoma: havola bo'lsa — shu sahifa; aks holda Wikipedia + internet qidiruvi (Jina)
export async function webFacts(env, topic, lang = "uz") {
  const url = String(topic || "").match(/https?:\/\/\S+/)?.[0];
  if (url) {
    try {
      const { title, text } = await jinaRead(env, url);
      if (text.length > 200) return { wiki: `[MANBA — foydalanuvchi yuborgan havola: ${url}]\n${text}`, topic: String(topic).replace(url, "").trim() || title };
    } catch (e) { console.log("jina read", e?.message); }
    topic = String(topic).replace(url, "").trim();
    if (!topic) return { wiki: "", topic: "" };
  }
  const [w, s] = await Promise.all([wikiFacts(topic, lang).catch(() => ""), jinaSearch(env, topic, lang)]);
  return { wiki: [w, s && `--- INTERNET QIDIRUVI (Jina) ---\n${s}`].filter(Boolean).join("\n\n").slice(0, 26000), topic };
}

// Ikkinchi bosqich: AI muharrir prezentatsiyani tekshiradi va tuzatadi
export async function reviewPresentation(env, data, { lang, parts = [], key, wiki }) {
  const ref = !parts.length && wiki ? [{ text: `--- MA'LUMOTNOMA (Wikipedia) ---\n${wiki}` }] : [];
  const prompt = `Sen tajribali muharrir, tarix/fan o'qituvchisi va prezentatsiya dizaynerisan. Quyidagi JSON — o'quv prezentatsiyasi. Uni sinchiklab tekshir va TUZAT:
1. Faktlar: sanalar, ismlar, joylar, poytaxtlar, raqamlar to'g'rimi? Sanalar bir-biriga zid emasmi (bir slayddagi sana boshqasidagi voqea bilan mos kelsin)? Sulola/xalqning kelib chiqishi to'g'ri ko'rsatilganmi (turkiy bo'lmagan sulola «turkiy» deb atalmasin)? Ismlar imlosi to'g'rimi (masalan Ma'mun, «Ma'min» emas)? Ma'nosiz so'z yoki begona alifbo harfi bo'lsa — tuzat. ${parts.length || ref.length ? "Yuqoridagi manbalar bilan solishtir." : ""} Shubhali raqamni olib tashla yoki to'g'risiga almashtir. "chart", "donut", "hbar" dagi sonlar ishonchli bo'lsin, aks holda shu slaydni boshqa layoutga (process, cluster, comparison) almashtir.
2. Matn: imlo va grammatika (${(LANGS[lang] || LANGS.uz).label}), bir xil fikr takrorlanmasin, punktlar aniq va to'liq bo'lsin; juda uzun matnni qisqartir (punkt 25 so'zdan oshmasin, sxema kataklarida 18 so'zdan oshmasin).
3. Tuzilma: layoutlar xilma-xil bo'lsin, bir xil layout ketma-ket 2 martadan ortiq kelmasin; har layout talab qilgan maydonlar to'liq bo'lsin (masalan venn — ikkala doira va umumiy qism, cycle — 4-6 bosqich).
4. Test savollari (bo'lsa) to'g'ri javobi aniq to'g'ri bo'lsin.
${langRule(lang)}
Maydon nomlari, chizma, image_query, photo_query, image_prompt, icons, illus, lat, lon, hudud va reja ni o'zgartirma. Xarita koordinatalari (lat, lon) to'g'riligini tekshir. Nisbat: har 5 slaydda ≥2 rasmli va ≥2 infografika, bir xil layout ketma-ket kelmasin — buzilgan bo'lsa layoutni almashtir. Faqat to'liq tuzatilgan JSON qaytar.

JSON:
${JSON.stringify(data)}`;
  try {
    const nd = await llmJson(env, { prompt, parts: [...parts, ...ref], key, maxTokens: 16000 });
    if (nd?.slides?.length >= Math.max(3, data.slides.length - 2)) return nd;
  } catch (e) { /* muharrir ishlamasa — asl variant qoladi */ }
  return data;
}

// ---------------- Tez tekshiruv (muharrir) ----------------
// Butun JSON qayta yozilmaydi — faqat tuzatishlar ro'yxati (tez). Manbadagi, lekin slaydlarda yo'q sana/nomlar ham topiladi.
const deckText = d => JSON.stringify(d, (k, v) => (k.startsWith("_") || /image_|photo_|icons?$|illus|lat|lon/.test(k)) ? undefined : v);
export function missingFacts(source, deck) {
  const src = String(source || ""), txt = deckText(deck).toLowerCase();
  const out = new Map();
  for (const m of src.matchAll(/\b(\d{3,4})(?:\s*[-–]\s*\d{2,4})?\s*-?\s*yil/g)) if (!txt.includes(m[1])) out.set(m[1], (out.get(m[1]) || 0) + 1);
  // Gap o'rtasida bosh harf bilan yozilgan, manbada ≥2 marta uchraydigan nomlar (shaxs, joy, sulola)
  const cnt = new Map();
  for (const m of src.matchAll(/(?<=[a-zʻʼ‘’'ʼ,]\s)([A-ZÀ-ÝО-ЯЎҚҒҲ][\p{L}ʻʼ‘’'-]{3,}(?:\s(?:ibn|ibni|bin|al-|ar-|as-|ad-|az-)?\s?[A-Z][\p{L}ʻʼ‘’'-]{2,})?)/gu)) cnt.set(m[1], (cnt.get(m[1]) || 0) + 1);
  const norm = x => x.toLowerCase().replace(/[ʻʼ‘’'`]/g, "").slice(0, Math.max(4, x.length - 3)); // qo'shimchalarsiz o'zak
  const deckN = txt.replace(/[ʻʼ‘’'`]/g, "");
  for (const [w, c] of cnt) if (c >= 2 && !deckN.includes(norm(w))) out.set(w, c);
  return [...out.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(x => x[0]);
}
export async function checkPresentation(env, data, { lang, parts = [], key, wiki }) {
  const source = parts.filter(p => typeof p.text === "string").map(p => p.text).join("\n");
  const miss = source.length > 300 ? missingFacts(source, data) : [];
  const ref = !parts.length && wiki ? [{ text: `--- MA'LUMOTNOMA (Wikipedia) ---\n${wiki}` }] : [];
  const slim = data.slides.map((x, i) => ({ i, ...JSON.parse(deckText(x)) }));
  const prompt = `Sen tajribali tarix/fan o'qituvchisi va muharrirsan. Quyida o'quv prezentatsiyasi slaydlari (JSON) berilgan.${parts.length ? " Yuqoridagi MANBA (darslik) bilan" : ref.length ? " Yuqoridagi ma'lumotnoma bilan" : ""} SINCHIKLAB solishtir va FAQAT XATOLARNI top:
- noto'g'ri sana, ism, joy, poytaxt, raqam; slaydlar orasidagi ziddiyat (bir sana ikki joyda har xil);
- noto'g'ri tasnif (masalan turkiy bo'lmagan sulolani «turkiy» deyish), ism imlosi (Ma'mun — «Ma'min» emas), ma'nosiz yoki buzuq so'zlar, imlo xatolari;
${miss.length ? `- MANBADA BOR, lekin slaydlarda YO'Q nomlar/sanalar: ${miss.join(", ")}. Ulardan mavzu uchun MUHIMlarini mos slaydga qo'sh ("add").\n` : ""}Javob — faqat JSON: {"fixes":[{"i": slayd raqami (hammasida bo'lsa -1), "find": "xato matn (slayddagidek aynan)", "replace": "to'g'ri matn", "why": "qisqa sabab"}], "add":[{"i": slayd raqami, "text": "qo'shiladigan punkt (8-20 so'z, manbadan)"}]}
Xato bo'lmasa — bo'sh ro'yxatlar. To'g'ri joyni «tuzatma». Uslubni o'zgartirma, faqat haqiqiy xatolar.
${langRule(lang)}

SLAYDLAR:
${JSON.stringify({ title: data.title, slides: slim })}`;
  let r; try { r = await llmJson(env, { prompt, parts: [...parts, ...ref], key, maxTokens: 4000 }); } catch (e) { console.log("check", e?.message); return { data, fixed: 0 }; }
  let fixed = 0;
  const repl = (o, f, t) => { if (!o || typeof o !== "object") return; for (const k of Object.keys(o)) { if (k.startsWith("_") || /image_|photo_/.test(k)) continue; const v = o[k]; if (typeof v === "string" && v.includes(f)) { o[k] = v.split(f).join(t); fixed++; } else if (v && typeof v === "object") repl(v, f, t); } };
  for (const f of (r?.fixes || []).slice(0, 30)) {
    const find = String(f?.find || ""), rep = String(f?.replace ?? "");
    if (find.length < 2 || find === rep) continue;
    if (Number(f.i) >= 0 && data.slides[f.i]) repl(data.slides[f.i], find, rep); else { repl(data.slides, find, rep); repl(data, find, rep); }
  }
  for (const a of (r?.add || []).slice(0, 8)) {
    const s = data.slides[a?.i], t = String(a?.text || "").trim(); if (!s || t.length < 8) continue;
    if (Array.isArray(s.bullets) && s.bullets.length < 5) { s.bullets.push(t); fixed++; }
    else if (Array.isArray(s.facts) && s.facts.length < 4) { s.facts.push({ text: t }); fixed++; }
  }
  return { data, fixed };
}

// ---------------- Titul varaq ----------------
const L = {
  uz:  { kurs: "KURS ISHI", mustaqil: "MUSTAQIL ISH", referat: "REFERAT", subject: "Fan", topic: "Mavzu", done: "Bajardi", group: "guruh", sup: "Ilmiy rahbar", check: "Qabul qildi", plan: "REJA", contents: "MUNDARIJA", intro: "KIRISH", concl: "XULOSA", lit: "FOYDALANILGAN ADABIYOTLAR", chapter: "BOB", inst: "(o‘quv muassasasi nomi)" },
  uzc: { kurs: "КУРС ИШИ", mustaqil: "МУСТАҚИЛ ИШ", referat: "РЕФЕРАТ", subject: "Фан", topic: "Мавзу", done: "Бажарди", group: "гуруҳ", sup: "Илмий раҳбар", check: "Қабул қилди", plan: "РЕЖА", contents: "МУНДАРИЖА", intro: "КИРИШ", concl: "ХУЛОСА", lit: "ФОЙДАЛАНИЛГАН АДАБИЁТЛАР", chapter: "БОБ", inst: "(ўқув муассасаси номи)" },
  ru:  { kurs: "КУРСОВАЯ РАБОТА", mustaqil: "САМОСТОЯТЕЛЬНАЯ РАБОТА", referat: "РЕФЕРАТ", subject: "Предмет", topic: "Тема", done: "Выполнил(а)", group: "группа", sup: "Научный руководитель", check: "Проверил(а)", plan: "ПЛАН", contents: "СОДЕРЖАНИЕ", intro: "ВВЕДЕНИЕ", concl: "ЗАКЛЮЧЕНИЕ", lit: "СПИСОК ЛИТЕРАТУРЫ", chapter: "ГЛАВА", inst: "(название учебного заведения)" },
  en:  { kurs: "COURSE PAPER", mustaqil: "INDEPENDENT WORK", referat: "REPORT", subject: "Subject", topic: "Topic", done: "Completed by", group: "group", sup: "Supervisor", check: "Checked by", plan: "PLAN", contents: "CONTENTS", intro: "INTRODUCTION", concl: "CONCLUSION", lit: "REFERENCES", chapter: "CHAPTER", inst: "(name of institution)" },
};
const LN = l => L[l] || L.uz;
const roman = n => ["I", "II", "III", "IV", "V"][n] || String(n + 1);

function titlePage(kind, info = {}, title, subject, lang) {
  const t = LN(lang), blank = "______________________";
  const year = new Date().getFullYear();
  return [
    { t: "center", text: info.institution || blank, b: true, caps: true },
    ...(info.institution ? [] : [{ t: "center", text: t.inst, sz: 20 }]),
    { t: "space", n: 6 },
    { t: "center", text: t[kind], b: true, sz: 40 },
    { t: "space", n: 1 },
    ...(subject || info.subject ? [{ t: "center", text: `${t.subject}: ${info.subject || subject}`, sz: 28 }] : []),
    { t: "space", n: 1 },
    { t: "center", text: `${t.topic}: «${title}»`, b: true, sz: 32 },
    { t: "space", n: 6 },
    { t: "right", text: `${t.done}: ${info.group ? `${info.group}-${t.group} ` : ""}${info.name || blank}` },
    { t: "right", text: `${kind === "kurs" ? t.sup : t.check}: ${info.teacher || blank}` },
    { t: "space", n: 6 },
    { t: "center", text: `${info.city || blank} – ${year}`, b: true },
  ];
}

// Foydalanuvchi titul ma'lumotlarini erkin matn ko'rinishida yozadi — qatorlardan ajratib olamiz
export function parseTitleInfo(text) {
  const info = {};
  const map = [
    [/^(f\.?\s*i\.?\s*sh|fio|ism|talaba|bajardi|ф\.?и\.?ш|фио|исм|бажарди)/i, "name"],
    [/^(guruh|гуруҳ|группа|group)/i, "group"],
    [/^(muassasa|oliygoh|universitet|institut|kollej|texnikum|maktab|муассаса|университет|институт|коллеж|техникум)/i, "institution"],
    [/^(rahbar|o'qituvchi|o‘qituvchi|ilmiy rahbar|qabul qildi|tekshirdi|раҳбар|ўқитувчи|руководитель|преподаватель)/i, "teacher"],
    [/^(fan|фан|предмет|subject)/i, "subject"],
    [/^(shahar|шаҳар|город|city)/i, "city"],
  ];
  for (const raw of String(text).split(/\n+/)) {
    const line = raw.trim(); if (!line) continue;
    const m = line.match(/^([^:]+):\s*(.+)$/);
    if (m) {
      const hit = map.find(([re]) => re.test(m[1].trim()));
      if (hit) { info[hit[1]] = m[2].trim().slice(0, 120); continue; }
    }
    if (!info.name) info.name = line.slice(0, 120);
  }
  return info;
}

// ---------------- Kurs ishi va mustaqil ish ----------------
export const DOC_SIZES = {
  kurs: { std: { ch: 2, sec: 2, words: 1100, label: "≈25 bet" }, big: { ch: 2, sec: 3, words: 1150, label: "≈35 bet" }, xl: { ch: 3, sec: 3, words: 1050, label: "≈45 bet" } },
  mustaqil: { s: { items: 3, words: 400, label: "≈7 bet" }, std: { items: 3, words: 650, label: "≈10 bet" }, big: { items: 4, words: 750, label: "≈15 bet" } },
  referat: { s: { items: 3, words: 400, label: "≈7 bet" }, std: { items: 3, words: 650, label: "≈10 bet" }, big: { items: 4, words: 800, label: "≈15 bet" } },
};

const LIT_RULE = `Mavjudligiga ishonching komil bo'lmagan kitobni yozma.
Rasmiylashtirish standarti (har biri shu ko'rinishda): "Muallif I.O. Asar nomi. – Shahar: Nashriyot, Yil. – N b." ; qonun: "O‘zbekiston Respublikasining «...» to‘g‘risidagi Qonuni. – Toshkent, Yil."; sayt: "www.sayt.uz – qisqa tavsif".
Tartib: avval qonunlar va rasmiy hujjatlar, keyin darslik va kitoblar muallif familiyasi bo'yicha alifbo tartibida, oxirida internet saytlari. Raqam qo'yma.`;

export async function makePlan(env, { kind, topic, lang, size, parts, key, wiki }) {
  const sz = DOC_SIZES[kind][size] || DOC_SIZES[kind].std;
  const prompt = kind === "kurs"
    ? `Sen tajribali ilmiy rahbarsan. "${topic}" mavzusida talabalar uchun KURS ISHI rejasini tuz.
${langRule(lang)}
${srcRule(parts.length > 0)}
Tuzilma: ${sz.ch} ta bob, har bir bobda ${sz.sec} ta paragraf (1.1, 1.2 ...). Birinchi bob — nazariy asoslar, ${sz.ch > 2 ? "ikkinchi bob — tarixiy rivoj va tahlil, uchinchi bob — amaliy jihatlar, muammolar va takliflar" : "ikkinchi bob — tahlil va amaliy jihatlar"}.
"subject" — mavzu qaysi fanga tegishli (qisqa).
"literature" — 10-14 ta adabiyot: mavzuga oid haqiqatda mavjud bo'lgan qonunlar, rasmiy hujjatlar, darsliklar, monografiyalar va ishonchli internet saytlari. ${LIT_RULE}
"tables" — ishga 1-2 ta ilmiy jadval: {"after": jadval qo'yiladigan bo'lim kaliti ("s0_1" — 1-bob 2-paragraf, "s1_0" — 2-bob 1-paragraf), "title": jadval nomi, "columns": 2-4 ustun, "rows": 3-6 qator (qisqa kataklar)}. Faqat ishonchli ma'lumot: sanalar xronologiyasi, taqqoslash, tasnif, statistika.
Faqat JSON qaytar:
{"title":"aniq mavzu nomi","subject":"...","chapters":[{"title":"bob nomi","sections":[{"title":"paragraf nomi","focus":"bu paragrafda nima yoritiladi, 1 gap"}]}],"literature":["..."],"tables":[{"after":"s0_1","title":"...","columns":["..."],"rows":[["..."]]}]}`
    : `Sen tajribali o'qituvchisan. "${topic}" mavzusida talaba ${kind === "referat" ? "REFERATi" : "MUSTAQIL ISHi"} rejasini tuz.
${langRule(lang)}
${srcRule(parts.length > 0)}
Reja: ${sz.items} ta asosiy savol (bo'lim), mantiqiy ketma-ketlikda.
"subject" — mavzu qaysi fanga tegishli (qisqa).
"literature" — 6-10 ta adabiyot: haqiqatda mavjud qonunlar, darsliklar, kitoblar va ishonchli saytlar. ${LIT_RULE}
"tables" — ishga 1-2 ta ilmiy jadval: {"after": jadval qo'yiladigan bo'lim kaliti ("s0" — 1-bo'lim, "s1" — 2-bo'lim), "title": jadval nomi, "columns": 2-4 ustun, "rows": 3-6 qator (qisqa kataklar)}. Faqat ishonchli ma'lumot: sanalar xronologiyasi, taqqoslash, tasnif, statistika.
Faqat JSON qaytar:
{"title":"aniq mavzu nomi","subject":"...","items":[{"title":"bo'lim nomi","focus":"nima yoritiladi, 1 gap"}],"literature":["..."],"tables":[{"after":"s1","title":"...","columns":["..."],"rows":[["..."]]}]}`;
  const plan = await llmJson(env, { ...R(prompt, parts, wiki, lang), key, maxTokens: 6000 });
  if (kind === "kurs" && !plan?.chapters?.length) throw new Error("Reja tuzilmadi");
  if (kind !== "kurs" && !plan?.items?.length) throw new Error("Reja tuzilmadi");
  return plan;
}

// Har bir bo'lim alohida AI chaqiruvi bilan yoziladi (uzun, sifatli matn uchun)
export function sectionJobs(kind, plan) {
  const jobs = [{ id: "intro", kind: "intro" }];
  if (kind === "kurs") plan.chapters.forEach((c, ci) => (c.sections || []).forEach((s, si) => jobs.push({ id: `s${ci}_${si}`, kind: "section", ci, si })));
  else plan.items.forEach((it, i) => jobs.push({ id: `s${i}`, kind: "item", i }));
  jobs.push({ id: "concl", kind: "concl" });
  return jobs;
}

function outline(kind, plan) {
  return kind === "kurs"
    ? plan.chapters.map((c, ci) => `${roman(ci)} bob. ${c.title}\n` + (c.sections || []).map((s, si) => `  ${ci + 1}.${si + 1}. ${s.title}`).join("\n")).join("\n")
    : plan.items.map((it, i) => `${i + 1}. ${it.title}`).join("\n");
}

// Matn boshidagi ortiqcha narsalar: AI o'z-o'ziga yozgan inglizcha izoh va hujjatda allaqachon bor sarlavhalar
const META_RE = /^(we need|we should|need to|let'?s|okay|ok,|the user|i need|i will|i'll|provide|write|now,? )/i;
const norm = s => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
export function stripHeads(text, titles = []) {
  const T = titles.map(norm).filter(x => x.length > 3);
  let ps = String(text).split(/\n\s*\n/);
  // inglizcha «fikrlash» gaplari (gpt-oss va boshqalar): boshidagi inglizcha gaplarni olib tashlaymiz
  const EN = /\b(we|need|words?|provide|write|include|probably|headings?|markdown|only|paragraph|latin|uzbek|should|the|output|content|conclusion|text|no|about|let's|okay)\b/gi;
  const english = x => { const w = x.split(/\s+/).filter(Boolean).length; return w > 0 && ((x.match(EN) || []).length / w) > 0.3; };
  if (ps.length && META_RE.test(ps[0].trim())) {
    while (ps.length > 1 && english(ps[0]) && !/[‘ʻ’]/.test(ps[0])) ps = ps.slice(1);
    const sents = ps[0].split(/(?<=[.!?"”])\s*(?=\S)/);
    let k = 0; while (k < sents.length - 1 && english(sents[k]) && !/[‘ʻ]/.test(sents[k])) k++;
    ps[0] = sents.slice(k).join(" ").trim();
  }
  const isHead = p => {
    const t = p.trim(); if (!t || t.length > 160 || /[.!?]$/.test(t) && t.length > 90) return false;
    const n = norm(t.replace(/^(?:[IVX]+\s*bob\.?|\d+\s*-\s*bob\.?|\d+(?:\.\d+)*\.?)\s*/i, ""));
    return /^(?:[IVX]+\s*bob|\d+\s*-\s*bob|\d+(?:\.\d+)+\.?\s)/i.test(t) || T.some(x => n && (n === x || n.includes(x) || x.includes(n) && n.length > 10));
  };
  while (ps.length > 1 && isHead(ps[0])) ps = ps.slice(1);
  return ps.join("\n\n").trim();
}

export async function writeSection(env, { kind, plan, job, topic, lang, size, parts, key, wiki }) {
  const sz = DOC_SIZES[kind][size] || DOC_SIZES[kind].std;
  const work = kind === "kurs" ? "kurs ishi" : kind === "referat" ? "referat" : "mustaqil ish";
  const base = `Sen "${plan.title}" mavzusidagi ${work}ni yozayotgan tajribali muallifsan.
To'liq reja:
${outline(kind, plan)}

${langRule(lang)}
${srcRule(parts.length > 0)}
Uslub: ilmiy-ommabop, rasmiy, mantiqiy bog'langan xatboshilar. Sarlavha yozma, markdown belgilari (#, *, -) ishlatma. Xatboshilarni bo'sh qator bilan ajrat. Boshqa bo'limlarda yoritiladigan narsalarni takrorlama.`;
  let task, words;
  if (job.kind === "intro") {
    words = kind === "kurs" ? 750 : 350;
    task = kind === "kurs"
      ? `Faqat KIRISH qismini yoz. Unda: mavzuning dolzarbligi, o'rganilganlik darajasi, tadqiqot maqsadi, vazifalari (3-5 ta), obyekti, predmeti, tadqiqot metodlari, kurs ishining tuzilishi (kirish, ${plan.chapters.length} bob, xulosa va adabiyotlar ro'yxati) bo'lsin. Har biri alohida xatboshi, "Mavzuning dolzarbligi." kabi qalin bo'lmagan oddiy so'z bilan boshlansin.`
      : "Faqat KIRISH qismini yoz: mavzuning ahamiyati, dolzarbligi va ishning maqsadi.";
  } else if (job.kind === "concl") {
    words = kind === "kurs" ? 550 : 300;
    task = "Faqat XULOSA qismini yoz: ishda yoritilgan asosiy natijalar, umumlashmalar va takliflar.";
  } else if (job.kind === "section") {
    const c = plan.chapters[job.ci], s = c.sections[job.si];
    words = sz.words;
    task = `Faqat ${job.ci + 1}.${job.si + 1}-paragrafni yoz: "${s.title}" (${roman(job.ci)} bob: "${c.title}"). ${s.focus || ""} Aniq faktlar, sanalar, misollar va olimlarning qarashlari bilan boyit.`;
  } else {
    const it = plan.items[job.i];
    words = sz.words;
    task = `Faqat ${job.i + 1}-bo'limni yoz: "${it.title}". ${it.focus || ""} Aniq faktlar va misollar keltir.`;
  }
  const prompt = `${base}\n\n${task}\nHajmi: taxminan ${words} so'z (6-10 xatboshi). Faqat matnning o'zini qaytar.`;
  const txt = await llm(env, { ...R(prompt, parts, wiki, lang), json: false, key, maxTokens: 8192 });
  const clean = stripHeads(cleanText(txt), [plan.title, job.kind === "section" ? plan.chapters[job.ci].title : "", job.kind === "section" ? plan.chapters[job.ci].sections[job.si].title : "", job.kind === "item" || plan.items?.[job.i] ? plan.items?.[job.i]?.title : ""]);
  if (clean.length < 200) throw new Error("AI juda qisqa matn qaytardi");
  // AI ko'pincha so'ralganidan qisqa yozadi — hajm yetmasa, davomini yozdiramiz (va'da qilingan bet soni chiqishi uchun)
  let out = clean;
  for (let round = 0; round < 2; round++) {
    const have = out.split(/\s+/).length;
    if (have >= words * 0.8) break;
    const more = Math.max(250, words - have);
    const cont = `${base}\n\n${task}\n\nBu qismning boshlanishi allaqachon yozilgan (oxirgi qismi quyida). Uning DAVOMINI yoz: yana taxminan ${more} so'z, yangi faktlar, misollar va tahlil bilan. Yozilganlarni takrorlama, sarlavha yozma, kirish so'zlarsiz to'g'ridan-to'g'ri davom ettir. Faqat davomini qaytar.\n\nYOZILGAN QISMNING OXIRI:\n${out.slice(-1800)}`;
    try {
      const add = stripHeads(cleanText(await llm(env, { ...R(cont, parts, wiki, lang), json: false, key, maxTokens: 8192 })), []);
      if (add.length < 200) break;
      out = `${out}\n\n${add}`;
    } catch { break; }
  }
  return out;
}

export async function assembleDoc({ kind, plan, texts, info, lang, watermark = "" }) {
  const t = LN(lang);
  const blocks = [...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828", sz: 28 }] : []), ...titlePage(kind, info, plan.title, plan.subject, lang)];
  const lit = (plan.literature || []).filter(Boolean);
  // Ilmiy jadvallar: «1-jadval» o'ng tomonda, nomi o'rtada
  let tn = 0;
  const tabsAfter = key => (plan.tables || []).filter(x => x?.after === key && x.columns?.length >= 2 && x.rows?.length).flatMap(x => {
    const cols = x.columns.slice(0, 4).map(String);
    return [{ t: "right", text: `${++tn}-jadval`, sz: 24 }, { t: "center", text: x.title || "", b: true, sz: 26, after: 80 },
      { t: "table", rows: [cols, ...x.rows.slice(0, 8).map(r => cols.map((_, i) => String(r?.[i] ?? "")))] }];
  });
  if (kind === "kurs") {
    blocks.push({ t: "h1", text: t.contents });
    const tocIdx = blocks.length, entries = [];
    blocks.push({ t: "toc", items: [] });
    const mark = (text, level) => entries.push({ text, level, at: blocks.length });
    mark(t.intro, 0); blocks.push({ t: "h1", text: t.intro }, { t: "text", text: texts.intro });
    plan.chapters.forEach((c, ci) => {
      mark(`${roman(ci)} ${t.chapter}. ${c.title}`, 0);
      blocks.push({ t: "h1", text: `${roman(ci)} ${t.chapter}. ${c.title}` });
      (c.sections || []).forEach((s, si) => {
        mark(`${ci + 1}.${si + 1}. ${s.title}`, 1);
        blocks.push({ t: "h2", text: `${ci + 1}.${si + 1}. ${s.title}` }, { t: "text", text: texts[`s${ci}_${si}`] || "" }, ...tabsAfter(`s${ci}_${si}`));
      });
    });
    mark(t.concl, 0); blocks.push({ t: "h1", text: t.concl }, { t: "text", text: texts.concl });
    if (lit.length) { mark(t.lit, 0); blocks.push({ t: "h1", text: t.lit }, { t: "list", numbered: true, items: lit }); }
    blocks[tocIdx].items = entries.map(e => ({ text: e.text, level: e.level }));
    const pages = estimatePages(blocks);
    blocks[tocIdx].items = entries.map(e => ({ text: e.text, level: e.level, page: pages[e.at] }));
    return buildDocx({ title: plan.title, blocks, watermark });
  } else {
    blocks.push({ t: "h1", text: t.plan });
    blocks.push({ t: "list", numbered: true, items: plan.items.map(i => i.title) });
    blocks.push({ t: "h1", text: t.intro, newPage: false }, { t: "text", text: texts.intro });
    plan.items.forEach((it, i) => blocks.push({ t: "h1", text: `${i + 1}. ${it.title}`, newPage: false }, { t: "text", text: texts[`s${i}`] || "" }, ...tabsAfter(`s${i}`)));
  }
  blocks.push({ t: "h1", text: t.concl, newPage: kind === "kurs" }, { t: "text", text: texts.concl });
  if (lit.length) blocks.push({ t: "h1", text: t.lit, newPage: kind === "kurs" }, { t: "list", numbered: true, items: lit });
  return buildDocx({ title: plan.title, blocks, watermark });
}

// ---------------- Dars ishlanmasi ----------------
import { methodPicks, slideMethodPicks } from "./methods.js";
export async function makeLessonPlan(env, { topic, lang, minutes, parts, key, wiki, info = {} }) {
  const prompt = `Sen tajribali metodist o'qituvchisan. "${topic}" mavzusida ${minutes} daqiqalik dars uchun to'liq DARS ISHLANMASI tuz.
${langRule(lang)}
${srcRule(parts.length > 0)}
KREATIV METODLAR. Darsni quyidagi kreativ metodlar asosida qur (bu ro'yxat shu dars uchun tanlangan; har bosqichga mosini ol, kamida 4 tasini ishlat, nomini aynan shunday yoz, masalan «Qarmoq» metodi):
${methodPicks()}
Metodni mavzuga moslab qo'lla: umumiy gap emas, shu mavzudagi aniq savol, fakt, kartochka matni yoki topshiriq bilan.
Bosqichlar (5-7 ta): Tashkiliy qism; O'tilgan mavzuni takrorlash; Yangi mavzu bayoni; Mustahkamlash; Baholash; Uyga vazifa. Har bir bosqichda qaysi METOD ishlatilishi ("metod" — metod nomi) va o'qituvchi/o'quvchi aniq nima qilishi (2-3 gap) yozilsin. Bosqichlar vaqtlari jami aniq ${minutes} daqiqaga teng bo'lsin.
"yangi_mavzu" — o'qituvchi tushuntiradigan yangi mavzu bayoni, 5-8 xatboshi, aniq faktlar bilan (xatboshilarni \\n\\n bilan ajrat).
"metodlar_tavsifi" — darsda ishlatilgan har bir kreativ metod (4-5 ta) uchun rasmli karta ma'lumoti: {nomi — «...» metodi; bosqich — qaysi bosqichda; vaqt — masalan "8 daqiqa"; qadamlar — 3-5 ta qisqa qadam (har biri 5-12 so'z): tayyorgarlik, o'tkazish, yakun; vizual — ro'yxatdagi shu metodning VIZUAL ko'rsatmasiga AYNAN mos massiv, SHU MAVZUDAN aniq faktlar bilan (umumiy gap emas); qollash — 2-3 gaplik izoh}.
"aql_xaritasi" — mavzuning aql xaritasi: {markaz — mavzu (2-5 so'z), tarmoqlar — 6 ta {nomi (1-3 so'z), izoh (2-6 so'z, aniq fakt)}}.
"tarqatma_savollar" — guruhlar uchun 3-4 ta topshiriq kartochkasi (har biri 1 gap).
"baholash_mezonlari" — 4 qator: {baho: "5 (a'lo)" / "4 (yaxshi)" / "3 (qoniqarli)" / "2", mezon — o'quvchi nimani bilishi/qila olishi}.
"reflektsiya" — dars oxirida o'quvchilarga 3 ta savol (masalan: «Bugun nimani bilib oldim?»).
"muhim" — mavzuning eng muhim 3 ta fakti yoki xulosasi (doskaga yoziladigan).
${IG_RULE("3")} (yangi mavzu bayonini ko'rgazmali qilish uchun; kamida 1 ta cause_effect yoki compare bo'lsin)
"image_query" — mavzuga oid inglizcha Wikipedia maqolasi nomi (shaxs, obida, xarita, hodisa) yoki null; "image_prompt" — inglizcha rasm tavsifi (20-40 so'z, educational illustration, no text).
Faqat JSON qaytar:
{"fan":"...","sinf":"... (aniqlab bo'lmasa bo'sh)","mavzu":"...","dars_turi":"...",
 "maqsadlar":{"talimiy":"...","tarbiyaviy":"...","rivojlantiruvchi":"..."},
 "kutilayotgan_natijalar":["..."],
 "metodlar":["..."],"jihozlar":["..."],"tayanch_tushunchalar":["..."],
 "bosqichlar":[{"nomi":"Tashkiliy qism","vaqt":"2 daqiqa","metod":"...","oqituvchi":"o'qituvchi faoliyati","oquvchi":"o'quvchi faoliyati"}],
 "yangi_mavzu":"...",
 "mustahkamlash":["savol yoki topshiriq"],
 "uyga_vazifa":"...","baholash":"...",
 "metodlar_tavsifi":[{"nomi":"«...» metodi","bosqich":"...","vaqt":"...","qadamlar":["..."],"vizual":["..."],"qollash":"..."}],"aql_xaritasi":{"markaz":"...","tarmoqlar":[{"nomi":"...","izoh":"..."}]},"tarqatma_savollar":["..."],
 "baholash_mezonlari":[{"baho":"...","mezon":"..."}],"reflektsiya":["..."],"muhim":["..."],"infographics":[{"type":"...","title":"..."}],
 "image_query":"...","image_prompt":"..."}`;
  const d = await llmJson(env, { ...R(prompt, parts, wiki, lang), key, maxTokens: 18000 });
  if (!d?.bosqichlar?.length) throw new Error("Dars ishlanmasi tuzilmadi");
  return d;
}

const LP = {
  uz: { title: "DARS ISHLANMASI", fan: "Fan", sinf: "Sinf / guruh", mavzu: "Mavzu", turi: "Dars turi", vaqt: "Dars vaqti", metod: "Dars metodlari", jihoz: "Dars jihozlari", tayanch: "Tayanch tushunchalar", maqsad: "Darsning maqsadlari", t1: "Ta’limiy", t2: "Tarbiyaviy", t3: "Rivojlantiruvchi", natija: "Kutilayotgan natijalar", borishi: "DARSNING BORISHI", cols: ["Bosqich", "Vaqt", "Metod", "O‘qituvchi faoliyati", "O‘quvchi faoliyati"], yangi: "Yangi mavzu bayoni", must: "Mustahkamlash uchun savol va topshiriqlar", uy: "Uyga vazifa", baho: "Baholash", ogit: "O‘qituvchi", min: "daqiqa" },
  uzc: { title: "ДАРС ИШЛАНМАСИ", fan: "Фан", sinf: "Синф / гуруҳ", mavzu: "Мавзу", turi: "Дарс тури", vaqt: "Дарс вақти", metod: "Дарс методлари", jihoz: "Дарс жиҳозлари", tayanch: "Таянч тушунчалар", maqsad: "Дарснинг мақсадлари", t1: "Таълимий", t2: "Тарбиявий", t3: "Ривожлантирувчи", natija: "Кутилаётган натижалар", borishi: "ДАРСНИНГ БОРИШИ", cols: ["Босқич", "Вақт", "Метод", "Ўқитувчи фаолияти", "Ўқувчи фаолияти"], yangi: "Янги мавзу баёни", must: "Мустаҳкамлаш учун савол ва топшириқлар", uy: "Уйга вазифа", baho: "Баҳолаш", ogit: "Ўқитувчи", min: "дақиқа" },
  ru: { title: "ПЛАН-КОНСПЕКТ УРОКА", fan: "Предмет", sinf: "Класс / группа", mavzu: "Тема", turi: "Тип урока", vaqt: "Время", metod: "Методы", jihoz: "Оборудование", tayanch: "Ключевые понятия", maqsad: "Цели урока", t1: "Образовательная", t2: "Воспитательная", t3: "Развивающая", natija: "Ожидаемые результаты", borishi: "ХОД УРОКА", cols: ["Этап", "Время", "Метод", "Деятельность учителя", "Деятельность учащихся"], yangi: "Изложение нового материала", must: "Вопросы и задания для закрепления", uy: "Домашнее задание", baho: "Оценивание", ogit: "Учитель", min: "минут" },
  en: { title: "LESSON PLAN", fan: "Subject", sinf: "Grade / group", mavzu: "Topic", turi: "Lesson type", vaqt: "Duration", metod: "Methods", jihoz: "Materials", tayanch: "Key concepts", maqsad: "Lesson objectives", t1: "Educational", t2: "Upbringing", t3: "Developmental", natija: "Expected outcomes", borishi: "LESSON PROCEDURE", cols: ["Stage", "Time", "Method", "Teacher activity", "Student activity"], yangi: "New material", must: "Consolidation questions and tasks", uy: "Homework", baho: "Assessment", ogit: "Teacher", min: "minutes" },
};

// Dars ishlanmasi — rasmiy hujjat ko'rinishi: to'q ko'k sarlavhalar, oq-kulrang fon (sarg'ish ranglarsiz)
const LESSON_THEME = { main: "1F3A5F", accent: "2E75B6", accentText: "DCE6F2", soft: "F2F5F9", line: "A9BCD0" };
export async function assembleLessonPlan(d, { lang, minutes, info = {}, watermark = "" }) {
  const t = LP[lang] || LP.uz, X = LPX[lang] || LPX.uz, theme = LESSON_THEME;
  const join = a => (Array.isArray(a) ? a : [a]).filter(Boolean).join(", ");
  const mapImg = await safePng(() => lessonMapSvg(d.bosqichlar, minutes, lang));
  const blocks = [
    ...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828", sz: 28 }] : []),
    { t: "center", text: t.title, b: true, caps: true, sz: 44, color: theme?.main, after: 80 },
    { t: "center", text: String(d.mavzu || "").toLocaleUpperCase(lang === "en" ? "en" : "uz"), b: true, sz: 34, after: 60 },
    { t: "center", text: [d.fan || info.subject, d.sinf, `${minutes} ${t.min}`, info.name].filter(Boolean).join("  ·  "), sz: 24, color: "607D8B", after: 240 },
    { t: "table", header: false, zebra: true, widths: [0.32, 0.68], rows: [
      [t.fan, d.fan || info.subject || ""], [t.sinf, d.sinf || ""], [t.turi, d.dars_turi || ""], [t.vaqt, `${minutes} ${t.min}`],
      [t.metod, join(d.metodlar)], [t.jihoz, join(d.jihozlar)], [t.tayanch, join(d.tayanch_tushunchalar)], ...(info.name ? [[t.ogit, info.name]] : []),
    ] },
    ...(mapImg ? [{ t: "image", img: mapImg, cm: 16.5, loose: true }] : []),
    { t: "h3", text: `🎯 ${t.maqsad}` },
    { t: "table", header: false, widths: [0.28, 0.72], rows: [[t.t1, d.maqsadlar?.talimiy || ""], [t.t2, d.maqsadlar?.tarbiyaviy || ""], [t.t3, d.maqsadlar?.rivojlantiruvchi || ""]] },
  ];
  if (d.kutilayotgan_natijalar?.length) blocks.push({ t: "callout", title: `✅ ${t.natija}`, items: d.kutilayotgan_natijalar });
  blocks.push({ t: "h3", text: `🗂 ${t.borishi}` });
  blocks.push({ t: "table", widths: [0.16, 0.12, 0.15, 0.31, 0.26], rows: [t.cols, ...d.bosqichlar.map(b => [b.nomi || "", b.vaqt || "", b.metod || "", b.oqituvchi || "", b.oquvchi || ""])] });
  if (d.yangi_mavzu) {
    blocks.push({ t: "h3", text: `📖 ${t.yangi}` });
    blocks.push({ t: "text", text: d.yangi_mavzu, float: d._img || null, floatCm: (d._img?.h || 3) > (d._img?.w || 4) ? 5.5 : 7.5 });
  }
  const igs = (d.infographics || []).flatMap(x => igBlocks(x, { lang }));
  if (igs.length) blocks.push({ t: "h3", text: `📊 ${X.ig}` }, ...igs);
  if (d.muhim?.length) blocks.push({ t: "callout", title: `📌 ${X.muhim}`, items: d.muhim });
  if (d.tarqatma_savollar?.length) blocks.push({ t: "h3", text: `👥 ${X.guruh}`, }, { t: "table", header: false, widths: [0.12, 0.88], rows: d.tarqatma_savollar.map((q, i) => [`${i + 1}-guruh`, q]) });
  if (d.mustahkamlash?.length) blocks.push({ t: "h3", text: `🔁 ${t.must}`, }, { t: "list", numbered: true, items: d.mustahkamlash });
  if (d.baholash_mezonlari?.length) blocks.push({ t: "h3", text: `⭐ ${X.mezon}` }, { t: "table", widths: [0.25, 0.75], rows: [[X.baho, X.mezonCol], ...d.baholash_mezonlari.map(m => [m.baho || "", m.mezon || ""])] });
  else if (d.baholash) blocks.push({ t: "h3", text: `⭐ ${t.baho}` }, { t: "text", text: d.baholash });
  if (d.reflektsiya?.length) blocks.push({ t: "h3", text: `💭 ${X.refl}` }, { t: "list", items: d.reflektsiya });
  if (d.uyga_vazifa) blocks.push({ t: "callout", title: `🏠 ${t.uy}`, text: d.uyga_vazifa });
  blocks.push({ t: "left", text: `${t.ogit}: ${info.name || "______________________"}          ${X.imzo}: ____________`, sz: 24 }, { t: "left", text: `${X.sana}: «____» ________________ 20___`, sz: 24 });
  // ILOVA: mavzu aql xaritasi + metod kartalari — alohida sahifalarda, har sahifa to'liq to'ldiriladi
  const am = d.aql_xaritasi, br = (am?.tarmoqlar || []).filter(x => x?.nomi).slice(0, 8);
  const topic = br.length >= 3 ? { _topic: { title: X.am, center: am.markaz || d.mavzu || "", branches: br } }
    : (d.tayanch_tushunchalar || []).length >= 3 ? { _topic: { title: X.am, center: d.mavzu || "", branches: d.tayanch_tushunchalar.slice(0, 8) } } : null;
  const items = [...(topic ? [topic] : []), ...(d.metodlar_tavsifi || [])];
  if (items.length) {
    blocks.push({ t: "center", text: X.ilova, b: true, caps: true, sz: 40, color: theme?.main, pb: true, keep: true, after: 40 },
      { t: "center", text: X.ilova2, sz: 24, color: "607D8B", keep: true, after: 120 });
    let pages = []; try { pages = packMethodPages(items, lang, { firstCm: 22.2 }); } catch (e) { console.log("pack", e?.message); }
    const imgs = []; for (const pg of pages) { const img = await safePng(() => pg, 1240); if (!img) { imgs.length = 0; break; } imgs.push(img); }
    if (imgs.length) imgs.forEach((img, k) => blocks.push({ t: "image", img, cm: 16.5, pb: k > 0, loose: true }));
    else if (d.metodlar_tavsifi?.length) blocks.push({ t: "table", widths: [0.28, 0.72], rows: [[X.nomi, X.qollash], ...d.metodlar_tavsifi.map(m => [m.nomi || "", [m.qollash, ...(m.qadamlar || []).map((q, k) => `${k + 1}) ${q}`)].filter(Boolean).join("\n")])] });
  }
  return buildDocx({ title: d.mavzu || "Dars ishlanmasi", blocks, watermark, theme });
}
const LPX = {
  uz: { muhim: "Doskaga yoziladigan asosiy fikrlar", metod: "Interfaol metodlarni qo‘llash", nomi: "Metod", qollash: "Darsda qanday qo‘llanadi", guruh: "Guruhlar uchun topshiriqlar", mezon: "Baholash mezonlari", baho: "Baho", mezonCol: "Mezon", refl: "Reflektsiya (dars yakunida)", ig: "Mavzu sxema va infografikalarda", am: "Mavzuning aql xaritasi", ilova: "Ilova", ilova2: "Mavzuning aql xaritasi va darsda qo‘llanadigan metodlar kartalari", imzo: "Imzo", sana: "Sana" },
  uzc: { muhim: "Доскага ёзиладиган асосий фикрлар", metod: "Интерфаол методларни қўллаш", nomi: "Метод", qollash: "Дарсда қандай қўлланади", guruh: "Гуруҳлар учун топшириқлар", mezon: "Баҳолаш мезонлари", baho: "Баҳо", mezonCol: "Мезон", refl: "Рефлексия", ig: "Мавзу схема ва инфографикаларда", am: "Мавзунинг ақл харитаси", ilova: "Илова", ilova2: "Мавзунинг ақл харитаси ва методлар карталари", imzo: "Имзо", sana: "Сана" },
  ru: { muhim: "Главное (записать на доске)", metod: "Применение интерактивных методов", nomi: "Метод", qollash: "Как применяется на уроке", guruh: "Задания для групп", mezon: "Критерии оценивания", baho: "Оценка", mezonCol: "Критерий", refl: "Рефлексия", ig: "Тема в схемах и инфографике", am: "Ментальная карта темы", ilova: "Приложение", ilova2: "Ментальная карта темы и карточки методов урока", imzo: "Подпись", sana: "Дата" },
  en: { muhim: "Key points (for the board)", metod: "Interactive methods", nomi: "Method", qollash: "How it is used", guruh: "Group tasks", mezon: "Assessment criteria", baho: "Grade", mezonCol: "Criterion", refl: "Reflection", ig: "Topic in diagrams", am: "Topic mind map", ilova: "Appendix", ilova2: "Topic mind map and method cards", imzo: "Signature", sana: "Date" },
};

// ---------------- Sinf o'yinlari ----------------
export async function makeGameData(env, { game = "kim", topic, lang, parts, key, wiki }) {
  const g = GAMES[game] || GAMES.kim;
  const prompt = `Sen tajribali o'qituvchi va metodistsan. ${parts.length ? "Yuqoridagi MANBA(lar) asosida" : `"${topic}" mavzusida`} sinfda o'ynaladigan «${g.label}» o'yini uchun material tuz.${parts.length && topic ? ` Mavzu/izoh: "${topic}".` : ""}
${langRule(lang)}
${srcRule(parts.length > 0)}
Savollar takrorlanmasin, mavzuning turli jihatlarini qamrasin, faqat aniq va ishonchli faktlar bo'lsin.
Fan xususiyatiga moslash: matematika, fizika, kimyoda — sonli misol va masalalar, formulalar, birliklar; ona tili va chet tillarda — grammatika, lug'at, imlo, gap tuzish; biologiya, geografiyada — tushuncha, jarayon, xususiyat; tarix, huquq, adabiyotda — sana, shaxs, voqea, asar. Boshlang'ich sinflar uchun so'zlar sodda va qisqa bo'lsin.
Agar manbada o'qituvchining tayyor savollari (va javoblari) berilgan bo'lsa — aynan o'shalarni o'zgartirmasdan ishlat (faqat imlosini tuzat), o'yinga kerakli formatga keltir; yetishmasa, shu mavzuda o'zing qo'sh.
"title" — o'yin mavzusi (qisqa), "subtitle" — mavzuning to'liq nomi va davri.
${g.schema}
Faqat JSON qaytar.`;
  const d = await llmJson(env, { ...R(prompt, parts, wiki, lang), key, maxTokens: 16000 });
  g.check(d); // yetarli material borligini tekshirish (bo'lmasa — qayta urinish)
  return d;
}

// ---------------- Test to'plami ----------------
const LET = ["A", "B", "C", "D"];
export const TEST_LEVELS = {
  mix: { label: "Aralash", rule: "Savollar oson, o'rta va qiyin darajada aralash bo'lsin (taxminan 30% / 45% / 25%)." },
  easy: { label: "Oson", rule: "Savollar asosan OSON va O'RTA darajada bo'lsin: asosiy faktlar, sanalar, shaxslar, tushunchalar (maktab o'quvchilari uchun)." },
  cert: { label: "Sertifikat", rule: "Savollar MILLIY SERTIFIKAT darajasida bo'lsin: ko'pchiligi o'rta va qiyin, tahlil, taqqoslash, xronologiya, sabab-oqibat, «qaysi biri noto'g'ri» kabi murakkab savollar ham bo'lsin." },
};
export async function makeTest(env, { topic, lang, count = 20, level = "mix", parts, key, wiki }) {
  const prompt = `Sen tajribali o'qituvchi va test tuzuvchisan. ${parts.length ? "Yuqoridagi MANBA(lar) asosida" : `"${topic}" mavzusi bo'yicha`} ${count} ta test savolini tuz (milliy sertifikat va DTM uslubida).${parts.length && topic ? ` Mavzu/izoh: "${topic}".` : ""}
${langRule(lang)}
${srcRule(parts.length > 0)}
Agar manbada tayyor test savollari berilgan bo'lsa, ularni o'zgartirmasdan ol (faqat imlosini tuzat), yetmaganini o'zing qo'sh.
${(TEST_LEVELS[level] || TEST_LEVELS.mix).rule} Savollar takrorlanmasin, mavzuning turli jihatlarini qamrasin. Har bir savolda 4 ta variant, faqat bittasi to'g'ri; noto'g'ri variantlar ishonarli bo'lsin. "Barcha javoblar to'g'ri" kabi variantlar ishlatma. To'g'ri javob o'rni (0-3) savollar bo'yicha teng taqsimlansin.
SAVOL TURLARINI ARALASHTIR (milliy sertifikat uslubida):
- ~40% oddiy savol;
- ~15% MOSLASHTIRISH: "match": {"left":["1) ...","2) ...","3) ..."],"right":["a) ...","b) ...","c) ..."]}, q — "Moslashtiring.", variantlar — "1-b, 2-a, 3-c" ko'rinishida;
- ~15% SABAB-OQIBAT: "...ning sababi/oqibati nima?" yoki "Qaysi omil ... ga olib keldi?";
- ~10% XRONOLOGIYA: "Voqealarning to'g'ri xronologik ketma-ketligini ko'rsating" — voqealar "match.left" da 1)..4) bo'lib, variantlar "2, 1, 4, 3" ko'rinishida;
- ~10% QIYOSLASH: ikki shaxs/davlat/hodisani taqqoslash ("Qaysi jihat ikkalasi uchun umumiy?", "Qaysi biri faqat X ga xos?");
- ~10% JADVAL asosida: "table": {"columns":[...],"rows":[[...]]}, q — "Jadvalga ko'ra ...".
- ~10% EYLER-VENN DIAGRAMMASI: "venn": {"A": "1-tushuncha (masalan, davlat yoki shaxs)", "B": "2-tushuncha", "C": "3-tushuncha yoki null"}. Diagramma sohalari raqamlangan: ikki to'plamda 1 — faqat A, 2 — faqat B, 3 — A va B umumiy; uch to'plamda 1 — faqat A, 2 — faqat B, 3 — faqat C, 4 — A∩B, 5 — A∩C, 6 — B∩C, 7 — uchalasiga umumiy. Savol shu raqamlar orqali: "Eyler-Venn diagrammasining 3-sohasiga qaysi belgi mos keladi?" yoki "«...» belgisi diagrammaning qaysi sohasiga joylashadi?" yoki "1-sohaga mos belgilarni toping". Faktlar aniq va bahssiz bo'lsin. Grafik/ustunli diagramma ishlatma.
Har savolga "type": "oddiy" | "moslash" | "sabab" | "xronologiya" | "qiyos" | "jadval" | "venn".
"subject" — fan nomi (qisqa).
Faqat JSON qaytar:
{"title":"...","subject":"...","questions":[{"type":"oddiy","q":"...","options":["...","...","...","..."],"answer":0},{"type":"moslash","q":"Moslashtiring.","match":{"left":["..."],"right":["..."]},"options":["...","...","...","..."],"answer":2},{"type":"venn","q":"Eyler-Venn diagrammasining 3-sohasiga qaysi belgi mos keladi?","venn":{"A":"...","B":"...","C":null},"options":["...","...","...","..."],"answer":1}]}`;
  const d = await llmJson(env, { ...R(prompt, parts, wiki, lang), key, maxTokens: 16000 });
  d.questions = (d.questions || []).filter(q => q?.q && Array.isArray(q.options) && q.options.length >= 3).slice(0, count).map(normQ);
  if (d.questions.length < Math.min(5, count)) throw new Error("Test savollari tuzilmadi");
  return d;
}

// Savolni tartibga keltirish: qo'shimcha qismlar (moslashtirish, jadval, diagramma) saqlanadi
function normQ(q) {
  const o = { q: q.q, options: q.options.slice(0, 4).map(String), answer: Math.max(0, Math.min(Math.min(q.options.length, 4) - 1, Number(q.answer) || 0)) };
  if (q.type) o.type = q.type;
  if (q.match?.left?.length && q.match?.right?.length) o.match = { left: q.match.left.slice(0, 5).map(String), right: q.match.right.slice(0, 5).map(String) };
  if (q.table?.columns?.length >= 2 && q.table?.rows?.length) o.table = { columns: q.table.columns.slice(0, 4).map(String), rows: q.table.rows.filter(Array.isArray).slice(0, 6) };
  if (q.venn?.A && q.venn?.B) o.venn = { A: String(q.venn.A), B: String(q.venn.B), ...(q.venn.C ? { C: String(q.venn.C) } : {}) };
  return o;
}
// Savol ostidagi qo'shimcha ko'rgazma: moslashtirish ro'yxati, jadval yoki diagramma
const VENN = {}; // Eyler-Venn rasmlari (2 va 3 to'plam) — bir marta chiziladi
async function ensureVenn(qs) {
  for (const q of qs) { const n = q.venn ? (q.venn.C ? 3 : 2) : 0; if (n && !VENN[n]) VENN[n] = await vennPng(n); }
}
function qExtras(q) {
  const out = [];
  if (q.match) { const n = Math.max(q.match.left.length, q.match.right.length); out.push({ t: "table", header: false, zebra: false, widths: [0.5, 0.5], rows: Array.from({ length: n }, (_, i) => [q.match.left[i] || "", q.match.right[i] || ""]) }); }
  if (q.table) out.push({ t: "table", rows: [q.table.columns, ...q.table.rows.map(r => q.table.columns.map((_, i) => String(r[i] ?? "")))] });
  if (q.venn && VENN[q.venn.C ? 3 : 2]) out.push({ t: "image", img: VENN[q.venn.C ? 3 : 2], cm: q.venn.C ? 7.5 : 8.5 },
    { t: "center", text: ["A", "B", "C"].filter(k => q.venn[k]).map(k => `${k} — ${q.venn[k]}`).join("     "), b: true, sz: 22, after: 80 });
  return out;
}

const shuffled = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
// Variant: savollar va javob variantlari tartibi aralashtiriladi, to'g'ri javob indeksi saqlanadi
export function makeVariants(questions, n = 1) {
  const out = [questions];
  for (let v = 1; v < n; v++) out.push(shuffled(questions).map(q => {
    const idx = shuffled(q.options.map((_, i) => i));
    return { ...q, options: idx.map(i => q.options[i]), answer: idx.indexOf(q.answer) };
  }));
  return out;
}

function keyTables(qs) {
  const blocks = [];
  for (let i = 0; i < qs.length; i += 10) {
    const slice = qs.slice(i, i + 10);
    const pad = a => [...a, ...Array(10 - a.length).fill("")];
    blocks.push({ t: "table", header: true, center: true, rows: [pad(slice.map((_, k) => String(i + k + 1))), pad(slice.map(q => LET[q.answer] || "A"))] });
  }
  return blocks;
}

// Baholash mezoni: foizga qarab 5 ballik baho
export function gradeScale(n) {
  const at = p => Math.ceil(n * p);
  return [["Baho", "To‘g‘ri javoblar", "Foiz"],
    ["«5» a’lo", `${at(0.86)} – ${n}`, "86–100%"], ["«4» yaxshi", `${at(0.71)} – ${at(0.86) - 1}`, "71–85%"],
    ["«3» qoniqarli", `${at(0.56)} – ${at(0.71) - 1}`, "56–70%"], ["«2» qoniqarsiz", `0 – ${at(0.56) - 1}`, "0–55%"]];
}

export async function assembleTest(d, { lang, info = {}, watermark = "", variants = 1, sheet = true }) {
  const tt = TRL(lang);
  d.questions = (d.questions || []).filter(q => q?.q && q.options?.length);
  await ensureVenn(d.questions);
  const vs = d.variants || makeVariants(d.questions, Math.max(1, Math.min(4, variants)));
  d.variants = vs;
  const n = d.questions.length, multi = vs.length > 1;
  const blocks = [];
  vs.forEach((qs, vi) => {
    if (vi) blocks.push({ t: "break" });
    blocks.push(
      ...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828" }] : []),
      { t: "banner", kicker: multi ? `${tt("TEST")} · ${vi + 1}-${tt("VARIANT")}` : tt("TEST"), text: d.title, sub: [info.subject || d.subject, `${n} ${tt("ta savol")}`].filter(Boolean).join(" · "), sz: 32 },
      { t: "space" },
      { t: "left", text: `${tt("F.I.Sh")}: ______________________________   ${tt("Sinf/guruh")}: __________   ${tt("Sana")}: __________`, sz: 24 },
      { t: "left", text: tt("Ko‘rsatma: har bir savolga bitta to‘g‘ri javobni belgilang."), sz: 24, b: true },
      { t: "space" },
    );
    qs.forEach((q, i) => {
      blocks.push({ t: "q", text: `${i + 1}. ${q.q}` }, ...qExtras(q));
      blocks.push({ t: "opts", text: q.options.map((o, k) => `${LET[k]}) ${o}`).join("\n") });
    });
  });
  if (sheet) { // javoblar varaqasi — chop etib o'quvchilarga tarqatiladi
    blocks.push({ t: "break" }, { t: "center", text: tt("JAVOBLAR VARAQASI"), b: true, sz: 28 },
      { t: "center", text: d.title, sz: 24, after: 120 },
      { t: "left", text: `${tt("F.I.Sh")}: ______________________________   ${tt("Sinf")}: ________${multi ? `   ${tt("Variant")}: ____` : ""}`, sz: 24 },
      { t: "left", text: tt("To‘g‘ri javob harfini ○ ichida bo‘yab qo‘ying: ●"), sz: 22 }, { t: "space" });
    const half = Math.ceil(n / 2), rows = [["№", "A", "B", "C", "D", "№", "A", "B", "C", "D"]];
    for (let i = 0; i < half; i++) {
      const r = [String(i + 1), "○", "○", "○", "○"];
      r.push(...(i + half < n ? [String(i + half + 1), "○", "○", "○", "○"] : ["", "", "", "", ""]));
      rows.push(r);
    }
    blocks.push({ t: "table", header: true, center: true, widths: [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1], rows });
    blocks.push({ t: "left", text: `${tt("To‘g‘ri javoblar")}: ______        ${tt("Baho")}: ______        ${tt("O‘qituvchi imzosi")}: __________`, sz: 24 });
  }
  blocks.push({ t: "break" }, { t: "center", text: tt("O‘QITUVCHI UCHUN: JAVOBLAR KALITI"), b: true, sz: 28, after: 120 });
  vs.forEach((qs, vi) => {
    if (multi) blocks.push({ t: "h3", text: `${vi + 1}-${tt("variant")}:` });
    blocks.push(...keyTables(qs));
  });
  blocks.push({ t: "h3", text: tt("Baholash mezoni:") }, { t: "table", header: true, widths: [0.34, 0.33, 0.33], rows: gradeScale(n).map(r => r.map(tt)) });
  return buildDocx({ title: d.title, blocks, watermark, theme: pickTheme(d.title, 2) });
}

// ---------------- Esse ----------------
export const ESSE_SIZES = { s: { words: 400, label: "≈1–2 bet" }, m: { words: 750, label: "≈3 bet" }, l: { words: 1100, label: "≈4–5 bet" } };
export async function makeEsse(env, { topic, lang, size = "m", parts, key, wiki }) {
  const sz = ESSE_SIZES[size] || ESSE_SIZES.m;
  const prompt = `Sen mohir muallifsan. "${topic}" mavzusida ESSE yoz.
${langRule(lang)}
${srcRule(parts.length > 0)}
Tuzilishi: qiziqarli kirish (muammo yoki savol qo'yiladi), 2-4 ta asosiy fikr — har biri dalil va misol bilan, shaxsiy munosabat, xulosa. Uslub: jonli, fikrli, mantiqiy bog'langan xatboshilar. Sarlavha va markdown belgilari yozma.
Hajmi: taxminan ${sz.words} so'z. Birinchi qatorda faqat esse sarlavhasini yoz, keyin bo'sh qator va matn.`;
  const txt = cleanText(await llm(env, { ...R(prompt, parts, wiki, lang), json: false, key, maxTokens: 8192 }));
  const [first, ...rest] = txt.split(/\n\s*\n/);
  const title = first.length < 120 && rest.length ? first.replace(/^[«"]|[»"]$/g, "") : topic;
  const body = first.length < 120 && rest.length ? rest.join("\n\n") : txt;
  if (body.length < 300) throw new Error("AI juda qisqa matn qaytardi");
  return { title, body };
}
export async function assembleEsse(d, { info = {}, watermark = "", lang = "uz" }) {
  const tt = TRL(lang);
  return buildDocx({ title: d.title, watermark, blocks: [
    ...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828" }] : []),
    { t: "center", text: d.title, b: true, sz: 30, after: 120 },
    ...(info.name ? [{ t: "right", text: `${info.name}${info.group ? `, ${info.group}-${tt("guruh")}` : ""}`, sz: 24 }] : []),
    { t: "space" },
    { t: "text", text: d.body },
  ] });
}

// ---------------- Konspekt ----------------
export async function makeKonspekt(env, { topic, lang, parts, key, wiki }) {
  const prompt = `Sen tajribali o'qituvchisan. ${parts.length ? "Yuqoridagi MANBA(lar) asosida" : `"${topic}" mavzusi bo'yicha`} o'quvchilar uchun aniq va lo'nda KONSPEKT tuz.${parts.length && topic ? ` Mavzu/izoh: "${topic}".` : ""}
${langRule(lang)}
${srcRule(parts.length > 0)}
"sections" — 4-6 ta bo'lim, har birida 3-6 ta qisqa, lekin mazmunli punkt (8-20 so'z). "dates" — 4-10 ta muhim sana va voqea (sanasi yo'q mavzuda bo'sh ro'yxat). "terms" — 5-10 ta asosiy tushuncha va qisqa ta'rifi. "summary" — 3-4 gaplik xulosa. "questions" — 5 ta takrorlash savoli.
"cluster" — mavzuning klaster sxemasi: {center — 1-4 so'z, branches: 4-6 ta {name — 1-3 so'z, text — 7-16 so'z}}.
${IG_RULE("3-4")} (konspektni ko'rgazmali qilish uchun; cause_effect va timeline yoki compare albatta bo'lsin)
"remember" — «Eslab qoling»: 3-4 ta eng muhim fakt (har biri 1 gap). "fact" — 1 ta qiziqarli fakt (1-2 gap, ishonchli).
"image_query" — inglizcha Wikipedia maqolasi nomi (asosiy shaxs/obida/hodisa/xarita) yoki null; "image_prompt" — inglizcha rasm tavsifi (20-40 so'z, educational illustration, no text).
Faqat JSON qaytar:
{"title":"...","subject":"...","sections":[{"heading":"...","points":["..."]}],"dates":[{"date":"...","event":"..."}],"terms":[{"term":"...","def":"..."}],"summary":"...","questions":["..."],
 "cluster":{"center":"...","branches":[{"name":"...","text":"..."}]},"infographics":[{"type":"...","title":"..."}],"remember":["..."],"fact":"...","image_query":"...","image_prompt":"..."}`;
  const d = await llmJson(env, { ...R(prompt, parts, wiki, lang), key, maxTokens: 12000 });
  if (!d?.sections?.length) throw new Error("Konspekt tuzilmadi");
  return d;
}
export async function assembleKonspekt(d, { watermark = "", lang = "uz" }) {
  const tt = TRL(lang);
  const blocks = [
    ...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828" }] : []),
    { t: "banner", kicker: tt("KONSPEKT"), text: d.title, sub: d.subject || "" },
  ];
  if (d._img) blocks.push({ t: "image", img: d._img, cm: 12, caption: d.title });
  blocks.push({ t: "h3", text: `📋 ${tt("Reja")}` }, { t: "list", numbered: true, items: d.sections.map(s => s.heading) });
  d.sections.forEach((s, i) => {
    blocks.push({ t: "h3", text: `${i + 1}. ${s.heading}` }, { t: "list", items: s.points || [] });
    if (i === 1 && d.fact) blocks.push({ t: "callout", title: `💡 ${tt("Qiziqarli fakt")}`, text: d.fact });
  });
  const br = (d.cluster?.branches || []).filter(x => x?.name);
  if (br.length >= 3) blocks.push({ t: "h3", text: `🧠 ${tt("Klaster")}` }, ...igBlocks({ type: "cluster", center: d.cluster.center || d.title, branches: br }, { lang }));
  const igs = (d.infographics || []).filter(x => x?.type !== "cluster" || !br.length).flatMap(x => igBlocks(x, { lang }));
  if (igs.length) blocks.push({ t: "h3", text: `📊 ${tt("Sxemalar va infografikalar")}` }, ...igs);
  if (d.dates?.length) blocks.push({ t: "h3", text: `📅 ${tt("Muhim sanalar")}` }, { t: "table", widths: [0.22, 0.78], rows: [[tt("Sana"), tt("Voqea")], ...d.dates.map(x => [x.date || "", x.event || ""])] });
  if (d.terms?.length) blocks.push({ t: "h3", text: `📚 ${tt("Asosiy tushunchalar")}` }, { t: "table", widths: [0.3, 0.7], rows: [[tt("Tushuncha"), tt("Ta’rifi")], ...d.terms.map(x => [x.term || "", x.def || ""])] });
  if (d.remember?.length) blocks.push({ t: "callout", title: `📌 ${tt("Eslab qoling!")}`, items: d.remember });
  if (d.summary) blocks.push({ t: "h3", text: `✍️ ${tt("Xulosa")}` }, { t: "text", text: d.summary });
  if (d.questions?.length) blocks.push({ t: "h3", text: `❓ ${tt("Takrorlash uchun savollar")}` }, { t: "list", numbered: true, items: d.questions });
  return buildDocx({ title: d.title, blocks, watermark, theme: pickTheme(d.title, 3) });
}

// ---------------- Tarqatma material (ish varag'i) ----------------
export async function makeTarqatma(env, { topic, lang, parts, key, wiki }) {
  const prompt = `Sen tajribali metodistsan. ${parts.length ? "Yuqoridagi MANBA(lar) asosida" : `"${topic}" mavzusi bo'yicha`} o'quvchilar uchun TARQATMA MATERIAL (ish varag'i) tuz.${parts.length && topic ? ` Mavzu/izoh: "${topic}".` : ""}
${langRule(lang)}
${srcRule(parts.length > 0)}
Topshiriqlar:
- "blanks" — 6 ta gap, har birida muhim so'z o'rniga "______" (faqat bitta bo'sh joy); "answer" — tushirib qoldirilgan so'z.
- "match" — 5 ta juftlik: "a" (shaxs/sana/atama) va "b" (unga mos voqea/ta'rif).
- "truefalse" — 6 ta tasdiq, taxminan yarmi noto'g'ri; "t" — true/false.
- "questions" — 4 ta ochiq savol (fikrlashga undovchi) va "answer" — qisqa namunaviy javob.
- "chronology" — 4-6 ta voqea {event — 4-10 so'z, year — sana}, xronologik tartibda joylash topshirig'i uchun (sanasi yo'q mavzuda — jarayon bosqichlari, year o'rniga tartib raqami).
- "cluster" — {center — 1-3 so'z, items: 4-5 ta to'g'ri javob (1-3 so'z)} — o'quvchi klasterni to'ldiradi.
- "schemes" — 2 ta to'ldiriladigan sxema: 1 ta {"type":"cause_effect",...} (o'quvchi oqibatlarni yozadi) va 1 ta {"type":"compare",...} (o'quvchi jadvalni to'ldiradi); to'liq javoblari bilan.
- "chart" — ishonchli sonli ma'lumot bo'lsa {"title","unit","items":[{"label","value"}]} va unga "chart_question" (diagrammani tahlil qilish savoli) va "chart_answer"; bo'lmasa null.
- "image_question" — rasmga qarab beriladigan 1 ta savol (rasm image_query bo'yicha olinadi) va "image_answer".
"image_query" — inglizcha Wikipedia maqolasi nomi (mavzudagi aniq shaxs/obida/xarita) yoki null; "image_prompt" — inglizcha rasm tavsifi (educational illustration, no text).
Faqat JSON qaytar:
{"title":"...","blanks":[{"text":"...","answer":"..."}],"match":[{"a":"...","b":"..."}],"truefalse":[{"s":"...","t":true}],"questions":[{"q":"...","answer":"..."}],
 "chronology":[{"event":"...","year":"..."}],"cluster":{"center":"...","items":["..."]},"image_question":"...","image_answer":"...","image_query":"...","image_prompt":"...",
 "schemes":[{"type":"cause_effect","title":"...","causes":["..."],"event":"...","effects":["..."]},{"type":"compare","title":"...","columns":["Mezon","...","..."],"rows":[["...","...","..."]]}],
 "chart":{"title":"...","unit":"...","items":[{"label":"...","value":0}]},"chart_question":"...","chart_answer":"..."}`;
  const d = await llmJson(env, { ...R(prompt, parts, wiki, lang), key, maxTokens: 10000 });
  if (!d?.blanks?.length && !d?.match?.length) throw new Error("Tarqatma material tuzilmadi");
  return d;
}
const shuffle = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

export async function assembleTarqatma(d, { watermark = "", lang = "uz" }) {
  const tt = TRL(lang);
  const blanks = (d.blanks || []).filter(x => x?.text), match = (d.match || []).filter(x => x?.a && x?.b);
  const tf = (d.truefalse || []).filter(x => x?.s), qs = (d.questions || []).filter(x => x?.q);
  const chrono = (d.chronology || []).filter(x => x?.event), cl = d.cluster?.items?.length ? d.cluster : null;
  const L = ["A", "B", "C", "D", "E", "F", "G", "H"];
  const order = d._order || (d._order = match.map((_, i) => i).sort(() => Math.random() - 0.5));
  const chOrder = d._chOrder || (d._chOrder = shuffle(chrono.map((_, i) => i)));
  const tasks = [], keys = [];
  const add = (title, pts, body, key) => { tasks.push({ title, pts, body }); keys.push(key); };
  if (blanks.length) add(tt("Bo‘sh joylarni to‘ldiring."), blanks.length, [{ t: "list", numbered: true, items: blanks.map(x => x.text) }],
    [{ t: "list", numbered: true, items: blanks.map(x => x.answer || "") }]);
  if (match.length) {
    const inv = {}; order.forEach((o, i) => { inv[o] = L[i]; });
    add(tt("Moslashtiring (raqam yoniga harfni yozing)."), match.length,
      [{ t: "table", header: false, widths: [0.07, 0.4, 0.07, 0.46], rows: match.map((m, i) => [String(i + 1), m.a, L[i], match[order[i]].b]) },
       { t: "left", text: match.map((_, i) => `${i + 1} – ___`).join("    ") }],
      [{ t: "left", text: match.map((_, i) => `${i + 1} – ${inv[i]}`).join("    ") }]);
  }
  if (tf.length) add(tt("To‘g‘ri bo‘lsa «T», noto‘g‘ri bo‘lsa «N» deb yozing."), tf.length,
    [{ t: "table", widths: [0.08, 0.8, 0.12], rows: [["№", tt("Tasdiq"), tt("T / N")], ...tf.map((x, i) => [String(i + 1), x.s, ""])] }],
    [{ t: "left", text: tf.map((x, i) => `${i + 1} – ${x.t === true || x.t === "true" ? tt("T") : tt("N")}`).join("    ") }]);
  if (chrono.length >= 3) add(tt("Voqealarni xronologik tartibda raqamlang (1 — eng birinchisi)."), chrono.length,
    [{ t: "table", widths: [0.08, 0.77, 0.15], rows: [["№", tt("Voqea"), tt("Tartibi")], ...chOrder.map((k, i) => [L[i], chrono[k].event, ""])] }],
    [{ t: "left", text: chOrder.map((k, i) => `${L[i]} – ${k + 1} (${chrono[k].year || ""})`).join("    ") }]);
  if (cl) add(`${tt("Klasterni to‘ldiring")}: «${cl.center}»`, cl.items.length,
    (() => { const n = Math.min(cl.items.length, 5); return [{ t: "table", header: true, widths: [1], rows: [[`🧠 ${cl.center}`]] },
      { t: "table", header: false, zebra: false, widths: Array(n).fill(1 / n), rows: [Array(n).fill(0).map((_, i) => `${i + 1}.`), Array(n).fill(" "), Array(n).fill(" ")] }]; })(),
    [{ t: "left", text: cl.items.join(", ") }]);
  for (const sc of (d.schemes || []).slice(0, 2)) {
    const q = igBlocks(sc, { blank: true, lang }), a = igBlocks(sc, { lang });
    if (!q.length) continue;
    add(tt(sc.type === "cause_effect" ? "Sabab-oqibat sxemasini to‘ldiring." : sc.type === "compare" ? "Qiyoslash jadvalini to‘ldiring." : "Sxemani to‘ldiring."), 3, q, a);
  }
  if (d.chart_question && d.chart?.items?.length >= 2) add(tt("Diagrammani tahlil qiling va savolga javob bering."), 2,
    [...igBlocks({ type: "bars", ...d.chart }, { lang }), { t: "left", text: d.chart_question, b: true }, { t: "left", text: "____________________________________________________________" }],
    [{ t: "left", text: d.chart_answer || "" }]);
  if (d.image_question && d._img) add(tt("Rasmga qarang va savolga javob bering."), 2,
    [{ t: "image", img: d._img, cm: 9 }, { t: "left", text: d.image_question, b: true }, { t: "left", text: "____________________________________________________________" }],
    [{ t: "left", text: d.image_answer || "" }]);
  if (qs.length) add(tt("Savollarga javob bering."), qs.length * 2,
    qs.flatMap((x, i) => [{ t: "left", text: `${i + 1}. ${x.q}` }, { t: "left", text: "____________________________________________________________" }, { t: "left", text: "____________________________________________________________" }]),
    [{ t: "list", numbered: true, items: qs.map(x => x.answer || "") }]);
  const total = tasks.reduce((a, x) => a + x.pts, 0);
  const blocks = [
    ...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828" }] : []),
    { t: "banner", kicker: tt("ISH VARAG‘I"), text: d.title, sub: `${tasks.length} ${tt("ta topshiriq")} · ${tt("jami")} ${total} ${tt("ball")}` },
    { t: "table", header: false, zebra: false, widths: [0.5, 0.22, 0.28], rows: [[`${tt("F.I.Sh")}: `, `${tt("Sinf")}: `, `${tt("Sana")}: `]] },
  ];
  tasks.forEach((x, i) => blocks.push({ t: "h3", text: `${i + 1}-${tt("topshiriq")}. ${x.title}  (${x.pts} ${tt("ball")})` }, ...x.body));
  blocks.push({ t: "callout", title: `📊 ${tt("Natija")}`, text: `${tt("To‘plangan ball")}: ______ / ${total}        ${tt("Baho")}: ______` });
  blocks.push({ t: "break" }, { t: "banner", kicker: tt("O‘QITUVCHI UCHUN"), text: tt("Javoblar"), sub: d.title, sz: 30 });
  keys.forEach((k, i) => blocks.push({ t: "h3", text: `${i + 1}-${tt("topshiriq")}:` }, ...k));
  const sc = [["«5»", `${Math.ceil(total * 0.86)}–${total}`], ["«4»", `${Math.ceil(total * 0.71)}–${Math.ceil(total * 0.86) - 1}`], ["«3»", `${Math.ceil(total * 0.56)}–${Math.ceil(total * 0.71) - 1}`], ["«2»", `0–${Math.ceil(total * 0.56) - 1}`]];
  blocks.push({ t: "h3", text: tt("Baholash mezoni:") }, { t: "table", widths: [0.3, 0.7], rows: [[tt("Baho"), tt("Ball")], ...sc] });
  return buildDocx({ title: d.title, blocks, watermark, theme: pickTheme(d.title, 4) });
}


// ---------------- Kesiladigan rasmli kartochkalar (tarqatma) ----------------
export async function makeKartochka(env, { topic, lang, parts, key, wiki }) {
  const prompt = `Sen tajribali metodistsan. ${parts.length ? "Yuqoridagi MANBA(lar) asosida" : `"${topic}" mavzusi bo'yicha`} darsda kesib o'quvchilarga tarqatiladigan RASMLI KARTOCHKALAR to'plamini tuz.${parts.length && topic ? ` Mavzu/izoh: "${topic}".` : ""}
${langRule(lang)}
${srcRule(parts.length > 0)}
Kartochkalar mavzuga aniq mos, qisqa va o'quvchiga tushunarli bo'lsin (karta kichik — matn ixcham).
- "fact_cards" — 6 ta MA'LUMOT KARTASI: mavzudagi eng muhim shaxs, obida, joy, voqea, buyum yoki tushunchalar. {name — 1-4 so'z, text — 15-28 so'z (asosiy fakt va sana), image_query — inglizcha Wikipedia maqolasining ANIQ nomi yoki null, image_prompt — inglizcha rasm tavsifi (15-30 so'z, educational illustration, no text)}.
- "task_cards" — 4 ta GURUH TOPSHIRIG'I kartasi: {title — "1-guruh" kabi, name — guruh nomi (1-2 so'z, mavzuga mos, masalan "Tarixchilar"), task — aniq topshiriq 15-30 so'z, time — "5 daqiqa"}.
- "question_cards" — 8 ta SAVOL KARTASI (o'quvchi tortib olib javob beradi): {q — savol, answer — qisqa javob}.
- "pairs" — 6 ta JUFT KARTA (moslashtirish o'yini uchun): {a — atama/shaxs/sana (1-4 so'z), b — unga mos ta'rif/voqea (5-14 so'z)}.
Faqat JSON qaytar:
{"title":"...","subject":"...","fact_cards":[{"name":"...","text":"...","image_query":"...","image_prompt":"..."}],"task_cards":[{"title":"...","name":"...","task":"...","time":"..."}],"question_cards":[{"q":"...","answer":"..."}],"pairs":[{"a":"...","b":"..."}]}`;
  const d = await llmJson(env, { ...R(prompt, parts, wiki, lang), key, maxTokens: 12000 });
  if (!d?.fact_cards?.length && !d?.question_cards?.length) throw new Error("Kartochkalar tuzilmadi");
  return d;
}

// Kartochka dizaynlari: har birida o'z ranglar to'plami (har bir karta — alohida rang)
export const CARD_DESIGNS = [
  { name: "Rang-barang", icon: "🌈", cols: ["E53935", "FB8C00", "43A047", "1E88E5", "8E24AA", "00897B", "F4511E", "3949AB"], tint: 0.88, theme: { main: "263238", accent: "FFB300", soft: "FFF8E1", line: "B0BEC5" } },
  { name: "Tarixiy", icon: "🏛", cols: ["7B2D26", "8B5E3C", "A87B1E", "5D4037", "6B4226", "8E3B2F"], tint: 0.9, theme: { main: "5D2E1A", accent: "D4A373", soft: "FBF4EC", line: "C9A98F" } },
  { name: "Pastel", icon: "🌸", cols: ["F06292", "4FC3F7", "81C784", "FFB74D", "BA68C8", "4DB6AC", "FF8A65", "7986CB"], tint: 0.86, theme: { main: "6A1B9A", accent: "F48FB1", soft: "FCE4EC", line: "CE93D8" } },
  { name: "Dengiz", icon: "🌊", cols: ["0D47A1", "00838F", "1565C0", "00695C", "283593", "0277BD"], tint: 0.9, theme: { main: "0B3954", accent: "4FC3F7", soft: "E3F2FD", line: "90CAF9" } },
  { name: "Tabiat", icon: "🌿", cols: ["2E7D32", "689F38", "F9A825", "00796B", "8D6E63", "558B2F"], tint: 0.88, theme: { main: "1B5E20", accent: "C0CA33", soft: "F1F8E9", line: "A5D6A7" } },
];
const designOf = (v, title) => {
  if (Number.isInteger(v) && CARD_DESIGNS[v]) return CARD_DESIGNS[v];
  let h = 7; for (const ch of String(title || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CARD_DESIGNS[h % CARD_DESIGNS.length];
};

export async function assembleKartochka(d, { lang = "uz", watermark = "", design } = {}) {
  const tt = TRL(lang), D = designOf(design, d.title), C = D.cols, col = i => C[i % C.length];
  const facts = (d.fact_cards || []).filter(x => x?.name).slice(0, 8), tasks = (d.task_cards || []).filter(x => x?.task).slice(0, 6);
  const qs = (d.question_cards || []).filter(x => x?.q).slice(0, 10), pairs = (d.pairs || []).filter(x => x?.a && x?.b).slice(0, 8);
  const cut = { t: "center", text: `✂ ${tt("Kartochkalarni punktir chiziq bo‘ylab qirqing")}`, sz: 20, color: "888888", after: 80 };
  const blocks = [
    ...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828" }] : []),
    { t: "banner", kicker: `${D.icon} ${tt("TARQATMA KARTOCHKALAR")}`, text: d.title, sub: [d.subject, `${facts.length + tasks.length + qs.length + pairs.length * 2} ${tt("ta karta")}`].filter(Boolean).join(" · ") },
  ];
  const section = (icon, title, hint, list, opt = {}) => {
    if (!list.length) return;
    if (blocks.length > 2) blocks.push({ t: "break" });
    blocks.push({ t: "h3", text: `${icon} ${title}` }, { t: "center", text: hint, sz: 22, after: 40 }, cut, { t: "cards", cols: 2, cards: list, tint: D.tint, ...opt });
  };
  section("🖼", tt("Ma’lumot kartochkalari"), tt("Har bir guruh yoki o‘quvchiga bittadan karta beriladi: o‘qib, sinfga gapirib beradi."),
    facts.map((x, i) => ({ color: col(i), band: `${i + 1}  ·  ${x.name}`, img: x._img, imgCm: 7.3, text: x.text, textSz: 24 })), { rowH: 4200, bandSz: 24 });
  section("👥", tt("Guruh topshiriqlari"), tt("Har bir guruhga bitta karta: topshiriqni belgilangan vaqtda bajaradi."),
    tasks.map((x, i) => ({ color: col(i + 2), band: `${x.title || `${i + 1}-guruh`}${x.name ? ` · «${x.name}»` : ""}`, big: ["🦁", "🦅", "🐺", "🐎", "🐬", "🦉"][i % 6], bigSz: 44, text: x.task, foot: x.time ? `⏱ ${x.time}` : "", textSz: 25, left: true })), { rowH: 2600 });
  section("❓", tt("Savol kartochkalari"), tt("Kartalarni teskari qilib qo‘ying: o‘quvchi bittasini tortib oladi va javob beradi."),
    qs.map((x, i) => ({ color: col(i + 1), big: `? ${i + 1}`, bigSz: 48, text: x.q, textSz: 26 })), { rowH: 2100 });
  if (pairs.length) {
    const ca = C[0], cb = C[Math.min(3, C.length - 1)];
    const L = pairs.map((x, i) => ({ color: ca, band: `A${i + 1}`, title: x.a, titleSz: 30 })), Rr = shuffle(pairs.map((x, i) => ({ color: cb, band: "B", text: x.b, textSz: 24, key: i })));
    const order = Rr.map(x => x.key);
    Rr.forEach((x, j) => { x.band = `B${j + 1}`; });
    section("🔗", tt("Juftlash o‘yini"), tt("A va B kartalarni aralashtirib tarqating: o‘quvchilar o‘z juftini topadi."), [...L, ...Rr], { rowH: 1500 });
    d._pairKey = pairs.map((_, i) => `A${i + 1} – B${order.indexOf(i) + 1}`).join("    ");
  }
  // o'qituvchi uchun
  blocks.push({ t: "break" }, { t: "banner", kicker: tt("O‘QITUVCHI UCHUN"), text: tt("Javoblar"), sub: d.title, sz: 30 });
  if (qs.length) blocks.push({ t: "h3", text: `❓ ${tt("Savol kartochkalari")}` }, { t: "table", widths: [0.12, 0.5, 0.38], rows: [["№", tt("Savol"), tt("Javob")], ...qs.map((x, i) => [String(i + 1), x.q, x.answer || ""])] });
  if (d._pairKey) blocks.push({ t: "h3", text: `🔗 ${tt("Juftlash o‘yini")}` }, { t: "left", text: d._pairKey });
  blocks.push({ t: "callout", title: `💡 ${tt("Qanday foydalanish")}`, items: [tt("A4 qog‘ozga rangli chop eting, istasangiz qalinroq qog‘ozga."), tt("Punktir chiziq bo‘ylab qirqib, konvertlarga solib qo‘ying."), tt("Kartochkalarni har yili qayta ishlatish mumkin.")] });
  return buildDocx({ title: d.title, blocks, watermark, theme: D.theme });
}
const TH_ACCENT = "C9A227";

// ---------------- Tayyor ishni tahrirlash ----------------
const EDIT_NAMES = { pres: "prezentatsiya", dars: "dars ishlanmasi", oyin: "sinf o'yini", test: "test", esse: "esse", konspekt: "konspekt", tarqatma: "tarqatma material", kurs: "kurs ishi", mustaqil: "mustaqil ish", referat: "referat" };
const MUST = { pres: "slides", dars: "bosqichlar", test: "questions", konspekt: "sections", esse: "body" };

export async function editData(env, kind, d, instruction, lang = "uz") {
  const name = EDIT_NAMES[kind] || "material";
  if (kind === "kurs" || kind === "mustaqil" || kind === "referat") {
    // Katta hujjat: faqat o'zgaradigan bo'limlar qayta yoziladi
    const sections = Object.entries(d.texts).map(([id, txt]) => `[${id}] (${txt.split(/\s+/).length} so'z): ${txt.slice(0, 400)}...`).join("\n");
    const prompt = `Sen tajribali muallifsan. Quyida tayyor ${name}ning rejasi (JSON) va bo'limlari (qisqacha) berilgan.
Foydalanuvchi iltimosi: "${instruction}"
${langRule(lang)}
Iltimosni bajar: faqat o'zgarishi kerak bo'lgan qismlarni qaytar. Bo'limni o'zgartirsang — uning TO'LIQ yangi matnini yoz (oldingi hajmdan kam bo'lmasin, markdownsiz, xatboshilar bo'sh qator bilan). Sarlavhalar, mavzu nomi yoki adabiyotlar o'zgarsa — "plan"ni to'liq qaytar, aks holda "plan": null.
Bo'lim kalitlari: intro — kirish, concl — xulosa, qolganlari — reja bo'limlari (s0, s1 ... yoki s0_1 — 1-bob 2-paragraf).

REJA:
${JSON.stringify(d.plan)}

BO'LIMLAR:
${sections}

Faqat JSON qaytar: {"plan": null, "texts": {"kalit": "yangi to'liq matn"}}${LANG_END(lang)}`;
    const r = await llmJson(env, { prompt, maxTokens: 16000 });
    const plan = r?.plan && typeof r.plan === "object" ? r.plan : d.plan;
    if (kind === "kurs" ? !plan.chapters?.length : !plan.items?.length) throw new Error("Tahrirlab bo'lmadi");
    const texts = { ...d.texts };
    for (const [key, val] of Object.entries(r?.texts || {})) if (typeof val === "string" && val.length > 100 && key in texts) texts[key] = cleanText(val);
    return { plan, texts };
  }
  const prompt = `Sen tajribali o'qituvchi va muharrirsan. Quyidagi JSON — tayyor ${name} ma'lumotlari.
Foydalanuvchi iltimosi: "${instruction}"
${langRule(lang)}
JSONni shu iltimos bo'yicha o'zgartir. Iltimosda aytilmagan qismlarni o'zgartirma. Tuzilma va maydon nomlari aynan bir xil qolsin (yangi element qo'shsang, boshqalari bilan bir xil ko'rinishda). Faktlar aniq bo'lsin.
Faqat to'liq yangilangan JSON qaytar.

JSON:
${JSON.stringify(kind === "test" ? { ...d, variants: undefined } : d)}${LANG_END(lang)}`;
  const nd = await llmJson(env, { prompt, maxTokens: 16000 });
  if (!nd || typeof nd !== "object" || Array.isArray(nd)) throw new Error("Tahrirlab bo'lmadi");
  const must = MUST[kind];
  if (must && !(Array.isArray(nd[must]) ? nd[must].length : nd[must])) throw new Error("Tahrirlab bo'lmadi, iltimosni boshqacharoq yozing");
  if (kind === "test") nd.questions = nd.questions.filter(q => q?.q && Array.isArray(q.options) && q.options.length >= 3).map(normQ);
  return nd;
}
