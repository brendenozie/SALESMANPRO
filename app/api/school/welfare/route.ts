import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolveSchoolActorContext } from "@/lib/school/schoolAuthContext";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const url = new URL(req.url);
    const companyId = url.searchParams.get("companyId") || undefined;
    const slug = url.searchParams.get("slug") || undefined;
    const studentId = url.searchParams.get("studentId") || undefined;

    const ctx = await resolveSchoolActorContext({ req, companyId, slug });
    if (ctx.role !== "SCHOOL_ADMIN") {
      return NextResponse.json(
        { success: false, message: "Forbidden: Welfare & discipline records are restricted to School Leadership." },
        { status: 403 }
      );
    }

    const records = await prisma.aIAgentTask.findMany({
      where: {
        companyId: ctx.companyId,
        taskType: "SCHOOL_WELFARE_RECORD",
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    const filtered = studentId
      ? records.filter((r: any) => r.result?.studentId === studentId)
      : records;

    return NextResponse.json({ success: true, data: filtered });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: "Failed to fetch welfare records" },
      { status: err.statusCode || 401 }
    );
  }
}

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const ctx = await resolveSchoolActorContext({
      req,
      companyId: body.companyId,
      slug: body.slug,
    });

    if (ctx.role !== "SCHOOL_ADMIN") {
      return NextResponse.json(
        { success: false, message: "Forbidden: Welfare & discipline records are restricted to School Leadership." },
        { status: 403 }
      );
    }

    const { studentId, category = "WELFARE", severity = "LOW", summary, actionTaken } = body;
    if (!studentId || !summary) {
      return NextResponse.json(
        { success: false, message: "studentId and summary are required" },
        { status: 400 }
      );
    }

    const created = await prisma.aIAgentTask.create({
      data: {
        companyId: ctx.companyId,
        userId: ctx.userId || ctx.actorId,
        taskType: "SCHOOL_WELFARE_RECORD",
        prompt: `${category} (${severity})`,
        status: "COMPLETED",
        result: {
          studentId,
          category,
          severity,
          summary,
          actionTaken: actionTaken || "",
          recordedBy: ctx.actorName,
          recordedAt: new Date().toISOString(),
        },
      },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: "Failed to create welfare record" },
      { status: err.statusCode || 401 }
    );
  }
}
