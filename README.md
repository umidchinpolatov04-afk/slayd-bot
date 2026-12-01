# Slayd yasovchi bot

O'qituvchi va talabalar uchun Telegram bot: mavzu yoki darslik faylidan
- 📊 **prezentatsiya** (PowerPoint: rasmlar, sxemalar, ma'ruza matni, test slaydlari),
- 📋 **dars ishlanmasi** (Word: maqsadlar, dars bosqichlari jadvali, yangi mavzu bayoni),
- 📝 **mustaqil ish** va 📚 **kurs ishi** (Word: titul, reja/mundarija, kirish, boblar, xulosa, adabiyotlar)
tayyorlaydi. 4 tilda: o'zbek (lotin/kirill), rus, ingliz.

## Tuzilma
| Fayl | Vazifasi |
|---|---|
| `src/worker.js` | Kirish nuqtasi: `/setup`, `/webhook` |
| `src/bot.js` | Menyu, sozlamalar tugmalari, manbalar, paketlar va to'lov, admin buyruqlari |
| `src/flow.js` | Uzoq ishlar uchun Cloudflare Workflow (`JobFlow`) — bosqichma-bosqich, qayta urinish bilan |
| `src/content.js` | AI topshiriqlari va hujjatlarni yig'ish |
| `src/ai.js` | Gemini → Cloudflare Workers AI zaxirasi, manba fayllarni o'qish |
| `src/pptx.js`, `src/docx.js` | PowerPoint va Word fayllarini yasash |
| `src/db.js` | D1 baza: foydalanuvchilar, kreditlar, qoralamalar, to'lovlar |

## Sozlamalar
`wrangler.jsonc`: D1 baza `DB`, Workers AI `AI`, Workflow `JOBS`.

Cloudflare dashboard'da (kodda emas):
- Secrets: `BOT_TOKEN`, `GEMINI_KEY` (ixtiyoriy, vergul bilan bir nechta)
- Variables (ixtiyoriy): `ADMIN_ID`, `SUPPORT`, `CHANNEL`, `DAILY_FREE`, `GLOBAL_DAILY`, `GEMINI_MODEL`, `CF_MODEL`,
  `PACKAGES` (`[{"id":"p10","credits":10,"stars":75}]`), `COSTS` (`{"pres":1,"dars":1,"mustaqil":2,"kurs":3}`), `CARD_INFO`

GitHub'ga yuklangan har bir o'zgarish Cloudflare Workers Builds orqali avtomatik joylanadi.
Yangi o'rnatishdan keyin `https://<worker-manzili>/setup` ni bir marta oching.
