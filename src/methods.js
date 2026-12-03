// «Kreativ Pedagog» kreativ metodlari kutubxonasi — dars ishlanmasi uchun.
// s — qaysi bosqichga mos: b = dars boshi/motivatsiya, t = takrorlash, y = yangi mavzu,
//     m = mustahkamlash, h = baholash/rag'bat, r = reflektsiya/uyga vazifa, x = sinfni boshqarish (butun dars)
export const METHODS = [
  { n: "Daromad", s: "hx", d: "maxsus dars: har to'g'ri javob va faollik uchun o'quvchilar qog'oz «pul» (kupyura) ishlab topadi; dars oxirida har kim «daromadi»ni sanaydi, eng ko'p ishlaganlar rag'batlanadi; pulga «yordam kartasi» (maslahat, qo'shimcha vaqt) sotib olish mumkin." },
  { n: "Shovqinli sinf", s: "tm", d: "o'qituvchi signal beradi va 2-3 daqiqa davomida barcha juftliklar bir vaqtda baland ovozda bir-biriga mavzuni tushuntiradi yoki savolga javob aytadi; ikkinchi signalda sinf jim bo'ladi va 2-3 o'quvchi eshitganini qisqa aytib beradi." },
  { n: "Notiq", s: "ym", d: "o'quvchi sinf oldiga chiqib, mavzuning bir qismi bo'yicha 1 daqiqalik nutq so'zlaydi; sinf mazmun, ravonlik va ishonch bo'yicha 3 ballik shkala bilan baholaydi." },
  { n: "Antidangasa", s: "tm", d: "har o'quvchining ismi kartochkada; o'qituvchi savol beradi, 10-15 soniya o'ylash vaqti, so'ng kartochka tasodifiy tortiladi — kim javob berishini hech kim oldindan bilmaydi, shuning uchun hamma tayyorlanadi." },
  { n: "Baholash", s: "h", d: "o'quvchilar oldindan berilgan 3-4 mezon (bilim, faollik, hamkorlik, ijodkorlik) bo'yicha avval o'zini, keyin juftini baholash varaqasida baholaydi; o'qituvchi yakuniy bahoni shu bilan solishtiradi." },
  { n: "Solishtirish", s: "ym", d: "maxsus dars: ikki hodisa, shaxs, davr yoki tushuncha taqqoslanadi; doskada jadval: «o'xshash tomonlari» va «farqli tomonlari», guruhlar dalillar bilan to'ldiradi va xulosa chiqaradi." },
  { n: "Zeyngarnik", s: "br", d: "tugallanmagan ish effekti: dars boshida qiziq savol yoki hikoya eng qiziq joyida to'xtatiladi, javobi dars oxirida ochiladi; yoki dars oxirida keyingi mavzuga «ochiq savol» qoldiriladi — o'quvchi uni o'ylab yuradi." },
  { n: "Kroford", s: "by", d: "har o'quvchi kichik kartochkalarga mavzu bo'yicha bilgan fakt yoki g'oyasini yozadi (bir kartochka — bir fikr); kartochkalar yig'ilib doskada guruhlarga ajratiladi va mavzu tuzilmasi birgalikda quriladi." },
  { n: "Shovqinni cheklash", s: "x", d: "sinf tartibini saqlash signallari: qo'l ko'tarilsa hamma jim bo'ladi, «barmoq lablarda» belgisi, doskadagi ovoz darajasi shkalasi (0 — jim, 1 — pichirlash, 2 — juftlikda gapirish); guruh ishida shu qoidalar amal qiladi." },
  { n: "Uchburchak", s: "ym", d: "uchburchakning uch uchiga mavzudagi uchta tushuncha yoki shaxs yoziladi, tomonlariga ular orasidagi bog'liqlik yoziladi; o'quvchilar har tomonni bir gap bilan izohlaydi." },
  { n: "Fokus", s: "yt", d: "mavzuning bitta muhim obyekti (rasm, hujjat, xarita qismi) «lupa ostiga» olinadi: o'quvchilar uni batafsil kuzatadi va «Kim? Qachon? Qayerda? Nima uchun?» savollariga javob topadi." },
  { n: "A va B", s: "tm", d: "o'quvchilar juftlarga bo'linib A va B harflarini oladi: A 1 daqiqa mavzuni tushuntiradi, B tinglab bitta aniqlashtiruvchi savol beradi; keyin rollar almashadi." },
  { n: "Digging texnikasi", s: "ym", d: "«chuqur qazish»: birinchi javobdan keyin o'qituvchi ketma-ket «Nega?», «Bu nimaga olib keldi?», «Buni nima isbotlaydi?» savollarini beradi — 3-5 qatlam chuqurlashib, sabab-oqibat zanjiri ochiladi." },
  { n: "To'rt kvadrat", s: "ym", d: "varaq to'rt kvadratga bo'linadi: 1 — tushuncha nomi, 2 — ta'rifi o'z so'zi bilan, 3 — misol yoki rasm, 4 — u bilan bog'liq savol yoki bog'liqlik; har o'quvchi yoki juftlik to'ldiradi." },
  { n: "SPIN", s: "ym", d: "savollar zanjiri: S — vaziyat (qanday holat edi?), P — muammo (qanday qiyinchilik bor edi?), I — oqibat (bu nimaga olib keldi?), N — yechim (qanday hal qilindi yoki qilish mumkin edi?)." },
  { n: "Auditoriya nazorati", s: "x", d: "o'qituvchi sinf diqqatini boshqaradi: ko'z aloqasi, sinf bo'ylab harakatlanish, ovoz tempini o'zgartirish, kutilmagan savol bilan murojaat; tinglovchi o'quvchilarga «nazoratchi» roli — javobni to'ldirish yoki xatoni topish beriladi." },
  { n: "Vaqt kapsulasi", s: "br", d: "dars boshida o'quvchilar mavzu haqida bilgan yoki taxmin qilganlarini qog'ozga yozib «kapsula»ga (quti) soladi; dars oxirida kapsula ochiladi va oldingi fikrlar yangi bilim bilan solishtiriladi." },
  { n: "5 ta ta'lim effekti", s: "y", d: "darsni xotiraga ta'sir qiluvchi 5 effekt asosida qurish: eng muhim fikr dars boshida (birlamchilik), oxirida qayta (yaqinlik), hissiy misol yoki hikoya, takroriy qaytish va tugallanmagan savol (Zeyngarnik)." },
  { n: "Quvnoq koptok", s: "t", d: "yumshoq koptok otiladi: ushlagan o'quvchi savolga javob beradi, so'ng o'zi yangi savol berib koptokni boshqasiga otadi; javob berolmagan kishi yordam so'rashi mumkin." },
  { n: "Kreativ rag'bat", s: "h", d: "faol o'quvchilarni noodatiy rag'batlantirish: «Dars qahramoni» medali, maqtov kartochkasi, sertifikat, stiker yoki sinf oldida olqish — kim nima uchun rag'batlanayotgani aniq aytiladi." },
  { n: "3D", s: "ym", d: "hodisa uch o'lchovda ko'rib chiqiladi: o'tmish (qanday bo'lgan?), bugun (bugungi hayotga qanday ta'siri bor?), kelajak (undan qanday saboq olamiz?); har o'lchov bo'yicha guruh fikr bildiradi." },
  { n: "Qadam baqadam", s: "m", d: "topshiriqlar zinapoya kabi oddiydan murakkabga: 1-qadam — eslab qolish, 2 — tushunish, 3 — qo'llash, 4 — tahlil; o'quvchi har qadamni bajarib keyingisiga o'tadi, kim qaysi zinagacha chiqqani ko'rinadi." },
  { n: "Do'stingni top", s: "tb", d: "kartochkalar tarqatiladi (savol–javob, atama–ta'rif, sana–voqea juftlari); o'quvchilar sinfda yurib o'z juftini topadi va juftlik bo'lib o'z kartochkalarini sinfga tushuntiradi." },
  { n: "6 ta shlyapa", s: "ym", d: "Edvard de Bono usuli: guruhlar rangli shlyapa oladi — oq: faktlar, qizil: his-tuyg'u, qora: salbiy tomonlar va xavflar, sariq: ijobiy tomonlar, yashil: yangi g'oyalar, ko'k: umumiy xulosa; mavzu shu nuqtai nazarlardan tahlil qilinadi." },
  { n: "Qarmoq", s: "b", d: "dars boshida o'quvchilarni «ilintiruvchi» qarmoq: hayratlanarli fakt, kutilmagan savol, jumboq yoki qisqa rasm/video; mavzu e'loni shu qarmoqdan keyin beriladi." },
  { n: "Avtofokus", s: "tm", d: "har o'quvchida qizil va ko'k kartochka: o'qituvchi tasdiq o'qiydi, to'g'ri bo'lsa ko'k, noto'g'ri bo'lsa qizil ko'tariladi — butun sinf bilimi bir zumda ko'rinadi, xato ko'p bo'lgan joy qayta tushuntiriladi." },
  { n: "Kaizen", s: "r", d: "«har kuni ozgina yaxshilanish»: dars oxirida har o'quvchi bugun nimani yaxshiroq bilib olganini va keyingi darsda nimani yaxshilamoqchi ekanini bitta kichik maqsad sifatida yozadi." },
  { n: "Sayohat", s: "ym", d: "mavzu bo'ylab xayoliy sayohat: doskada xarita va bekatlar (stansiyalar), har bekatda bitta topshiriq; guruhlar topshiriqni bajarib keyingi bekatga «yo'l oladi»." },
  { n: "Xat", s: "rm", d: "o'quvchi tarixiy shaxsga yoki uning nomidan qisqa xat yozadi (5-7 gap): nimani bilib oldi, nimadan hayratlandi, qanday savol berardi; 2-3 xat sinfda o'qiladi." },
  { n: "Start", s: "b", d: "qo'ng'iroq yoki signal bilan dars boshlanadi va 3-5 daqiqalik tezkor «start» mashqi: blits-savollar, kichik topshiriq yoki doskadagi savol — o'quvchilar darhol ishga kirishadi." },
  { n: "Muxbir", s: "tm", d: "bir o'quvchi «muxbir» bo'lib mikrofon bilan sinfdoshlaridan yoki «tarixiy shaxs» rolidagi o'quvchidan intervyu oladi; savollar mavzu bo'yicha oldindan tayyorlanadi." },
  { n: "Shturm", s: "bt", d: "rebus va jumboqlar «hujumi»: rasmlar, belgilar yoki harflar bilan yashirilgan atama yoki ism beriladi, guruhlar tezlikda yechadi; topilgan so'z mavzuga kirish bo'ladi." },
  { n: "Aql xaritasi", s: "ym", d: "doska yoki varaq markazida mavzu nomi, undan tarmoqlar — asosiy tushunchalar, ulardan kichik shoxlar — faktlar; ranglar va kichik rasmlar bilan o'quvchilar birgalikda chizadi." },
  { n: "Tasavvur", s: "by", d: "o'quvchilar ko'zini yumadi, o'qituvchi tarixiy manzarani jonli tasvirlab beradi (tovushlar, ranglar, odamlar); so'ng o'quvchilar ko'rganlarini 3-4 gap bilan yozadi yoki chizadi." },
  { n: "Shovqinsiz sinf", s: "mx", d: "belgilangan vaqt davomida faqat yozma va imo-ishora bilan ishlash: savollar doskada, javoblar stikerlarda yoziladi va doskaga yopishtiriladi; keyin natijalar birgalikda ko'rib chiqiladi." },
  { n: "Aql charxi", s: "t", d: "doira (charx) bo'laklariga savollar yoki tushunchalar yoziladi; charx aylantirilib to'xtagan bo'lakdagi savolga o'quvchi javob beradi — o'tilgan mavzuni so'rash uchun qulay." },
  { n: "Sinf qutisi", s: "bt", d: "qutiga mavzuga oid savollar, buyumlar yoki rasmlar solinadi; o'quvchi qutidan bittasini chiqarib, savolga javob beradi yoki buyumning mavzuga qanday aloqasi borligini tushuntiradi." },
  { n: "Puzzle", s: "ym", d: "yangi mavzu matni bo'laklarga bo'linib guruhlarga beriladi; har guruh o'z qismini o'rganib, boshqalarga tushuntiradi va oxirida bo'laklar bitta yaxlit rasmga yig'iladi." },
  { n: "Hamkorlikda o'rganish", s: "ym", d: "kichik guruhlar bitta umumiy topshiriq ustida ishlaydi, har kimning roli bor: sardor, yozuvchi, vaqt nazoratchisi, notiq; natija guruh nomidan taqdim etiladi." },
  { n: "Zakovat", s: "tm", d: "«Zakovat» o'yini kabi: jamoalarga savol o'qiladi, 1 daqiqa muhokama, javob varaqqa yozilib topshiriladi; to'g'ri javoblar ochiq e'lon qilinadi va ball yoziladi." },
  { n: "Kognitiv fikrlash", s: "m", d: "yuqori darajadagi savollar: tahlil («Nima uchun aynan shunday bo'ldi?»), baholash («Bu qaror to'g'rimidi?»), yaratish («Agar … bo'lmaganida nima bo'lardi?»); o'quvchilar javobini dalil bilan asoslaydi." },
  { n: "Aloqa", s: "mr", d: "mavzuni boshqa fanlar va bugungi hayot bilan bog'lash: o'quvchilar «Bu mavzu geografiya, adabiyot yoki bugungi hayot bilan qanday bog'liq?» savoliga misollar topadi." },
];

const STAGES = { b: "Dars boshi / motivatsiya", t: "O'tilgan mavzuni takrorlash", y: "Yangi mavzu", m: "Mustahkamlash", h: "Baholash va rag'bat", r: "Reflektsiya / uyga vazifa", x: "Sinfni boshqarish (butun dars)" };

// Har bosqichdan tasodifiy 2 tadan nomzod (har darsda har xil metodlar chiqishi uchun)
export function methodPicks() {
  const shuffled = [...METHODS].sort(() => Math.random() - 0.5), used = new Set(), out = [];
  for (const st of "btymhr") {
    shuffled.filter(m => m.s.includes(st) && !used.has(m.n)).slice(0, 2).forEach(m => { used.add(m.n); out.push({ ...m, st }); });
  }
  const x = shuffled.find(m => m.s.includes("x") && !used.has(m.n));
  if (x) out.push({ ...x, st: "x" });
  return out.map(m => `• «${m.n}» metodi [${STAGES[m.st]}] — ${m.d}`).join("\n");
}
