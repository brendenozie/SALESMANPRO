/** lib/lms/enrolmentList.ts: the enrolment table, for the page and the API alike, so both show the same rows. */
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import type { AuthorizationContext } from "@/lib/rbac";
import { courseScope } from "./access";

export async function listEnrolments(companyId: string, auth: AuthorizationContext | null | undefined, filter: Prisma.CourseEnrollmentWhereInput = {}) {
  const enrollments = await prisma.courseEnrollment.findMany({
    where: { AND: [{ course: { is: { AND: [{ companyId }, await courseScope(auth, companyId)] } } }, filter] },
    orderBy: { enrolledAt: "desc" },
    take: 500,
    select: {
      id: true, courseId: true, userId: true, studentId: true, consumerId: true, orderId: true, progress: true, lessonsCompleted: true, status: true, enrolledAt: true,
      course: { select: { title: true, code: true, price: true } },
      student: { select: { firstName: true, lastName: true, contactEmail: true, user: { select: { id: true, name: true, email: true } } } },
    },
  });
  const ids = (key: "orderId" | "userId" | "consumerId") => Array.from(new Set(enrollments.map((e) => e[key]).filter((id): id is string => Boolean(id))));
  const [orders, users, consumers] = await Promise.all([
    prisma.customerOrder.findMany({ where: { companyId, id: { in: ids("orderId") } }, select: { id: true, paymentStatus: true, items: { select: { productId: true, totalPrice: true } }, totalFinalPrice: true, totalPrice: true } }),
    prisma.user.findMany({ where: { id: { in: ids("userId") } }, select: { id: true, name: true, email: true } }),
    prisma.consumer.findMany({ where: { id: { in: ids("consumerId") } }, select: { id: true, user: { select: { id: true, name: true, email: true } } } }),
  ]);
  const orderById = new Map(orders.map((o) => [o.id, o]));
  const userById = new Map(users.map((u) => [u.id, u]));
  const userByConsumer = new Map(consumers.map((c) => [c.id, c.user]));
  return enrollments.map((e) => {
    const person = (e.userId && userById.get(e.userId)) || e.student?.user || (e.consumerId && userByConsumer.get(e.consumerId)) || null;
    const order = e.orderId ? orderById.get(e.orderId) : null;
    // An order for several courses shows each course's part of it.
    const line = order?.items.find((i) => i.productId === e.courseId)?.totalPrice;
    return {
      id: e.id,
      courseId: e.courseId,
      courseTitle: e.course?.title || "Course",
      courseCode: e.course?.code || "",
      coursePrice: Number(e.course?.price || 0),
      userId: person?.id || null,
      learnerName: person?.name || `${e.student?.firstName || ""} ${e.student?.lastName || ""}`.trim() || "Online Learner",
      learnerEmail: person?.email || e.student?.contactEmail || "",
      progress: Number(e.progress || 0),
      lessonsCompleted: Number(e.lessonsCompleted || 0),
      status: String(e.status),
      enrolledAt: e.enrolledAt.toISOString(),
      orderId: e.orderId || null,
      paymentStatus: order ? String(order.paymentStatus) : Number(e.course?.price || 0) === 0 ? "FREE" : "MANUAL",
      orderAmount: order ? Number(line ?? order.totalFinalPrice ?? order.totalPrice ?? 0) : 0,
    };
  });
}
