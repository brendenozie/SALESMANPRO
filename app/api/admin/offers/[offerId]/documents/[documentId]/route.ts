import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { documentLink } from "@/lib/properties/applicationDocuments";
import { visibleLeads } from "@/lib/properties/leads";
import { PropertyError } from "@/lib/properties/units";

async function openDocument(_req: Request, context: HandlerContext) {
  const { offerId, documentId } = context.params || {};
  if (!context.companyId || !isValidObjectId(offerId)) return formatResponse(false, null, "Application not found", 404);
  const offer = await prisma.offerContract.findFirst({ where: { id: offerId, companyId: context.companyId, ...visibleLeads(context, "offerContract") }, select: { documents: true } });
  if (!offer) return formatResponse(false, null, "Application not found", 404);
  try {
    const url = await documentLink(context.companyId, offer, String(documentId));
    await prisma.auditLog.create({ data: { action: "DOCUMENT_VIEWED", userId: context.user?.id, details: JSON.stringify({ companyId: context.companyId, offerId, documentId }) } as any }).catch(() => {});
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

export const GET = withApiHandler(openDocument, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view", "property.manage"], companyRecords: { offerId: "offerContract" } });
