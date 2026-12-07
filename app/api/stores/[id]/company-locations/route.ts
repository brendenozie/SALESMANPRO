import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { formatResponse } from "@/lib/formatResponse";
import { verifyAuth } from "@/lib/verifyAuth";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { buildStoreOwnershipWhere } from "@/lib/stores/store-domain";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();

// GET: Retrieve all CompanyLocation records for a specific store
async function getHandler(
  req: Request,
  context: { params: { id?: string; storeId?: string }; user?: any }
) {
  const { params } = context;
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  const storeId = params?.id || params?.storeId || "";
  if (!isValidObjectId(storeId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const cacheKey = `store:${storeId}:companyLocations`;

  const company = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(storeId, actor),
    select: { id: true },
  });

  if (!company) {
    return formatResponse(false, null, "Store not found or unauthorized", 404);
  }

  try {
    const cached = await cacheGet(cacheKey);
    if (cached)
      return formatResponse(
        true,
        cached,
        "Company locations retrieved from cache",
        200
      );
  } catch (e) {
    console.error("Failed to retrieve company locations from cache:", e);
  }

  try {
    const companyLocations = await prisma.companyLocation.findMany({
      where: { companyId: storeId },
      include: {
        location: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            addressLine1: true,
            addressLine2: true,
            city: true,
            state: true,
            postalCode: true,
            country: true,
            latitude: true,
            longitude: true,
            seoTitle: true,
            seoDescription: true,
            metaKeywords: true,
            sortOrder: true,
            visible: true,
            createdAt: true,
            updatedAt: true,
            createdBy: true,
            updatedBy: true,
            status: true,
            parentId: true,
            localization: true,
            attributes: true,
          },
        },
      },
      orderBy: { sortOrder: "asc" },
      take: 200,
    });

    try {
      await cacheSet(cacheKey, companyLocations, 300); // Cache for 5 minutes
    } catch (e) {
      console.error("Failed to cache company locations:", e);
    }

    return formatResponse(
      true,
      companyLocations,
      "Company locations retrieved",
      200
    );
  } catch (error: any) {
    console.error("Error retrieving company locations:", error);
    return formatResponse(
      false,
      null,
      "Failed to retrieve company locations",
      500
    );
  }
}

// POST: Create a new CompanyLocation association for a store
async function postHandler(req: Request, context: any) {
  const storeId = context.params?.id || context.params?.storeId;
  if (!isValidObjectId(storeId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  const parsed_body = await parseJsonBody(req, requestPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    locationId,
    displayName,
    addressLine1Override,
    addressLine2Override,
    cityOverride,
    stateOverride,
    postalCodeOverride,
    countryOverride,
    latitudeOverride,
    longitudeOverride,
    sortOrder,
    visible,
  } = body;

  if (!locationId) {
    return formatResponse(false, null, "locationId is required", 400);
  }

  const company = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(storeId, actor),
    select: { id: true },
  });

  if (!company) {
    return formatResponse(false, null, "Store not found or unauthorized", 404);
  }

  const locationExists = await prisma.location.findUnique({
    where: { id: locationId },
    select: { id: true },
  });

  if (!locationExists) {
    return formatResponse(
      false,
      null,
      "Provided locationId does not exist",
      400
    );
  }

  const cacheKey = `store:${storeId}:companyLocations`;

  try {
    const newCompanyLocation = await prisma.companyLocation.create({
      data: {
        company: { connect: { id: storeId } },
        location: { connect: { id: locationId } },
        displayName,
        addressLine1Override,
        addressLine2Override,
        cityOverride,
        stateOverride,
        postalCodeOverride,
        countryOverride,
        latitudeOverride,
        longitudeOverride,
        sortOrder: sortOrder ?? 0,
        visible: visible ?? true,
      },
      include: { location: true },
    });

    try {
      await cacheDel(cacheKey);
    } catch (e) {
      console.error("Failed to invalidate company locations cache:", e);
    }
    return formatResponse(
      true,
      newCompanyLocation,
      "Company location created",
      201
    );
  } catch (error: any) {
    console.error("Error creating company location:", error);
    return formatResponse(
      false,
      null,
      "Failed to create company location",
      500
    );
  }
}

export const GET = withApiHandler(getHandler);
export const POST = withApiHandler(postHandler);
