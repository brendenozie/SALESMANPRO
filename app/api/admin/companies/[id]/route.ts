import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { Prisma } from "@prisma/client";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

const DEFAULT_SELECT = {
  id: true,
  companyId: true,
  displayName: true,
  addressLine1Override: true,
  cityOverride: true,
  stateOverride: true,
  postalCodeOverride: true,
  sortOrder: true,
  visible: true,
  location: {
    select: {
      id: true,
      name: true,
      addressLine1: true,
      city: true,
    },
  },
};

async function handleGet(_req: Request, context: any) {
  const { id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";
  const cacheKey = buildTenantCacheKey(context.companyId || "super-admin", "company-locations", { id });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch {}

  const companyLocation = await prisma.companyLocation.findUnique({
    where: { id },
    select: DEFAULT_SELECT,
  });

  if (!companyLocation) {
    return NextResponse.json({ message: "Company location association not found." }, { status: 404 });
  }

  if (!isSuperAdmin && companyLocation.companyId !== context.companyId) {
    return formatResponse(false, null, "Access denied: Location belongs to another company", 403);
  }

  try {
    await cacheSet(cacheKey, companyLocation, 60);
  } catch {}

  return NextResponse.json(companyLocation);
}

async function handlePatch(request: Request, context: any) {
  const { id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  const forbidden = ["id", "companyId", "locationId"];
  if (forbidden.some((key) => key in body)) {
    return NextResponse.json({ message: `Cannot update ${forbidden.join(", ")}.` }, { status: 400 });
  }

  const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";
  const existing = await prisma.companyLocation.findUnique({
    where: { id },
    select: { id: true, companyId: true },
  });

  if (!existing) {
    return NextResponse.json({ message: "Company location association not found." }, { status: 404 });
  }
  if (!isSuperAdmin && existing.companyId !== context.companyId) {
    return formatResponse(false, null, "Access denied: Location belongs to another company", 403);
  }

  try {
    const updated = await prisma.companyLocation.update({
      where: { id },
      data: {
        ...body,
        latitudeOverride: body.latitudeOverride !== undefined ? parseFloat(body.latitudeOverride) : undefined,
        longitudeOverride: body.longitudeOverride !== undefined ? parseFloat(body.longitudeOverride) : undefined,
      },
      select: DEFAULT_SELECT,
    });

    try {
      await cacheDel(buildTenantCacheKey(existing.companyId, "company-locations", { id }));
    } catch {}
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ message: "Company location association not found." }, { status: 404 });
    }
    throw error;
  }
}

async function handleDelete(_req: Request, context: any) {
  const { id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";
  const existing = await prisma.companyLocation.findUnique({
    where: { id },
    select: { id: true, companyId: true },
  });

  if (!existing) {
    return NextResponse.json({ message: "Company location association not found." }, { status: 404 });
  }
  if (!isSuperAdmin && existing.companyId !== context.companyId) {
    return formatResponse(false, null, "Access denied: Location belongs to another company", 403);
  }

  try {
    await prisma.companyLocation.delete({ where: { id } });
    try {
      await cacheDel(buildTenantCacheKey(existing.companyId, "company-locations", { id }));
    } catch {}
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ message: "Company location association not found." }, { status: 404 });
    }
    throw error;
  }
}

export const GET = withApiHandler(handleGet, { requireAuth: true, requireTenant: true });
export const PATCH = withApiHandler(handlePatch, {
  requireAuth: true,
  requireTenant: true,
  allowedRoles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
});
export const DELETE = withApiHandler(handleDelete, {
  requireAuth: true,
  requireTenant: true,
  allowedRoles: ["ADMIN", "SUPER_ADMIN"],
});
