// Har bir xizmat uchun NAMUNA: tayyor fayl + nima qilish va nimalarga e'tibor berish haqida yo'riqnoma.
// Namunalar AI'siz, oldindan yozilgan matndan yasaladi (kredit sarflanmaydi).
// Birinchi marta yasalgan fayl Telegram'da saqlanadi va keyingi safar darhol qayta yuboriladi.
import { tg, sendFile, PPTX_MIME, DOCX_MIME } from "./tg.js";
import { attachImages, buildPptx } from "./pptx.js";
import { assembleDoc, assembleLessonPlan } from "./content.js";
import { buildGameHtml } from "./game.js";

const MARK = "NAMUNA";
const VERSION = "v1"; // namuna matni o'zgarsa — raqamni oshiring

// ---------------- Yo'riqnomalar ----------------
export const GUIDES = {
  pres: `📊 PREZENTATSIYA — NAMUNA

Qanday yasaladi:
1️⃣ «📊 Prezentatsiya» ni bosing va mavzuni yozing.
   Yaxshi: «7-sinf. Amir Temur davlatining tashkil topishi»
   Yomon: «Temur» (juda umumiy)
2️⃣ Yoki darslik sahifalarini (PDF, Word, rasm — 3 tagacha) yuboring: faktlar aynan darslikdan olinadi.
3️⃣ Slaydlar sonini, dizaynni, tilni va test slaydini tanlang → «🚀 Yasash».
4️⃣ 1–2 daqiqada tayyor PowerPoint fayl keladi.

Nimalarga e'tibor bering:
• Sanalar, raqamlar va ismlarni darslik bilan solishtirib chiqing — AI ba'zan adashadi.
• Rasmlar AI tomonidan chizilgan yoki Wikipedia'dan olingan: tarixiy kiyim va binolar aniqligini tekshiring.
• Faylni PowerPoint, WPS Office yoki Google Slides'da ochib, istalgan matnni o'zgartirishingiz mumkin.
• Test slaydi va javoblar oxirida — darsni mustahkamlash uchun.

💳 Narxi: {cost} kredit`,

  dars: `📋 DARS ISHLANMASI — NAMUNA

Qanday yasaladi:
1️⃣ «📋 Dars ishlanmasi» ni bosing.
2️⃣ Mavzuni sinf va fan bilan yozing: «7-sinf, O'zbekiston tarixi. Amir Temur davlatining tashkil topishi»
3️⃣ Dars davomiyligini tanlang: 45 daqiqa (maktab) yoki 80 daqiqa (juftlik — kollej, texnikum, OTM).
4️⃣ «🧾 O'qituvchi, fan, sinf» tugmasi orqali ismingizni kiriting — u jadvalga yoziladi.
5️⃣ «🚀 Yasash» → Word fayl keladi.

Nimalarga e'tibor bering:
• Maqsadlar (ta'limiy, tarbiyaviy, rivojlantiruvchi) va bosqichlar vaqtini o'z darsingizga moslang.
• Metodlar ro'yxatidan sinfingizga mosini qoldiring.
• «Yangi mavzu bayoni» darslik bilan mos kelishini tekshiring.
• Muassasangizda maxsus shakl bo'lsa, ma'lumotlarni Word'da o'sha shaklga ko'chirish oson.

💳 Narxi: {cost} kredit`,

  mustaqil: `📝 MUSTAQIL ISH — NAMUNA

Qanday yasaladi:
1️⃣ «📝 Mustaqil ish» ni bosing va mavzuni aniq yozing (o'qituvchi bergan nom bilan).
2️⃣ Hajmni tanlang: ≈10 yoki ≈15 bet.
3️⃣ «🧾 Titul varaq ma'lumotlari» tugmasini bosib yozing: FIO, guruh, muassasa, o'qituvchi, shahar. Bir marta yozsangiz, bot eslab qoladi.
4️⃣ «🚀 Yasash» → 2–4 daqiqada Word fayl keladi: titul, reja, kirish, asosiy qism, xulosa, adabiyotlar.

Nimalarga e'tibor bering:
• ⚠️ Adabiyotlar ro'yxatini albatta tekshiring: AI ba'zan mavjud bo'lmagan kitobni yozib qo'yadi.
• Matnni o'qib chiqing va o'z fikrlaringiz, misollaringiz bilan to'ldiring — o'qituvchi savol berishi mumkin.
• Ish antiplagiat tizimida tekshirilsa, ba'zi gaplarni o'z so'zlaringiz bilan qayta yozing.
• Shrift va hoshiyalar standartga mos: Times New Roman 14, 1,5 interval.

💳 Narxi: {cost} kredit`,

  kurs: `📚 KURS ISHI — NAMUNA

Qanday yasaladi:
1️⃣ «📚 Kurs ishi» ni bosing va mavzuni rahbaringiz tasdiqlagan nom bilan yozing.
2️⃣ Hajmni tanlang: ≈25 bet (2 bob, 4 paragraf) yoki ≈35 bet (2 bob, 6 paragraf).
3️⃣ «🧾 Titul varaq ma'lumotlari»: FIO, guruh, muassasa, ilmiy rahbar, shahar.
4️⃣ Darslik yoki maqolalaringiz bo'lsa, faylini yuboring — ish ular asosida yoziladi.
5️⃣ «🚀 Yasash» → 4–6 daqiqada Word fayl keladi.

Ishda nimalar bor: titul varaq, mundarija, kirish (dolzarblik, maqsad, vazifalar, obyekt, predmet, metodlar), I va II bob paragraflari bilan, xulosa, adabiyotlar ro'yxati.

Nimalarga e'tibor bering:
• ⚠️ Adabiyotlar ro'yxatini kutubxona yoki internet orqali tekshiring.
• Mundarijaga sahifa raqamlarini Word'da qo'ying.
• Ilmiy rahbaringiz talablarini (bet soni, adabiyotlar soni, ilovalar) solishtiring.
• Himoyaga tayyorlanish uchun ishni to'liq o'qib chiqing va kirishdagi maqsad va vazifalarni yodlang.

💳 Narxi: {cost} kredit`,

  oyin: `🎮 SINF O'YINI «KIM A'LOCHI BO'LADI?» — NAMUNA

Qanday yasaladi:
1️⃣ «🎮 Sinf o'yini» ni bosing va mavzuni yozing yoki darslik paragrafini yuboring.
2️⃣ O'quvchilar sonini (5, 7, 10) tanlang → «🚀 Yasash».
3️⃣ HTML fayl keladi: uni telefon yoki kompyuterda Chrome brauzerida oching. Internet kerak emas.

O'yin qoidalari:
• Har bir o'quvchiga 10 ta savol: 3 ta oson (bilish), 4 ta o'rta (qo'llash), 3 ta qiyin (tahlil).
• Baholash zinapoyasi: 2 → 3 → 4 → 5. 5-savoldan keyin 3 baho, 8-savoldan keyin 4 baho 🔒 kafolatlanadi.
• 3 ta yordam: 50:50, sinfdoshlar yordami, ikkinchi imkoniyat.
• Har javobdan keyin metodik izoh chiqadi — butun sinf mavzuni takrorlaydi.
• Xohlasangiz, 30 soniyalik taymerni yoqing.

Nimalarga e'tibor bering:
• O'yinni proyektor yoki doskaga chiqarib o'tkazing — butun sinf qiziqib kuzatadi.
• O'yin oldidan bir-ikki savolni o'qib, to'g'riligini tekshirib qo'ying.
• Darslik paragrafidan yasasangiz, savollar aynan o'tilgan mavzu bo'yicha bo'ladi.

💳 Narxi: {cost} kredit`,
};

// ---------------- Namuna ma'lumotlari ----------------
const PRES = {
  title: "Amir Temur davlatining tashkil topishi",
  subtitle: "7-sinf · O'zbekiston tarixi · NAMUNA",
  image_query: "Timur", image_prompt: "Portrait of Amir Timur, 14th century Central Asian ruler, Registan Samarkand background, detailed educational illustration, historically accurate clothing, cinematic lighting, no text",
  slides: [
    { layout: "image", title: "Amir Temurning yoshligi", bullets: [
      "Amir Temur 1336-yil 9-aprelda Kesh (Shahrisabz) yaqinidagi Xo‘ja Ilg‘or qishlog‘ida tug‘ilgan.",
      "Otasi Muhammad Tarag‘ay barlos urug‘ining nufuzli beklaridan biri bo‘lgan.",
      "Yoshligidan chavandozlik, kamondan otish va harbiy ishni puxta egallagan.",
      "Mo‘g‘ul xonlari zulmiga qarshi kurashda tez orada xalq orasida tanilgan."],
      image_query: "Shahrisabz", image_prompt: "Medieval Central Asian town Kesh with green mountains, 14th century, detailed educational illustration, no text" },
    { layout: "timeline", title: "Muhim sanalar", events: [
      { year: "1336", text: "Keshda tug‘ildi" }, { year: "1370", text: "Balxdagi qurultoyda oliy hukmdor etib saylandi" },
      { year: "1395", text: "Terek bo‘yida To‘xtamishxon ustidan g‘alaba" }, { year: "1402", text: "Anqara jangida g‘alaba" },
      { year: "1405", text: "O‘trorda vafot etdi" }] },
    { layout: "cause_effect", title: "Markazlashgan davlat tuzilishi", causes: ["Mo‘g‘ul xonlarining o‘zaro urushlari", "Mahalliy beklarning tarqoqligi", "Xalqning tinchlik va barqarorlikka intilishi"],
      event: "1370-yil: Amir Temur davlati", effects: ["Movarounnahr yagona davlatga birlashdi", "Savdo va hunarmandchilik rivojlandi", "Samarqand poytaxtga aylandi"] },
    { layout: "structure", title: "Davlat boshqaruvi", root: "Amir Temur — oliy hukmdor", children: [
      { name: "Devon", text: "Davlat ishlarini yurituvchi oliy idora" }, { name: "Vazirlar", text: "Moliya, qo‘shin, mulk ishlari" },
      { name: "Qo‘shin", text: "O‘nlik, yuzlik, minglik, tuman tizimi" }, { name: "Viloyatlar", text: "Shahzodalar va beklar boshqaruvi" }] },
    { layout: "process", title: "Davlatni mustahkamlash bosqichlari", steps: [
      { name: "Birlashtirish", text: "Movarounnahrdagi tarqoq bekliklar yagona hokimiyatga bo‘ysundirildi" },
      { name: "Qonunchilik", text: "«Temur tuzuklari» asosida boshqaruv tartibi o‘rnatildi" },
      { name: "Chegaralar", text: "Oltin O‘rda va boshqa raqiblar ustidan g‘alabalar qozonildi" },
      { name: "Bunyodkorlik", text: "Samarqand va Shahrisabzda ulug‘vor binolar qurildi" }] },
    { layout: "stats", title: "Raqamlarda", stats: [{ value: "1370", label: "Hokimiyatga kelgan yil" }, { value: "35 yil", label: "Hukmronlik davri" }, { value: "27", label: "Tarkibiga kirgan mamlakatlar (an'anaviy hisob)" }] },
    { layout: "comparison", title: "Ichki va tashqi siyosat", left: { title: "Ichki siyosat", bullets: ["Markazlashgan boshqaruv", "Savdo yo‘llari xavfsizligi", "Shaharsozlik va obodonchilik"] },
      right: { title: "Tashqi siyosat", bullets: ["Oltin O‘rdaga qarshi kurash", "Yevropa davlatlari bilan elchilik aloqalari", "Usmoniylar bilan Anqara jangi"] } },
    { layout: "quote", title: "Amir Temur o‘gitlari", quote: "Kuch — adolatdadir.", author: "Amir Temur", image_query: "Gur-e-Amir", image_prompt: "Gur-e-Amir mausoleum in Samarkand at sunset, detailed educational illustration, no text" },
    { layout: "image", title: "Xulosa", bullets: [
      "Amir Temur tarqoq yerlarni birlashtirib, kuchli markazlashgan davlat barpo etdi.",
      "Uning davrida Samarqand jahonning eng go‘zal shaharlaridan biriga aylandi.",
      "Temuriylar davri ilm-fan va madaniyat yuksalishiga zamin yaratdi."],
      image_query: "Registan", image_prompt: "Registan square Samarkand, detailed educational illustration, no text" },
  ],
  quiz: [
    { q: "Amir Temur qaysi yili tug‘ilgan?", options: ["1336", "1370", "1395", "1405"], answer: 0 },
    { q: "Amir Temur qayerdagi qurultoyda oliy hukmdor etib saylangan?", options: ["Samarqand", "Buxoro", "Balx", "Kesh"], answer: 2 },
    { q: "Anqara jangi qaysi yili bo‘lgan?", options: ["1370", "1395", "1398", "1402"], answer: 3 },
    { q: "Amir Temur davlatining poytaxti qaysi shahar edi?", options: ["Buxoro", "Samarqand", "Xiva", "Termiz"], answer: 1 },
    { q: "Amir Temur qayerda vafot etgan?", options: ["Samarqandda", "Keshda", "O‘trorda", "Balxda"], answer: 2 },
  ],
};

const DARS = {
  fan: "O‘zbekiston tarixi", sinf: "7-sinf", mavzu: "Amir Temur davlatining tashkil topishi", dars_turi: "Yangi bilim beruvchi, aralash dars",
  maqsadlar: {
    talimiy: "O‘quvchilarga Amir Temur davlatining tashkil topishi, uning sabablari va boshqaruv tizimi haqida bilim berish.",
    tarbiyaviy: "O‘quvchilarda tariximizga hurmat, vatanparvarlik va ajdodlar merosidan faxrlanish tuyg‘usini tarbiyalash.",
    rivojlantiruvchi: "Tarixiy voqealarni tahlil qilish, sabab-oqibat bog‘lanishlarini aniqlash va xarita bilan ishlash ko‘nikmasini rivojlantirish.",
  },
  kutilayotgan_natijalar: ["Davlat tashkil topgan sana va sabablarini biladi", "Boshqaruv tizimini sxema shaklida tushuntira oladi", "Xaritada davlat hududini ko‘rsata oladi"],
  metodlar: ["Aqliy hujum", "Klaster", "Guruhlarda ishlash", "«Insert» jadvali"],
  jihozlar: ["Tarixiy xarita", "Proyektor va prezentatsiya", "Tarqatma materiallar", "Darslik"],
  tayanch_tushunchalar: ["Qurultoy", "Sohibqiron", "Devon", "Tuzuklar"],
  bosqichlar: [
    { nomi: "Tashkiliy qism", vaqt: "2 daqiqa", oqituvchi: "Salomlashadi, davomatni aniqlaydi, darsga tayyorgarlikni tekshiradi", oquvchi: "Darsga tayyorlanadi" },
    { nomi: "O‘tilgan mavzuni takrorlash", vaqt: "8 daqiqa", oqituvchi: "Aqliy hujum: «XIV asr o‘rtalarida Movarounnahrdagi siyosiy vaziyat qanday edi?»", oquvchi: "Savollarga javob beradi, fikr bildiradi" },
    { nomi: "Yangi mavzu bayoni", vaqt: "20 daqiqa", oqituvchi: "Prezentatsiya va xarita asosida yangi mavzuni tushuntiradi", oquvchi: "Tinglaydi, «Klaster» tuzadi, daftarga yozadi" },
    { nomi: "Mustahkamlash", vaqt: "10 daqiqa", oqituvchi: "Guruhlarga topshiriq beradi: boshqaruv tizimi sxemasini tuzish", oquvchi: "Guruhda ishlaydi, natijani taqdim etadi" },
    { nomi: "Baholash va uyga vazifa", vaqt: "5 daqiqa", oqituvchi: "Faol o‘quvchilarni baholaydi, uyga vazifa beradi", oquvchi: "Uyga vazifani yozib oladi" },
  ],
  yangi_mavzu: "XIV asrning o‘rtalarida Movarounnahr tarqoq bekliklarga bo‘linib ketgan edi. Mo‘g‘ul xonlarining o‘zaro kurashlari xalqning ahvolini og‘irlashtirgan, savdo va hunarmandchilik tanazzulga yuz tutgan edi.\n\nAna shunday sharoitda tarix maydoniga Amir Temur chiqdi. U 1336-yilda Kesh yaqinidagi Xo‘ja Ilg‘or qishlog‘ida tug‘ilgan. Yoshligidan harbiy ishni puxta egallagan Temur mo‘g‘ullarga qarshi kurashda tez orada mashhur bo‘ldi.\n\n1370-yilda Balxda o‘tkazilgan qurultoyda Amir Temur Movarounnahrning oliy hukmdori etib saylandi. Samarqand davlat poytaxtiga aylandi.\n\n(Namunada qisqartirilgan. Haqiqiy ishlanmada bu qism 5–8 xatboshidan iborat bo‘ladi.)",
  mustahkamlash: ["Amir Temur qachon va qayerda oliy hukmdor etib saylangan?", "Markazlashgan davlat tuzilishining sabablarini ayting.", "Davlat boshqaruvi tizimini sxema shaklida chizing."],
  uyga_vazifa: "Darslikdagi mavzuni o‘qish, Amir Temur davlati hududini kontur xaritaga tushirish.",
  baholash: "Darsda faol qatnashgan o‘quvchilar og‘zaki javoblari va guruh ishi natijasiga ko‘ra baholanadi.",
};

const NOTE = "(Namunada qisqartirilgan. Haqiqiy ishda bu bo‘lim bir necha betdan iborat bo‘ladi.)";

const MUSTAQIL = {
  plan: {
    title: "Buyuk ipak yo‘li va uning O‘rta Osiyo tarixidagi ahamiyati", subject: "Jahon tarixi",
    items: [{ title: "Buyuk ipak yo‘lining paydo bo‘lishi" }, { title: "O‘rta Osiyodagi savdo markazlari" }, { title: "Madaniy va ilmiy almashinuv" }],
    literature: [
      "O‘zbekiston tarixi. Darslik. – T.: O‘qituvchi.",
      "UNESCO. Silk Roads: the Routes Network of Chang'an-Tianshan Corridor. – whc.unesco.org",
      "(Namuna: haqiqiy ishda 6–10 ta adabiyot bo‘ladi — ularni albatta tekshiring.)",
    ],
  },
  texts: {
    intro: "Buyuk ipak yo‘li insoniyat tarixidagi eng muhim savdo va madaniy aloqa yo‘llaridan biridir. U Sharq va G‘arb xalqlarini ming yillar davomida bir-biri bilan bog‘lab turgan.\n\nUshbu mustaqil ishning maqsadi — Buyuk ipak yo‘lining paydo bo‘lishi, O‘rta Osiyodagi savdo markazlari va bu yo‘l orqali bo‘lgan madaniy almashinuvni yoritishdir.\n\n" + NOTE,
    s0: "Buyuk ipak yo‘li miloddan avvalgi II asrda Xitoy elchisi Chjan Szyanning G‘arbiy o‘lkalarga safaridan so‘ng faol shakllana boshladi. Yo‘l Xitoydan boshlanib, O‘rta Osiyo orqali Eron, Yaqin Sharq va O‘rta yer dengizi sohillarigacha cho‘zilgan.\n\n" + NOTE,
    s1: "O‘rta Osiyo Buyuk ipak yo‘lining markazida joylashgan edi. Samarqand, Buxoro, Marv, Termiz kabi shaharlar yirik savdo markazlariga aylandi. Bu yerda karvonsaroylar, bozorlar va hunarmandchilik ustaxonalari rivojlandi.\n\n" + NOTE,
    s2: "Ipak yo‘li orqali faqat mollar emas, balki g‘oyalar, dinlar, ilm-fan yutuqlari va texnologiyalar ham tarqaldi. Qog‘oz ishlab chiqarish, astronomiya va tibbiyot bilimlari xalqlar o‘rtasida almashildi.\n\n" + NOTE,
    concl: "Buyuk ipak yo‘li O‘rta Osiyo shaharlarining gullab-yashnashiga, xalqlar o‘rtasida do‘stlik va hamkorlik rishtalarining mustahkamlanishiga xizmat qildi. Bugungi kunda ham bu tarixiy merosning ahamiyati katta.\n\n" + NOTE,
  },
};

const KURS = {
  plan: {
    title: "Temuriylar davrida ilm-fan va madaniyat rivoji", subject: "O‘zbekiston tarixi",
    chapters: [
      { title: "Temuriylar davri madaniyatining shakllanishi", sections: [{ title: "Amir Temurning bunyodkorlik siyosati" }, { title: "Samarqand — ilm va madaniyat markazi" }] },
      { title: "Mirzo Ulug‘bek va ilmiy maktab", sections: [{ title: "Ulug‘bek rasadxonasi va «Ziji jadidi Ko‘ragoniy»" }, { title: "Temuriylar davri adabiyoti va san'ati" }] },
    ],
    literature: [
      "O‘zbekiston tarixi. Darslik. – T.: O‘qituvchi.",
      "(Namuna: haqiqiy ishda 10–14 ta adabiyot bo‘ladi — ularni albatta kutubxona orqali tekshiring.)",
    ],
  },
  texts: {
    intro: "Mavzuning dolzarbligi. Temuriylar davri O‘rta Osiyo tarixida ilm-fan va madaniyat yuksalgan davr sifatida alohida o‘rin tutadi.\n\nTadqiqot maqsadi — Temuriylar davrida ilm-fan va madaniyat rivojining asosiy yo‘nalishlarini o‘rganish.\n\nTadqiqot vazifalari: Amir Temurning bunyodkorlik siyosatini tahlil qilish; Samarqandning ilmiy markaz sifatidagi o‘rnini yoritish; Mirzo Ulug‘bek ilmiy maktabini o‘rganish.\n\nTadqiqot obyekti — Temuriylar davri madaniy hayoti. Tadqiqot predmeti — ilm-fan va madaniyat rivojlanishining omillari.\n\nKurs ishining tuzilishi: kirish, ikki bob, xulosa va foydalanilgan adabiyotlar ro‘yxatidan iborat.\n\n" + NOTE,
    s0_0: "Amir Temur o‘z davlatining poytaxti Samarqandni dunyoning eng go‘zal shahriga aylantirishga intildi. Uning davrida Bibixonim jome masjidi, Go‘ri Amir maqbarasi, Shahrisabzdagi Oqsaroy kabi ulug‘vor inshootlar qurildi.\n\n" + NOTE,
    s0_1: "Samarqandga turli mamlakatlardan olimlar, me'morlar va hunarmandlar to‘plandi. Shahar Sharq va G‘arb o‘rtasidagi savdo va madaniy aloqalarning markaziga aylandi.\n\n" + NOTE,
    s1_0: "Mirzo Ulug‘bek 1420-yillarda Samarqandda rasadxona qurdirdi. Bu yerda tuzilgan «Ziji jadidi Ko‘ragoniy» asarida mingdan ortiq yulduzning o‘rni aniqlangan bo‘lib, u o‘z davrining eng aniq astronomik jadvallaridan hisoblanadi.\n\n" + NOTE,
    s1_1: "Temuriylar davrida o‘zbek mumtoz adabiyoti yuksak cho‘qqiga ko‘tarildi. Alisher Navoiy asarlari, Kamoliddin Behzod miniatyuralari bu davr madaniyatining durdonalaridir.\n\n" + NOTE,
    concl: "Temuriylar davri ilm-fan va madaniyat tarixida o‘chmas iz qoldirdi. Bu davr merosi bugungi kunda ham jahon sivilizatsiyasining muhim qismi sifatida o‘rganilmoqda.\n\n" + NOTE,
  },
};

const G = (q, correct, wrong, note) => ({ q, correct, wrong, note });
const OYIN = {
  title: "Amir Temur davlati", subtitle: "Amir Temur davlatining tashkil topishi (XIV–XV asrlar)",
  easy: [
    G("Amir Temur qaysi yili tug‘ilgan?", "1336-yilda", ["1370-yilda", "1395-yilda", "1405-yilda"], "Amir Temur 1336-yilda Kesh yaqinidagi Xo‘ja Ilg‘or qishlog‘ida tug‘ilgan."),
    G("Amir Temur davlatining poytaxti qaysi shahar edi?", "Samarqand", ["Buxoro", "Xiva", "Termiz"], "1370-yildan Samarqand davlat poytaxti bo‘lgan."),
    G("Amir Temur qaysi qurultoyda oliy hukmdor etib saylangan?", "1370-yil Balx qurultoyida", ["1360-yil Kesh qurultoyida", "1380-yil Buxoro qurultoyida", "1395-yil Samarqand qurultoyida"], "1370-yilda Balxda o‘tgan qurultoyda Amir Temur Movarounnahr hukmdori etib saylangan."),
    G("Amir Temur qayerda vafot etgan?", "O‘trorda", ["Samarqandda", "Keshda", "Balxda"], "1405-yil fevralida Xitoy yurishi chog‘ida O‘trorda vafot etgan."),
  ],
  medium: [
    G("Anqara jangida Amir Temur kim ustidan g‘alaba qozongan?", "Usmoniylar sultoni Boyazid Yildirim", ["Oltin O‘rda xoni To‘xtamish", "Dehli sultoni", "Misr sultoni"], "1402-yilgi Anqara jangida Boyazid Yildirim mag‘lub bo‘lgan."),
    G("To‘xtamishxon qaysi davlatning xoni edi?", "Oltin O‘rda", ["Usmoniylar davlati", "Dehli sultonligi", "Min imperiyasi"], "Amir Temur To‘xtamishxonga taxtni egallashda yordam bergan, keyin u xiyonat qilgan."),
    G("Amir Temur qo‘shini qanday tizim asosida tuzilgan?", "O‘nlik, yuzlik, minglik, tuman", ["Legion va kogorta", "Polk va diviziya", "Faqat otliq qo‘shin"], "Qo‘shin o‘nlik tizimida tashkil etilgan, bu boshqaruvni osonlashtirgan."),
    G("«Temur tuzuklari» qanday asar?", "Davlat boshqaruvi va harbiy ish qoidalari to‘plami", ["She'rlar devoni", "Tibbiyot kitobi", "Astronomik jadvallar"], "Tuzuklarda davlatni boshqarish va qo‘shin tuzish qoidalari bayon etilgan."),
    G("Amir Temur davrida Samarqandda qurilgan ulug‘vor masjid qaysi?", "Bibixonim jome masjidi", ["Ko‘k gumbaz", "Kalon masjidi", "Bolo hovuz"], "Bibixonim jome masjidi 1399–1404-yillarda qurilgan."),
  ],
  hard: [
    G("Nima uchun Amir Temur Usmoniylar davlatini butunlay tugatmadi?", "Uni Yevropa bilan muvozanat uchun saqlab qoldi", ["Qo‘shini mag‘lub bo‘ldi", "Yevropa qirollari taqiqladi", "Qishning kelishi sabab"], "Uzoqni ko‘zlagan siyosatchi sifatida Temur Usmoniylar taxtini Boyazid avlodiga qaytargan."),
    G("Oltin O‘rdaga qarshi yurishlarning iqtisodiy natijasi nima bo‘ldi?", "Savdo yo‘llari Movarounnahr orqali o‘ta boshladi", ["Oltin O‘rda poytaxtga aylandi", "Savdo butunlay to‘xtadi", "Soliqlar bekor qilindi"], "Oltin O‘rda kuchsizlangach, xalqaro karvonlar janubga — Movarounnahr orqali yo‘naldi."),
    G("Markazlashgan davlat tuzilishining asosiy sababi nima edi?", "Tarqoqlik va o‘zaro urushlardan xalqning charchagani", ["Xitoyning talabi", "Yangi din qabul qilinishi", "Dengiz savdosining rivoji"], "Tarqoq bekliklar va urushlar barqaror davlatga ehtiyojni kuchaytirgan."),
  ],
};

// ---------------- Namunani yuborish ----------------
async function buildSample(env, kind) {
  if (kind === "pres") {
    const data = structuredClone(PRES);
    try { await attachImages(env, data); } catch {}
    const { bytes } = await buildPptx(data, { theme: 0, lang: "uz", quiz: true, watermark: MARK });
    return { bytes, name: "NAMUNA - Prezentatsiya.pptx", mime: PPTX_MIME };
  }
  if (kind === "dars") return { bytes: await assembleLessonPlan(DARS, { lang: "uz", minutes: 45, info: { name: "Aliyeva Mohinur" }, watermark: MARK }), name: "NAMUNA - Dars ishlanmasi.docx", mime: DOCX_MIME };
  const info = { name: "Karimova Dilnoza", group: "21-01", institution: "Toshkent pedagogika texnikumi", teacher: "Rahimov A.", city: "Toshkent" };
  if (kind === "mustaqil") return { bytes: await assembleDoc({ kind, ...MUSTAQIL, info, lang: "uz", watermark: MARK }), name: "NAMUNA - Mustaqil ish.docx", mime: DOCX_MIME };
  if (kind === "kurs") return { bytes: await assembleDoc({ kind, ...KURS, info, lang: "uz", watermark: MARK }), name: "NAMUNA - Kurs ishi.docx", mime: DOCX_MIME };
  if (kind === "oyin") return { bytes: new TextEncoder().encode(buildGameHtml(OYIN, { players: 7, watermark: MARK })), name: "NAMUNA - Kim alochi boladi.html", mime: "text/html" };
  throw new Error("Namuna topilmadi");
}

export async function sendSample(env, chatId, kind, cost) {
  const guide = (GUIDES[kind] || "").replace("{cost}", cost);
  await tg(env, "sendMessage", { chat_id: chatId, text: guide });
  await tg(env, "sendChatAction", { chat_id: chatId, action: "upload_document" });
  const key = `sample:${kind}:${VERSION}`;
  const cached = await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind(key).first();
  const caption = `👀 NAMUNA — shunday ko'rinishda tayyorlanadi.\nO'zingiznikini yasash uchun mavzuni yozing.`;
  if (cached?.v) {
    const r = await tg(env, "sendDocument", { chat_id: chatId, document: cached.v, caption });
    if (r.ok) return;
  }
  const f = await buildSample(env, kind);
  const r = await sendFile(env, chatId, f.bytes, f.name, caption, f.mime);
  const fid = r?.result?.document?.file_id;
  if (fid) await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind(key, fid).run();
}
