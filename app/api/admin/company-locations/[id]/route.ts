import { writableFields } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from 'next/server';
import prisma from "@/server/db/prismadb"; 
import { withApiHandler } from '@/lib/hooks/withApiHandler';
import { Prisma } from '@prisma/client';
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const DEFAULT_SELECT = {
  id: true,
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
    }
  }
};

async function handleGet(_req: Request, context: { params: { id: string } }) {
  
  const cacheKey = buildTenantCacheKey(context.params.id, "company-locations", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const companyLocation = await prisma.companyLocation.findUnique({
    where: { id: context.params.id },
    select: DEFAULT_SELECT,
  });

  if (!companyLocation) {
    return NextResponse.json({ message: 'Company location association not found.' }, { status: 404 });
  }
  
  try {
    if (companyLocation) {
      await cacheSet(cacheKey, companyLocation, 60);
    }
  } catch (e) {}

  return NextResponse.json(companyLocation);
}


async function handlePatch(request: Request, context: { params: { id: string } }) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const cacheKey = buildTenantCacheKey(id, "company-locations", {});

  // Guard against illegal updates
  const forbidden = ['id', 'companyId', 'locationId'];
  
  if (forbidden.some(key => key in body)) {
    return NextResponse.json({ message: `Cannot update ${forbidden.join(', ')}.` }, { status: 400 });
  }

  try {
    const updated = await prisma.companyLocation.update({
      where: { id },
      data: {
        ...writableFields("companyLocation", body),
        // Convert to float only if provided, otherwise leave as undefined to skip update
        latitudeOverride: body.latitudeOverride !== undefined ? parseFloat(body.latitudeOverride) : undefined,
        longitudeOverride: body.longitudeOverride !== undefined ? parseFloat(body.longitudeOverride) : undefined,
      },
      select: DEFAULT_SELECT,
    });

    try { await cacheDel(cacheKey); } catch (e) {}
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ message: 'Company location association not found.' }, { status: 404 });
    }
    throw error;
  }
}


async function handleDelete(_req: Request, context: { params: { id: string } }) {
  const searchParams = new URL(_req.url).searchParams;
    const companyId = context.companyId || searchParams.get('companyId');
  const cacheKey = `admin:company-locations:${companyId || 'global'}:*`;
  try {
    await prisma.companyLocation.delete({ where: { id: context.params.id } });
    const cacheKey = buildTenantCacheKey(context.params.id, "company-locations", {});
    try { await cacheDel(cacheKey); } catch (e) {}
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ message: 'Company location association not found.' }, { status: 404 });
    }
    throw error;
  }
}

export const GET = withApiHandler(handleGet, { requireAuth: true, requireTenant: true, requiredPermissions: ["settings.store", "settings.company", "products.view", "services.view", "cms.view"], companyRecords: { id: "companyLocation", locationId: "location" } });
export const PATCH = withApiHandler(handlePatch, { requireAuth: true, requireTenant: true, requiredPermissions: ["settings.store", "settings.company"], companyRecords: { id: "companyLocation", locationId: "location" } });
export const DELETE = withApiHandler(handleDelete, { requireAuth: true, requireTenant: true, requiredPermissions: ["settings.store", "settings.company"], companyRecords: { id: "companyLocation", locationId: "location" } });
// import { NextResponse } from 'next/server';
