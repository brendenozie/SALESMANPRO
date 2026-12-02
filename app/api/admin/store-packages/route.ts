import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";
import {
  createStorePackage,
  getPackageAnalytics,
  listStorePackages,
} from "@/lib/packages/packageService";
import { StorePackageType } from "@prisma/client";

const createPackageSchema = z.object({
  name: z.string().min(2).max(160),
  packageType: z.nativeEnum(StorePackageType).default("PRODUCT_BUNDLE"),
  basePrice: z.coerce.number().min(0),
}).passthrough();

async function handleGet(request: Request, context: any) {
  const companyId = context.companyId || context.user?.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context required.", 403);
  }

  const { searchParams } = new URL(request.url);
  const packageType = searchParams.get("packageType") as StorePackageType | null;
  const vertical = searchParams.get("vertical") || undefined;
  const search = searchParams.get("search") || undefined;
  const includeAnalytics = searchParams.get("analytics") === "true";

  const [packages, analytics] = await Promise.all([
    listStorePackages(companyId, {
      packageType: packageType || undefined,
      vertical,
      search,
    }),
    includeAnalytics ? getPackageAnalytics(companyId) : Promise.resolve(null),
  ]);

  return formatResponse(
    true,
    includeAnalytics ? { packages, analytics } : packages,
    "Store packages fetched successfully",
    200,
  );
}

async function handlePost(request: Request, context: any) {
  const companyId = context.companyId || context.user?.companyId;
  const actorUserId = context.user?.id;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context required.", 403);
  }

  const parsed = await parseJsonBody(request, createPackageSchema);
  if (!parsed.success) return parsed.response;

  const pkg = await createStorePackage(companyId, parsed.data as any, actorUserId);
  return formatResponse(true, pkg, "Store package created successfully", 201);
}

export const GET = withApiHandler(handleGet, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.view"],
});

export const POST = withApiHandler(handlePost, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.create"],
});
