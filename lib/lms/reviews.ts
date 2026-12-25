/** lib/lms/reviews.ts: reviews by enrolled learners, one each per course. Kept as LMS tasks, as they always were. */
import prisma from "@/server/db/prismadb";

export interface CourseReview { id: string; courseId: string; rating: number; comment: string; reviewerName: string; createdAt: Date; userId: string | null }

/** Newest first, with only the latest one from each learner. */
export async function courseReviews(companyId: string, courseId?: string): Promise<CourseReview[]> {
  const rows = await prisma.aIAgentTask.findMany({
    where: { companyId, taskType: "LMS_COURSE_REVIEW" }, orderBy: { createdAt: "desc" }, take: 5000,
    select: { id: true, userId: true, output: true, createdAt: true },
  });
  const seen = new Set<string>();
  return rows.flatMap((row) => {
    const o = (row.output || {}) as any;
    if (!o.courseId || (courseId && o.courseId !== courseId) || !Number(o.rating)) return [];
    const who = `${o.courseId}:${row.userId || row.id}`;
    if (seen.has(who)) return [];
    seen.add(who);
    return [{ id: row.id, courseId: o.courseId, rating: Number(o.rating), comment: String(o.comment || ""), reviewerName: String(o.reviewerName || "Learner"), createdAt: row.createdAt, userId: row.userId }];
  });
}

/** Writes the average of real reviews on the course. */
export async function refreshCourseRating(companyId: string, courseId: string) {
  const reviews = await courseReviews(companyId, courseId);
  const rating = reviews.length ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(2)) : null;
  await prisma.course.update({ where: { id: courseId }, data: { rating } });
  return rating;
}
