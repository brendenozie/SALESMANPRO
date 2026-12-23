import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";

  const updateAgentSchema = z.object({
    name: z.string().trim().min(1).optional(),
    email: z.string().trim().email().optional(),
    phoneNumber: z.string().trim().optional(),
  });

  // PUT /api/admin/riders/[agentId]
  export const PUT = withApiHandler(
    async (request: NextRequest, context, routeContext: { params: Promise<{ agentId: string }> }) => {
      const { agentId } = await routeContext.params;
      if (!agentId || !isValidObjectId(agentId)) {
        return formatResponse(false, null, "Valid Agent ID is required", 400);
      }

      const parsed = await parseJsonBody(request, updateAgentSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { name, email, phoneNumber } = parsed.data;
      const companyId = context.companyId!;

              const existingAgent = await prisma.salesAgent.findFirst({
                where: { id: agentId, companyId },
              });

              if(!existingAgent) {
                return formatResponse(false, null, "Agent not found", 404);
              }

    const account = existingAgent.userId ? await prisma.user.findUnique({ where: { id: existingAgent.userId } }) : null;

    if (email && account && email !== account.email && !(await mayEditLogin(companyId, account, ["RIDER", "AGENT"]))) {

      return formatResponse(false, null, "This person signs in with another account type. Their email is managed in Staff.", 403);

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
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true, image: true },
        },
      },
    });


  try {
    await cacheDel(`tenant:${existingAgent.companyId}:riders:*`);
    await cacheDel(`admin:riders:*`);
  } catch (e) { }
  return formatResponse(true, updatedAgent, "Agent updated successfully", 200);
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.edit"], companyRecords: { agentId: "salesAgent" } }
);

  // DELETE /api/admin/riders/[agentId]
  export const DELETE = withApiHandler(
    async (_request: NextRequest, context, routeContext: { params: Promise<{ agentId: string }> }) => {
      const { agentId } = await routeContext.params;
      if (!agentId || !isValidObjectId(agentId)) {
        return formatResponse(false, null, "Valid Agent ID is required", 400);
      }

      const companyId = context.companyId!;
      const agentToDelete = await prisma.salesAgent.findFirst({
        where: { id: agentId, companyId },
      });

      if (!agentToDelete) {
        return formatResponse(false, null, "Agent not found", 404);
      }

      const account = agentToDelete.userId ? await prisma.user.findUnique({ where: { id: agentToDelete.userId } }) : null;

      // Keep the login when it is also an owner, admin or other staff account.

      const removeLogin = Boolean(account) && (await mayEditLogin(companyId, account!, ["RIDER", "AGENT"]));

      await prisma.$transaction([
        prisma.salesAgent.delete({ where: { id: agentId } }),
        ...(removeLogin && agentToDelete.userId ? [prisma.user.delete({ where: { id: agentToDelete.userId } })] : []),
      ]);


      try {
        await cacheDel(`tenant:${agentToDelete.companyId}:riders:*`);
        await cacheDel(`admin:riders:*`);
      } catch (e) { }
      return formatResponse(true, { deletedId: agentId }, "Agent deleted successfully", 200);
},
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.delete"], companyRecords: { agentId: "salesAgent" } }
);
