import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";


import { PrismaClient } from '@prisma/client';
import { withApiHandler } from "@/lib/hooks/withApiHandler"; // New import
import { formatResponse } from "@/lib/formatResponse"; // New import
import { verifyAuth } from '@/lib/verifyAuth';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Initialize Prisma Client (Note: In a typical setup, this should be a singleton import)
const prisma = new PrismaClient();

// =======================================================================
// GET /api/faqs
// Fetches all FAQs, filtered by companyId.
// =======================================================================
async function getFaqs(request: Request, context: { companyId?: string }) {
  
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;
  // Note: The original 'status' param was present but not used, so I'm omitting it here.

  if (!companyId) {
    return formatResponse(false, null, 'Company ID is required to fetch FAQs.', 400);
  }

  const cacheKey = buildTenantCacheKey(companyId, "faqs", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const faqs = await prisma.fAQ.findMany({
    take: 200,
    where: { companyId },
    orderBy: {
      createdAt: 'asc'
    }
  });

  try {
    if (faqs) {
      await cacheSet(cacheKey, { faqs }, 60);
    }
  } catch (e) {}

  // The original response returned { faqs: [...] }, so we retain that structure for consistency.
  return formatResponse(true, { faqs }, null, 200);
}

// =======================================================================
// POST /api/faqs
// Creates a new FAQ item.
// =======================================================================
async function createFaq(request: Request, context: any) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId;
  const { question, answer } = body;

  if (!question || !answer || !companyId) {
    return formatResponse(false, null, 'Question, Answer, and Company ID are required.', 400);
  }

  const newFaq = await prisma.fAQ.create({
    data: {
      question,
      answer,
      companyId
    },
  });

  // The original response returned { newFaq: {...} }
  
    try {
      await cacheDel(`tenant:${companyId}:faqs:*`);
      await cacheDel(`admin:faqs:*`);
    } catch (e) {}
    return formatResponse(true, newFaq, null, 201);
}

// Export the refactored handlers wrapped in withApiHandler
export const GET = withApiHandler(getFaqs, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish", "finance.view"] });
export const POST = withApiHandler(createFaq, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish", "finance.transactions"] });
