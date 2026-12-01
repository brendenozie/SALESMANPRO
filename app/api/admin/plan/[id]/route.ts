import { cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { PlanStatus } from "@prisma/client";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

const putHandler = async (request: Request, context: any) => {
  const parsedBody = await parseJsonBody(request, portalPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const { id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const {
    name,
    description,
    priceMonthly,
    priceAnnually,
    features,
    isPopular,
    status,
    siteTypePrices,
  } = parsedBody.data as any;

  const updatedPlan = await prisma.plan.update({
    where: { id },
    data: {
      name,
      description,
      priceMonthly,
      priceAnnually,
      features,
      isPopular,
      status: status as PlanStatus,
      siteTypePrices: siteTypePrices ?? {},
    },
  });

  try {
    await cacheDel(`tenant:${id}:plans:*`);
    await cacheDel(`admin:plans:*`);
  } catch {}

  return NextResponse.json(updatedPlan, { status: 200 });
};

const deleteHandler = async (_request: Request, context: any) => {
  const { id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const subscriptions = await prisma.subscription.findMany({
    where: {
      planId: id,
      status: "ACTIVE",
    },
    take: 50,
  });

  if (subscriptions.length > 0) {
    return NextResponse.json(
      { message: "Cannot delete plan with active subscriptions." },
      { status: 409 },
    );
  }

  await prisma.plan.delete({ where: { id } });

  return NextResponse.json(
    { message: `Plan with id ${id} deleted successfully.` },
    { status: 200 },
  );
};

export const PUT = withApiHandler(putHandler, {
  requireAuth: true,
  allowedRoles: ["SUPER_ADMIN"],
});
export const DELETE = withApiHandler(deleteHandler, {
  requireAuth: true,
  allowedRoles: ["SUPER_ADMIN"],
});
