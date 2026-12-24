import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { recordClinicalAccess } from "@/lib/healthcare/audit";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(
  async (
    request: Request,
    context: any,
  ) => {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const companyId = context.companyId || context.user?.companyId;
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
    if (!companyId || prescription.companyId !== companyId) {
      return formatResponse(false, null, "Prescription not found", 404);
    }
    if (prescription.expiryDate && prescription.expiryDate.getTime() + 86_400_000 < Date.now()) {
      return formatResponse(false, null, "This prescription has expired", 400);
    }
    const qtyToDeduct = Number(quantity);
    if (!Number.isInteger(qtyToDeduct) || qtyToDeduct < 1) {
      return formatResponse(false, null, "Quantity must be a whole number of at least 1", 400);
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

    const work = prisma.$transaction(async (tx) => {
      // Read again inside the transaction, so two pharmacists cannot both dispense it.
      const live = await tx.prescription.findUnique({ where: { id }, select: { status: true } });
      if (live?.status !== prescription.status) throw new Error("ALREADY_DISPENSED");
      let updatedInventory = null;
      if (inventoryItemId) {
        const inv = await tx.inventoryItem.findUnique({
          where: { id: inventoryItemId },
          select: { id: true, companyId: true, quantity: true },
        });
        if (!inv || inv.companyId !== prescription.companyId) {
          throw new Error("FORBIDDEN_INVENTORY");
        }
        if ((inv.quantity ?? 0) < qtyToDeduct) {
          throw new Error("INSUFFICIENT_STOCK");
        }
        updatedInventory = await tx.inventoryItem.update({
          where: { id: inv.id },
          data: { quantity: { decrement: qtyToDeduct } },
        });
        await tx.inventoryLog.create({
          data: { inventoryId: inv.id, action: "DISPENSED", quantity: -qtyToDeduct, details: `Prescription ${id}`, userId: context.user?.id || null },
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
                quantity: qtyToDeduct,
                amount: Number(amount),
              },
            ],
            notes: `Auto-generated from Rx ${prescription.id}`,
          },
        });
      }

      return { updatedRx, updatedInventory, createdInvoice };
    });
    const result = await work.catch((error: any) => {
      const known: Record<string, [string, number]> = {
        INSUFFICIENT_STOCK: ["There is not enough stock to dispense this quantity", 409],
        FORBIDDEN_INVENTORY: ["The selected stock item was not found", 404],
        ALREADY_DISPENSED: ["Prescription is already dispensed", 409],
      };
      const hit = known[error?.message] || (error?.code === "P2034" ? known.ALREADY_DISPENSED : null);
      if (!hit) throw error;
      return { failure: formatResponse(false, null, hit[0], hit[1]) };
    });
    if ("failure" in result) return result.failure;
    await recordClinicalAccess(context, "PRESCRIPTION_DISPENSED", { prescriptionId: id, patientId: prescription.patient?.id });

    try {
      await cacheDel(`tenant:${prescription.companyId}:prescriptions:*`);
      await cacheDel(`tenant:${prescription.companyId}:health-inventory:*`);
      await cacheDel(`tenant:${prescription.companyId}:health-billing:*`);
    } catch (e) { }

    return formatResponse(true, result, "Prescription dispensed successfully", 200);
  },
  { requiredPermissions: ["healthcare.manage", "healthcare.pharmacy"], companyRecords: { id: "prescription", inventoryItemId: "inventoryItem" } },
);
