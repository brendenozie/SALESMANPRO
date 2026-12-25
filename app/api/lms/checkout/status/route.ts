import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { ACTIVE_ENROLMENT } from "@/lib/lms/access";

/** Where the signed-in learner's own course payment stands. Only our records decide; nothing is changed here. */
export const GET = withApiHandler(async (request: Request, context: any) => {
  const orderId = new URL(request.url).searchParams.get("orderId");
  const order = isValidObjectId(orderId)
    ? await prisma.customerOrder.findUnique({
        where: { id: orderId! },
        select: { id: true, paymentStatus: true, paymentOption: true, trackingNumber: true, transactionReference: true, totalFinalPrice: true, channelMetadata: true },
      })
    : null;
  const meta = order?.channelMetadata as any;
  if (!order || !meta?.courseId || meta.userId !== context.user.id) return formatResponse(false, null, "Payment not found", 404);
  const enrollment = await prisma.courseEnrollment.findFirst({
    where: { userId: context.user.id, courseId: meta.courseId, status: { in: [...ACTIVE_ENROLMENT] } },
    select: { id: true },
  });
  const status = String(order.paymentStatus);
  return formatResponse(true, {
    orderId: order.id,
    courseId: meta.courseId,
    method: order.paymentOption,
    reference: order.trackingNumber,
    checkoutRequestId: order.paymentOption === "mpesa" ? order.transactionReference : null,
    state: enrollment && status === "COMPLETED" ? "PAID" : ["FAILED", "CANCELLED", "REFUNDED"].includes(status) ? status : "WAITING",
    open: Boolean(enrollment),
  }, null, 200);
});
