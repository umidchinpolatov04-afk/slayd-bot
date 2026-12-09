// Sayt foydalanuvchilari (Telegramsiz): Google hisobi yoki telefon + SMS kod bilan kirish.
// Bunday foydalanuvchilarning ID raqami manfiy va juda katta (WEB_BASE dan kichik) — Telegram ID'lari bilan hech qachon to'qnashmaydi.
// Sozlash (Cloudflare → slayd-bot2 → Settings → Variables and Secrets):
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET — Google Cloud Console → OAuth client (Web), redirect: https://edcore.uz/auth/google
//   ESKIZ_EMAIL, ESKIZ_PASSWORD (+ ixtiyoriy ESKIZ_FROM, standart 4546) — notify.eskiz.uz SMS xizmati
import { nowLocal, today } from "./util.js";
import { welcomeCredits, grantWebFree } from "./db.js";

export const WEB_BASE = -900000000000000;
export const isWebId = id => Number(id) <= WEB_BASE;

export const googleOn = env => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
export const smsOn = env => !!(env.ESKIZ_EMAIL && env.ESKIZ_PASSWORD);

export async function ensureAuthSchema(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS identities (provider TEXT, sub TEXT, user_id INTEGER, label TEXT, created TEXT,
    PRIMARY KEY (provider, sub))`).run();
}

// Tashqi hisob (google:sub yoki phone:998901234567) → foydalanuvchi; yo'q bo'lsa yangi yaratiladi
export async function userForIdentity(env, provider, sub, name) {
  await ensureAuthSchema(env);
  const row = await env.DB.prepare("SELECT user_id FROM identities WHERE provider = ? AND sub = ?").bind(provider, sub).first();
  if (row) { if (isWebId(row.user_id)) await grantWebFree(env, row.user_id).catch(() => {}); return row.user_id; }
  const min = (await env.DB.prepare("SELECT MIN(id) AS m FROM users WHERE id <= ?").bind(WEB_BASE).first())?.m;
  const id = min ? min - 1 : WEB_BASE - 1;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (id, name, joined, day, credits) VALUES (?, ?, ?, ?, ?)").bind(id, String(name || "").slice(0, 80), nowLocal(), today(), 0),
    env.DB.prepare("INSERT INTO identities (provider, sub, user_id, label, created) VALUES (?, ?, ?, ?, ?)").bind(provider, sub, id, null, nowLocal()),
  ]);
  await grantWebFree(env, id).catch(() => {});
  return id;
}

// ---------------- Google ----------------
const b64u = s => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export function googleUrl(env, origin, state) {
  const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${origin}/auth/google`, response_type: "code",
    scope: "openid profile", state, prompt: "select_account" });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}
// Kod → token. id_token to'g'ridan-to'g'ri Google'dan (TLS orqali) olinadi, shuning uchun uning tanasini o'qish yetarli
export async function googleUser(env, origin, code) {
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: `${origin}/auth/google`, grant_type: "authorization_code" }) });
  const j = await r.json().catch(() => ({}));
  if (!j.id_token) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(j.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))));
    if (p.aud !== env.GOOGLE_CLIENT_ID || !p.sub) return null;
    return { sub: String(p.sub), name: p.name || p.given_name || "" };
  } catch { return null; }
}
export const newState = () => b64u(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));

// ---------------- Telefon + SMS (Eskiz) ----------------
export const normPhone = s => { const d = String(s || "").replace(/\D/g, ""); const p = d.length === 9 ? "998" + d : d; return /^998\d{9}$/.test(p) ? p : null; };
async function eskizToken(env, fresh = false) {
  if (!fresh) { const t = (await env.DB.prepare("SELECT v FROM kv WHERE k = 'eskiz:token'").first())?.v; if (t) return t; }
  const fd = new FormData(); fd.append("email", env.ESKIZ_EMAIL); fd.append("password", env.ESKIZ_PASSWORD);
  const j = await (await fetch("https://notify.eskiz.uz/api/auth/login", { method: "POST", body: fd })).json().catch(() => ({}));
  const t = j?.data?.token;
  if (t) await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES ('eskiz:token', ?)").bind(t).run();
  return t;
}
async function eskizSend(env, phone, text) {
  for (const fresh of [false, true]) {
    const t = await eskizToken(env, fresh); if (!t) return false;
    const fd = new FormData(); fd.append("mobile_phone", phone); fd.append("message", text); fd.append("from", env.ESKIZ_FROM || "4546");
    const r = await fetch("https://notify.eskiz.uz/api/message/sms/send", { method: "POST", headers: { authorization: `Bearer ${t}` }, body: fd });
    if (r.status === 401) continue;
    return r.ok;
  }
  return false;
}
const hashCode = async (phone, code, salt) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${phone}:${code}`)))].map(b => b.toString(16).padStart(2, "0")).join("");

// Kod yuborish: bitta raqamga 60 soniyada 1 marta, kuniga 5 marta; bitta IP'dan kuniga 15 marta
export async function sendSmsCode(env, phone, ip) {
  const now = Date.now(), dkey = today();
  const st = JSON.parse((await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind(`sms:${phone}`).first())?.v || "{}");
  if (st.at && now - st.at < 60e3) return { error: "Kod yaqinda yuborildi. 1 daqiqadan keyin qayta urinib ko'ring." };
  const n = st.day === dkey ? st.n || 0 : 0;
  if (n >= 5) return { error: "Bugun bu raqamga ko'p kod yuborildi. Ertaga urinib ko'ring." };
  const ipk = `smsip:${ip}:${dkey}`, ipn = Number((await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind(ipk).first())?.v || 0);
  if (ipn >= 15) return { error: "Juda ko'p urinish. Keyinroq qayta urinib ko'ring." };
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  const text = (env.SMS_TEXT || "EdCore: kirish kodi {code}. Kodni hech kimga bermang.").replace("{code}", code);
  if (!(await eskizSend(env, phone, text))) return { error: "SMS yuborilmadi. Birozdan keyin qayta urinib ko'ring." };
  const salt = env.BOT_TOKEN.slice(-12);
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind(`sms:${phone}`, JSON.stringify({ at: now, day: dkey, n: n + 1, h: await hashCode(phone, code, salt), exp: now + 5 * 60e3, tries: 0 })),
    env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind(ipk, String(ipn + 1)),
  ]);
  return { ok: true };
}
export async function checkSmsCode(env, phone, code) {
  const k = `sms:${phone}`, st = JSON.parse((await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind(k).first())?.v || "{}");
  if (!st.h || Date.now() > st.exp) return { error: "Kod eskirgan. Yangi kod oling." };
  if ((st.tries || 0) >= 5) return { error: "Ko'p noto'g'ri urinish. Yangi kod oling." };
  if (await hashCode(phone, String(code || "").trim(), env.BOT_TOKEN.slice(-12)) !== st.h) {
    st.tries = (st.tries || 0) + 1;
    await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind(k, JSON.stringify(st)).run();
    return { error: "Kod noto'g'ri." };
  }
  st.h = null; await env.DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind(k, JSON.stringify(st)).run();
  return { ok: true };
}
