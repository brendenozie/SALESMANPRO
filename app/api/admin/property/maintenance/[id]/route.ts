import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { HostelMaintenanceRequestStatus, HostelMaintenanceRequestPriority } from "@prisma/client";
import { dispatchPropertyNotification } from "@/lib/properties/notifications";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function getTicket(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

      const id = context.params?.id;
      if (!isValidObjectId(id)) {
        return formatResponse(false, null, "Invalid Ticket ID", 400);
      }

        const ticket = await prisma.hostelMaintenanceRequest.findFirst({
          where: { id, room: { block: { companyId } } },
          include: {
            room: { include: { block: true } },
            reporter: {
              select: { id: true, name: true, email: true, image: true, role: true },
            },
          },
        });

        if(!ticket) {
          return formatResponse(false, null, "Maintenance ticket not found", 404);
        }

  return formatResponse(true, ticket, "Maintenance ticket fetched successfully", 200);
      }

        async function updateTicket(req: Request, context: HandlerContext) {
          const companyId = context.companyId;
          if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

            const id = context.params?.id;
            if (!isValidObjectId(id)) {
              return formatResponse(false, null, "Invalid Ticket ID", 400);
            }

              const existing = await prisma.hostelMaintenanceRequest.findFirst({
                where: { id, room: { block: { companyId } } },
                include: { room: { include: { block: true } } },
              });

              if(!existing) {
                return formatResponse(false, null, "Maintenance ticket not found", 404);
              }

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
              const { status, priority, notes, description, category } = body;

              const updateData: any = {};
              if(status) {
                const validStatuses = ["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"];
                if (!validStatuses.includes(status)) {
                  return formatResponse(false, null, `Invalid status. Must be one of: ${validStatuses.join(", ")}`, 400);
                }
                updateData.status = status as HostelMaintenanceRequestStatus;
                if (status === "COMPLETED" && !existing.resolvedDate) {
                  updateData.resolvedDate = new Date();
                }
              }

  if(priority) {
                const validPriorities = ["LOW", "MEDIUM", "HIGH", "URGENT"];
                if (!validPriorities.includes(priority)) {
                  return formatResponse(false, null, `Invalid priority. Must be one of: ${validPriorities.join(", ")}`, 400);
                }
                updateData.priority = priority as HostelMaintenanceRequestPriority;
              }

  if(notes !== undefined) updateData.notes = notes;
            if (description !== undefined) updateData.description = description;
            if (category !== undefined) updateData.category = category;

            const updatedTicket = await prisma.hostelMaintenanceRequest.update({
              where: { id },
              data: updateData,
              include: {
                room: { include: { block: true } },
                reporter: {
                  select: { id: true, name: true, email: true, role: true },
                },
              },
            });

            try {
              await cacheDel(`tenant:${companyId}:maintenance:*`);
              await cacheDel(`admin:maintenance:*`);
            } catch (e) { }

            if (status && updatedTicket.reporter?.email) {
              dispatchPropertyNotification({
                companyId,
                recipientEmail: updatedTicket.reporter.email,
                recipientName: updatedTicket.reporter.name,
                subject: `Maintenance Ticket Updated: ${status}`,
                message: `Your maintenance request for unit ${updatedTicket.room?.roomNumber || ""} is now ${status}.`,
                data: { propertyName: `Unit ${updatedTicket.room?.roomNumber || ""}` },
              }).catch(() => {});
            }

            return formatResponse(true, updatedTicket, "Maintenance ticket updated successfully", 200);
          }

            async function deleteTicket(_req: Request, context: HandlerContext) {
              const companyId = context.companyId;
              if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

                const id = context.params?.id;
                if (!isValidObjectId(id)) {
                  return formatResponse(false, null, "Invalid Ticket ID", 400);
                }

                  const existing = await prisma.hostelMaintenanceRequest.findFirst({
                    where: { id, room: { block: { companyId } } },
                    select: { id: true },
                  });

                  if(!existing) {
                    return formatResponse(false, null, "Maintenance ticket not found", 404);
                  }

                  await prisma.hostelMaintenanceRequest.delete({ where: { id } });

                  try {
    await cacheDel(`tenant:${companyId}:maintenance:*`);
                    await cacheDel(`admin:maintenance:*`);
                  } catch(e) { }

  return formatResponse(true, null, "Maintenance ticket deleted successfully", 200);
                }

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
                export const GET = withApiHandler(getTicket, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
                export const PATCH = withApiHandler(updateTicket, { ...handlerOptions, requiredPermissions: ["property.manage"] });
                export const PUT = withApiHandler(updateTicket, { ...handlerOptions, requiredPermissions: ["property.manage"] });
                export const DELETE = withApiHandler(deleteTicket, { ...handlerOptions, requiredPermissions: ["property.manage"] });
