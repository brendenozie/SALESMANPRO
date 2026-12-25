/** lib/lms/learnerPortal.ts: what a learner sees in their account on the academy's website. */
import prisma from "@/server/db/prismadb";
import { ACTIVE_ENROLMENT } from "./access";
import { getOnlineLearnerDashboardData } from "./lmsService";

export interface LearnerSession { id: string; title: string; courseId: string | null; courseTitle: string | null; scheduledAt: string; meetingUrl: string; hostName: string }

/** Coming sessions of the learner's own courses, and those open to every learner. Kept for three hours after they start. */
export async function learnerSessions(companyId: string, userId: string): Promise<LearnerSession[]> {
  const mine = await prisma.courseEnrollment.findMany({ where: { companyId, userId, status: { in: [...ACTIVE_ENROLMENT] } }, select: { courseId: true, course: { select: { title: true } } } });
  if (mine.length === 0) return [];
  const titles = new Map(mine.map((e) => [e.courseId, e.course.title]));
  const rows = await prisma.aIAgentTask.findMany({ where: { companyId, taskType: "LMS_LIVE_SESSION" }, orderBy: { createdAt: "desc" }, take: 300, select: { id: true, title: true, output: true } });
  return rows
    .map((r) => ({ id: r.id, title: r.title, ...((r.output || {}) as any) }))
    .filter((s) => (!s.courseId || titles.has(s.courseId)) && new Date(s.scheduledAt).getTime() > Date.now() - 3 * 3600_000)
    .map((s) => ({ id: s.id, title: String(s.title || "Live session"), courseId: s.courseId || null, courseTitle: s.courseId ? titles.get(s.courseId) || null : null, scheduledAt: new Date(s.scheduledAt).toISOString(), meetingUrl: String(s.meetingUrl || ""), hostName: String(s.hostName || "Instructor") }))
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
}

export async function getLearnerHome(companyId: string, userId: string) {
  const [home, sessions, work, paths, user] = await Promise.all([
    getOnlineLearnerDashboardData(companyId, userId),
    learnerSessions(companyId, userId),
    prisma.assignmentSubmission.findMany({
      where: { companyId, student: { is: { userId } } }, orderBy: { submittedAt: "desc" }, take: 50,
      select: { id: true, grade: true, comments: true, submittedAt: true, gradedAt: true, courseId: true, assignment: { select: { title: true, maxGrade: true } } },
    }),
    prisma.aIAgentTask.findMany({ where: { companyId, taskType: "LMS_LEARNING_PATH" }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, title: true, output: true } }),
    prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, phone: true } }),
  ]);
  return {
    ...home,
    sessions,
    paths: paths.map((p) => ({ id: p.id, title: p.title, description: String((p.output as any)?.description || ""), courseIds: ((p.output as any)?.courseIds || []) as string[] })),
    marks: work.map((w) => ({ id: w.id, title: w.assignment.title, courseId: w.courseId, grade: w.grade, maxGrade: w.assignment.maxGrade || 100, feedback: w.comments || "", submittedAt: w.submittedAt.toISOString(), graded: w.gradedAt != null })),
    purchases: await learnerPurchases(companyId, userId, user?.email),
    person: { name: user?.name || "", email: user?.email || "", phone: user?.phone || "" },
  };
}

/** An M-Pesa prompt replaces the order's tracking number, so course orders are known by the course noted on them.
 * The checkout notes the buyer's account on the order, so another person's order with the same email is not shown. */
async function learnerPurchases(companyId: string, userId: string, email?: string | null) {
  if (!email) return [];
  const orders = await prisma.customerOrder.findMany({
    where: { companyId, email }, orderBy: { createdAt: "desc" }, take: 100,
    select: { id: true, trackingNumber: true, transactionId: true, totalFinalPrice: true, paymentStatus: true, paymentOption: true, createdAt: true, channelMetadata: true },
  });
  return orders
    .filter((o) => (o.channelMetadata as any)?.userId === userId && (o.channelMetadata as any)?.courseId)
    .map((o) => ({ id: o.id, reference: o.transactionId || `Order ${o.id.slice(-6).toUpperCase()}`, course: String((o.channelMetadata as any)?.courseTitle || "Course"), courseId: String((o.channelMetadata as any)?.courseId || ""), amount: Number(o.totalFinalPrice || 0), status: String(o.paymentStatus), method: o.paymentOption || "", createdAt: o.createdAt?.toISOString() || "" }));
}
