import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { Prisma } from "@prisma/client";

interface RouteContext {
  params: Promise<{ agentId: string }> | { agentId: string };
}

const updateAgentSchema = z.object({
  name: z.string().trim().min(1).optional(),
  email: z.string().trim().email().optional(),
  phoneNumber: z.string().trim().optional(),
});

// =====================
// PUT /api/admin/agents/[agentId]
// =====================
    export const PUT = withApiHandler(
      async (request: NextRequest, context, routeContext: RouteContext) => {
        const resolvedParams = await routeContext.params;
        const { agentId } = resolvedParams;

          if (!agentId || !isValidObjectId(agentId)) {
            return formatResponse(
              false,
              null,
              "Valid agent identifier parameter is required",
              400
            );
          }

          try {
              const parsed = await parseJsonBody(request, updateAgentSchema);
              if (!parsed.success) {
      return parsed.response;
    }

              const { name, email, phoneNumber } = parsed.data;
              const companyId = context.companyId!;

              const current = await prisma.salesAgent.findFirst({ where: { id: agentId, companyId }, include: { user: true } });
              if (email && current?.user && email.toLowerCase().trim() !== current.user.email && !(await mayEditLogin(companyId, current.user, ["AGENT"]))) {
                return formatResponse(false, null, "This person signs in with another account type. Their email is managed in Staff.", 403);
              }

              const updatedAgent = await prisma.salesAgent.update({
                where: {
                  id: agentId,
                  companyId,
                },
                data: {
                  phoneNumber,
                  user: {
                    update: {
                      ...(name && { name }),
                      ...(email && { email: email.toLowerCase().trim() }),
                      ...(phoneNumber !== undefined && { phone: phoneNumber }),
                    },
                  },
                },
                select: {
                  id: true,
                  phoneNumber: true,
                  companyId: true,
                  user: {
                    select: { name: true, email: true },
                  },
                },
              });

              try {
                await cacheDel(`tenant:${updatedAgent.companyId}:agents:*`);
                await cacheDel(`admin:agents:*`);
              } catch (e) { }

              return formatResponse(
                true,
                updatedAgent,
                "Agent profile updated successfully",
                200
              );
            } catch (error) {
              if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === "P2025"
              ) {
                return formatResponse(
                  false,
                  null,
                  "Agent profile not found within this company",
                  404
                );
              }
              if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === "P2002"
              ) {
                return formatResponse(
                  false,
                  null,
                  "Email address conflict occurred",
                  409
                );
              }
              return formatResponse(
                false,
                null,
                "Internal modification transaction error",
                500
              );
            }
          },
          { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.edit"], companyRecords: { agentId: "salesAgent" } }
);

    // =====================
    // DELETE /api/admin/agents/[agentId]
    // =====================
        export const DELETE = withApiHandler(
          async (_request: NextRequest, context, routeContext: RouteContext) => {
            const resolvedParams = await routeContext.params;
            const { agentId } = resolvedParams;
            const companyId = context.companyId!;

              if (!agentId || !isValidObjectId(agentId)) {
                return formatResponse(
                  false,
                  null,
                  "Valid agent identifier parameter is required",
                  400
                );
              }

              try {
                const current = await prisma.salesAgent.findFirst({ where: { id: agentId, companyId }, include: { user: true } });
                // Keep the login when it is also an owner, admin or other staff account.
                const removeLogin = Boolean(current?.user) && (await mayEditLogin(companyId, current!.user!, ["AGENT"]));

                const result = await prisma.$transaction(async (tx) => {
                  const agentProfile = await tx.salesAgent.findFirst({
                    where: { id: agentId, companyId },
                    select: { userId: true },
                  });

                  if (!agentProfile) {
                    throw new Error("NOT_FOUND");
                  }

                  await tx.salesAgent.delete({
                    where: { id: agentId },
                  });

                  if (agentProfile.userId && removeLogin) {
                    await tx.user.delete({
                      where: { id: agentProfile.userId },
                    });
                  }

                  return { deletedId: agentId };
                });

                try {
                  await cacheDel(`tenant:${companyId}:agents:*`);
                  await cacheDel(`admin:agents:*`);
                } catch (e) { }

                return formatResponse(
                  true,
                  result,
                  "Agent records purged successfully",
                  200
                );
              } catch (error: any) {
                if (error.message === "NOT_FOUND") {
                  return formatResponse(
                    false,
                    null,
                    "Agent profile not found within this company",
                    404
                  );
                }
                return formatResponse(
                  false,
                  null,
                  "Atomic deletion process chain failed",
                  500
                );
              }
            },
            { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.delete"], companyRecords: { agentId: "salesAgent" } }
);
