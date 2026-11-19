import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/[adminSlug]/virtual-tours/[tourId]/route.ts
import prisma from '@/server/db/prismadb';
import { withApiHandler } from '@/lib/hooks/withApiHandler';
import { formatResponse } from '@/lib/formatResponse';

import { isValidObjectId } from "@/lib/auth/tenantScope";
// PUT /api/admin/[adminSlug]/virtual-tours/[tourId]
export const PUT = withApiHandler(async (request, context: any) => {
  const { companyId: paramCompanyId, tourId } = context.params;
    if (!isValidObjectId(tourId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId || context.user?.companyId || paramCompanyId;

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true },
  });

  if (!company) {
    return formatResponse(false, null, 'Company not found.', 404);
  }

  const tourToDelete = await prisma.content.findUnique({
    where: { id: tourId },
    select: { companyId: true },
  });

  if (!tourToDelete || tourToDelete.companyId !== company.id) {
    return formatResponse(false, null, 'Virtual tour not found or does not belong to this company.', 404);
  }

  await prisma.content.delete({
    where: { id: tourId },
  });

  
    try {
      await cacheDel(`tenant:${companyId}:virtual-tours:*`);
      await cacheDel(`admin:virtual-tours:*`);
    } catch (e) {}
    return formatResponse(true, null, 'Virtual tour deleted successfully.', 200);
});
