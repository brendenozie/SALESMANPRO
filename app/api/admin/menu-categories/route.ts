import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from '@/server/db/prismadb';
import { withApiHandler } from '@/lib/hooks/withApiHandler';
import { formatResponse } from '@/lib/formatResponse';
import { Prisma } from '@prisma/client';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// --- GET Handler Core Logic ---

async function handleGetCategories(request: Request, context: { params: any; companyId?: string }) {
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId || searchParams.get('companyId');

  if (!companyId) {
    return formatResponse(false, null, 'Missing companyId', 400);
  }

  const cacheKey = buildTenantCacheKey(companyId, "menu-categories", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const categories = await prisma.productCategory.findMany({
    take: 200,
    where: { companyId },
    orderBy: { sortOrder: 'asc' },
  });

  try {
    if (categories) {
      await cacheSet(cacheKey, categories, 60);
    }
  } catch (e) {}

  return formatResponse(true, categories, "Product categories fetched successfully", 200);
}

// --- POST Handler Core Logic ---

async function handlePostCategory(request: Request, context: { params: any; companyId?: string; user?: any }) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { name, slug, description, image, sortOrder, visible } = body;
  const companyId = context.companyId || body.companyId;

  if (!name || !slug || !companyId) {
    return formatResponse(false, null, 'Missing required fields: name, slug, companyId', 400);
  }

  const actor = context.user?.id || 'admin';

  try {
    const newCategory = await prisma.productCategory.create({
      data: {
        name,
        slug,
        description: description || '',
        image: image || null,
        sortOrder: parseInt(sortOrder) || 0,
        visible: typeof visible === 'boolean' ? visible : true,
        Company: { connect: { id: companyId } },

        longDescription: '',
        seoTitle: name,
        seoDescription: description || name,
        metaKeywords: [],
        createdBy: actor,
        updatedBy: actor,
        status: 'ACTIVE',
        allBrands: [],
        tags: [],
        subcategories: {},
        imageAlt: name,
        productCount: 0,
        isFeatured: false,
        showInHomepage: false,
        attributes: {},
        localization: {},
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:menu-categories:*`);
      await cacheDel(`admin:menu-categories:*`);
    } catch (e) {}

    return formatResponse(true, newCategory, null, 201);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002' && error.meta?.target) {
        return formatResponse(false, null, 'A category with this slug already exists.', 409);
      }
    }
    throw error;
  }
}

export const GET = withApiHandler(handleGetCategories, { requireAuth: true, requireTenant: true });
export const POST = withApiHandler(handlePostCategory, { requireAuth: true, requireTenant: true });
