// Tushuntirish (explaining) bazasi: public/explain/<id>.png — yozuvsiz ilmiy 3D kesim rasmlari.
// parts: x, y — rasm ichidagi nuqta (0..1), n — nom, d — qisqa izoh. Bot chiziq tortib o'zbekcha yozadi.
export const EXPLAIN = [
  { id: "yer-qatlamlari", fan: "geografiya", title: "Yerning ichki tuzilishi", keys: ["yer tuzilishi", "yer qatlamlari", "yadro", "mantiya", "yer po'sti"], parts: [
    { n: "Yer po'sti", d: "Eng yupqa tashqi qatlam: materikda 30–70 km, okean ostida 5–10 km", x: 0.10, y: 0.50 },
    { n: "Mantiya", d: "Qalinligi ~2900 km, qizigan plastik tog' jinslaridan iborat", x: 0.32, y: 0.40 },
    { n: "Tashqi yadro", d: "Suyuq temir va nikel (~2200 km); Yerning magnit maydonini hosil qiladi", x: 0.57, y: 0.42 },
    { n: "Ichki yadro", d: "Qattiq temir-nikel shar, radiusi ~1220 km, harorati ~5400 °C", x: 0.83, y: 0.50 }] },
  { id: "qobiq-turlari", fan: "geografiya", title: "Materik va okean qobig'i", keys: ["yer qobig'i", "materik qobig'i", "okean qobig'i"], parts: [
    { n: "Materik qobig'i", d: "Qalin (30–70 km), granit qatlami bor, yengilroq", x: 0.25, y: 0.45 },
    { n: "Okean", d: "Okean suvi qobiq ustida joylashgan", x: 0.70, y: 0.30 },
    { n: "Okean qobig'i", d: "Yupqa (5–10 km), asosan bazaltdan iborat, og'irroq", x: 0.75, y: 0.52 },
    { n: "Mantiya", d: "Qobiq ostidagi qizigan qatlam; chegarasi — Moxo yuzasi", x: 0.45, y: 0.66 }] },
  { id: "mantiya-oqimi", fan: "geografiya", title: "Mantiyadagi konveksiya oqimlari", keys: ["konveksiya", "mantiya oqimi", "litosfera plitalari harakati"], parts: [
    { n: "Litosfera plitasi", d: "Qobiq va mantiyaning yuqori qismi — mantiya ustida suzadi", x: 0.55, y: 0.24 },
    { n: "Konveksiya oqimlari", d: "Issiq modda ko'tariladi, sovugani cho'kadi — aylanma harakat", x: 0.30, y: 0.55 },
    { n: "Ko'tarilayotgan issiq modda", d: "Plitalarni yiliga bir necha sm siljitadi", x: 0.52, y: 0.70 }] },
  { id: "divergent", fan: "geografiya", title: "Plitalarning uzoqlashishi (divergent chegara)", keys: ["divergent", "okean o'rta tizmasi", "plitalar uzoqlashishi"], parts: [
    { n: "Okean o'rta tizmasi", d: "Plitalar ajralgan joyda suv osti tog' tizmasi hosil bo'ladi", x: 0.47, y: 0.33 },
    { n: "Ko'tarilayotgan magma", d: "Yoriqqa chiqib sovuydi va yangi okean qobig'ini yaratadi", x: 0.32, y: 0.65 },
    { n: "Uzoqlashayotgan plitalar", d: "Ikki plita qarama-qarshi tomonga siljiydi", x: 0.78, y: 0.55 }] },
  { id: "subduksiya", fan: "geografiya", title: "Plitalarning to'qnashuvi (subduksiya)", keys: ["subduksiya", "plitalar to'qnashuvi", "konvergent", "okean novi"], parts: [
    { n: "Okean plitasi", d: "Og'irroq plita materik plitasi ostiga sho'ng'iydi", x: 0.25, y: 0.58 },
    { n: "Cho'kish zonasi", d: "Plita mantiyaga botib eriydi; okean novi hosil bo'ladi", x: 0.62, y: 0.68 },
    { n: "Vulqon", d: "Erigan modda yuzaga chiqib vulqon zanjirini hosil qiladi", x: 0.71, y: 0.42 },
    { n: "Materik plitasi", d: "Yengilroq plita yuqorida qoladi, tog'lar ko'tariladi", x: 0.84, y: 0.36 },
    { n: "Mantiya", d: "Cho'kayotgan plita shu yerda eriydi", x: 0.30, y: 0.84 }] },
  { id: "transform", fan: "geografiya", title: "Siljish yorig'i (transform chegara)", keys: ["transform", "yoriq", "siljish", "tektonik yoriq"], parts: [
    { n: "Tektonik yoriq", d: "Ikki blok bir-biriga nisbatan siljiydigan chiziq", x: 0.48, y: 0.45 },
    { n: "Tog' jinslari qatlamlari", d: "Yoriq bo'ylab qatlamlar bir-biridan uzilib qoladi", x: 0.14, y: 0.60 },
    { n: "Siljigan blok", d: "Kuchlanish to'planib birdan bo'shalsa — zilzila bo'ladi", x: 0.80, y: 0.40 }] },
  { id: "zilzila", fan: "geografiya", title: "Zilzila qanday sodir bo'ladi", keys: ["zilzila", "yer qimirlashi", "episentr", "gipotsentr", "seysmik"], parts: [
    { n: "Episentr", d: "O'choqning to'g'ridan-to'g'ri ustidagi yer yuzasi nuqtasi — eng kuchli silkinish", x: 0.42, y: 0.24 },
    { n: "Gipotsentr (o'choq)", d: "Yer ostida tog' jinslari uzilgan va energiya ajralgan joy", x: 0.38, y: 0.56 },
    { n: "Seysmik to'lqinlar", d: "O'choqdan har tomonga tarqaladigan tebranishlar", x: 0.18, y: 0.72 },
    { n: "Yer yoriqlari", d: "Kuchli zilzilada yer yuzasida yoriqlar paydo bo'ladi", x: 0.62, y: 0.16 }] },
  { id: "burmali-tog", fan: "geografiya", title: "Burmali tog'larning hosil bo'lishi", keys: ["tog' hosil bo'lishi", "burmali tog'", "tog'lar", "orogenez"], parts: [
    { n: "Tog' cho'qqilari", d: "Qatlamlar siqilib yuqoriga ko'tariladi (Himolay, Tyan-Shan)", x: 0.52, y: 0.17 },
    { n: "Burmalangan qatlamlar", d: "Tog' jinslari bosim ostida to'lqinsimon egiladi", x: 0.42, y: 0.46 },
    { n: "Plitalar to'qnashuvi", d: "Ikki materik plitasi bir-biriga bosiladi", x: 0.58, y: 0.79 }] },
  { id: "rift", fan: "geografiya", title: "Rift vodiysi", keys: ["rift", "rift vodiysi", "graben"], parts: [
    { n: "Rift vodiysi", d: "Materik cho'zilib yorilishidan hosil bo'lgan chuqur vodiy", x: 0.55, y: 0.30 },
    { n: "Uzilmalar", d: "Bloklar yoriqlar bo'ylab pastga tushadi", x: 0.32, y: 0.52 },
    { n: "Magma", d: "Yupqalashgan qobiq ostidan magma ko'tariladi", x: 0.38, y: 0.69 }] },
];
export const EXPLAIN_IDS = new Set(EXPLAIN.map(e => e.id));
export const explainById = id => EXPLAIN.find(e => e.id === id);
// AI bermasa — slayd sarlavhasi bo'yicha topish
export function explainFor(text) {
  const t = String(text || "").toLowerCase().replace(/[‘’`]/g, "'");
  let best = null, score = 0;
  for (const e of EXPLAIN) for (const k of e.keys) if (t.includes(k) && k.length > score) { best = e; score = k.length; }
  return best;
}
export const explainPrompt = () => EXPLAIN.map(e => `${e.id} — ${e.title}`).join("; ");
