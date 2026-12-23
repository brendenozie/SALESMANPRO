import { mayEditLogin, ownsRecords } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const updateClient = async (req: Request, context: HandlerContext) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required", 403);
  }

      const clientId = context.params?.id;
      if (!isValidObjectId(clientId)) {
        return formatResponse(false, null, "Invalid client ID", 400);
      }

      const parsedBody = await parseJsonBody(req, portalPayloadSchema);
      if (!parsedBody.success) return parsedBody.response;
      const {
        name,
        email,
        phone,
        bio,
        salesAgentId,
        inquiryCount,
        dealStatus,
        lastActivity,
        notes,
        preferredPropertyTypes,
        budgetRange,
      } = parsedBody.data as any;

        const client = await prisma.client.findFirst({
          where: { id: clientId, companyId },
          include: { user: true },
        });

        if(!client) {
          return formatResponse(false, null, "Client not found", 404);
        }

  if (!(await ownsRecords(companyId, "salesAgent", salesAgentId))) {
    return formatResponse(false, null, "Agent not found", 404);
  }
  if (email && email !== client.user.email && !(await mayEditLogin(companyId, client.user))) {
    return formatResponse(false, null, "This person signs in with another account type. Their email is managed there.", 403);
  }

  const updatedUser = await prisma.user.update({
          where: { id: client.userId },
          data: {
            name: name ?? client.user.name,
            email: email ?? client.user.email,
            phone: phone ?? client.user.phone,
            bio: bio ?? client.user.bio,
          },
        });

        const updatedClient = await prisma.client.update({
          where: { id: clientId },
          data: {
            salesAgentId: salesAgentId ?? client.salesAgentId,
            inquiryCount: inquiryCount ?? client.inquiryCount,
            dealStatus: dealStatus ?? client.dealStatus,
            lastActivity: lastActivity ? new Date(lastActivity) : client.lastActivity,
            notes: notes ?? client.notes,
            preferredPropertyTypes: preferredPropertyTypes ?? client.preferredPropertyTypes,
            budgetRange: budgetRange ?? client.budgetRange,
          },
          include: { user: true },
        });

        const clientProfile = {
          id: updatedClient.id,
          name: updatedUser.name || "",
          email: updatedUser.email,
          phone: updatedUser.phone || "",
          inquiryCount: updatedClient.inquiryCount || 0,
          dealStatus: (updatedClient.dealStatus as "Lead" | "Active" | "Closed" | "Archived") || "Lead",
          lastActivity:
            updatedClient.lastActivity?.toISOString() ||
            updatedClient.createdAt?.toISOString() ||
            new Date().toISOString(),
          notes: updatedClient.notes || "",
          preferredPropertyTypes: updatedClient.preferredPropertyTypes || [],
          budgetRange: updatedClient.budgetRange || "",
        };

        try {
          await cacheDel(`tenant:${companyId}:properties-clients:*`);
          await cacheDel(`admin:properties-clients:*`);
        } catch(e) { }

  return formatResponse(true, clientProfile, "Client updated successfully", 200);
      };

          const deleteClient = async (_req: Request, context: HandlerContext) => {
            const companyId = context.companyId;
            if (!companyId) {
              return formatResponse(false, null, "Tenant context is required", 403);
            }

            const clientId = context.params?.id;
            if (!isValidObjectId(clientId)) {
              return formatResponse(false, null, "Invalid client ID", 400);
            }

              const client = await prisma.client.findFirst({
                where: { id: clientId, companyId },
                select: { id: true, userId: true },
              });

              if(!client) {
                return formatResponse(false, null, "Client not found", 404);
              }

  await prisma.client.delete({ where: { id: clientId } });

              try {
                await cacheDel(`tenant:${companyId}:properties-clients:*`);
                await cacheDel(`admin:properties-clients:*`);
              } catch(e) { }

              return formatResponse(true, { id: clientId }, "Client deleted successfully", 200);
            };

            const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
            export const PUT = withApiHandler(updateClient, { ...handlerOptions, requiredPermissions: ["property.manage", "customers.edit"] });
            export const PATCH = withApiHandler(updateClient, { ...handlerOptions, requiredPermissions: ["property.manage", "customers.edit"] });
            export const DELETE = withApiHandler(deleteClient, { ...handlerOptions, requiredPermissions: ["property.manage", "customers.delete"] });
