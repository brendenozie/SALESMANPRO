import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";


import prisma from '@/server/db/prismadb'; // Assuming this is your standard Prisma client import
import { withApiHandler } from '@/lib/hooks/withApiHandler';
import { formatResponse } from '@/lib/formatResponse';
import { Prisma } from '@prisma/client';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Define the expected structure for route parameters (empty for a collection route)
type RouteParams = { params: {} };

// --- GET Handler Core Logic ---

async function handleGetPackages(request: Request, { params }: RouteParams) {
  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get('companyId');

  if (!companyId) {
    return formatResponse(false, null, 'The companyId query parameter is required to fetch packages.', 400);
  }

  const cacheKey = buildTenantCacheKey(companyId, "packages", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const packages = await prisma.package.findMany({
    take: 200,
    where: { companyId },
    orderBy: {
      createdAt: 'desc'
    }
  });

  try {
    if (packages) {
      await cacheSet(cacheKey, packages, 60);
    }
  } catch (e) {}

  // withApiHandler handles wrapping this result in a success formatResponse with status 200
  return formatResponse(true, packages, "Packages fetched successfully", 200);
}

// --- POST Handler Core Logic ---

async function handlePostPackage(request: Request, context: any) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const { title, price, frequency, features, status, isFeatured } = body;

  if (!companyId || !title || price === undefined) {
    return formatResponse(false, null, 'Missing required fields: companyId, title, and price.', 400);
  }

  const cacheKey = buildTenantCacheKey(companyId, "packages", { status });

  try {
    const newPackage = await prisma.package.create({
      data: {
        title,
        price,
        frequency,
        features,
        status,
        isFeatured,
        companyId,
      },
    });

    // Explicitly return success with status 201 (Created)
    
    try { await cacheDel(cacheKey); } catch (e) {}
    return formatResponse(true, newPackage, null, 201);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        // Foreign key constraint failure (e.g., invalid companyId)
        return formatResponse(false, null, 'Invalid companyId provided.', 404);
    }
    // Throw other errors for withApiHandler to catch as 500
    throw error;
  }
}

// Wrap the core logic with the API handler middleware.
export const GET = withApiHandler(handleGetPackages);
export const POST = withApiHandler(handlePostPackage);
