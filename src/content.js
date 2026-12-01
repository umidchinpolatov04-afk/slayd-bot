// AI uchun topshiriqlar (promptlar) va hujjatlarni yig'ish
import { llm, llmJson, cleanText } from "./ai.js";
import { buildDocx } from "./docx.js";
import { GAMES } from "./game.js";

export const LANGS = {
  uz:  { label: "O‘zbek", rule: "Til: faqat o'zbek tili, lotin yozuvi (o‘, g‘ harflarida ‘ belgisi; tutuq belgisi uchun ’)." },
  uzc: { label: "Ўзбек", rule: "Til: o'zbek tili, faqat KIRILL yozuvida (ў, қ, ғ, ҳ harflari bilan). Lotin harflarini ishlatma." },
  ru:  { label: "Русский", rule: "Язык: только русский." },
  en:  { label: "English", rule: "Language: English only." },
};
const langRule = l => (LANGS[l] || LANGS.uz).rule;

const srcRule = hasSrc => hasSrc
  ? "MUHIM: yuqoridagi MANBA(lar)dan foydalan. Faktlar, sanalar, ismlar va ta'riflarni manbadan ol, manbada yo'q faktni o'ylab topma. Manba boshqa tilda bo'lsa ham ko'rsatilgan tilda yoz."
  : "Faktlar aniq va ishonchli bo'lsin, sanalar va raqamlarni o'ylab topma.";

// ---------------- Prezentatsiya ----------------
export function presentationPrompt({ topic, count, hasSrc, lang, notes, quiz }) {
  const task = hasSrc
    ? `Yuqoridagi MANBA(lar) (darslik, qo'llanma yoki konspekt) asosida ${count} ta asosiy slayddan iborat chiroyli, ko'rgazmali o'quv prezentatsiyasi tuz.
${topic ? `O'qituvchining izohi / mavzu: "${topic}"` : "Mavzuni manbaning o'zidan aniqla."}
MUHIM: faktlar, sanalar, ismlar, raqamlar va ta'riflarni FAQAT manbadan ol. Manbada yo'q faktni qo'shma. Manba tartibiga va asosiy tushunchalariga amal qil.`
    : `"${topic}" mavzusida ${count} ta asosiy slayddan iborat chiroyli, ko'rgazmali o'quv prezentatsiyasi tuz.`;
  return `Sen tajribali o'qituvchi va dizaynersan. ${task}

${langRule(lang)}
Faktlar aniq va to'g'ri bo'lsin. Raqamlarni o'ylab topma: aniq bilmasang, "chart" ishlatma.

Har bir slayd uchun "layout" tanla va ularni ARALASHTIR (bir xil layout ketma-ket 2 martadan ortiq kelmasin):
- "image": rasm + 3-4 ta punkt. Kamida 3 ta slayd shu bo'lsin.
- "timeline": xronologiya, 3-6 ta voqea (year — qisqa yil/sana, text — 4-10 so'z). Tarixiy mavzuda albatta 1 ta bo'lsin.
- "process": jarayon bosqichlari, 3-5 ta qadam (name — 1-3 so'z, text — 8-16 so'z).
- "cause_effect": sabab → voqea → oqibat sxemasi (event — markaziy voqea 2-5 so'z, causes va effects — har biri 2-3 ta, 4-10 so'z).
- "structure": tuzilma/ierarxiya sxemasi (root — bosh bo'g'in, children — 2-5 ta {name, text}).
- "stats": 3-4 ta katta raqam/fakt kartochkasi (value — qisqa: "1370", "27 ta", "35 yil"; label — 2-6 so'z).
- "chart": ustunli diagramma, 3-7 ta element (value — faqat son). Faqat ishonchli sonli ma'lumot bo'lsa.
- "comparison": ikki ustunli taqqoslash (left/right, har birida title va 2-4 punkt).
- "quote": mashhur, haqiqiy iqtibos va muallifi.
Prezentatsiya ko'rgazmali bo'lsin: slaydlarning kamida yarmi grafik/sxemali bo'lsin — process, cause_effect, structure, timeline, stats, comparison dan kamida 4 xilini ishlat. Ishonchli sonli ma'lumot bo'lsa, "chart" (diagramma) ham qo'sh.
Oxirgi slayd "Xulosa" (layout "image").

Matn: punktlar mavzuni ANIQ TUSHUNTIRSIN — har bir punkt 1-2 gaplik to'liq izoh (12-25 so'z): nima, qachon, nima uchun muhim.

Rasm maydonlari ("image" va "quote" slaydlari hamda bosh sahifa uchun):
- "image_query": slaydda aniq shaxs, bino, shahar, jang yoki xarita bo'lsa — uning inglizcha Wikipedia maqolasi nomi ("Timur", "Registan", "Battle of Ankara"). Aniq obyekt bo'lmasa — null.
- "image_prompt": har doim inglizcha yoz: slayd mazmunini ko'rsatadigan rasm tavsifi (25-50 so'z), uslub: "detailed educational illustration, historically accurate clothing and architecture, cinematic lighting, no text, no letters".
${notes ? `
Ma'ruzachi matni: har bir slaydga "notes" maydoni qo'sh — o'qituvchi shu slaydni ko'rsatayotganda o'quvchilarga aytadigan jonli tushuntirish (4-7 gap, slayddagi punktlarni takrorlamay, ularni kengaytirib). Bosh sahifa uchun yuqori darajadagi "notes" — darsga kirish so'zi (3-4 gap).` : ""}
${quiz ? `
Test: "quiz" maydoniga mavzu bo'yicha 5 ta test savoli yoz: {"q": savol, "options": [4 ta variant], "answer": to'g'ri variant indeksi 0-3}. To'g'ri javoblar har xil o'rinlarda bo'lsin, variantlar qisqa (1-6 so'z).` : ""}

Faqat JSON qaytar:
{"title":"...","subtitle":"...","image_query":"...","image_prompt":"...",${notes ? '"notes":"...",' : ""}
 "slides":[
  {"layout":"image","title":"...","bullets":["..."],"image_query":"... yoki null","image_prompt":"..."${notes ? ',"notes":"..."' : ""}},
  {"layout":"process","title":"...","steps":[{"name":"...","text":"..."}]},
  {"layout":"cause_effect","title":"...","causes":["..."],"event":"...","effects":["..."]},
  {"layout":"structure","title":"...","root":"...","children":[{"name":"...","text":"..."}]},
  {"layout":"timeline","title":"...","events":[{"year":"...","text":"..."}]},
  {"layout":"stats","title":"...","stats":[{"value":"...","label":"..."}]},
  {"layout":"chart","title":"...","unit":"...","items":[{"label":"...","value":0}]},
  {"layout":"comparison","title":"...","left":{"title":"...","bullets":["..."]},"right":{"title":"...","bullets":["..."]}},
  {"layout":"quote","title":"...","quote":"...","author":"...","image_query":"...","image_prompt":"..."}
 ]${quiz ? ',\n "quiz":[{"q":"...","options":["...","...","...","..."],"answer":0}]' : ""}}`;
}

export async function makePresentationData(env, { topic, count, lang, notes, quiz, parts, key }) {
  const data = await llmJson(env, { prompt: presentationPrompt({ topic, count, hasSrc: parts.length > 0, lang, notes, quiz }), parts, key, maxTokens: 16000 });
  if (!data?.slides?.length) throw new Error("AI bo'sh javob qaytardi");
  return data;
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
  kurs: { std: { ch: 2, sec: 2, words: 1100, label: "≈25 bet" }, big: { ch: 2, sec: 3, words: 1150, label: "≈35 bet" } },
  mustaqil: { std: { items: 3, words: 650, label: "≈10 bet" }, big: { items: 4, words: 750, label: "≈15 bet" } },
  referat: { std: { items: 3, words: 650, label: "≈10 bet" }, big: { items: 4, words: 800, label: "≈15 bet" } },
};

export async function makePlan(env, { kind, topic, lang, size, parts, key }) {
  const sz = DOC_SIZES[kind][size] || DOC_SIZES[kind].std;
  const prompt = kind === "kurs"
    ? `Sen tajribali ilmiy rahbarsan. "${topic}" mavzusida talabalar uchun KURS ISHI rejasini tuz.
${langRule(lang)}
${srcRule(parts.length > 0)}
Tuzilma: ${sz.ch} ta bob, har bir bobda ${sz.sec} ta paragraf (1.1, 1.2 ...). Birinchi bob — nazariy asoslar, ikkinchi bob — tahlil va amaliy jihatlar.
"subject" — mavzu qaysi fanga tegishli (qisqa).
"literature" — 10-14 ta adabiyot: mavzuga oid haqiqatda mavjud bo'lgan qonunlar, rasmiy hujjatlar, darsliklar, monografiyalar va ishonchli internet saytlari. Muallif, nomi, shahar, nashriyot, yil formatida. Mavjudligiga ishonching komil bo'lmagan kitobni yozma.
Faqat JSON qaytar:
{"title":"aniq mavzu nomi","subject":"...","chapters":[{"title":"bob nomi","sections":[{"title":"paragraf nomi","focus":"bu paragrafda nima yoritiladi, 1 gap"}]}],"literature":["..."]}`
    : `Sen tajribali o'qituvchisan. "${topic}" mavzusida talaba ${kind === "referat" ? "REFERATi" : "MUSTAQIL ISHi"} rejasini tuz.
${langRule(lang)}
${srcRule(parts.length > 0)}
Reja: ${sz.items} ta asosiy savol (bo'lim), mantiqiy ketma-ketlikda.
"subject" — mavzu qaysi fanga tegishli (qisqa).
"literature" — 6-10 ta adabiyot: haqiqatda mavjud qonunlar, darsliklar, kitoblar va ishonchli saytlar. Ishonching komil bo'lmaganini yozma.
Faqat JSON qaytar:
{"title":"aniq mavzu nomi","subject":"...","items":[{"title":"bo'lim nomi","focus":"nima yoritiladi, 1 gap"}],"literature":["..."]}`;
  const plan = await llmJson(env, { prompt, parts, key, maxTokens: 4096 });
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

export async function writeSection(env, { kind, plan, job, topic, lang, size, parts, key }) {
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
  const txt = await llm(env, { prompt, json: false, parts, key, maxTokens: 8192 });
  const clean = cleanText(txt);
  if (clean.length < 200) throw new Error("AI juda qisqa matn qaytardi");
  return clean;
}

export async function assembleDoc({ kind, plan, texts, info, lang, watermark = "" }) {
  const t = LN(lang);
  const blocks = [...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828", sz: 28 }] : []), ...titlePage(kind, info, plan.title, plan.subject, lang)];
  const lit = (plan.literature || []).filter(Boolean);
  if (kind === "kurs") {
    blocks.push({ t: "h1", text: t.contents });
    const toc = [t.intro];
    plan.chapters.forEach((c, ci) => { toc.push(`${roman(ci)} ${t.chapter}. ${c.title}`); (c.sections || []).forEach((s, si) => toc.push(`   ${ci + 1}.${si + 1}. ${s.title}`)); });
    toc.push(t.concl, t.lit);
    toc.forEach(x => blocks.push({ t: "left", text: x }));
    blocks.push({ t: "h1", text: t.intro }, { t: "text", text: texts.intro });
    plan.chapters.forEach((c, ci) => {
      blocks.push({ t: "h1", text: `${roman(ci)} ${t.chapter}. ${c.title}` });
      (c.sections || []).forEach((s, si) => {
        blocks.push({ t: "h2", text: `${ci + 1}.${si + 1}. ${s.title}` }, { t: "text", text: texts[`s${ci}_${si}`] || "" });
      });
    });
  } else {
    blocks.push({ t: "h1", text: t.plan });
    blocks.push({ t: "list", numbered: true, items: plan.items.map(i => i.title) });
    blocks.push({ t: "h1", text: t.intro, newPage: false }, { t: "text", text: texts.intro });
    plan.items.forEach((it, i) => blocks.push({ t: "h1", text: `${i + 1}. ${it.title}`, newPage: false }, { t: "text", text: texts[`s${i}`] || "" }));
  }
  blocks.push({ t: "h1", text: t.concl, newPage: kind === "kurs" }, { t: "text", text: texts.concl });
  if (lit.length) blocks.push({ t: "h1", text: t.lit, newPage: kind === "kurs" }, { t: "list", numbered: true, items: lit });
  return buildDocx({ title: plan.title, blocks, watermark });
}

// ---------------- Dars ishlanmasi ----------------
export async function makeLessonPlan(env, { topic, lang, minutes, parts, key, info = {} }) {
  const prompt = `Sen tajribali metodist o'qituvchisan. "${topic}" mavzusida ${minutes} daqiqalik dars uchun to'liq DARS ISHLANMASI tuz.
${langRule(lang)}
${srcRule(parts.length > 0)}
Zamonaviy interfaol metodlardan foydalan (aqliy hujum, klaster, "Insert", guruhlarda ishlash, venn diagrammasi va h.k.). Dars bosqichlari vaqtlari jami ${minutes} daqiqaga teng bo'lsin.
"yangi_mavzu" — o'qituvchi tushuntiradigan yangi mavzu bayoni, 5-8 xatboshi, aniq faktlar bilan (xatboshilarni \\n\\n bilan ajrat).
Faqat JSON qaytar:
{"fan":"...","sinf":"... (aniqlab bo'lmasa bo'sh)","mavzu":"...","dars_turi":"...",
 "maqsadlar":{"talimiy":"...","tarbiyaviy":"...","rivojlantiruvchi":"..."},
 "kutilayotgan_natijalar":["..."],
 "metodlar":["..."],"jihozlar":["..."],"tayanch_tushunchalar":["..."],
 "bosqichlar":[{"nomi":"Tashkiliy qism","vaqt":"2 daqiqa","oqituvchi":"o'qituvchi faoliyati","oquvchi":"o'quvchi faoliyati"}],
 "yangi_mavzu":"...",
 "mustahkamlash":["savol yoki topshiriq"],
 "uyga_vazifa":"...","baholash":"..."}`;
  const d = await llmJson(env, { prompt, parts, key, maxTokens: 12000 });
  if (!d?.bosqichlar?.length) throw new Error("Dars ishlanmasi tuzilmadi");
  return d;
}

const LP = {
  uz: { title: "DARS ISHLANMASI", fan: "Fan", sinf: "Sinf / guruh", mavzu: "Mavzu", turi: "Dars turi", vaqt: "Dars vaqti", metod: "Dars metodlari", jihoz: "Dars jihozlari", tayanch: "Tayanch tushunchalar", maqsad: "Darsning maqsadlari", t1: "Ta’limiy", t2: "Tarbiyaviy", t3: "Rivojlantiruvchi", natija: "Kutilayotgan natijalar", borishi: "DARSNING BORISHI", cols: ["Bosqich", "Vaqt", "O‘qituvchi faoliyati", "O‘quvchi faoliyati"], yangi: "Yangi mavzu bayoni", must: "Mustahkamlash uchun savol va topshiriqlar", uy: "Uyga vazifa", baho: "Baholash", ogit: "O‘qituvchi", min: "daqiqa" },
  uzc: { title: "ДАРС ИШЛАНМАСИ", fan: "Фан", sinf: "Синф / гуруҳ", mavzu: "Мавзу", turi: "Дарс тури", vaqt: "Дарс вақти", metod: "Дарс методлари", jihoz: "Дарс жиҳозлари", tayanch: "Таянч тушунчалар", maqsad: "Дарснинг мақсадлари", t1: "Таълимий", t2: "Тарбиявий", t3: "Ривожлантирувчи", natija: "Кутилаётган натижалар", borishi: "ДАРСНИНГ БОРИШИ", cols: ["Босқич", "Вақт", "Ўқитувчи фаолияти", "Ўқувчи фаолияти"], yangi: "Янги мавзу баёни", must: "Мустаҳкамлаш учун савол ва топшириқлар", uy: "Уйга вазифа", baho: "Баҳолаш", ogit: "Ўқитувчи", min: "дақиқа" },
  ru: { title: "ПЛАН-КОНСПЕКТ УРОКА", fan: "Предмет", sinf: "Класс / группа", mavzu: "Тема", turi: "Тип урока", vaqt: "Время", metod: "Методы", jihoz: "Оборудование", tayanch: "Ключевые понятия", maqsad: "Цели урока", t1: "Образовательная", t2: "Воспитательная", t3: "Развивающая", natija: "Ожидаемые результаты", borishi: "ХОД УРОКА", cols: ["Этап", "Время", "Деятельность учителя", "Деятельность учащихся"], yangi: "Изложение нового материала", must: "Вопросы и задания для закрепления", uy: "Домашнее задание", baho: "Оценивание", ogit: "Учитель", min: "минут" },
  en: { title: "LESSON PLAN", fan: "Subject", sinf: "Grade / group", mavzu: "Topic", turi: "Lesson type", vaqt: "Duration", metod: "Methods", jihoz: "Materials", tayanch: "Key concepts", maqsad: "Lesson objectives", t1: "Educational", t2: "Upbringing", t3: "Developmental", natija: "Expected outcomes", borishi: "LESSON PROCEDURE", cols: ["Stage", "Time", "Teacher activity", "Student activity"], yangi: "New material", must: "Consolidation questions and tasks", uy: "Homework", baho: "Assessment", ogit: "Teacher", min: "minutes" },
};

export async function assembleLessonPlan(d, { lang, minutes, info = {}, watermark = "" }) {
  const t = LP[lang] || LP.uz;
  const join = a => (Array.isArray(a) ? a : [a]).filter(Boolean).join(", ");
  const blocks = [
    ...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828", sz: 28 }] : []),
    { t: "center", text: t.title, b: true, sz: 32, after: 200 },
    { t: "table", header: false, widths: [0.32, 0.68], rows: [
      [t.fan, d.fan || info.subject || ""], [t.sinf, d.sinf || ""], [t.mavzu, d.mavzu || ""],
      [t.turi, d.dars_turi || ""], [t.vaqt, `${minutes} ${t.min}`], [t.metod, join(d.metodlar)], [t.jihoz, join(d.jihozlar)],
      [t.tayanch, join(d.tayanch_tushunchalar)], ...(info.name ? [[t.ogit, info.name]] : []),
    ] },
    { t: "h3", text: `${t.maqsad}:` },
    { t: "text", text: `**${t.t1}:** ${d.maqsadlar?.talimiy || ""}\n**${t.t2}:** ${d.maqsadlar?.tarbiyaviy || ""}\n**${t.t3}:** ${d.maqsadlar?.rivojlantiruvchi || ""}` },
  ];
  if (d.kutilayotgan_natijalar?.length) blocks.push({ t: "h3", text: `${t.natija}:` }, { t: "list", items: d.kutilayotgan_natijalar });
  blocks.push({ t: "center", text: t.borishi, b: true, before: 240, after: 120 });
  blocks.push({ t: "table", widths: [0.2, 0.12, 0.38, 0.3], rows: [t.cols, ...d.bosqichlar.map(b => [b.nomi || "", b.vaqt || "", b.oqituvchi || "", b.oquvchi || ""])] });
  if (d.yangi_mavzu) blocks.push({ t: "h3", text: `${t.yangi}:` }, { t: "text", text: d.yangi_mavzu });
  if (d.mustahkamlash?.length) blocks.push({ t: "h3", text: `${t.must}:` }, { t: "list", numbered: true, items: d.mustahkamlash });
  if (d.uyga_vazifa) blocks.push({ t: "h3", text: `${t.uy}:` }, { t: "text", text: d.uyga_vazifa });
  if (d.baholash) blocks.push({ t: "h3", text: `${t.baho}:` }, { t: "text", text: d.baholash });
  return buildDocx({ title: d.mavzu || "Dars ishlanmasi", blocks, watermark });
}

// ---------------- Sinf o'yinlari ----------------
export async function makeGameData(env, { game = "kim", topic, lang, parts, key }) {
  const g = GAMES[game] || GAMES.kim;
  const prompt = `Sen tajribali o'qituvchi va metodistsan. ${parts.length ? "Yuqoridagi MANBA(lar) asosida" : `"${topic}" mavzusida`} sinfda o'ynaladigan «${g.label}» o'yini uchun material tuz.${parts.length && topic ? ` Mavzu/izoh: "${topic}".` : ""}
${langRule(lang)}
${srcRule(parts.length > 0)}
Savollar takrorlanmasin, mavzuning turli jihatlarini qamrasin, faqat aniq va ishonchli faktlar bo'lsin.
"title" — o'yin mavzusi (qisqa), "subtitle" — mavzuning to'liq nomi va davri.
${g.schema}
Faqat JSON qaytar.`;
  const d = await llmJson(env, { prompt, parts, key, maxTokens: 16000 });
  g.check(d); // yetarli material borligini tekshirish (bo'lmasa — qayta urinish)
  return d;
}

// ---------------- Test to'plami ----------------
const LET = ["A", "B", "C", "D"];
export async function makeTest(env, { topic, lang, count = 20, parts, key }) {
  const prompt = `Sen tajribali o'qituvchi va test tuzuvchisan. ${parts.length ? "Yuqoridagi MANBA(lar) asosida" : `"${topic}" mavzusi bo'yicha`} ${count} ta test savolini tuz (milliy sertifikat va DTM uslubida).${parts.length && topic ? ` Mavzu/izoh: "${topic}".` : ""}
${langRule(lang)}
${srcRule(parts.length > 0)}
Savollar oson, o'rta va qiyin darajada aralash bo'lsin (taxminan 30% / 45% / 25%), takrorlanmasin, mavzuning turli jihatlarini qamrasin. Har bir savolda 4 ta variant, faqat bittasi to'g'ri; noto'g'ri variantlar ishonarli bo'lsin. To'g'ri javob o'rni (0-3) savollar bo'yicha teng taqsimlansin.
"subject" — fan nomi (qisqa).
Faqat JSON qaytar:
{"title":"...","subject":"...","questions":[{"q":"...","options":["...","...","...","..."],"answer":0}]}`;
  const d = await llmJson(env, { prompt, parts, key, maxTokens: 16000 });
  d.questions = (d.questions || []).filter(q => q?.q && Array.isArray(q.options) && q.options.length >= 3).slice(0, count);
  if (d.questions.length < Math.min(5, count)) throw new Error("Test savollari tuzilmadi");
  return d;
}

export async function assembleTest(d, { lang, info = {}, watermark = "" }) {
  const rows = [];
  const qs = d.questions;
  const blocks = [
    ...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828" }] : []),
    { t: "center", text: d.title, b: true, sz: 30, caps: true },
    ...(d.subject || info.subject ? [{ t: "center", text: `${info.subject || d.subject} · ${qs.length} ta savol`, sz: 24 }] : []),
    { t: "space" },
    { t: "left", text: "F.I.Sh: ______________________________   Sinf/guruh: __________   Sana: __________", sz: 24 },
    { t: "left", text: "Ko‘rsatma: har bir savolga bitta to‘g‘ri javobni belgilang.", sz: 24, b: true },
    { t: "space" },
  ];
  qs.forEach((q, i) => {
    blocks.push({ t: "q", text: `${i + 1}. ${q.q}` });
    blocks.push({ t: "opts", text: q.options.slice(0, 4).map((o, k) => `${LET[k]}) ${o}`).join("\n") });
  });
  blocks.push({ t: "break" }, { t: "center", text: "JAVOBLAR KALITI", b: true, sz: 28, after: 120 });
  for (let i = 0; i < qs.length; i += 10) {
    const slice = qs.slice(i, i + 10);
    rows.push(slice.map((_, k) => String(i + k + 1)), slice.map(q => LET[Math.max(0, Math.min(3, Number(q.answer) || 0))]));
  }
  for (let i = 0; i < rows.length; i += 2) blocks.push({ t: "table", header: true, rows: [rows[i], rows[i + 1]] });
  return buildDocx({ title: d.title, blocks, watermark });
}

// ---------------- Esse ----------------
export const ESSE_SIZES = { s: { words: 400, label: "≈1–2 bet" }, m: { words: 750, label: "≈3 bet" }, l: { words: 1100, label: "≈4–5 bet" } };
export async function makeEsse(env, { topic, lang, size = "m", parts, key }) {
  const sz = ESSE_SIZES[size] || ESSE_SIZES.m;
  const prompt = `Sen mohir muallifsan. "${topic}" mavzusida ESSE yoz.
${langRule(lang)}
${srcRule(parts.length > 0)}
Tuzilishi: qiziqarli kirish (muammo yoki savol qo'yiladi), 2-4 ta asosiy fikr — har biri dalil va misol bilan, shaxsiy munosabat, xulosa. Uslub: jonli, fikrli, mantiqiy bog'langan xatboshilar. Sarlavha va markdown belgilari yozma.
Hajmi: taxminan ${sz.words} so'z. Birinchi qatorda faqat esse sarlavhasini yoz, keyin bo'sh qator va matn.`;
  const txt = cleanText(await llm(env, { prompt, json: false, parts, key, maxTokens: 8192 }));
  const [first, ...rest] = txt.split(/\n\s*\n/);
  const title = first.length < 120 && rest.length ? first.replace(/^[«"]|[»"]$/g, "") : topic;
  const body = first.length < 120 && rest.length ? rest.join("\n\n") : txt;
  if (body.length < 300) throw new Error("AI juda qisqa matn qaytardi");
  return { title, body };
}
export async function assembleEsse(d, { info = {}, watermark = "" }) {
  return buildDocx({ title: d.title, watermark, blocks: [
    ...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828" }] : []),
    { t: "center", text: d.title, b: true, sz: 30, after: 120 },
    ...(info.name ? [{ t: "right", text: `${info.name}${info.group ? `, ${info.group}-guruh` : ""}`, sz: 24 }] : []),
    { t: "space" },
    { t: "text", text: d.body },
  ] });
}

// ---------------- Konspekt ----------------
export async function makeKonspekt(env, { topic, lang, parts, key }) {
  const prompt = `Sen tajribali o'qituvchisan. ${parts.length ? "Yuqoridagi MANBA(lar) asosida" : `"${topic}" mavzusi bo'yicha`} o'quvchilar uchun aniq va lo'nda KONSPEKT tuz.${parts.length && topic ? ` Mavzu/izoh: "${topic}".` : ""}
${langRule(lang)}
${srcRule(parts.length > 0)}
"sections" — 4-6 ta bo'lim, har birida 3-6 ta qisqa, lekin mazmunli punkt (8-20 so'z). "dates" — 4-10 ta muhim sana va voqea (sanasi yo'q mavzuda bo'sh ro'yxat). "terms" — 5-10 ta asosiy tushuncha va qisqa ta'rifi. "summary" — 3-4 gaplik xulosa. "questions" — 5 ta takrorlash savoli.
Faqat JSON qaytar:
{"title":"...","subject":"...","sections":[{"heading":"...","points":["..."]}],"dates":[{"date":"...","event":"..."}],"terms":[{"term":"...","def":"..."}],"summary":"...","questions":["..."]}`;
  const d = await llmJson(env, { prompt, parts, key, maxTokens: 12000 });
  if (!d?.sections?.length) throw new Error("Konspekt tuzilmadi");
  return d;
}
export async function assembleKonspekt(d, { watermark = "" }) {
  const blocks = [
    ...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828" }] : []),
    { t: "center", text: "KONSPEKT", b: true, sz: 24 },
    { t: "center", text: d.title, b: true, sz: 30, after: 120 },
    ...(d.subject ? [{ t: "center", text: d.subject, sz: 24 }] : []),
    { t: "h3", text: "Reja:" },
    { t: "list", numbered: true, items: d.sections.map(s => s.heading) },
  ];
  d.sections.forEach((s, i) => blocks.push({ t: "h3", text: `${i + 1}. ${s.heading}` }, { t: "list", items: s.points || [] }));
  if (d.dates?.length) blocks.push({ t: "h3", text: "Muhim sanalar:" }, { t: "table", widths: [0.22, 0.78], rows: [["Sana", "Voqea"], ...d.dates.map(x => [x.date || "", x.event || ""])] });
  if (d.terms?.length) blocks.push({ t: "h3", text: "Asosiy tushunchalar:" }, { t: "table", widths: [0.3, 0.7], rows: [["Tushuncha", "Ta’rifi"], ...d.terms.map(x => [x.term || "", x.def || ""])] });
  if (d.summary) blocks.push({ t: "h3", text: "Xulosa:" }, { t: "text", text: d.summary });
  if (d.questions?.length) blocks.push({ t: "h3", text: "Takrorlash uchun savollar:" }, { t: "list", numbered: true, items: d.questions });
  return buildDocx({ title: d.title, blocks, watermark });
}

// ---------------- Tarqatma material (ish varag'i) ----------------
export async function makeTarqatma(env, { topic, lang, parts, key }) {
  const prompt = `Sen tajribali metodistsan. ${parts.length ? "Yuqoridagi MANBA(lar) asosida" : `"${topic}" mavzusi bo'yicha`} o'quvchilar uchun TARQATMA MATERIAL (ish varag'i) tuz.${parts.length && topic ? ` Mavzu/izoh: "${topic}".` : ""}
${langRule(lang)}
${srcRule(parts.length > 0)}
Topshiriqlar:
- "blanks" — 6 ta gap, har birida muhim so'z o'rniga "______" (faqat bitta bo'sh joy); "answer" — tushirib qoldirilgan so'z.
- "match" — 5 ta juftlik: "a" (shaxs/sana/atama) va "b" (unga mos voqea/ta'rif).
- "truefalse" — 6 ta tasdiq, taxminan yarmi noto'g'ri; "t" — true/false.
- "questions" — 4 ta ochiq savol (fikrlashga undovchi) va "answer" — qisqa namunaviy javob.
Faqat JSON qaytar:
{"title":"...","blanks":[{"text":"...","answer":"..."}],"match":[{"a":"...","b":"..."}],"truefalse":[{"s":"...","t":true}],"questions":[{"q":"...","answer":"..."}]}`;
  const d = await llmJson(env, { prompt, parts, key, maxTokens: 10000 });
  if (!d?.blanks?.length && !d?.match?.length) throw new Error("Tarqatma material tuzilmadi");
  return d;
}
export async function assembleTarqatma(d, { watermark = "" }) {
  const blanks = (d.blanks || []).filter(x => x?.text), match = (d.match || []).filter(x => x?.a && x?.b);
  const tf = (d.truefalse || []).filter(x => x?.s), qs = (d.questions || []).filter(x => x?.q);
  const L = ["A", "B", "C", "D", "E", "F", "G", "H"];
  const order = match.map((_, i) => i).sort(() => Math.random() - 0.5);
  const blocks = [
    ...(watermark ? [{ t: "center", text: `— ${watermark} —`, b: true, color: "C62828" }] : []),
    { t: "center", text: "ISH VARAG‘I", b: true, sz: 24 },
    { t: "center", text: d.title, b: true, sz: 30, after: 120 },
    { t: "left", text: "F.I.Sh: ______________________________   Sinf: ________   Sana: __________", sz: 24 },
  ];
  let n = 0;
  if (blanks.length) blocks.push({ t: "h3", text: `${++n}-topshiriq. Bo‘sh joylarni to‘ldiring.` }, { t: "list", numbered: true, items: blanks.map(x => x.text) });
  if (match.length) blocks.push({ t: "h3", text: `${++n}-topshiriq. Moslashtiring (raqam yoniga harfni yozing).` },
    { t: "table", header: false, widths: [0.07, 0.4, 0.07, 0.46], rows: match.map((m, i) => [String(i + 1), m.a, L[i], match[order[i]].b]) },
    { t: "left", text: match.map((_, i) => `${i + 1} – ___`).join("    ") });
  if (tf.length) blocks.push({ t: "h3", text: `${++n}-topshiriq. To‘g‘ri bo‘lsa «T», noto‘g‘ri bo‘lsa «N» deb yozing.` },
    { t: "table", widths: [0.08, 0.8, 0.12], rows: [["№", "Tasdiq", "T / N"], ...tf.map((x, i) => [String(i + 1), x.s, ""])] });
  if (qs.length) { blocks.push({ t: "h3", text: `${++n}-topshiriq. Savollarga javob bering.` }); qs.forEach((x, i) => blocks.push({ t: "left", text: `${i + 1}. ${x.q}` }, { t: "left", text: "____________________________________________________________" }, { t: "left", text: "____________________________________________________________" })); }
  // javoblar
  blocks.push({ t: "break" }, { t: "center", text: "O‘QITUVCHI UCHUN JAVOBLAR", b: true, sz: 28, after: 120 });
  n = 0;
  if (blanks.length) blocks.push({ t: "h3", text: `${++n}-topshiriq:` }, { t: "list", numbered: true, items: blanks.map(x => x.answer || "") });
  if (match.length) { const inv = {}; order.forEach((o, i) => { inv[o] = L[i]; }); blocks.push({ t: "h3", text: `${++n}-topshiriq:` }, { t: "left", text: match.map((_, i) => `${i + 1} – ${inv[i]}`).join("    ") }); }
  if (tf.length) blocks.push({ t: "h3", text: `${++n}-topshiriq:` }, { t: "left", text: tf.map((x, i) => `${i + 1} – ${x.t === true || x.t === "true" ? "T" : "N"}`).join("    ") });
  if (qs.length) blocks.push({ t: "h3", text: `${++n}-topshiriq (namunaviy javoblar):` }, { t: "list", numbered: true, items: qs.map(x => x.answer || "") });
  return buildDocx({ title: d.title, blocks, watermark });
}
