import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { dispatchPropertyNotification } from "@/lib/properties/notifications";
import { propertyPageUrl } from "@/lib/properties/links";

async function sendPaymentLink(_req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const feeId = context.params?.id;
  if (!isValidObjectId(feeId)) {
    return formatResponse(false, null, "Invalid fee ID", 400);
  }

  const [fee, company] = await Promise.all([
    prisma.hostelFee.findFirst({
      where: { id: feeId, companyId },
      include: {
        room: { select: { roomNumber: true } },
        hostelMember: {
          include: {
            consumer: { include: { user: { select: { name: true, email: true, phone: true } } } },
            student: { select: { firstName: true, lastName: true, phone: true, user: { select: { email: true } } } },
            educator: { select: { phone: true, user: { select: { name: true, email: true } } } },
          },
        },
      },
    }),
    prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, slug: true, name: true, currency: true, category: true, variant: true, domain: true },
    }),
  ]);

  if (!fee) return formatResponse(false, null, "Rent invoice not found", 404);
  if (fee.status === "PAID") {
    return formatResponse(false, null, "This invoice is already fully paid", 400);
  }

  const balance = Math.max(0, (fee.totalAmount || 0) - (fee.amountPaid || 0));
  const currency = company?.currency || "KES";
  const paymentLink = propertyPageUrl(company || { id: companyId }, `checkout?feeId=${encodeURIComponent(fee.id)}`);

  const member = fee.hostelMember;
  const tenantName = member?.student
    ? `${member.student.firstName} ${member.student.lastName}`.trim()
    : member?.consumer?.user?.name || member?.educator?.user?.name || "Tenant";
  const recipientEmail =
    member?.student?.user?.email || member?.consumer?.user?.email || member?.educator?.user?.email || null;
  const recipientPhone = member?.student?.phone || member?.consumer?.user?.phone || member?.educator?.phone || null;

  let dispatchResult: Awaited<ReturnType<typeof dispatchPropertyNotification>> = { sent: false, channel: null, emailSent: false, smsSent: false, errors: [] };
  if (recipientEmail || recipientPhone) {
    dispatchResult = await dispatchPropertyNotification({
      companyId,
      recipientEmail,
      recipientPhone,
      recipientName: tenantName,
      subject: `Rent Payment Link: ${fee.invoiceNumber}`,
      message: `Hello ${tenantName}, please pay your rent invoice ${fee.invoiceNumber} (Unit ${fee.room?.roomNumber || "N/A"}, Balance: ${currency} ${balance.toLocaleString()}) online via M-Pesa or Card: ${paymentLink}`,
    });
  }

  return formatResponse(
    true,
    {
      paymentLink,
      invoiceNumber: fee.invoiceNumber,
      balance,
      currency,
      tenantName,
      ...dispatchResult,
    },
    dispatchResult.sent
      ? "Payment link sent to the tenant"
      : recipientEmail || recipientPhone
        ? "The message could not be delivered. Copy the link and send it yourself"
        : "No email or phone is on file for this tenant. Copy the link and send it yourself",
    200
  );
}

export const POST = withApiHandler(sendPaymentLink, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.manage", "finance.transactions"],
});
