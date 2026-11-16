/**
 * tests/support-tickets-security.test.ts
 *
 * Phase 1 Security & Core Correctness Verification Suite for the Support & Ticketing System.
 * Verifies RBAC, multi-tenant isolation, internal-note protection, role-spoofing prevention,
 * priority/status update contracts, and rate-limiting enforcement.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  resolveSupportActor,
  canViewTicket,
  canPostTicketMessage,
  canSubmitCsat,
  isTicketOwner,
  type TicketAccessTarget,
} from "@/lib/support/supportAuth";
import {
  VALID_TICKET_PRIORITIES,
  VALID_TICKET_STATUSES,
  VALID_TICKET_CHANNELS,
  VALID_TICKET_ENVIRONMENTS,
  VALID_TICKET_SEVERITIES,
  sanitizeTicketAttachments,
  computeDefaultSlaDeadlines,
  updateTicket,
} from "@/lib/support/supportService";
import { triageTicketInput } from "@/lib/support/supportIntelligence";

let passed = 0;
let failed = 0;

async function check(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ✗ ${name}: ${err?.message || err}`);
    failed++;
  }
}

async function main() {
  console.log("Running Support & Ticketing Phase 1 Security & Core Tests...\n");

  const tenantATicket: TicketAccessTarget = {
    id: "65f000000000000000000001",
    companyId: "65f0000000000000000000aa",
    storeId: "65f0000000000000000000bb",
    customerId: "65f000000000000000000111",
    customerEmail: "merchant-a@example.com",
  };

  const tenantBTicket: TicketAccessTarget = {
    id: "65f000000000000000000002",
    companyId: "65f0000000000000000000cc",
    storeId: "65f0000000000000000000dd",
    customerId: "65f000000000000000000222",
    customerEmail: "merchant-b@example.com",
  };

  const unauthActor = resolveSupportActor(null);
  const customerA = resolveSupportActor({
    user: {
      id: "65f000000000000000000111",
      email: "Merchant-A@example.com",
      name: "Merchant A",
      role: "CUSTOMER",
    },
  });
  const customerB = resolveSupportActor({
    user: {
      id: "65f000000000000000000222",
      email: "merchant-b@example.com",
      name: "Merchant B",
      role: "CUSTOMER",
    },
  });
  const adminA = resolveSupportActor({
    user: {
      id: "65f000000000000000000333",
      email: "admin-a@example.com",
      name: "Store Admin A",
      role: "ADMIN",
      companyId: "65f0000000000000000000aa",
    },
  });
  const superAdmin = resolveSupportActor({
    user: {
      id: "65f000000000000000000999",
      email: "ops@salesmanpro.store",
      name: "Platform Ops",
      role: "SUPER_ADMIN",
    },
  });

  await check("Unauthenticated session resolves to null actor", () => {
    assert.equal(unauthActor, null);
  });

  await check("Customer can only view/post/CSAT on their own tickets", () => {
    assert.ok(customerA && customerB);
    assert.equal(isTicketOwner(customerA, tenantATicket), true);
    assert.equal(canViewTicket(customerA, tenantATicket), true);
    assert.equal(canPostTicketMessage(customerA, tenantATicket), true);
    assert.equal(canSubmitCsat(customerA, tenantATicket), true);

    assert.equal(isTicketOwner(customerA, tenantBTicket), false);
    assert.equal(canViewTicket(customerA, tenantBTicket), false);
    assert.equal(canPostTicketMessage(customerA, tenantBTicket), false);
    assert.equal(canSubmitCsat(customerA, tenantBTicket), false);
  });

  await check("Store ADMIN is strictly isolated to their own companyId", () => {
    assert.ok(adminA);
    assert.equal(adminA.isSuperAdmin, false);
    assert.equal(adminA.isTenantAdmin, true);
    assert.equal(canViewTicket(adminA, tenantATicket), true);
    assert.equal(canViewTicket(adminA, tenantBTicket), false);
    assert.equal(canPostTicketMessage(adminA, tenantBTicket), false);
  });

  await check("SUPER_ADMIN has platform-wide ticket access", () => {
    assert.ok(superAdmin);
    assert.equal(superAdmin.isSuperAdmin, true);
    assert.equal(canViewTicket(superAdmin, tenantATicket), true);
    assert.equal(canViewTicket(superAdmin, tenantBTicket), true);
    assert.equal(canPostTicketMessage(superAdmin, tenantBTicket), true);
  });

  await check("Phase 2 enums, attachment sanitization, and SLA deadlines work", () => {
    assert.deepEqual([...VALID_TICKET_STATUSES], [
      "NEW",
      "OPEN",
      "ASSIGNED",
      "IN_PROGRESS",
      "PENDING_CUSTOMER",
      "AWAITING_THIRD_PARTY",
      "ESCALATED",
      "RESOLVED",
      "CLOSED",
      "REOPENED",
    ]);
    assert.deepEqual([...VALID_TICKET_ENVIRONMENTS], [
      "SALESMANPRO_PLATFORM",
      "GHUBA_MARKETPLACE",
      "SCHOOL_INSTITUTION",
      "INTERNAL_OPS",
    ]);
    assert.deepEqual([...VALID_TICKET_SEVERITIES], [
      "S1_OUTAGE",
      "S2_MAJOR",
      "S3_MINOR",
      "S4_COSMETIC",
    ]);
    assert.deepEqual([...VALID_TICKET_PRIORITIES], [
      "LOW",
      "MEDIUM",
      "HIGH",
      "URGENT",
    ]);
    assert.deepEqual([...VALID_TICKET_CHANNELS], [
      "PORTAL",
      "LIVE_CHAT",
      "EMAIL",
      "WHATSAPP",
    ]);

    const cleaned = sanitizeTicketAttachments([
      "https://cdn.salesmanpro.store/img.png",
      "/uploads/log.txt",
      "javascript:alert(1)",
      "data:text/html,<script>",
      "",
      123,
    ]);
    assert.deepEqual(cleaned, [
      "https://cdn.salesmanpro.store/img.png",
      "/uploads/log.txt",
    ]);

    const base = new Date("2026-11-16T10:00:00Z");
    const urgentSla = computeDefaultSlaDeadlines("URGENT", base);
    assert.equal(urgentSla.firstResponseDueAt.getTime() - base.getTime(), 3600_000);
    assert.equal(urgentSla.resolutionDueAt.getTime() - base.getTime(), 4 * 3600_000);
  });

  await check("Phase 2 WhatsApp, Ghuba, and NotificationService wiring verified", () => {
    const root = path.resolve(__dirname, "..");
    const supportSvc = fs.readFileSync(
      path.join(root, "lib/support/supportService.ts"),
      "utf8"
    );
    const waSupport = fs.readFileSync(
      path.join(root, "lib/whatsapp/actions/support/escalateToHuman.ts"),
      "utf8"
    );
    const ghubaSupport = fs.readFileSync(
      path.join(root, "components/communicationSupport/index.tsx"),
      "utf8"
    );

    assert.ok(supportSvc.includes("NotificationService.publishEvent"), "supportService must dispatch via NotificationService");
    assert.ok(supportSvc.includes("TICKET_CREATED"), "supportService must publish TICKET_CREATED");
    assert.ok(supportSvc.includes("TICKET_AGENT_REPLIED"), "supportService must publish TICKET_AGENT_REPLIED");
    assert.ok(waSupport.includes("createTicket("), "WhatsApp createSupportRequest must create SupportTicket");
    assert.ok(ghubaSupport.includes("/api/support/tickets"), "Ghuba CommunicationSupport must post to /api/support/tickets");
  });

  await check("Phase 4 SLA automation, analytics, and KB CMS routes enforce auth", () => {
    const root = path.resolve(__dirname, "..");
    const autoRoute = fs.readFileSync(
      path.join(root, "app/api/support/automation/run/route.ts"),
      "utf8"
    );
    const analyticsRoute = fs.readFileSync(
      path.join(root, "app/api/support/analytics/route.ts"),
      "utf8"
    );
    const articlesRoute = fs.readFileSync(
      path.join(root, "app/api/support/articles/route.ts"),
      "utf8"
    );
    const articleSlugRoute = fs.readFileSync(
      path.join(root, "app/api/support/articles/[slug]/route.ts"),
      "utf8"
    );

    assert.ok(autoRoute.includes("CRON_SECRET") && autoRoute.includes("actor.isSuperAdmin"));
    assert.ok(analyticsRoute.includes("status: 401") && analyticsRoute.includes("status: 403"));
    assert.ok(articlesRoute.includes("export async function POST") && articlesRoute.includes("actor.isSuperAdmin"));
    assert.ok(articleSlugRoute.includes("export async function PATCH") && articleSlugRoute.includes("export async function DELETE"));
  });

  await check("Phase 5 AI triage & /assist authorization contracts work", () => {
    const outage = triageTicketInput({
      subject: "POS frozen and M-Pesa outage",
      message: "Our store checkout is completely down (500 error).",
    });
    assert.equal(outage.suggestedPriority, "URGENT");
    assert.equal(outage.suggestedSeverity, "S1_OUTAGE");

    const sensitive = triageTicketInput({
      subject: "Ghuba seller payout dispute",
      message: "Unauthorized refund on my seller settlement.",
    });
    assert.equal(sensitive.isSensitive, true);
    assert.equal(sensitive.suggestedEnvironment, "GHUBA_MARKETPLACE");

    const root = path.resolve(__dirname, "..");
    const assistRoute = fs.readFileSync(
      path.join(root, "app/api/support/tickets/[id]/assist/route.ts"),
      "utf8"
    );
    assert.ok(assistRoute.includes("status: 401") && assistRoute.includes("status: 403"));
  });

  await check("updateTicket validates status and priority enums", async () => {
    await assert.rejects(
      () => updateTicket("65f000000000000000000001", { status: "INVALID" as any }),
      /Invalid ticket status/
    );
    await assert.rejects(
      () => updateTicket("65f000000000000000000001", { priority: "CRITICAL" as any }),
      /Invalid ticket priority/
    );
  });

  await check("API routes enforce auth, internal-note stripping, and priority updates", () => {
    const root = path.resolve(__dirname, "..");
    const listRoute = fs.readFileSync(
      path.join(root, "app/api/support/tickets/route.ts"),
      "utf8"
    );
    const detailRoute = fs.readFileSync(
      path.join(root, "app/api/support/tickets/[id]/route.ts"),
      "utf8"
    );
    const msgRoute = fs.readFileSync(
      path.join(root, "app/api/support/tickets/[id]/messages/route.ts"),
      "utf8"
    );

    assert.ok(listRoute.includes("status: 401"), "GET /tickets must return 401 when unauthenticated");
    assert.ok(listRoute.includes("rateLimit("), "POST /tickets must enforce rateLimit");
    assert.ok(listRoute.includes("includeInternal: actor.isSuperAdmin"), "GET /tickets must gate internal notes");

    assert.ok(detailRoute.includes("status: 401"), "GET/PATCH /tickets/[id] must return 401 when unauthenticated");
    assert.ok(detailRoute.includes("status: 403"), "GET/PATCH /tickets/[id] must return 403 on unauthorized access");
    assert.ok(detailRoute.includes("includeInternal: actor.isSuperAdmin"), "GET /tickets/[id] must strip internal notes for non-super-admin");
    assert.ok(detailRoute.includes("priority: body.priority"), "PATCH /tickets/[id] must handle priority updates");

    assert.ok(msgRoute.includes("status: 401"), "POST /messages must return 401 when unauthenticated");
    assert.ok(msgRoute.includes("status: 403"), "POST /messages must return 403 on unauthorized access");
    assert.ok(
      msgRoute.includes('const senderRole = isStaff ? "AGENT" : "CUSTOMER"'),
      "POST /messages must derive senderRole from session, never body"
    );
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
