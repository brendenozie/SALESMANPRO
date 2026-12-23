import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";


import { PrismaClient } from '@prisma/client';
import { withApiHandler } from "@/lib/hooks/withApiHandler"; // New import
import { formatResponse } from "@/lib/formatResponse"; // New import
import { verifyAuth } from '@/lib/verifyAuth';

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Initialize Prisma Client (Note: In a typical setup, this should be a singleton import)
const prisma = new PrismaClient();

interface Params {
  params: { showingId: string };
}

// =======================================================================
// GET /api/faqs/[id]
// Fetches a specific FAQ by ID.
// =======================================================================
async function getFaq(req: Request, { params }: Params) {
  
  const faqId = params.showingId;
    if (!isValidObjectId(faqId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  if (!faqId) {
    return formatResponse(false, null, "Missing FAQ ID.", 400);
  }
  
  const cacheKey = buildTenantCacheKey(faqId, "faqs", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}
  const faq = await prisma.fAQ.findUnique({
    where: { id: faqId },
  });

  if (!faq) {
    return formatResponse(false, null, 'FAQ not found.', 404);
  }

  try {
    if (faq) {
      await cacheSet(cacheKey, faq, 60);
    }
  } catch (e) {}

  return formatResponse(true, faq, null, 200);
}

// =======================================================================
// PUT /api/faqs/[id]
// Updates an existing FAQ.
// =======================================================================
async function updateFaq(req: Request, { params }: Params) {
  
  const faqId = params.showingId;
    if (!isValidObjectId(faqId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  if (!faqId) {
    return formatResponse(false, null, "Missing FAQ ID.", 400);
  }

  const parsedBody = await parseJsonBody(req, portalPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const { question, answer } = parsedBody.data as any;

  const updatedFaq = await prisma.fAQ.update({
    where: { id: faqId },
    data: {
      question,
      answer,
    },
  });
  
    try {
      await cacheDel(`tenant:${faqId}:faqs:*`);
      await cacheDel(`admin:faqs:*`);
    } catch (e) {}
    return formatResponse(true, updatedFaq, null, 200);
}

// =======================================================================
// DELETE /api/faqs/[id]
// Deletes a specific FAQ.
// =======================================================================
async function deleteFaq(req: Request, { params }: Params) {
  
  const faqId = params.showingId;
    if (!isValidObjectId(faqId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  if (!faqId) {
    return formatResponse(false, null, "Missing FAQ ID.", 400);
  }

  await prisma.fAQ.delete({
    where: { id: faqId },
  });

    try {
      await cacheDel(`tenant:${faqId}:faqs:*`);
      await cacheDel(`admin:faqs:*`);
    } catch (e) {}
    return formatResponse(true, { message: 'FAQ deleted successfully' }, null, 200);
}

// Export the wrapped handlers
export const GET = withApiHandler(getFaq, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish", "finance.view"], companyRecords: { showingId: "fAQ" } });
export const PUT = withApiHandler(updateFaq, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish", "finance.transactions"], companyRecords: { showingId: "fAQ" } });
export const DELETE = withApiHandler(deleteFaq, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish", "finance.transactions"], companyRecords: { showingId: "fAQ" } });
