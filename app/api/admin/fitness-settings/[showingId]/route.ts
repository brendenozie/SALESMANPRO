import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";


import prisma from '@/server/db/prismadb'; // Adjust this path
// New Imports
import { withApiHandler } from '@/lib/hooks/withApiHandler';
import { formatResponse } from '@/lib/formatResponse';

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({ question: z.string().trim().min(1).max(500), answer: z.string().trim().min(1).max(5000) });
// Define the type for the dynamic route context
type RouteContext = {
    params: {
        showingId: string; // The ID of the FAQ item
    };
};

// =======================================================================
// --- GET Handler Logic (Fetch a single FAQ by ID) ---
// =======================================================================
const getFaqLogic = async (request: Request, { params }: RouteContext) => {
    const id = params.showingId;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    const cacheKey = buildTenantCacheKey(id, "fitness-settings", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const faq = await prisma.fAQ.findUnique({
        where: { id },
    });

    if (!faq) {
        // Use formatResponse for 404
        return formatResponse(false, null, 'FAQ not found', 404);
    }

    try {
        if (faq) {
        await cacheSet(cacheKey, faq, 60);
        }
    } catch (e) {}

    // Return 200 success response
    return formatResponse(true, faq, 'FAQ fetched successfully', 200);
};

// =======================================================================
// --- PUT Handler Logic (Updates an existing FAQ) ---
// =======================================================================
const putFaqLogic = async (request: Request, { params }: RouteContext) => {
    const id = params.showingId;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const parsedBody = await parseJsonBody(request, portalPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { question, answer } = parsedBody.data;

    try {
        const updatedFaq = await prisma.fAQ.update({
            where: { id },
            data: { question, answer },
        });

        // Return 200 success response
        
    try {
      await cacheDel(`tenant:${id}:fitness-settings:*`);
      await cacheDel(`admin:fitness-settings:*`);
    } catch (e) {}

    return formatResponse(true, updatedFaq, 'FAQ updated successfully', 200);

    } catch (error: any) {
        if (error.code === 'P2025') { // Prisma error code for record not found
            return formatResponse(false, null, 'FAQ not found for update.', 404);
        }
        // Re-throw other errors for withApiHandler to catch as a 500
        throw error;
    }
};

// =======================================================================
// --- DELETE Handler Logic (Deletes an FAQ) ---
// =======================================================================
const deleteFaqLogic = async (request: Request, { params }: RouteContext) => {
    const id = params.showingId;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    try {
        await prisma.fAQ.delete({
            where: { id },
        });

        // Return 200 success response
        
    try {
      await cacheDel(`tenant:${id}:fitness-settings:*`);
      await cacheDel(`admin:fitness-settings:*`);
    } catch (e) {}
    
    return formatResponse(true, null, 'FAQ deleted successfully', 200);
    } catch (error: any) {
        if (error.code === 'P2025') { // Prisma error code for record not found
            return formatResponse(false, null, 'FAQ not found for deletion.', 404);
        }
        // Re-throw other errors for withApiHandler to catch as a 500
        throw error;
    }
};


// Export the handlers wrapped with withApiHandler
// Authentication and generic error handling are now centralized.
export const GET = withApiHandler(getFaqLogic as any, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "settings.store", "settings.company"], companyRecords: { showingId: "fAQ" } });
export const PUT = withApiHandler(putFaqLogic as any, { requireAuth: true, requireTenant: true, requiredPermissions: ["settings.store", "settings.company"], companyRecords: { showingId: "fAQ" } });
export const DELETE = withApiHandler(deleteFaqLogic as any, { requireAuth: true, requireTenant: true, requiredPermissions: ["settings.store", "settings.company"], companyRecords: { showingId: "fAQ" } });
