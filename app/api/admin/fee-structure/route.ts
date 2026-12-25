import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/admin/fee-structure
// Fetches all fee structures filtered by companyId
const getFeeStructuresLogic = async (_request: Request, context: any) => {
  const companyId = context.companyId;

  if (!companyId) {
    return formatResponse(false, null, "Company ID is required to fetch fee structures.", 400);
  }

  const cacheKey = buildTenantCacheKey(companyId, "fee-structure", {});
  
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const feeStructures = await prisma.feeStructure.findMany({
    take: 200,
    where: { companyId },
    include: {
      items: true,
    },
    orderBy: { createdAt: "desc" },
  });

  try {
    if (feeStructures) {
      await cacheSet(cacheKey, feeStructures, 60);
    }
  } catch (e) {}

  return formatResponse(true, feeStructures, "Fee structures retrieved successfully", 200);
};

export const GET = withApiHandler(getFeeStructuresLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["finance.view", "finance.transactions"] });

// POST /api/admin/fee-structure
// Creates a new fee structure
const postFeeStructureLogic = async (request: Request, context: any) => {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context?.user?.companyId || body.companyId;
  const { name, year, term, amount, items } = body;

  if (!name || !year || !amount || !companyId) {
    return formatResponse(
      false,
      null,
      "Name, year, amount, and company ID are required.",
      400
    );
  }
  
  // Check for unique constraint (companyId, name, year, term)
  const existingStructure = await prisma.feeStructure.findFirst({
    where: {
      companyId,
      name,
      year,
      term: term || null,
    },
  });

  if (existingStructure) {
    return formatResponse(
      false,
      null,
      "A fee structure with this name, year, and term already exists for this company.",
      409
    );
  }

  const newFeeStructure = await prisma.feeStructure.create({
    data: {
      companyId,
      name,
      year,
      term: term || null,
      amount: parseFloat(amount),
      items: items
        ? {
            create: items.map((item: any) => ({
              name: item.name,
              amount: parseFloat(item.amount),
              isOptional: item.isOptional || false,
            })),
          }
        : undefined,
    },
    include: {
      items: true,
    },
  });

  try {
    await cacheDel(`tenant:${companyId}:fee-structure:*`);
    await cacheDel(`admin:fee-structure:*`);
  } catch (e) {}

  return formatResponse(true, newFeeStructure, "Fee structure created successfully", 201);
};

export const POST = withApiHandler(postFeeStructureLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["finance.transactions"] });
