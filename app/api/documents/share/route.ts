/**
 * app/api/documents/share/route.ts
 *
 * Universal Multi-Channel Document Sharing Endpoint.
 * Dispatches documents via WhatsApp and/or Email to individual contacts or bulk target groups.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { shareDocuments, ShareDocumentOptions } from "@/lib/documents/sharing";
import { DocumentType } from "@/lib/documents/types";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session: any = await getServerSession(authOptions);
    const userId = session?.user?.id;

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      companyId,
      documentType,
      channel = "BOTH",
      templateId,
      customMessage,
      recipients,
    } = body;

    if (!companyId) {
      return NextResponse.json({ success: false, error: "Missing companyId" }, { status: 400 });
    }

    if (!documentType) {
      return NextResponse.json({ success: false, error: "Missing documentType" }, { status: 400 });
    }

    if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
      return NextResponse.json({ success: false, error: "At least one recipient is required" }, { status: 400 });
    }

    // Tenant authorization check
    if (session?.user) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { company: true },
      });

      const userRole = (session.user as any)?.role;
      const isSuperAdmin = userRole === "SUPER_ADMIN" || userRole === "SYSTEM_ADMIN";
      const hasCompanyAccess = isSuperAdmin || user?.companyId === companyId;

      if (!hasCompanyAccess) {
        return NextResponse.json({ success: false, error: "Unauthorized access to company documents" }, { status: 403 });
      }
    }

    const shareOptions: ShareDocumentOptions = {
      companyId,
      documentType: documentType as DocumentType,
      channel: channel as "WHATSAPP" | "EMAIL" | "BOTH",
      templateId,
      customMessage,
      recipients,
      userId,
    };

    const result = await shareDocuments(shareOptions);

    return NextResponse.json({
      success: true,
      message: `Dispatched to ${result.total} recipients (${result.successful} successful, ${result.failed} failed, ${result.skipped} skipped)`,
      data: result,
    });
  } catch (error: any) {
    console.error("[DOCUMENT_SHARE_API_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to share documents" },
      { status: 500 }
    );
  }
}
