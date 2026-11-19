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

    const ctx = await resolveSchoolActorContext({ req, companyId, slug });
    if (!["SCHOOL_ADMIN", "TEACHER"].includes(ctx.role)) {
      return NextResponse.json({ success: false, message: "Forbidden: Staff role required" }, { status: 403 });
    }

    const plans = await prisma.aIAgentTask.findMany({
      where: {
        companyId: ctx.companyId,
        taskType: "SCHOOL_LESSON_PLAN",
        ...(ctx.role === "TEACHER" ? { userId: ctx.userId || ctx.actorId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    return NextResponse.json({ success: true, data: plans });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: "Failed to fetch lesson plans" },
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

    if (!["SCHOOL_ADMIN", "TEACHER"].includes(ctx.role)) {
      return NextResponse.json({ success: false, message: "Forbidden: Staff role required" }, { status: 403 });
    }

    const { subject, topic, gradeLevel, duration, content } = body;
    if (!subject || !topic || !content) {
      return NextResponse.json(
        { success: false, message: "subject, topic, and content are required" },
        { status: 400 }
      );
    }

    const saved = await prisma.aIAgentTask.create({
      data: {
        companyId: ctx.companyId,
        userId: ctx.userId || ctx.actorId,
        taskType: "SCHOOL_LESSON_PLAN",
        prompt: `${subject} — ${topic} (${gradeLevel || "General"})`,
        status: "COMPLETED",
        result: {
          subject,
          topic,
          gradeLevel: gradeLevel || "General",
          duration: Number(duration || 45),
          teacherName: ctx.actorName,
          content,
        },
      },
    });

    return NextResponse.json({ success: true, data: saved }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: "Failed to save lesson plan" },
      { status: err.statusCode || 401 }
    );
  }
}
