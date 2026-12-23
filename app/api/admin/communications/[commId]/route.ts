import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// // app/api/admin/[adminSlug]/communications/[commId]/route.ts

import { NextResponse } from 'next/server';
import prisma from '@/server/db/prismadb';
import { withApiHandler } from '@/lib/hooks/withApiHandler';
import { formatResponse } from '@/lib/formatResponse';
import { Prisma } from '@prisma/client';


import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function handlePut(request: Request, context: { params: { commId: string }; companyId?: string }) {
  const companyId = context.companyId!;
  const { commId } = context.params;
    if (!isValidObjectId(commId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { subject, content, communicationType, status, recipients, scheduledDate } = body;

  // OPTIMIZATION: Combine company verification and update into one query
  try {
    const updateData: Prisma.CommunicationUpdateInput = {
      subject,
      content,
      communicationType,
      status,
      recipients,
    };

    // Logical branching for dates
    if (status === 'SENT') {
      updateData.sentDate = scheduledDate ? new Date(scheduledDate) : new Date();
      updateData.scheduledDate = null;
    } else if (status === 'SCHEDULED') {
      if (!scheduledDate) return formatResponse(false, null, 'Scheduled date is required', 400);
      updateData.scheduledDate = new Date(scheduledDate);
      updateData.sentDate = null;
    }

    const cacheKey = buildTenantCacheKey(companyId, "communications", {});



    const updated = await prisma.communication.update({
      where: { 
        id: commId,
        companyId,
      },
      data: updateData,
    });

    
    try { await cacheDel(cacheKey); } catch (e) {}
    return formatResponse(true, updated, "Updated successfully", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return formatResponse(false, null, "Communication not found in this company scope", 404);
    }
    throw error;
  }
}


async function handleDelete(request: Request, context: { params: { commId: string }; companyId?: string }) {
  const companyId = context.companyId!;
  const { commId } = context.params;
    if (!isValidObjectId(commId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    // ATOMIC DELETE: Only deletes if the ID exists AND the slug matches the company relation
    await prisma.communication.delete({
      where: { 
        id: commId,
        companyId,
      },
    });

    const cacheKey = buildTenantCacheKey(companyId, "communications", {});
    try { await cacheDel(cacheKey); } catch (e) {}
    return formatResponse(true, null, "Deleted successfully", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return formatResponse(false, null, "Communication not found or unauthorized", 404);
    }
    throw error;
  }
}

export const PUT = withApiHandler(handlePut, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage", "marketing.manage"] });
export const DELETE = withApiHandler(handleDelete, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage", "marketing.manage"] });