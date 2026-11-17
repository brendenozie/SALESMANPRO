import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { roundMoney } from "@/lib/finance/accountingEngine";
import { emitFinanceLegalNotification } from "@/lib/finance/autoPostLedger";

export async function GET(req: Request) {
  try {
    const auth = await authorizeFinanceTenant(req);
    if (!auth.authorized) return auth.response;
    const companyId = auth.companyId;

    const obligations = await prisma.complianceObligation.findMany({
      where: { companyId },
      orderBy: [{ dueDate: "asc" }],
    });

    const now = new Date();
    const overdue = obligations.filter(
      (o) => new Date(o.dueDate) < now && o.status !== "COMPLIANT"
    );
    const overdueCount = overdue.length;

    for (const o of overdue.slice(0, 5)) {
      emitFinanceLegalNotification({
        companyId,
        title: `Overdue Compliance Obligation: ${o.title}`,
        message: `${o.framework} obligation was due on ${new Date(o.dueDate).toLocaleDateString()} (Risk: ${o.riskSeverity}).`,
        eventType: "COMPLIANCE_OVERDUE",
        severity: o.riskSeverity === "CRITICAL" || o.riskSeverity === "HIGH" ? "CRITICAL" : "WARNING",
        resourceType: "compliance",
        resourceId: o.id,
        idempotencyKey: `compliance-overdue-${o.id}-${new Date(o.dueDate).toISOString().slice(0, 10)}`,
      }).catch(() => { });
    }

    return formatResponse(
      true,
      { obligations, overdueCount },
      "Compliance obligations retrieved",
      200
    );
  } catch (error: any) {
    console.error("Compliance GET error:", error);
    return formatResponse(false, null, error?.message || "Failed to load compliance register", 500);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const auth = await authorizeFinanceTenant(req, body?.companyId || null);
    if (!auth.authorized) return auth.response;
    const companyId = auth.companyId;

    const {
      title,
      framework,
      department,
      ownerName,
      dueDate,
      reviewFrequency,
      riskSeverity,
      financialExposure,
      evidenceUrl,
      notes,
    } = body;

    if (!title || !framework || !dueDate) {
      return formatResponse(false, null, "title, framework, and dueDate are required", 400);
    }

    const obligation = await prisma.complianceObligation.create({
      data: {
        companyId,
        title: String(title).trim(),
        framework: String(framework).trim(),
        department: department ? String(department).trim() : "Legal & Compliance",
        ownerName: ownerName ? String(ownerName).trim() : null,
        dueDate: new Date(dueDate),
        reviewFrequency: reviewFrequency || "QUARTERLY",
        status: "PENDING",
        riskSeverity: riskSeverity || "MEDIUM",
        financialExposure: roundMoney(Number(financialExposure || 0)),
        evidenceUrl: evidenceUrl || null,
        notes: notes || null,
      },
    });

    try {
      await prisma.auditLog.create({
        data: {
          action: "COMPLIANCE_OBLIGATION_CREATED",
          userId: auth.userId,
          details: JSON.stringify({ companyId, id: obligation.id, title: obligation.title, framework: obligation.framework }),
        },
      });
    } catch (e) { }

    return formatResponse(true, { obligation }, "Compliance obligation created", 201);
  } catch (error: any) {
    console.error("Compliance POST error:", error);
    return formatResponse(false, null, error?.message || "Failed to create compliance obligation", 500);
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const auth = await authorizeFinanceTenant(req, body?.companyId || null);
    if (!auth.authorized) return auth.response;
    const companyId = auth.companyId;

    const { id, status, evidenceUrl, notes, riskSeverity } = body;
    if (!id || !isValidObjectId(id)) {
      return formatResponse(false, null, "Valid obligation id is required", 400);
    }

    const existing = await prisma.complianceObligation.findFirst({ where: { id, companyId } });
    if (!existing) {
      return formatResponse(false, null, "Compliance obligation not found", 404);
    }

    const updated = await prisma.complianceObligation.update({
      where: { id },
      data: {
        ...(status && { status }),
        ...(status === "COMPLIANT" && { completedAt: new Date() }),
        ...(evidenceUrl !== undefined && { evidenceUrl }),
        ...(notes !== undefined && { notes }),
        ...(riskSeverity && { riskSeverity }),
      },
    });

    if (status && status !== existing.status) {
      try {
        await prisma.auditLog.create({
          data: {
            action: `COMPLIANCE_STATUS_${status}`,
            userId: auth.userId,
            details: JSON.stringify({
              companyId,
              id: existing.id,
              title: existing.title,
              previousStatus: existing.status,
              newStatus: status,
            }),
          },
        });
      } catch (e) { }
    }

    return formatResponse(true, { obligation: updated }, "Compliance obligation updated", 200);
  } catch (error: any) {
    return formatResponse(false, null, error?.message || "Failed to update compliance obligation", 500);
  }
}
