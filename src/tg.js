// Telegram Bot API bilan ishlash
import { tidy } from "./util.js";

export const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// Sayt foydalanuvchilari (Telegramsiz, ID ≤ -9e14) uchun Telegram xabarlari yuborilmaydi
export const webChat = id => typeof id === "number" && id <= -900000000000000;
export async function tg(env, method, body) {
  if (webChat(body?.chat_id) || (method === "getChatMember" && webChat(body?.user_id))) return { ok: false, description: "web foydalanuvchi" };
  if (typeof body.text === "string") body.text = tidy(body.text).slice(0, 4096);
  if (typeof body.caption === "string") body.caption = tidy(body.caption).slice(0, 1024);
  if (typeof body.description === "string") body.description = tidy(body.description);
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
    return await r.json();
  } catch (e) {
    return { ok: false, description: String(e?.message || e) };
  }
}

export const say = (env, chatId, text, extra = {}) => tg(env, "sendMessage", { chat_id: chatId, text, ...extra });

export async function sendFile(env, chatId, bytes, filename, caption, mime = PPTX_MIME, forceStore = false) {
  // Sayt foydalanuvchisi: fayl admin chatiga ovozsiz yuklanadi (file_id saqlanadi), xabar darhol o'chiriladi
  const store = forceStore || webChat(chatId);
  if (store) { if (!env.ADMIN_ID) return { ok: false, description: "ADMIN_ID yo'q" }; chatId = Number(env.ADMIN_ID); }
  const fd = new FormData();
  if (store) fd.append("disable_notification", "true");
  fd.append("chat_id", String(chatId));
  fd.append("caption", tidy(caption).slice(0, 1024));
  fd.append("document", new Blob([bytes], { type: mime }), filename);
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendDocument`, { method: "POST", body: fd });
  const j = await r.json();
  if (store && j.ok) { await tg(env, "deleteMessage", { chat_id: chatId, message_id: j.result.message_id }); j.web = true; }
  return j;
}

export async function secretOf(token) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

export const ALLOWED_UPDATES = ["message", "callback_query", "pre_checkout_query"];

export const COMMANDS = [
  { command: "start", description: "Bosh menyu" },
  { command: "yangi", description: "Yangi ish yaratish" },
  { command: "ishlarim", description: "Mening ishlarim" },
  { command: "katalog", description: "Ommaviy materiallar katalogi" },
  { command: "profil", description: "Muallif ismi" },
  { command: "hisob", description: "Hisobim va balans" },
  { command: "paketlar", description: "Hisobni to'ldirish" },
  { command: "taklif", description: "Do'stlarni taklif qilish" },
  { command: "bekor", description: "Joriy so'rovni bekor qilish" },
  { command: "terms", description: "Foydalanish qoidalari" },
  { command: "support", description: "Aloqa" },
];

export const BOT_SHORT = "🎓 O'qituvchilar uchun AI: prezentatsiya, dars ishlanmasi, test va sinf o'yinlari 2 daqiqada. 🎁 5 000 so'm sovg'a!";
export const BOT_DESCRIPTION = `🎓 Slayd Core — o'qituvchilar uchun AI yordamchi

Mavzuni yozing — 2 daqiqada tayyor fayl:
📊 Rasmli, infografikali prezentatsiya
📋 Dars ishlanmasi
🧪 Test: variantlar, javoblar varaqasi
🎮 Sinf o'yinlari + g'olibga diplom
🗂 Tarqatma · 📒 Konspekt
📚 Kurs ishi · 📝 Mustaqil ish · 📄 Referat
🎒 Dars to'plami — 5 ta material birdan
✏️ Tayyor faylni tahrirlash

🎁 Ro'yxatdan o'tganga hisobingizga 5 000 so'm sovg'a!
👇 «Boshlash» tugmasini bosing`;

export async function setWebhook(env, origin) {
  const secret = await secretOf(env.BOT_TOKEN);
  return tg(env, "setWebhook", { url: `${origin}/webhook`, secret_token: secret, allowed_updates: ALLOWED_UPDATES });
}

// Yangi versiya joylanganda webhook yangi turdagi xabarlarni (tugmalar, to'lov) qabul qilishini tekshiradi
let webhookChecked = false;
export async function ensureWebhook(env, origin) {
  if (webhookChecked) return;
  webhookChecked = true;
  const info = await tg(env, "getWebhookInfo", {});
  const au = info?.result?.allowed_updates || [];
  if (!ALLOWED_UPDATES.every(u => au.includes(u))) await setWebhook(env, origin);
  await tg(env, "setMyCommands", { commands: COMMANDS });
  // Sayt manzili: kv 'site:origin' (masalan https://edcore.uz) bo'lsa shu, aks holda worker manzili
  const site = env.DB ? (await env.DB.prepare("SELECT v FROM kv WHERE k = 'site:origin'").first())?.v : null;
  if (site) origin = site;
  // Chat pastidagi menyu tugmasi Mini App'ni ochadi
  await tg(env, "setChatMenuButton", { menu_button: { type: "web_app", text: "Ochish", web_app: { url: `${origin}/app` } } });
  if (env.DB) await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES ('app:url', ?)").bind(`${origin}/app`).run();
  // Tavsiflar faqat /setup da o'rnatiladi — BotFather'da qo'lda yozilgan matn ustidan yozilmasin
  if (env.DB && !(await env.DB.prepare("SELECT 1 FROM kv WHERE k = 'desc:som'").first())) {
    await tg(env, "setMyDescription", { description: BOT_DESCRIPTION });
    await tg(env, "setMyShortDescription", { short_description: BOT_SHORT });
    await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES ('desc:som', '1')").run();
  }
  const me = await tg(env, "getMe", {});
  if (me?.result?.username && env.DB) await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES ('bot:username', ?)").bind(me.result.username).run();
}
