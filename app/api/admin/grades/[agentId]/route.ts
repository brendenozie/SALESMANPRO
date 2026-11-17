import { cacheDel } from "@/lib/cache";
import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { Prisma } from "@prisma/client";

  const updateAgentSchema = z.object({
    name: z.string().trim().min(1).optional(),
    email: z.string().trim().email().optional(),
    phoneNumber: z.string().trim().optional(),
  });

        export const PUT = withApiHandler(
          async (request: NextRequest, context, routeContext: { params: Promise<{ agentId: string }> }) => {
            const { agentId } = await routeContext.params;
            if (!agentId || !isValidObjectId(agentId)) {
              return formatResponse(false, null, "Valid Agent ID is required", 400);
            }

              const parsed = await parseJsonBody(request, updateAgentSchema);
              if ("error" in parsed) {
                return parsed.error;
              }

  const { name, email, phoneNumber } = parsed.data;
  const companyId = context.companyId!;

  try {
    const existing = await prisma.salesAgent.findFirst({
      where: { id: agentId, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Agent not found", 404);
    }

    const updatedAgent = await prisma.salesAgent.update({
      where: { id: agentId },
      data: {
        phoneNumber,
        user: {
          update: {
            ...(name && { name }),
            ...(email && { email }),
          },
        },
      },
      select: {
        id: true,
        phoneNumber: true,
        companyId: true,
        user: { select: { name: true, email: true } },
      },
    });

    try {
      await cacheDel(`tenant:${updatedAgent.companyId}:agents:*`);
      await cacheDel(`admin:agents:*`);
    } catch (e) { }

    return formatResponse(true, updatedAgent, "Updated", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Agent not found", 404);
    }
    return formatResponse(false, null, "Failed to update agent", 500);
  }
},
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

export const DELETE = withApiHandler(
  async (_request: NextRequest, context, routeContext: { params: Promise<{ agentId: string }> }) => {
    const { agentId } = await routeContext.params;
    if (!agentId || !isValidObjectId(agentId)) {
      return formatResponse(false, null, "Valid Agent ID is required", 400);
    }

    const companyId = context.companyId!;

    try {
      const existing = await prisma.salesAgent.findFirst({
        where: { id: agentId, companyId },
        select: { id: true, userId: true, companyId: true },
      });
      if (!existing) {
        return formatResponse(false, null, "Agent not found", 404);
      }

      await prisma.salesAgent.delete({ where: { id: agentId } });
      if (existing.userId) {
        await prisma.user.delete({ where: { id: existing.userId } });
      }

      try {
        await cacheDel(`tenant:${existing.companyId}:agents:*`);
        await cacheDel(`admin:agents:*`);
      } catch (e) { }
      return formatResponse(true, { deletedId: agentId }, "Deleted", 200);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        return formatResponse(false, null, "Agent not found", 404);
      }
      return formatResponse(false, null, "Failed to delete agent", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
