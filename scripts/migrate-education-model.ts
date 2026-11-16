/**
 * scripts/migrate-education-model.ts
 *
 * Non-destructive, evidence-based migration script for Company.educationModel.
 * - Default mode: --dry-run (reads DB, prints classification & review list, writes nothing)
 * - Apply mode: --apply (writes rollback snapshot first, then sets educationModel on confident matches only)
 * - Rollback mode: --rollback <snapshotPath> (restores educationModel from snapshot)
 */

import { PrismaClient, EducationModel } from "@prisma/client";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();

async function run() {
  const args = process.argv.slice(2);
  const isApply = args.includes("--apply");
  const rollbackIdx = args.indexOf("--rollback");
  const rollbackPath = rollbackIdx !== -1 ? args[rollbackIdx + 1] : null;

  if (rollbackPath) {
    const raw = JSON.parse(fs.readFileSync(rollbackPath, "utf-8"));
    for (const item of raw) {
      await prisma.company.update({
        where: { id: item.id },
        data: {
          educationModel: item.previousEducationModel ?? null,
          educationModules: item.previousEducationModules ?? [],
        },
      });
      console.log(`[ROLLBACK] Restored ${item.name} (${item.id}) -> educationModel=${item.previousEducationModel}`);
    }
    return;
  }

  const candidates = await prisma.company.findMany({
    where: {
      OR: [
        { category: { contains: "educat", mode: "insensitive" } },
        { category: { contains: "school", mode: "insensitive" } },
        { category: { contains: "course", mode: "insensitive" } },
        { category: { contains: "training", mode: "insensitive" } },
        { slug: "educational-online-courses" },
      ],
    },
    select: {
      id: true,
      name: true,
      slug: true,
      category: true,
      variant: true,
      educationModel: true,
      educationModules: true,
      _count: {
        select: {
          students: true,
          parents: true,
          educators: true,
          academicLevels: true,
          courses: true,
          CourseEnrollment: true,
          exams: true,
          grades: true,
        },
      },
    },
  });

  const snapshot: any[] = [];
  const toUpdate: { id: string; name: string; model: EducationModel; modules: string[]; reason: string }[] = [];
  const needsReview: { id: string; name: string; slug: string; reason: string }[] = [];

  for (const c of candidates) {
    const [modulesCount, lessonsCount] = await Promise.all([
      prisma.module.count({ where: { course: { companyId: c.id } } }),
      prisma.lesson.count({ where: { module: { course: { companyId: c.id } } } }),
    ]);

    const hasSchoolData =
      c._count.students > 0 ||
      c._count.parents > 0 ||
      c._count.academicLevels > 0 ||
      c._count.exams > 0 ||
      c._count.grades > 0;

    const hasLmsData = modulesCount > 0 || lessonsCount > 0;

    if (hasSchoolData && hasLmsData) {
      toUpdate.push({
        id: c.id,
        name: c.name,
        model: "HYBRID",
        modules: ["school", "online-courses"],
        reason: "Both K-12 school records and LMS modules/lessons present",
      });
    } else if (hasSchoolData) {
      toUpdate.push({
        id: c.id,
        name: c.name,
        model: "SCHOOL",
        modules: ["school"],
        reason: `School records present (students=${c._count.students}, parents=${c._count.parents}, levels=${c._count.academicLevels}, exams=${c._count.exams})`,
      });
    } else if (hasLmsData && !hasSchoolData) {
      toUpdate.push({
        id: c.id,
        name: c.name,
        model: "ONLINE_COURSES",
        modules: ["online-courses"],
        reason: `LMS modules/lessons present (modules=${modulesCount}, lessons=${lessonsCount}) with 0 school records`,
      });
    } else if (c.category === "School Head") {
      toUpdate.push({
        id: c.id,
        name: c.name,
        model: "SCHOOL",
        modules: ["school"],
        reason: "Explicit School Head category",
      });
    } else {
      needsReview.push({
        id: c.id,
        name: c.name,
        slug: c.slug,
        reason: `0 transactional records (category=${c.category}, variant=${c.variant}) — requires manual confirmation`,
      });
    }

    snapshot.push({
      id: c.id,
      name: c.name,
      slug: c.slug,
      previousEducationModel: c.educationModel,
      previousEducationModules: c.educationModules,
    });
  }

  console.log(`\n=== EDUCATION MODEL MIGRATION (${isApply ? "APPLY" : "DRY-RUN"}) ===`);
  console.log("Confident classifications:", toUpdate.length);
  for (const u of toUpdate) {
    console.log(`  [CLASSIFY -> ${u.model}] ${u.name} (${u.id}): ${u.reason}`);
  }
  console.log("Ambiguous / Manual Review Required:", needsReview.length);
  for (const r of needsReview) {
    console.log(`  [REVIEW] ${r.name} (${r.slug}, ${r.id}): ${r.reason}`);
  }

  if (isApply) {
    const snapPath = path.join(process.cwd(), "prisma", "snapshots", `education-migration-snapshot-${Date.now()}.json`);
    fs.mkdirSync(path.dirname(snapPath), { recursive: true });
    fs.writeFileSync(snapPath, JSON.stringify(snapshot, null, 2));
    console.log(`\nRollback snapshot saved: ${snapPath}`);

    for (const u of toUpdate) {
      await prisma.company.update({
        where: { id: u.id },
        data: { educationModel: u.model, educationModules: u.modules },
      });
      console.log(`  [APPLIED] ${u.name} -> ${u.model}`);
    }
  }
}

run()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
