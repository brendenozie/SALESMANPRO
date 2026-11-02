import { NextRequest, NextResponse } from "next/server";
import {
  issueVisitorPass,
  generateDynamicQrToken,
  verifyDynamicQrToken,
} from "@/lib/access/credentialService";
import prisma from "@/server/db/prismadb";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action } = body;

    // Action 1: Verify an ephemeral dynamic QR token presented at gate
    if (action === "VERIFY_TOKEN") {
      const { token } = body;
      if (!token) {
        return NextResponse.json(
          { success: false, error: "Missing token parameter" },
          { status: 400 },
        );
      }
      const verification = await verifyDynamicQrToken(token);
      return NextResponse.json({
        success: verification.isValid,
        data: verification.pass || null,
        error: verification.error || null,
      });
    }

    // Action 2: Generate current 60s dynamic QR token for an active pass
    if (action === "GET_DYNAMIC_TOKEN") {
      const { passId } = body;
      const pass = await prisma.visitorPass.findUnique({
        where: { id: passId },
      });
      if (!pass || pass.status !== "ACTIVE") {
        return NextResponse.json(
          { success: false, error: "Visitor pass not found or inactive" },
          { status: 404 },
        );
      }
      const token = generateDynamicQrToken(pass);
      return NextResponse.json({
        success: true,
        data: { token, validTo: pass.validTo },
      });
    }

    // Action 3: Issue a new visitor preauthorization pass
    const {
      companyId,
      hostSubjectId,
      visitorName,
      visitorPhone,
      visitorIdNumber,
      purpose,
      validFrom,
      validTo,
      vehiclePlate,
      maxUses,
    } = body;

    if (!companyId || !hostSubjectId || !visitorName || !visitorPhone || !validTo) {
      return NextResponse.json(
        { success: false, error: "Missing required fields for visitor pass" },
        { status: 400 },
      );
    }

    const pass = await issueVisitorPass({
      companyId,
      hostSubjectId,
      visitorName,
      visitorPhone,
      visitorIdNumber,
      purpose,
      validFrom: validFrom ? new Date(validFrom) : new Date(),
      validTo: new Date(validTo),
      vehiclePlate,
      maxUses: maxUses || 1,
    });

    const initialToken = generateDynamicQrToken(pass);

    return NextResponse.json({
      success: true,
      data: {
        pass,
        dynamicQrToken: initialToken,
      },
    });
  } catch (err: any) {
    console.error("[VisitorsApi POST] Error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to process visitor request" },
      { status: 500 },
    );
  }
}

