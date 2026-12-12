// Har bir xizmat uchun NAMUNA: tayyor fayl + nima qilish va nimalarga e'tibor berish haqida yo'riqnoma.
// Namunalar AI'siz, oldindan yozilgan matndan yasaladi (pul yechilmaydi).
// Birinchi marta yasalgan fayl Telegram'da saqlanadi va keyingi safar darhol qayta yuboriladi.
import { geminiKeys } from "./ai.js";
import { tg, sendFile, PPTX_MIME, DOCX_MIME } from "./tg.js";
import { attachImages, buildPptx, getImage, addLessonSlides, addSections } from "./pptx.js";
import { assembleDoc, assembleLessonPlan, assembleTest, assembleEsse, assembleKonspekt, assembleTarqatma, assembleKartochka } from "./content.js";
import { buildGame, GAMES } from "./game.js";
import { som } from "./db.js";

const MARK = "NAMUNA";
const VERSION = "v38"; // namuna matni o'zgarsa — raqamni oshiring

// ---------------- Yo'riqnomalar ----------------
export const GUIDES = {
  toplam: `🎒 DARS TO'PLAMI

Bitta mavzu bo'yicha darsga kerakli hamma narsa birdan keladi:
📋 Dars ishlanmasi (metodlar va vaqtlar bilan)
📊 Prezentatsiya (rasm, sxema, jadval, test slaydi)
🧪 Test — 2 variant, javoblar varaqasi va kaliti
🗂 Tarqatma material (ish varag'i)
🎮 Sinf o'yini (o'zingiz tanlaysiz)

Qanday yasaladi:
1️⃣ «✨ Yangi ish yaratish» → «🎒 Dars to'plami».
2️⃣ Mavzuni sinf bilan yozing yoki darslik paragrafini yuboring.
3️⃣ O'yin turini tanlang → «🚀 Yasash». 5–8 daqiqada 5 ta fayl ketma-ket keladi.

💰 Alohida olinsa 24 000 so'm, to'plamda — {cost}.
Biror material yasalmay qolsa, uning uchun pul yechilmaydi.

Har bir material namunasini quyidagi tugmalar orqali ko'ring 👇`,

  pres: `📊 PREZENTATSIYA — NAMUNA

Qanday yasaladi:
1️⃣ «✨ Yangi ish yaratish» → «📊 Prezentatsiya» ni tanlang va mavzuni yozing.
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

💳 Narxi: {cost}`,

  dars: `📋 DARS ISHLANMASI — NAMUNA

Qanday yasaladi:
1️⃣ «✨ Yangi ish yaratish» → «📋 Dars ishlanmasi» ni tanlang.
2️⃣ Mavzuni sinf va fan bilan yozing: «7-sinf, O'zbekiston tarixi. Amir Temur davlatining tashkil topishi»
3️⃣ Dars davomiyligini tanlang: 45 daqiqa (maktab) yoki 80 daqiqa (juftlik — kollej, texnikum, OTM).
4️⃣ «🧾 O'qituvchi, fan, sinf» tugmasi orqali ismingizni kiriting — u jadvalga yoziladi.
5️⃣ «🚀 Yasash» → Word fayl keladi.

Nimalarga e'tibor bering:
• Maqsadlar (ta'limiy, tarbiyaviy, rivojlantiruvchi) va bosqichlar vaqtini o'z darsingizga moslang.
• Har ishlanmada 42 ta kreativ metoddan («Qarmoq», «Avtofokus», «Puzzle», «6 ta shlyapa», «Daromad», «Zeyngarnik» va boshqalar) mavzuga mos 4-5 tasi tanlanadi va qadam-baqadam yoziladi — sinfingizga mosini qoldiring.
• «Yangi mavzu bayoni» darslik bilan mos kelishini tekshiring.
• Muassasangizda maxsus shakl bo'lsa, ma'lumotlarni Word'da o'sha shaklga ko'chirish oson.

💳 Narxi: {cost}`,

  mustaqil: `📝 MUSTAQIL ISH — NAMUNA

Qanday yasaladi:
1️⃣ «✨ Yangi ish yaratish» → «📝 Mustaqil ish» ni tanlang va mavzuni aniq yozing (o'qituvchi bergan nom bilan).
2️⃣ Hajmni tanlang: ≈10 yoki ≈15 bet.
3️⃣ «🧾 Titul varaq ma'lumotlari» tugmasini bosib yozing: FIO, guruh, muassasa, o'qituvchi, shahar. Bir marta yozsangiz, bot eslab qoladi.
4️⃣ «🚀 Yasash» → 2–4 daqiqada Word fayl keladi: titul, reja, kirish, asosiy qism, xulosa, adabiyotlar.

Nimalarga e'tibor bering:
• ⚠️ Adabiyotlar ro'yxatini albatta tekshiring: AI ba'zan mavjud bo'lmagan kitobni yozib qo'yadi.
• Matnni o'qib chiqing va o'z fikrlaringiz, misollaringiz bilan to'ldiring — o'qituvchi savol berishi mumkin.
• Ish antiplagiat tizimida tekshirilsa, ba'zi gaplarni o'z so'zlaringiz bilan qayta yozing.
• Shrift va hoshiyalar standartga mos: Times New Roman 14, 1,5 interval.

💳 Narxi: {cost}`,

  kurs: `📚 KURS ISHI — NAMUNA

Qanday yasaladi:
1️⃣ «✨ Yangi ish yaratish» → «📚 Kurs ishi» ni tanlang va mavzuni rahbaringiz tasdiqlagan nom bilan yozing.
2️⃣ Hajmni tanlang: ≈25 bet (2 bob, 4 paragraf), ≈35 bet (2 bob, 6 paragraf) yoki ≈45 bet (3 bob, 9 paragraf).
3️⃣ «🧾 Titul varaq ma'lumotlari»: FIO, guruh, muassasa, ilmiy rahbar, shahar.
4️⃣ Darslik yoki maqolalaringiz bo'lsa, faylini yuboring — ish ular asosida yoziladi.
5️⃣ «🚀 Yasash» → 4–6 daqiqada Word fayl keladi.

Ishda nimalar bor: titul varaq, mundarija, kirish (dolzarblik, maqsad, vazifalar, obyekt, predmet, metodlar), I va II bob paragraflari bilan, xulosa, adabiyotlar ro'yxati.

Nimalarga e'tibor bering:
• ⚠️ Adabiyotlar ro'yxatini kutubxona yoki internet orqali tekshiring.
• Mundarijadagi sahifa raqamlari taxminiy: Word'da mundarijani bosib «Обновить поле» qilsangiz, aniq raqamlar qo'yiladi.
• Ilmiy rahbaringiz talablarini (bet soni, adabiyotlar soni, ilovalar) solishtiring.
• Himoyaga tayyorlanish uchun ishni to'liq o'qib chiqing va kirishdagi maqsad va vazifalarni yodlang.

💳 Narxi: {cost}`,

  test: `🧪 TEST TO'PLAMI — NAMUNA

Qanday yasaladi:
1️⃣ «✨ Yangi ish yaratish» → «🧪 Test to'plami» ni tanlang va mavzuni sinf/fan bilan yozing yoki darslik paragrafini yuboring.
2️⃣ Savollar sonini (10, 20, 30), variantlar sonini (1, 2, 4) va darajani (aralash, oson, sertifikat) tanlang → «🚀 Yasash».
3️⃣ Word fayl keladi: har bir variant alohida sahifadan, keyin o'quvchilar uchun javoblar varaqasi, oxirida javoblar kaliti va baholash mezoni.
📋 O'z savollaringiz bo'lsa — matnini chatga yuboring, test aynan shulardan tuziladi.

Nimalarga e'tibor bering:
• Savollar oson, o'rta va qiyin darajada aralash, to'g'ri javoblar A–D bo'yicha teng taqsimlangan.
• Variantlarda savollar va javoblar tartibi aralashtirilgan — yonma-yon o'tirganlar ko'chira olmaydi.
• Javoblar kaliti va baholash mezoni oxirgi sahifada — o'quvchilarga chop etishda uni qo'shmang.
• Darslik paragrafidan yasasangiz, savollar faqat o'tilgan mavzu bo'yicha bo'ladi.
• Har bir savolni bir ko'zdan kechiring — AI ba'zan adashishi mumkin.

💳 Narxi: {cost}`,

  tarqatma: `🗂 TARQATMA MATERIAL — NAMUNA

Ikki xil format bor:
🃏 Kesiladigan rasmli kartochkalar (asosiy):
• 🖼 6 ta ma'lumot kartasi — rasm, nom va qisqa fakt
• 👥 4 ta guruh topshirig'i kartasi — vaqti bilan
• ❓ 8 ta savol kartasi — o'quvchi tortib olib javob beradi
• 🔗 Juftlash o'yini — A va B kartalar (sana ↔ voqea, atama ↔ ta'rif)
• Oxirgi sahifada o'qituvchi uchun javoblar
📄 Ish varag'i — 6–7 xil topshiriq, ballar bilan

Qanday yasaladi:
1️⃣ «✨ Yangi ish yaratish» → «🗂 Tarqatma material» → mavzuni yozing yoki darslik paragrafini yuboring.
2️⃣ Formatni tanlang → «🚀 Yasash».
3️⃣ A4 ga rangli chop eting va punktir chiziq bo'ylab qirqing ✂

Nimalarga e'tibor bering:
• Qalinroq qog'ozga chop etsangiz, kartalar uzoq xizmat qiladi.
• Rasmlar Wikipedia'dan yoki AI chizgan — tarixiy aniqligini ko'zdan kechiring.

💳 Narxi: {cost}`,

  referat: `📄 REFERAT — NAMUNA

Qanday yasaladi:
1️⃣ «✨ Yangi ish yaratish» → «📄 Referat» ni tanlang va mavzuni o'qituvchi bergan nom bilan yozing.
2️⃣ Hajmni tanlang: ≈10 yoki ≈15 bet.
3️⃣ «🧾 Titul varaq ma'lumotlari»: FIO, guruh, muassasa, o'qituvchi, shahar.
4️⃣ «🚀 Yasash» → 2–4 daqiqada Word fayl: titul, reja, kirish, asosiy qism, xulosa, adabiyotlar.

Nimalarga e'tibor bering:
• ⚠️ Adabiyotlar ro'yxatini albatta tekshiring.
• Matnni o'qib chiqing va o'z so'zlaringiz bilan to'ldiring — antiplagiat tekshiruvi bo'lishi mumkin.
• Standart: Times New Roman 14, 1,5 interval.

💳 Narxi: {cost}`,

  esse: `✍️ ESSE — NAMUNA

Qanday yasaladi:
1️⃣ «✨ Yangi ish yaratish» → «✍️ Esse» ni tanlang va mavzuni yozing (savol yoki iqtibos ham bo'lishi mumkin).
2️⃣ Hajmni tanlang: ≈1–2, ≈3 yoki ≈4–5 bet.
3️⃣ Xohlasangiz, «🧾 Ism va guruh» ni kiriting — sarlavha ostida yoziladi.
4️⃣ «🚀 Yasash» → Word fayl keladi.

Esse tuzilishi: muammo qo'yilgan kirish, dalil va misollar bilan asosiy fikrlar, shaxsiy munosabat, xulosa.

Nimalarga e'tibor bering:
• Esse — shaxsiy fikr: o'z misollaringiz va tajribangizni qo'shing.
• Imtihon yoki tanlovga topshirishdan oldin o'z uslubingizga moslang.

💳 Narxi: {cost}`,

  konspekt: `📒 KONSPEKT — NAMUNA

Qanday yasaladi:
1️⃣ «✨ Yangi ish yaratish» → «📒 Konspekt» ni tanlang va mavzuni yozing yoki darslik paragrafini (PDF, Word, rasm) yuboring.
2️⃣ «🚀 Yasash» → Word fayl keladi.

Konspektda: reja, har bir bo'lim bo'yicha asosiy fikrlar, muhim sanalar jadvali, asosiy tushunchalar va ta'riflari, xulosa, takrorlash savollari.

Nimalarga e'tibor bering:
• Darslik paragrafidan yasasangiz, konspekt aynan o'sha matnga tayanadi.
• Imtihonga tayyorlanish va tez takrorlash uchun qulay.

💳 Narxi: {cost}`,

  oyin: `🎮 SINF O'YINI «KIM A'LOCHI BO'LADI?» — NAMUNA

Qanday yasaladi:
1️⃣ «✨ Yangi ish yaratish» → «🎮 Sinf o'yini» ni tanlang va mavzuni yozing yoki darslik paragrafini yuboring.
2️⃣ 17 xil o'yindan birini tanlang (va kerak bo'lsa o'quvchi/jamoa sonini) → «🚀 Yasash».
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
• O'z savollaringiz bo'lsa — matnini chatga yuboring, o'yin aynan shulardan tuziladi.
• O'yin oxirida «🎖 G'olibga diplom» tugmasi chiqadi: ismni yozib, chop etasiz.

💳 Narxi: {cost}`,
};

// O'yinlar uchun qisqa qoidalar
const GAME_RULES = {
  sirli: "• 2–4 jamoa navbat bilan raqamli sirli qutini tanlaydi va savolga javob beradi.\n• To'g'ri javob — quti ochiladi: 💰 100–500 ball yoki kutilmagan narsa: ✨ ballar ×2, 🦊 yetakchidan o'g'irlash, 💣 bomba, 🎁 sovg'a, 🤝 saxiylik, 🔄 almashtirish.\n• Xato javobda quti yopiq qoladi — boshqa jamoa uni olishi mumkin.",
  charx: "• Jamoa charxni aylantiradi: strelka to'xtagan joydagi ball (100–500) savolga to'g'ri javob uchun beriladi.\n• ×2 — ballaringiz ikki baravar, 🎁 — savolsiz +200, ⏭ — navbat o'tadi, 💀 Bankrot — ballning yarmi yonadi.\n• Aylanish ovozi va animatsiyasi bilan — sinf hayajonda bo'ladi!",
  poyga: "• Har bir jamoaning karvoni 🐪 marra sari yo'lga chiqadi.\n• Ekranda savol chiqadi — birinchi to'g'ri javob bergan jamoa tugmasini o'qituvchi bosadi (yoki 1–4 klavishlari), karvon bir qadam yuradi.\n• Har 4-savol ⚡ turbo: +2 qadam. Marraga birinchi yetgan jamoa g'olib.",
  xo: "• 2 jamoa: X va O. Navbatdagi jamoa katakni tanlab, savolga javob beradi.\n• To'g'ri — katakka belgisi qo'yiladi, xato — katak bo'sh qoladi, navbat o'tadi.\n• 3 ta belgini qatorga (yotiq, tik, qiya) birinchi tizgan jamoa raundni yutadi. Savollar tugaguncha raundlar davom etadi.",
  moslash: "• Har raundda 5 ta juftlik: chapdagi atamani, keyin o'ngdagi juftini bosing.\n• To'g'ri juftlik bir rangga bo'yaladi; har juftlik +100, xato −20, tez yechsangiz tezlik bonusi.\n• Jamoalar navbat bilan raund o'ynaydi yoki butun sinf birga.",
  xronologiya: "• Har raundda 5 ta voqea aralash beriladi: ularni «oldin → keyin» tartibida tasmaga joylang.\n• «Tekshirish» bosilganda sanalar ochiladi: har to'g'ri joy +100, hammasi to'g'ri bo'lsa +200 bonus.\n• Jamoalar navbat bilan raund o'ynaydi yoki butun sinf birga.",
  kim: "• Har bir o'quvchiga 10 ta savol: 3 ta oson, 4 ta o'rta, 3 ta qiyin.\n• Baholash zinapoyasi 2 → 5; 5- va 8-savoldan keyin baho 🔒 kafolatlanadi.\n• Yordamlar: 50:50, sinfdoshlar yordami, ikkinchi imkoniyat. Taymer — ixtiyoriy.",
  bellashuv: "• Sinf 2–4 jamoaga bo'linadi. Doskada 5 kategoriya × 100–500 ball jadvali.\n• Jamoa katak tanlaydi, savol ochiladi, o'qituvchi «Javobni ko'rsatish»ni bosadi.\n• To'g'ri javob bergan jamoaga ball qo'shiladi, xato uchun ayirish mumkin. Ko'p ball to'plagan jamoa g'olib.",
  arqon: "• 2 jamoa doskaga chiqadi: ekran ikkiga bo'linadi, har bir jamoaning o'z savoli bor.\n• Ikkala jamoa bir vaqtda javobni bosadi: to'g'ri javob — arqon o'z tomoniga bir qadam, xato — 2 soniya «muzlatish».\n• Arqonni 5, 7 yoki 10 qadam tortgan jamoa g'olib. Sensorli doska yoki proyektor + 2 sichqoncha uchun qulay.",
  muzey: "• 2–4 jamoa navbat bilan muzey buyumini tanlaydi (100, 200 yoki 300 ball).\n• Buyum savoliga to'g'ri javob — buyum jamoa muzeyiga o'tadi va ball qo'shiladi.\n• Balli ko'p buyum — qiyinroq savol. Eng boy muzey yig'gan jamoa g'olib.",
  yashirin: "• Harflar to'rida 10 ta mavzu so'zi yashiringan: gorizontal, vertikal, diagonal.\n• Har bir so'z uchun savol-ishora beriladi. Birinchi va oxirgi harfni bosing yoki barmoq bilan torting.\n• Topgan jamoa 100 ball oladi. Butun sinf bilan ham o'ynasa bo'ladi.",
  plitka: "• Ekranda savol va aralash harf plitkalari chiqadi: plitkalarni bosib so'zni tuzing.\n• Har bir ishora (💡) 25 ball kamaytiradi: kamroq ishora — ko'proq ball.\n• Butun sinf yoki 2–4 jamoa navbat bilan.",
  kimmen: "• Shaxs yoki tushuncha o'zi haqida 4 ta ishora aytadi — qiyinidan osoniga.\n• Erta topgan jamoa ko'proq ball oladi: 4 → 3 → 2 → 1.\n• H tugmasini bosib tursangiz — javob faqat o'qituvchiga ko'rinadi.",
  krossvord: "• Mavzu atamalari, shaxslar va joylardan krossvord avtomatik tuziladi.\n• Ekranda yechish mumkin: «Tekshirish» to'g'ri kataklarni yashil qiladi.\n• «Chop etish» — bo'sh krossvord va savollarni qog'ozga chiqarish (tarqatma uchun).",
  mojiza: "• 2–4 o'yinchi yoki jamoa navbat bilan barabanni aylantiradi va harf aytadi.\n• Harf bor — ball va yana aylantirish; yo'q — navbat o'tadi. «Bankrot», «×2», «+» sektorlari bor.\n• So'zni to'liq aytsa +1000 ball. Bir necha raund, jami ball bo'yicha g'olib.",
  togri: "• Ekranda tasdiq chiqadi: o'quvchilar «To'g'ri» yoki «Noto'g'ri» deydi.\n• Butun sinf bitta jamoa yoki 2 jamoa navbat bilan. 15 soniyalik taymer bor.\n• Har javobdan keyin izoh: noto'g'ri tasdiqning to'g'risi aytiladi.",
  kartochka: "• Ikki tomonli kartochkalar: bossangiz orqa tomoni ochiladi.\n• «Bilaman» — kartochka chiqib ketadi, «Takrorlash» — oxiriga qaytadi.\n• «Chop etish» — kartochkalarni qog'ozga chiqarib, kesib olish mumkin.",
  test: "• Ekranda savol va 4 ta rangli javob chiqadi: A, B, C, D (klaviaturada 1–4).\n• To'g'ri javob — 10 ball, tez javob uchun +5 gacha qo'shimcha, 3 ta ketma-ket — 🔥 bonus.\n• Har javobdan keyin 💡 izoh: nega aynan shu javob to'g'ri.\n• Butun sinf yoki 2–4 jamoa navbat bilan; taymerni o'chirish mumkin.",
  gaptuz: "• Ekranda gapning aralash so'zlari chiqadi: ularni bosib to'g'ri tartibda joylang.\n• «Tekshirish» noto'g'ri turgan so'zlarni qizil qiladi, bossangiz joyiga qaytadi.\n• 💡 Ishora keyingi so'zni ochadi (ball kamayadi), 🏳 — javobni ko'rsatadi.\n• Butun sinf yoki 2–4 jamoa navbat bilan.",
  boshjoy: "• Ekranda bitta so'zi tushib qolgan gap va 4 ta variant chiqadi.\n• To'g'ri so'z tanlansa, u gapdagi bo'sh joyga tushadi: +10 ball, 3 ta ketma-ket — 🔥 bonus.\n• Har javobdan keyin qisqa izoh beriladi.\n• Butun sinf yoki 2–4 jamoa navbat bilan.",
};

// ---------------- Namuna ma'lumotlari ----------------
const PRES = {
  title: "Amir Temur davlatining tashkil topishi",
  visual_style: "classical oil painting style, warm golden light, historically accurate",
  subtitle: "7-sinf · O'zbekiston tarixi · NAMUNA",
  bolimlar: [
    { nomi: "Yoshligi va hokimiyatga kelishi", image_query: "Shahrisabz", image_prompt: "Medieval Kesh town in green valley, 14th century Central Asia" },
    { nomi: "Saltanat poytaxti va madaniyat", image_query: "Bibi-Khanym Mosque", image_prompt: "Bibi-Khanym mosque Samarkand" },
    { nomi: "Davlat boshqaruvi va yurishlar", image_query: "Timurid Empire", image_prompt: "Timurid army on the march, 14th century" },
    { nomi: "Natijalar va xulosa", image_query: "Gur-e-Amir", image_prompt: "Gur-e-Amir mausoleum at sunset" }],
  image_query: "Timur", image_prompt: "Portrait of Amir Timur, 14th century Central Asian ruler, Registan Samarkand background, detailed educational illustration, historically accurate clothing, cinematic lighting, no text",
  slides: [
    { layout: "image", bolim: 1, title: "Amir Temurning yoshligi", icons: ["user", "crown", "horse", "swords"], bullets: [
      "Amir Temur 1336-yil 9-aprelda Kesh (Shahrisabz) yaqinidagi Xo‘ja Ilg‘or qishlog‘ida tug‘ilgan.",
      "Otasi Muhammad Tarag‘ay barlos urug‘ining nufuzli beklaridan biri bo‘lgan.",
      "Yoshligidan chavandozlik, kamondan otish va harbiy ishni puxta egallagan.",
      "Mo‘g‘ul xonlari zulmiga qarshi kurashda tez orada xalq orasida tanilgan."],
      image_query: "Shahrisabz", image_prompt: "Medieval Central Asian town Kesh with green mountains, 14th century, detailed educational illustration, no text" },
    { layout: "timeline", title: "Muhim sanalar", events: [
      { year: "1336", text: "Keshda tug‘ildi", image_query: "Shahrisabz" }, { year: "1370", text: "Balxdagi qurultoyda oliy hukmdor etib saylandi", image_query: "Balkh" },
      { year: "1395", text: "Terek bo‘yida To‘xtamishxon ustidan g‘alaba", image_query: "Tokhtamysh" }, { year: "1402", text: "Anqara jangida g‘alaba", image_query: "Battle of Ankara" },
      { year: "1405", text: "O‘trorda vafot etdi", image_query: "Gur-e-Amir" }] },
    { layout: "person", title: "Shaxs: Amir Temur", name: "Amir Temur", years: "1336–1405", role: "Sohibqiron, Temuriylar saltanati asoschisi", image_query: "Timur",
      image_prompt: "Portrait of Amir Timur, 14th century Central Asian ruler", quote: "Kuch — adolatdadir", facts: [
      { icon: "crown", text: "1370-yilda Balx qurultoyida Movarounnahrning oliy hukmdori etib saylandi." },
      { icon: "swords", text: "1402-yilda Anqara jangida Usmoniylar sultoni Boyazid Yildirimni yengdi." },
      { icon: "building-mosque", text: "Samarqandni ilm-fan va me’morchilik markaziga aylantirdi." },
      { icon: "book", text: "«Temur tuzuklari»da davlat boshqaruvi qoidalari bayon etilgan." }] },
    { layout: "cause_effect", title: "Markazlashgan davlat tuzilishi", causes: ["Mo‘g‘ul xonlarining o‘zaro urushlari", "Mahalliy beklarning tarqoqligi", "Xalqning tinchlik va barqarorlikka intilishi"],
      event: "1370-yil: Amir Temur davlati", effects: ["Movarounnahr yagona davlatga birlashdi", "Savdo va hunarmandchilik rivojlandi", "Samarqand poytaxtga aylandi"] },
    { layout: "hero", bolim: 2, title: "Samarqand — saltanat poytaxti", text: "Amir Temur Samarqandni dunyoning eng go‘zal shaharlaridan biriga aylantirdi: Bibixonim masjidi, Ko‘ksaroy, bog‘lar va karvonsaroylar barpo etildi.", image_query: "Registan", image_prompt: "Medieval Samarkand city panorama with blue domes and madrasas, golden sunset, classical oil painting style" },
    { layout: "gallery", title: "Temuriylar davri obidalari", items: [
      { name: "Registon", text: "Samarqanddagi uchta madrasadan iborat mashhur maydon", image_query: "Registan", image_prompt: "Registan square Samarkand madrasas" },
      { name: "Bibixonim", text: "Amir Temur qurdirgan ulkan jome masjidi", image_query: "Bibi-Khanym Mosque", image_prompt: "Bibi-Khanym Mosque Samarkand blue dome" },
      { name: "Go‘ri Amir", text: "Amir Temur va temuriylar dafn etilgan maqbara", image_query: "Gur-e-Amir", image_prompt: "Gur-e-Amir mausoleum Samarkand ribbed blue dome" }] },
    { layout: "cluster", title: "Davlat qudratining manbalari", center: "Amir Temur davlati", branches: [
      { name: "Qo‘shin", text: "O‘nlik tizimidagi intizomli, kuchli armiya" }, { name: "Qonunlar", text: "«Temur tuzuklari» asosidagi boshqaruv" },
      { name: "Savdo", text: "Buyuk ipak yo‘li orqali boy savdo aloqalari" }, { name: "Madaniyat", text: "Olim, me’mor va hunarmandlarga homiylik" },
      { name: "Diplomatiya", text: "Yevropa davlatlari bilan elchilik aloqalari" }, { name: "Markazlashuv", text: "Yagona hokimiyat va soliq tizimi" }] },
    { layout: "table", bolim: 3, title: "Temuriy hukmdorlar", columns: ["Hukmdor", "Yillar", "Asosiy ishlari"], rows: [
      ["Amir Temur", "1370–1405", "Markazlashgan davlat barpo etdi"], ["Shohruh Mirzo", "1409–1447", "Hirotni madaniyat markaziga aylantirdi"],
      ["Mirzo Ulug‘bek", "1409–1449", "Samarqandda rasadxona qurdirdi"], ["Husayn Boyqaro", "1469–1506", "Navoiy bilan ilm-fanga homiylik qildi"]] },
    { layout: "tree", title: "Temuriylar sulolasi", nodes: [
      { name: "Amir Temur", years: "1370–1405", note: "Saltanat asoschisi", parent: -1 },
      { name: "Umarshayx Mirzo", note: "Farg‘ona hokimi", parent: 0 }, { name: "Mironshoh Mirzo", note: "Ozarbayjon hokimi", parent: 0 },
      { name: "Shohruh Mirzo", years: "1409–1447", note: "Hirotda hukm surdi", parent: 0 },
      { name: "Mirzo Ulug‘bek", years: "1409–1449", note: "Olim hukmdor, rasadxona", parent: 3 }, { name: "Boysunqur Mirzo", note: "Kitobat san’ati homiysi", parent: 3 }] },
    { layout: "structure", title: "Davlat boshqaruvi", root: "Amir Temur — oliy hukmdor", children: [
      { name: "Devon", text: "Davlat ishlarini yurituvchi oliy idora" }, { name: "Vazirlar", text: "Moliya, qo‘shin, mulk ishlari" },
      { name: "Qo‘shin", text: "O‘nlik, yuzlik, minglik, tuman tizimi" }, { name: "Viloyatlar", text: "Shahzodalar va beklar boshqaruvi" }] },
    { layout: "process", title: "Davlatni mustahkamlash bosqichlari", steps: [
      { name: "Birlashtirish", text: "Movarounnahrdagi tarqoq bekliklar yagona hokimiyatga bo‘ysundirildi" },
      { name: "Qonunchilik", text: "«Temur tuzuklari» asosida boshqaruv tartibi o‘rnatildi" },
      { name: "Chegaralar", text: "Oltin O‘rda va boshqa raqiblar ustidan g‘alabalar qozonildi" },
      { name: "Bunyodkorlik", text: "Samarqand va Shahrisabzda ulug‘vor binolar qurildi" }] },
    { layout: "map", title: "Amir Temurning yirik yurishlari", points: [
      { name: "Samarqand", lat: 39.65, lon: 66.96, note: "Poytaxt" }, { name: "Kesh", lat: 39.05, lon: 66.83, note: "Tug‘ilgan joyi" }, { name: "Balx", lat: 36.76, lon: 66.9, note: "1370-yil qurultoy" },
      { name: "Terek", lat: 43.6, lon: 46.0, note: "1395-yil, To‘xtamish" }, { name: "Anqara", lat: 39.93, lon: 32.86, note: "1402-yil jangi" }, { name: "Dehli", lat: 28.61, lon: 77.21, note: "1398-yil yurish" }, { name: "O‘tror", lat: 42.85, lon: 68.3, note: "1405-yil vafoti" }],
      routes: [[0, 3], [0, 4], [0, 5]], hudud_nomi: "Temuriylar davlati (taxminiy)",
      hudud: [[44, 41], [50, 42.5], [54, 44], [60, 45.5], [66, 45], [72, 44], [75, 41], [73, 37], [71, 34], [67, 30], [62, 25.5], [57, 25.5], [52, 27], [48, 30], [44, 33], [41, 37], [42, 39.5]] },
    { layout: "pictogram", bolim: 4, title: "Raqamlarda", items: [{ value: "35", label: "yil hukmronlik", icon: "calendar" }, { value: "27", label: "mamlakat (an’anaviy hisob)", icon: "flag" }, { value: "3", label: "yirik yurish: 3, 5 va 7 yillik", icon: "swords" }] },
    { layout: "comparison", title: "Ichki va tashqi siyosat", left: { title: "Ichki siyosat", bullets: ["Markazlashgan boshqaruv", "Savdo yo‘llari xavfsizligi", "Shaharsozlik va obodonchilik"] },
      right: { title: "Tashqi siyosat", bullets: ["Oltin O‘rdaga qarshi kurash", "Yevropa davlatlari bilan elchilik aloqalari", "Usmoniylar bilan Anqara jangi"] } },
    { layout: "facts", title: "Bilasizmi?", items: [
      { icon: "brain", fact: "Amir Temur odatdagidan katta — 110 katakli «Temur shaxmati»ni o‘ynashni yaxshi ko‘rgan." },
      { icon: "building-mosque", fact: "Bibixonim masjidi qurilgan davrida Sharqdagi eng ulkan masjidlardan biri bo‘lgan." },
      { icon: "feather", fact: "Kastiliya elchisi Klavixo 1404-yilda Samarqandga kelib, Temur saroyini kundaligida tasvirlagan." },
      { icon: "microscope", fact: "1941-yilda olimlar Go‘ri Amirdagi qabrni o‘rganib, Temurning oqsoqligini tasdiqlashgan." }] },
    { layout: "quote", title: "Amir Temur o‘gitlari", quote: "Kuch — adolatdadir.", author: "Amir Temur", image_query: "Gur-e-Amir", image_prompt: "Gur-e-Amir mausoleum in Samarkand at sunset, detailed educational illustration, no text" },
    { layout: "image", title: "Xulosa", icons: ["flag", "building-castle", "book"], bullets: [
      "Amir Temur tarqoq yerlarni birlashtirib, kuchli markazlashgan davlat barpo etdi.",
      "Uning davrida Samarqand jahonning eng go‘zal shaharlaridan biriga aylandi.",
      "Temuriylar davri ilm-fan va madaniyat yuksalishiga zamin yaratdi."],
      image_query: "Registan", image_prompt: "Registan square Samarkand, detailed educational illustration, no text" },
  ],
  reja: ["Amir Temurning yoshligi", "Markazlashgan davlat tuzilishi", "Davlat boshqaruvi", "Temuriylar davri madaniyati"],
  motivatsiya: { metod: "Zeyngarnik", savol: "Bir yigit 34 yoshida tarqoq yurtni birlashtirdi va 35 yil davomida bitta ham jangda yengilmadi. U qanday qilib bunga erisha oldi? Javobni dars oxirida ochamiz!", javob: "Intizomli qo‘shin (o‘nlik tizimi), aniq qonunlar — «Temur tuzuklari», kuchli razvedka va xalqning tinchlikka intilishi unga g‘alaba keltirdi." },
  interaktiv: [
    { nomi: "«Avtofokus» metodi", joy: 3, topshiriq: "Tasdiqni o‘qing: to‘g‘ri bo‘lsa ko‘k, noto‘g‘ri bo‘lsa qizil kartochkani ko‘taring!", vizual: ["+ Amir Temur 1336-yilda Keshda tug‘ilgan", "- Temurning poytaxti Buxoro bo‘lgan", "+ Balx qurultoyi 1370-yilda bo‘lgan", "- Anqara jangida To‘xtamish yengilgan", "+ «Temur tuzuklari» — davlat boshqaruvi qoidalari"] },
    { nomi: "«6 ta shlyapa» metodi", joy: 8, topshiriq: "Har guruh o‘z shlyapasi rangidagi nuqtai nazardan «Markazlashgan davlat» masalasini 3 daqiqa muhokama qilsin.", vizual: ["1370-yilda Balx qurultoyida oliy hukmdor bo‘ldi", "Xalq tinchlik kelganidan quvondi", "Beklar qarshilik ko‘rsatishi mumkin edi", "Savdo va hunarmandchilik rivojlandi", "Men bo‘lsam yurtda maktablar ochardim", "Markazlashgan davlat yurtni kuchaytirdi"] },
  ],
  reflektsiya: ["Bugun nimani bilib oldim?", "Qaysi fakt meni hayratga soldi?", "Qaysi savol hali tushunarsiz?"],
  uyga_vazifa: "Darslikdagi mavzuni o‘qing va Amir Temur davlati hududini kontur xaritaga tushiring.",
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
  metodlar: ["«Qarmoq»", "«Avtofokus»", "«Aql xaritasi»", "«Puzzle»", "«6 ta shlyapa»", "«Daromad»", "«Zeyngarnik»"],
  jihozlar: ["Tarixiy xarita", "Proyektor va prezentatsiya", "Qizil va ko‘k kartochkalar", "Qog‘oz «pul» kupyuralari", "6 rangli shlyapa (yoki rangli qog‘oz)", "Darslik"],
  tayanch_tushunchalar: ["Qurultoy", "Sohibqiron", "Devon", "Tuzuklar"],
  bosqichlar: [
    { nomi: "Tashkiliy qism va motivatsiya", vaqt: "4 daqiqa", metod: "«Qarmoq», «Daromad»", oqituvchi: "Salomlashadi, «Daromad» qoidasini e’lon qiladi: har to‘g‘ri javob uchun «tanga». Qarmoq savoli: «Bir yigit 34 yoshida tarqoq yurtni birlashtirib, 35 yil davomida bitta ham jangda yengilmagan. U kim va qanday qilib?»", oquvchi: "Taxminlarini aytadi, qiziqish bilan mavzuni kutadi" },
    { nomi: "O‘tilgan mavzuni takrorlash", vaqt: "6 daqiqa", metod: "«Avtofokus»", oqituvchi: "6 ta tasdiq o‘qiydi (masalan: «Chig‘atoy ulusi XIV asrda ikkiga bo‘linib ketgan»); xato ko‘p bo‘lgan tasdiqni qayta tushuntiradi", oquvchi: "To‘g‘ri bo‘lsa ko‘k, noto‘g‘ri bo‘lsa qizil kartochka ko‘taradi" },
    { nomi: "Yangi mavzu bayoni", vaqt: "15 daqiqa", metod: "«Puzzle», «Aql xaritasi»", oqituvchi: "Mavzu matnini 4 bo‘lakka bo‘lib guruhlarga beradi: 1) siyosiy vaziyat, 2) Temurning yoshligi, 3) Balx qurultoyi, 4) boshqaruv tizimi. So‘ng doskada umumiy aql xaritasini chizdiradi", oquvchi: "Guruhda o‘z bo‘lagini o‘rganadi, boshqalarga tushuntiradi va aql xaritasiga o‘z tarmog‘ini qo‘shadi" },
    { nomi: "Mustahkamlash", vaqt: "10 daqiqa", metod: "«6 ta shlyapa»", oqituvchi: "Guruhlarga shlyapa ranglarini tarqatadi va «Markazlashgan davlat tuzilishi» masalasini 6 nuqtai nazardan tahlil qildiradi", oquvchi: "Oq — faktlar, qizil — his-tuyg‘u, qora — qiyinchiliklar, sariq — yutuqlar, yashil — g‘oya, ko‘k — xulosa bo‘yicha fikr bildiradi" },
    { nomi: "Baholash", vaqt: "5 daqiqa", metod: "«Daromad»", oqituvchi: "O‘quvchilar to‘plagan «tangalar»ni sanatadi, eng ko‘p «daromad» qilganlarni rag‘batlantiradi va baholaydi", oquvchi: "«Daromad»ini sanaydi, o‘z natijasini biladi" },
    { nomi: "Uyga vazifa", vaqt: "5 daqiqa", metod: "«Zeyngarnik»", oqituvchi: "Uyga vazifa beradi va «ochiq savol» qoldiradi: «Temur nima uchun poytaxt qilib aynan Samarqandni tanladi? Javobni keyingi darsda ochamiz»", oquvchi: "Uyga vazifani yozib oladi, ochiq savol ustida o‘ylaydi" },
  ],
  yangi_mavzu: "XIV asrning o‘rtalarida Movarounnahr tarqoq bekliklarga bo‘linib ketgan edi. Mo‘g‘ul xonlarining o‘zaro kurashlari xalqning ahvolini og‘irlashtirgan, savdo va hunarmandchilik tanazzulga yuz tutgan edi.\n\nAna shunday sharoitda tarix maydoniga Amir Temur chiqdi. U 1336-yilda Kesh yaqinidagi Xo‘ja Ilg‘or qishlog‘ida tug‘ilgan. Yoshligidan harbiy ishni puxta egallagan Temur mo‘g‘ullarga qarshi kurashda tez orada mashhur bo‘ldi.\n\n1370-yilda Balxda o‘tkazilgan qurultoyda Amir Temur Movarounnahrning oliy hukmdori etib saylandi. Samarqand davlat poytaxtiga aylandi.\n\n(Namunada qisqartirilgan. Haqiqiy ishlanmada bu qism 5–8 xatboshidan iborat bo‘ladi.)",
  mustahkamlash: ["Amir Temur qachon va qayerda oliy hukmdor etib saylangan?", "Markazlashgan davlat tuzilishining sabablarini ayting.", "Davlat boshqaruvi tizimini sxema shaklida chizing."],
  uyga_vazifa: "Darslikdagi mavzuni o‘qish, Amir Temur davlati hududini kontur xaritaga tushirish.",
  baholash: "Darsda faol qatnashgan o‘quvchilar og‘zaki javoblari va guruh ishi natijasiga ko‘ra baholanadi.",
  metodlar_tavsifi: [
    { nomi: "«Qarmoq» metodi", bosqich: "Dars boshi / motivatsiya", vaqt: "3 daqiqa", vizual: ["Bir yigit 34 yoshida tarqoq yurtni birlashtirdi va 35 yil davomida bitta ham jangda yengilmadi. U kim va bunga qanday erishdi?"], qadamlar: ["Mavzu nomini aytmay, doskaga savolni yozing", "2-3 o‘quvchining taxminini tinglang", "Javobni aytmay, mavzuni e’lon qiling", "Dars oxirida savolga qayting"], qollash: "Mavzu nomi aytilmaydi — avval hayratlanarli savol beriladi. Bu o‘quvchilarni darsning birinchi daqiqasidanoq qiziqtiradi." },
    { nomi: "«Avtofokus» metodi", bosqich: "O‘tilgan mavzuni takrorlash", vaqt: "6 daqiqa", vizual: ["+ Chig‘atoy ulusi XIV asrda ikkiga bo‘lingan", "- Amir Temur Buxoroda tug‘ilgan", "+ Movarounnahrda bekliklar o‘zaro kurashgan", "- Mo‘g‘ullar Movarounnahrni XV asrda bosib olgan", "+ Kesh — hozirgi Shahrisabz"], qadamlar: ["Har o‘quvchiga qizil va ko‘k kartochka bering", "Tasdiqlarni birma-bir o‘qing", "Butun sinf bir vaqtda kartochka ko‘taradi", "Xato ko‘p bo‘lgan tasdiqni qayta tushuntiring"], qollash: "Butun sinfning bilimi bir zumda ko‘rinadi, hech kim chetda qolmaydi." },
    { nomi: "«Puzzle» metodi", bosqich: "Yangi mavzu", vaqt: "15 daqiqa", vizual: ["Siyosiy vaziyat: tarqoq bekliklar va urushlar", "Yoshligi: Kesh, harbiy mahorat", "Qurultoy: 1370-yil, Balx", "Boshqaruv: devon, «Temur tuzuklari»"], qadamlar: ["Mavzu matnini 4 bo‘lakka bo‘lib guruhlarga bering", "Har guruh 5 daqiqa o‘z bo‘lagini o‘rganadi", "Guruh vakillari sinfga tushuntiradi", "Bo‘laklar doskada yaxlit sxemaga yig‘iladi"], qollash: "Har guruh mavzuning bir qismiga «mutaxassis» bo‘ladi va boshqalarga o‘rgatadi." },
    { nomi: "«6 ta shlyapa» metodi", bosqich: "Mustahkamlash", vaqt: "10 daqiqa", vizual: ["1370-yilda Balx qurultoyida oliy hukmdor bo‘ldi", "Xalq tinchlik kelganidan quvondi", "Beklar qarshilik ko‘rsatishi mumkin edi", "Savdo va hunarmandchilik rivojlandi", "Men bo‘lsam yurtda maktablar ochardim", "Markazlashgan davlat yurtni kuchaytirdi"], qadamlar: ["Guruhlarga rangli shlyapa (yoki qog‘oz) tarqating", "Har guruh o‘z nuqtai nazaridan 3 daqiqa o‘ylaydi", "Guruhlar navbat bilan fikr aytadi", "Ko‘k shlyapa umumiy xulosa chiqaradi"], qollash: "Bitta masala oltita nuqtai nazardan ko‘rib chiqiladi — o‘quvchilar tanqidiy fikrlashni o‘rganadi." },
    { nomi: "«Daromad» metodi", bosqich: "Baholash va rag‘bat", vaqt: "butun dars", vizual: ["To‘g‘ri javob — 1 tanga", "To‘liq, dalilli javob — 2 tanga", "Guruh g‘oliblari — 3 tanga", "Yangi savol tuzish — 1 tanga", "«Yordam kartasi» narxi — 2 tanga"], qadamlar: ["Dars boshida qoidani e’lon qiling", "Dars davomida qog‘oz tangalarni tarqating", "Oxirida har kim «daromad»ini sanaydi", "Eng ko‘p to‘plagan 3 o‘quvchini rag‘batlantiring"], qollash: "O‘quvchilar butun dars davomida faol bo‘ladi, baholash esa shaffof va qiziqarli bo‘ladi." },
  ],
  aql_xaritasi: { markaz: "Amir Temur davlati", tarmoqlar: [{ nomi: "Boshqaruv", izoh: "Devon va vazirlar" }, { nomi: "Qo‘shin", izoh: "O‘nlik tizimi" }, { nomi: "Poytaxt", izoh: "Samarqand" }, { nomi: "Qonunlar", izoh: "«Temur tuzuklari»" }, { nomi: "Savdo", izoh: "Buyuk ipak yo‘li" }, { nomi: "Madaniyat", izoh: "Me’moriy obidalar" }] },
  tarqatma_savollar: ["Davlat boshqaruvi tizimining sxemasini chizing.", "Amir Temur qo‘shinining tuzilishini tushuntiring.", "Samarqanddagi bunyodkorlik ishlariga misollar keltiring.", "Markazlashgan davlatning afzalliklarini ayting."],
  baholash_mezonlari: [{ baho: "5 (a’lo)", mezon: "Sanalar va voqealarni aniq biladi, sabab-oqibatni tushuntira oladi" }, { baho: "4 (yaxshi)", mezon: "Asosiy faktlarni biladi, 1-2 xatoga yo‘l qo‘yadi" }, { baho: "3 (qoniqarli)", mezon: "Mavzu haqida umumiy tasavvurga ega" }, { baho: "2", mezon: "Asosiy faktlarni bilmaydi" }],
  reflektsiya: ["Bugun nimani bilib oldim?", "Qaysi fakt eng qiziq bo‘ldi?", "Qaysi savol menga hali tushunarsiz?"],
  muhim: ["1370-yil — Balx qurultoyi", "Poytaxt — Samarqand", "«Temur tuzuklari» — davlat boshqaruvi qoidalari"],
  image_query: "Timur",
  infographics: [{ type: "cause_effect", title: "Markazlashgan davlat tuzilishi", causes: ["Mo‘g‘ul xonlarining o‘zaro urushlari", "Bekliklarning tarqoqligi", "Xalqning tinchlikka intilishi"], event: "1370-yil: Amir Temur davlati", effects: ["Yagona davlat barpo bo‘ldi", "Savdo va hunarmandchilik rivojlandi", "Samarqand poytaxtga aylandi"] }, { type: "process", title: "Hokimiyatga yo‘l", steps: ["Kesh hokimi", "Samarqandni egallash", "Balx qurultoyi", "Saltanat barpo etish"] }, { type: "compare", title: "Ikki buyuk jang", columns: ["Mezon", "Terek jangi", "Anqara jangi"], rows: [["Yili", "1395", "1402"], ["Raqib", "To‘xtamishxon", "Boyazid Yildirim"], ["Natijasi", "Oltin O‘rda zaiflashdi", "Usmoniylar mag‘lub bo‘ldi"]] }]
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
    tables: [{ after: "s0_0", title: "Temuriylar davrida qurilgan yirik obidalar", columns: ["Obida", "Shahar", "Qurilgan yili"], rows: [["Oqsaroy", "Shahrisabz", "1380–1404"], ["Bibixonim masjidi", "Samarqand", "1399–1404"], ["Go‘ri Amir", "Samarqand", "1403–1404"], ["Ulug‘bek madrasasi", "Samarqand", "1417–1420"]] }],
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

export const GAME_SAMPLES = {
  muzey: { title: "Amir Temur davlati", subtitle: "Amir Temur davlatining tashkil topishi (XIV–XV asrlar)", items: [
    { name: "Temur tuzuklari", emoji: "📜", v: 100, q: "«Temur tuzuklari» qanday asar?", options: ["Davlat boshqaruvi qoidalari", "She'rlar devoni", "Tibbiyot kitobi", "Astronomik jadval"], answer: 0, note: "Unda davlatni boshqarish va qo'shin tuzish qoidalari bayon etilgan." },
    { name: "Ko'k saroy", emoji: "🏰", v: 100, q: "Amir Temur poytaxti qaysi shahar edi?", options: ["Buxoro", "Samarqand", "Termiz", "Xiva"], answer: 1, note: "1370-yildan Samarqand poytaxt bo'lgan." },
    { name: "Temur tangasi", emoji: "🪙", v: 100, q: "Amir Temur qaysi yili tug'ilgan?", options: ["1320", "1336", "1360", "1370"], answer: 1, note: "Kesh yaqinidagi Xo'ja Ilg'or qishlog'ida tug'ilgan." },
    { name: "Bibixonim gumbazi", emoji: "🕌", v: 100, q: "Bibixonim masjidi qaysi shaharda?", options: ["Samarqand", "Shahrisabz", "Hirot", "Buxoro"], answer: 0, note: "Hindiston yurishidan so'ng qurila boshlangan." },
    { name: "Balx qurultoyi yorlig'i", emoji: "📯", v: 200, q: "Qaysi yili Balxda qurultoy bo'lib, Temur oliy hukmdor etib saylandi?", options: ["1360", "1365", "1370", "1380"], answer: 2, note: "Qurultoyda u Movarounnahrning amiri deb e'lon qilindi." },
    { name: "Jangchi dubulg'asi", emoji: "⛑️", v: 200, q: "Temur qo'shini qanday tizimda tuzilgan?", options: ["Uchlik", "O'nlik", "Beshlik", "Yigirmalik"], answer: 1, note: "O'nlik, yuzlik, minglik va tumanlarga bo'lingan." },
    { name: "Oq saroy peshtoqi", emoji: "🏛", v: 200, q: "Oq saroy qaysi shaharda qurilgan?", options: ["Samarqand", "Shahrisabz", "Toshkent", "Termiz"], answer: 1, note: "Peshtoqidagi yozuv: «Qudratimizni ko'rmoqchi bo'lsang, binolarimizga boq»." },
    { name: "Karvon qo'ng'irog'i", emoji: "🔔", v: 200, q: "Temur davrida qaysi savdo yo'li qayta jonlandi?", options: ["Buyuk ipak yo'li", "Qahrabo yo'li", "Choy yo'li", "Tuz yo'li"], answer: 0, note: "Savdogarlar uchun karvonsaroylar qurilgan." },
    { name: "Anqara jangi xaritasi", emoji: "🗺️", v: 300, q: "1402-yilgi Anqara jangida Temur kimni yengdi?", options: ["To'xtamishni", "Boyazid Yildirimni", "Misr sultonini", "Dehli sultonini"], answer: 1, note: "Bu g'alaba Yevropani Usmoniylar xavfidan vaqtincha qutqardi." },
    { name: "Terek daryosi toshi", emoji: "🪨", v: 300, q: "1395-yilda Terek daryosi bo'yida Temur kimni tor-mor etdi?", options: ["Boyazidni", "To'xtamishni", "Ulug'bekni", "Husayn Boyqaroni"], answer: 1, note: "Shundan so'ng Oltin O'rda zaiflashdi." },
    { name: "Elchi maktubi", emoji: "✉️", v: 300, q: "Temur saroyiga elchi bo'lib kelgan ispan Klavixo qaysi davlatdan edi?", options: ["Fransiya", "Kastiliya", "Angliya", "Venetsiya"], answer: 1, note: "Rui Gonsales de Klavixo 1404-yilda Samarqandga kelgan." },
    { name: "Go'ri Amir maqbarasi", emoji: "⚱️", v: 300, q: "Amir Temur qayerda vafot etgan?", options: ["Samarqandda", "O'trorda", "Keshda", "Hirotda"], answer: 1, note: "1405-yilda Xitoy yurishi chog'ida O'trorda vafot etgan." }] },
  yashirin: { title: "Amir Temur davlati", subtitle: "Amir Temur davlatining tashkil topishi", words: [
    { word: "Samarqand", clue: "Temur davlatining poytaxti" }, { word: "Qurultoy", clue: "1370-yilda Balxda o'tgan kengash" },
    { word: "Tuzuklar", clue: "Davlat boshqaruvi qoidalari jamlangan asar: «Temur …»" }, { word: "Kesh", clue: "Temur tug'ilgan joy (hozirgi Shahrisabz)" },
    { word: "Anqara", clue: "1402-yilgi mashhur jang bo'lgan joy" }, { word: "O'tror", clue: "Temur vafot etgan shahar" },
    { word: "Boyazid", clue: "Anqara jangida yengilgan Usmoniy sulton" }, { word: "Klavixo", clue: "Samarqandga kelgan ispan elchisi" },
    { word: "Mirzo", clue: "Temur avlodlarining unvoni" }, { word: "Shoh", clue: "Shohrux … — Temurning o'g'li" }] },
  plitka: { title: "Amir Temur davlati", subtitle: "Amir Temur davlatining tashkil topishi", words: [
    { word: "Samarqand", clue: "Amir Temur davlatining poytaxti", hints: ["Zarafshon vodiysida joylashgan", "Registon maydoni shu yerda"], note: "Temur uni «yer yuzining sayqali» qilishni maqsad qilgan." },
    { word: "Qurultoy", clue: "Davlat boshlig'ini saylagan kengash", hints: ["1370-yil, Balx", "Turkiy-mo'g'ul an'anasi"], note: "" },
    { word: "Shahrisabz", clue: "Oq saroy qurilgan shahar", hints: ["Qadimgi nomi — Kesh", "Temurning vatani"], note: "" },
    { word: "Tuzuklar", clue: "«Temur …» — boshqaruv qoidalari", hints: ["Ko'plik shaklida", "Davlat qonunlari to'plami"], note: "" },
    { word: "Ulug'bek", clue: "Temurning olim nabirasi", hints: ["Rasadxona qurdirgan", "Shohruxning o'g'li"], note: "" },
    { word: "Karvonsaroy", clue: "Savdogarlar tunab qoladigan bino", hints: ["Yo'l bo'yida quriladi", "Buyuk ipak yo'lida ko'p bo'lgan"], note: "" },
    { word: "Anqara", clue: "1402-yilgi buyuk jang joyi", hints: ["Hozirgi Turkiya poytaxti", "Boyazid shu yerda yengilgan"], note: "" },
    { word: "Madrasa", clue: "O'rta asrlardagi oliy o'quv yurti", hints: ["Registonda uchtasi bor", "Ilm o'rgatiladigan bino"], note: "" }] },
  kimmen: { title: "Temuriylar davri shaxslari", subtitle: "Amir Temur va temuriylar davri", persons: [
    { name: "Amir Temur", clues: ["Men XIV asrda Movarounnahrda yashaganman.", "Men 1370-yilda Balxdagi qurultoyda oliy hukmdor etib saylanganman.", "Men 1402-yilda Anqara jangida Boyazid Yildirimni yengganman.", "Mening «Tuzuklarim» bor, poytaxtim — Samarqand."], note: "1336–1405-yillarda yashagan." },
    { name: "Mirzo Ulug'bek", clues: ["Men hukmdor bo'lsam ham, ko'proq olim sifatida tanilganman.", "Men Shohrux Mirzoning o'g'liman.", "Men 1018 ta yulduz o'rnini aniqlaganman.", "Samarqanddagi mashhur rasadxonani men qurdirganman."], note: "«Ziji Ko'ragoniy» asari muallifi." },
    { name: "Alisher Navoiy", clues: ["Men Hirotda yashab ijod qilganman.", "Men Husayn Boyqaroning do'sti va vaziri bo'lganman.", "Men «Muhokamat ul-lug'atayn» asarini yozganman.", "«Xamsa» dostonlarining muallifiman."], note: "O'zbek mumtoz adabiyotining asoschisi." },
    { name: "Shohrux Mirzo", clues: ["Men Amir Temurning kenja o'g'liman.", "Mening davrimda poytaxt Hirotga ko'chgan.", "Mening rafiqam Gavharshodbegim edi.", "Mirzo Ulug'bek mening o'g'lim."], note: "1409–1447-yillarda hukmronlik qilgan." },
    { name: "Husayn Boyqaro", clues: ["Men temuriylar sulolasining so'nggi yirik hukmdorlaridan biriman.", "Mening saroyim ilm-fan va san'at markazi bo'lgan.", "Men Alisher Navoiyning yaqin do'stiman.", "Men Hirotda hukmronlik qilganman."], note: "1469–1506-yillarda hukmronlik qilgan." },
    { name: "Kamoliddin Behzod", clues: ["Men san'at sohasida mashhur bo'lganman.", "Men Hirotda tug'ilganman.", "Men kitoblarga rasmlar chizganman.", "Men Sharq miniatyura maktabining eng mashhur ustasiman."], note: "XV–XVI asrlarda yashagan." }] },

  kim: OYIN,
  bellashuv: { title: "Amir Temur davlati", subtitle: "Amir Temur davlatining tashkil topishi (XIV–XV asrlar)", categories: [
    { name: "Sanalar", questions: [{ v: 100, q: "Amir Temur qaysi yili tug'ilgan?", a: "1336-yilda" }, { v: 200, q: "Balx qurultoyi qaysi yili bo'lgan?", a: "1370-yilda" }, { v: 300, q: "Anqara jangi qaysi yili bo'lgan?", a: "1402-yilda" }, { v: 400, q: "Terek daryosi bo'yidagi jang qaysi yili bo'lgan?", a: "1395-yilda" }, { v: 500, q: "Amir Temur qaysi yili vafot etgan?", a: "1405-yilda" }] },
    { name: "Shaxslar", questions: [{ v: 100, q: "Amir Temurning otasi kim edi?", a: "Muhammad Tarag'ay" }, { v: 200, q: "Oltin O'rda xoni, avval Temurdan yordam olib, keyin xiyonat qilgan kim?", a: "To'xtamishxon" }, { v: 300, q: "Anqara jangida mag'lub bo'lgan Usmoniylar sultoni kim?", a: "Boyazid Yildirim" }, { v: 400, q: "Samarqandga kelgan Ispaniya elchisi kim?", a: "Rui Gonsales de Klavixo" }, { v: 500, q: "Go'ri Amir dastlab kim uchun qurilgan edi?", a: "Nabirasi Muhammad Sulton uchun" }] },
    { name: "Shaharlar", questions: [{ v: 100, q: "Davlat poytaxti qaysi shahar edi?", a: "Samarqand" }, { v: 200, q: "Amir Temur tug'ilgan joy qaysi shahar yaqinida?", a: "Kesh (Shahrisabz)" }, { v: 300, q: "Amir Temur qaysi shaharda vafot etgan?", a: "O'trorda" }, { v: 400, q: "Oqsaroy qaysi shaharda qurilgan?", a: "Shahrisabzda" }, { v: 500, q: "Oltin O'rda poytaxti qaysi shahar edi?", a: "Saroy Berka" }] },
    { name: "Me'morchilik", questions: [{ v: 100, q: "Amir Temur dafn etilgan maqbara qanday ataladi?", a: "Go'ri Amir" }, { v: 200, q: "Samarqanddagi ulkan jome masjidi nomi?", a: "Bibixonim masjidi" }, { v: 300, q: "Shahrisabzdagi Temur saroyi qanday ataladi?", a: "Oqsaroy" }, { v: 400, q: "Bibixonim masjidi qurilishida qaysi hayvonlardan foydalanilgan?", a: "Hindistondan keltirilgan fillardan" }, { v: 500, q: "Temuriylar me'morchiligining o'ziga xos belgisi nima?", a: "Ko'k koshinli ulkan gumbazlar" }] },
    { name: "Atamalar", questions: [{ v: 100, q: "Hukmdorni saylaydigan katta kengash nima deb ataladi?", a: "Qurultoy" }, { v: 200, q: "Amir Temurning «baxtli yulduzlar ostida tug'ilgan» degan unvoni?", a: "Sohibqiron" }, { v: 300, q: "Davlat boshqaruvi qoidalari jamlangan asar?", a: "Temur tuzuklari" }, { v: 400, q: "Davlat ishlarini boshqaruvchi oliy idora?", a: "Devon" }, { v: 500, q: "Qo'shindagi 10 ming kishilik bo'linma nima deb atalgan?", a: "Tuman" }] },
  ] },
  arqon: { title: "Amir Temur davlati", subtitle: "Amir Temur davlatining tashkil topishi", questions: [
    { q: "Amir Temur qaysi yili tug'ilgan?", options: ["1336", "1370", "1395", "1405"], answer: 0, note: "Kesh yaqinidagi Xo'ja Ilg'or qishlog'ida." },
    { q: "Davlat poytaxti?", options: ["Buxoro", "Samarqand", "Xiva", "Termiz"], answer: 1, note: "1370-yildan Samarqand poytaxt bo'lgan." },
    { q: "Balx qurultoyi yili?", options: ["1360", "1365", "1370", "1380"], answer: 2, note: "Temur oliy hukmdor etib saylangan." },
    { q: "Anqara jangi yili?", options: ["1395", "1398", "1400", "1402"], answer: 3, note: "Boyazid Yildirim mag'lub bo'lgan." },
    { q: "Amir Temur qayerda vafot etgan?", options: ["O'trorda", "Keshda", "Balxda", "Samarqandda"], answer: 0, note: "1405-yil fevralida." },
    { q: "To'xtamishxon qaysi davlat xoni?", options: ["Usmoniylar", "Oltin O'rda", "Dehli", "Min"], answer: 1, note: "Temur yordamida taxtga chiqqan." },
    { q: "Temur dafn etilgan maqbara?", options: ["Oqsaroy", "Shohizinda", "Go'ri Amir", "Registon"], answer: 2, note: "Samarqanddagi Go'ri Amir." },
    { q: "Hukmdor saylanadigan kengash?", options: ["Devon", "Kurultoy", "Tuman", "Qurultoy"], answer: 3, note: "Qurultoy — oliy kengash." },
  ] },
  krossvord: { title: "Amir Temur davlati", subtitle: "Amir Temur davlatining tashkil topishi", words: [
    { word: "Samarqand", clue: "Amir Temur davlatining poytaxti" }, { word: "Qurultoy", clue: "Hukmdorni saylaydigan katta kengash" },
    { word: "Sohibqiron", clue: "Amir Temurning faxriy unvoni" }, { word: "Anqara", clue: "1402-yilgi mashhur jang bo'lgan joy" },
    { word: "O‘tror", clue: "Amir Temur vafot etgan shahar" }, { word: "Tuzuklar", clue: "Davlat boshqaruvi qoidalari jamlangan asar" },
    { word: "Devon", clue: "Davlat ishlarini boshqaruvchi oliy idora" }, { word: "Balx", clue: "1370-yilgi qurultoy o'tgan shahar" },
    { word: "Oqsaroy", clue: "Shahrisabzdagi Temur saroyi" }, { word: "Tuman", clue: "10 ming kishilik qo'shin bo'linmasi" },
  ] },
  mojiza: { title: "Amir Temur davlati", subtitle: "Amir Temur davlatining tashkil topishi", rounds: [
    { word: "Qurultoy", clue: "1370-yilda Balxda o'tgan, Amir Temurni oliy hukmdor etib saylagan kengash qanday ataladi?", note: "Qurultoy — muhim masalalar hal qilinadigan oliy kengash." },
    { word: "Sohibqiron", clue: "«Baxtli yulduzlar kelishgan paytda tug'ilgan» ma'nosini anglatuvchi, Amir Temurga berilgan unvon?", note: "Bu unvon uning g'alabalari sababli mashhur bo'lgan." },
    { word: "Samarqand", clue: "Amir Temur «dunyoning eng go'zal shahri»ga aylantirishni orzu qilgan poytaxt?", note: "Samarqand 1370-yildan poytaxt bo'lgan." },
  ] },
  togri: { title: "Amir Temur davlati", subtitle: "Amir Temur davlatining tashkil topishi", items: [
    { s: "Amir Temur 1336-yilda tug'ilgan.", t: true, note: "Kesh yaqinidagi Xo'ja Ilg'or qishlog'ida." },
    { s: "Amir Temur davlatining poytaxti Buxoro bo'lgan.", t: false, note: "Poytaxt Samarqand bo'lgan." },
    { s: "Anqara jangida Amir Temur Boyazid Yildirim ustidan g'alaba qozongan.", t: true, note: "1402-yilda." },
    { s: "Amir Temur Samarqandda vafot etgan.", t: false, note: "U O'trorda vafot etgan, Samarqandda dafn etilgan." },
    { s: "1370-yilda Balxda qurultoy o'tkazilgan.", t: true, note: "Unda Amir Temur oliy hukmdor etib saylangan." },
    { s: "To'xtamishxon Usmoniylar sultoni bo'lgan.", t: false, note: "To'xtamishxon — Oltin O'rda xoni." },
    { s: "Oqsaroy Shahrisabzda qurilgan.", t: true, note: "Amir Temurning ona yurtidagi saroy." },
    { s: "Go'ri Amir maqbarasi Buxoroda joylashgan.", t: false, note: "Go'ri Amir Samarqandda." },
  ] },
  kartochka: { title: "Amir Temur davlati", subtitle: "Amir Temur davlatining tashkil topishi", cards: [
    { front: "1336", back: "Amir Temur Kesh yaqinidagi Xo'ja Ilg'or qishlog'ida tug'ildi." },
    { front: "1370", back: "Balx qurultoyida Amir Temur oliy hukmdor etib saylandi." },
    { front: "Qurultoy", back: "Hukmdorni saylaydigan va muhim masalalarni hal qiladigan oliy kengash." },
    { front: "Sohibqiron", back: "Amir Temurning unvoni: «baxtli yulduzlar ostida tug'ilgan»." },
    { front: "1402", back: "Anqara jangi: Usmoniylar sultoni Boyazid Yildirim mag'lub bo'ldi." },
    { front: "Temur tuzuklari", back: "Davlat boshqaruvi va harbiy ish qoidalari bayon etilgan asar." },
    { front: "Go'ri Amir", back: "Samarqanddagi maqbara, Amir Temur shu yerda dafn etilgan." },
    { front: "1405", back: "Amir Temur Xitoy yurishi chog'ida O'trorda vafot etdi." },
  ] },
};

// Yangi o'yinlar: savollar arqon namunasidan, juftlik va voqealar alohida

GAME_SAMPLES.moslash = { title: "Amir Temur va temuriylar", subtitle: "Shaxslar, joylar va sanalar", pairs: [
  { a: "Amir Temur tug'ilgan yil", b: "1336-yil" },
  { a: "Balx qurultoyi", b: "1370-yil, Temur oliy hukmdor" },
  { a: "Anqara jangi (1402)", b: "Boyazid Yildirim mag'lub bo'ldi" },
  { a: "Terek daryosi bo'yidagi jang", b: "To'xtamishxon ustidan g'alaba" },
  { a: "Ruy Gonsales de Klavixo", b: "Kastiliya qirolining elchisi" },
  { a: "Mirzo Ulug'bek", b: "Samarqanddagi rasadxona" },
  { a: "Bibixonim", b: "Samarqanddagi jome masjidi" },
  { a: "Oqsaroy", b: "Shahrisabzdagi saroy" },
  { a: "Go'ri Amir", b: "Temuriylar maqbarasi" },
  { a: "«Temur tuzuklari»", b: "Davlat boshqaruvi qoidalari" },
  { a: "Shohrux Mirzo", b: "Poytaxtni Hirotga ko'chirdi" },
  { a: "Alisher Navoiy", b: "«Xamsa» muallifi" },
  { a: "Zahiriddin Muhammad Bobur", b: "«Boburnoma» muallifi" },
  { a: "Ali Qushchi", b: "Ulug'bekning shogirdi, astronom" },
  { a: "Amir Temur vafoti", b: "1405-yil, O'trorda" },
] };
GAME_SAMPLES.xronologiya = { title: "Temuriylar davri", subtitle: "Amir Temur va temuriylar davri voqealari", events: [
  { text: "Amir Temur tug'ildi", label: "1336-yil", n: 1336 },
  { text: "Balx qurultoyida oliy hukmdor etib saylandi", label: "1370-yil", n: 1370 },
  { text: "«Uch yillik» yurish boshlandi", label: "1386-yil", n: 1386 },
  { text: "Qunduzcha jangida To'xtamishga zarba berildi", label: "1391-yil", n: 1391 },
  { text: "Terek daryosi bo'yidagi jang", label: "1395-yil", n: 1395 },
  { text: "Hindiston yurishi", label: "1398-yil", n: 1398 },
  { text: "Bibixonim masjidi qurila boshlandi", label: "1399-yil", n: 1399 },
  { text: "Anqara jangi: Boyazid Yildirim asir olindi", label: "1402-yil", n: 1402 },
  { text: "Klavixo Samarqandga keldi", label: "1404-yil", n: 1404 },
  { text: "Amir Temur O'trorda vafot etdi", label: "1405-yil", n: 1405 },
  { text: "Shohrux Mirzo hokimiyatni egalladi", label: "1409-yil", n: 1409 },
  { text: "Samarqandda Ulug'bek madrasasi qurildi", label: "1417–1420", n: 1418 },
  { text: "Ulug'bek rasadxonasi qurildi", label: "1428–1429", n: 1428 },
  { text: "Ulug'bek taxtga o'tirdi", label: "1447-yil", n: 1447 },
  { text: "Mirzo Ulug'bek halok bo'ldi", label: "1449-yil", n: 1449 },
] };
GAME_SAMPLES.test = { title: "Hujayra tuzilishi", subtitle: "Biologiya · hujayra va uning qismlari", questions: [
  { q: "Hujayraning irsiy axboroti asosan qayerda saqlanadi?", options: ["Yadroda", "Vakuolada", "Hujayra devorida", "Sitoplazma suyuqligida"], answer: 0, note: "Yadroda DNK joylashgan — u hujayraning irsiy axborotini saqlaydi va hayot faoliyatini boshqaradi." },
  { q: "Fotosintez hujayraning qaysi qismida boradi?", options: ["Mitoxondriyada", "Xloroplastda", "Ribosomada", "Yadroda"], answer: 1, note: "Xloroplastlarda xlorofill bor: u yorug'lik energiyasini tutib, karbonat angidrid va suvdan organik modda hosil qiladi." },
  { q: "Hujayraning «energiya stansiyasi» deb qaysi organoid ataladi?", options: ["Golji apparati", "Lizosoma", "Mitoxondriya", "Vakuola"], answer: 2, note: "Mitoxondriyalarda organik moddalar parchalanib, hujayra uchun zarur energiya (ATF) hosil bo'ladi." },
  { q: "Oqsil sintezi qaysi organoidda amalga oshadi?", options: ["Ribosomada", "Xloroplastda", "Vakuolada", "Hujayra devorida"], answer: 0, note: "Ribosomalar aminokislotalardan oqsil zanjirini yig'adi — har bir hujayrada ular juda ko'p." },
  { q: "Qaysi tuzilma o'simlik hujayrasida bor, hayvon hujayrasida yo'q?", options: ["Hujayra membranasi", "Yadro", "Sellyulozali hujayra devori", "Ribosoma"], answer: 2, note: "O'simlik hujayrasini sellyulozali qattiq devor o'rab turadi; hayvon hujayrasida faqat membrana bor." },
  { q: "Hujayra ichidagi yarim suyuq muhit nima deb ataladi?", options: ["Sitoplazma", "Plazma", "Xromatin", "Vakuola shirasi"], answer: 0, note: "Sitoplazmada barcha organoidlar joylashadi va unda ko'plab kimyoviy jarayonlar boradi." },
  { q: "Hujayrani birinchi bo'lib mikroskopda kim kuzatgan?", options: ["Charlz Darvin", "Robert Guk", "Lui Paster", "Gregor Mendel"], answer: 1, note: "1665-yilda Robert Guk po'kak kesmasini mikroskopda ko'rib, mayda kataklarni «hujayra» deb atagan." },
  { q: "Hujayra membranasining asosiy vazifasi qaysi?", options: ["Irsiy axborotni saqlash", "Moddalar o'tishini boshqarish", "Fotosintez qilish", "Oqsil sintezlash"], answer: 1, note: "Membrana hujayraga qaysi moddalar kirib-chiqishini tanlab o'tkazadi va uni tashqi muhitdan ajratib turadi." },
] };
GAME_SAMPLES.gaptuz = { title: "Ot so'z turkumi", subtitle: "Ona tili · otlar haqida asosiy qoidalar", sentences: [
  { s: "Ot shaxs yoki narsaning nomini bildiradi", note: "Otlar kim? nima? qayer? so'roqlariga javob bo'ladi." },
  { s: "Atoqli otlar bosh harf bilan yoziladi", note: "Masalan: Toshkent, Amudaryo, Nodira." },
  { s: "Otlar birlik va ko'plik shaklida qo'llanadi", note: "Ko'plik -lar qo'shimchasi bilan yasaladi: kitob — kitoblar." },
  { s: "Kelishik qo'shimchalari otni boshqa so'zlarga bog'laydi", note: "O'zbek tilida oltita kelishik bor." },
  { s: "Turdosh otlar bir xil narsalarning umumiy nomidir", note: "Masalan: daryo, shahar, o'quvchi." },
  { s: "Egalik qo'shimchasi narsaning kimga qarashli ekanini bildiradi", note: "kitob-im, kitob-ing, kitob-i." },
] };
GAME_SAMPLES.boshjoy = { title: "Present Simple", subtitle: "Ingliz tili · hozirgi oddiy zamon", items: [
  { s: "She ___ to school every day.", options: ["goes", "go", "going", "gone"], answer: 0, note: "He, she, it bilan fe'lga -s / -es qo'shiladi: go → goes." },
  { s: "They ___ football on Sundays.", options: ["plays", "play", "playing", "played"], answer: 1, note: "I, you, we, they bilan fe'l o'zgarmaydi: they play." },
  { s: "My father ___ coffee in the morning.", options: ["drink", "drinking", "drinks", "drank"], answer: 2, note: "My father = he, shuning uchun drinks." },
  { s: "___ you like ice cream?", options: ["Does", "Do", "Is", "Are"], answer: 1, note: "So'roq gapda you bilan Do ishlatiladi." },
  { s: "He ___ not watch TV in the evening.", options: ["do", "is", "are", "does"], answer: 3, note: "Inkor gapda he/she/it bilan does not ishlatiladi." },
  { s: "The sun ___ in the east.", options: ["rise", "rises", "rising", "rose"], answer: 1, note: "Doimiy haqiqatlar Present Simple'da aytiladi: the sun rises." },
  { s: "We ___ English three times a week.", options: ["study", "studies", "studying", "studied"], answer: 0, note: "We bilan fe'l o'zgarmaydi: we study." },
] };

export async function sendGameSampleMenu(env, chatId) {
  const ids = Object.keys(GAMES), rows = [];
  for (let i = 0; i < ids.length; i += 2) rows.push(ids.slice(i, i + 2).map(id => ({ text: `${GAMES[id].icon} ${GAMES[id].label}`, callback_data: `sample:g:${id}` })));
  return tg(env, "sendMessage", { chat_id: chatId, text: "🎮 Qaysi o'yin namunasini ko'rmoqchisiz?\n\n" + ids.map(id => `${GAMES[id].icon} ${GAMES[id].label} — ${GAMES[id].about}`).join("\n"), reply_markup: { inline_keyboard: rows } });
}

const TEST = { title: "Amir Temur davlati", subject: "O‘zbekiston tarixi, 7-sinf", questions: [
  { q: "Amir Temur qaysi yili tug‘ilgan?", options: ["1336-yil", "1370-yil", "1395-yil", "1405-yil"], answer: 0 },
  { q: "Amir Temur qaysi shahardagi qurultoyda oliy hukmdor etib saylangan?", options: ["Samarqand", "Balx", "Buxoro", "Kesh"], answer: 1 },
  { q: "Amir Temur davlatining poytaxti qaysi shahar edi?", options: ["Buxoro", "Termiz", "Samarqand", "Xiva"], answer: 2 },
  { q: "Anqara jangida Amir Temur kim ustidan g‘alaba qozongan?", options: ["To‘xtamishxon", "Dehli sultoni", "Misr sultoni", "Boyazid Yildirim"], answer: 3 },
  { q: "To‘xtamishxon qaysi davlatning xoni edi?", options: ["Oltin O‘rda", "Usmoniylar davlati", "Min imperiyasi", "Dehli sultonligi"], answer: 0 },
  { q: "«Temur tuzuklari» qanday asar?", options: ["She’rlar devoni", "Davlat boshqaruvi qoidalari to‘plami", "Tibbiyot kitobi", "Astronomik jadval"], answer: 1 },
  { q: "Amir Temur qayerda vafot etgan?", options: ["Samarqandda", "Keshda", "O‘trorda", "Balxda"], answer: 2 },
  { q: "Shahrisabzdagi Amir Temur saroyi qanday ataladi?", options: ["Ko‘ksaroy", "Registon", "Go‘ri Amir", "Oqsaroy"], answer: 3 },
  { q: "Qo‘shindagi 10 ming kishilik bo‘linma qanday atalgan?", options: ["Tuman", "Ming", "Yuz", "O‘nlik"], answer: 0 },
  { q: "Amir Temur dafn etilgan maqbara qaysi?", options: ["Shohizinda", "Go‘ri Amir", "Bibixonim", "Oqsaroy"], answer: 1 },
  { type: "moslash", q: "Sana va voqeani moslashtiring.", match: { left: ["1) 1370", "2) 1395", "3) 1402"], right: ["a) Anqara jangi", "b) Balx qurultoyi", "c) Terek jangi"] }, options: ["1-a, 2-b, 3-c", "1-b, 2-c, 3-a", "1-c, 2-a, 3-b", "1-b, 2-a, 3-c"], answer: 1 },
  { type: "sabab", q: "XIV asr o‘rtalarida markazlashgan davlatga ehtiyoj tug‘ilishining asosiy sababi nima edi?", options: ["Tashqi savdoning to‘xtashi", "Bekliklarning tarqoqligi va o‘zaro urushlar", "Aholining ko‘chib ketishi", "Diniy nizolar"], answer: 1 },
  { type: "venn", q: "Eyler-Venn diagrammasining 3-sohasiga qaysi belgi mos keladi?", venn: { A: "Somoniylar davlati", B: "Temuriylar davlati" }, options: ["Poytaxti Buxoro bo‘lgan", "Poytaxti Samarqand bo‘lgan", "Ilm-fan va madaniyat yuksalgan", "Anqara jangida g‘alaba qozongan"], answer: 2 },
  { type: "qiyos", q: "Terek va Anqara janglari uchun qaysi jihat umumiy?", options: ["Ikkalasi ham Samarqandda bo‘lgan", "Ikkalasida ham Amir Temur g‘alaba qozongan", "Ikkalasi ham 1402-yilda bo‘lgan", "Ikkalasida ham raqib To‘xtamish bo‘lgan"], answer: 1 }] };
const TARQATMA = { title: "Amir Temur davlatining tashkil topishi",
  blanks: [{ text: "Amir Temur ______ yilda Kesh yaqinida tug‘ilgan.", answer: "1336" }, { text: "1370-yilda ______ shahrida qurultoy o‘tkazilgan.", answer: "Balx" }, { text: "Davlat poytaxti ______ shahri bo‘lgan.", answer: "Samarqand" }],
  match: [{ a: "1336", b: "Amir Temur tug‘ildi" }, { a: "1370", b: "Balx qurultoyi" }, { a: "1402", b: "Anqara jangi" }, { a: "1405", b: "O‘trorda vafot etdi" }],
  truefalse: [{ s: "Amir Temur davlatining poytaxti Buxoro bo‘lgan.", t: false }, { s: "Anqara jangida Boyazid Yildirim mag‘lub bo‘lgan.", t: true }, { s: "Go‘ri Amir maqbarasi Samarqandda joylashgan.", t: true }],
  questions: [{ q: "Nima uchun XIV asrda markazlashgan davlatga ehtiyoj tug‘ildi?", answer: "Tarqoqlik va o‘zaro urushlar xalq ahvolini og‘irlashtirgan, savdo tanazzulga uchragan edi." }, { q: "Amir Temurning bunyodkorlik faoliyatiga misollar keltiring.", answer: "Bibixonim masjidi, Oqsaroy, Go‘ri Amir maqbarasi." }],
  chronology: [{ event: "Balx qurultoyi", year: "1370" }, { event: "Anqara jangi", year: "1402" }, { event: "Amir Temur tug‘ildi", year: "1336" }, { event: "Terek bo‘yidagi jang", year: "1395" }],
  cluster: { center: "Davlat boshqaruvi", items: ["Devon", "Vazirlar", "Qo‘shin", "Qurultoy"] },
  image_question: "Rasmda qaysi tarixiy obida tasvirlangan va u qaysi shaharda joylashgan?", image_answer: "Go‘ri Amir maqbarasi, Samarqand.", image_query: "Gur-e-Amir" ,
  schemes: [{ type: "cause_effect", title: "Markazlashgan davlat tuzilishi", causes: ["Mo‘g‘ul xonlarining o‘zaro urushlari", "Bekliklarning tarqoqligi", "Xalqning tinchlikka intilishi"], event: "1370-yil: Amir Temur davlati", effects: ["Yagona davlat barpo bo‘ldi", "Savdo va hunarmandchilik rivojlandi", "Samarqand poytaxtga aylandi"] }, { type: "compare", title: "Ikki buyuk jang", columns: ["Mezon", "Terek jangi", "Anqara jangi"], rows: [["Yili", "1395", "1402"], ["Raqib", "To‘xtamishxon", "Boyazid Yildirim"], ["Natijasi", "Oltin O‘rda zaiflashdi", "Usmoniylar mag‘lub bo‘ldi"]] }], chart: { title: "Shaharlar aholisi (taxminan, ming kishi)", unit: "ming", items: [{ label: "Samarqand", value: 150 }, { label: "Hirot", value: 120 }, { label: "Buxoro", value: 80 }] }, chart_question: "Diagrammaga ko‘ra qaysi shahar eng katta bo‘lgan va nima uchun?", chart_answer: "Samarqand — poytaxt va savdo markazi bo‘lgani uchun." };
const REFERAT = { plan: { ...MUSTAQIL.plan, title: "Mirzo Ulug‘bekning ilmiy merosi", subject: "O‘zbekiston tarixi",
    items: [{ title: "Mirzo Ulug‘bekning hayoti va davlat faoliyati" }, { title: "Samarqand rasadxonasi" }, { title: "«Ziji jadidi Ko‘ragoniy» va uning ahamiyati" }] },
  texts: {
    intro: "Mirzo Ulug‘bek (1394–1449) nafaqat davlat arbobi, balki jahon ilm-fani tarixida munosib o‘rin egallagan buyuk astronom olimdir. Ushbu referatda uning ilmiy merosi yoritiladi.\n\n" + NOTE,
    s0: "Mirzo Ulug‘bek Amir Temurning nabirasi, Shohrux Mirzoning o‘g‘li bo‘lib, qariyb 40 yil Movarounnahrni boshqargan. U ilm-fan homiysi sifatida Samarqand, Buxoro va G‘ijduvonda madrasalar qurdirgan.\n\n" + NOTE,
    s1: "1420-yillarda Samarqandning Ko‘hak tepaligida qurilgan rasadxona o‘z davrining eng yirik astronomik inshooti bo‘lgan. Uning asosiy asbobi — ulkan sekstant qoldiqlari bugungi kungacha saqlangan.\n\n" + NOTE,
    s2: "«Ziji jadidi Ko‘ragoniy» asarida mingdan ortiq yulduzning koordinatalari keltirilgan. Bu jadvallar keyinchalik Yevropada ham o‘rganilgan va yuqori aniqligi bilan e’tirof etilgan.\n\n" + NOTE,
    concl: "Mirzo Ulug‘bek ilmiy maktabi O‘rta Osiyo va jahon astronomiyasi rivojiga katta hissa qo‘shdi. Uning merosi bugun ham ilm ahli uchun ibrat namunasidir.\n\n" + NOTE,
  } };
const ESSE = { title: "Tarixni bilmagan kelajakni qura olmaydi", body: "Har bir xalqning kelajagi uning o‘tmishi bilan chambarchas bog‘liq. Tarix — bu faqat sanalar va voqealar emas, balki ajdodlarimiz to‘plagan tajriba, ularning g‘alabalari va xatolaridan olingan saboqdir.\n\nMasalan, Amir Temur tarqoq yerlarni birlashtirib, kuchli davlat barpo etgani bizga birlik va adolat qanchalik muhimligini ko‘rsatadi. Mirzo Ulug‘bekning ilmiy merosi esa bilimga intilish xalqni dunyoga tanitishini isbotlaydi.\n\nMenimcha, tarixni o‘rganish — o‘zligimizni anglash demakdir. O‘tmishni bilgan yoshlar kelajakni ongli ravishda quradi.\n\n(Namunada qisqartirilgan. Haqiqiy esse tanlangan hajmda bo‘ladi.)" };
const KARTOCHKA = { title: "Amir Temur davlatining tashkil topishi", subject: "O‘zbekiston tarixi, 7-sinf",
  fact_cards: [
    { name: "Amir Temur", text: "1336-yilda Kesh yaqinida tug‘ilgan. 1370-yilda Balx qurultoyida Movarounnahrning oliy hukmdori etib saylangan.", image_query: "Timur" },
    { name: "Registon", text: "Samarqanddagi mashhur maydon. Temuriylar davrida savdo va ilm markazi bo‘lgan.", image_query: "Registan" },
    { name: "Bibixonim masjidi", text: "1399–1404-yillarda Amir Temur buyrug‘i bilan qurilgan ulkan jome masjidi.", image_query: "Bibi-Khanym Mosque" },
    { name: "Go‘ri Amir", text: "Amir Temur va temuriylar dafn etilgan maqbara. Moviy gumbazi bilan mashhur.", image_query: "Gur-e-Amir" },
    { name: "Oqsaroy", text: "Shahrisabzdagi Amir Temur saroyi. Ulkan peshtoqi bugungacha saqlangan.", image_query: "Ak-Saray Palace" },
    { name: "Anqara jangi", text: "1402-yilda Amir Temur Usmoniylar sultoni Boyazid Yildirimni mag‘lub etgan.", image_query: "Battle of Ankara" }],
  task_cards: [
    { title: "1-guruh", name: "Tarixchilar", task: "Amir Temurning hokimiyatga kelish bosqichlarini xronologik tartibda yozing va sinfga taqdim eting.", time: "5 daqiqa" },
    { title: "2-guruh", name: "Me’morlar", task: "Temuriylar davri obidalaridan uchtasini tanlab, ularning qayerda va qachon qurilganini jadvalga yozing.", time: "5 daqiqa" },
    { title: "3-guruh", name: "Davlatshunoslar", task: "Davlat boshqaruvi tizimini klaster shaklida chizing: hukmdor, devon, vazirlar, qo‘shin.", time: "5 daqiqa" },
    { title: "4-guruh", name: "Sarkardalar", task: "Amir Temurning ikki yirik jangini qiyoslang: yili, raqibi va natijasi.", time: "5 daqiqa" }],
  question_cards: [{ q: "Amir Temur qaysi yili tug‘ilgan?", answer: "1336-yil" }, { q: "Balx qurultoyi qachon bo‘lgan?", answer: "1370-yil" }, { q: "Davlat poytaxti qaysi shahar edi?", answer: "Samarqand" },
    { q: "«Temur tuzuklari» qanday asar?", answer: "Davlat boshqaruvi qoidalari" }, { q: "Anqara jangida kim mag‘lub bo‘ldi?", answer: "Boyazid Yildirim" }, { q: "Go‘ri Amir qaysi shaharda?", answer: "Samarqand" },
    { q: "Oqsaroy qayerda qurilgan?", answer: "Shahrisabzda" }, { q: "Amir Temur qayerda vafot etgan?", answer: "O‘trorda, 1405-yilda" }],
  pairs: [{ a: "1336", b: "Amir Temur tug‘ildi" }, { a: "1370", b: "Balx qurultoyi" }, { a: "1395", b: "Terek bo‘yidagi jang" }, { a: "1402", b: "Anqara jangi" }, { a: "Devon", b: "Davlat ishlarini yurituvchi oliy idora" }, { a: "Qurultoy", b: "Hukmdorni saylovchi kengash" }] };

const KONSPEKT = { title: "Amir Temur davlatining tashkil topishi", subject: "O‘zbekiston tarixi, 7-sinf",
  sections: [{ heading: "XIV asr o‘rtalaridagi siyosiy vaziyat", points: ["Movarounnahr tarqoq bekliklarga bo‘lingan edi", "Mo‘g‘ul xonlarining o‘zaro urushlari xalq ahvolini og‘irlashtirgan"] },
    { heading: "Amir Temurning hokimiyatga kelishi", points: ["1336-yilda Kesh yaqinida tug‘ilgan", "1370-yil Balx qurultoyida oliy hukmdor etib saylangan", "Samarqand poytaxtga aylangan"] },
    { heading: "Davlat boshqaruvi", points: ["Oliy hukmdor, devon va vazirlar", "Qo‘shin o‘nlik tizimi asosida tuzilgan", "«Temur tuzuklari» boshqaruv qoidalarini belgilagan"] }],
  dates: [{ date: "1336", event: "Amir Temur tug‘ildi" }, { date: "1370", event: "Balx qurultoyi" }, { date: "1402", event: "Anqara jangi" }, { date: "1405", event: "Amir Temur vafoti" }],
  terms: [{ term: "Qurultoy", def: "Hukmdorni saylaydigan va muhim masalalarni hal qiladigan oliy kengash" }, { term: "Sohibqiron", def: "Amir Temurning unvoni: «baxtli yulduzlar ostida tug‘ilgan»" }],
  summary: "Amir Temur tarqoq yerlarni birlashtirib, markazlashgan kuchli davlat barpo etdi. Uning davrida savdo, hunarmandchilik va bunyodkorlik rivojlandi.",
  questions: ["Amir Temur qachon oliy hukmdor etib saylangan?", "Davlat boshqaruvi qanday tuzilgan edi?", "«Temur tuzuklari» qanday asar?"] ,
  cluster: { center: "Davlat qudrati", branches: [{ name: "Qo‘shin", text: "o‘nlik tizimidagi intizomli armiya" }, { name: "Qonunlar", text: "«Temur tuzuklari»" }, { name: "Savdo", text: "Buyuk ipak yo‘li orqali aloqalar" }, { name: "Madaniyat", text: "olim va me’morlarga homiylik" }] },
  remember: ["1370-yil — Amir Temur oliy hukmdor etib saylandi.", "Poytaxt — Samarqand.", "Boshqaruv qoidalari «Temur tuzuklari»da bayon etilgan."],
  fact: "Amir Temur o‘z saltanatida 27 ta mamlakatni birlashtirgani an’anaviy manbalarda qayd etiladi.", image_query: "Timur" ,
  infographics: [{ type: "cause_effect", title: "Markazlashgan davlat tuzilishi", causes: ["Mo‘g‘ul xonlarining o‘zaro urushlari", "Bekliklarning tarqoqligi", "Xalqning tinchlikka intilishi"], event: "1370-yil: Amir Temur davlati", effects: ["Yagona davlat barpo bo‘ldi", "Savdo va hunarmandchilik rivojlandi", "Samarqand poytaxtga aylandi"] }, { type: "timeline", title: "Muhim sanalar", events: [{ year: "1336", text: "Amir Temur tug‘ildi" }, { year: "1370", text: "Balx qurultoyi" }, { year: "1395", text: "To‘xtamish ustidan g‘alaba" }, { year: "1402", text: "Anqara jangi" }, { year: "1405", text: "Vafoti" }] }, { type: "compare", title: "Ikki buyuk jang", columns: ["Mezon", "Terek jangi", "Anqara jangi"], rows: [["Yili", "1395", "1402"], ["Raqib", "To‘xtamishxon", "Boyazid Yildirim"], ["Natijasi", "Oltin O‘rda zaiflashdi", "Usmoniylar mag‘lub bo‘ldi"]] }] };

// ---------------- Namunani yuborish ----------------
async function buildSample(env, kind, game, full = null) {
  if (kind === "pres") {
    const data = addLessonSlides(addSections(structuredClone(PRES)));
    try { await attachImages(env, data); } catch {}
    const { bytes } = await buildPptx(data, { theme: 0, lang: "uz", quiz: true, watermark: MARK });
    return { bytes, name: "NAMUNA - Prezentatsiya.pptx", mime: PPTX_MIME };
  }
  const withImg = async d => { const c = structuredClone(d); try { c._img = await getImage(env, d.image_query, d.image_prompt || `${d.image_query}, detailed educational illustration`); } catch {} return c; };
  if (kind === "dars") return { bytes: await assembleLessonPlan(await withImg(DARS), { lang: "uz", minutes: 45, info: { name: "Aliyeva Mohinur" }, watermark: MARK }), name: "NAMUNA - Dars ishlanmasi.docx", mime: DOCX_MIME };
  const info = { name: "Karimova Dilnoza", group: "21-01", institution: "Toshkent pedagogika texnikumi", teacher: "Rahimov A.", city: "Toshkent" };
  if (kind === "mustaqil") return { bytes: await assembleDoc({ kind, ...(full || MUSTAQIL), info, lang: "uz", watermark: MARK }), name: "NAMUNA - Mustaqil ish.docx", mime: DOCX_MIME };
  if (kind === "kurs") return { bytes: await assembleDoc({ kind, ...(full || KURS), info, lang: "uz", watermark: MARK }), name: "NAMUNA - Kurs ishi.docx", mime: DOCX_MIME };
  if (kind === "test") return { bytes: await assembleTest(structuredClone(TEST), { lang: "uz", watermark: MARK, variants: 2 }), name: "NAMUNA - Test toplami.docx", mime: DOCX_MIME };
  if (kind === "tarqatma") {
    const k = structuredClone(KARTOCHKA);
    for (const x of k.fact_cards) { try { x._img = await getImage(env, x.image_query, x.image_prompt || `${x.name}, detailed educational illustration`); } catch {} }
    return { bytes: await assembleKartochka(k, { watermark: MARK, design: 0 }), name: "NAMUNA - Tarqatma kartochkalar.docx", mime: DOCX_MIME };
  }
  if (kind === "ishvaragi") return { bytes: await assembleTarqatma(await withImg(TARQATMA), { watermark: MARK }), name: "NAMUNA - Ish varagi.docx", mime: DOCX_MIME };
  if (kind === "referat") return { bytes: await assembleDoc({ kind, ...(full || REFERAT), info: { name: "Karimova Dilnoza", group: "21-01", institution: "Toshkent pedagogika texnikumi", teacher: "Rahimov A.", city: "Toshkent" }, lang: "uz", watermark: MARK }), name: "NAMUNA - Referat.docx", mime: DOCX_MIME };
  if (kind === "esse") return { bytes: await assembleEsse(ESSE, { info: { name: "Karimova Dilnoza", group: "21-01" }, watermark: MARK }), name: "NAMUNA - Esse.docx", mime: DOCX_MIME };
  if (kind === "konspekt") return { bytes: await assembleKonspekt(await withImg(KONSPEKT), { watermark: MARK }), name: "NAMUNA - Konspekt.docx", mime: DOCX_MIME };
  if (kind === "oyin") {
    const g = GAMES[game] ? game : "kim";
    const bot = (await env.DB.prepare("SELECT v FROM kv WHERE k = 'bot:username'").first())?.v;
    const { html } = buildGame(g, GAME_SAMPLES[g], { players: 7, teams: 3, mp: 3, watermark: MARK, bot });
    return { bytes: new TextEncoder().encode(html), name: `NAMUNA - ${GAMES[g].label.replace(/[?']/g, "")}.html`, mime: "text/html" };
  }
  throw new Error("Namuna topilmadi");
}

// Referat, mustaqil ish va kurs ishi namunasi — haqiqiy to'liq hajmda (AI bir marta yozadi, bazada saqlanadi)
const FULL = { mustaqil: () => MUSTAQIL, kurs: () => KURS, referat: () => REFERAT };
async function fullSample(env, kind) {
  if (!FULL[kind]) return null;
  const r = await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind(`samplefull:${kind}`).first();
  try { return r?.v ? JSON.parse(r.v) : null; } catch { return null; }
}
// Reklama uchun: admin bazada promo:export=1 qo'ysa, namunalar haqiqiy rasmlar bilan yasalib, bazaga yoziladi
let promoChecked = 0;
export async function promoExport(env) {
  if (Date.now() - promoChecked < 20 * 1000) return; promoChecked = Date.now();
  const r = await env.DB.prepare("SELECT v FROM kv WHERE k = 'promo:export'").first();
  await promoTTS(env).catch(e => env.DB.prepare("UPDATE kv SET v = ? WHERE k = 'promo:tts'").bind("ERR " + String(e?.message || e)).run());
  if (!/^1(:|$)/.test(r?.v || "")) return;
  const only = (r.v.split(":")[1] || "").split(",").filter(Boolean);
  await env.DB.prepare("UPDATE kv SET v = 'busy' WHERE k = 'promo:export'").run();
  const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  const done = [];
  for (const kind of only.length ? only : ["pres", "tarqatma", "test", "dars", "kurs", "konspekt"]) {
    try {
      const f = await buildSample(env, kind, "kim", await fullSample(env, kind));
      const t = b64(f.bytes instanceof Uint8Array ? f.bytes : new Uint8Array(f.bytes)), N = 400000;
      for (let i = 0; i * N < t.length; i++) await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind(`promo:f:${kind}:${i}`, t.slice(i * N, (i + 1) * N)).run();
      done.push(`${kind}:${Math.ceil(t.length / N)}:${f.name || ""}`);
    } catch (e) { done.push(`${kind}:ERR ${String(e?.message || e).slice(0, 100)}`); }
  }
  await env.DB.prepare("UPDATE kv SET v = ? WHERE k = 'promo:export'").bind("done " + done.join(" | ")).run();
}

// Reklama ovozi: admin bazaga promo:tts=1 va promo:tts:spec (JSON) qo'ysa, Gemini TTS bilan ovoz yasab bazaga yozadi
export async function promoTTS(env) {
  const r0 = await env.DB.prepare("SELECT v FROM kv WHERE k = 'promo:tts'").first(); if (r0?.v === "busy") return;
  const r = await env.DB.prepare("SELECT v FROM kv WHERE k = 'promo:tts'").first();
  if (r?.v !== "1") return;
  await env.DB.prepare("UPDATE kv SET v = 'busy' WHERE k = 'promo:tts'").run();
  const spec = JSON.parse((await env.DB.prepare("SELECT v FROM kv WHERE k = 'promo:tts:spec'").first())?.v || "[]");
  const key = geminiKeys(env)[0], log = [(await env.DB.prepare("SELECT v FROM kv WHERE k = 'promo:tts:log'").first())?.v || ""];
  const have = new Set(((await env.DB.prepare("SELECT k FROM kv WHERE k LIKE 'promo:a:%'").all()).results || []).map(x => x.k.slice(8)));
  const todo = spec.filter(it => !have.has(String(it.id))).slice(0, 2); // waitUntil vaqti cheklangan — har safar 2 tadan
  for (const it of todo) {
    let ok = false;
    for (const model of it.models || ["gemini-2.5-flash-preview-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-pro-preview-tts"]) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({ contents: [{ parts: [{ text: it.text }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: it.voice || "Charon" } } } } }),
        });
        const j = await res.json().catch(() => ({}));
        const d = j?.candidates?.[0]?.content?.parts?.find(x => x.inlineData)?.inlineData;
        if (!res.ok || !d) { log.push(`${it.id}:${model}:${res.status} ${String(j?.error?.message || "").slice(0, 60)}`); continue; }
        await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind(`promo:a:${it.id}`, `${d.mimeType}|${model}|${d.data}`).run();
        log.push(`${it.id}:ok:${model}`); ok = true; break;
      } catch (e) { log.push(`${it.id}:${model}:ERR ${String(e?.message || e).slice(0, 60)}`); }
    }
    if (!ok) log.push(`${it.id}:FAIL`);
  }
  await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES ('promo:tts:log', ?)").bind(log.join(" | ").slice(-3000)).run();
  const left = spec.filter(it => !have.has(String(it.id)) && !todo.includes(it)).length + todo.filter(it => !log.some(l => l.startsWith(`${it.id}:ok`))).length;
  await env.DB.prepare("UPDATE kv SET v = ? WHERE k = 'promo:tts'").bind(left && !log.some(l => /:FAIL$/.test(l) && todo.some(t => l.startsWith(`${t.id}:`))) ? "1" : "done").run();
}

let samplesChecked = 0; // har 5 daqiqada bir marta tekshiriladi
export async function ensureFullSamples(env, force = false) {
  if (!force && Date.now() - samplesChecked < 5 * 60 * 1000) return;
  if (!env.JOBS) return;
  const rows = (await env.DB.prepare("SELECT k, v FROM kv WHERE k LIKE 'samplefull:%' OR k LIKE 'samplegen:%'").all()).results || [];
  const has = k => rows.find(r => r.k === k);
  let missing = 0;
  for (const kind of Object.keys(FULL)) {
    if (has(`samplefull:${kind}`) && !force) continue;
    missing++;
    const lock = has(`samplegen:${kind}`);
    if (lock && Date.now() - Number(lock.v) < 40 * 60 * 1000) continue; // hozir yasalmoqda
    await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind(`samplegen:${kind}`, String(Date.now())).run();
    await env.JOBS.create({ params: { sample: true, kind, topic: FULL[kind]().plan.title, opts: { size: "std" } } });
  }
  samplesChecked = Date.now();
}

export async function sendSample(env, chatId, kind, cost, game = "kim") {
  let guide = (GUIDES[kind] || "").replace("{cost}", som(cost));
  if (kind === "toplam") return tg(env, "sendMessage", { chat_id: chatId, text: guide, reply_markup: { inline_keyboard: [
    [{ text: "📋 Dars ishlanmasi", callback_data: "sample:dars" }, { text: "📊 Prezentatsiya", callback_data: "sample:pres" }],
    [{ text: "🧪 Test", callback_data: "sample:test" }, { text: "🗂 Tarqatma", callback_data: "sample:tarqatma" }],
    [{ text: "🎮 O'yinlar", callback_data: "sample:oyin" }]] } });
  if (kind === "oyin") {
    const g = GAMES[game] ? game : "kim";
    guide = guide.replace("«KIM A'LOCHI BO'LADI?»", `«${GAMES[g].label.toUpperCase()}»`).replace(/O'yin qoidalari:\n[\s\S]*?\n\nNimalarga/, `O'yin qoidalari:\n${GAME_RULES[g]}\n\nNimalarga`);
  }
  if (kind === "oyin") { // namuna o'yin — brauzerda
    const g = GAMES[game] ? game : "kim", o = String((await env.DB.prepare("SELECT v FROM kv WHERE k = 'app:url'").first())?.v || "").replace(/\/app$/, "");
    return tg(env, "sendMessage", { chat_id: chatId, text: `${guide}\n\n👀 NAMUNA o'yinni brauzerda ochib ko'ring:`, reply_markup: { inline_keyboard: [[{ text: `▶️ ${GAMES[g].icon} ${GAMES[g].label} — namuna`, url: `${o}/play/sample/${g}` }], [{ text: `✨ Shunday o'yin yaratish`, callback_data: `mkg:${g}` }]] } });
  }
  await tg(env, "sendMessage", { chat_id: chatId, text: guide });
  await tg(env, "sendChatAction", { chat_id: chatId, action: "upload_document" });
  const full = await fullSample(env, kind);
  const key = `sample:${kind}${kind === "oyin" ? ":" + game : ""}:${VERSION}${full ? ":full" : ""}`;
  const cached = await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind(key).first();
  const caption = `👀 NAMUNA — shunday ko'rinishda tayyorlanadi.\nO'zingiznikini yasash uchun mavzuni yozing.`;
  const cta = async () => { if (kind !== "oyin") return; const g = GAMES[game] ? game : "kim";
    await tg(env, "sendMessage", { chat_id: chatId, text: `🔴 Bu — NAMUNA o'yin.\nO'z mavzuingizga shunday ${GAMES[g].icon} «${GAMES[g].label}» o'yinini yaratmoqchi bo'lsangiz — pastdagi tugmani bosing.`, reply_markup: { inline_keyboard: [[{ text: `✨ Shunday o'yin yaratish`, callback_data: `mkg:${g}` }]] } }); };
  if (cached?.v) {
    const r = await tg(env, "sendDocument", { chat_id: chatId, document: cached.v, caption });
    if (r.ok) return cta();
  }
  const f = await buildSample(env, kind, game, full);
  const r = await sendFile(env, chatId, f.bytes, f.name, caption, f.mime);
  const fid = r?.result?.document?.file_id;
  if (fid) await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind(key, fid).run();
  await cta();
}

// Mini App: o'yin namunasini ilovaning o'zida ochish uchun
export const gameSample = (g, bot) => buildGame(g, GAME_SAMPLES[g], { players: 7, teams: 2, mp: 3, watermark: MARK, bot }).html;

const POOL = (() => { // arqon + muzey + test namunalaridan umumiy savollar to'plami
  const seen = new Set();
  return [...GAME_SAMPLES.arqon.questions,
    ...(GAME_SAMPLES.muzey?.items || []).map(({ q, options, answer, note }) => ({ q, options, answer, note })),
    ...TEST.questions.map(({ q, options, answer }) => ({ q, options, answer, note: "" }))]
    .filter(x => x.q && !/moslashtir|quyidagi|jadval/i.test(x.q) && !x.options.some(o => /^\d-[a-z]/i.test(o)) && !seen.has(x.q) && seen.add(x.q));
})();
for (const g of ["sirli", "charx", "poyga", "xo"]) GAME_SAMPLES[g] = { ...GAME_SAMPLES.arqon, questions: POOL };
