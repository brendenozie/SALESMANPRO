import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { restaurantApi } from "@/lib/restaurant/api";
import { normalizeOrderPolicies, readOpeningHours } from "@/lib/restaurant/orderPolicies";
import { cacheDel } from "@/lib/cache";

export const dynamic = "force-dynamic";
const SELECT = { restaurantOrderPolicies: true, openingHours: true } as const;

export const GET = restaurantApi(["restaurant.view", "restaurant.manage", "settings.store", "settings.company"], async (_req, context) => {
  const company = await prisma.company.findUnique({ where: { id: context.companyId! }, select: SELECT });
  return formatResponse(true, { ...normalizeOrderPolicies(company?.restaurantOrderPolicies), hasOpeningHours: Boolean(readOpeningHours(company?.openingHours)) }, "Ordering rules", 200);
});

export const PATCH = restaurantApi(["settings.store", "settings.company", "orders.cancel"], async (req, context) => {
  const parsed = await parseJsonBody(req, z.object({}).passthrough());
  if (!parsed.success) return parsed.response;
  const { companyId: _tenant, ...changes } = parsed.data as any;
  const company = await prisma.company.findUnique({ where: { id: context.companyId! }, select: SELECT });
  const saved = normalizeOrderPolicies({ ...normalizeOrderPolicies(company?.restaurantOrderPolicies), ...changes });
  await prisma.company.update({ where: { id: context.companyId! }, data: { restaurantOrderPolicies: saved as any } });
  await cacheDel(`tenant:${context.companyId}:*`).catch(() => null);
  return formatResponse(true, { ...saved, hasOpeningHours: Boolean(readOpeningHours(company?.openingHours)) }, "Ordering rules saved", 200);
});
