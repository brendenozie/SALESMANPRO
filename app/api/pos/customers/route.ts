import { NextResponse } from "next/server";
import { searchPOSCustomers, createPOSCustomer } from "@/lib/pos/posCustomerService";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const createPosCustomerSchema = z
  .object({
    name: z.string().trim().min(1, "Customer name is required").max(120),
    phone: z.string().trim().max(30).optional(),
    email: z.string().trim().email().optional().or(z.literal("")),
    address: z.string().trim().max(500).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .passthrough();

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  async (req: Request, context) => {
    try {
      const { searchParams } = new URL(req.url);
      const companyId = context.companyId;
      const query = searchParams.get("query") || "";
      const rawLimit = parseInt(searchParams.get("limit") || "20", 10);
      const limit = Math.min(100, Math.max(1, isNaN(rawLimit) ? 20 : rawLimit));

      if (!companyId) {
        return formatResponse(false, null, "Authorized companyId is required", 400);
      }

      const customers = await searchPOSCustomers({
        companyId,
        query,
        limit,
      });

      return formatResponse(true, customers, "Customers retrieved successfully", 200);
    } catch (error: any) {
      console.error("[POS_CUSTOMERS_GET_ERROR]", error);
      return formatResponse(false, null, "Failed to search customers", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view", "pos.access", "pos.create_sale", "orders.create"] },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const parsedBody = await parseJsonBody(req, createPosCustomerSchema);
      if (!parsedBody.success) return parsedBody.response;
      const body = parsedBody.data as any;
      const companyId = context.companyId;
      const { name, phone, email, address, notes } = body;

      if (!companyId || !name) {
        return formatResponse(
          false,
          null,
          "Missing required fields: companyId and name",
          400,
        );
      }

      const result = await createPOSCustomer({
        companyId,
        name,
        phone,
        email,
        address,
        notes,
      });

      if (result.duplicate) {
        return formatResponse(
          true,
          result,
          result.message || "Customer already exists",
          200,
        );
      }

      return formatResponse(true, result, "Customer created successfully", 201);
    } catch (error: any) {
      console.error("[POS_CUSTOMERS_POST_ERROR]", error);
      return formatResponse(false, null, "Failed to create customer", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.create", "pos.access", "pos.create_sale", "orders.create"] },
);
