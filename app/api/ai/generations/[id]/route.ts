import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/generations/[id]/route.ts
 *
 * GET /api/ai/generations/:id - Poll job status and retrieve generated outputs.
 * POST /api/ai/generations/:id - Cancel or retry job.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { aiService } from "@/lib/ai/aiService";
import { creditLedger } from "@/lib/ai/creditLedger";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }
  if (!isValidObjectId(params?.id)) {
    return NextResponse.json({ success: false, error: "Invalid generation ID" }, { status: 400 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const job = await aiService.getGenerationJob(params.id, auth.companyId);

    return NextResponse.json({
      success: true,
      job,
    });
  } catch (error: any) {
    console.error("[GET_GENERATION_JOB_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch job" },
      { status: error.statusCode || 500 },
    );
  }
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }
  if (!isValidObjectId(params?.id)) {
    return NextResponse.json({ success: false, error: "Invalid generation ID" }, { status: 400 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const body = await req.json().catch(() => ({}));
    const action = body.action || "CANCEL";

    const job = await prisma.aIGenerationJob.findUnique({
      where: { id: params.id },
    });

    if (!job || job.companyId !== auth.companyId) {
      return NextResponse.json({ success: false, error: "Job not found" }, { status: 404 });
    }

    if (action === "CANCEL" && (job.status === "QUEUED" || job.status === "PROCESSING")) {
      await prisma.aIGenerationJob.update({
        where: { id: job.id },
        data: { status: "CANCELLED" },
      });

      if (job.creditsReserved > 0) {
        await creditLedger.refundCredits({
          companyId: auth.companyId,
          userId: auth.userId,
          amount: job.creditsReserved,
          description: `Refund for cancelled AI job ${job.id}`,
          referenceId: job.id,
        });
      }

      return NextResponse.json({
        success: true,
        message: "Job cancelled and credits refunded successfully",
      });
    }

    return NextResponse.json({ success: false, error: `Invalid action '${action}' for status '${job.status}'` }, { status: 400 });
  } catch (error: any) {
    console.error("[POST_GENERATION_JOB_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Operation failed" },
      { status: error.statusCode || 500 },
    );
  }
}
