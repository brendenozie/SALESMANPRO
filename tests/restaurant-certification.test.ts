/**
 * tests/restaurant-certification.test.ts
 *
 * The restaurant lifecycle, customer to kitchen to rider and back, through the real API routes and a real
 * database. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/restaurant_test?replicaSet=rs0" npm run test:restaurant
 *
 * Pass a name pattern to run one group, e.g. "^[A-C]", so groups can run side by side on separate databases.
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.NEXTAUTH_SECRET = "test-only-secret-at-least-32-characters";
process.env.NEXT_PUBLIC_SITE_URL = "http://shop.test";
for (const key of ["WHATSAPP_API_URL", "SMS_API_KEY", "CRON_SECRET"]) process.env[key] = "";

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";
import { syncAuthoritativePayment } from "../lib/payments/syncPayment";
import { dishPrice } from "../lib/restaurant/dishOptions";
import { retryOrderUpdates } from "../lib/restaurant/orderNotifier";
import { getOrderingStatus, isOpenAt } from "../lib/restaurant/orderPolicies";
import { getOrderStage } from "../lib/restaurant/orderLifecycle";
import { transitionDeliveryStatus } from "../lib/delivery-lifecycle";
import { getRestaurantDashboardData } from "../lib/multi-vertical-dashboard-service";
import { resolveOrderTracking } from "../lib/tracking/orderTrackingService";
import { canAccessRoute, resolveAuthorizationContext, ROLE_TEMPLATE_MAP, invalidateUserAuthCache } from "../lib/rbac";
import * as limits from "../lib/subscriptions/enforce-limits";
import * as ordersApi from "../app/api/shop/orders/route";
import * as pricingApi from "../app/api/shop/pricing/route";
import * as trackApi from "../app/api/shop/orders/track/route";
import * as infoApi from "../app/api/shop/restaurant/info/route";
import * as bookTableApi from "../app/api/shop/restaurant/reservations/route";
import * as boardApi from "../app/api/pos/restaurant/orders/route";
import * as policiesApi from "../app/api/pos/restaurant/policies/route";
import * as kdsApi from "../app/api/pos/kds/route";
import * as tablesApi from "../app/api/pos/restaurant/tables/route";
import * as areasApi from "../app/api/pos/restaurant/areas/route";
import * as sessionsApi from "../app/api/pos/restaurant/sessions/route";
import * as mergeApi from "../app/api/pos/restaurant/merge/route";
import * as splitApi from "../app/api/pos/restaurant/split/route";
import * as ingredientsApi from "../app/api/pos/restaurant/ingredients/route";
import * as recipesApi from "../app/api/pos/restaurant/recipes/route";
import * as staffReservationsApi from "../app/api/pos/restaurant/reservations/route";
import * as productsApi from "../app/api/admin/products/route";
import * as productApi from "../app/api/admin/products/[id]/route";
import * as adminOrdersApi from "../app/api/admin/customer-orders/route";
import * as adminOrderApi from "../app/api/admin/orders/[id]/route";
import * as dashboardApi from "../app/api/admin/dashboard/restaurent/[slug]/route";
import * as deliveriesApi from "../app/api/admin/deliveries/route";

// Which plan may publish listings is a billing rule with its own tests.
(limits as any).enforceMarketplaceItemLimit = async () => ({ allowed: true });

const notices: any[] = [];
(NotificationService as any).publishEvent = async (e: any) => (notices.push(e), { success: true });
const mail: any[] = [];
let mailWorks = true;
(EmailService as any).sendEmail = async (m: any) => {
  if (!mailWorks) return { success: false, error: "gateway down" };
  mail.push(m);
  return { success: true, provider: "SMTP" };
};
globalThis.fetch = (async () => {
  throw new Error("network blocked in tests");
}) as any;

const id = () => randomBytes(12).toString("hex");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(what: string, probe: () => Promise<T | null | undefined | false> | T | null | undefined | false): Promise<T> {
  for (let i = 0; i < 100; i++) {
    const v = await probe();
    if (v) return v;
    await wait(50);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

async function person(role: string, companyId: string | null, name = role) {
  const user = id();
  await prisma.$runCommandRaw({
    insert: "User",
    documents: [{ _id: { $oid: user }, name, email: `${user}@example.com`, phone: "0700000001", role, isActive: true, authVersion: 1, ...(companyId ? { companyId: { $oid: companyId } } : {}) }],
  });
  const token = await encode({ token: { id: user, sub: user, name, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { user, token };
}
async function staff(companyId: string, template: string, name: string) {
  const t = ROLE_TEMPLATE_MAP.get(template)!;
  const p = await person("STAFF", companyId, name);
  const role = await prisma.role.create({ data: { name: `${t.name}-${id()}`, companyId, permissions: t.permissions } as any });
  const profile = await prisma.staffProfile.create({
    data: { userId: p.user, companyId, jobTitle: t.name, department: "Restaurant", roleId: role.id, accessScope: t.defaultScope } as any,
  });
  return { ...p, profile: profile.id, role: role.id };
}

type Restaurant = Awaited<ReturnType<typeof makeRestaurant>>;
async function makeRestaurant(opts: { policies?: any; hours?: any; dish?: any; shipping?: any } = {}) {
  const store = id();
  const owner = await person("ADMIN", store, "Owner");
  const shipping = opts.shipping ? await prisma.shippingSettings.create({ data: opts.shipping }) : null;
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{
      _id: { $oid: store }, name: "Mama Njeri", slug: `r${store}`, category: "Restaurant & Food Delivery", contactEmail: "r@example.com", address: "Moi Avenue", userId: { $oid: owner.user },
      ...(opts.policies ? { restaurantOrderPolicies: opts.policies } : {}), ...(opts.hours ? { openingHours: opts.hours } : {}),
      ...(shipping ? { shippingSettingsId: { $oid: shipping.id } } : {}),
    }],
  });
  const category = id();
  await prisma.$runCommandRaw({ insert: "ProductCategory", documents: [{ _id: { $oid: category }, name: "Mains", slug: `m${store}`, description: "", companyId: { $oid: store } }] });
  const r = { store, slug: `r${store}`, owner, category };
  // The menu screen's own request: made to order, shown on the website.
  const dish = await call(productsApi.POST, "POST", {
    token: owner.token,
    body: {
      companyId: store, name: "Beef Burger", description: "With chips", productCategoryId: category, costPrice: 200, sellingPrice: 500, discount: 0, images: [], isAvailable: true, trackStock: false,
      option: [{ category: "Size", name: "Regular", extraPrice: 0 }, { category: "Size", name: "Large", extraPrice: 150 }, { category: "Add-on", name: "Cheese", extraPrice: 50 }, { category: "Add-on", name: "Bacon", extraPrice: 80 }],
      publishToMarketplace: true, ...(opts.dish || {}),
    },
  });
  assert.equal(dish.status, 201, JSON.stringify(dish.json));
  const listing = await prisma.marketplaceListings.findFirstOrThrow({ where: { productId: dish.json.data.id } });
  await prisma.restaurantTable.create({ data: { companyId: store, tableNumber: "T4", name: "Table 4" } });
  const table = await prisma.restaurantTable.findFirstOrThrow({ where: { companyId: store } });
  return { ...r, product: dish.json.data.id as string, listing: listing.id, table: table.id };
}

async function call(handler: any, method: string, opts: { token?: string; body?: any; query?: Record<string, string>; params?: any; path?: string } = {}) {
  const qs = opts.query ? `?${new URLSearchParams(opts.query)}` : "";
  const req = new NextRequest(`http://localhost${opts.path || "/api/test"}${qs}`, {
    method,
    ...(opts.body ? { body: JSON.stringify(opts.body) } : {}),
    headers: { "Content-Type": "application/json", "x-forwarded-for": id(), ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
  });
  const res = await handler(req as any, { params: opts.params || {} } as any);
  return { status: res.status, json: await res.json() };
}

const GUEST = { name: "Wanjiku Kamau", email: "wanjiku@example.com", phone: "0712345678" };
const order = (r: Restaurant, extra: any = {}, token?: string) =>
  call(ordersApi.POST, "POST", {
    token,
    body: {
      companyId: r.store, ...GUEST, serviceMode: "DELIVERY", shippingMethod: "Standard", paymentOption: "cod",
      shippingAddress: { display_name: "Kilimani 4B", lat: -1.29, lng: 36.78 },
      items: [{ marketplaceListingId: r.listing, quantity: 1, selectedOptions: [{ category: "Size", name: "Regular" }] }],
      ...extra,
    },
  });
async function placed(r: Restaurant, extra: any = {}, token?: string) {
  const res = await order(r, extra, token);
  assert.equal(res.status, 201, JSON.stringify(res.json).slice(0, 400));
  return res.json.data.order as any;
}
const load = (orderId: string) => prisma.customerOrder.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, Payment: true, Delivery: { include: { proofs: true } } } }) as any;
const act = (r: Restaurant, token: string, orderId: string, action: string, body: any = {}) => call(boardApi.PATCH, "PATCH", { token, body: { companyId: r.store, orderId, action, ...body } });
async function must(p: Promise<{ status: number; json: any }>) {
  const res = await p;
  assert.ok(res.status < 300, `${res.status} ${JSON.stringify(res.json).slice(0, 300)}`);
  return res.json;
}
const board = async (r: Restaurant, token: string, view = "open") => (await must(call(boardApi.GET, "GET", { token, query: { companyId: r.store, view, riders: "true" } }))).data;
const tickets = async (r: Restaurant, token: string) => (await must(call(kdsApi.GET, "GET", { token, query: { companyId: r.store } }))).tickets as any[];
const track = async (r: Restaurant, tracking: string) => (await must(call(trackApi.GET, "GET", { query: { query: tracking, storeSlug: r.slug } }))).data;
const paid = (orderId: string, amount: number, tx = `PSK-${id()}`) =>
  syncAuthoritativePayment({ orderId, transactionId: tx, amount, provider: "PAYSTACK", status: "COMPLETED", paidAt: new Date() });
/** An online order whose customer has not paid yet. The gateway cannot be reached in tests, so the order is left waiting. */
async function unpaidOnline(r: Restaurant, extra: any = {}) {
  await order(r, { paymentOption: "mpesa", ...extra });
  return prisma.customerOrder.findFirstOrThrow({ where: { companyId: r.store }, orderBy: { createdAt: "desc" } });
}
const saidTo = (event: RegExp) => until(`message ${event}`, () => mail.find((m) => event.test(m.data.message)));

const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0, failed = 0;
async function check(name: string, fn: () => Promise<void>) {
  if (only && !only.test(name)) return;
  notices.length = mail.length = 0;
  mailWorks = true;
  try {
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (e: any) {
    failed++;
    console.log(`[FAIL] ${name}: ${String(e?.stack || e).split("\n").filter((l) => !/node_modules|node:/.test(l)).slice(0, 6).join(" | ").slice(0, 700)}`);
  }
}

async function run() {
  // ------------------------------------------------------------ A. The whole journey
  await check("A1 dish to delivery: customer, admin, kitchen, rider, stock and reports all agree", async () => {
    const r = await makeRestaurant({ shipping: { standardRate: 150, expressRate: 0 } });
    const manager = await staff(r.store, "restaurant_manager", "Manager Mary");
    const cook = await staff(r.store, "kitchen_staff", "Cook Kim");
    const rider = await staff(r.store, "delivery_rider", "Rider Ray");
    const beef = await must(call(ingredientsApi.POST, "POST", { token: r.owner.token, body: { companyId: r.store, name: "Beef", unit: "kg", currentStock: 1, minStock: 0.8, costPerUnit: 700 } }));
    await must(call(recipesApi.POST, "POST", { token: r.owner.token, body: { companyId: r.store, productId: r.product, ingredientId: beef.data.id, quantityRequired: 150, unit: "g" } }));

    const items = [{ marketplaceListingId: r.listing, quantity: 2, selectedOptions: [{ category: "Size", name: "Large" }, { category: "Add-on", name: "Cheese" }, { category: "Add-on", name: "Bacon" }] }];
    const quote = await must(call(pricingApi.POST, "POST", { body: { companyId: r.store, items, serviceMode: "DELIVERY", shippingMethod: "Standard" } }));
    assert.deepEqual([quote.data.subtotal, quote.data.shipping, quote.data.total], [1560, 150, 1710]);
    const o = await placed(r, { items, notes: "No onions", deliveryInstructions: "Gate 12" });
    assert.equal(o.totalFinalPrice, 1710);
    assert.deepEqual([o.serviceMode, o.delivery, o.deliveryInstructions, o.notes], ["DELIVERY", true, "Gate 12", "No onions"]);
    assert.ok(notices.some((n) => n.eventType === "ORDER_CREATED" && n.companyId === r.store) || (await until("staff notice", () => notices.some((n) => n.eventType === "ORDER_CREATED"))));
    await saidTo(/received your order/);

    const [card] = (await board(r, manager.token)).orders;
    assert.deepEqual([card.stage, card.items[0].options, card.total, card.paid], ["PENDING", ["Large", "Cheese", "Bacon"], 1710, false]);
    await must(act(r, manager.token, o.id, "ACCEPT", { prepMinutes: 25 }));
    await saidTo(/accepted.*25 minutes/);

    const [ticket] = await tickets(r, cook.token);
    assert.deepEqual([ticket.id, ticket.notes, ticket.items[0].quantity, ticket.items[0].kitchenStatus], [o.id, "No onions", 2, "SENT"]);
    await must(call(kdsApi.PATCH, "PATCH", { token: cook.token, body: { companyId: r.store, orderId: o.id, itemId: ticket.items[0].id, status: "COOKING" } }));
    assert.equal(getOrderStage(await load(o.id)), "PREPARING");
    await saidTo(/kitchen has started/);
    const stock = await until("beef used", async () => {
      const b = await prisma.restaurantIngredient.findUniqueOrThrow({ where: { id: beef.data.id } });
      return b.currentStock < 1 && b;
    });
    assert.ok(Math.abs(stock.currentStock - 0.7) < 1e-9);
    assert.ok(notices.some((n) => n.eventType === "LOW_STOCK_WARNING" && /Beef/.test(n.title)));

    const { riders } = await board(r, manager.token);
    assert.deepEqual(riders.map((x: any) => x.name), ["Rider Ray"]);
    await must(act(r, manager.token, o.id, "ASSIGN_RIDER", { riderId: rider.user }));
    assert.ok(notices.some((n) => n.eventType === "RIDER_ASSIGNED" && n.recipientPolicy.userIds[0] === rider.user));
    await must(act(r, cook.token, o.id, "READY"));

    const mine = (await board(r, rider.token)).orders;
    assert.deepEqual([mine.length, mine[0].id, mine[0].actions, mine[0].history.length], [1, o.id, ["DISPATCH"], 0]);
    await must(act(r, rider.token, o.id, "DISPATCH"));
    const code = (await load(o.id)).Delivery.proofs[0].otpCode;
    const sent = await saidTo(/on its way/);
    assert.match(sent.data.message, new RegExp(`Rider Ray.*${code}`));
    const midway = await track(r, o.trackingNumber);
    assert.deepEqual([midway.deliveryStatus, midway.rider.name, midway.steps.length], ["On the way", "Rider Ray", 6]);

    assert.equal((await act(r, rider.token, o.id, "COMPLETE", { handoverCode: "0000", cashReceived: true })).status, 400);
    assert.equal((await act(r, rider.token, o.id, "COMPLETE", { handoverCode: code })).status, 400, "cash must be confirmed");
    await must(act(r, rider.token, o.id, "COMPLETE", { handoverCode: code, cashReceived: true }));
    const done = await load(o.id);
    assert.deepEqual([done.status, done.paymentStatus, done.paymentMethod, done.trackingNumber], ["COMPLETED", "COMPLETED", "CASH", o.trackingNumber]);
    assert.equal(done.Payment.filter((p: any) => p.status === "COMPLETED").length, 1);
    assert.equal(done.Payment.filter((p: any) => p.status === "PENDING").length, 0);
    await saidTo(/has been delivered/);
    assert.equal((await track(r, o.trackingNumber)).deliveryStatus, "Delivered");
    assert.deepEqual(done.orderAudits.map((a: any) => a.action), ["ACCEPT", "START", "ASSIGN_RIDER", "READY", "DISPATCH", "COMPLETE"]);
    assert.deepEqual(done.orderAudits.map((a: any) => a.actor.name), ["Manager Mary", "Cook Kim", "Manager Mary", "Cook Kim", "Rider Ray", "Rider Ray"]);

    const d = await getRestaurantDashboardData(r.store);
    assert.deepEqual([d.business.totalSales, d.business.completedOrders, d.menuPerformance.bestSellers[0].name, d.menuPerformance.bestSellers[0].quantity], [1710, 1, "Beef Burger", 2]);
    const l = await prisma.marketplaceListings.findUniqueOrThrow({ where: { id: r.listing } });
    assert.equal(l.isAvailable, true, "a dish cooked to order stays on sale");
    assert.equal(await prisma.storeBalance?.count?.({ where: { companyId: r.store } }).catch(() => 0) ?? 0, 0);
  });
  await check("A2 takeaway paid at the counter never touches delivery", async () => {
    const r = await makeRestaurant({ shipping: { standardRate: 150 } });
    const cashier = await staff(r.store, "cashier", "Cashier Cate");
    const o = await placed(r, { serviceMode: "TAKEAWAY", shippingMethod: "pickup", paymentOption: "pickupatshop", shippingAddress: undefined, deliveryTimeSlot: "13:30" });
    assert.deepEqual([o.totalFinalPrice, o.totalShipping, o.delivery, o.deliveryTimeSlot], [500, 0, false, "13:30"]);
    await must(act(r, r.owner.token, o.id, "READY"));
    await saidTo(/ready to collect/);
    assert.equal((await load(o.id)).status, "READY_FOR_PICKUP");
    assert.equal((await act(r, r.owner.token, o.id, "DISPATCH")).status, 409);
    await must(act(r, cashier.token, o.id, "COMPLETE", { cashReceived: true }));
    const done = await load(o.id);
    assert.deepEqual([done.status, done.paymentStatus, done.deliveryId], ["COMPLETED", "COMPLETED", null]);
    assert.deepEqual((await track(r, o.trackingNumber)).steps.map((s: any) => s.title), ["Order placed", "Accepted", "In the kitchen", "Ready to collect", "Collected"]);
  });
  await check("A3 older checkouts that send AT SHOP are not charged for delivery either", async () => {
    const r = await makeRestaurant({ shipping: { standardRate: 150 } });
    const o = await placed(r, { serviceMode: "TAKEAWAY", shippingMethod: "AT SHOP" });
    assert.equal(o.totalFinalPrice, 500);
  });

  // ------------------------------------------------------------ B. Money
  await check("B1 an unpaid online order waits; payment sends it to the kitchen once", async () => {
    const r = await makeRestaurant();
    const o = await unpaidOnline(r);
    assert.equal(o.kitchenStatus, "NOT_SENT");
    assert.equal((await tickets(r, r.owner.token)).length, 0);
    assert.equal((await board(r, r.owner.token)).orders[0].stage, "PENDING_PAYMENT");
    assert.equal((await act(r, r.owner.token, o.id, "START")).status, 409);
    assert.equal((await act(r, r.owner.token, o.id, "TAKE_PAYMENT")).status, 409);
    const ref = `PSK-${id()}`;
    await paid(o.id, 500, ref);
    await paid(o.id, 500, ref);
    const t = await tickets(r, r.owner.token);
    assert.deepEqual([t.length, t[0].items[0].kitchenStatus], [1, "SENT"]);
    await saidTo(/received your payment/);
    await wait(200);
    assert.equal(mail.filter((m) => /received your payment/.test(m.data.message)).length, 1);
    assert.equal(await prisma.payment.count({ where: { orderId: o.id, status: "COMPLETED" } }), 1);
  });
  await check("B2 a failed payment never reaches the kitchen", async () => {
    const r = await makeRestaurant();
    const o = await unpaidOnline(r);
    await syncAuthoritativePayment({ orderId: o.id, transactionId: `F-${id()}`, amount: 500, provider: "MPESA", status: "FAILED" });
    assert.equal((await tickets(r, r.owner.token)).length, 0);
    assert.equal((await track(r, o.trackingNumber!)).steps[0].description, "Waiting for your payment");
  });
  await check("B3 a late payment does not pull an order back, and one for a cancelled order asks for a refund", async () => {
    const r = await makeRestaurant();
    const o = await placed(r);
    await must(act(r, r.owner.token, o.id, "READY"));
    await paid(o.id, 500);
    assert.deepEqual([(await load(o.id)).kitchenStatus, getOrderStage(await load(o.id))], ["READY", "READY"]);
    const c = await unpaidOnline(r);
    await must(act(r, r.owner.token, c.id, "CANCEL", { reason: "Kitchen closed" }));
    await paid(c.id, 500);
    assert.equal((await load(c.id)).status, "CANCELLED");
    assert.ok(notices.some((n) => /cancelled order/.test(n.title) && /refund/.test(n.message)));
  });
  await check("B4 card details sent by an old checkout are never stored", async () => {
    const r = await makeRestaurant();
    const o = await placed(r, { paymentData: { cardNumber: "4111111111111111", cvv: "123", cardExpiry: "12/30", keep: "yes" }, metadata: { deep: { cardNumber: "4111111111111111" } } });
    const raw = JSON.stringify(await prisma.customerOrder.findUniqueOrThrow({ where: { id: o.id } }));
    assert.ok(!raw.includes("4111") && !raw.includes("12/30"), "card data stored");
    assert.ok(raw.includes('"keep":"yes"'));
  });
  await check("B5 a client's price, made-up extra or foreign dish is ignored or refused", async () => {
    const r = await makeRestaurant();
    const other = await makeRestaurant();
    const o = await placed(r, { totalPrice: 1, items: [{ marketplaceListingId: r.listing, quantity: 1, price: 1, totalPrice: 1, selectedOptions: [{ category: "Size", name: "Large", extraPrice: 0 }] }] });
    assert.equal(o.totalFinalPrice, 650);
    assert.equal((await order(r, { items: [{ marketplaceListingId: r.listing, quantity: 1, selectedOptions: [{ category: "Size", name: "Free" }] }] })).status, 400);
    assert.ok((await order(r, { items: [{ marketplaceListingId: other.listing, quantity: 1 }] })).status >= 400);
  });
  await check("B6 a discounted dish costs what the menu shows", async () => {
    const r = await makeRestaurant({ dish: { sellingPrice: 1000, discount: 10 } });
    const l = await prisma.marketplaceListings.findUniqueOrThrow({ where: { id: r.listing } });
    assert.equal(l.finalPrice, 900);
    assert.equal((await placed(r, { serviceMode: "TAKEAWAY" })).totalFinalPrice, 900);
  });
  await check("B8 the register asks for exactly what the order records, with tax and with a deal", async () => {
    for (const change of [{}, { tax: 16 }, { discount: 10, isOnOffer: true, finalPrice: 450, tax: 8 }] as any[]) {
      const r = await makeRestaurant();
      const l = await prisma.marketplaceListings.update({ where: { id: r.listing }, data: change });
      for (const selectedOptions of [[{ category: "Size", name: "Regular" }], [{ category: "Size", name: "Large" }, { category: "Add-on", name: "Cheese" }]]) {
        const c = dishPrice(l, selectedOptions);
        const shown = c.price + Math.round(c.price * c.taxRate) / 100;
        const o = await placed(r, { serviceMode: "TAKEAWAY", items: [{ marketplaceListingId: r.listing, quantity: 1, selectedOptions }] });
        assert.equal(o.totalFinalPrice, shown, JSON.stringify([change, selectedOptions]));
        if (selectedOptions.length === 1) assert.equal(dishPrice(l).price, c.price, "the menu tile disagrees");
        if (change.discount && selectedOptions.length === 1) assert.equal(shown, 486);
      }
    }
  });
  await check("B7 a double tap places one order", async () => {
    const r = await makeRestaurant();
    const key = id();
    const a = await order(r, { idempotencyKey: key });
    const b = await order(r, { idempotencyKey: key });
    assert.deepEqual([a.status, b.status, b.json.data.order.id], [201, 200, a.json.data.order.id]);
    assert.equal(await prisma.customerOrder.count({ where: { companyId: r.store } }), 1);
    const same = id();
    const together = await Promise.all([1, 2, 3, 4].map(() => order(r, { idempotencyKey: same })));
    assert.deepEqual([together.filter((x) => x.status === 201).length, together.every((x) => x.status < 300), new Set(together.map((x) => x.json.data.order.id)).size], [1, true, 1], JSON.stringify(together.map((x) => [x.status, x.json.error])));
    assert.equal(await prisma.customerOrder.count({ where: { companyId: r.store } }), 2);
    const other = await makeRestaurant();
    const c = await order(other, { idempotencyKey: key });
    assert.notEqual(c.json.data.order.id, a.json.data.order.id, "another store's order was returned");
  });

  // ------------------------------------------------------------ C. Dishes and stock
  await check("C1 a made-to-order dish sells again and again; one with portions runs out", async () => {
    const r = await makeRestaurant();
    for (let i = 0; i < 3; i++) await placed(r);
    const cake = await makeRestaurant({ dish: { name: "Cake", trackStock: true, quantity: 2, option: [] } });
    await placed(cake, { items: [{ marketplaceListingId: cake.listing, quantity: 2 }] });
    const l = await prisma.marketplaceListings.findUniqueOrThrow({ where: { id: cake.listing } });
    assert.deepEqual([l.quantity, l.isAvailable], [0, false]);
    const no = await order(cake, { items: [{ marketplaceListingId: cake.listing, quantity: 1 }] });
    assert.ok(no.status >= 400 && no.status < 500, String(no.status));
  });
  await check("C2 switching a dish off, changing its price and hiding it reach the website", async () => {
    const r = await makeRestaurant();
    const save = (body: any) => must(call(productApi.PUT, "PUT", { token: r.owner.token, params: { id: r.product }, body: { companyId: r.store, ...body } }));
    await save({ sellingPrice: 600 });
    assert.equal((await placed(r, { serviceMode: "TAKEAWAY" })).totalFinalPrice, 600);
    await save({ isAvailable: false });
    assert.ok((await order(r)).status >= 400);
    await save({ isAvailable: true });
    await placed(r);
  });
  await check("C3 cancelling gives stock back once, and ingredients only if cooking had not begun", async () => {
    const r = await makeRestaurant({ dish: { trackStock: true, quantity: 5 } });
    const flour = await must(call(ingredientsApi.POST, "POST", { token: r.owner.token, body: { companyId: r.store, name: "Flour", unit: "g", currentStock: 1000 } }));
    await must(call(recipesApi.POST, "POST", { token: r.owner.token, body: { companyId: r.store, productId: r.product, ingredientId: flour.data.id, quantityRequired: 100 } }));
    const left = async () => [(await prisma.marketplaceListings.findUniqueOrThrow({ where: { id: r.listing } })).quantity, (await prisma.restaurantIngredient.findUniqueOrThrow({ where: { id: flour.data.id } })).currentStock];
    const a = await placed(r);
    assert.deepEqual(await left(), [4, 1000]);
    await must(act(r, r.owner.token, a.id, "CANCEL", { reason: "Changed their mind" }));
    await must(act(r, r.owner.token, a.id, "CANCEL", { reason: "Again" }));
    assert.deepEqual(await left(), [5, 1000]);
    await saidTo(/cancelled.*Changed their mind/);
    const b = await placed(r);
    await must(act(r, r.owner.token, b.id, "START"));
    await must(act(r, r.owner.token, b.id, "START"));
    assert.deepEqual(await left(), [4, 900]);
    await must(act(r, r.owner.token, b.id, "CANCEL", { reason: "Burnt" }));
    assert.deepEqual(await left(), [5, 900]);
    assert.equal(await prisma.payment.count({ where: { orderId: b.id, status: "PENDING" } }), 0);
  });

  // ------------------------------------------------------------ D. Ordering rules
  await check("D1 paused, closed, wrong area, too small and unknown table are refused with a reason", async () => {
    const r = await makeRestaurant({ policies: { minDeliveryOrder: 800, deliveryZones: [{ name: "Kilimani", fee: 100 }, { name: "Karen", fee: 300 }], payLaterEnabled: true } });
    const why = async (extra: any) => { const x = await order(r, extra); assert.ok(x.status >= 400 && x.status < 500, `${x.status}`); return x.json.error as string; };
    assert.match(await why({ deliveryZone: "Kilimani" }), /smallest delivery order is KES 800/);
    assert.match(await why({ deliveryZone: "Mombasa" }), /areas we deliver to: Kilimani, Karen/);
    assert.match(await why({ serviceMode: "DELIVERY", deliveryZone: "Karen", shippingAddress: undefined }), /address/);
    assert.match(await why({ serviceMode: "DINE_IN", tableNumber: "T99" }), /could not find table/);
    const items = [{ marketplaceListingId: r.listing, quantity: 2, selectedOptions: [{ category: "Size", name: "Regular" }] }];
    assert.equal((await placed(r, { items, deliveryZone: "karen" })).totalFinalPrice, 1300);
    const set = (body: any, token = r.owner.token) => call(policiesApi.PATCH, "PATCH", { token, body: { companyId: r.store, ...body } });
    await must(set({ acceptingOrders: false }));
    assert.match(await why({ items, deliveryZone: "Karen" }), /not taking online orders/);
    const info = await must(call(infoApi.GET, "GET", { query: { slug: r.slug } }));
    assert.deepEqual([info.data.open, info.data.deliveryZones.length, info.data.minDeliveryOrder], [false, 2, 800]);
    await must(set({ acceptingOrders: true, payLaterEnabled: false, dineInEnabled: false }));
    assert.match(await why({ items, deliveryZone: "Karen" }), /pay online/);
    assert.match(await why({ serviceMode: "DINE_IN", tableNumber: "T4", paymentOption: "mpesa" }), /does not offer table orders/);
    const cook = await staff(r.store, "kitchen_staff", "Cook");
    assert.equal((await set({ acceptingOrders: false }, cook.token)).status, 403);
  });
  await check("D2 opening hours work, including past midnight", async () => {
    const at = (iso: string) => new Date(iso).getTime(); // 180 minutes ahead of UTC
    const hours = { fri: { open: "18:00", close: "02:00" }, sat: { open: "", close: "" }, mon: { open: "09:00", close: "17:00" } };
    const p = { timezoneOffsetMinutes: 180 };
    assert.equal(isOpenAt(hours, p, at("2026-12-25T16:00:00Z")), true); // Friday 19:00
    assert.equal(isOpenAt(hours, p, at("2026-12-25T22:30:00Z")), true); // Saturday 01:30
    assert.equal(isOpenAt(hours, p, at("2026-12-25T23:30:00Z")), false); // Saturday 02:30
    assert.equal(isOpenAt(hours, p, at("2026-12-28T06:00:00Z")), true); // Monday 09:00
    assert.equal(isOpenAt(hours, p, at("2026-12-28T14:00:00Z")), false); // Monday 17:00
    assert.equal(isOpenAt(null, p), null);
    assert.equal(getOrderingStatus({ restaurantOrderPolicies: { enforceOpeningHours: true }, openingHours: hours }, at("2026-12-27T10:00:00Z")).open, false);
    assert.equal(getOrderingStatus({ openingHours: hours }, at("2026-12-27T10:00:00Z")).open, true, "existing restaurants keep taking orders");
  });
  await check("D3 a guest cannot pose as staff or push an unpaid order to the kitchen", async () => {
    const r = await makeRestaurant();
    const o = await unpaidOnline(r, { kitchenStatus: "SENT", tableId: r.table, channel: "POS", isHeld: true, cashierName: "Fake", posSessionId: id(), operatorId: id() });
    assert.deepEqual([o.kitchenStatus, o.tableId, o.channel, o.isHeld, o.cashierName, o.posSessionId, o.operatorId], ["NOT_SENT", null, "WEBSITE", false, null, null, null]);
    assert.equal((await prisma.restaurantTable.findUniqueOrThrow({ where: { id: r.table } })).status, "AVAILABLE");
    assert.equal((await order(r, { paymentOption: "cash" })).status, 403);
    const stranger = await makeRestaurant();
    assert.equal((await order(r, { paymentOption: "cash" }, stranger.owner.token)).status, 403, "another store's staff recorded a cash sale here");
  });

  // ------------------------------------------------------------ E. Order lifecycle rules
  await check("E1 steps cannot be skipped, repeated steps do nothing twice", async () => {
    const r = await makeRestaurant();
    const o = await placed(r);
    assert.equal((await act(r, r.owner.token, o.id, "COMPLETE", { cashReceived: true })).status, 409);
    assert.equal((await act(r, r.owner.token, o.id, "DISPATCH")).status, 409);
    await must(act(r, r.owner.token, o.id, "ACCEPT"));
    await must(act(r, r.owner.token, o.id, "ACCEPT"));
    await must(act(r, r.owner.token, o.id, "READY"));
    assert.equal((await act(r, r.owner.token, o.id, "DISPATCH")).status, 409, "no rider yet");
    await saidTo(/ready/);
    await wait(200);
    const x = await load(o.id);
    assert.deepEqual(x.orderAudits.map((a: any) => a.action), ["ACCEPT", "READY"]);
    assert.equal(mail.filter((m) => /has been accepted/.test(m.data.message)).length, 1);
  });
  await check("E2 declining needs a reason and tells the customer", async () => {
    const r = await makeRestaurant();
    const o = await placed(r);
    assert.equal((await act(r, r.owner.token, o.id, "REJECT")).status, 400);
    await must(act(r, r.owner.token, o.id, "REJECT", { reason: "Out of beef" }));
    await saidTo(/could not take your order.*Out of beef/);
    const t = await track(r, o.trackingNumber);
    assert.deepEqual([t.deliveryStatus, t.steps[1].description], ["Not accepted", "Out of beef"]);
    assert.equal((await tickets(r, r.owner.token)).length, 0);
  });
  await check("E3 a failed delivery can go out again with another rider", async () => {
    const r = await makeRestaurant();
    const one = await staff(r.store, "delivery_rider", "Rider One");
    const two = await staff(r.store, "delivery_rider", "Rider Two");
    const o = await placed(r);
    await must(act(r, r.owner.token, o.id, "ASSIGN_RIDER", { riderId: one.user }));
    await must(act(r, r.owner.token, o.id, "READY"));
    await must(act(r, one.token, o.id, "DISPATCH"));
    await must(act(r, one.token, o.id, "FAIL_DELIVERY", { reason: "Nobody home" }));
    await saidTo(/could not deliver.*Nobody home/);
    assert.equal((await act(r, two.token, o.id, "DISPATCH")).status, 404, "not this rider's order");
    await must(act(r, r.owner.token, o.id, "ASSIGN_RIDER", { riderId: two.user }));
    await must(act(r, two.token, o.id, "DISPATCH"));
    await until("second dispatch message", () => mail.some((m) => /Rider Two/.test(m.data.message)));
    const code = (await load(o.id)).Delivery.proofs[0].otpCode;
    await must(act(r, two.token, o.id, "COMPLETE", { handoverCode: code, cashReceived: true }));
    assert.equal((await load(o.id)).status, "COMPLETED");
  });
  await check("E4 the delivery screens move the order too, and dispatch keeps the customer's tracking number", async () => {
    const r = await makeRestaurant();
    const rider = await staff(r.store, "delivery_rider", "Rider");
    const o = await placed(r);
    await must(act(r, r.owner.token, o.id, "READY"));
    const made = await must(call(deliveriesApi.POST, "POST", { token: r.owner.token, body: { companyId: r.store, orderIds: [o.id], riderId: rider.user, pickupAddress: "Moi Avenue", deliveryAddress: "Kilimani" } }));
    assert.equal((await load(o.id)).trackingNumber, o.trackingNumber);
    assert.equal((await track(r, made.data.trackingNumber)).trackingNumber, o.trackingNumber, "the rider's reference finds the order");
    await transitionDeliveryStatus({ deliveryId: made.data.id, nextStatus: "PICKED_UP" as any, actorName: "Rider" });
    assert.equal(getOrderStage(await load(o.id)), "DISPATCHED");
    await transitionDeliveryStatus({ deliveryId: made.data.id, nextStatus: "RETURNED" as any, actorName: "Rider", failureReason: "Wrong address" });
    assert.equal(getOrderStage(await load(o.id)), "DELIVERY_FAILED");
  });
  await check("E5 the general order APIs follow the same rules", async () => {
    const r = await makeRestaurant();
    const o = await placed(r, { serviceMode: "TAKEAWAY" });
    const patch = (status: string) => call(adminOrdersApi.PATCH, "PATCH", { token: r.owner.token, body: { companyId: r.store, orderId: o.id, status } });
    assert.equal((await patch("COMPLETED")).status, 409);
    assert.equal((await patch("PAID")).status, 400);
    await must(patch("PROCESSING"));
    await saidTo(/accepted/);
    const put = (status: string) => call(adminOrderApi.PUT, "PUT", { token: r.owner.token, params: { id: o.id }, path: `/api/admin/orders/${o.id}`, query: { status } });
    await must(put("READY_FOR_PICKUP"));
    await saidTo(/ready to collect/);
    await must(patch("CANCELLED"));
    assert.equal((await load(o.id)).orderAudits.length, 3);
  });
  await check("E6 a message the gateway refuses is kept and sent later", async () => {
    const r = await makeRestaurant();
    mailWorks = false;
    const o = await placed(r);
    const update = await until("failed update", async () => {
      const u = ((await load(o.id)).customerUpdates || [])[0];
      return u?.status === "FAILED" && u;
    });
    assert.equal(update.attempts, 1);
    mailWorks = true;
    await prisma.customerOrder.update({ where: { id: o.id }, data: { customerUpdateDueAt: new Date(0) } });
    await retryOrderUpdates();
    assert.equal((await load(o.id)).customerUpdates[0].status, "SENT");
    await retryOrderUpdates();
    assert.equal(mail.filter((m) => /received your order/.test(m.data.message)).length, 1);
  });

  // ------------------------------------------------------------ F. Tables and the register
  await check("F1 a table that orders twice pays one bill, counted once", async () => {
    const r = await makeRestaurant({ dish: { trackStock: true, quantity: 10 } });
    const waiter = await staff(r.store, "waiter", "Waiter Wes");
    const s = await must(call(sessionsApi.POST, "POST", { token: waiter.token, body: { companyId: r.store, tableId: r.table, openedById: "staff-pos", guestCount: 3 } }));
    const again = await must(call(sessionsApi.POST, "POST", { token: waiter.token, body: { companyId: r.store, tableId: r.table } }));
    assert.equal(again.data.id, s.data.id);
    const round = (quantity: number) =>
      placed(r, { channel: "POS", serviceMode: "DINE_IN", tableId: r.table, tableSessionId: s.data.id, tableNumber: "T4", paymentOption: "pending", kitchenStatus: "SENT", shippingAddress: undefined, phone: undefined, email: undefined, items: [{ marketplaceListingId: r.listing, quantity, course: "MAIN", selectedOptions: [{ category: "Size", name: "Regular" }] }] }, waiter.token);
    const a = await round(1);
    const b = await round(2);
    assert.deepEqual([a.tableId, a.kitchenStatus, a.items[0].course], [r.table, "SENT", "MAIN"]);
    const [t] = (await must(call(tablesApi.GET, "GET", { token: waiter.token, query: { companyId: r.store } }))).data;
    assert.deepEqual([t.status, t.openOrders.map((o: any) => o.totalFinalPrice), t.openOrders[0].items[0].marketplaceListing.name], ["OCCUPIED", [500, 1000], "Beef Burger"]);
    assert.equal((await call(sessionsApi.DELETE, "DELETE", { token: waiter.token, query: { companyId: r.store, sessionId: s.data.id } })).status, 409, "closed with an unpaid bill");
    await must(act(r, waiter.token, a.id, "TAKE_PAYMENT", { withOrderIds: [b.id], method: "cash" }));
    await must(act(r, waiter.token, a.id, "TAKE_PAYMENT", { method: "cash" }));
    const d = await getRestaurantDashboardData(r.store);
    assert.equal(d.business.totalSales, 1500);
    assert.equal((await prisma.marketplaceListings.findUniqueOrThrow({ where: { id: r.listing } })).quantity, 7);
    assert.equal((await prisma.restaurantTable.findUniqueOrThrow({ where: { id: r.table } })).status, "AVAILABLE");
    assert.equal((await load(a.id)).items.length, 2);
    assert.equal((await call(mergeApi.POST, "POST", { token: waiter.token, body: { companyId: r.store, sourceOrderId: b.id, targetOrderId: a.id } })).status, 409);
  });
  await check("F2 the kitchen screen: stations, serving, and the register's own tickets priced by the server", async () => {
    const r = await makeRestaurant();
    const cook = await staff(r.store, "kitchen_staff", "Cook");
    const fired = await must(call(kdsApi.POST, "POST", { token: r.owner.token, body: { companyId: r.store, tableNumber: "T4", items: [{ id: r.listing, quantity: 2, price: 1, selectedOptions: [{ category: "Size", name: "Regular" }] }] } }));
    assert.equal(fired.order.total, 1000);
    assert.equal(getOrderStage(await load(fired.order.id)), "CONFIRMED", "staff placed it, so it needs no acceptance");
    assert.equal((await call(kdsApi.POST, "POST", { token: cook.token, body: { companyId: r.store, items: [{ id: r.listing, quantity: 1 }] } })).status, 403);
    const o = fired.order.id;
    const kds = (body: any) => call(kdsApi.PATCH, "PATCH", { token: cook.token, body: { companyId: r.store, orderId: o, ...body } });
    assert.equal((await kds({ status: "NONSENSE" })).status, 400);
    await must(kds({ status: "PREPARING" }));
    await must(kds({ status: "SERVED" }));
    let x = await load(o);
    assert.deepEqual([x.kitchenStatus, x.status, x.paymentStatus], ["SERVED", "PROCESSING", "PENDING"], "served but still to pay");
    await must(act(r, r.owner.token, o, "TAKE_PAYMENT", { method: "card" }));
    x = await load(o);
    assert.deepEqual([x.paymentStatus, x.paymentMethod, getOrderStage(x)], ["COMPLETED", "CARD", "COMPLETED"]);
    const paidFirst = await unpaidOnline(r, { serviceMode: "DINE_IN", tableNumber: "t4" });
    assert.equal(paidFirst.tableNumber, "T4");
    await paid(paidFirst.id, 500);
    await must(call(kdsApi.PATCH, "PATCH", { token: cook.token, body: { companyId: r.store, orderId: paidFirst.id, status: "SERVED" } }));
    assert.equal((await load(paidFirst.id)).status, "COMPLETED");
  });
  await check("F3 one dish at a time: the order is ready when every dish is", async () => {
    const r = await makeRestaurant();
    const o = await placed(r, { items: [{ marketplaceListingId: r.listing, quantity: 1, selectedOptions: [{ category: "Size", name: "Regular" }] }, { marketplaceListingId: r.listing, quantity: 1, selectedOptions: [{ category: "Size", name: "Large" }] }] });
    const [a, b] = (await load(o.id)).items;
    const dish = (itemId: string, status: string) => must(call(kdsApi.PATCH, "PATCH", { token: r.owner.token, body: { companyId: r.store, orderId: o.id, itemId, status } }));
    await dish(a.id, "PREPARING");
    assert.deepEqual((await load(o.id)).items.map((i: any) => i.kitchenStatus), ["PREPARING", "SENT"]);
    await dish(a.id, "READY");
    assert.equal(getOrderStage(await load(o.id)), "PREPARING");
    await dish(b.id, "READY");
    assert.equal(getOrderStage(await load(o.id)), "READY");
  });

  // ------------------------------------------------------------ G. Staff access and tenants
  await check("G1 each role can do its job and nothing more", async () => {
    const r = await makeRestaurant();
    const who = Object.fromEntries(await Promise.all(["restaurant_manager", "cashier", "kitchen_staff", "waiter", "delivery_rider", "inventory_manager"].map(async (k) => [k, await staff(r.store, k, k)] as const)));
    const o = await placed(r);
    const cancel = async (k: string) => (await act(r, who[k].token, o.id, "CANCEL", { reason: "x" })).status;
    for (const k of ["cashier", "kitchen_staff", "waiter", "inventory_manager"]) assert.equal(await cancel(k), 403, k);
    assert.equal((await act(r, who.delivery_rider.token, o.id, "CANCEL", { reason: "x" })).status, 403);
    assert.equal((await board(r, who.delivery_rider.token)).orders.length, 0, "a rider sees only their own");
    for (const k of ["cashier", "kitchen_staff", "waiter"]) assert.equal((await act(r, who[k].token, o.id, "ASSIGN_RIDER", { riderId: who.delivery_rider.user })).status, 403, k);
    assert.equal((await act(r, who.kitchen_staff.token, o.id, "TAKE_PAYMENT")).status, 403);
    assert.equal((await call(tablesApi.DELETE, "DELETE", { token: who.waiter.token, query: { companyId: r.store, tableId: r.table } })).status, 403);
    assert.equal((await call(tablesApi.POST, "POST", { token: who.waiter.token, body: { companyId: r.store, tableNumber: "X1" } })).status, 403);
    assert.equal((await call(recipesApi.POST, "POST", { token: who.kitchen_staff.token, body: { companyId: r.store } })).status, 403);
    assert.equal((await call(ingredientsApi.GET, "GET", { token: who.inventory_manager.token, query: { companyId: r.store } })).status, 200);
    assert.equal((await call(productsApi.POST, "POST", { token: who.restaurant_manager.token, body: { companyId: r.store, name: "Soup", productCategoryId: r.category, costPrice: 1, sellingPrice: 2 } })).status, 201);
    const page = async (k: string, path: string) => canAccessRoute(await resolveAuthorizationContext({ id: who[k].user } as any, r.store), `/admin/${r.slug}/${path}`).allowed;
    assert.deepEqual(await Promise.all([page("kitchen_staff", "pos/kds"), page("kitchen_staff", "orders"), page("kitchen_staff", "subscriptions"), page("kitchen_staff", "finance"), page("kitchen_staff", "settings/tables")]), [true, true, false, false, false]);
    assert.deepEqual(await Promise.all([page("delivery_rider", "orders"), page("delivery_rider", "menu"), page("waiter", "reservations"), page("restaurant_manager", "menu")]), [true, false, true, true]);
  });
  await check("G2 access ends when a staff member leaves or their role changes", async () => {
    const r = await makeRestaurant();
    const cook = await staff(r.store, "kitchen_staff", "Cook");
    assert.equal((await tickets(r, cook.token)).length, 0);
    await prisma.role.update({ where: { id: cook.role }, data: { permissions: ["dashboard.view"] } as any });
    await invalidateUserAuthCache(cook.user, r.store);
    assert.equal((await call(kdsApi.GET, "GET", { token: cook.token, query: { companyId: r.store } })).status, 403);
    await prisma.staffProfile.update({ where: { id: cook.profile }, data: { employmentStatus: "TERMINATED" } as any });
    await invalidateUserAuthCache(cook.user, r.store);
    assert.equal((await call(boardApi.GET, "GET", { token: cook.token, query: { companyId: r.store } })).status, 403);
  });
  await check("G3 one restaurant can never read or change another's records", async () => {
    const r = await makeRestaurant();
    const other = await makeRestaurant();
    const o = await placed(r);
    const area = await prisma.restaurantArea.create({ data: { companyId: r.store, name: "Terrace", slug: "terrace" } });
    const session = await prisma.tableSession.create({ data: { companyId: r.store, tableId: r.table, openedById: r.owner.user } });
    const t = other.owner.token;
    const asOther = (body: any) => ({ token: t, body: { companyId: other.store, ...body } });
    const asOtherQ = (query: any) => ({ token: t, query: { companyId: other.store, ...query } });
    const rows: Array<[string, Promise<{ status: number }>]> = [
      ["read order", call(boardApi.GET, "GET", asOtherQ({ orderId: o.id }))],
      ["cancel order", call(boardApi.PATCH, "PATCH", asOther({ orderId: o.id, action: "CANCEL", reason: "x" }))],
      ["kitchen", call(kdsApi.PATCH, "PATCH", asOther({ orderId: o.id, status: "READY" }))],
      ["table status", call(tablesApi.POST, "POST", asOther({ tableId: r.table, status: "OCCUPIED" }))],
      ["table edit", call(tablesApi.PUT, "PUT", asOther({ tableId: r.table, name: "Stolen" }))],
      ["table delete", call(tablesApi.DELETE, "DELETE", asOtherQ({ tableId: r.table }))],
      ["area edit", call(areasApi.PUT, "PUT", asOther({ areaId: area.id, name: "Stolen" }))],
      ["area delete", call(areasApi.DELETE, "DELETE", asOtherQ({ areaId: area.id }))],
      ["session edit", call(sessionsApi.PUT, "PUT", asOther({ sessionId: session.id, notes: "Stolen" }))],
      ["session close", call(sessionsApi.DELETE, "DELETE", asOtherQ({ sessionId: session.id }))],
      ["split", call(splitApi.POST, "POST", asOther({ orderId: o.id, splitType: "EQUAL", splits: [{ amount: 250 }, { amount: 250 }] }))],
      ["claim company", call(boardApi.GET, "GET", { token: t, query: { companyId: r.store } })],
      ["dashboard", call(dashboardApi.GET, "GET", { token: t, params: { slug: r.slug }, path: `/api/admin/dashboard/restaurent/${r.slug}` })],
      ["foreign rider", act(r, r.owner.token, o.id, "ASSIGN_RIDER", { riderId: other.owner.user })],
    ];
    for (const [name, p] of rows) assert.ok([403, 404].includes((await p).status), `${name}: ${(await p).status}`);
    assert.equal((await prisma.restaurantTable.findUniqueOrThrow({ where: { id: r.table } })).name, "Table 4");
    assert.equal((await prisma.restaurantArea.findUniqueOrThrow({ where: { id: area.id } })).name, "Terrace");
    assert.equal((await load(o.id)).status, "PENDING");
    assert.equal((await call(boardApi.GET, "GET", { query: { companyId: r.store } })).status, 401);
  });

  // ------------------------------------------------------------ H. Bookings, reports, other businesses
  await check("H1 a guest books a table; staff confirm it; bad requests explain themselves", async () => {
    const r = await makeRestaurant();
    const start = new Date(Date.now() + 86_400_000);
    const book = (body: any) => call(bookTableApi.POST, "POST", { body: { slug: r.slug, customerName: "Otieno", customerPhone: "0722000000", customerEmail: "o@example.com", partySize: 2, startTime: start.toISOString(), ...body } });
    assert.match((await book({ startTime: new Date(0).toISOString() })).json.error, /still to come/);
    assert.match((await book({ customerPhone: "12" })).json.error, /valid phone/);
    assert.equal((await book({ slug: "nobody" })).status, 404);
    const b = await must(book({}));
    assert.deepEqual(Object.keys(b.data).sort(), ["id", "partySize", "startTime", "status"]);
    await saidTo(/received your table request/);
    assert.ok(notices.some((n) => n.title === "New table request" && n.companyId === r.store));
    const date = new Date(start.getTime() + 180 * 60_000).toISOString().slice(0, 10);
    const list = await must(call(staffReservationsApi.GET, "GET", { token: r.owner.token, query: { companyId: r.store, date } }));
    assert.equal(list.data.length, 1);
    await must(call(staffReservationsApi.PATCH, "PATCH", { token: r.owner.token, body: { companyId: r.store, reservationId: b.data.id, status: "CONFIRMED" } }));
    await saidTo(/table is confirmed/);
    const clash = await call(staffReservationsApi.POST, "POST", { token: r.owner.token, body: { companyId: r.store, tableId: r.table, customerName: "A", customerPhone: "0733000000", startTime: start.toISOString() } });
    assert.deepEqual([clash.status, /already reserved/.test(clash.json.message)], [409, true]);
  });
  await check("H2 the dashboard API shows the restaurant's own figures", async () => {
    const r = await makeRestaurant();
    const o = await placed(r);
    await paid(o.id, 500);
    const d = await must(call(dashboardApi.GET, "GET", { token: r.owner.token, params: { slug: r.slug }, path: `/api/admin/dashboard/restaurent/${r.slug}` }));
    assert.deepEqual([d.data.business.totalSales, d.data.operations.kitchenQueued, d.data.charts.revenueTrends.length], [500, 1, 7]);
    assert.equal(d.data.operations.awaitingConfirmation, 1);
  });
  await check("H3 a shop that is not a restaurant works as it did", async () => {
    const r = await makeRestaurant({ dish: { name: "Shoes", trackStock: undefined, quantity: 3, option: [{ category: "Size", name: "Regular", extraPrice: 0 }] } });
    await prisma.company.update({ where: { id: r.store }, data: { category: "E-commerce" } });
    const o = await placed(r, { serviceMode: undefined });
    assert.equal(o.kitchenStatus, "NOT_SENT");
    assert.equal((await prisma.marketplaceListings.findUniqueOrThrow({ where: { id: r.listing } })).quantity, 2);
    await paid(o.id, 500);
    const x = await load(o.id);
    assert.deepEqual([x.status, x.kitchenStatus, x.customerUpdates], ["PAID", "NOT_SENT", null]);
    await must(call(adminOrdersApi.PATCH, "PATCH", { token: r.owner.token, body: { companyId: r.store, orderId: o.id, status: "SHIPPED" } }));
    assert.equal((await load(o.id)).status, "SHIPPED");
    assert.equal((await resolveOrderTracking(o.trackingNumber, r.slug)).data?.steps[0].title, "Order Placed");
  });
}

run()
  .then(async () => {
    console.log(`\n${passed} passed, ${failed} failed`);
    await prisma.$disconnect();
    process.exit(failed || !passed ? 1 : 0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
