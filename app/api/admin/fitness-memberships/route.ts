import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import prisma from "@/server/db/prismadb";
import { createConsumerMembership } from "@/server/services/fitnessService";
import { FITNESS_DESK, fitnessAbilities } from "@/lib/fitness/access";
import { actorOf, answer, personSearch } from "@/lib/fitness/http";
import { membershipMoney, recordStaffPayment } from "@/lib/fitness/payments";
import { currentWhere, FitnessError, membershipLabel, pastWhere } from "@/lib/fitness/rules";

const ID = z.string().regex(/^[0-9a-f]{24}$/i);
const schema = z.object({
  consumerId: ID,
  planId: ID,
  startDate: z.string().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  autoRenew: z.boolean().optional(),
  complimentary: z.boolean().optional(),
  payment: z.object({ amount: z.coerce.number().positive(), method: z.string().min(2).max(40), reference: z.string().max(80).optional().nullable() }).optional().nullable(),
});
const MEMBER = { id: true, loginCode: true, user: { select: { id: true, name: true, email: true, phone: true, image: true } } } as const;

export const GET = withApiHandler(
  async (request, context) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const consumerId = searchParams.get("consumerId");
    const q = searchParams.get("q")?.trim();
    const memberships = await prisma.fitnessMembership.findMany({
      take: 500,
      where: {
        companyId,
        ...(status === "ACTIVE" ? currentWhere() : status === "EXPIRED" ? { OR: [{ status: "EXPIRED" }, pastWhere()] } : status ? { status: status as any } : {}),
        ...(consumerId ? { consumerId } : {}),
        ...(q ? { consumer: { is: personSearch(q) } } : {}),
      },
      include: { plan: true, consumer: { select: MEMBER } },
      orderBy: { createdAt: "desc" },
    });
    const data = memberships.map(({ customerUpdates, ...m }) => ({ ...m, status: membershipLabel(m) === "EXPIRED" ? "EXPIRED" : m.status, money: membershipMoney(m) }));
    return formatResponse(true, data, "Memberships fetched successfully", 200, { abilities: fitnessAbilities(context.authContext) } as any);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", ...FITNESS_DESK, "finance.transactions", "finance.view"] }
);

/** Sold or given at the desk. What was paid is recorded with it; the rest stays owed. */
export const POST = withApiHandler(
  (request, context) =>
    answer(async () => {
      const parsed = await parseJsonBody(request, schema);
      if (!parsed.success) return parsed.response;
      const body = parsed.data;
      const can = fitnessAbilities(context.authContext);
      if (body.complimentary && !can.manage) throw new FitnessError("Only a manager can give a membership away.", 403);
      if (body.payment && !can.takePayment) throw new FitnessError("You may not record payments.", 403);
      const actor = actorOf(context);
      const membership = await createConsumerMembership(context.companyId!, {
        consumerId: body.consumerId, planId: body.planId, startDate: body.startDate || undefined, notes: body.notes || undefined, autoRenew: body.autoRenew, complimentary: body.complimentary, actor,
      });
      let message = "Membership assigned successfully";
      if (body.payment && !body.complimentary) {
        await recordStaffPayment({ companyId: context.companyId!, kind: "membership", id: membership.id, ...body.payment, actor }).catch((err) => {
          if (!(err instanceof FitnessError)) throw err;
          message = `The membership is active, but the payment was not recorded: ${err.message}`;
        });
      }
      const saved = await prisma.fitnessMembership.findUniqueOrThrow({ where: { id: membership.id }, include: { plan: true, consumer: { select: MEMBER } } });
      return formatResponse(true, { ...saved, money: membershipMoney(saved) }, message, 201);
    }, "[FITNESS_MEMBERSHIP_CREATE]"),
  { requireAuth: true, requireTenant: true, requiredPermissions: FITNESS_DESK }
);
