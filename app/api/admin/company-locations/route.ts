import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from 'next/server';
import prisma from "@/server/db/prismadb";
import { withApiHandler } from '@/lib/hooks/withApiHandler';
import { Prisma } from '@prisma/client';
import { formatResponse } from "@/lib/formatResponse";


import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function handlePost(request: Request) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const { locationId, ...overrides } = body;

  if (!companyId || !locationId) {
    return NextResponse.json({ message: 'Company ID and Location ID are required.' }, { status: 400 });
  }

  try {
    const newRecord = await prisma.companyLocation.create({
      data: {
        companyId,
        locationId,
        ...overrides,
        latitudeOverride: overrides.latitudeOverride ? parseFloat(overrides.latitudeOverride) : null,
        longitudeOverride: overrides.longitudeOverride ? parseFloat(overrides.longitudeOverride) : null,
        sortOrder: overrides.sortOrder ?? 0,
        visible: overrides.visible ?? true,
      },
      select: {
        id: true,
        displayName: true,
        location: {
          select: { name: true, addressLine1: true }
        }
      }
    });

    try {
      await cacheDel(`tenant:${companyId}:company-locations:*`);
      await cacheDel(`admin:company-locations:*`);
    } catch (e) {}
    return NextResponse.json(newRecord, { status: 201 });
  } catch (error) {
    // Catch unique constraint violation (P2002)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ message: 'This location is already associated with this company.' }, { status: 409 });
    }
    throw error;
  }
}


async function handleGet(request: Request) {
  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get('companyId');

  if (!companyId) {
    return NextResponse.json({ message: 'Company ID is required.' }, { status: 400 });
  }

  const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
  const limit = Math.min(100, parseInt(searchParams.get('limit') || '10'));
  const skip = (page - 1) * limit;

  const where: Prisma.CompanyLocationWhereInput = { 
    companyId,
    ...(searchParams.has('visible') && { visible: searchParams.get('visible') === 'true' })
  };

  // OPTIMIZATION: Parallelize data fetch and count
  
  const cacheKey = buildTenantCacheKey(companyId, "company-locations", { limit, page });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const [data, totalItems] = await Promise.all([
    prisma.companyLocation.findMany({
      where,
      skip,
      take: limit,
      orderBy: { [searchParams.get('sortBy') || 'sortOrder']: searchParams.get('sortOrder') === 'desc' ? 'desc' : 'asc' },
      select: {
        id: true,
        displayName: true,
        visible: true,
        sortOrder: true,
        location: {
          select: { id: true, name: true, city: true }
        }
      }
    }),
    prisma.companyLocation.count({ where }),
  ]);

  try {
    if (data) {
      await cacheSet(cacheKey, {
        data,
        pagination: {
          totalItems,
          totalPages: Math.ceil(totalItems / limit),
          currentPage: page,
          itemsPerPage: limit,
        },
      }, 60);
    }
  } catch (e) {}

  return NextResponse.json({
    data,
    pagination: {
      totalItems,
      totalPages: Math.ceil(totalItems / limit),
      currentPage: page,
      itemsPerPage: limit,
    },
  });
}

export const POST = withApiHandler(handlePost);
export const GET = withApiHandler(handleGet);
// import { NextResponse } from 'next/server';
