/**
 * scripts/seed-online-courses-tenant.ts
 *
 * Idempotently seeds a clean ONLINE_COURSES tenant ("Apex Digital Academy", slug: "online-courses-academy")
 * with courses, modules, lessons, online learner enrollments (no K-12 Student record required),
 * lesson progress, and a verified completion certificate.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const owner = await prisma.user.findUnique({
    where: { email: "brendenozie@gmail.com" },
    select: { id: true, email: true, name: true },
  });

  if (!owner) {
    throw new Error("Owner user brendenozie@gmail.com not found in database.");
  }

  const onlineCat = await prisma.companyCategory.findFirst({
    where: { name: "Online Courses" },
    select: { id: true },
  });

  let company = await prisma.company.findUnique({
    where: { slug: "online-courses-academy" },
  });

  if (!company) {
    company = await prisma.company.create({
      data: {
        name: "Apex Digital Academy",
        slug: "online-courses-academy",
        contactEmail: "hello@apexdigitalacademy.test",
        category: "Online Courses",
        variant: "Online Learning",
        educationModel: "ONLINE_COURSES",
        educationModules: ["online-courses"],
        ...(onlineCat ? { companyCategory: { connect: { id: onlineCat.id } } } : {}),
        user: { connect: { id: owner.id } },
        currency: "KES",
        hasWebsite: false,
        showOnGhuba: false,
      },
    });
    console.log(`[CREATED] Company "${company.name}" (${company.id}, slug: ${company.slug})`);
  } else {
    company = await prisma.company.update({
      where: { id: company.id },
      data: {
        category: "Online Courses",
        variant: "Online Learning",
        educationModel: "ONLINE_COURSES",
        educationModules: ["online-courses"],
      },
    });
    console.log(`[UPDATED] Company "${company.name}" (${company.id}, slug: ${company.slug})`);
  }

  // Upsert 2 online learner users
  const learner1 = await prisma.user.upsert({
    where: { email: "learner1@apexacademy.test" },
    update: { name: "Amina Wanjiku" },
    create: {
      name: "Amina Wanjiku",
      email: "learner1@apexacademy.test",
      role: "USER",
    },
  });

  const learner2 = await prisma.user.upsert({
    where: { email: "learner2@apexacademy.test" },
    update: { name: "Daniel Kamau" },
    create: {
      name: "Daniel Kamau",
      email: "learner2@apexacademy.test",
      role: "USER",
    },
  });

  // Create courses if not already present for this company
  const existingCourses = await prisma.course.findMany({
    where: { companyId: company.id },
    include: { modules: { include: { lessons: true } } },
  });

  let course1 = existingCourses.find((c) => c.code === "LMS-101");
  if (!course1) {
    course1 = await prisma.course.create({
      data: {
        companyId: company.id,
        title: "Full-Stack TypeScript & Next.js Mastery",
        code: "LMS-101",
        description: "Build production web applications with Next.js App Router, Prisma, and TypeScript.",
        price: 4900,
        status: "PUBLISHED",
        courseType: "ONLINE_COURSE",
        isPublicStorefront: true,
        rating: 4.9,
        modules: {
          create: [
            {
              companyId: company.id,
              title: "Module 1: Modern TypeScript Foundations",
              description: "Strict typing, generics, and schema validation.",
              order: 1,
              isPublished: true,
              lessons: {
                create: [
                  {
                    title: "Lesson 1.1: TypeScript Strict Mode & Utility Types",
                    description: "Configure tsconfig and master Pick, Omit, and Record.",
                    content: "In this lesson we explore TypeScript strict mode and type-safe patterns.",
                    duration: 18,
                    order: 1,
                    isFreePreview: true,
                    isPublished: true,
                  },
                  {
                    title: "Lesson 1.2: Zod Runtime Validation",
                    description: "Validate API payloads cleanly at the boundary.",
                    content: "Learn how to share schemas between client forms and API routes.",
                    duration: 22,
                    order: 2,
                    isFreePreview: false,
                    isPublished: true,
                  },
                ],
              },
            },
            {
              companyId: company.id,
              title: "Module 2: Next.js & Prisma Data Layer",
              description: "Server components, route handlers, and MongoDB/Prisma.",
              order: 2,
              isPublished: true,
              lessons: {
                create: [
                  {
                    title: "Lesson 2.1: Server Components vs Client Components",
                    description: "Keep data fetching on the server and state interactive on the client.",
                    content: "Understand RSC boundaries and streaming.",
                    duration: 25,
                    order: 1,
                    isFreePreview: false,
                    isPublished: true,
                  },
                ],
              },
            },
          ],
        },
      },
      include: { modules: { include: { lessons: true } } },
    });
    console.log(`[CREATED] Course "${course1.title}" (${course1.code})`);
  }

  let course2 = existingCourses.find((c) => c.code === "LMS-102");
  if (!course2) {
    course2 = await prisma.course.create({
      data: {
        companyId: company.id,
        title: "Digital Marketing & Growth Analytics",
        code: "LMS-102",
        description: "Acquire and retain customers using data-driven funnels and content systems.",
        price: 3500,
        status: "PUBLISHED",
        courseType: "ONLINE_COURSE",
        isPublicStorefront: true,
        rating: 4.8,
        modules: {
          create: [
            {
              companyId: company.id,
              title: "Module 1: Acquisition Funnels",
              order: 1,
              isPublished: true,
              lessons: {
                create: [
                  {
                    title: "Lesson 1.1: Landing Page Conversion Architecture",
                    duration: 15,
                    order: 1,
                    isFreePreview: true,
                    isPublished: true,
                  },
                ],
              },
            },
          ],
        },
      },
      include: { modules: { include: { lessons: true } } },
    });
    console.log(`[CREATED] Course "${course2.title}" (${course2.code})`);
  }

  const course3 = existingCourses.find((c) => c.code === "LMS-103");
  if (!course3) {
    await prisma.course.create({
      data: {
        companyId: company.id,
        title: "AI Automation Bootcamp (Draft)",
        code: "LMS-103",
        description: "Upcoming cohort on workflow automation.",
        price: 6500,
        status: "DRAFT",
        courseType: "ONLINE_COURSE",
        isPublicStorefront: false,
      },
    });
    console.log(`[CREATED] Draft Course "AI Automation Bootcamp (Draft)" (LMS-103)`);
  }

  // Enroll learner1 (completed LMS-101) & learner2 (in-progress LMS-101)
  const course1Lessons = course1.modules.flatMap((m) => m.lessons);

  let enr1 = await prisma.courseEnrollment.findFirst({
    where: { companyId: company.id, courseId: course1.id, userId: learner1.id },
  });
  if (!enr1) {
    enr1 = await prisma.courseEnrollment.create({
      data: {
        companyId: company.id,
        courseId: course1.id,
        userId: learner1.id,
        progress: 100,
        lessonsCompleted: course1Lessons.length,
        status: "COMPLETED",
      },
    });
    for (const lesson of course1Lessons) {
      const existingProg = await prisma.userProgress.findFirst({
        where: { userId: learner1.id, lessonId: lesson.id },
      });
      if (existingProg) {
        await prisma.userProgress.update({
          where: { id: existingProg.id },
          data: { progressPercentage: 100, lastAccessed: new Date(), companyId: company.id },
        });
      } else {
        await prisma.userProgress.create({
          data: { userId: learner1.id, lessonId: lesson.id, progressPercentage: 100, companyId: company.id },
        });
      }
    }
    console.log(`[ENROLLED] ${learner1.name} -> ${course1.code} (100% COMPLETED)`);
  }

  const existingCert = await prisma.courseCertificate.findFirst({
    where: { companyId: company.id, courseId: course1.id, userId: learner1.id, revokedAt: null },
  });
  if (!existingCert) {
    const cert = await prisma.courseCertificate.create({
      data: {
        certificateNo: `CERT-APEX-${Date.now().toString().slice(-6)}`,
        companyId: company.id,
        courseId: course1.id,
        enrollmentId: enr1.id,
        userId: learner1.id,
        recipientName: learner1.name || "Amina Wanjiku",
        courseTitle: course1.title,
        metadata: { verifiedCompletion: true, seeded: true },
      },
    });
    console.log(`[CERTIFIED] Issued ${cert.certificateNo} to ${learner1.name}`);
  }

  const enr2 = await prisma.courseEnrollment.findFirst({
    where: { companyId: company.id, courseId: course1.id, userId: learner2.id },
  });
  if (!enr2 && course1Lessons[0]) {
    await prisma.courseEnrollment.create({
      data: {
        companyId: company.id,
        courseId: course1.id,
        userId: learner2.id,
        progress: 33,
        lessonsCompleted: 1,
        status: "ENROLLED",
      },
    });
    const existingProg2 = await prisma.userProgress.findFirst({
      where: { userId: learner2.id, lessonId: course1Lessons[0].id },
    });
    if (!existingProg2) {
      await prisma.userProgress.create({
        data: { userId: learner2.id, lessonId: course1Lessons[0].id, progressPercentage: 100, companyId: company.id },
      });
    }
    console.log(`[ENROLLED] ${learner2.name} -> ${course1.code} (33% IN PROGRESS)`);
  }

  console.log("\n=== SEED COMPLETE ===");
  console.log(`Tenant Name: ${company.name}`);
  console.log(`Tenant Slug: ${company.slug}`);
  console.log(`Company ID:  ${company.id}`);
  console.log(`Admin URL:   /admin/${company.slug}`);
  console.log(`Builder URL: /admin/${company.slug}/course-builder`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
