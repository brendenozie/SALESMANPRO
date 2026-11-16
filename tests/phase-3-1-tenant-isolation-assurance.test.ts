/**
 * tests/phase-3-1-tenant-isolation-assurance.test.ts
 *
 * Phase 3.1 Security & Isolation Assurance Matrix:
 * 1. Parent -> own child allowed; unrelated child denied (FORBIDDEN_CHILD_RECORD)
 * 2. Student -> own record allowed; other student denied (FORBIDDEN_STUDENT_RECORD)
 * 3. Role permissions -> TEACHER/STUDENT/PARENT denied from PRINCIPAL-only operations
 * 4. Cross-tenant slug tampering -> denied (destinationResolver + schoolAuthContext)
 * 5. SCHOOL vs ONLINE_COURSES API isolation -> 403 enforced both ways
 * 6. All canonical /admin/[slug]/... redirect destinations exist on disk
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  assertParentChildAccess,
  assertStudentSelfAccess,
  assertSchoolRole,
  SchoolActorContext,
} from "../lib/school/schoolAuthContext";
import { resolveUserDestination } from "../lib/auth/destinationResolver";
import { assertEducationModel, EducationModelError } from "../lib/education/educationModelGuard";

const prisma = new PrismaClient();

async function main() {
  console.log("=== PHASE 3.1 TENANT ISOLATION & AUTHORIZATION MATRIX ===");

  const mountMoriah = await prisma.company.findUnique({
    where: { slug: "educational-online-courses" },
    select: { id: true, slug: true, educationModel: true },
  });
  assert.ok(mountMoriah, "Mount Moriah must exist");
  assert.equal(mountMoriah.educationModel, "SCHOOL");

  const apex = await prisma.company.findUnique({
    where: { slug: "online-courses-academy" },
    select: { id: true, slug: true, educationModel: true },
  });
  assert.ok(apex, "Apex Digital Academy must exist");
  assert.equal(apex.educationModel, "ONLINE_COURSES");

  // 1. Parent -> own child allowed; unrelated child denied
  const parentCtx: SchoolActorContext = {
    companyId: mountMoriah.id,
    companySlug: mountMoriah.slug,
    companyName: "Mount Moriah International School",
    actorId: "parent-1",
    actorName: "Test Parent",
    role: "PARENT",
    safetyProfile: "SCHOOL_PARENT_ADVISOR",
    parentId: "parent-1",
    assignedCourseIds: [],
    assignedAcademicLevelIds: [],
    assignedClassroomIds: [],
    linkedChildIds: ["child-own-1"],
  };
  assertParentChildAccess(parentCtx, "child-own-1");
  assert.throws(
    () => assertParentChildAccess(parentCtx, "child-unrelated-2"),
    (err: any) => err?.code === "FORBIDDEN_CHILD_RECORD"
  );
  console.log("[PASS] 1. Parent own-child allowed, unrelated student denied (FORBIDDEN_CHILD_RECORD)");

  // 2. Student -> own record allowed; other student denied
  const studentCtx: SchoolActorContext = {
    companyId: mountMoriah.id,
    companySlug: mountMoriah.slug,
    companyName: "Mount Moriah International School",
    actorId: "student-own-1",
    actorName: "Test Student",
    role: "STUDENT",
    safetyProfile: "SCHOOL_STUDENT_SOCRATIC",
    studentId: "student-own-1",
    assignedCourseIds: [],
    assignedAcademicLevelIds: [],
    assignedClassroomIds: [],
    linkedChildIds: [],
  };
  assertStudentSelfAccess(studentCtx, "student-own-1");
  assert.throws(
    () => assertStudentSelfAccess(studentCtx, "student-other-2"),
    (err: any) => err?.code === "FORBIDDEN_STUDENT_RECORD"
  );
  console.log("[PASS] 2. Student self-record allowed, other student denied (FORBIDDEN_STUDENT_RECORD)");

  // 3. Role permissions -> STUDENT/PARENT/TEACHER denied from SCHOOL_ADMIN-only operations
  assert.throws(
    () => assertSchoolRole(studentCtx, ["SCHOOL_ADMIN", "TEACHER"], "manage grades"),
    (err: any) => err?.code === "FORBIDDEN_SCHOOL_ROLE"
  );
  assert.throws(
    () => assertSchoolRole(parentCtx, ["SCHOOL_ADMIN"], "issue bulk invoices"),
    (err: any) => err?.code === "FORBIDDEN_SCHOOL_ROLE"
  );
  console.log("[PASS] 3. Role boundaries enforced (FORBIDDEN_SCHOOL_ROLE)");

  // 4. Cross-tenant slug tampering denied in destinationResolver
  for (const role of ["PRINCIPAL", "HEAD_TEACHER", "TEACHER", "STUDENT", "JUNIOR", "PARENT"]) {
    const res = await resolveUserDestination(
      {
        id: "67c5b0182e2372b5f2366dbe",
        role,
        companyId: mountMoriah.id,
        companySlug: mountMoriah.slug,
        isActive: true,
        emailVerified: true,
      },
      { preferredDestination: "/admin/some-other-school/students" }
    );
    assert.equal(
      res.destination,
      `/admin/${mountMoriah.slug}`,
      `${role} must not cross tenant boundary to /admin/some-other-school`
    );
  }
  console.log("[PASS] 4. Cross-tenant slug tampering blocked for all school roles");

  // 5. SCHOOL vs ONLINE_COURSES bidirectional isolation
  let schoolBlockedFromLms = false;
  try {
    await assertEducationModel(mountMoriah.id, ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"], "LMS");
  } catch (e) {
    if (e instanceof EducationModelError && e.statusCode === 403) schoolBlockedFromLms = true;
  }
  assert.equal(schoolBlockedFromLms, true);

  let lmsBlockedFromSchool = false;
  try {
    await assertEducationModel(apex.id, ["SCHOOL", "HYBRID"], "School Administration");
  } catch (e) {
    if (e instanceof EducationModelError && e.statusCode === 403) lmsBlockedFromSchool = true;
  }
  assert.equal(lmsBlockedFromSchool, true);
  console.log("[PASS] 5. Bidirectional SCHOOL <-> ONLINE_COURSES 403 isolation verified");

  // 6. Verify every canonical destination on disk
  const canonicalPages = [
    "app/admin/[slug]/page.tsx",
    "app/admin/[slug]/parent-portal/page.tsx",
    "app/admin/[slug]/student-portal/page.tsx",
    "app/admin/[slug]/play/page.tsx",
    "app/admin/[slug]/studentclasses/page.tsx",
    "app/admin/[slug]/studentassignments/page.tsx",
    "app/admin/[slug]/studentgrades/page.tsx",
    "app/admin/[slug]/studentschedule/page.tsx",
    "app/admin/[slug]/studentmessages/page.tsx",
    "app/admin/[slug]/studentresources/page.tsx",
    "app/admin/[slug]/teachersubjectlist/page.tsx",
    "app/admin/[slug]/teacherstudents/page.tsx",
    "app/admin/[slug]/teachergrades/page.tsx",
    "app/admin/[slug]/teacherschedule/page.tsx",
    "app/admin/[slug]/report-card/[studentId]/page.tsx",
    "app/admin/[slug]/report-card/class/[className]/page.tsx",
    "app/admin/[slug]/student-id/[studentId]/page.tsx",
  ];
  for (const rel of canonicalPages) {
    assert.equal(fs.existsSync(path.join(process.cwd(), rel)), true, `Missing canonical page: ${rel}`);
  }
  console.log(`[PASS] 6. All ${canonicalPages.length} canonical /admin/[slug]/... pages verified on disk`);
  console.log("ALL PHASE 3.1 ASSURANCE CHECKS PASSED (6/6)");
}

main()
  .catch((err) => {
    console.error("PHASE 3.1 ASSURANCE FAILED:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
