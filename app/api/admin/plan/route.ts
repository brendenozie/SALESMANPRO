import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { PlanStatus } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { AUTHORITATIVE_PLANS } from "@/lib/subscriptions/subscription-plans";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const createPlanSchema = z.object({
  name: z.string().trim().min(1, "Plan name is required"),
  description: z.string().trim().optional().default(""),
  priceMonthly: z.coerce.number().min(0).optional().default(0),
  priceAnnually: z.coerce.number().min(0).optional().default(0),
  features: z.any().optional().default([]),
  isPopular: z.boolean().optional().default(false),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional().default("ACTIVE"),
  currency: z.string().trim().optional(),
  siteTypePrices: z.any().optional(),
  companyId: z.string().optional(),
});

const DEFAULT_PLATFORM_COMPANY_ID =
  process.env.NEXT_PUBLIC_DEFAULT_COMPANY_ID || "68a4420ea20efd318d51db70";

const getHandler = async (request: Request, context: any) => {
  const { searchParams } = new URL(request.url);
  const role = String(context.user?.role || "").toUpperCase();

  const parsedPage = parseInt(searchParams.get("page") || "1", 10);
  const parsedPerPage = parseInt(searchParams.get("perPage") || "20", 10);
  const page = Math.max(1, Number.isFinite(parsedPage) ? parsedPage : 1);
  const perPage = Math.min(Math.max(1, Number.isFinite(parsedPerPage) ? parsedPerPage : 20), 100);
  const skip = (page - 1) * perPage;

  const requestedCompanyId = searchParams.get("companyId");
  const companyId =
    role === "SUPER_ADMIN"
      ? requestedCompanyId && /^[0-9a-fA-F]{24}$/.test(requestedCompanyId.trim())
        ? requestedCompanyId.trim()
        : context.companyId
      : context.companyId;

  const where: any = {};
  if (companyId && /^[0-9a-fA-F]{24}$/.test(companyId)) {
    where.companyId = companyId;
  }

  const cacheKey = buildTenantCacheKey(companyId || "platform", "plan", { page, perPage });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return NextResponse.json(cached, { status: 200 });
  } catch {}

  let totalItems = await prisma.plan.count({ where });
  let plans = await prisma.plan.findMany({
    skip,
    take: perPage,
    where,
    orderBy: { priceMonthly: "asc" },
  });

  // Optional platform fallback ONLY when explicitly requested (?includePlatformFallback=true)
  if (plans.length === 0 && searchParams.get("includePlatformFallback") === "true") {
    plans = await prisma.plan.findMany({
      skip,
      take: perPage,
      where: {
        OR: [
          { companyId: DEFAULT_PLATFORM_COMPANY_ID },
          { name: { in: ["Ghuba Basic", "Ghuba Starter", "Ghuba Pro", "Ghuba Growth"] } },
        ],
      },
      orderBy: { priceMonthly: "asc" },
    });
    totalItems = plans.length;

    if (plans.length === 0) {
      plans = AUTHORITATIVE_PLANS.map((ap) => ({
        id: ap.id,
        name: ap.name,
        description: ap.tagline,
        priceMonthly: ap.priceMonthly,
        priceAnnually: ap.priceAnnually,
        features: ap.featureGroups.map((g) => g.items).flat(),
        isPopular: ap.isPopular,
        status: PlanStatus.ACTIVE,
        currency: "KES",
        companyId: DEFAULT_PLATFORM_COMPANY_ID,
      })) as any;
      totalItems = plans.length;
    }
  }

  const totalPages = Math.ceil(totalItems / perPage) || 1;

  try {
    await cacheSet(cacheKey, { plans, totalItems, totalPages, currentPage: page, perPage }, 60);
  } catch {}

  return NextResponse.json(
    {
      plans,
      totalItems,
      totalPages,
      currentPage: page,
      perPage,
    },
    { status: 200 },
  );
};

const postHandler = async (request: Request, context: any) => {
  const parsed_data = await parseJsonBody(request, createPlanSchema);
  if (!parsed_data.success) return parsed_data.response;
  const data = parsed_data.data;
  const role = String(context.user?.role || "").toUpperCase();
  const companyId =
    role === "SUPER_ADMIN" ? data.companyId || context.companyId : context.companyId;

  if (!companyId) {
    return NextResponse.json({ message: "Company scope is required." }, { status: 400 });
  }

  const existing = await prisma.plan.findUnique({ where: { name: data.name } });
  if (existing) {
    return NextResponse.json(
      { message: `A plan named "${data.name}" already exists.` },
      { status: 409 },
    );
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { currency: true },
  });

  const newPlan = await prisma.plan.create({
    data: {
      name: data.name,
      description: data.description,
      priceMonthly: data.priceMonthly,
      priceAnnually: data.priceAnnually,
      features: data.features,
      isPopular: data.isPopular,
      status: data.status as PlanStatus,
      currency: data.currency || company?.currency || "KES",
      siteTypePrices: data.siteTypePrices ?? {},
      company: { connect: { id: companyId } },
    },
  });

  try {
    await cacheDel(`tenant:${companyId}:plan:*`);
    await cacheDel(`admin:plan:*`);
  } catch {}

  return NextResponse.json(newPlan, { status: 201 });
};

export const GET = withApiHandler(getHandler, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
});

export const POST = withApiHandler(postHandler, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["SUPER_ADMIN", "ADMIN"],
});
