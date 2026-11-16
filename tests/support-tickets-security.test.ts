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
  updateTicket,
} from "@/lib/support/supportService";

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

  await check("updateTicket validates status and priority enums", async () => {
    assert.deepEqual([...VALID_TICKET_STATUSES], [
      "NEW",
      "OPEN",
      "PENDING_CUSTOMER",
      "RESOLVED",
      "CLOSED",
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
