import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { DEVICE_EDITORS, DEVICE_READERS } from "@/lib/devices/access";
import { requireStaffOf } from "@/lib/rbac/requireStaffOf";
import { isValidObjectId } from "@/lib/auth/tenantScope";

const requestPayloadSchema = z.object({}).passthrough();
/**
 * GET /api/devices/printers
 * List registered printers for a company / store
 */
export const GET = withApiHandler(async (req: NextRequest, context) => {
  try {
    const { searchParams } = new URL(req.url);
    const storeId = searchParams.get("storeId");
    const deviceId = searchParams.get("deviceId");

    const targetCompanyId = context.companyId;

    if (!targetCompanyId) {
      return formatResponse(false, null, "companyId or slug is required", 400);
    }

    const whereClause: any = { companyId: targetCompanyId };
    if (storeId) {
      whereClause.OR = [{ storeId }, { storeId: null }];
    }

    const printers = await (prisma as any).storePrinter.findMany({
      where: whereClause,
      take: 100,
      include: {
        assignments: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return formatResponse(true, printers, "Printers retrieved successfully", 200);
  } catch (error: any) {
    console.error("[Devices/Printers GET] Error:", error);
    return formatResponse(false, null, "Failed to fetch printers", 500);
  }
}, { requireAuth: true, requireTenant: true, companyFromSlug: true, requiredPermissions: DEVICE_READERS });

/**
 * POST /api/devices/printers
 * Register or update a printer
 */
export const POST = withApiHandler(async (req: NextRequest, context) => {
  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      id,
      storeId,
      deviceId,
      name,
      connectionType,
      address,
      port,
      paperWidth = "80mm",
      baudRate,
      isDefault = false,
      capabilities,
    } = body;

    const targetCompanyId = context.companyId;

    if (!targetCompanyId || !name || !connectionType || !address) {
      return formatResponse(false, null, "companyId, name, connectionType, and address are required", 400);
    }

    // If marked as default, clear previous default receipt printers in this store
    if (isDefault) {
      await (prisma as any).storePrinter.updateMany({
        where: {
          companyId: targetCompanyId,
          ...(storeId ? { storeId } : {}),
          isDefault: true,
        },
        data: { isDefault: false },
      });
    }

    let printer;
    if (id) {
      const own = await (prisma as any).storePrinter.findFirst({ where: { id, companyId: targetCompanyId }, select: { id: true } });
      if (!own) return formatResponse(false, null, "Printer not found", 404);
      printer = await (prisma as any).storePrinter.update({
        where: { id },
        data: {
          name,
          connectionType,
          address,
          port: port ? parseInt(port, 10) : null,
          paperWidth,
          baudRate: baudRate ? parseInt(baudRate, 10) : null,
          isDefault: !!isDefault,
          storeId: storeId || null,
          deviceId: deviceId || null,
          capabilities: capabilities || undefined,
        },
      });
    } else {
      // Check if address already registered for this company
      const existing = await (prisma as any).storePrinter.findFirst({
        where: {
          companyId: targetCompanyId,
          address,
        },
      });

      if (existing) {
        printer = await (prisma as any).storePrinter.update({
          where: { id: existing.id },
          data: {
            name,
            connectionType,
            port: port ? parseInt(port, 10) : null,
            paperWidth,
            baudRate: baudRate ? parseInt(baudRate, 10) : null,
            isDefault: isDefault ?? existing.isDefault,
            storeId: storeId || existing.storeId,
            deviceId: deviceId || existing.deviceId,
            capabilities: capabilities || existing.capabilities,
          },
        });
      } else {
        printer = await (prisma as any).storePrinter.create({
          data: {
            companyId: targetCompanyId,
            storeId: storeId || null,
            deviceId: deviceId || null,
            name,
            connectionType,
            address,
            port: port ? parseInt(port, 10) : null,
            paperWidth,
            baudRate: baudRate ? parseInt(baudRate, 10) : null,
            isDefault: !!isDefault,
            capabilities: capabilities || { autoCut: true, openCashDrawer: false },
          },
        });
      }
    }

    return formatResponse(true, printer, "Printer saved successfully", 200);
  } catch (error: any) {
    console.error("[Devices/Printers POST] Error:", error);
    return formatResponse(false, null, error?.message || "Failed to save printer", 500);
  }
}, { requireAuth: true, requireTenant: true, companyFromSlug: true, requiredPermissions: DEVICE_EDITORS });

/**
 * DELETE /api/devices/printers
 * Remove a registered printer
 */
export const DELETE = withApiHandler(async (req: NextRequest, context) => {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return formatResponse(false, null, "Printer id is required", 400);
    }

    // The page sends only the printer id, so its own company is the one to check.
    const printer = isValidObjectId(id)
      ? await (prisma as any).storePrinter.findUnique({ where: { id }, select: { companyId: true } })
      : null;
    if (!printer) return formatResponse(false, null, "Printer not found", 404);
    const staff = await requireStaffOf(context.user, printer.companyId, DEVICE_EDITORS);
    if (!staff.ok) return formatResponse(false, null, staff.error, staff.status);

    await (prisma as any).storePrinter.delete({
      where: { id },
    });

    return formatResponse(true, { id }, "Printer deleted successfully", 200);
  } catch (error: any) {
    console.error("[Devices/Printers DELETE] Error:", error);
    return formatResponse(false, null, error?.message || "Failed to delete printer", 500);
  }
}, { requireAuth: true });
