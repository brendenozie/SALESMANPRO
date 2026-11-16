/**
 * tests/school-role-routing-reconciliation.test.ts
 *
 * Verifies Phase 3 canonical role-based routing & tenant isolation:
 * - PRINCIPAL / HEAD_TEACHER / TEACHER / STUDENT / JUNIOR / PARENT -> /admin/[slug]
 * - Zero fallback to broken /school route
 * - Cross-tenant preferredDestination boundary enforcement
 */
import assert from "node:assert/strict";
import { resolveUserDestination } from "../lib/auth/destinationResolver";

async function main() {
  console.log("=== SCHOOL ROLE ROUTING & RECONCILIATION TEST ===");
  const slug = "educational-online-courses";
  const companyId = "683581bba1bdf6ca3624b530";

  const roles = ["HEAD_TEACHER", "PRINCIPAL", "TEACHER", "EDUCATOR", "STUDENT", "JUNIOR", "SENIOR", "PARENT"];
  for (const role of roles) {
    const res = await resolveUserDestination({
      id: "67c5b0182e2372b5f2366dbe",
      role,
      companyId,
      companySlug: slug,
      isActive: true,
      emailVerified: true,
    });
    assert.equal(
      res.destination,
      `/admin/${slug}`,
      `Role ${role} must route to /admin/${slug}, got ${res.destination}`
    );
    console.log(`[PASS] Role ${role} -> ${res.destination}`);
  }

  // Verify missing slug never falls back to broken /school route
  const noSlugRes = await resolveUserDestination({
    id: "000000000000000000000000",
    role: "PARENT",
    isActive: true,
    emailVerified: true,
  });
  assert.notEqual(noSlugRes.destination, "/school");
  assert.equal(noSlugRes.destination, "/dashboards");
  console.log(`[PASS] Missing companySlug for PARENT falls back safely to ${noSlugRes.destination}`);

  // Verify cross-tenant preferredDestination is blocked for TEACHER
  const crossTenantRes = await resolveUserDestination(
    {
      id: "67c5b0182e2372b5f2366dbe",
      role: "TEACHER",
      companyId,
      companySlug: slug,
      isActive: true,
      emailVerified: true,
    },
    { preferredDestination: "/admin/other-school-slug/teachergrades" }
  );
  assert.equal(
    crossTenantRes.destination,
    `/admin/${slug}`,
    "TEACHER must not be redirected to another tenant's /admin slug"
  );
  console.log(`[PASS] Cross-tenant preferredDestination blocked -> ${crossTenantRes.destination}`);

  // Verify same-tenant sub-route preferredDestination is allowed for STUDENT & PARENT
  const studentSubRes = await resolveUserDestination(
    {
      id: "67c5b0182e2372b5f2366dbe",
      role: "STUDENT",
      companyId,
      companySlug: slug,
      isActive: true,
      emailVerified: true,
    },
    { preferredDestination: `/admin/${slug}/student-portal` }
  );
  assert.equal(studentSubRes.destination, `/admin/${slug}/student-portal`);
  console.log(`[PASS] Same-tenant STUDENT deep link allowed -> ${studentSubRes.destination}`);

  console.log("ALL ROLE ROUTING CHECKS PASSED (11/11)");
}

main().catch((err) => {
  console.error("ROLE ROUTING TEST FAILED:", err);
  process.exit(1);
});
