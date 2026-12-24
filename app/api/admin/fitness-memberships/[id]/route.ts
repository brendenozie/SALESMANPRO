import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import prisma from "@/server/db/prismadb";
import { renewMembership, updateMembershipStatus } from "@/server/services/fitnessService";
import { FITNESS_DESK, fitnessAbilities } from "@/lib/fitness/access";
import { actorOf, answer } from "@/lib/fitness/http";
import { membershipMoney } from "@/lib/fitness/payments";
import { FitnessError } from "@/lib/fitness/rules";

const schema = z.object({
  action: z.enum(["RENEW"]).optional(),
  status: z.enum(["ACTIVE", "SUSPENDED", "CANCELLED", "EXPIRED"]).optional(),
  endDate: z.string().optional().nullable(),
  notes: z.string().max(1000).optional(),
  reason: z.string().max(300).optional(),
  autoRenew: z.boolean().optional(),
  complimentary: z.boolean().optional(),
});
const include = { plan: true, consumer: { select: { id: true, loginCode: true, user: { select: { id: true, name: true, email: true, phone: true } } } } } as const;

export const GET = withApiHandler(
  async (_request, context) => {
    const { id } = context.params;
    if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid ID format", 400);
    const membership = await prisma.fitnessMembership.findFirst({ where: { id, companyId: context.companyId! }, include: { ...include, checkIns: { orderBy: { checkInTime: "desc" }, take: 10 } } });
    if (!membership) return formatResponse(false, null, "Membership not found", 404);
    return formatResponse(true, { ...membership, money: membershipMoney(membership) }, "Membership retrieved", 200, { abilities: fitnessAbilities(context.authContext) } as any);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", ...FITNESS_DESK, "finance.transactions", "finance.view"] }
);

export const PUT = withApiHandler(
  (request, context) =>
    answer(async () => {
      const { id } = context.params;
      if (!isValidObjectId(id)) throw new FitnessError("Invalid ID format");
      const parsed = await parseJsonBody(request, schema);
      if (!parsed.success) return parsed.response;
      const { action, endDate, complimentary, ...change } = parsed.data;
      const can = fitnessAbilities(context.authContext);
      if ((endDate || complimentary) && !can.manage) throw new FitnessError("Only a manager can change the end date or waive a payment.", 403);
      const actor = actorOf(context);
      const updated = action === "RENEW" ? await renewMembership(context.companyId!, id, actor, { complimentary }) : await updateMembershipStatus(context.companyId!, id, { ...change, endDate: endDate || undefined, actor });
      return formatResponse(true, { ...updated, money: membershipMoney(updated) }, action === "RENEW" ? "Membership renewed" : "Membership updated successfully", 200);
    }, "[FITNESS_MEMBERSHIP_UPDATE]"),
  { requireAuth: true, requireTenant: true, requiredPermissions: FITNESS_DESK }
);

export const DELETE = withApiHandler(
  (_request, context) =>
    answer(async () => {
      if (!isValidObjectId(context.params.id)) throw new FitnessError("Invalid ID format");
      const updated = await updateMembershipStatus(context.companyId!, context.params.id, { status: "CANCELLED", actor: actorOf(context) });
      return formatResponse(true, updated, "Membership cancelled successfully", 200);
    }, "[FITNESS_MEMBERSHIP_CANCEL]"),
  { requireAuth: true, requireTenant: true, requiredPermissions: FITNESS_DESK }
);
