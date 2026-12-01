# Slayd yasovchi bot

Telegram bot: mavzu yoki darslik faylidan rasmli, sxemali PowerPoint prezentatsiya yasaydi.

- Kod: `src/worker.js`
- Sozlamalar: `wrangler.jsonc` (D1 baza `DB`, Workers AI `AI`)
- Maxfiy kalitlar (`BOT_TOKEN`, `GEMINI_KEY`) Cloudflare dashboard'da saqlanadi, bu yerda emas.

GitHub'ga yuklangan har bir o'zgarish Cloudflare Workers Builds orqali avtomatik joylanadi.
Yangi o'rnatishdan keyin `https://<worker-manzili>/setup` ni bir marta oching.
