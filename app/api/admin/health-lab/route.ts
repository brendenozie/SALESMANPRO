import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveScopedCompanyId } from "@/lib/healthcare/auth";
import { ensureClinicPatient } from "@/lib/healthcare/patients";
import { recordClinicalAccess } from "@/lib/healthcare/audit";

import { randomBytes } from "crypto";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const ALLOWED_LAB_STATUSES = [
  "ORDERED",
  "SAMPLE_COLLECTED",
  "PROCESSING",
  "COMPLETED",
  "VERIFIED",
  "CANCELED",
];

export const GET = withApiHandler(
  async (request: Request, context: { companyId?: string }) => {
    const { searchParams } = new URL(request.url);
    const scoped = resolveScopedCompanyId(context.companyId, searchParams.get("companyId"));
    if (scoped.error) return scoped.error;
    const companyId = scoped.companyId;

    const status = searchParams.get("status") || "ALL";
    const patientId = searchParams.get("patientId");
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const whereClause: any = { companyId };
    if (status !== "ALL" && ALLOWED_LAB_STATUSES.includes(status)) {
      whereClause.status = status;
    }
    if (patientId) {
      whereClause.patientId = patientId;
    }

    const orders = await prisma.labOrder.findMany({
      take: 500,
      where: whereClause,
      include: {
        patient: { include: { user: { select: { name: true, phone: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });

    let formatted = orders.map((o) => ({
      id: o.id,
      patientId: o.patientId,
      patientName: o.patient?.user?.name || "Patient",
      patientPhone: o.patient?.user?.phone || "N/A",
      encounterId: o.encounterId,
      appointmentId: o.appointmentId,
      doctorId: o.doctorId,
      testName: o.testName,
      testCategory: o.testCategory,
      sampleCode: o.sampleCode,
      priority: o.priority,
      status: o.status,
      price: o.price,
      results: o.results,
      resultNotes: o.resultNotes || "",
      verifiedAt: o.verifiedAt ? new Date(o.verifiedAt).toISOString() : null,
      createdAt: new Date(o.createdAt).toISOString(),
    }));

    if (search) {
      formatted = formatted.filter(
        (o) =>
          o.patientName.toLowerCase().includes(search) ||
          o.testName.toLowerCase().includes(search) ||
          o.sampleCode.toLowerCase().includes(search),
      );
    }

    return formatResponse(true, formatted, "Lab orders fetched successfully", 200);
  },
  { requiredPermissions: ["healthcare.manage", "healthcare.lab"], companyRecords: { patientId: "patient", encounterId: "clinicalEncounter", appointmentId: "appointment", doctorId: ["doctor", "user", "staffProfile"] } },
);

export const POST = withApiHandler(
  async (request: Request, context: { companyId?: string; user?: any }) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      companyId: bodyCompanyId,
      patientId,
      patientUserId,
      encounterId,
      appointmentId,
      doctorId,
      testName,
      testCategory = "General",
      priority = "ROUTINE",
      price = 0,
      generateInvoice = false,
    } = body;

    const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
    if (scoped.error) return scoped.error;
    const companyId = scoped.companyId;

    if (!context.user?.id) {
      return formatResponse(false, null, "Unauthorized", 401);
    }

    if (!testName?.trim() || (!patientId && !patientUserId)) {
      return formatResponse(
        false,
        null,
        "patient and testName are required",
        400,
      );
    }

    const patientRecord = await ensureClinicPatient(companyId, { patientId, patientUserId });
    if (!patientRecord) {
      return formatResponse(false, null, "Patient not found in clinic", 404);
    }

    const sampleCode = `LAB-${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString("hex").toUpperCase()}`;

    const created = await prisma.$transaction(async (tx) => {
      const order = await tx.labOrder.create({
        data: {
          companyId,
          patientId: patientRecord.id,
          encounterId: encounterId || null,
          appointmentId: appointmentId || null,
          doctorId: doctorId || null,
          orderedByUserId: context.user.id,
          testName: testName.trim(),
          testCategory: testCategory || "General",
          sampleCode,
          priority,
          status: "ORDERED",
          price: Number(price) || 0,
        },
      });

      if (generateInvoice && Number(price) > 0 && patientRecord.userId) {
        await tx.patientInvoices.create({
          data: {
            patientId: patientRecord.userId,
            companyId,
            amount: Number(price),
            status: "PENDING",
            items: [
              {
                description: `Lab Test: ${testName.trim()} (${sampleCode})`,
                quantity: 1,
                amount: Number(price),
              },
            ],
            notes: `Auto-generated from Lab Order ${sampleCode}`,
          },
        });
      }

      return order;
    });

    return formatResponse(true, created, "Lab order created successfully", 201);
  },
  { requiredPermissions: ["healthcare.manage", "healthcare.lab"], companyRecords: { patientId: "patient", encounterId: "clinicalEncounter", appointmentId: "appointment", doctorId: ["doctor", "user", "staffProfile"] } },
);

export const PATCH = withApiHandler(
  async (request: Request, context: { companyId?: string; user?: any }) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { id, status, results, resultNotes, companyId: bodyCompanyId } = body;

    const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
    if (scoped.error) return scoped.error;
    const companyId = scoped.companyId;

    if (!id) {
      return formatResponse(false, null, "Lab order id is required", 400);
    }

    const existing = await prisma.labOrder.findUnique({
      where: { id },
    });
    if (!existing || existing.companyId !== companyId) {
      return formatResponse(false, null, "Forbidden: Lab order not found", 403);
    }

    if (status && !ALLOWED_LAB_STATUSES.includes(status)) {
      return formatResponse(false, null, "Invalid lab status", 400);
    }

    // A verified result is what the patient sees, so it is fixed once verified.
    if (["VERIFIED", "CANCELED"].includes(existing.status)) {
      return formatResponse(false, null, `This lab order is already ${existing.status.toLowerCase()}`, 409);
    }
    if (status === "VERIFIED" && !existing.results && !results) {
      return formatResponse(false, null, "Cannot verify lab order without recorded results", 400);
    }

    const updated = await prisma.labOrder.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(results !== undefined ? { results } : {}),
        ...(resultNotes !== undefined ? { resultNotes } : {}),
        ...(status === "VERIFIED"
          ? {
              verifiedByUserId: context.user?.id || null,
              verifiedAt: new Date(),
            }
          : {}),
      },
    });

    if (status === "VERIFIED") await recordClinicalAccess(context, "LAB_RESULT_VERIFIED", { labOrderId: id, patientId: existing.patientId });
    return formatResponse(true, updated, "Lab order updated successfully", 200);
  },
  { requiredPermissions: ["healthcare.manage", "healthcare.lab"], companyRecords: { patientId: "patient", encounterId: "clinicalEncounter", appointmentId: "appointment", doctorId: ["doctor", "user", "staffProfile"] } },
);
