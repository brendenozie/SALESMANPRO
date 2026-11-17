import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const createAssignmentSchema = z.object({
  routeId: objectIdSchema,
  userId: objectIdSchema,
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

const getAssignments = async (request: Request, context: { companyId?: string }) => {
  const { searchParams } = new URL(request.url);
  const routeId = searchParams.get("routeId");
  const companyId = context.companyId;

  if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

  const assignments = await prisma.transportAssignment.findMany({
    where: {
      ...(routeId && { routeId }),
      route: { companyId },
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
          role: true,
        },
      },
      route: {
        select: { name: true, startPoint: true, endPoint: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return formatResponse(true, assignments, "Assignments retrieved", 200);
};

const postAssignment = async (request: Request, context: { companyId?: string }) => {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

  const parsed = await parseJsonBody(request, createAssignmentSchema);
  if (!parsed.success) return parsed.response;

  const { routeId, userId, startDate, endDate } = parsed.data;

  const route = await prisma.transportRoute.findFirst({
    where: { id: routeId, companyId },
    select: { id: true },
  });
  if (!route) {
    return formatResponse(false, null, "Route not found in this company", 404);
  }

  const existing = await prisma.transportAssignment.findFirst({
    where: { userId, routeId, endDate: null },
    select: { id: true },
  });

  if (existing) {
    return formatResponse(false, null, "User is already active on this route", 409);
  }

  const assignment = await prisma.transportAssignment.create({
    data: {
      routeId,
      userId,
      startDate: startDate ? new Date(startDate) : new Date(),
      endDate: endDate ? new Date(endDate) : null,
    },
    include: {
      user: { select: { name: true } },
      route: { select: { name: true } },
    },
  });

  try {
    await cacheDel(`admin:assignments:${routeId}:*`);
  } catch (e) {}
  return formatResponse(true, assignment, "User assigned to route", 201);
};

export const GET = withApiHandler(getAssignments, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
});
export const POST = withApiHandler(postAssignment, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
});
