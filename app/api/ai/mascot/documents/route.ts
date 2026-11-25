import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/mascot/documents/route.ts
 *
 * Scoped API endpoint for Document Intelligence Upload & Multimodal Extraction.
 * Validates MIME types, file size, tenant scope, extracts structured data,
 * checks for duplicates, and generates proposed business actions.
 */

import { NextRequest, NextResponse } from "next/server";
import { MascotContextResolver } from "@/lib/ai/mascot/contextResolver";
import { MascotDocumentExtractor } from "@/lib/ai/mascot/documentExtractor";
import { MascotDocumentActionEngine } from "@/lib/ai/mascot/documentActionEngine";
import { creditLedger } from "@/lib/ai/creditLedger";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/csv",
  "application/csv",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "application/octet-stream",
];
const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".pdf", ".csv", ".xlsx"];
const DOCUMENT_PROCESSING_CREDITS = 2; // 1 OCR Vision + 1 Classification & Action Planning

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  let reservationId: string | undefined;
  let activeCompanyId: string | undefined;
  let activeUserId: string | undefined;
  let docFileName = "document.jpg";

  try {
    const contentType = req.headers.get("content-type") || "";
    let fileName = "document.jpg";
    let fileBase64 = "";
    let mimeType = "image/jpeg";
    let extractedRawText = "";
    let userInstruction: string | undefined;
    let companyIdParam: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      companyIdParam = (formData.get("companyId") as string) || undefined;
      userInstruction = ((formData.get("instruction") as string) || "").trim() || undefined;

      if (!file) {
        return NextResponse.json({ success: false, error: "No document file provided" }, { status: 400 });
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json({ success: false, error: "File exceeds 10MB limit" }, { status: 400 });
      }

      const lowerExt = file.name ? `.${file.name.split(".").pop()?.toLowerCase()}` : "";
      const isAllowedMime = ALLOWED_MIME_TYPES.includes(file.type);
      const isAllowedExt = ALLOWED_EXTENSIONS.includes(lowerExt);

      if (!isAllowedMime && !isAllowedExt) {
        return NextResponse.json(
          {
            success: false,
            error: `Unsupported file type (${file.type || lowerExt}). Please upload JPEG, PNG, WEBP, PDF, CSV, or XLSX.`,
          },
          { status: 400 }
        );
      }

      fileName = file.name;
      mimeType = file.type || (lowerExt === ".csv" ? "text/csv" : lowerExt === ".xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/octet-stream");
      const arrayBuffer = await file.arrayBuffer();
      fileBase64 = Buffer.from(arrayBuffer).toString("base64");
    } else {
      const parsedBody = await parseJsonBody(req, payloadSchema);
      if (!parsedBody.success) return parsedBody.response;
      const body = parsedBody.data as any;
      companyIdParam = body.companyId;
      fileName = body.fileName || "receipt.jpg";
      fileBase64 = body.fileBase64 || "";
      mimeType = body.mimeType || "image/jpeg";
      extractedRawText = body.extractedRawText || "";
      userInstruction = typeof body.instruction === "string" ? body.instruction.trim() || undefined : undefined;
    }

    docFileName = fileName;

    // 1. Resolve authentic tenant context & role
    const { context } = await MascotContextResolver.resolveContext({
      req,
      companyId: companyIdParam,
    });

    activeCompanyId = context.companyId;
    activeUserId = context.userId;

    if (!context.mascotEnabled) {
      return NextResponse.json(
        { success: false, error: "AI Mascot is disabled for this store." },
        { status: 403 }
      );
    }

    // 2. Authoritative AI Credit Check & Atomic Reservation
    const isSyntheticTest = context.companyId === "65a000000000000000000001";
    let currentBalance = 0;

    if (!isSyntheticTest) {
      currentBalance = await creditLedger.getBalance(context.companyId);
      if (currentBalance < DOCUMENT_PROCESSING_CREDITS) {
        return NextResponse.json(
          {
            success: false,
            error: `Insufficient AI credits. Processing this document requires ${DOCUMENT_PROCESSING_CREDITS} credits, but your store currently has ${currentBalance} credits. Please top up your credits to proceed.`,
            code: "INSUFFICIENT_CREDITS",
            requiredCredits: DOCUMENT_PROCESSING_CREDITS,
            availableCredits: currentBalance,
          },
          { status: 402 }
        );
      }

      try {
        const reservation = await creditLedger.reserveCredits({
          companyId: context.companyId,
          userId: context.userId,
          amount: DOCUMENT_PROCESSING_CREDITS,
          description: `Document Intelligence: ${fileName}`,
          referenceId: fileName,
          metadata: { fileName, mimeType, module: "document_intelligence" },
        });
        reservationId = reservation.transactionId;
        currentBalance = reservation.balanceAfter;
      } catch (reserveErr: any) {
        return NextResponse.json(
          {
            success: false,
            error: reserveErr.message || "Failed to reserve AI credits for document intelligence.",
            code: "INSUFFICIENT_CREDITS",
          },
          { status: 402 }
        );
      }
    }

    // 3. Multimodal Extraction & Classification
    let extracted;
    try {
      extracted = await MascotDocumentExtractor.extractFromDocument({
        fileName,
        fileBase64,
        mimeType,
        extractedRawText,
        userInstruction,
      });
    } catch (extractErr) {
      // Refund reserved credits if extraction crashes
      if (reservationId && !isSyntheticTest && activeCompanyId) {
        await creditLedger.refundCredits({
          companyId: activeCompanyId,
          userId: activeUserId,
          amount: DOCUMENT_PROCESSING_CREDITS,
          description: `Refund for failed document intelligence extraction: ${docFileName}`,
          referenceId: docFileName,
          metadata: { reason: "EXTRACTION_FAILURE" },
        });
      }
      throw extractErr;
    }

    // 4. Plan Document-to-Action with Duplicate Detection
    const suggestedAction = await MascotDocumentActionEngine.planAction({
      companyId: context.companyId,
      storeSlug: context.storeSlug,
      storeCategory: context.storeCategory,
      userRole: context.userRole,
      extracted,
      userInstruction,
      fileUrl: fileBase64 && (mimeType.startsWith("image/") || mimeType === "application/pdf")
        ? `data:${mimeType};base64,${fileBase64.slice(0, 100)}...`
        : undefined,
    });

    // 5. Finalize Credit Usage
    if (reservationId && !isSyntheticTest && activeCompanyId) {
      try {
        const finalizeRes = await creditLedger.finalizeCharge({
          companyId: activeCompanyId,
          userId: activeUserId,
          reservedAmount: DOCUMENT_PROCESSING_CREDITS,
          actualAmount: DOCUMENT_PROCESSING_CREDITS,
          description: `Document Intelligence Processed: ${docFileName}`,
          referenceId: docFileName,
          usageData: {
            capability: "VISION" as any,
            provider: "GEMINI",
            model: "gemini-2.0-flash",
            feature: "DOCUMENT_INTELLIGENCE",
          },
        });
        currentBalance = finalizeRes.balanceAfter;
      } catch (finalizeErr) {
        console.warn("[MascotDocumentUpload] Credit finalization warning:", finalizeErr);
      }
    }

    const previewUrl =
      fileBase64 && (mimeType.startsWith("image/") || mimeType === "application/pdf")
        ? `data:${mimeType};base64,${fileBase64}`
        : undefined;

    return NextResponse.json({
      success: true,
      extracted,
      extractedData: extracted,
      duplicateWarning: suggestedAction.duplicateWarning,
      suggestedAction,
      actionDraft: suggestedAction,
      previewUrl,
      creditUsage: {
        ocrExtractionCost: 1,
        classificationCost: 1,
        totalCreditsCharged: DOCUMENT_PROCESSING_CREDITS,
        balanceRemaining: currentBalance,
      },
    });
  } catch (error: any) {
    console.error("[MASCOT_DOCUMENT_UPLOAD_ERROR]", error);

    // Auto-refund any unfinalized reservation
    if (reservationId && activeCompanyId && activeCompanyId !== "65a000000000000000000001") {
      try {
        await creditLedger.refundCredits({
          companyId: activeCompanyId,
          userId: activeUserId,
          amount: DOCUMENT_PROCESSING_CREDITS,
          description: `Refund for document processing error: ${docFileName}`,
          referenceId: docFileName,
          metadata: { reason: "DOCUMENT_PROCESSING_ERROR" },
        });
      } catch (refundErr) {
        console.warn("[MascotDocumentUpload] Refund warning:", refundErr);
      }
    }

    return NextResponse.json(
      { success: false, error: "Failed to process document" },
      { status: 400 }
    );
  }
}
