import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_CLINICAL_ROLES,
  HEALTHCARE_STAFF_ROLES,
  resolveScopedCompanyId,
} from "@/lib/healthcare/auth";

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
  { requiredPermissions: ["healthcare.manage"], companyRecords: { patientId: "patient", encounterId: "clinicalEncounter", appointmentId: "appointment", doctorId: ["doctor", "user", "staffProfile"] } },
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

    const patientRecord = patientId
      ? await prisma.patient.findUnique({
          where: { id: patientId },
          select: { id: true, userId: true, user: { select: { companyId: true } } },
        })
      : await prisma.patient.findUnique({
          where: { userId: patientUserId },
          select: { id: true, userId: true, user: { select: { companyId: true } } },
        });

    if (!patientRecord || patientRecord.user?.companyId !== companyId) {
      return formatResponse(false, null, "Forbidden: Patient not found in clinic", 403);
    }

    const sampleCode = `LAB-${Date.now().toString(36).toUpperCase()}`;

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
  { requiredPermissions: ["healthcare.manage"], companyRecords: { patientId: "patient", encounterId: "clinicalEncounter", appointmentId: "appointment", doctorId: ["doctor", "user", "staffProfile"] } },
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

    // Verification gate: only clinical/admin roles can mark VERIFIED
    if (status === "VERIFIED") {
      const roleUpper = (context.user?.role || "").toUpperCase();
      if (!["ADMIN", "SUPER_ADMIN", "DOCTOR", "STAFF", "STAFF_MEMBER"].includes(roleUpper)) {
        return formatResponse(false, null, "Forbidden: Not authorized to verify lab results", 403);
      }
      if (!existing.results && !results) {
        return formatResponse(
          false,
          null,
          "Cannot verify lab order without recorded results",
          400,
        );
      }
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

    return formatResponse(true, updated, "Lab order updated successfully", 200);
  },
  { requiredPermissions: ["healthcare.manage"], companyRecords: { patientId: "patient", encounterId: "clinicalEncounter", appointmentId: "appointment", doctorId: ["doctor", "user", "staffProfile"] } },
);
