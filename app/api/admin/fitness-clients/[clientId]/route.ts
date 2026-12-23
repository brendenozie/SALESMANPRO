import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const putClientLogic = async (request: Request, context: any) => {
  const companyId = context.companyId as string | undefined;
  if (!companyId) {
    return formatResponse(false, null, "Authorized tenant companyId is required.", 403);
  }

  const { clientId } = await Promise.resolve(context.params);
    if (!isValidObjectId(clientId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { name, email, phone, membershipType, membershipStatus, photoUrl } = body;

  const existingConsumer = await prisma.consumer.findFirst({
    where: { id: clientId, companyId },
    include: { user: true },
  });
  const existingClient = await prisma.client.findFirst({
    where: existingConsumer
      ? { userId: existingConsumer.userId, companyId }
      : { id: clientId, companyId },
    include: { user: true },
  });

  if (!existingConsumer && !existingClient) {
    return formatResponse(false, null, "Client not found or does not belong to this company.", 404);
  }

    const targetUserId = (existingConsumer?.userId || existingClient?.userId)!;
    const targetUser = (existingConsumer?.user || existingClient?.user)!;
    if (email !== undefined && email !== targetUser.email && !(await mayEditLogin(companyId, targetUser))) {
      return formatResponse(false, null, "This person signs in with another account type. Their email is managed there.", 403);
    }

      const updated = await prisma.$transaction(async (tx) => {
        const updatedUser = await tx.user.update({
          where: { id: targetUserId },
          data: {
            ...(name !== undefined && { name }),
            ...(email !== undefined && { email }),
            ...(phone !== undefined && { phone: phone || null }),
            ...(photoUrl !== undefined && { image: photoUrl || null }),
          },
          select: { id: true, name: true, email: true, phone: true, image: true },
        });

          let updatedConsumer = existingConsumer;
          if (existingConsumer) {
            updatedConsumer = await tx.consumer.update({
              where: { id: existingConsumer.id },
              data: {
                ...(membershipType !== undefined && { membershipType }),
                ...(membershipStatus !== undefined && { membershipStatus }),
              },
              include: { user: true },
            });
          }

            if (existingClient) {
              await tx.client.update({
                where: { id: existingClient.id },
                data: {
                  ...(membershipType !== undefined && { membershipType }),
                  ...(membershipStatus !== undefined && { membershipStatus }),
                  ...(photoUrl !== undefined && { photoUrl: photoUrl || null }),
                  lastActive: new Date(),
                },
              });
            }

              return { updatedUser, updatedConsumer };
            });

      const formattedUpdatedClient = {
        id: updated.updatedConsumer?.id || existingClient?.id || clientId,
        consumerId: updated.updatedConsumer?.id,
        userId: updated.updatedUser.id,
        loginCode: updated.updatedConsumer?.loginCode || undefined,
        name: updated.updatedUser.name || "N/A",
        email: updated.updatedUser.email || "N/A",
        phone: updated.updatedUser.phone || "N/A",
        membershipType: updated.updatedConsumer?.membershipType || membershipType || "Standard",
        membershipStatus: updated.updatedConsumer?.membershipStatus || membershipStatus || "ACTIVE",
        joinDate: (updated.updatedConsumer?.createdAt || existingClient?.joinDate)?.toISOString().split("T")[0],
        lastActive: new Date().toISOString().split("T")[0],
        photoUrl: updated.updatedUser.image || photoUrl || "https://placehold.co/128x128/E0E7FF/4338CA?text=No+Photo",
      };

      try {
        await cacheDel(`admin:fitness-clients:${companyId}`);
      } catch(e) { }

      return formatResponse(true, formattedUpdatedClient, "Client updated successfully", 200);
    };

    export const PUT = withApiHandler(putClientLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage", "customers.edit"] });

    const deleteClientLogic = async (_request: Request, context: any) => {
      const companyId = context.companyId as string | undefined;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required.", 403);
      }

        const { clientId } = await Promise.resolve(context.params);
    if (!isValidObjectId(clientId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

        const existingConsumer = await prisma.consumer.findFirst({
          where: { id: clientId, companyId },
          select: { id: true, userId: true },
        });
        const existingClient = await prisma.client.findFirst({
          where: existingConsumer
            ? { userId: existingConsumer.userId, companyId }
            : { id: clientId, companyId },
          select: { id: true, userId: true },
        });

        if (!existingConsumer && !existingClient) {
          return formatResponse(false, null, "Client not found or does not belong to this company.", 404);
        }

          await prisma.$transaction(async (tx) => {
            if (existingConsumer) {
              await tx.consumer.delete({ where: { id: existingConsumer.id } });
            }
            if (existingClient) {
              await tx.client.delete({ where: { id: existingClient.id } });
            }
          });

          try {
            await cacheDel(`tenant:${companyId}:fitness-clients:*`);
            await cacheDel(`admin:fitness-clients:${companyId}`);
          } catch (e) { }

          return formatResponse(true, null, "Client deleted successfully.", 200);
        };

        export const DELETE = withApiHandler(deleteClientLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage", "customers.delete"] });
