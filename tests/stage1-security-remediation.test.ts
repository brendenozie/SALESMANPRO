/**
 * tests/stage1-security-remediation.test.ts
 *
 * Verifies Stage 1 Critical Security Remediation (DEF-001 through DEF-009)
 * without requiring a live MongoDB instance for auth/signature/validation gates.
 */

import assert from "node:assert";
import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";

import { GET as academicLevelsGet, POST as academicLevelsPost } from "@/app/api/admin/academic-levels/route";
import { GET as academicYearsGet, POST as academicYearsPost } from "@/app/api/admin/academic-years/route";
import { POST as paymentSettingsUpdatePost } from "@/app/api/payment-settings/update/route";
import { GET as creditGet, POST as creditPost } from "@/app/api/credit/route";
import { GET as payLinksGet, POST as payLinksPost } from "@/app/api/pay-links/route";
import { GET as accessPointsGet, POST as accessPointsPost } from "@/app/api/access/points/route";
import { GET as accessPoliciesGet, POST as accessPoliciesPost } from "@/app/api/access/policies/route";
import { GET as accessEventsGet, POST as accessEventsPost } from "@/app/api/access/events/route";
import { POST as accessVisitorsPost } from "@/app/api/access/visitors/route";
import { POST as mpesaInitiatePost } from "@/app/api/mpesa/initiate/route";
import { POST as ghubaWebhookPost } from "@/app/api/webhooks/ghuba/route";
import { POST as paypalWebhookPost } from "@/app/api/webhooks/paypal/route";
import { POST as mpesav1WebhookPost } from "@/app/api/webhooks/mpesav1/route";
import { POST as smsWebhookPost } from "@/app/api/webhooks/sms/route";
import { POST as stripeTestPost } from "@/app/api/payments/stripe/test/route";
import { POST as paystackTestPost } from "@/app/api/payments/paystack/test/route";
import { POST as mpesaTestPost } from "@/app/api/payments/mpesa/test/route";
import { POST as mpesatillTestPost } from "@/app/api/payments/mpesatill/test/route";
import { POST as paypalTestPost } from "@/app/api/payments/paypal/test/route";
import { POST as ghubaTestPost } from "@/app/api/payments/ghuba/test/route";
import { POST as gatewayTestPost } from "@/app/api/payments/[gateway]/test/route";
import { GET as posCustomersGet, POST as posCustomersPost } from "@/app/api/pos/customers/route";
import { GET as posStaffGet, POST as posStaffPost } from "@/app/api/pos/staff/route";
import { GET as posTablesGet, POST as posTablesPost } from "@/app/api/pos/tables/route";
import { POST as posSessionEndPost } from "@/app/api/pos/session/end/route";
import { GET as posSessionReportGet, POST as posSessionReportPost } from "@/app/api/pos/session/report/route";
import { POST as posReceiptWhatsappPost } from "@/app/api/pos/receipt/whatsapp/route";
import { GET as paymentSettingsGet } from "@/app/api/payment-settings/route";
import { GET as eventOrdersGet } from "@/app/api/admin/event-orders/route";
import { GET as eventAttendeesGet, PATCH as eventAttendeesPatch } from "@/app/api/admin/event-attendees/route";
import { PATCH as attendeesPatch } from "@/app/api/admin/attendees/route";
import { POST as checkInScanPost } from "@/app/api/admin/check-in/scan/route";
import { getAuthSecret } from "@/lib/auth/secret";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

let passed = 0;

async function check(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`[FAIL] ${name}: ${err.message}`);
    process.exit(1);
  }
}

function makeReq(url: string, method = "GET", body?: any, headers: Record<string, string> = {}) {
  return new NextRequest(url, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function run() {
  console.log("==================================================================");
  console.log("STAGE 1 CRITICAL SECURITY REMEDIATION VERIFICATION SUITE");
  console.log("==================================================================");

  // 1. Unauthenticated access blocked (401) across all locked-down endpoints
  const unauthRoutes: Array<[string, () => Promise<Response>]> = [
    ["GET /api/admin/academic-levels", () => academicLevelsGet(makeReq("http://localhost/api/admin/academic-levels?companyId=507f1f77bcf86cd799439011"), { params: {} })],
    ["POST /api/admin/academic-levels", () => academicLevelsPost(makeReq("http://localhost/api/admin/academic-levels", "POST", { name: "Grade 1", companyId: "507f1f77bcf86cd799439011" }), { params: {} })],
    ["GET /api/admin/academic-years", () => academicYearsGet(makeReq("http://localhost/api/admin/academic-years?companyId=507f1f77bcf86cd799439011"), { params: {} })],
    ["POST /api/admin/academic-years", () => academicYearsPost(makeReq("http://localhost/api/admin/academic-years", "POST", { name: "2026", companyId: "507f1f77bcf86cd799439011" }), { params: {} })],
    ["POST /api/payment-settings/update", () => paymentSettingsUpdatePost(makeReq("http://localhost/api/payment-settings/update", "POST", { companyId: "507f1f77bcf86cd799439011" }), { params: {} })],
    ["GET /api/credit", () => creditGet(makeReq("http://localhost/api/credit?companyId=507f1f77bcf86cd799439011"), { params: {} })],
    ["POST /api/credit", () => creditPost(makeReq("http://localhost/api/credit", "POST", { companyId: "507f1f77bcf86cd799439011", action: "TOP_UP" }), { params: {} })],
    ["GET /api/pay-links", () => payLinksGet(makeReq("http://localhost/api/pay-links?companyId=507f1f77bcf86cd799439011"), { params: {} })],
    ["POST /api/pay-links", () => payLinksPost(makeReq("http://localhost/api/pay-links", "POST", { companyId: "507f1f77bcf86cd799439011" }), { params: {} })],
    ["GET /api/access/points", () => accessPointsGet(makeReq("http://localhost/api/access/points?companyId=507f1f77bcf86cd799439011"), { params: {} })],
    ["POST /api/access/points", () => accessPointsPost(makeReq("http://localhost/api/access/points", "POST", { companyId: "507f1f77bcf86cd799439011" }), { params: {} })],
    ["GET /api/access/policies", () => accessPoliciesGet(makeReq("http://localhost/api/access/policies?companyId=507f1f77bcf86cd799439011"), { params: {} })],
    ["POST /api/access/policies", () => accessPoliciesPost(makeReq("http://localhost/api/access/policies", "POST", { companyId: "507f1f77bcf86cd799439011" }), { params: {} })],
    ["GET /api/access/events", () => accessEventsGet(makeReq("http://localhost/api/access/events?companyId=507f1f77bcf86cd799439011"), { params: {} })],
    ["POST /api/access/events (no device key)", () => accessEventsPost(makeReq("http://localhost/api/access/events", "POST", { events: [] }))],
    ["POST /api/access/visitors", () => accessVisitorsPost(makeReq("http://localhost/api/access/visitors", "POST", { companyId: "507f1f77bcf86cd799439011" }))],
    ["POST /api/payments/stripe/test", () => stripeTestPost(makeReq("http://localhost/api/payments/stripe/test", "POST", {}), { params: {} })],
    ["POST /api/payments/paystack/test", () => paystackTestPost(makeReq("http://localhost/api/payments/paystack/test", "POST", {}), { params: {} })],
    ["POST /api/payments/mpesa/test", () => mpesaTestPost(makeReq("http://localhost/api/payments/mpesa/test", "POST", {}), { params: {} })],
    ["POST /api/payments/mpesatill/test", () => mpesatillTestPost(makeReq("http://localhost/api/payments/mpesatill/test", "POST", {}), { params: {} })],
    ["POST /api/payments/paypal/test", () => paypalTestPost(makeReq("http://localhost/api/payments/paypal/test", "POST", {}), { params: {} })],
    ["POST /api/payments/ghuba/test", () => ghubaTestPost(makeReq("http://localhost/api/payments/ghuba/test", "POST", {}), { params: {} })],
    ["POST /api/payments/[gateway]/test", () => gatewayTestPost(makeReq("http://localhost/api/payments/stripe/test", "POST", {}), { params: { gateway: "stripe" } })],
    ["GET /api/pos/customers", () => posCustomersGet(makeReq("http://localhost/api/pos/customers?companyId=507f1f77bcf86cd799439011"), { params: {} })],
    ["POST /api/pos/customers", () => posCustomersPost(makeReq("http://localhost/api/pos/customers", "POST", { companyId: "507f1f77bcf86cd799439011", name: "Test" }), { params: {} })],
    ["GET /api/pos/staff", () => posStaffGet(makeReq("http://localhost/api/pos/staff?companyId=507f1f77bcf86cd799439011"), { params: {} })],
    ["POST /api/pos/staff", () => posStaffPost(makeReq("http://localhost/api/pos/staff", "POST", { companyId: "507f1f77bcf86cd799439011" }), { params: {} })],
    ["GET /api/pos/tables", () => posTablesGet(makeReq("http://localhost/api/pos/tables?companyId=507f1f77bcf86cd799439011"), { params: {} })],
    ["POST /api/pos/tables", () => posTablesPost(makeReq("http://localhost/api/pos/tables", "POST", { companyId: "507f1f77bcf86cd799439011" }), { params: {} })],
    ["POST /api/pos/session/end", () => posSessionEndPost(makeReq("http://localhost/api/pos/session/end", "POST", { companyId: "507f1f77bcf86cd799439011", sessionId: "1" }), { params: {} })],
    ["GET /api/pos/session/report", () => posSessionReportGet(makeReq("http://localhost/api/pos/session/report?companyId=507f1f77bcf86cd799439011&sessionId=1"), { params: {} })],
    ["POST /api/pos/session/report", () => posSessionReportPost(makeReq("http://localhost/api/pos/session/report", "POST", { companyId: "507f1f77bcf86cd799439011", sessionId: "1" }), { params: {} })],
    ["POST /api/pos/receipt/whatsapp", () => posReceiptWhatsappPost(makeReq("http://localhost/api/pos/receipt/whatsapp", "POST", { phone: "254712345678" }), { params: {} })],
    ["GET /api/payment-settings", () => paymentSettingsGet(makeReq("http://localhost/api/payment-settings?companyId=507f1f77bcf86cd799439011"), { params: {} })],
    ["GET /api/admin/event-orders", () => eventOrdersGet(makeReq("http://localhost/api/admin/event-orders"), { params: {} })],
    ["GET /api/admin/event-attendees", () => eventAttendeesGet(makeReq("http://localhost/api/admin/event-attendees"), { params: {} })],
    ["PATCH /api/admin/event-attendees", () => eventAttendeesPatch(makeReq("http://localhost/api/admin/event-attendees", "PATCH", {}), { params: {} })],
    ["PATCH /api/admin/attendees", () => attendeesPatch(makeReq("http://localhost/api/admin/attendees", "PATCH", {}), { params: {} })],
    ["POST /api/admin/check-in/scan", () => checkInScanPost(makeReq("http://localhost/api/admin/check-in/scan", "POST", { code: "ABC" }), { params: {} })],
  ];

  for (const [label, call] of unauthRoutes) {
    await check(`Unauthenticated ${label} returns 401`, async () => {
      const res = await call();
      assert.strictEqual(res.status, 401);
    });
  }

  // 2. withApiHandler conflicting query vs body companyId rejected with 403
  await check("DEF-001: withApiHandler rejects conflicting query vs body companyId (403)", async () => {
    const secret =
      process.env.NEXTAUTH_SECRET ||
      process.env.AUTH_SECRET ||
      "default-salesmanpro-auth-secret-32-chars-min";
    const jwt = await encode({
      secret,
      token: {
        id: "507f1f77bcf86cd799439099",
        sub: "507f1f77bcf86cd799439099",
        role: "ADMIN",
        companyId: "507f1f77bcf86cd799439011",
        isActive: true,
      },
    });
    const cookieName =
      process.env.NODE_ENV === "production"
        ? "__Secure-next-auth.session-token"
        : "next-auth.session-token";

    const req = makeReq(
      "http://localhost/api/admin/academic-levels?companyId=507f1f77bcf86cd799439011",
      "POST",
      { name: "Grade 2", companyId: "507f1f77bcf86cd799439022" },
      { cookie: `${cookieName}=${jwt}` },
    );
    const res = await academicLevelsPost(req, { params: {} });
    assert.strictEqual(res.status, 403);
  });

  // 3. M-Pesa initiate input validation
  await check("DEF-004: POST /api/mpesa/initiate rejects invalid orderId (400)", async () => {
    const res = await mpesaInitiatePost(
      makeReq("http://localhost/api/mpesa/initiate", "POST", {
        orderId: "not-an-objectid",
        phoneNumber: "254712345678",
        amount: 1,
      }),
    );
    assert.strictEqual(res.status, 400);
  });

  // 4. Ghuba webhook fail-closed
  await check("DEF-007: POST /api/webhooks/ghuba fails closed when GHUBA_API_KEY is unset (500)", async () => {
    const prev = process.env.GHUBA_API_KEY;
    delete process.env.GHUBA_API_KEY;
    try {
      const res = await ghubaWebhookPost(
        makeReq("http://localhost/api/webhooks/ghuba", "POST", { type: "payment.success" }),
      );
      assert.strictEqual(res.status, 500);
    } finally {
      if (prev !== undefined) process.env.GHUBA_API_KEY = prev;
    }
  });

  await check("DEF-007: POST /api/webhooks/ghuba rejects missing x-ghuba-signature (400)", async () => {
    const prev = process.env.GHUBA_API_KEY;
    process.env.GHUBA_API_KEY = "test-ghuba-secret";
    try {
      const res = await ghubaWebhookPost(
        makeReq("http://localhost/api/webhooks/ghuba", "POST", { type: "payment.success" }),
      );
      assert.strictEqual(res.status, 400);
    } finally {
      if (prev !== undefined) process.env.GHUBA_API_KEY = prev;
      else delete process.env.GHUBA_API_KEY;
    }
  });

  await check("DEF-007: POST /api/webhooks/ghuba rejects invalid x-ghuba-signature (400)", async () => {
    const prev = process.env.GHUBA_API_KEY;
    process.env.GHUBA_API_KEY = "test-ghuba-secret";
    try {
      const res = await ghubaWebhookPost(
        makeReq(
          "http://localhost/api/webhooks/ghuba",
          "POST",
          { type: "payment.success" },
          { "x-ghuba-signature": "deadbeef" },
        ),
      );
      assert.strictEqual(res.status, 400);
    } finally {
      if (prev !== undefined) process.env.GHUBA_API_KEY = prev;
      else delete process.env.GHUBA_API_KEY;
    }
  });

  // 5. PayPal webhook fail-closed
  await check("DEF-008: POST /api/webhooks/paypal fails closed when credentials are unset (500)", async () => {
    const prevId = process.env.PAYPAL_CLIENT_ID;
    const prevWh = process.env.PAYPAL_WEBHOOK_ID;
    delete process.env.PAYPAL_CLIENT_ID;
    delete process.env.PAYPAL_WEBHOOK_ID;
    try {
      const res = await paypalWebhookPost(
        makeReq("http://localhost/api/webhooks/paypal", "POST", { event_type: "PAYMENT.CAPTURE.COMPLETED" }),
      );
      assert.strictEqual(res.status, 500);
    } finally {
      if (prevId !== undefined) process.env.PAYPAL_CLIENT_ID = prevId;
      if (prevWh !== undefined) process.env.PAYPAL_WEBHOOK_ID = prevWh;
    }
  });

  // 6. mpesav1 & sms webhooks fail-closed
  await check("DEF-012: POST /api/webhooks/mpesav1 fails closed when PAYSTACK_SECRET_KEY is unset (500)", async () => {
    const prev = process.env.PAYSTACK_SECRET_KEY;
    delete process.env.PAYSTACK_SECRET_KEY;
    try {
      const res = await mpesav1WebhookPost(
        makeReq("http://localhost/api/webhooks/mpesav1", "POST", { event: "charge.success" }),
      );
      assert.strictEqual(res.status, 500);
    } finally {
      if (prev !== undefined) process.env.PAYSTACK_SECRET_KEY = prev;
    }
  });

  await check("DEF-012: POST /api/webhooks/sms rejects invalid secret when SMS_WEBHOOK_SECRET is set (401)", async () => {
    const prev = process.env.SMS_WEBHOOK_SECRET;
    process.env.SMS_WEBHOOK_SECRET = "sms-secret-123";
    try {
      const res = await smsWebhookPost(
        makeReq("http://localhost/api/webhooks/sms", "POST", { message_id: "1" }, { "x-sms-secret": "wrong" }),
      );
      assert.strictEqual(res.status, 401);
    } finally {
      if (prev !== undefined) process.env.SMS_WEBHOOK_SECRET = prev;
      else delete process.env.SMS_WEBHOOK_SECRET;
    }
  });

  // 7. DEF-011: getAuthSecret() never returns hardcoded string and fails closed in production
  await check("DEF-011: getAuthSecret() does not return legacy hardcoded secret", async () => {
    const s = getAuthSecret();
    assert.notStrictEqual(s, "default-salesmanpro-auth-secret-32-chars-min");
    assert.ok(s.length >= 32);
  });

  // 8. Stage 2: parseJsonBody pre-DB Zod validation
  await check("Stage 2: parseJsonBody rejects invalid ObjectId with HTTP 400", async () => {
    const schema = z.object({ id: objectIdSchema });
    const req = makeReq("http://localhost/api/test", "POST", { id: "bad-id" });
    const res = await parseJsonBody(req, schema);
    assert.strictEqual(res.success, false);
    if (!res.success) assert.strictEqual(res.response.status, 400);
  });

  console.log(`\nALL ${passed} / ${passed} STAGE 1 SECURITY REMEDIATION CHECKS PASSED!`);
  process.exit(0);
}

run();
