// app/api/client/[clientId]/requests/route.ts
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { verifyAuth } from "@/lib/verifyAuth";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
/**
 * API route to create a new product request from a client.
 */
async function postHandler(req: Request) {
  // 1. Authentication Check
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  // 2. Read and Parse JSON body
  let body;
  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    body = parsed_body.data as any;
  } catch (error) {
    return formatResponse(false, null, "Invalid JSON body provided.", 400);
  }

  const { clientId, productId, quantity, salesAgentId } = body;

  // 3. Validation
  if (
    !clientId ||
    !productId ||
    !quantity ||
    typeof quantity !== "number" ||
    quantity <= 0
  ) {
    return formatResponse(
      false,
      null,
      "Invalid or missing request data. Required fields: clientId (string), productId (string), and quantity (positive number).",
      400
    );
  }

  try {
    const data: any = {
      requesterId: clientId,
      requestedByType: "CLIENT",
      product: { connect: { id: productId } },
      quantity,
      status: "PENDING",
    };

    // Add salesAgent if provided
    if (salesAgentId) {
      data.salesAgent = { connect: { id: salesAgentId } };
    }

    // 4. Create product request
    const productRequest = await prisma.request.create({ data });

    // 5. Success Response
    return formatResponse(
      true,
      {
        requestId: productRequest.id,
        productId: productRequest.productId,
        clientId: productRequest.requesterId,
        quantity: productRequest.quantity,
        salesAgentId: salesAgentId ?? null,
        status: productRequest.status,
        createdAt: productRequest.createdAt,
      },
      "Product request created successfully.",
      201
    );
  } catch (error: any) {
    console.error("❌ Error creating product request:", error);

    // 6. Error Response
    return formatResponse(
      false,
      null,
      "An error occurred while creating the product request.",
      500
    );
  }
}

export const POST = withApiHandler(postHandler);
