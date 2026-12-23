import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";

const createSupplierSchema = z.object({
  name: z.string().trim().min(1, "Supplier name is required"),
  contactPerson: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  address: z.string().optional(),
  taxPin: z.string().optional(),
  category: z.string().optional(),
  paymentTerms: z.string().optional(),
  notes: z.string().optional(),
});

export const GET = withApiHandler(
  async (req: Request, context) => {
    try {
      const { searchParams } = new URL(req.url);
      const targetCompanyId = context.companyId;
      const search = searchParams.get("search");

      if (!targetCompanyId) {
        return formatResponse(false, null, "Authorized companyId is required", 400);
      }

      const where: any = { companyId: targetCompanyId };
      if (search?.trim()) {
        where.OR = [
          { name: { contains: search.trim(), mode: "insensitive" } },
          { contactPerson: { contains: search.trim(), mode: "insensitive" } },
          { email: { contains: search.trim(), mode: "insensitive" } },
          { category: { contains: search.trim(), mode: "insensitive" } },
        ];
      }

      const suppliers = await prisma.supplier.findMany({
        where,
        include: {
          _count: {
            select: { purchaseOrders: true, bills: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      });

      return formatResponse(true, suppliers, "Suppliers fetched successfully", 200);
    } catch (error: any) {
      console.error("Fetch suppliers error:", error);
      return formatResponse(false, null, "Failed to fetch suppliers", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["inventory.view", "inventory.edit", "inventory.adjust"] },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const targetCompanyId = context.companyId;
      if (!targetCompanyId) {
        return formatResponse(false, null, "Authorized companyId is required", 400);
      }

      const parsed = await parseJsonBody(req, createSupplierSchema);
      if (!parsed.success) return parsed.response;

      const {
        name,
        contactPerson,
        email,
        phone,
        address,
        taxPin,
        category = "General",
        paymentTerms = "Net 30",
        notes,
      } = parsed.data;

      const supplier = await prisma.supplier.create({
        data: {
          companyId: targetCompanyId,
          name,
          contactPerson: contactPerson || null,
          email: email || null,
          phone: phone || null,
          address: address || null,
          taxPin: taxPin || null,
          category,
          paymentTerms,
          notes: notes || null,
        },
      });

      return formatResponse(true, supplier, "Supplier created successfully", 201);
    } catch (error: any) {
      console.error("Create supplier error:", error);
      return formatResponse(false, null, "Failed to create supplier", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["inventory.create", "inventory.edit"] },
);
