import { NextRequest, NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAIAuth(req);
    const { leadId, scriptVersion, stage, automationStatus } = await req.json();

    if (!leadId) {
      return NextResponse.json({ error: "leadId is required" }, { status: 400 });
    }

    // Verify lead belongs to authenticated tenant
    const existing = await prisma.lead.findFirst({
      where: { id: leadId, companyId: auth.companyId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Lead not found in this company" }, { status: 404 });
    }

    const updateData: any = {
      lastPingAt: new Date(),
    };
    if (scriptVersion) updateData.scriptVersion = scriptVersion;
    if (stage) updateData.stage = stage;
    if (automationStatus) updateData.automationStatus = automationStatus;

    const updatedLead = await prisma.lead.update({
      where: { id: leadId },
      data: updateData,
    });

    try {
      await cacheDel(`tenant:${auth.companyId}:leads:*`);
      await cacheDel(`admin:leads:*`);
    } catch (e) {}

    return NextResponse.json({ success: true, lead: updatedLead });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to update lead" }, { status: 500 });
  }
}
