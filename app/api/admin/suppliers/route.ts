import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
/**
 * GET /api/admin/suppliers
 * Fetch all active suppliers for a company with linked product count
 */
    export const GET = withApiHandler(
      async (_req: NextRequest, context) => {
        try {
          const targetCompanyId = context.companyId!;

          const suppliers = await (prisma as any).supplier.findMany({
            where: {
              companyId: targetCompanyId,
              isActive: true,
            },
            include: {
              _count: {
                select: { products: true },
              },
            },
            orderBy: { name: "asc" },
            take: 200,
          });

            return NextResponse.json({
              success: true,
              data: suppliers.map((s: any) => ({
                id: s.id,
                name: s.name,
                contactName: s.contactName,
                email: s.email,
                phone: s.phone,
                address: s.address,
                notes: s.notes,
                productCount: s._count?.products || 0,
                createdAt: s.createdAt,
              })),
            });
          } catch (err: any) {
            console.error("[SUPPLIERS_GET_ERROR]", err);
            return NextResponse.json({ success: false, error: "Failed to fetch suppliers" }, { status: 500 });
          }
        },
        { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["inventory.view", "inventory.edit", "inventory.adjust", "products.view"] }
);

/**
 * POST /api/admin/suppliers
 * Create or update a supplier
 */
    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const targetCompanyId = context.companyId!;
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;
          const { id, name, contactName, email, phone, address, notes } = body;

          if (!name?.trim()) {
            return NextResponse.json(
              { success: false, error: "Supplier name is required" },
              { status: 400 }
            );
          }

                if(id) {
                  if (!isValidObjectId(id)) {
                    return NextResponse.json({ success: false, error: "Invalid supplier ID" }, { status: 400 });
                  }
                  const existing = await(prisma as any).supplier.findFirst({
                    where: { id, companyId: targetCompanyId },
                    select: { id: true },
                  });
                  if (!existing) {
                    return NextResponse.json({ success: false, error: "Supplier not found" }, { status: 404 });
                  }
                  // Update existing supplier
                  const updated = await(prisma as any).supplier.update({
                    where: { id },
                    data: {
                      name: name.trim(),
                      contactName: contactName?.trim() || null,
                      contactPerson: contactName?.trim() || null,
                      email: email?.trim() || null,
                      phone: phone?.trim() || null,
                      address: address?.trim() || null,
                      notes: notes?.trim() || null,
                      status: "ACTIVE",
                      isActive: true,
                      updatedAt: new Date(),
                    },
                  });

                  return NextResponse.json({
                    success: true,
                    message: "Supplier updated successfully",
                    data: updated,
                  });
                }

    // Create new supplier
    const created = await (prisma as any).supplier.create({
                  data: {
                    company: { connect: { id: targetCompanyId } },
                    name: name.trim(),
                    contactName: contactName?.trim() || null,
                    contactPerson: contactName?.trim() || null,
                    email: email?.trim() || null,
                    phone: phone?.trim() || null,
                    address: address?.trim() || null,
                    notes: notes?.trim() || null,
                    status: "ACTIVE",
                    isActive: true,
                  },
                });

                return NextResponse.json({
                  success: true,
                  message: "Supplier created successfully",
                  data: created,
                });
    } catch (err: any) {
            console.error("[SUPPLIERS_POST_ERROR]", err);
            return NextResponse.json({ success: false, error: "Failed to save supplier" }, { status: 500 });
          }
        },
        { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["inventory.create", "inventory.edit"] }
);

    /**
     * DELETE /api/admin/suppliers?id=...
     * Soft delete supplier
     */
        export const DELETE = withApiHandler(
          async (req: NextRequest, context) => {
            try {
              const companyId = context.companyId!;
              const { searchParams } = new URL(req.url);
              const id = searchParams.get("id");

              if (!id || !isValidObjectId(id)) {
                return NextResponse.json({ success: false, error: "Valid id is required" }, { status: 400 });
              }

              const existing = await (prisma as any).supplier.findFirst({
                where: { id, companyId },
                select: { id: true },
              });
              if (!existing) {
                return NextResponse.json({ success: false, error: "Supplier not found" }, { status: 404 });
              }

              await (prisma as any).supplier.update({
                where: { id },
                data: { isActive: false },
              });

      return NextResponse.json({
            success: true,
            message: "Supplier removed successfully",
          });
      } catch (err: any) {
        console.error("[SUPPLIERS_DELETE_ERROR]", err);
        return NextResponse.json({ success: false, error: "Failed to remove supplier" }, { status: 500 });
      }
    },
    { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["inventory.delete"] }
);
