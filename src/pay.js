// Avtomatik to'lov: Click (SHOP-API: Prepare/Complete) va Payme (Merchant API, JSON-RPC).
// Ikkalasi ham o'chiq turadi — kalitlar Cloudflare'ga qo'shilganda o'zi yoqiladi:
//   Click:  CLICK_SERVICE_ID, CLICK_MERCHANT_ID (o'zgaruvchi), CLICK_SECRET_KEY (secret)
//   Payme:  PAYME_MERCHANT_ID (o'zgaruvchi), PAYME_KEY (secret); fiskal chek uchun PAYME_IKPU, PAYME_PACKAGE_CODE
// Kabinetga yoziladigan manzillar: <worker>/click/prepare, <worker>/click/complete, <worker>/payme
import { tg } from "./tg.js";
import { packages, addPayment, som } from "./db.js";

export const clickOn = env => !!(env.CLICK_SERVICE_ID && env.CLICK_MERCHANT_ID && env.CLICK_SECRET_KEY);
export const paymeOn = env => !!(env.PAYME_MERCHANT_ID && env.PAYME_KEY);
export const autoPayOn = env => clickOn(env) || paymeOn(env);

// ---------------- MD5 (Workers'da crypto.subtle MD5 ni qo'llamaydi) ----------------
export function md5(str) {
  const b = new TextEncoder().encode(str), n = ((b.length + 8) >>> 6) + 1, w = new Uint32Array(n * 16);
  for (let i = 0; i < b.length; i++) w[i >> 2] |= b[i] << ((i % 4) * 8);
  w[b.length >> 2] |= 0x80 << ((b.length % 4) * 8);
  w[n * 16 - 2] = b.length * 8;
  const K = [], S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0;
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let o = 0; o < w.length; o += 16) {
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      const s = S[(i >> 4) * 4 + (i % 4)];
      F = (F + A + K[i] + w[o + g]) >>> 0;
      A = D; D = C; C = B; B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  return [a0, b0, c0, d0].map(x => [0, 8, 16, 24].map(s => ((x >>> s) & 255).toString(16).padStart(2, "0")).join("")).join("");
}

const nowStr = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 19).replace("T", " ");
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8" } });

// ---------------- Buyurtmalar ----------------
export async function createOrder(env, userId, pkgId) {
  const pkg = packages(env).find(p => p.id === pkgId && p.som);
  if (!pkg) return null;
  const r = await env.DB.prepare("INSERT INTO orders (user_id, pkg, credits, som, status, created) VALUES (?, ?, ?, ?, 'new', ?)")
    .bind(userId, pkg.id, pkg.credits, pkg.som, nowStr()).run();
  return { id: r.meta.last_row_id, pkg };
}
const getOrder = (env, id) => env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(Number(id) || 0).first();

export async function payLinks(env, order, backUrl) {
  const bot = (await env.DB.prepare("SELECT v FROM kv WHERE k = 'bot:username'").first())?.v;
  const back = backUrl || (bot ? `https://t.me/${bot}` : "https://t.me");
  const links = [];
  if (clickOn(env)) links.push({ name: "Click", url: `https://my.click.uz/services/pay?service_id=${env.CLICK_SERVICE_ID}&merchant_id=${env.CLICK_MERCHANT_ID}&amount=${order.pkg.som}&transaction_param=${order.id}&return_url=${encodeURIComponent(back)}` });
  if (paymeOn(env)) links.push({ name: "Payme", url: `https://checkout.paycom.uz/${btoa(`m=${env.PAYME_MERCHANT_ID};ac.order_id=${order.id};a=${order.pkg.som * 100};c=${back};l=uz`)}` });
  return links;
}

// To'lov tasdiqlandi: pulni hisobga bir marta qo'shish va xabar berish
async function markPaid(env, order, method, extId) {
  const up = await env.DB.prepare("UPDATE orders SET status = 'paid', method = ?, paid_at = ? WHERE id = ? AND status = 'new'").bind(method, nowStr(), order.id).run();
  if (!up.meta.changes) return false;
  await addPayment(env, order.user_id, { id: order.pkg, credits: order.credits, som: order.som }, `${method}:${extId}`, method);
  const u = await env.DB.prepare("SELECT credits, name FROM users WHERE id = ?").bind(order.user_id).first();
  await tg(env, "sendMessage", { chat_id: order.user_id, text: `🎉 To'lov qabul qilindi (${method === "click" ? "Click" : "Payme"})!\nHisobingizga ${som(order.credits)} tushdi.\n💰 Balans: ${som(u?.credits ?? order.credits)}` }).catch(() => {});
  if (env.ADMIN_ID) await tg(env, "sendMessage", { chat_id: Number(env.ADMIN_ID), text: `💰 Avtomatik to'lov (${method}): ${u?.name || ""} (${order.user_id}) — ${order.som.toLocaleString("ru-RU").replace(/,/g, " ")} so'm, hisobga ${som(order.credits)}` }).catch(() => {});
  return true;
}

// ---------------- CLICK ----------------
// https://docs.click.uz — Prepare (action=0) va Complete (action=1) so'rovlari, MD5 imzo bilan
export async function handleClick(request, env, stage) {
  if (!clickOn(env)) return json({ error: -8, error_note: "Click ulanmagan" });
  const f = Object.fromEntries((await request.formData().catch(() => new FormData())).entries());
  const base = { click_trans_id: f.click_trans_id, merchant_trans_id: f.merchant_trans_id };
  const err = (code, note) => json({ ...base, error: code, error_note: note });
  const action = String(f.action);
  if ((stage === "prepare" && action !== "0") || (stage === "complete" && action !== "1")) return err(-3, "Action not found");
  if (String(f.service_id) !== String(env.CLICK_SERVICE_ID)) return err(-8, "Error in request from click");
  const sign = md5(`${f.click_trans_id}${f.service_id}${env.CLICK_SECRET_KEY}${f.merchant_trans_id}${stage === "complete" ? f.merchant_prepare_id : ""}${f.amount}${f.action}${f.sign_time}`);
  if (sign !== String(f.sign_string || "").toLowerCase()) return err(-1, "SIGN CHECK FAILED!");
  const o = await getOrder(env, f.merchant_trans_id);
  if (!o) return err(-5, "User does not exist");
  if (Math.abs(Number(f.amount) - o.som) > 0.01) return err(-2, "Incorrect parameter amount");
  if (o.status === "paid") return err(-4, "Already paid");

  if (stage === "prepare") {
    if (o.status === "cancelled") return err(-9, "Transaction cancelled");
    await env.DB.prepare("INSERT OR IGNORE INTO paytx (provider, ext_id, order_id, amount, state, create_time) VALUES ('click', ?, ?, ?, 1, ?)")
      .bind(String(f.click_trans_id), o.id, Math.round(Number(f.amount) * 100), Date.now()).run();
    const tx = await env.DB.prepare("SELECT id FROM paytx WHERE provider = 'click' AND ext_id = ?").bind(String(f.click_trans_id)).first();
    return json({ ...base, merchant_prepare_id: tx.id, error: 0, error_note: "Success" });
  }
  const tx = await env.DB.prepare("SELECT * FROM paytx WHERE id = ? AND provider = 'click'").bind(Number(f.merchant_prepare_id) || 0).first();
  if (!tx || tx.ext_id !== String(f.click_trans_id)) return err(-6, "Transaction does not exist");
  if (tx.state === -1 || o.status === "cancelled") return err(-9, "Transaction cancelled");
  if (Number(f.error) < 0) { // Click to'lov o'tmaganini bildiryapti
    await env.DB.prepare("UPDATE paytx SET state = -1, cancel_time = ? WHERE id = ?").bind(Date.now(), tx.id).run();
    return err(-9, "Transaction cancelled");
  }
  await env.DB.prepare("UPDATE paytx SET state = 2, perform_time = ? WHERE id = ?").bind(Date.now(), tx.id).run();
  await markPaid(env, { ...o, pkg: o.pkg }, "click", f.click_trans_id);
  return json({ ...base, merchant_confirm_id: tx.id, error: 0, error_note: "Success" });
}

// ---------------- PAYME ----------------
// https://developer.help.paycom.uz — Merchant API (JSON-RPC 2.0), Basic auth "Paycom:KEY"
const TIMEOUT = 12 * 3600e3;
const M = (uz, ru, en) => ({ uz, ru, en: en || ru });
export async function handlePayme(request, env) {
  let body = {};
  try { body = await request.json(); } catch {}
  const id = body.id ?? null, p = body.params || {};
  const ok = result => json({ jsonrpc: "2.0", id, result });
  const fail = (code, message, data) => json({ jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } });
  if (!paymeOn(env)) return fail(-32400, M("Payme ulanmagan", "Payme не подключен"));
  const auth = request.headers.get("authorization") || "";
  let pass = "";
  try { pass = atob(auth.replace(/^Basic\s+/i, "")).split(":").slice(1).join(":"); } catch {}
  if (!auth || pass !== env.PAYME_KEY) return fail(-32504, M("Ruxsat yo'q", "Недостаточно привилегий"));

  const txRow = extId => env.DB.prepare("SELECT * FROM paytx WHERE provider = 'payme' AND ext_id = ?").bind(String(extId)).first();
  const view = t => ({ create_time: t.create_time || 0, perform_time: t.perform_time || 0, cancel_time: t.cancel_time || 0, transaction: String(t.id), state: t.state, reason: t.reason ?? null });
  const checkOrder = async (amount, account) => {
    const o = await getOrder(env, account?.order_id);
    if (!o) return { e: [-31050, M("Buyurtma topilmadi", "Заказ не найден"), "order_id"] };
    if (Number(amount) !== o.som * 100) return { e: [-31001, M("Summa noto'g'ri", "Неверная сумма")] };
    if (o.status !== "new") return { e: [-31051, M("Buyurtma yopilgan", "Заказ уже обработан"), "order_id"] };
    return { o };
  };
  const cancel = async (t, reason, state) => {
    await env.DB.prepare("UPDATE paytx SET state = ?, cancel_time = ?, reason = ? WHERE id = ?").bind(state, Date.now(), reason, t.id).run();
    if (state === -1) await env.DB.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'new'").bind(t.order_id).run();
    return txRow(t.ext_id);
  };

  switch (body.method) {
    case "CheckPerformTransaction": {
      const c = await checkOrder(p.amount, p.account);
      if (c.e) return fail(...c.e);
      const res = { allow: true };
      if (env.PAYME_IKPU) res.detail = { receipt_type: 0, items: [{ title: `Slayd Core hisobini to'ldirish`, price: c.o.som * 100, count: 1, code: String(env.PAYME_IKPU), package_code: String(env.PAYME_PACKAGE_CODE || ""), vat_percent: Number(env.PAYME_VAT || 0) }] };
      return ok(res);
    }
    case "CreateTransaction": {
      let t = await txRow(p.id);
      if (t) {
        if (t.state !== 1) return fail(-31008, M("Amalni bajarib bo'lmaydi", "Невозможно выполнить операцию"));
        if (Date.now() - t.create_time > TIMEOUT) { await cancel(t, 4, -1); return fail(-31008, M("Tranzaksiya muddati o'tgan", "Истек срок транзакции")); }
        return ok({ create_time: t.create_time, transaction: String(t.id), state: 1 });
      }
      const c = await checkOrder(p.amount, p.account);
      if (c.e) return fail(...c.e);
      const busy = await env.DB.prepare("SELECT id FROM paytx WHERE provider = 'payme' AND order_id = ? AND state IN (1, 2)").bind(c.o.id).first();
      if (busy) return fail(-31050, M("Buyurtma bo'yicha boshqa to'lov kutilmoqda", "Заказ ожидает другую оплату"), "order_id");
      const now = Date.now();
      await env.DB.prepare("INSERT INTO paytx (provider, ext_id, order_id, amount, state, create_time, payme_time) VALUES ('payme', ?, ?, ?, 1, ?, ?)")
        .bind(String(p.id), c.o.id, Number(p.amount), now, Number(p.time) || now).run();
      t = await txRow(p.id);
      return ok({ create_time: t.create_time, transaction: String(t.id), state: 1 });
    }
    case "PerformTransaction": {
      const t = await txRow(p.id);
      if (!t) return fail(-31003, M("Tranzaksiya topilmadi", "Транзакция не найдена"));
      if (t.state === 2) return ok({ transaction: String(t.id), perform_time: t.perform_time, state: 2 });
      if (t.state !== 1) return fail(-31008, M("Amalni bajarib bo'lmaydi", "Невозможно выполнить операцию"));
      if (Date.now() - t.create_time > TIMEOUT) { await cancel(t, 4, -1); return fail(-31008, M("Tranzaksiya muddati o'tgan", "Истек срок транзакции")); }
      const now = Date.now();
      await env.DB.prepare("UPDATE paytx SET state = 2, perform_time = ? WHERE id = ?").bind(now, t.id).run();
      const o = await getOrder(env, t.order_id);
      if (o) await markPaid(env, o, "payme", p.id);
      return ok({ transaction: String(t.id), perform_time: now, state: 2 });
    }
    case "CancelTransaction": {
      const t = await txRow(p.id);
      if (!t) return fail(-31003, M("Tranzaksiya topilmadi", "Транзакция не найдена"));
      if (t.state === 1) { const n = await cancel(t, Number(p.reason) || null, -1); return ok({ transaction: String(n.id), cancel_time: n.cancel_time, state: -1 }); }
      if (t.state === 2) return fail(-31007, M("Xizmat to'liq ko'rsatilgan, bekor qilib bo'lmaydi", "Услуга оказана, отмена невозможна"));
      return ok({ transaction: String(t.id), cancel_time: t.cancel_time, state: t.state });
    }
    case "CheckTransaction": {
      const t = await txRow(p.id);
      if (!t) return fail(-31003, M("Tranzaksiya topilmadi", "Транзакция не найдена"));
      return ok(view(t));
    }
    case "GetStatement": {
      const rows = (await env.DB.prepare("SELECT * FROM paytx WHERE provider = 'payme' AND payme_time BETWEEN ? AND ? ORDER BY payme_time").bind(Number(p.from) || 0, Number(p.to) || 0).all()).results || [];
      return ok({ transactions: rows.map(t => ({ id: t.ext_id, time: t.payme_time, amount: t.amount, account: { order_id: String(t.order_id) }, ...view(t) })) });
    }
    default:
      return fail(-32601, M("Metod topilmadi", "Метод не найден"), body.method);
  }
}
