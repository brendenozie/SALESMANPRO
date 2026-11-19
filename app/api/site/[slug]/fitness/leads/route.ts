import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolveCompany } from "@/server/services/fitnessService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const company = await resolveCompany(slug);
    if (!company) {
      return NextResponse.json({ success: false, message: "Gym not found" }, { status: 404 });
    }

    const parsedBody = await parseJsonBody(request, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { name, email, phone, interest, notes } = body;

    if (!phone && !email) {
      return NextResponse.json(
        { success: false, message: "Please provide a phone number or email address" },
        { status: 400 }
      );
    }

    const normalizedPhone = (phone || `email:${email}`).trim();

    const lead = await prisma.lead.upsert({
      where: { phone: normalizedPhone },
      update: {
        ...(name && { name }),
        ...(email && { email }),
        notes: notes || interest || "Gym website enquiry",
        consentSource: "WEBSITE_FORM",
        consentUpdatedAt: new Date(),
      },
      create: {
        phone: normalizedPhone,
        name: name || null,
        email: email || null,
        businessType: "FITNESS",
        stage: "new",
        tag: interest || "GYM_ENQUIRY",
        preferredChannel: phone ? "WHATSAPP" : "EMAIL",
        consentStatus: "OPTED_IN",
        consentSource: "WEBSITE_FORM",
        consentUpdatedAt: new Date(),
        notes: notes || interest || "Gym website enquiry / trial request",
        companyId: company.id,
      },
    });

    return NextResponse.json(
      { success: true, data: { id: lead.id }, message: "Thank you! Our gym team will reach out shortly." },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to submit enquiry" },
      { status: 500 }
    );
  }
}
