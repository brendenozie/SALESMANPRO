import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const adminPayloadSchema = z.object({}).passthrough();
// --------------------
// Helpers
// --------------------

const VALID_SORT_BY = ["name", "sellingPrice", "quantity"] as const;
const VALID_SORT_ORDER = ["asc", "desc"] as const;

const toInt = (v: unknown, fallback?: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : fallback;
};

const toFloat = (v: unknown, fallback?: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

async function getCompanyId(slug: string): Promise<string | null> {
  const cacheKey = `companyId:${slug}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return cached as string;
  } catch (e) {}

  const company = await prisma.company.findUnique({
    where: { slug },
    select: { id: true },
  });

  try {
    if (company?.id) {
      await cacheSet(cacheKey, company.id, 300); // cache for 5 minutes
    }
  } catch (e) {}

  return company?.id ?? null;
}

// --------------------
// GET
// --------------------

export const GET = withApiHandler(async (request, context: any) => {
  const params = context?.params || {};
  const { adminSlug } = params;
  const { searchParams } = new URL(request.url);

  const page = Math.max(1, toInt(searchParams.get("page"), 1)!);
  const limit = Math.min(50, Math.max(1, toInt(searchParams.get("limit"), 10)!));
  const sortBy = searchParams.get("sortBy") ?? "name";
  const sortOrder = searchParams.get("sortOrder") ?? "asc";
  const search = searchParams.get("search");

  if (!VALID_SORT_BY.includes(sortBy as any)) {
    return formatResponse(false, null, "Invalid sortBy parameter", 400);
  }

  if (!VALID_SORT_ORDER.includes(sortOrder as any)) {
    return formatResponse(false, null, "Invalid sortOrder parameter", 400);
  }

  const companyId = context.companyId || context.user?.companyId || (adminSlug ? await getCompanyId(adminSlug) : null);
  if (!companyId) {
    return formatResponse(false, null, "Company not found", 404);
  }

  const where: any = {
    companyId,
    productCategory: { name: "Event Tickets" },
  };

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  const cacheKey = buildTenantCacheKey(companyId, "company-tickets", { limit, page, search, sortBy, sortOrder });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const [tickets, totalItems] = await prisma.$transaction([
    prisma.marketplaceListings.findMany({
      where,
      orderBy: { [sortBy]: sortOrder },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        name: true,
        sellingPrice: true,
        quantity: true,
      },
    }),
    prisma.marketplaceListings.count({ where }),
  ]);

  const formatted = tickets.map(t => {
    const sold = Math.floor(t.quantity * 0.6); // placeholder
    return {
      id: t.id,
      eventName: "Associated Event Name (Needs lookup)",
      type: t.name,
      price: t.sellingPrice,
      quantity: t.quantity,
      sold,
      remaining: t.quantity - sold,
    };
  });

  try {
    await cacheSet(cacheKey, formatted, 60);
  } catch (e) {}

  return formatResponse(true, {
    tickets: formatted,
    totalItems,
    totalPages: Math.ceil(totalItems / limit),
    currentPage: page,
  });
});

// --------------------
// POST
// --------------------

export const POST = withApiHandler(async (request, context: any) => {
  const params = context?.params || {};
  const { adminSlug } = params;
  const parsedBody = await parseJsonBody(request, adminPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;

  const {
    eventId,
    type,
    description,
    price,
    quantity,
    isAvailable = true,
  } = body;

  if (!eventId || !type || price === undefined || quantity === undefined) {
    return formatResponse(false, null, "Missing required fields", 400);
  }

  const parsedPrice = toFloat(price);
  const parsedQty = toInt(quantity);

  if (parsedPrice === undefined || parsedQty === undefined || parsedQty < 0) {
    return formatResponse(false, null, "Invalid price or quantity", 400);
  }

  const companyId = context.companyId || context.user?.companyId || (adminSlug ? await getCompanyId(adminSlug) : null);
  if (!companyId) {
    return formatResponse(false, null, "Company not found", 404);
  }

  const ticket = await prisma.$transaction(async (tx) => {
    const category =
      (await tx.productCategory.findFirst({
        where: { name: "Event Tickets", companyId },
        select: { id: true, name: true },
      })) ??
      (await tx.productCategory.create({
        data: {
          name: "Event Tickets",
          slug: "event-tickets",
          description: "Category for all event tickets.",
          longDescription: "Category for all event tickets.",
          seoTitle: "Event Tickets",
          seoDescription: "Event Tickets",
          metaKeywords: ["event", "tickets"],
          sortOrder: 100,
          visible: true,
          createdBy: "admin", // TODO: replace with actual admin user ID
          updatedBy: "admin",
          status: "ACTIVE",
          allBrands: [],
          tags: [],
          subcategories: {},
          imageAlt: "Event Tickets",
          productCount: 0,
          isFeatured: false,
          showInHomepage: false,
          attributes: {},
          localization: {},
          companyId: companyId,
        },
        select: { id: true, name: true },
      }));

    const product = await tx.marketplaceListings.create({
      data: {
        companyId,
        name: type,
        description: description || `Ticket for ${type}`,
        sellingPrice: parsedPrice,
        buyingPrice: parsedPrice,
        finalPrice: parsedPrice,
        quantity: parsedQty,
        isAvailable,
        productCategoryId: category.id,
        category: category.name,
        sellerType: "COMPANY",
        images: [],
        tags: [],
        subCategory: {},
      },
    });

    await tx.productCategory.update({
      where: { id: category.id },
      data: { productCount: { increment: 1 } },
    });

    try {
      await cacheDel(`tenant:${companyId}:company-tickets:*`);
      await cacheDel(`admin:company-tickets:*`);
    } catch (e) {}

    return product;
  });

  return formatResponse(true, ticket, "Ticket type created successfully", 201);
});
