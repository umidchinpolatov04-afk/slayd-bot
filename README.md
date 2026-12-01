# Slayd yasovchi bot

O'qituvchi va talabalar uchun Telegram bot: mavzu yoki darslik faylidan
- 📊 **prezentatsiya** (PowerPoint: rasmlar, sxemalar, ma'ruza matni, test slaydlari),
- 📋 **dars ishlanmasi** (Word: maqsadlar, dars bosqichlari jadvali, yangi mavzu bayoni),
- 📝 **mustaqil ish**, 📄 **referat** va 📚 **kurs ishi** (Word: titul, reja/mundarija, kirish, boblar, xulosa, adabiyotlar),
- 🧪 **test to'plami**, 🗂 **tarqatma material**, ✍️ **esse**, 📒 **konspekt** (Word),
- 🎮 **7 xil sinf o'yini** (oflayn HTML)
tayyorlaydi. Qo'shimcha: «Mening ishlarim», do'stni taklif qilish, Stars va karta orqali to'lov, admin xabar tarqatish va statistika paneli. 4 tilda: o'zbek (lotin/kirill), rus, ingliz.

## Tuzilma
| Fayl | Vazifasi |
|---|---|
| `src/worker.js` | Kirish nuqtasi: `/setup`, `/webhook` |
| `src/bot.js` | Menyu, sozlamalar tugmalari, manbalar, paketlar va to'lov, admin buyruqlari |
| `src/flow.js` | Cloudflare Workflows: `JobFlow` (fayl yasash), `BroadcastFlow` (xabar tarqatish) |
| `src/game.js`, `src/games/*.html` | Sinf o'yinlari shablonlari |
| `src/samples.js` | Har bir xizmat uchun NAMUNA va yo'riqnoma |
| `src/panel.js` | Admin statistika paneli (/panel) |
| `src/content.js` | AI topshiriqlari va hujjatlarni yig'ish |
| `src/ai.js` | Gemini → Cloudflare Workers AI zaxirasi, manba fayllarni o'qish |
| `src/pptx.js`, `src/docx.js` | PowerPoint va Word fayllarini yasash |
| `src/db.js` | D1 baza: foydalanuvchilar, kreditlar, qoralamalar, to'lovlar |

## Sozlamalar
`wrangler.jsonc`: D1 baza `DB`, Workers AI `AI`, Workflows `JOBS` va `BCAST`.

Cloudflare dashboard'da (kodda emas):
- Secrets: `BOT_TOKEN`, `GEMINI_KEY` (ixtiyoriy, vergul bilan bir nechta)
- Variables (ixtiyoriy): `ADMIN_ID`, `SUPPORT`, `CHANNEL`, `DAILY_FREE`, `GLOBAL_DAILY`, `GEMINI_MODEL`, `CF_MODEL`,
  `WELCOME_CREDITS`, `REF_BONUS`, `REF_FRIEND`, `PACKAGES` (`[{"id":"p10","credits":10,"stars":75}]`), `COSTS` (`{"pres":1,"dars":1,"mustaqil":2,"kurs":3}`), `CARD_INFO`

GitHub'ga yuklangan har bir o'zgarish Cloudflare Workers Builds orqali avtomatik joylanadi.
Yangi o'rnatishdan keyin `https://<worker-manzili>/setup` ni bir marta oching.
