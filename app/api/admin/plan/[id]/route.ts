import { cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { PlanStatus } from "@prisma/client";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const updatePlanSchema = z.object({
  name: z.string().trim().min(1).optional(),
  description: z.string().trim().optional().nullable(),
  priceMonthly: z.coerce.number().min(0).optional(),
  priceAnnually: z.coerce.number().min(0).optional(),
  features: z.any().optional(),
  isPopular: z.boolean().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
  currency: z.string().trim().optional(),
  siteTypePrices: z.any().optional(),
});

const putHandler = async (request: Request, context: any) => {
  const { id } = await (context.params instanceof Promise
    ? context.params
    : Promise.resolve(context.params));
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const parsedBody = await parseJsonBody(request, updatePlanSchema);
  if (!parsedBody.success) return parsedBody.response;

  const existing = await prisma.plan.findUnique({ where: { id } });
  if (!existing) {
    return formatResponse(false, null, "Plan not found", 404);
  }

  const role = String(context.user?.role || "").toUpperCase();
  if (role !== "SUPER_ADMIN" && existing.companyId !== context.companyId) {
    return formatResponse(false, null, "Forbidden: Plan belongs to another company", 403);
  }

  const data = parsedBody.data;
  const updatedPlan = await prisma.plan.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.priceMonthly !== undefined && { priceMonthly: data.priceMonthly }),
      ...(data.priceAnnually !== undefined && { priceAnnually: data.priceAnnually }),
      ...(data.features !== undefined && { features: data.features }),
      ...(data.isPopular !== undefined && { isPopular: data.isPopular }),
      ...(data.status !== undefined && { status: data.status as PlanStatus }),
      ...(data.currency !== undefined && { currency: data.currency }),
      ...(data.siteTypePrices !== undefined && { siteTypePrices: data.siteTypePrices }),
    },
  });

  try {
    await cacheDel(`tenant:${existing.companyId}:plan:*`);
    await cacheDel(`admin:plan:*`);
  } catch {}

  return NextResponse.json(updatedPlan, { status: 200 });
};

const deleteHandler = async (_request: Request, context: any) => {
  const { id } = await (context.params instanceof Promise
    ? context.params
    : Promise.resolve(context.params));
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const existing = await prisma.plan.findUnique({ where: { id } });
  if (!existing) {
    return formatResponse(false, null, "Plan not found", 404);
  }

  const role = String(context.user?.role || "").toUpperCase();
  if (role !== "SUPER_ADMIN" && existing.companyId !== context.companyId) {
    return formatResponse(false, null, "Forbidden: Plan belongs to another company", 403);
  }

  const [legacyCount, companySubCount] = await Promise.all([
    prisma.subscription.count({
      where: { planId: id, status: { in: ["ACTIVE", "TRIALING"] } },
    }),
    prisma.subscriptionCompany.count({
      where: { planId: id, status: { in: ["ACTIVE", "TRIALING", "PAST_DUE"] } },
    }),
  ]);

  if (legacyCount + companySubCount > 0) {
    return NextResponse.json(
      { message: "Cannot delete plan with active or trialing subscriptions." },
      { status: 409 },
    );
  }

  await prisma.plan.delete({ where: { id } });

  try {
    await cacheDel(`tenant:${existing.companyId}:plan:*`);
    await cacheDel(`admin:plan:*`);
  } catch {}

  return NextResponse.json(
    { message: `Plan with id ${id} deleted successfully.` },
    { status: 200 },
  );
};

export const PUT = withApiHandler(putHandler, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["SUPER_ADMIN", "ADMIN"],
});

export const DELETE = withApiHandler(deleteHandler, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["SUPER_ADMIN", "ADMIN"],
});
