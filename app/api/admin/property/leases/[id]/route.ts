import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { changeLeaseStatus, renewLease } from "@/lib/properties/tenancies";
import { PropertyError } from "@/lib/properties/units";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getLeaseById(_req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const id = context.params?.id;
  if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid lease ID", 400);

  const lease = await prisma.propertyLease.findFirst({
    where: { id, companyId },
    include: { owner: true, deposits: true, inspections: true },
  });

  if (!lease) return formatResponse(false, null, "Lease not found", 404);
  return formatResponse(true, lease, "Lease fetched successfully", 200);
}

async function updateLease(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);
  const id = context.params?.id;
  if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid lease ID", 400);
  const existing = await prisma.propertyLease.findFirst({ where: { id, companyId }, select: { id: true } });
  if (!existing) return formatResponse(false, null, "Lease not found", 404);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const { status, terms, documentUrl, noticeSubmittedAt, noticeMoveOutDate, terminationReason } = parsed_body.data as any;
  const date = (value: unknown) => (value ? new Date(value as string) : null);
  const fields: Record<string, unknown> = {
    ...(terms !== undefined ? { terms } : {}),
    ...(documentUrl !== undefined ? { documentUrl } : {}),
    ...(noticeSubmittedAt !== undefined ? { noticeSubmittedAt: date(noticeSubmittedAt) } : {}),
    ...(noticeMoveOutDate !== undefined ? { noticeMoveOutDate: date(noticeMoveOutDate) } : {}),
    ...(terminationReason !== undefined ? { terminationReason } : {}),
  };
  try {
    const lease = status !== undefined ? await changeLeaseStatus(companyId, id, status, fields) : await prisma.propertyLease.update({ where: { id }, data: fields });
    return formatResponse(true, lease, "Lease updated successfully", 200);
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

/** The next term. The old lease stays as history. */
async function renew(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);
  const id = context.params?.id;
  if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid lease ID", 400);
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  try {
    return formatResponse(true, await renewLease(companyId, id, parsed_body.data as any), "Lease renewed successfully (history preserved)", 201);
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getLeaseById, { ...handlerOptions, requiredPermissions: ["property.manage", "finance.view"] });
export const PATCH = withApiHandler(updateLease, { ...handlerOptions, requiredPermissions: ["property.manage"] });
export const POST = withApiHandler(renew, { ...handlerOptions, requiredPermissions: ["property.manage"] });
