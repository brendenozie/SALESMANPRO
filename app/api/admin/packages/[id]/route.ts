import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";


import prisma from '@/server/db/prismadb'; // Assuming this is your standard Prisma client import
import { withApiHandler } from '@/lib/hooks/withApiHandler';
import { formatResponse } from '@/lib/formatResponse';
import { Prisma } from '@prisma/client';

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Define the expected structure for route parameters
type RouteParams = { params: { id: string } };

// --- GET Handler Core Logic ---

async function handleGetPackage(request: Request, { params }: RouteParams) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  
  const cacheKey = buildTenantCacheKey(id, "packages", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const pkg = await prisma.package.findUnique({
    where: { id: id },
  });

  if (!pkg) {
    return formatResponse(false, null, 'Package not found.', 404);
  }

  try {
    if (pkg) {
      await cacheSet(cacheKey, pkg, 60);
    }
  } catch (e) {}

  // withApiHandler handles wrapping this result in a success formatResponse with status 200
  return formatResponse(true, pkg, "Package fetched successfully", 200);
}

// --- PUT Handler Core Logic ---

async function handlePutPackage(request: Request, { params }: RouteParams) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { title, price, frequency, features, status, isFeatured } = body;

  const cacheKey = buildTenantCacheKey(id, "packages", { status });

  try {
    const updatedPackage = await prisma.package.update({
      where: { id: id },
      data: {
        title,
        price,
        frequency,
        features,
        status,
        isFeatured,
        updatedAt: new Date(), // Manually update timestamp if schema supports it
      },
    });

    // Explicitly return success with status 200
    
    try { await cacheDel(cacheKey); } catch (e) {}
    return formatResponse(true, updatedPackage, null, 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      // Record not found error
      return formatResponse(false, null, 'Package not found.', 404);
    }
    // Throw other errors for withApiHandler to catch as 500
    throw error;
  }
}

// --- DELETE Handler Core Logic ---

async function handleDeletePackage(request: Request, { params }: RouteParams) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  const cacheKey = buildTenantCacheKey(id, "packages", {});

  try {
    await prisma.package.delete({
      where: { id: id },
    });

    // Explicitly return success with status 200 (No Content)
    
    try { await cacheDel(cacheKey); } catch (e) {}
    
    return formatResponse(true, { message: 'Package deleted successfully' }, null, 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      // Record not found error
      return formatResponse(false, null, 'Package not found.', 404);
    }
    // Throw other errors for withApiHandler to catch as 500
    throw error;
  }
}

// Wrap the core logic with the API handler middleware, which handles auth, try/catch, and response formatting.
export const GET = withApiHandler(handleGetPackage);
export const PUT = withApiHandler(handlePutPackage);
export const DELETE = withApiHandler(handleDeletePackage);
