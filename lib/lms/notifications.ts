/**
 * lib/lms/notifications.ts
 *
 * Tells learners and the academy what happened. Uses the platform's NotificationService, which keeps the in-app copy,
 * sends the email and refuses to send the same key twice. A failed message never undoes the change it reports.
 */
import prisma from "@/server/db/prismadb";
import { resolveStoreBaseUrl } from "@/lib/blog/links";
import { NotificationService } from "@/lib/notifications/notificationService";
import { usesLms } from "./access";

/** Does not wait: publishing also sends the email, and a slow mail server must not hold up someone's lesson. */
const publish = (event: Record<string, any>) => {
  void NotificationService.publishEvent(event as any).catch((err: any) => console.warn("[lmsNotifications]", err?.message || err));
};

/** Pages of the academy's own website, because learners cannot open the admin. */
export async function learnerUrl(companyId: string, path: string) {
  const store = await prisma.company.findUnique({ where: { id: companyId }, select: { slug: true, domain: true } });
  return store ? `${resolveStoreBaseUrl(store)}${path}` : path;
}

export async function notifyLearners(input: { companyId: string; userIds: Array<string | null | undefined>; title: string; message: string; key: string; courseId?: string; path?: string; eventType?: string }) {
  const userIds = Array.from(new Set(input.userIds.filter((id): id is string => Boolean(id))));
  if (userIds.length === 0) return 0;
  const actionUrl = await learnerUrl(input.companyId, input.path || (input.courseId ? `/courses/learn/${input.courseId}` : "/courses/profile"));
  publish({
    eventType: input.eventType || "STORE_ANNOUNCEMENT", severity: "INFO", scope: "STORE", companyId: input.companyId,
    title: input.title, message: input.message.slice(0, 1000), actionUrl, resourceType: "course", resourceId: input.courseId,
    recipientPolicy: { type: "SPECIFIC_USERS", userIds }, channels: ["IN_APP", "EMAIL"], idempotencyKey: input.key,
  });
  return userIds.length;
}

/** Tells the academy's admins, and the instructors of the course when one is named. */
export async function notifyAcademy(input: { companyId: string; courseId?: string; title: string; message: string; key: string; page: string; exceptUserId?: string; admins?: boolean }) {
  const instructors = input.courseId
    ? await prisma.courseEducatorAssignment.findMany({ where: { courseId: input.courseId }, select: { educator: { select: { userId: true } } } })
    : [];
  const base = {
    eventType: "STORE_ANNOUNCEMENT", severity: "INFO", scope: "STORE", companyId: input.companyId, title: input.title, message: input.message.slice(0, 500),
    actionUrl: `/admin/${input.page}`, resourceType: "course", resourceId: input.courseId, channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
  };
  const teaching = instructors.map((i) => i.educator?.userId).filter((id): id is string => Boolean(id) && id !== input.exceptUserId);
  if (input.admins !== false) {
    publish({ ...base, recipientPolicy: { type: "COMPANY_ADMINS", ...(input.exceptUserId ? { excludeUserIds: [input.exceptUserId] } : {}) }, idempotencyKey: `${input.key}:admins` });
  }
  if (teaching.length) publish({ ...base, recipientPolicy: { type: "SPECIFIC_USERS", userIds: teaching }, idempotencyKey: `${input.key}:instructors` });
}

/** Said once per enrolment and reason, whichever path opened the course. Silent for businesses that are not academies. */
export async function announceEnrolment(input: { companyId: string; courseId: string; userId?: string | null; enrollmentId: string; reason?: string }) {
  if (!(await usesLms(input.companyId))) return;
  const [course, learner] = await Promise.all([
    prisma.course.findUnique({ where: { id: input.courseId }, select: { title: true } }),
    input.userId ? prisma.user.findUnique({ where: { id: input.userId }, select: { name: true, email: true } }) : null,
  ]);
  if (!course) return;
  const key = `lms-enrolled:${input.enrollmentId}:${input.reason || "new"}`;
  await notifyLearners({ companyId: input.companyId, userIds: [input.userId], courseId: input.courseId, key, title: `You are enrolled in ${course.title}`, message: `Your access to "${course.title}" is open. Start whenever you like; your progress is saved.` });
  await notifyAcademy({ companyId: input.companyId, courseId: input.courseId, key, page: "enrollments", title: "New enrolment", message: `${learner?.name || learner?.email || "A learner"} enrolled in "${course.title}".` });
}
