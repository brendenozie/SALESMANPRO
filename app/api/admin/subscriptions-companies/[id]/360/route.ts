import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export const GET = withApiHandler(
  async (_request, context) => {
    const { id } = await (context.params instanceof Promise
      ? context.params
      : Promise.resolve(context.params));

    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid subscription ID format", 400);
    }

    const role = String(context.user?.role || "").toUpperCase();
    const isSuperAdmin = role === "SUPER_ADMIN";

    const subscription = await prisma.subscriptionCompany.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, role: true, status: true, lastLogin: true } },
        company: { select: { id: true, name: true, slug: true, currency: true } },
        plan: true,
        payments: { orderBy: { createdAt: "desc" }, take: 25 },
      },
    });

    if (!subscription) {
      return formatResponse(false, null, "Subscription not found", 404);
    }

    if (
      !isSuperAdmin &&
      subscription.companyId !== context.companyId &&
      subscription.plan?.companyId !== context.companyId
    ) {
      return formatResponse(false, null, "Forbidden: Subscription belongs to another tenant", 403);
    }

    const ownerCompanyId = subscription.plan?.companyId || subscription.companyId;

    const [availablePlans, invoices, supportTickets] = await Promise.all([
      prisma.plan
        .findMany({
          where: { companyId: ownerCompanyId, status: "ACTIVE" },
          orderBy: { priceMonthly: "asc" },
          select: { id: true, name: true, priceMonthly: true, priceAnnually: true, currency: true },
        })
        .catch(() => []),
      prisma.invoice
        .findMany({
          where: {
            companyId: ownerCompanyId,
            ...(subscription.user?.email ? { customerEmail: subscription.user.email } : {}),
          },
          orderBy: { issueDate: "desc" },
          take: 10,
          select: {
            id: true,
            invoiceNumber: true,
            amount: true,
            amountDue: true,
            currency: true,
            status: true,
            dueDate: true,
            issueDate: true,
          },
        })
        .catch(() => []),
      prisma.supportTicket
        .findMany({
          where: {
            companyId: ownerCompanyId,
            ...(subscription.userId ? { userId: subscription.userId } : {}),
          },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            subject: true,
            status: true,
            priority: true,
            createdAt: true,
          },
        })
        .catch(() => []),
    ]);

    const meta = (subscription.meta as Record<string, any>) || {};
    const licenses = Array.isArray(meta.licenses) ? meta.licenses : [];
    const dunningHistory = Array.isArray(meta.dunningHistory) ? meta.dunningHistory : [];

    return formatResponse(
      true,
      {
        subscription: {
          id: subscription.id,
          status: subscription.status,
          billingCycle: subscription.billingCycle,
          amountPaid: subscription.amountPaid || 0,
          currency: subscription.currency || subscription.company?.currency || "KES",
          startedAt: subscription.startedAt.toISOString(),
          renewalDate: subscription.renewalDate?.toISOString() || null,
          trialEndsAt: subscription.trialEndsAt?.toISOString() || null,
          gracePeriodEndsAt: subscription.gracePeriodEndsAt?.toISOString() || null,
          cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
          gateway: subscription.gateway || "MANUAL",
          user: subscription.user,
          company: subscription.company,
          plan: subscription.plan,
        },
        availablePlans,
        payments: subscription.payments.map((p) => ({
          id: p.id,
          amount: p.amount,
          currency: p.currency,
          status: p.status,
          type: p.type,
          gateway: p.gateway,
          gatewayMessage: p.gatewayMessage,
          paidAt: p.paidAt?.toISOString() || null,
          createdAt: p.createdAt.toISOString(),
        })),
        invoices: invoices.map((inv) => ({
          ...inv,
          dueDate: inv.dueDate.toISOString(),
          issueDate: inv.issueDate.toISOString(),
        })),
        supportTickets: supportTickets.map((t: any) => ({
          id: t.id,
          subject: t.subject,
          status: t.status,
          priority: t.priority,
          createdAt: t.createdAt?.toISOString() || null,
        })),
        licenses,
        dunningHistory,
      },
      "Subscriber 360 profile loaded",
      200,
    );
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN", "ADMIN", "FINANCE", "FINANCE_OFFICER", "STAFF"],
  },
);
