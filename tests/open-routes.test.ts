/**
 * tests/open-routes.test.ts
 *
 * Attendance, devices, loyalty, order tracking, downloads and Ghuba order actions, called signed
 * out, as a customer, as another store and as the person they are for. Needs a disposable local
 * MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/routes_test?replicaSet=rs0" npm run test:open-routes
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.NEXTAUTH_SECRET = "test-only-secret-at-least-32-characters";

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import prisma from "../server/db/prismadb";
import * as auth from "../lib/auth";
import { deviceSubnet, isDeviceAddress } from "../lib/devices/access";
import * as clockApi from "../app/api/attendance/clock-in/route";
import * as clockStatusApi from "../app/api/attendance/status/route";
import * as hardwareApi from "../app/api/devices/hardware-settings/route";
import * as assignmentsApi from "../app/api/devices/assignments/route";
import * as printersApi from "../app/api/devices/printers/route";
import * as discoverApi from "../app/api/devices/discover/route";
import * as loyaltyApi from "../app/api/loyalty/route";
import * as balanceApi from "../app/api/loyalty/consumer/route";
import * as trackApi from "../app/api/shop/orders/track/route";
import * as ghubaTrackApi from "../app/api/ghuba/orders/track/route";
import * as downloadApi from "../app/api/ghuba/orders/[orderId]/download/route";
import * as ordersApi from "../app/api/admin/orders/route";
import * as productsApi from "../app/api/admin/get-all-products/route";
import * as paymentSettingsApi from "../app/api/payment-settings/route";
import * as paymentUpdateApi from "../app/api/payment-settings/update/route";
import * as posCustomersApi from "../app/api/pos/customers/route";
import * as syncApi from "../app/api/sync/bootstrap/route";
import * as syncPullApi from "../app/api/sync/pull/route";
import * as revenueApi from "../app/api/analytics/revenue/route";
import * as syncPushApi from "../app/api/sync/push/route";
import * as snapshotsApi from "../app/api/sync/snapshots/route";
import * as syncStatusApi from "../app/api/sync/status/route";
import * as resolveApi from "../app/api/sync/resolve-conflict/route";
import * as registerDeviceApi from "../app/api/sync/register-device/route";
import * as posStaffApi from "../app/api/pos/staff/route";
import * as posTablesApi from "../app/api/pos/tables/route";
import * as posReportApi from "../app/api/pos/session/report/route";
import * as posEndApi from "../app/api/pos/session/end/route";
import * as posSessionApi from "../app/api/pos/session/route";
import * as mpesaStatusApi from "../app/api/pos/mpesa/status/route";
import * as mpesaPushApi from "../app/api/pos/mpesa/stkpush/route";
import * as creditApi from "../app/api/credit/route";
import * as payLinksApi from "../app/api/pay-links/route";
import * as transferApi from "../app/api/stock-transfer/route";
import * as pointsApi from "../app/api/access/points/route";
import * as policiesApi from "../app/api/access/policies/route";
import * as mediaApi from "../app/api/media/assets/route";
import * as gatewayTestApi from "../app/api/payments/mpesa/test/route";
import * as subscribeApi from "../app/api/payments/subscribe/route";
import { ALL_SNAPSHOT_SPECS } from "../lib/sync/verticalSnapshotService";
import { COLLECTION_RULES } from "../lib/sync/entityAccess";
import * as coordinationApi from "../app/api/ghuba/orders/coordination/route";

type Who = { id: string; token: string; email: string; role: string; companyId: string } | null;
const oid = () => randomBytes(12).toString("hex");

async function person(companyId: string, role: string, permissions?: string[]): Promise<NonNullable<Who>> {
  const id = oid();
  const email = `${id}@example.com`;
  await prisma.$runCommandRaw({
    insert: "User",
    documents: [{ _id: { $oid: id }, name: role, email, role, isActive: true, authVersion: 1, companyId: { $oid: companyId } }],
  });
  if (permissions) {
    const roleId = (await prisma.role.create({ data: { name: oid(), companyId, permissions } as any })).id;
    await prisma.staffProfile.create({ data: { userId: id, companyId, jobTitle: "Clerk", department: "Ops", loginCode: oid().slice(0, 8), roleId } as any });
  }
  const token = await encode({ token: { id, sub: id, role, companyId, isActive: true, email } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { id, token, email, role, companyId };
}
async function store() {
  const id = oid();
  const owner = await person(id, "ADMIN");
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: id }, name: "S", slug: `s${id}`, category: "Retail", contactEmail: "s@example.com", createdAt: { $date: new Date().toISOString() }, updatedAt: { $date: new Date().toISOString() }, userId: { $oid: owner.id } }],
  });
  return { id, slug: `s${id}`, owner, customer: await person(id, "CLIENT"), cashier: await person(id, "STAFF", ["pos.access"]), clerk: await person(id, "STAFF", ["staff.view"]) };
}

// Two of the routes read the session from the request scope Next.js provides.
let session: Who = null;
(auth as any).getAuthSession = async () => (session ? { user: session } : null);

async function call(handler: any, method: string, path: string, who: Who, body?: any, params: any = {}) {
  session = who;
  const req = new NextRequest(`http://localhost/api/${path}`, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
    headers: { "Content-Type": "application/json", ...(who ? { authorization: `Bearer ${who.token}` } : {}) },
  });
  const res: Response = await handler(req, { params });
  const text = res.status === 302 ? "" : await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null };
}

let passed = 0;
let failed = 0;
async function check(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (err: any) {
    failed++;
    console.log(`[FAIL] ${name}: ${err.message}`);
  }
}

async function main() {
  const [s, other] = [await store(), await store()];

  await check("attendance: people clock only themselves in", async () => {
    const clock = (who: Who, body: any) => call(clockApi.POST, "POST", "attendance/clock-in", who, { companyId: s.id, type: "IN", ...body });
    assert.equal((await clock(null, { userId: s.clerk.id })).status, 401);
    assert.equal((await clock(other.clerk, { userId: s.clerk.id })).status, 403);
    assert.equal((await clock(await person(s.id, "STUDENT"), {})).status, 403);
    const r = await clock(s.cashier, { userId: s.clerk.id });
    assert.equal(r.status, 200, r.text);
    assert.equal(await prisma.staffAttendanceRecord.count({ where: { userId: s.clerk.id } }), 0, "not for a colleague");
    assert.equal(await prisma.staffAttendanceRecord.count({ where: { userId: s.cashier.id, companyId: s.id } }), 1);
    const status = (who: Who) => call(clockStatusApi.GET, "GET", `attendance/status?userId=${s.cashier.id}`, who);
    assert.equal((await status(null)).status, 401);
    assert.equal((await status(s.cashier)).json.data.attendanceStatus, "CLOCKED_IN");
    assert.equal((await status(s.clerk)).json.data.attendanceStatus, "NOT_STARTED", "someone else's id is ignored");
  });

  await check("devices: printers and hardware belong to the store's staff", async () => {
    const printer = async (companyId: string) => (await prisma.storePrinter.create({ data: { companyId, storeId: null, name: "P", connectionType: "NETWORK", address: "192.168.1.100" } as any })).id;
    const [ours, theirs] = [await printer(s.id), await printer(other.id)];
    const calls: [string, (who: Who) => Promise<{ status: number; text: string }>][] = [
      ["read printers", (w) => call(printersApi.GET, "GET", `devices/printers?companyId=${s.id}`, w)],
      ["read printers by slug", (w) => call(printersApi.GET, "GET", `devices/printers?slug=${s.slug}`, w)],
      ["add printer", (w) => call(printersApi.POST, "POST", "devices/printers", w, { companyId: s.id, name: "N", connectionType: "NETWORK", address: oid() })],
      ["change printer", (w) => call(printersApi.POST, "POST", "devices/printers", w, { companyId: s.id, id: ours, name: "N", connectionType: "NETWORK", address: "a" })],
      ["read assignments", (w) => call(assignmentsApi.GET, "GET", `devices/assignments?companyId=${s.id}`, w)],
      ["assign", (w) => call(assignmentsApi.POST, "POST", "devices/assignments", w, { companyId: s.id, storeId: oid(), actionKey: "POS_RECEIPT", printerId: ours })],
      ["assign by slug", (w) => call(assignmentsApi.POST, "POST", "devices/assignments", w, { slug: s.slug, storeId: oid(), actionKey: "POS_RECEIPT", printerId: ours })],
      ["read hardware", (w) => call(hardwareApi.GET, "GET", `devices/hardware-settings?companyId=${s.id}`, w)],
      ["save hardware", (w) => call(hardwareApi.POST, "POST", "devices/hardware-settings", w, { companyId: s.id, settings: { scale: {} } })],
    ];
    for (const [name, go] of calls) {
      assert.equal((await go(null)).status, 401, name);
      for (const [who, label] of [[s.customer, "customer"], [other.owner, "other store"], [s.clerk, "no permission"]] as const) {
        assert.equal((await go(who)).status, 403, `${name}: ${label}`);
      }
      for (const who of [s.cashier, s.owner]) {
        const r = await go(who);
        assert.equal(r.status, 200, `${name}: ${r.text}`);
      }
    }
    assert.equal((await call(printersApi.POST, "POST", "devices/printers", s.owner, { companyId: s.id, id: theirs, name: "N", connectionType: "NETWORK", address: "a" })).status, 404);
    assert.equal((await call(assignmentsApi.POST, "POST", "devices/assignments", s.owner, { companyId: s.id, storeId: oid(), actionKey: "POS_RECEIPT", printerId: theirs })).status, 404);
    const remove = (who: Who, id: string) => call(printersApi.DELETE, "DELETE", `devices/printers?id=${id}`, who);
    assert.equal((await remove(null, ours)).status, 401);
    assert.equal((await remove(other.owner, ours)).status, 403);
    assert.equal((await remove(s.customer, ours)).status, 403);
    assert.equal((await remove(s.owner, theirs)).status, 403);
    assert.equal((await remove(s.owner, await printer(s.id))).status, 200);
  });

  await check("devices: discovery contacts only devices on a private network", async () => {
    const probe = (who: Who, body: any) => call(discoverApi.POST, "POST", "devices/discover", who, body);
    assert.equal((await probe(null, { action: "VALIDATE_IP_PRINTER", host: "192.168.1.100" })).status, 401);
    assert.equal((await probe(s.customer, { action: "VALIDATE_IP_PRINTER", host: "192.168.1.100" })).status, 403);
    for (const host of ["127.0.0.1", "169.254.169.254", "localhost", "example.com", "8.8.8.8", "0.0.0.0", "10.0.0.999"]) {
      assert.equal((await probe(s.owner, { action: "VALIDATE_IP_PRINTER", host })).status, 400, host);
      assert.equal((await probe(s.owner, { action: "TEST_PRINT_RAW_SOCKET", host })).status, 400, host);
    }
    assert.equal((await probe(s.owner, { action: "VALIDATE_IP_PRINTER", host: "192.168.1.100", port: 27017 })).status, 400);
    assert.equal((await probe(s.owner, { action: "PROBE_NETWORK_DEVICES", subnet: "127.0.0." })).status, 400);
    assert.ok(isDeviceAddress("192.168.0.50", 9100) && isDeviceAddress("10.1.2.3", 4370) && isDeviceAddress("172.20.0.9", 515));
    assert.deepEqual([deviceSubnet("192.168.0."), deviceSubnet("10.1.2.7"), deviceSubnet(undefined), deviceSubnet("8.8.8")], ["192.168.0", "10.1.2", "192.168.1", null]);
  });

  await check("loyalty: balances are for the store's staff and the customer, points are given by staff", async () => {
    const buyer = await person(s.id, "USER");
    const consumer = await prisma.consumer.create({ data: { userId: buyer.id, companyId: s.id } as any });
    await prisma.loyaltyProgram.create({ data: { companyId: s.id, isActive: true } as any });
    const look = (who: Who, companyId = s.id) => call(balanceApi.GET, "GET", `loyalty/consumer?companyId=${companyId}&consumerId=${consumer.id}`, who);
    assert.equal((await look(null)).status, 401);
    assert.equal((await look(s.customer)).status, 403);
    assert.equal((await look(other.owner)).status, 403);
    assert.equal((await look(other.owner, other.id)).status, 404, "not a customer of theirs");
    assert.equal((await look(s.cashier)).status, 200);
    assert.equal((await look(buyer)).status, 200);
    const earn = (who: Who) => call(loyaltyApi.POST, "POST", "loyalty", who, { companyId: s.id, consumerId: consumer.id, action: "EARN", orderTotal: 100000 });
    assert.equal((await earn(buyer)).status, 403, "customers cannot give themselves points");
    assert.equal((await call(loyaltyApi.PUT, "PUT", "loyalty", s.customer, { companyId: s.id, isActive: true })).status, 403);
    const given = await earn(s.cashier);
    assert.equal(given.status, 200, given.text);
  });

  const buyer = await person(s.id, "USER");
  const buyerConsumer = await prisma.consumer.create({ data: { userId: buyer.id, companyId: s.id } as any });
  const listing = await prisma.marketplaceListings.create({
    data: { companyId: s.id, name: "Book", subCategory: {}, sellingPrice: 10, finalPrice: 10, ebooks: [{ url: "https://files.example.com/secret.pdf", title: "Book" }] } as any,
  });
  const secret = { name: "Amina Otieno", phone: "254711222333", email: "amina@private.example" };
  const place = async (extra: any = {}) => {
    const order = await prisma.customerOrder.create({
      data: {
        Company: { connect: { id: s.id } }, status: "PAID", paymentStatus: "COMPLETED", totalPrice: 10, totalFinalPrice: 10,
        trackingNumber: `TRK-${oid()}`, ...secret, deliveryInstructions: "Gate code 4471",
        shippingAddress: { display_name: "House 12, Ngong Road, Kilimani, Nairobi" }, consumerId: buyerConsumer.id,
        items: { create: [{ quantity: 1, price: 10, marketplaceListingId: listing.id }] }, ...extra,
      } as any,
    });
    const delivery = await prisma.delivery.create({ data: { companyId: s.id, trackingNumber: `DLV-${oid()}`, status: "PENDING", deliveryAddress: "x", customerName: "x", customerContact: "x" } as any });
    await prisma.deliveryProof.create({ data: { deliveryId: delivery.id, type: "OTP", otpCode: "PIN9276" } as any });
    return prisma.customerOrder.update({ where: { id: order.id }, data: { deliveryId: delivery.id } as any });
  };
  const PRIVATE = ["254711222333", "amina@private", "Otieno", "House 12", "Ngong", "4471", "PIN9276"];
  const leaks = (text: string) => PRIVATE.filter((p) => text.includes(p));

  await check("tracking: the tracking number shows progress, the buyer sees the rest", async () => {
    const order = await place();
    const shop = (who: Who, query: string) => call(trackApi.GET, "GET", `shop/orders/track?query=${encodeURIComponent(query)}`, who);
    const ghuba = (who: Who, query: string) => call(ghubaTrackApi.GET, "GET", `ghuba/orders/track?query=${encodeURIComponent(query)}`, who);
    for (const who of [null, s.customer, other.owner]) {
      for (const query of [order.trackingNumber!, order.id]) {
        const r = await shop(who, query);
        assert.equal(r.status, 200, r.text);
        assert.ok(r.json.data.steps.length > 0 && r.json.data.isOwner === false);
        assert.deepEqual(leaks(r.text), []);
        const g = await ghuba(who, query);
        assert.equal(g.status, 200, g.text);
        assert.deepEqual(leaks(g.text), []);
      }
      for (const query of [secret.phone, secret.email]) {
        const r = await shop(who, query);
        assert.equal(r.status, 404, "a phone number or email proves nothing");
        assert.ok(!r.text.includes(order.trackingNumber!));
      }
      assert.equal((await ghuba(who, secret.phone)).status, 404);
    }
    const mine = await shop(buyer, order.trackingNumber!);
    assert.deepEqual(leaks(mine.text).sort(), [...PRIVATE].sort());
    assert.ok((await shop(buyer, secret.phone)).text.includes(order.trackingNumber!), "buyers find their own orders by phone");
    assert.ok((await ghuba(buyer, secret.phone)).text.includes("House 12") || (await ghuba(buyer, order.id)).json.order.customer.phone === secret.phone);

    const guest = await place({ consumerId: undefined, email: s.clerk.email });
    assert.equal((await shop(s.clerk, guest.trackingNumber!)).json.data.isOwner, true, "same verified email");
  });

  await check("downloads: the buyer or the tracking number, never the order id alone", async () => {
    const order = await place();
    const get = (who: Who, extra = "") => call(downloadApi.GET, "GET", `ghuba/orders/${order.id}/download?json=1&listingId=${listing.id}${extra}`, who, undefined, { orderId: order.id });
    for (const who of [null, s.customer, other.owner]) {
      const r = await get(who);
      assert.equal(r.status, 403);
      assert.ok(!r.text.includes("secret.pdf"));
    }
    assert.equal((await get(null, "&ref=TRK-wrong")).status, 403);
    assert.equal((await get(null, `&ref=${order.trackingNumber}`)).status, 200);
    assert.equal((await get(buyer)).status, 200);
    const link = async (who: Who, query: string) => (await call(ghubaTrackApi.GET, "GET", `ghuba/orders/track?query=${query}`, who)).json.order.items[0].digitalFiles[0].downloadUrl;
    assert.match(await link(null, order.trackingNumber!), /&ref=TRK-/);
    assert.equal(await link(null, order.id), null);
    assert.ok(await link(buyer, order.id));
  });

  await check("ghuba orders: a store acts on its own orders only, with the permission", async () => {
    const order = await place();
    const act = (who: Who, companyId: string, action = "confirm_delivery") => call(coordinationApi.POST, "POST", "ghuba/orders/coordination", who, { action, orderId: order.id, companyId, reason: "x" });
    const state = async () => (await prisma.orderItem.findFirst({ where: { orderId: order.id } }))!.fulfillmentStatus;
    const before = await state();
    for (const action of ["confirm_delivery", "accept_order", "decline_order", "mark_ready"]) {
      assert.equal((await act(null, s.id, action)).status, 401);
      assert.equal((await act(other.owner, other.id, action)).status, 404, action);
      assert.equal((await act(other.owner, s.id, action)).status, 403, action);
      assert.equal((await act(s.customer, s.id, action)).status, 403, action);
      assert.equal((await act(s.clerk, s.id, action)).status, 403, action);
    }
    assert.equal(await state(), before);
    const done = await act(s.owner, s.id);
    assert.equal(done.status, 200, done.text);
    assert.equal(await state(), "COMPLETED");
  });

  await check("admin api: a store's customers are not its staff", async () => {
    for (const [handler, path] of [[ordersApi.GET, "admin/orders"], [productsApi.GET, "admin/get-all-products"]] as const) {
      const read = (who: Who) => call(handler, "GET", `${path}?companyId=${s.id}`, who);
      for (const role of ["CLIENT", "USER", "CONSUMER", "PARENT"]) assert.equal((await read(await person(s.id, role))).status, 403, `${path} ${role}`);
      assert.equal((await read(s.owner)).status, 200, path);
      const works = await person(s.id, "CLIENT", ["orders.view", "products.view"]);
      assert.equal((await read(works)).status, 200, `${path}: someone who is also staff`);
    }
  });

  await check("payment settings: where the money goes is changed with the settings permission only", async () => {
    const handler = (paymentUpdateApi as any).POST || (paymentUpdateApi as any).PUT || (paymentUpdateApi as any).PATCH;
    for (const who of [s.cashier, s.clerk, s.customer, other.owner]) {
      assert.equal((await call(handler, "POST", "payment-settings/update", who, { companyId: s.id, isMpesaEnabled: true, mpesaShortcode: "1" })).status, 403);
    }
    assert.equal((await call(paymentSettingsApi.GET, "GET", `payment-settings?companyId=${s.id}`, s.cashier)).status, 403);
    assert.ok(![401, 403].includes((await call(handler, "POST", "payment-settings/update", s.owner, { companyId: s.id })).status));
  });
  await check("store routes: a customer linked to the store cannot act for it", async () => {
    for (const [handler, path, method = "GET"] of [
      [paymentSettingsApi.GET, "payment-settings"], [posCustomersApi.GET, "pos/customers"], [syncApi.POST, "sync/bootstrap", "POST"], [syncPullApi.GET, "sync/pull"], [revenueApi.GET, "analytics/revenue"],
    ] as any) {
      if (!handler) throw new Error(`${path} has no ${method}`);
      const read = (who: Who) => call(handler, method, `${path}?companyId=${s.id}&deviceId=d1`, who, method === "POST" ? { companyId: s.id, deviceId: "d1" } : undefined);
      assert.equal((await read(s.customer)).status, 403, path);
      assert.equal((await read(other.owner)).status, 403, path);
      const own = await read(s.owner);
      assert.ok(![401, 403, 500].includes(own.status), `${path}: ${own.status} ${own.text.slice(0, 150)}`);
    }
  });

  await check("permissions: register, credit and settings routes ask for one", async () => {
    const id = oid();
    const routes: [string, any, string, string, any][] = [
      ["register staff", posStaffApi.GET, "GET", "pos/staff", null], ["register staff change", posStaffApi.POST, "POST", "pos/staff", { staffProfileId: id }],
      ["tables", posTablesApi.POST, "POST", "pos/tables", { action: "UPDATE_STATUS" }], ["shift report", posReportApi.GET, "GET", `pos/session/report?sessionId=${id}`, null],
      ["close shift", posEndApi.POST, "POST", "pos/session/end", { sessionId: id }], ["open register", posSessionApi.POST, "POST", "pos/session", {}],
      ["prompt status", mpesaStatusApi.GET, "GET", `pos/mpesa/status?checkoutRequestId=${id}`, null], ["send prompt", mpesaPushApi.POST, "POST", "pos/mpesa/stkpush", { phone: "1", amount: 1 }],
      ["credit", creditApi.GET, "GET", "credit", null], ["credit change", creditApi.POST, "POST", "credit", { action: "TOP_UP", consumerId: id, amount: 1 }],
      ["pay links", payLinksApi.GET, "GET", "pay-links", null], ["new pay link", payLinksApi.POST, "POST", "pay-links", {}],
      ["stock transfers", transferApi.GET, "GET", "stock-transfer", null], ["new transfer", transferApi.POST, "POST", "stock-transfer", {}],
      ["access points", pointsApi.GET, "GET", "access/points", null], ["access policy", policiesApi.POST, "POST", "access/policies", {}],
      ["delete media", mediaApi.DELETE, "DELETE", `media/assets?id=${id}`, null],
      ["gateway test", gatewayTestApi.POST, "POST", "payments/mpesa/test", {}], ["subscribe", subscribeApi.POST, "POST", "payments/subscribe", {}],
      ["devices", syncStatusApi.PATCH, "PATCH", "sync/status", { action: "REVOKE_DEVICE" }], ["resolve", resolveApi.POST, "POST", "sync/resolve-conflict", { conflictId: id }],
      ["revenue", revenueApi.GET, "GET", "analytics/revenue", null], ["customers", posCustomersApi.GET, "GET", "pos/customers", null],
    ];
    // Works here, with a right that none of these need.
    const outsider = await person(s.id, "STAFF", ["healthcare.view"]);
    for (const [name, handler, method, path, body] of routes) {
      const go = (who: Who) => call(handler, method, `${path}${path.includes("?") ? "&" : "?"}companyId=${s.id}`, who, body ? { companyId: s.id, ...body } : undefined);
      const r = await go(outsider);
      assert.equal(r.status, 403, `${name}: ${r.status} ${r.text.slice(0, 120)}`);
      const own = await go(s.owner);
      assert.ok(![401, 403].includes(own.status), `${name}: owner ${own.status} ${own.text.slice(0, 120)}`);
    }
    for (const [handler, path] of [[posCustomersApi.GET, "pos/customers"], [creditApi.GET, "credit"], [posTablesApi.GET, "pos/tables"]] as const) {
      const r = await call(handler, "GET", `${path}?companyId=${s.id}`, s.cashier);
      assert.equal(r.status, 200, `cashier ${path}: ${r.text}`);
    }
    assert.equal((await call(creditApi.POST, "POST", "credit", s.cashier, { companyId: s.id, action: "UPDATE_LIMIT", consumerId: id, creditLimit: 1e6 })).status, 403, "a cashier cannot raise a credit limit");
  });

  await check("register staff: codes and roles follow the same limits as the staff page", async () => {
    const profile = async (who: NonNullable<Who>) => (await prisma.staffProfile.findUnique({ where: { userId: who.id } }))!;
    const boss = await person(s.id, "STAFF", ["staff.view", "staff.edit", "finance.view", "pos.access"]);
    const hr = await person(s.id, "STAFF", ["staff.view", "staff.edit"]);
    const helper = await person(s.id, "STAFF");
    await prisma.staffProfile.create({ data: { userId: helper.id, companyId: s.id, jobTitle: "Clerk", department: "Ops", loginCode: "70701" } as any });
    const set = (who: Who, staffProfileId: string, change: any) => call(posStaffApi.POST, "POST", "pos/staff", who, { companyId: s.id, staffProfileId, ...change });
    assert.equal((await set(s.cashier, (await profile(s.cashier)).id, { posRole: "MANAGER" })).status, 403);
    assert.equal((await set(hr, (await profile(hr)).id, { posRole: "MANAGER" })).status, 403, "not yourself");
    assert.equal((await set(hr, (await profile(helper)).id, { posRole: "MANAGER" })).status, 403, "not rights you do not have");
    assert.equal((await set(hr, (await profile(boss)).id, { code: "9911" })).status, 403, "not the code of someone with more access");
    assert.equal((await set(s.owner, (await profile(helper)).id, { posRole: "MANAGER", code: "80801" })).status, 200);
    const list = async (who: Who) => (await call(posStaffApi.GET, "GET", `pos/staff?companyId=${s.id}`, who)).text;
    assert.ok(!(await list(hr)).includes("80801") && (await list(s.owner)).includes("80801"));
  });

  const upload = async (who: Who, entityType: string, entityId: string, payload: any, operationType = "UPDATE") => {
    const operationId = oid();
    const r = await call(syncPushApi.POST, "POST", "sync/push", who, { companyId: s.id, deviceId: "till-1", operations: [{ operationId, entityType, entityId, entityLocalId: entityId, operationType, payload }] });
    return { ...r, operationId, result: r.json?.results?.[0] };
  };
  await check("sync upload: nobody changes accounts, rights, pay or money through a device", async () => {
    const mine = async () => (await prisma.staffProfile.findUnique({ where: { userId: s.cashier.id } }))!;
    const me = await mine();
    for (const who of [s.cashier, s.owner]) {
      const r = await upload(who, "ENTITY:users", who!.id, { role: "SUPER_ADMIN" });
      assert.equal(r.result.status, "FAILED", r.text);
      assert.notEqual((await prisma.user.findUnique({ where: { id: who!.id } }))!.role, "SUPER_ADMIN");
    }
    for (const kind of ["user", "User", "company", "Company", "role", "roles", "subscriptionCompany", "staffProfile", "payments", "paymentSettings", "payroll", "customerCreditAccounts"]) {
      for (const type of ["UPDATE", "CREATE", "DELETE"]) assert.equal((await upload(s.owner, `ENTITY:${kind}`, s.id, { name: "x" }, type)).result.status, "FAILED", `${kind} ${type}`);
    }
    assert.equal((await upload(s.cashier, "ENTITY:staff", me.id, { salary: 999999 })).result.status, "FAILED");
    await upload(s.owner, "ENTITY:staff", me.id, { salary: 999999, roleId: oid(), loginCode: "1", jobTitle: "Senior clerk" });
    const after = await mine();
    assert.deepEqual([after.salary, after.roleId, after.loginCode, after.jobTitle], [me.salary, me.roleId, me.loginCode, "Senior clerk"]);
  });
  await check("sync upload: people send what their job covers, and a refused item is kept for review", async () => {
    const stock = await person(s.id, "STAFF", ["products.edit"]);
    const mineToo = await prisma.marketplaceListings.create({ data: { companyId: s.id, name: "Tea", subCategory: {}, sellingPrice: 10, finalPrice: 10 } as any });
    const theirs = await prisma.marketplaceListings.create({ data: { companyId: other.id, name: "Tea", subCategory: {}, sellingPrice: 10, finalPrice: 10 } as any });
    const name = async (id: string) => (await prisma.marketplaceListings.findUnique({ where: { id } }))!;
    const refused = await upload(s.cashier, "ENTITY:marketplaceListings", mineToo.id, { name: "Free tea", sellingPrice: 0 });
    assert.equal(refused.result.status, "FAILED");
    assert.equal(await prisma.syncConflictRecord.count({ where: { companyId: s.id, operationId: refused.operationId, conflictType: "NOT_PERMITTED" } }), 1);
    assert.equal((await name(mineToo.id)).name, "Tea");
    const ok = await upload(stock, "ENTITY:marketplaceListings", mineToo.id, { name: "Green tea", ghubaAdminApproved: true, companyId: other.id });
    assert.equal(ok.result.status, "SUCCESS", ok.text);
    const saved = await name(mineToo.id);
    assert.deepEqual([saved.name, saved.companyId, Boolean(saved.ghubaAdminApproved)], ["Green tea", s.id, Boolean(mineToo.ghubaAdminApproved)]);
    await upload(stock, "ENTITY:marketplaceListings", theirs.id, { name: "Hijacked" });
    assert.equal((await name(theirs.id)).name, "Tea");
    const foreign = await prisma.product.create({ data: { companyId: other.id, name: "P" } as any }).catch(() => null);
    if (foreign) assert.equal((await upload(stock, "ENTITY:marketplaceListings", mineToo.id, { productId: foreign.id })).result.status, "FAILED", "a link to another store's record");
    assert.equal((await upload(s.cashier, "SESSION_OPEN", oid(), { openingBalance: 5 }, "CREATE")).result.status, "SUCCESS");
    assert.equal((await upload(s.cashier, "EXPENSE", oid(), { amount: 5, category: "x" }, "CREATE")).result.status, "FAILED");
    assert.equal((await upload(s.clerk, "SALE", oid(), {}, "CREATE")).result.status, "FAILED");
  });
  await check("sync download: each person gets what they may see, without anyone's sign-in", async () => {
    for (const spec of ALL_SNAPSHOT_SPECS) assert.ok(COLLECTION_RULES.has(spec.key.toLowerCase()), `${spec.key} has no rule`);
    await prisma.staffProfile.update({ where: { userId: s.cashier.id }, data: { loginCode: "PIN55021", salary: 48123, bankAccount: "BANK7788" } as any });
    const pull = async (who: Who, collection = "") => {
      const r = await call(snapshotsApi.GET, "GET", `sync/snapshots?companyId=${s.id}&deviceId=till-1${collection ? `&collection=${collection}` : ""}`, who);
      assert.equal(r.status, 200, r.text.slice(0, 200));
      return r;
    };
    const till = await pull(s.cashier);
    assert.ok(till.json.snapshots.staff?.length && till.json.snapshots.marketplaceListings?.length);
    for (const secret of ["PIN55021", "48123", "BANK7788", "codeHash"]) assert.ok(!till.text.includes(secret), secret);
    for (const kind of ["payroll", "paymentSettings", "roles", "patients", "journalEntries"]) assert.ok(!(kind in till.json.expectedCounts), kind);
    assert.ok(!("staff" in (await pull(s.clerk, "payroll")).json.expectedCounts));
    const payroll = await person(s.id, "STAFF", ["payroll.view"]);
    const paid = await pull(payroll, "staff");
    assert.ok(paid.text.includes("48123") && !paid.text.includes("PIN55021"));
    const everything = await pull(s.owner);
    assert.ok("payroll" in everything.json.expectedCounts && !everything.text.includes("PIN55021"));

    const boot = (who: Who) => call(syncApi.POST, "POST", "sync/bootstrap", who, { companyId: s.id, deviceId: "till-1" });
    const [register, nurse] = [await boot(s.cashier), await boot(await person(s.id, "STAFF", ["healthcare.view"]))];
    assert.equal(register.status, 200, register.text.slice(0, 200));
    assert.ok(register.json.staffPinDigests.length > 0);
    assert.deepEqual([nurse.status, nurse.json.staffPinDigests, nurse.json.customers, nurse.json.recentOrders], [200, [], [], []]);
    const extra = (who: Who) => call(registerDeviceApi.POST, "POST", "sync/register-device", who, { companyId: s.id, deviceId: oid(), posPermissions: ["EXPENSE", "INVENTORY", "REFUND"] });
    assert.ok(!(await extra(s.cashier)).text.includes("EXPENSE_CREATE"), "a device cannot ask for more rights");
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
