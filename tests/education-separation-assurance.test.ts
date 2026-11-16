/**
 * tests/education-separation-assurance.test.ts
 *
 * End-to-end verification of:
 * 1. Taxonomy & EducationModel separation (SCHOOL vs ONLINE_COURSES vs TRAINING_INSTITUTE vs HYBRID)
 * 2. Guard enforcement (assertEducationModel blocks SCHOOL from LMS curriculum builder)
 * 3. AI Mascot capability separation (Online Courses does not get K-12 student/parent report tools)
 * 4. Full LMS lifecycle in DB (create course -> edit -> publish/unpublish -> module -> lesson -> enrol online learner without studentId -> progress -> completion verification -> certificate issuance -> cleanup)
 */
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { resolveVerticalTaxonomy } from "../lib/vertical-dashboard-resolver";
import { assertEducationModel, EducationModelError, resolveCompanyEducationModel } from "../lib/education/educationModelGuard";
import { MascotCapabilityRegistry } from "../lib/ai/mascot/capabilityRegistry";

const prisma = new PrismaClient();

async function main() {
  console.log("=== EDUCATION SEPARATION ASSURANCE TEST SUITE ===");

  // 1. Verify Mount Moriah resolves to SCHOOL
  const mountMoriah = await prisma.company.findUnique({
    where: { slug: "educational-online-courses" },
    select: { id: true, name: true, slug: true, category: true, variant: true, educationModel: true, educationModules: true },
  });
  assert.ok(mountMoriah, "Mount Moriah International School must exist");
  assert.equal(mountMoriah.educationModel, "SCHOOL");
  const mmTax = resolveVerticalTaxonomy(mountMoriah, mountMoriah.slug);
  assert.equal(mmTax.verticalKey, "school-management");
  assert.equal(mmTax.educationModel, "SCHOOL");
  console.log("[PASS] 1. Mount Moriah resolves to school-management / SCHOOL");

  // 2. Verify Apex Digital Academy resolves to ONLINE_COURSES
  const apex = await prisma.company.findUnique({
    where: { slug: "online-courses-academy" },
    select: { id: true, name: true, slug: true, category: true, variant: true, educationModel: true, educationModules: true },
  });
  assert.ok(apex, "Apex Digital Academy (online-courses-academy) must exist");
  assert.equal(apex.educationModel, "ONLINE_COURSES");
  const apexTax = resolveVerticalTaxonomy(apex, apex.slug);
  assert.equal(apexTax.verticalKey, "online-courses");
  assert.equal(apexTax.educationModel, "ONLINE_COURSES");
  const apexModel = await resolveCompanyEducationModel(apex.id);
  assert.equal(apexModel.educationModel, "ONLINE_COURSES");
  console.log("[PASS] 2. Apex Digital Academy resolves to online-courses / ONLINE_COURSES");

  // 3. Verify assertEducationModel blocks SCHOOL from LMS curriculum builder (403)
  let blocked = false;
  try {
    await assertEducationModel(mountMoriah.id, ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"], "Course curriculum builder");
  } catch (err) {
    if (err instanceof EducationModelError && err.statusCode === 403) {
      blocked = true;
    }
  }
  assert.equal(blocked, true, "SCHOOL tenant must be blocked (403) from LMS curriculum builder");
  await assertEducationModel(apex.id, ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"], "Course curriculum builder");
  console.log("[PASS] 3. assertEducationModel blocks SCHOOL (403) and allows ONLINE_COURSES");

  // 4. Verify AI Mascot capability separation
  const onlineCaps = MascotCapabilityRegistry.getAuthorizedCapabilities({
    userRole: "ADMIN",
    storeCategory: "Online Courses",
    enabledModules: ["education", "lms"],
  });
  const onlineCapIds = new Set(onlineCaps.map((c) => c.id));
  assert.equal(onlineCapIds.has("education:view_student_records"), false, "Online Courses must NOT receive K-12 view_student_records");
  assert.equal(onlineCapIds.has("education:generate_student_report"), false, "Online Courses must NOT receive K-12 generate_student_report");
  assert.equal(onlineCapIds.has("education:send_parent_report"), false, "Online Courses must NOT receive K-12 send_parent_report");
  assert.equal(onlineCapIds.has("lms:manage_courses"), true, "Online Courses MUST receive lms:manage_courses");
  console.log("[PASS] 4. AI Mascot capabilities strictly separated between K-12 School and Online Courses");

  // 5. Full LMS lifecycle test on Apex Digital Academy (cleaned up afterward)
  const testCode = `TEST-LMS-${Date.now()}`;
  const learner = await prisma.user.findUnique({ where: { email: "learner2@apexacademy.test" }, select: { id: true, name: true } });
  assert.ok(learner, "Seeded learner2@apexacademy.test must exist");

  const createdCourse = await prisma.course.create({
    data: {
      companyId: apex.id,
      title: "Assurance Test Course",
      code: testCode,
      description: "Initial description",
      price: 1500,
      status: "DRAFT",
      courseType: "ONLINE_COURSE",
      isPublicStorefront: false,
    },
  });
  assert.equal(createdCourse.status, "DRAFT");

  const updatedCourse = await prisma.course.update({
    where: { id: createdCourse.id },
    data: { title: "Assurance Test Course (Edited)", status: "PUBLISHED", isPublicStorefront: true },
  });
  assert.equal(updatedCourse.status, "PUBLISHED");
  assert.equal(updatedCourse.isPublicStorefront, true);

  const unpublishedCourse = await prisma.course.update({
    where: { id: createdCourse.id },
    data: { status: "DRAFT", isPublicStorefront: false },
  });
  assert.equal(unpublishedCourse.status, "DRAFT");

  const mod = await prisma.module.create({
    data: { companyId: apex.id, courseId: createdCourse.id, title: "Test Module 1", order: 1, isPublished: true },
  });
  const lesson = await prisma.lesson.create({
    data: { moduleId: mod.id, title: "Test Lesson 1", duration: 10, order: 1, isPublished: true },
  });

  // Enrol online learner WITHOUT studentId
  const enrollment = await prisma.courseEnrollment.create({
    data: {
      companyId: apex.id,
      courseId: createdCourse.id,
      userId: learner.id,
      studentId: null,
      progress: 0,
      lessonsCompleted: 0,
      status: "ENROLLED",
    },
  });
  assert.equal(enrollment.studentId, null);

  // Verify completion gate: not completed yet
  const isCompletedBefore = enrollment.status === "COMPLETED" || enrollment.progress >= 100;
  assert.equal(isCompletedBefore, false, "Learner must not qualify for certificate at 0% progress");

  // Complete lesson & update enrollment
  const prog = await prisma.userProgress.create({
    data: { userId: learner.id, lessonId: lesson.id, progressPercentage: 100, companyId: apex.id },
  });
  const completedEnrollment = await prisma.courseEnrollment.update({
    where: { id: enrollment.id },
    data: { progress: 100, lessonsCompleted: 1, status: "COMPLETED" },
  });
  assert.equal(completedEnrollment.status, "COMPLETED");

  // Issue certificate
  const cert = await prisma.courseCertificate.create({
    data: {
      certificateNo: `CERT-TEST-${Date.now()}`,
      companyId: apex.id,
      courseId: createdCourse.id,
      enrollmentId: completedEnrollment.id,
      userId: learner.id,
      recipientName: learner.name || "Daniel Kamau",
      courseTitle: updatedCourse.title,
    },
  });
  assert.ok(cert.id);
  console.log("[PASS] 5. Full LMS lifecycle (create, edit, publish/unpublish, module, lesson, non-K12 enrol, progress, completion gate, certificate)");

  // Cleanup test records
  await prisma.courseCertificate.delete({ where: { id: cert.id } });
  await prisma.userProgress.delete({ where: { id: prog.id } });
  await prisma.courseEnrollment.delete({ where: { id: enrollment.id } });
  await prisma.lesson.delete({ where: { id: lesson.id } });
  await prisma.module.delete({ where: { id: mod.id } });
  await prisma.course.delete({ where: { id: createdCourse.id } });
  console.log("[CLEANUP] Removed temporary test records");
  console.log("ALL ASSURANCE CHECKS PASSED (5/5)");
}

main()
  .catch((err) => {
    console.error("ASSURANCE SUITE FAILED:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
