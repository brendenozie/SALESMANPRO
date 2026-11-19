import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { InventoryAuditStatus } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// =======================================================================
// GET /api/admin/inventory-audits?companyId=...
// =======================================================================
async function handleGetAudits(request: Request) {
  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get("companyId");

  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const audits = await prisma.inventoryAudit.findMany({
    take: 200,
    where: { companyId },
    include: { conductor: { select: { id: true, name: true, email: true } } },
    orderBy: { auditDate: "desc" },
  });

  return formatResponse(true, audits, "Inventory audits retrieved successfully", 200);
}

// =======================================================================
// POST /api/admin/inventory-audits
// =======================================================================
async function handlePostAudit(request: Request, context: any) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const {
    conductedBy, auditDate, status = "SCHEDULED", findings, notes } = body;

  if (!companyId || !conductedBy) {
    return formatResponse(false, null, "companyId and conductedBy are required", 400);
  }

  const audit = await prisma.inventoryAudit.create({
    data: {
      companyId,
      conductedBy,
      auditDate: auditDate ? new Date(auditDate) : new Date(),
      status: (status as InventoryAuditStatus) || InventoryAuditStatus.SCHEDULED,
      findings: findings || null,
      notes: notes || null,
    },
    include: { conductor: { select: { id: true, name: true, email: true } } },
  });

  try {
    await cacheDel(`tenant:${companyId}:audits:*`);
    await cacheDel(`admin:audits:*`);
  } catch (e) {}

  return formatResponse(true, audit, "Inventory audit scheduled successfully", 201);
}

export const GET = withApiHandler(handleGetAudits);
export const POST = withApiHandler(handlePostAudit);
