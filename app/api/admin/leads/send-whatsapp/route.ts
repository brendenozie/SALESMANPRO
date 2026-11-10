import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { CommunicationService } from "@/lib/outreach/communicationService";
import { cacheDel } from "@/lib/cache";

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAIAuth(req);
    const { leadId, scriptVersion, customMessage } = await req.json();

    if (!leadId) {
      return NextResponse.json({ error: "leadId is required" }, { status: 400 });
    }

    // 1. Fetch Lead with Tenant verification
    const lead = await prisma.lead.findFirst({
      where: { id: leadId, companyId: auth.companyId },
    });
    if (!lead) {
      return NextResponse.json({ error: "Lead not found in this company" }, { status: 404 });
    }

    // 2. Resolve Message
    const scripts: Record<string, string> = {
      A: "Sasa! 👋 Hope biashara is good today. Quick question, how are you interacting with customer orders, manually? in the DMs? I help local businesses set up instant, affordable websites in under an hour so customers can view your catalog and order directly. Mind if I send a quick 10-second demo video?",
      B: "Hi there 👋 Hope uko poa! Quick one, do you already have a website for your work? I build clean, super affordable sites for businesses and have them live in less than 60 minutes. Would you be opposed to checking out a quick sample link?",
      C: "Hey! 👋 Hope business is moving well. I’m helping local hustles get simple, professional websites up and running super fast (under an hour) for a very friendly budget. Is getting a website something you've been looking to do for your business recently?",
      D: "Sasa 👋 Hope day iko sawa! Quick one, if you don't have a website yet, I can build and launch one for your business today in less than an hour, without breaking the bank. Can I drop a quick 15-second screen recording showing how it works?",
    };

    const rawMessage = customMessage || scripts[scriptVersion] || scripts.A;
    const personalizedMessage = rawMessage
      .replace(/{{name}}/g, lead.name || "there")
      .replace(/{{businessName}}/g, lead.name || "your business");

    // 3. Dispatch through canonical CommunicationService
    const result = await CommunicationService.sendDirectMessage({
      companyId: auth.companyId,
      leadId: lead.id,
      recipient: lead.phone,
      recipientName: lead.name || undefined,
      channel: "WHATSAPP",
      contentBody: personalizedMessage,
      userId: auth.userId,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error || "WhatsApp delivery failed" }, { status: 422 });
    }

    // Invalidate cache
    try {
      await cacheDel(`tenant:${auth.companyId}:leads:*`);
      await cacheDel(`admin:leads:*`);
    } catch (e) {}

    return NextResponse.json({
      success: true,
      messageId: result.providerMessageId,
      status: result.status,
    });
  } catch (error: any) {
    console.error("[send-whatsapp API] Error:", error);
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}
