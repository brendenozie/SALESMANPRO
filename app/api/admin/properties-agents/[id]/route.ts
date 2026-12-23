import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function putHandler(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required", 403);
  }

      const agentId = context.params?.id;
      if (!isValidObjectId(agentId)) {
        return formatResponse(false, null, "Invalid agent ID", 400);
      }

      const parsedBody = await parseJsonBody(req, portalPayloadSchema);
      if (!parsedBody.success) return parsedBody.response;
      const {
        name,
        email,
        phone,
        bio,
        profileImageUrl,
        isActive,
        specialties,
        regions,
      } = parsedBody.data as any;

        const salesAgent = await prisma.salesAgent.findFirst({
          where: { id: agentId, companyId },
          include: { user: true },
        });

        if(!salesAgent) {
          return formatResponse(false, null, "Agent not found", 404);
        }

  if (email && salesAgent.user && email !== salesAgent.user.email && !(await mayEditLogin(companyId, salesAgent.user, ["AGENT"]))) {
    return formatResponse(false, null, "This person signs in with another account type. Their email is managed in Staff.", 403);
  }

  let updatedUser = salesAgent.user;
        if(salesAgent.userId) {
          updatedUser = await prisma.user.update({
            where: { id: salesAgent.userId },
            data: {
              name: name ?? salesAgent.user?.name,
              email: email ?? salesAgent.user?.email,
              phone: phone ?? salesAgent.user?.phone,
              bio: bio ?? salesAgent.user?.bio,
              profilePicture: profileImageUrl ?? salesAgent.user?.profilePicture,
            },
          });
    }

    const updatedSalesAgent = await prisma.salesAgent.update({
      where: { id: agentId },
      data: {
        isActive: isActive ?? salesAgent.isActive,
        specialties: specialties ?? salesAgent.specialties,
        regions: regions ?? salesAgent.regions,
        phoneNumber: phone ?? salesAgent.phoneNumber,
      },
      include: { user: true },
    });

    const agentProfile = {
      id: updatedSalesAgent.id,
      name: updatedUser?.name || "",
      email: updatedUser?.email || "",
      phone: updatedUser?.phone || "",
      bio: updatedUser?.bio || "",
      profileImageUrl: updatedUser?.profilePicture || "",
      isActive: updatedSalesAgent.isActive,
      specialties: updatedSalesAgent.specialties,
      regions: updatedSalesAgent.regions,
      totalListings: 0,
      closedDeals: 0,
      joinedAt: updatedSalesAgent.createdAt?.toISOString() || new Date().toISOString(),
    };

    try {
      await cacheDel(`tenant:${companyId}:properties-agents:*`);
      await cacheDel(`admin:properties-agents:*`);
    } catch (e) { }

    return formatResponse(true, agentProfile, "Agent updated successfully", 200);
  }

  async function deleteHandler(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Tenant context is required", 403);
    }

        const agentId = context.params?.id;
        if (!isValidObjectId(agentId)) {
          return formatResponse(false, null, "Invalid agent ID", 400);
        }

          const salesAgent = await prisma.salesAgent.findFirst({
            where: { id: agentId, companyId },
            select: { id: true, userId: true, companyId: true },
          });

          if(!salesAgent) {
            return formatResponse(false, null, "Agent not found", 404);
          }

  await prisma.salesAgent.delete({ where: { id: agentId } });

          try {
            await cacheDel(`tenant:${companyId}:properties-agents:*`);
            await cacheDel(`admin:properties-agents:*`);
          } catch(e) { }

  return formatResponse(true, { id: agentId }, "Agent deleted successfully", 200);
        }

        const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
        export const PUT = withApiHandler(putHandler, { ...handlerOptions, requiredPermissions: ["staff.edit"] });
        export const PATCH = withApiHandler(putHandler, { ...handlerOptions, requiredPermissions: ["staff.edit"] });
        export const DELETE = withApiHandler(deleteHandler, { ...handlerOptions, requiredPermissions: ["staff.delete"] });
