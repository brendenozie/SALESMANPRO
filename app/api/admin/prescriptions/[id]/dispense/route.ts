import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { HEALTHCARE_STAFF_ROLES } from "@/lib/healthcare/auth";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(
  async (
    request: Request,
    context: any,
  ) => {
    const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const companyId = context.companyId || context.user?.companyId;
    const user = context.user;
    const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";
    const raw_body = await request.json().catch(() => ({}));
    const parsed_body = portalPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
    const body = parsed_body.data as any;
    const { inventoryItemId, quantity = 1, generateInvoice = false, amount = 0 } = body;

    const prescription = await prisma.prescription.findUnique({
      where: { id },
      include: {
        patient: { select: { id: true, userId: true } },
      },
    });

    if (!prescription) {
      return formatResponse(false, null, "Prescription not found", 404);
    }
    if (!isSuperAdmin && companyId && prescription.companyId !== companyId) {
      return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
    }
    if (prescription.status === "DISPENSED") {
      return formatResponse(false, null, "Prescription is already dispensed", 409);
    }
    if (prescription.status === "CANCELED" || prescription.status === "EXPIRED") {
      return formatResponse(
        false,
        null,
        `Cannot dispense prescription with status ${prescription.status}`,
        400,
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      let updatedInventory = null;
      if (inventoryItemId) {
        const inv = await tx.inventoryItem.findUnique({
          where: { id: inventoryItemId },
          select: { id: true, companyId: true, quantity: true },
        });
        if (!inv || inv.companyId !== prescription.companyId) {
          throw new Error("FORBIDDEN_INVENTORY");
        }
        const qtyToDeduct = Math.max(1, Number(quantity) || 1);
        if ((inv.quantity ?? 0) < qtyToDeduct) {
          throw new Error("INSUFFICIENT_STOCK");
        }
        updatedInventory = await tx.inventoryItem.update({
          where: { id: inv.id },
          data: { quantity: { decrement: qtyToDeduct } },
        });
      }

      const updatedRx = await tx.prescription.update({
        where: { id },
        data: { status: "DISPENSED" },
      });

      let createdInvoice = null;
      if (generateInvoice && Number(amount) > 0 && prescription.patient?.userId) {
        createdInvoice = await tx.patientInvoices.create({
          data: {
            patientId: prescription.patient.userId,
            companyId: prescription.companyId,
            amount: Number(amount),
            status: "PENDING",
            items: [
              {
                description: `Medication: ${prescription.medication} (${prescription.dosage})`,
                quantity: Math.max(1, Number(quantity) || 1),
                amount: Number(amount),
              },
            ],
            notes: `Auto-generated from Rx ${prescription.id}`,
          },
        });
      }

      return { updatedRx, updatedInventory, createdInvoice };
    });

    try {
      await cacheDel(`tenant:${prescription.companyId}:prescriptions:*`);
      await cacheDel(`tenant:${prescription.companyId}:health-inventory:*`);
      await cacheDel(`tenant:${prescription.companyId}:health-billing:*`);
    } catch (e) { }

    return formatResponse(true, result, "Prescription dispensed successfully", 200);
  },
  { allowedRoles: HEALTHCARE_STAFF_ROLES },
);
