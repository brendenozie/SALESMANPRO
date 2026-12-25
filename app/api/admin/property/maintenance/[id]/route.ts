import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { changeTicket, TICKET_INCLUDE, ticketView, visibleTickets } from "@/lib/properties/maintenance";
import { clearPropertyCaches, PropertyError } from "@/lib/properties/units";

const actorOf = (context: HandlerContext) => ({ access: context.authContext, id: context.user?.id, name: context.user?.name || context.user?.email });

async function getTicket(_req: Request, context: HandlerContext) {
  const id = context.params?.id;
  if (!context.companyId || !isValidObjectId(id)) return formatResponse(false, null, "Invalid Ticket ID", 400);
  const ticket = await prisma.hostelMaintenanceRequest.findFirst({ where: { id, room: { block: { companyId: context.companyId } }, ...visibleTickets(actorOf(context)) }, include: TICKET_INCLUDE });
  if (!ticket) return formatResponse(false, null, "Maintenance ticket not found", 404);
  return formatResponse(true, ticketView(ticket), "Maintenance ticket fetched successfully", 200);
}

async function updateTicket(req: Request, context: HandlerContext) {
  const id = context.params?.id;
  if (!context.companyId || !isValidObjectId(id)) return formatResponse(false, null, "Invalid Ticket ID", 400);
  const body: any = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return formatResponse(false, null, "Nothing to change", 400);
  const company = await prisma.company.findUnique({ where: { id: context.companyId }, select: { id: true, name: true, slug: true } });
  if (!company) return formatResponse(false, null, "Company not found", 404);
  const { status, priority, notes, description, category, assignedToId } = body;
  try {
    const ticket = await changeTicket(company, id, { status, priority, notes, description, category, assignedToId }, actorOf(context));
    return formatResponse(true, ticketView(ticket), "Maintenance ticket updated successfully", 200);
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

async function deleteTicket(_req: Request, context: HandlerContext) {
  const id = context.params?.id;
  if (!context.companyId || !isValidObjectId(id)) return formatResponse(false, null, "Invalid Ticket ID", 400);
  const existing = await prisma.hostelMaintenanceRequest.findFirst({ where: { id, room: { block: { companyId: context.companyId } } }, select: { id: true } });
  if (!existing) return formatResponse(false, null, "Maintenance ticket not found", 404);
  await prisma.hostelMaintenanceRequest.delete({ where: { id } });
  await clearPropertyCaches(context.companyId);
  return formatResponse(true, null, "Maintenance ticket deleted successfully", 200);
}

const options = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getTicket, { ...options, requiredPermissions: ["property.view", "property.manage"] });
// Staff who may only view properties can update the work assigned to them: `changeTicket` decides.
export const PATCH = withApiHandler(updateTicket, { ...options, requiredPermissions: ["property.view", "property.manage"] });
export const PUT = withApiHandler(updateTicket, { ...options, requiredPermissions: ["property.view", "property.manage"] });
export const DELETE = withApiHandler(deleteTicket, { ...options, requiredPermissions: ["property.manage"] });
