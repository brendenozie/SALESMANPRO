import prisma from "@/server/db/prismadb";

export async function runLmsInactivityNudgeJob(options: {
  companyId?: string;
  dryRun?: boolean;
}) {
  const { companyId, dryRun = false } = options;
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 86_400_000);

  const companies = await prisma.company.findMany({
    where: {
      ...(companyId ? { id: companyId } : {}),
      educationModel: { in: ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"] },
    },
    select: { id: true, name: true },
  });

  let scanned = 0;
  let nudged = 0;
  let skippedExisting = 0;

  for (const company of companies) {
    const staleEnrollments = await prisma.courseEnrollment.findMany({
      where: {
        course: { companyId: company.id },
        status: { in: ["ENROLLED", "IN_PROGRESS"] as any },
        progress: { lt: 10 },
        enrolledAt: { lte: sevenDaysAgo },
        userId: { not: null },
      },
      take: 250,
      select: {
        id: true,
        userId: true,
        courseId: true,
        progress: true,
        enrolledAt: true,
        course: { select: { title: true } },
      },
    });

    if (staleEnrollments.length === 0) continue;
    scanned += staleEnrollments.length;

    const candidates = staleEnrollments
      .filter((enr) => Boolean(enr.userId))
      .map((enr) => {
        const tier = enr.enrolledAt <= fourteenDaysAgo ? "14d" : "7d";
        return {
          enr,
          tier,
          idempotencyKey: `lms-nudge:${enr.id}:${tier}`,
        };
      });

    // Single batched lookup per company to avoid N+1 DB queries
    const existingRows = await prisma.notification.findMany({
      where: {
        companyId: company.id,
        idempotencyKey: { in: candidates.map((c) => c.idempotencyKey) },
      },
      select: { idempotencyKey: true },
    });
    const sentKeys = new Set(existingRows.map((r) => r.idempotencyKey).filter(Boolean));

    for (const { enr, tier, idempotencyKey } of candidates) {
      if (sentKeys.has(idempotencyKey)) {
        skippedExisting += 1;
        continue;
      }

      if (!dryRun && enr.userId) {
        await prisma.notification
          .create({
            data: {
              companyId: company.id,
              eventType: "COURSE_INACTIVITY_NUDGE",
              resourceType: "course",
              resourceId: enr.courseId,
              idempotencyKey,
              title: `Keep going in ${enr.course?.title || "your course"}`,
              message:
                tier === "14d"
                  ? `It's been 14+ days since you enrolled in "${enr.course?.title || "your course"}". Complete your next lesson today to stay on track!`
                  : `You're at ${enr.progress}% in "${enr.course?.title || "your course"}". Pick up where you left off!`,
              recipients: {
                create: { userId: enr.userId },
              },
            },
          })
          .catch(() => null);
      }
      nudged += 1;
    }
  }

  return {
    companiesChecked: companies.length,
    scanned,
    nudged,
    skippedExisting,
    dryRun,
  };
}
