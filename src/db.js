// D1 baza: foydalanuvchilar, limitlar, qoralamalar, to'lovlar
import { nowLocal, today, num } from "./util.js";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT, username TEXT, joined TEXT,
     day TEXT, used_today INTEGER DEFAULT 0, credits INTEGER DEFAULT 0, total INTEGER DEFAULT 0,
     busy_until INTEGER DEFAULT 0, blocked INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS logs (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, topic TEXT,
     slides INTEGER, ok INTEGER, created TEXT)`,
  `CREATE TABLE IF NOT EXISTS sources (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, file_id TEXT,
     mime TEXT, name TEXT, size INTEGER, group_id TEXT, created INTEGER)`,
  `CREATE TABLE IF NOT EXISTS drafts (user_id INTEGER PRIMARY KEY, kind TEXT, step TEXT, topic TEXT,
     opts TEXT, msg_id INTEGER, updated INTEGER)`,
  `CREATE TABLE IF NOT EXISTS payments (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, pkg TEXT,
     credits INTEGER, stars INTEGER, charge_id TEXT, created TEXT)`,
  `CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)`,
  `CREATE TABLE IF NOT EXISTS work_thumbs (work_id INTEGER PRIMARY KEY, img TEXT, created TEXT)`,
  `CREATE TABLE IF NOT EXISTS works (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, kind TEXT, title TEXT,
     file_id TEXT, file_name TEXT, created TEXT)`,
  `CREATE TABLE IF NOT EXISTS support (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, text TEXT, created INTEGER,
     status TEXT DEFAULT 'open', answer TEXT, admin_msg INTEGER)`,
  `CREATE TABLE IF NOT EXISTS promos (code TEXT PRIMARY KEY, credits INTEGER, uses_left INTEGER, used INTEGER DEFAULT 0, created TEXT)`,
  `CREATE TABLE IF NOT EXISTS promo_uses (code TEXT, user_id INTEGER, created TEXT, PRIMARY KEY (code, user_id))`,
  `CREATE TABLE IF NOT EXISTS checks (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, pkg TEXT, credits INTEGER,
     som INTEGER, file_id TEXT, status TEXT DEFAULT 'pending', created TEXT)`,
  `CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, pkg TEXT, credits INTEGER,
     som INTEGER, status TEXT DEFAULT 'new', method TEXT, created TEXT, paid_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS paytx (id INTEGER PRIMARY KEY AUTOINCREMENT, provider TEXT, ext_id TEXT, order_id INTEGER,
     amount INTEGER, state INTEGER, create_time INTEGER, perform_time INTEGER, cancel_time INTEGER, reason INTEGER, payme_time INTEGER,
     UNIQUE (provider, ext_id))`,
];
// Eski versiyadan qolgan jadvallarda yetishmayotgan ustunlar avtomatik qo'shiladi
const COLUMNS = {
  users: { name: "TEXT", username: "TEXT", joined: "TEXT", day: "TEXT", used_today: "INTEGER DEFAULT 0",
    credits: "INTEGER DEFAULT 0", total: "INTEGER DEFAULT 0", busy_until: "INTEGER DEFAULT 0", blocked: "INTEGER DEFAULT 0",
    title_info: "TEXT", pending_pkg: "TEXT", pending_at: "INTEGER DEFAULT 0",
    ref_by: "INTEGER", ref_paid: "INTEGER DEFAULT 0", blocked_bot: "INTEGER DEFAULT 0", lang: "TEXT",
    display_name: "TEXT", akey: "TEXT", plan: "TEXT", plan_until: "INTEGER DEFAULT 0", plan_left: "INTEGER DEFAULT 0", free_given: "INTEGER DEFAULT 0", bio: "TEXT", avatar_v: "INTEGER DEFAULT 0", role: "TEXT", org_type: "TEXT", org_name: "TEXT", region: "TEXT", subject: "TEXT", cred: "TEXT" },
  logs: { user_id: "INTEGER", topic: "TEXT", slides: "INTEGER", ok: "INTEGER", created: "TEXT", err: "TEXT", kind: "TEXT", cost: "INTEGER" },
  payments: { som: "INTEGER DEFAULT 0", method: "TEXT" },
  sources: { user_id: "INTEGER", file_id: "TEXT", mime: "TEXT", name: "TEXT", size: "INTEGER", group_id: "TEXT", created: "INTEGER" },
  checks: { file_uid: "TEXT" },
  // vis: private (standart, eski ishlar ham) | link | public
  works: { data: "TEXT", vis: "TEXT DEFAULT 'private'", views: "INTEGER DEFAULT 0", pub_at: "TEXT", viewonly: "INTEGER", topic_id: "INTEGER", featured: "INTEGER" },
};
let schemaReady = false;
export async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.batch(SCHEMA.map(q => env.DB.prepare(q)));
  for (const [table, cols] of Object.entries(COLUMNS)) {
    const have = new Set((await env.DB.prepare(`PRAGMA table_info(${table})`).all()).results.map(c => c.name));
    for (const [col, type] of Object.entries(cols))
      if (!have.has(col)) await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`).run();
  }
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS logs_created ON logs(created)").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS works_user ON works(user_id)").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS works_vis ON works(vis, kind)").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS users_akey ON users(akey)").run();
  await migrateSom(env);
  schemaReady = true;
}

// Bir martalik o'tish: kreditdan so'mga (1 kredit = 1000 so'm). kv 'money' = 'som' bo'lsa qayta ishlamaydi.
async function migrateSom(env) {
  if (await env.DB.prepare("SELECT 1 FROM kv WHERE k = 'money'").first()) return;
  const NOT = "NOT EXISTS (SELECT 1 FROM kv WHERE k = 'money')";
  await env.DB.batch([
    ...["users SET credits = credits * 1000", "promos SET credits = credits * 1000", "checks SET credits = credits * 1000",
      "orders SET credits = credits * 1000", "payments SET credits = credits * 1000", "logs SET cost = cost * 1000"]
      .map(q => env.DB.prepare(`UPDATE ${q} WHERE ${NOT}`)),
    env.DB.prepare("INSERT OR IGNORE INTO kv (k, v) VALUES ('money', 'som')"),
  ]);
}

// ---------------- Narxlar (so'mda). Balans users.credits ustunida so'mda saqlanadi ----------------
export const KINDS = {
  pres:     { label: "Prezentatsiya",    icon: "📊", cost: 3000 },
  dars:     { label: "Dars ishlanmasi",  icon: "📋", cost: 5000 },
  mustaqil: { label: "Mustaqil ish",     icon: "📝", cost: 7000 },
  kurs:     { label: "Kurs ishi",        icon: "📚", cost: 7000 },
  oyin:     { label: "Sinf o'yini",      icon: "🎮", cost: 10000 },
  test:     { label: "Test to'plami",    icon: "🧪", cost: 3000 },
  tarqatma: { label: "Tarqatma material", icon: "🗂", cost: 3000 },
  referat:  { label: "Referat",          icon: "📄", cost: 5000 },
  esse:     { label: "Esse",             icon: "✍️", cost: 2000 },
  konspekt: { label: "Konspekt",         icon: "📒", cost: 2000 },
  toplam:   { label: "Dars to'plami",     icon: "🎒", cost: 18000 },
};
// To'plam tarkibi: bitta mavzu bo'yicha 5 ta material (alohida olinsa 24 000 so'm)
export const BUNDLE = ["dars", "pres", "test", "tarqatma", "oyin"];
export const EDIT_COST = env => num(env.EDIT_SOM, 1000);
// Narxlar ro'yxati: "📊 Prezentatsiya — 3 000 so'm" ...
export const priceList = env => Object.entries(KINDS).map(([k, v]) => `${v.icon} ${v.label} — ${som(costOf(env, k))}`).join("\n");

// AI chizmalar qo'shimcha narxi
export const illusSom = env => num(env.ILLUS_SOM, 0);

export function costOf(env, kind) {
  try { const c = JSON.parse(env.PRICES || "{}"); if (c[kind] != null) return Number(c[kind]); } catch {}
  return KINDS[kind]?.cost ?? 1;
}

// ---------------- Foydalanuvchi ----------------
export async function getUser(env, from) {
  let u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(from.id).first();
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 80);
  if (!u) {
    const gift = welcomeCredits(env);
    await env.DB.prepare("INSERT INTO users (id, name, username, joined, day, credits) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(from.id, name, from.username || null, nowLocal(), today(), gift).run();
    u = { id: from.id, name, day: today(), used_today: 0, credits: gift, total: 0, busy_until: 0, blocked: 0, _new: true };
  } else if (u.day !== today()) {
    await env.DB.prepare("UPDATE users SET day = ?, used_today = 0, name = ?, username = ? WHERE id = ?")
      .bind(today(), name, from.username || null, from.id).run();
    u.day = today(); u.used_today = 0;
  }
  return u;
}

// Kunlik bepul summa (standart: 0) va yangi foydalanuvchiga bir martalik sovg'a (standart: 5 000 so'm)
export const dailyFree = env => num(env.DAILY_FREE_SOM, 0);
export const welcomeCredits = env => num(env.WELCOME_SOM, 5000);

export function quota(env, u) {
  const daily = dailyFree(env);
  const free = Math.max(0, daily - (u.day === today() ? u.used_today : 0));
  return { daily, free, credits: u.credits || 0, total: free + (u.credits || 0) };
}

export async function lockUser(env, id, ms = 15 * 60e3) {
  const now = Date.now();
  const r = await env.DB.prepare("UPDATE users SET busy_until = ? WHERE id = ? AND busy_until < ?").bind(now + ms, id, now).run();
  return r.meta.changes === 1;
}
export const unlockUser = (env, id) => env.DB.prepare("UPDATE users SET busy_until = 0 WHERE id = ?").bind(id).run();

// Avval kunlik bepul limitdan, keyin sotib olingan kreditlardan yechiladi
export async function spend(env, userId, kind, topic, slides, cost) {
  const u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first();
  if (planCovers(u, kind)) { // obuna hisobidan: materiallar sonidan ayriladi, balans tegilmaydi
    const n = planUnits(kind);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET plan_left = MAX(plan_left - ?, 0), total = total + 1 WHERE id = ?").bind(n, userId),
      env.DB.prepare("INSERT INTO logs (user_id, topic, slides, ok, created, kind, cost) VALUES (?, ?, ?, 1, ?, ?, 0)").bind(userId, topic, slides, nowLocal(), kind),
    ]);
    return { viaPlan: true, left: Math.max(0, Number(u.plan_left) - n), until: u.plan_until };
  }
  const q = quota(env, u);
  const fromFree = Math.min(q.free, cost), fromPaid = cost - fromFree;
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET day = ?, used_today = ?, credits = MAX(credits - ?, 0), total = total + 1 WHERE id = ?")
      .bind(today(), (u.day === today() ? u.used_today : 0) + fromFree, fromPaid, userId),
    env.DB.prepare("INSERT INTO logs (user_id, topic, slides, ok, created, kind, cost) VALUES (?, ?, ?, 1, ?, ?, ?)")
      .bind(userId, topic, slides, nowLocal(), kind, cost),
  ]);
  // Taklif qilgan do'stga bonus — taklif qilingan odam birinchi ishini yasaganda (soxta akkauntlardan himoya)
  if (u.ref_by && !u.ref_paid) {
    const r = await env.DB.prepare("UPDATE users SET ref_paid = 1 WHERE id = ? AND ref_paid = 0").bind(userId).run();
    if (r.meta.changes === 1) {
      const bonus = refBonus(env);
      await env.DB.prepare("UPDATE users SET credits = credits + ? WHERE id = ?").bind(bonus, u.ref_by).run();
      return { refReward: { to: u.ref_by, bonus, friend: u.name } };
    }
  }
  return {};
}

export const refBonus = env => num(env.REF_BONUS_SOM, 3000);       // taklif qilganga
export const refFriendBonus = env => num(env.REF_FRIEND_SOM, 2000); // taklif qilinganga qo'shimcha sovg'a

// ---------------- Mening ishlarim ----------------
// data — qayta tahrirlash uchun ishning tuzilmasi (JSON). "_" bilan boshlanuvchi maydonlar (rasmlar) saqlanmaydi.
export async function addWork(env, userId, kind, title, fileId, fileName, data) {
  if (!fileId) return null;
  let json = data ? JSON.stringify(data, (k, v) => (k.startsWith("_") ? undefined : v)) : null;
  if (json && json.length > 900_000) json = null;
  const r = await env.DB.prepare("INSERT INTO works (user_id, kind, title, file_id, file_name, created, data) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(userId, kind, String(title || "").slice(0, 200), fileId, String(fileName || "").slice(0, 120), nowLocal(), json).run();
  return r.meta?.last_row_id || null;
}

export const logFail = (env, userId, kind, topic, err) =>
  env.DB.prepare("INSERT INTO logs (user_id, topic, slides, ok, created, err, kind) VALUES (?, ?, 0, 0, ?, ?, ?)")
    .bind(userId, String(topic || "").slice(0, 300), nowLocal(), String(err).slice(0, 500), kind).run();

export const countToday = async env =>
  (await env.DB.prepare("SELECT COUNT(*) AS c FROM logs WHERE ok = 1 AND created >= ?").bind(today()).first()).c;

// ---------------- Qoralama (menyu orqali tanlanayotgan so'rov) ----------------
export async function getDraft(env, userId) {
  const d = await env.DB.prepare("SELECT * FROM drafts WHERE user_id = ?").bind(userId).first();
  if (!d || Date.now() - d.updated > 6 * 3600e3) return null;
  d.opts = JSON.parse(d.opts || "{}");
  return d;
}
export async function saveDraft(env, userId, d) {
  await env.DB.prepare(`INSERT INTO drafts (user_id, kind, step, topic, opts, msg_id, updated) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET kind = excluded.kind, step = excluded.step, topic = excluded.topic, opts = excluded.opts, msg_id = excluded.msg_id, updated = excluded.updated`)
    .bind(userId, d.kind, d.step || null, d.topic ?? null, JSON.stringify(d.opts || {}), d.msg_id || null, Date.now()).run();
}
export const clearDraft = (env, userId) => env.DB.prepare("DELETE FROM drafts WHERE user_id = ?").bind(userId).run();

// ---------------- Manbalar ----------------
const SOURCE_TTL = 3600e3;
export async function pendingSources(env, userId) {
  await env.DB.prepare("DELETE FROM sources WHERE created < ?").bind(Date.now() - SOURCE_TTL).run();
  return (await env.DB.prepare("SELECT * FROM sources WHERE user_id = ? ORDER BY id").bind(userId).all()).results;
}
export async function addNote(env, userId, note) {
  await env.DB.prepare("INSERT INTO sources (user_id, file_id, mime, name, size, group_id, created) VALUES (?, NULL, 'note', ?, 0, NULL, ?)")
    .bind(userId, note.slice(0, 300), Date.now()).run();
}
export const clearSources = (env, userId) => env.DB.prepare("DELETE FROM sources WHERE user_id = ?").bind(userId).run();

// ---------------- Obunalar (haftalik, oylik, yillik) ----------------
// Har bir obuna: muddat (kun) va shu muddatda yaratish mumkin bo'lgan materiallar soni. credits = 0 (balansga pul tushmaydi).
// O'zgartirish: Cloudflare o'zgaruvchisi PLANS = [{"id":"pw","name":"Haftalik","days":7,"items":15,"som":25000,"stars":200}, ...]
export const DEFAULT_PLANS = [
  { id: "pw", name: "Haftalik", days: 7, items: 15, som: 25000, stars: 200, credits: 0 },
  { id: "pm", name: "Oylik", days: 30, items: 35, som: 50000, stars: 400, credits: 0 },
  { id: "py", name: "Yillik", days: 365, items: 350, som: 350000, stars: 2800, credits: 0 },
];
export function packages(env) {
  try { const p = JSON.parse(env.PLANS || "null"); if (Array.isArray(p) && p.length) return p.map(x => ({ credits: 0, ...x })); } catch {}
  return DEFAULT_PLANS;
}
export const pkgName = p => p?.items ? `${p.name} obuna — ${p.items} ta material` : som(p?.credits || 0);
// Bitta ish nechta materialga teng: dars to'plami — 5 ta, tahrirlash — 0 (obunada bepul)
export const planUnits = kind => kind === "toplam" ? 5 : kind === "edit" ? 0 : 1;
export const planActive = u => !!u && Number(u.plan_until || 0) > Date.now() && Number(u.plan_left || 0) > 0;
export const planCovers = (u, kind) => planActive(u) && Number(u.plan_left) >= planUnits(kind);
// Saytdagi bepul akkaunt: faqat sayt (Google) foydalanuvchilariga, bir martalik 1 ta material
export const FREE_ITEMS = 1;
export const grantWebFree = async (env, id) => { await ensureSchema(env); return env.DB.prepare("UPDATE users SET plan = 'free', plan_until = ?, plan_left = ?, free_given = 1 WHERE id = ? AND COALESCE(free_given, 0) = 0 AND COALESCE(plan_until, 0) < ?")
  .bind(Date.now() + 3650 * 86400e3, FREE_ITEMS, id, Date.now()).run(); };
export const isFreePlan = u => u?.plan === "free";
export const planUntilText = u => new Date(Number(u.plan_until) + 5 * 3600e3).toISOString().slice(0, 10).split("-").reverse().join(".");

export async function addPayment(env, userId, pkg, chargeId, method = "stars") {
  const dup = await env.DB.prepare("SELECT id FROM payments WHERE charge_id = ?").bind(chargeId).first();
  if (dup) return false;
  const plan = packages(env).find(p => p.id === pkg.id && p.items);
  const ins = env.DB.prepare("INSERT INTO payments (user_id, pkg, credits, stars, som, method, charge_id, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(userId, pkg.id, pkg.credits || 0, method === "stars" ? pkg.stars : 0, method === "stars" ? 0 : (pkg.som || 0), method, chargeId, nowLocal());
  if (plan) { // obunani faollashtirish yoki uzaytirish: muddat qo'shiladi, materiallar soni qo'shiladi
    const u = await env.DB.prepare("SELECT plan, plan_until, plan_left FROM users WHERE id = ?").bind(userId).first();
    const now = Date.now(), live = Number(u?.plan_until || 0) > now, free = live && u.plan === "free", active = live && !free;
    // Bepul akkauntning ishlatilmagan materiali yo'qolmaydi, muddat esa bugundan hisoblanadi
    const until = (active ? Number(u.plan_until) : now) + plan.days * 86400e3, left = (live ? Number(u.plan_left || 0) : 0) + plan.items;
    await env.DB.batch([ins, env.DB.prepare("UPDATE users SET plan = ?, plan_until = ?, plan_left = ? WHERE id = ?").bind(plan.id, until, left, userId)]);
    return true;
  }
  await env.DB.batch([ins, env.DB.prepare("UPDATE users SET credits = credits + ? WHERE id = ?").bind(pkg.credits || 0, userId)]);
  return true;
}
// To'lovdan keyingi xabar matni
export async function paidText(env, userId, pkg) {
  const u = await env.DB.prepare("SELECT credits, plan, plan_until, plan_left FROM users WHERE id = ?").bind(userId).first();
  if (pkg?.items && planActive(u)) return `🎉 ${pkg.name} obuna faollashtirildi!\n📦 Yaratish mumkin: ${u.plan_left} ta material\n📅 Amal qiladi: ${planUntilText(u)} gacha`;
  return `🎉 To'lov qabul qilindi! Hisobingizga ${som(pkg?.credits || 0)} tushdi.\n💰 Balans: ${som(u?.credits || 0)}`;
}

// Karta o'tkazmasida har bir foydalanuvchiga xos summa: oxirgi 2 raqam to'lovni tanib olishga yordam beradi
// Karta o'tkazmasi: aynan paket summasi (yaxlit), qo'shimcha tiyinlarsiz
export const cardAmount = (pkg) => pkg.som || 0;

// Promokod: bir foydalanuvchi bitta kodni bir marta ishlatadi
export async function usePromo(env, userId, code) {
  code = String(code || "").trim().toUpperCase();
  const p = await env.DB.prepare("SELECT * FROM promos WHERE code = ?").bind(code).first();
  if (!p) return { error: "❌ Bunday promokod topilmadi." };
  if (p.uses_left <= 0) return { error: "⌛ Bu promokodning muddati tugagan." };
  const r = await env.DB.prepare("INSERT OR IGNORE INTO promo_uses (code, user_id, created) VALUES (?, ?, ?)").bind(code, userId, nowLocal()).run();
  if (!r.meta?.changes) return { error: "⚠️ Siz bu promokodni allaqachon ishlatgansiz." };
  const ok = await env.DB.prepare("UPDATE promos SET uses_left = uses_left - 1, used = used + 1 WHERE code = ? AND uses_left > 0").bind(code).run();
  if (!ok.meta?.changes) { await env.DB.prepare("DELETE FROM promo_uses WHERE code = ? AND user_id = ?").bind(code, userId).run(); return { error: "⌛ Bu promokodning muddati tugagan." }; }
  await env.DB.prepare("UPDATE users SET credits = credits + ? WHERE id = ?").bind(p.credits, userId).run();
  return { credits: p.credits };
}

// BotFather'dagi SINOV (test) to'lov tokeni: haqiqiy pul yechilmaydi — hisobga ham tushmasligi kerak
export const payTest = env => /:TEST:/i.test(String(env.PAY_TOKEN || ""));

export const som = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " so'm";
