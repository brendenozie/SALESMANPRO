import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

async function updateAgent(req: Request, context: any) {
  const { id: agentId } = context.params;
  if (!isValidObjectId(agentId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const parsedBody = await parseJsonBody(req, portalPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;

  const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";

  try {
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

    const salesAgent = await prisma.salesAgent.findUnique({
      where: { id: agentId },
      include: { user: true },
    });

    if (!salesAgent) {
      return formatResponse(false, null, "Agent not found", 404);
    }
    if (!isSuperAdmin && salesAgent.companyId !== context.companyId) {
      return formatResponse(false, null, "Access denied: Agent belongs to another company", 403);
    }
    if (!salesAgent.userId) {
      return formatResponse(false, null, "Agent has no associated user", 400);
    }

    if (email && salesAgent.user && email !== salesAgent.user.email && !(await mayEditLogin(salesAgent.companyId, salesAgent.user, ["AGENT"]))) {
      return formatResponse(false, null, "This person signs in with another account type. Their email is managed in Staff.", 403);
    }

    const updatedUser = await prisma.user.update({
      where: { id: salesAgent.userId },
      data: {
        name: name ?? salesAgent.user?.name,
        email: email ?? salesAgent.user?.email,
        phone: phone ?? salesAgent.user?.phone,
        bio: bio ?? salesAgent.user?.bio,
        profilePicture: profileImageUrl ?? salesAgent.user?.profilePicture,
      },
    });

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
      name: updatedUser.name || "",
      email: updatedUser.email,
      phone: updatedUser.phone || "",
      bio: updatedUser.bio || "",
      profileImageUrl: updatedUser.profilePicture || "",
      isActive: updatedSalesAgent.isActive,
      specialties: updatedSalesAgent.specialties,
      regions: updatedSalesAgent.regions,
      totalListings: 0,
      closedDeals: 0,
      joinedAt: updatedSalesAgent.createdAt?.toISOString() || new Date().toISOString(),
    };

    try {
      await cacheDel(`tenant:${updatedSalesAgent.companyId}:sales-agents:*`);
      await cacheDel(`admin:sales-agents:*`);
    } catch {}
    return formatResponse(true, agentProfile, "Agent updated successfully", 200);
  } catch (error) {
    console.error("Error updating sales agent:", error);
    return formatResponse(false, null, "Failed to update sales agent", 500);
  }
}

async function deleteAgent(_req: Request, context: any) {
  const { id: agentId } = context.params;
  if (!isValidObjectId(agentId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";

  try {
    const existing = await prisma.salesAgent.findUnique({ where: { id: agentId } });
    if (!existing) {
      return formatResponse(false, null, "Agent not found", 404);
    }
    if (!isSuperAdmin && existing.companyId !== context.companyId) {
      return formatResponse(false, null, "Access denied: Agent belongs to another company", 403);
    }

    await prisma.salesAgent.delete({ where: { id: agentId } });

    try {
      await cacheDel(`tenant:${existing.companyId}:sales-agents:*`);
      await cacheDel(`admin:sales-agents:*`);
    } catch {}
    return formatResponse(true, null, "Agent deleted successfully", 200);
  } catch (error) {
    console.error("Error deleting sales agent:", error);
    return formatResponse(false, null, "Failed to delete sales agent", 500);
  }
}

export const PUT = withApiHandler(updateAgent, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["staff.edit"],
});
export const DELETE = withApiHandler(deleteAgent, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["staff.delete"],
});
