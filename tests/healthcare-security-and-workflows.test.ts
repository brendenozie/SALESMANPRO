import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  HEALTHCARE_BILLING_ROLES,
  HEALTHCARE_CLINICAL_ROLES,
  HEALTHCARE_STAFF_ROLES,
  resolveScopedCompanyId,
  authenticateDoctorRequest,
  authenticatePatientRequest,
} from "../lib/healthcare/auth";

async function runTests() {
  console.log("Running Healthcare Security & Workflow Verification Tests...");

  // 1. Tenant Scoping Helper Tests
  {
    const ok = resolveScopedCompanyId("company-a", "company-a");
    assert.equal(ok.companyId, "company-a", "Matching companyId should succeed");

    const okImplicit = resolveScopedCompanyId("company-a", null);
    assert.equal(okImplicit.companyId, "company-a", "Implicit authorized companyId should succeed");

    const crossTenant = resolveScopedCompanyId("company-a", "company-b");
    assert.ok(crossTenant.error, "Cross-tenant companyId must return 403 error response");
    assert.equal(crossTenant.error.status, 403);

    const missingAuth = resolveScopedCompanyId(undefined, "company-a");
    assert.ok(missingAuth.error, "Missing authorizedCompanyId must return 403 error response");
    assert.equal(missingAuth.error.status, 403);
  }

  // 2. Role Allowlist Tests
  {
    for (const forbidden of ["PATIENT", "CONSUMER", "USER", "WRITER", "RIDER", "STUDENT"]) {
      assert.equal(HEALTHCARE_STAFF_ROLES.includes(forbidden), false, `${forbidden} must not be in HEALTHCARE_STAFF_ROLES`);
      assert.equal(HEALTHCARE_CLINICAL_ROLES.includes(forbidden), false, `${forbidden} must not be in HEALTHCARE_CLINICAL_ROLES`);
      assert.equal(HEALTHCARE_BILLING_ROLES.includes(forbidden), false, `${forbidden} must not be in HEALTHCARE_BILLING_ROLES`);
    }
    assert.ok(HEALTHCARE_CLINICAL_ROLES.includes("DOCTOR"));
    assert.ok(HEALTHCARE_STAFF_ROLES.includes("ADMIN"));
  }

  // 3. Unauthenticated Portal Request Rejection Tests
  {
    const unauthPatientReq = new Request("http://localhost:3000/api/patient/profile?patientId=123");
    const patientRes = await authenticatePatientRequest(unauthPatientReq);
    assert.ok(patientRes.error, "Unauthenticated patient request must fail");
    assert.equal(patientRes.error.status, 401);

    const unauthDoctorReq = new Request("http://localhost:3000/api/doctor/profile?doctorId=123");
    const doctorRes = await authenticateDoctorRequest(unauthDoctorReq);
    assert.ok(doctorRes.error, "Unauthenticated doctor request must fail");
    assert.equal(doctorRes.error.status, 401);
  }

  // 4. Static Verification of Route Hardening & Dashboard Honesty
  {
    const root = process.cwd();
    const patientRoutes = [
      "app/api/patient/profile/route.ts",
      "app/api/patient/appointments/route.ts",
      "app/api/patient/appointments/[id]/route.ts",
      "app/api/patient/prescriptions/route.ts",
      "app/api/patient/invoices/route.ts",
      "app/api/patient/lab-results/route.ts",
    ];
    for (const rel of patientRoutes) {
      const content = fs.readFileSync(path.join(root, rel), "utf8");
      assert.ok(
        content.includes("authenticatePatientRequest"),
        `${rel} must enforce authenticatePatientRequest`,
      );
    }

    const doctorRoutes = [
      "app/api/doctor/profile/route.ts",
      "app/api/doctor/profile/appointments/route.ts",
      "app/api/doctor/profile/appointments/[id]/route.ts",
      "app/api/doctor/profile/patients/route.ts",
      "app/api/doctor/profile/prescriptions/route.ts",
      "app/api/doctor/profile/prescriptions/[id]/route.ts",
      "app/api/doctor/profile/products-used/route.ts",
      "app/api/doctor/profile/diagnoses/route.ts",
    ];
    for (const rel of doctorRoutes) {
      const content = fs.readFileSync(path.join(root, rel), "utf8");
      assert.ok(
        content.includes("authenticateDoctorRequest"),
        `${rel} must enforce authenticateDoctorRequest`,
      );
    }

    const dashboardSvc = fs.readFileSync(
      path.join(root, "lib/multi-vertical-dashboard-service.ts"),
      "utf8",
    );
    assert.equal(
      dashboardSvc.includes("Math.max(totalActivePatients, 142)"),
      false,
      "Dashboard service must not fabricate minimum 142 patients",
    );
    assert.equal(
      dashboardSvc.includes("upcomingAppointmentsToday * 2500"),
      false,
      "Dashboard service must not fabricate revenue",
    );

    // Public booking, settings, queue & EMR routes exist
    assert.ok(fs.existsSync(path.join(root, "app/admin/[slug]/health-settings/page.tsx")));
    assert.ok(fs.existsSync(path.join(root, "app/admin/[slug]/health-queue/page.tsx")));
    assert.ok(fs.existsSync(path.join(root, "app/admin/[slug]/health-lab/page.tsx")));
    assert.ok(fs.existsSync(path.join(root, "app/admin/[slug]/health-referrals/page.tsx")));
    assert.ok(fs.existsSync(path.join(root, "app/api/admin/health-queue/route.ts")));
    assert.ok(fs.existsSync(path.join(root, "app/api/admin/health-emr/route.ts")));
    assert.ok(fs.existsSync(path.join(root, "app/api/admin/health-lab/route.ts")));
    assert.ok(fs.existsSync(path.join(root, "app/api/admin/health-referrals/route.ts")));
    assert.ok(fs.existsSync(path.join(root, "app/api/admin/prescriptions/[id]/dispense/route.ts")));
    assert.ok(fs.existsSync(path.join(root, "app/site/[slug]/healthcare/booking/page.tsx")));
    assert.ok(fs.existsSync(path.join(root, "app/site/[slug]/healthcare/services/page.tsx")));
    assert.ok(fs.existsSync(path.join(root, "app/site/[slug]/healthcare/doctors/page.tsx")));
    assert.ok(fs.existsSync(path.join(root, "app/api/site/[slug]/healthcare/booking/route.ts")));

    // Schema includes extended AppointmentStatus & ClinicalEncounter
    const schema = fs.readFileSync(path.join(root, "prisma/schema.prisma"), "utf8");
    for (const status of ["CHECKED_IN", "WAITING", "IN_CONSULTATION", "NO_SHOW"]) {
      assert.ok(schema.includes(status), `AppointmentStatus must include ${status}`);
    }
    assert.ok(schema.includes("model ClinicalEncounter"), "ClinicalEncounter model must exist");
    assert.ok(schema.includes("model LabOrder"), "LabOrder model must exist");
    assert.ok(schema.includes("model Referral"), "Referral model must exist");

    // Dashboard honesty & global theme inheritance checks
    assert.equal(
      dashboardSvc.includes("capacity: [40, 40, 40, 40, 40, 40, 40]"),
      false,
      "Dashboard service must not fabricate hardcoded capacity array",
    );
    const dashboardClient = fs.readFileSync(
      path.join(root, "components/admin/HealthcareDashboardClient.tsx"),
      "utf8",
    );
    assert.ok(
      dashboardClient.includes('from "next-themes"') && dashboardClient.includes("useTheme"),
      "HealthcareDashboardClient must inherit global theme via next-themes",
    );
    assert.ok(
      dashboardClient.includes("dark:bg-slate-950"),
      "HealthcareDashboardClient must support dark mode styling",
    );
    assert.equal(
      dashboardClient.includes("setTheme"),
      false,
      "HealthcareDashboardClient must not implement its own theme toggle",
    );

    const healthDashboardApi = fs.readFileSync(
      path.join(root, "app/api/admin/health-dashboard/route.ts"),
      "utf8",
    );
    assert.equal(healthDashboardApi.includes("Math.random"), false);
    assert.equal(healthDashboardApi.includes("John Doe"), false);
    assert.ok(healthDashboardApi.includes("HEALTHCARE_STAFF_ROLES"));

    for (const rel of [
      "app/api/admin/health-reports/sales/route.ts",
      "app/api/admin/health-reports/inventory/route.ts",
      "app/api/admin/health-reports/appointments/route.ts",
      "app/api/admin/health-reports/staff-performance/route.ts",
    ]) {
      const content = fs.readFileSync(path.join(root, rel), "utf8");
      assert.ok(content.includes("HEALTHCARE_STAFF_ROLES"), `${rel} must enforce HEALTHCARE_STAFF_ROLES`);
      assert.ok(content.includes("resolveScopedCompanyId"), `${rel} must enforce resolveScopedCompanyId`);
    }

    const healthProductsApi = fs.readFileSync(
      path.join(root, "app/api/admin/health-products/route.ts"),
      "utf8",
    );
    assert.ok(healthProductsApi.includes("HEALTHCARE_STAFF_ROLES"));
    assert.ok(healthProductsApi.includes("resolveAuthorizedHealthcareCompany"));

    // Newly secured appointments & inventory items routes
    for (const rel of [
      "app/api/admin/appointments/route.ts",
      "app/api/admin/appointments/[id]/route.ts",
      "app/api/admin/health-inventory/items/route.ts",
      "app/api/admin/health-inventory/items/[id]/route.ts",
      "app/api/admin/health-inventory/items/[id]/restock/route.ts",
    ]) {
      const content = fs.readFileSync(path.join(root, rel), "utf8");
      assert.ok(content.includes("HEALTHCARE_STAFF_ROLES"), `${rel} must enforce HEALTHCARE_STAFF_ROLES`);
    }

    // Direct Prisma SSR loaders exist and older health-* pages no longer use fragile fetch(NEXT_PUBLIC_API_URL)
    assert.ok(fs.existsSync(path.join(root, "lib/healthcare/server-loaders.ts")));
    for (const rel of [
      "app/admin/[slug]/health-patients/page.tsx",
      "app/admin/[slug]/health-doctors/page.tsx",
      "app/admin/[slug]/health-services/page.tsx",
      "app/admin/[slug]/health-staff/page.tsx",
      "app/admin/[slug]/health-appointments/page.tsx",
      "app/admin/[slug]/health-billing/page.tsx",
      "app/admin/[slug]/health-prescriptions/page.tsx",
    ]) {
      const content = fs.readFileSync(path.join(root, rel), "utf8");
      assert.equal(content.includes("NEXT_PUBLIC_API_URL"), false, `${rel} must not use NEXT_PUBLIC_API_URL SSR fetch`);
      assert.ok(content.includes("server-loaders"), `${rel} must use lib/healthcare/server-loaders`);
    }
  }

  console.log("ALL HEALTHCARE SECURITY & WORKFLOW TESTS PASSED!");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
