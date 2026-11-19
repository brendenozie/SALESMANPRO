// typescript
// app/api/product/route.ts
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function createProduct(req: Request, context: any) {
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const {
    name,
    description,
    category,
    tags,
    price,
    productCategoryId,
  } = body;

  // Validate required fields
  if (!name || !price || !companyId) {
    return formatResponse(
      false,
      null,
      "Missing required fields: name, price, or companyId",
      400
    );
  }

  // Validate price
  const parsedPrice = parseFloat(price);
  if (isNaN(parsedPrice)) {
    return formatResponse(false, null, "Invalid number format for price", 400);
  }

  // Validate optional fields
  const parsedTags = Array.isArray(tags) ? tags : [];

  try {
    const result = await prisma.product.create({
      data: {
        name,
        description,
        category,
        tags: parsedTags,
        finalPrice: parsedPrice,
        companyId,
        productCategoryId,
      },
    });

    return formatResponse(true, result, "Product created successfully", 201);
  } catch (error: any) {
    console.error("Error creating product:", error);
    return NextResponse.json(
      { message: "Internal server error", error: "Internal server error" },
      { status: 500 }
    );
  }
}

export const POST = withApiHandler(createProduct);

