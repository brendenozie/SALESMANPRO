import { NextRequest, NextResponse } from "next/server";
import {
  issueVisitorPass,
  generateDynamicQrToken,
  verifyDynamicQrToken,
} from "@/lib/access/credentialService";
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveStaffCompany } from "@/lib/rbac/requireStaffOf";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`access_visitors:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
    }

    const raw_body = await req.json().catch(() => ({}));
    const parsed_body = requestPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    const body = parsed_body.data as any;
    if (!body) {
      return NextResponse.json({ success: false, error: "Invalid JSON payload" }, { status: 400 });
    }

    const { action } = body;
    const deviceKey = req.headers.get("x-device-key")?.trim();

    // Action 1: Verify an ephemeral dynamic QR token presented at gate (authorized device or authenticated staff)
    if (action === "VERIFY_TOKEN") {
      let authorized = false;
      if (deviceKey) {
        const device = await prisma.accessDevice.findFirst({
          where: { deviceKeyHash: deviceKey },
          select: { id: true },
        });
        authorized = Boolean(device);
      }
      if (!authorized) {
        const auth = await verifyAuth(req);
        authorized = Boolean(auth.success && auth.user);
      }
      if (!authorized) {
        return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
      }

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

    // All other actions require authenticated user session
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    // Action 2: Generate current 60s dynamic QR token for an active pass
    if (action === "GET_DYNAMIC_TOKEN") {
      const { passId } = body;
      if (!passId || !isValidObjectId(String(passId))) {
        return NextResponse.json({ success: false, error: "Valid passId is required" }, { status: 400 });
      }
      const pass = await prisma.visitorPass.findUnique({
        where: { id: passId },
      });
      if (!pass || pass.status !== "ACTIVE") {
        return NextResponse.json(
          { success: false, error: "Visitor pass not found or inactive" },
          { status: 404 },
        );
      }
      const tenantCheck = await resolveStaffCompany(auth.user, pass.companyId, ["settings.store", "settings.company", "staff.edit", "customers.edit", "pos.access"]);
      if (!tenantCheck.authorized) {
        return NextResponse.json({ success: false, error: tenantCheck.error || "Forbidden" }, { status: tenantCheck.status });
      }
      const token = generateDynamicQrToken(pass);
      return NextResponse.json({
        success: true,
        data: { token, validTo: pass.validTo },
      });
    }

    // Action 3: Issue a new visitor preauthorization pass (tenant-isolated)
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

    const tenantCheck = await resolveStaffCompany(auth.user, companyId, ["settings.store", "settings.company", "staff.edit", "customers.edit", "pos.access"]);
    if (!tenantCheck.authorized || !tenantCheck.companyId) {
      return NextResponse.json(
        { success: false, error: tenantCheck.error || "Forbidden" },
        { status: tenantCheck.status },
      );
    }

    if (!hostSubjectId || !visitorName || !visitorPhone || !validTo) {
      return NextResponse.json(
        { success: false, error: "Missing required fields for visitor pass" },
        { status: 400 },
      );
    }

    const pass = await issueVisitorPass({
      companyId: tenantCheck.companyId,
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

    return NextResponse.json(
      {
        success: true,
        data: {
          pass,
          dynamicQrToken: initialToken,
        },
      },
      { status: 201 },
    );
  } catch (err: any) {
    console.error("[VisitorsApi POST] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to process visitor request" },
      { status: 500 },
    );
  }
}
