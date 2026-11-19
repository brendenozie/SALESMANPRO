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
    const studentId = url.searchParams.get("studentId");

    if (!studentId) {
      return NextResponse.json({ success: false, message: "studentId is required" }, { status: 400 });
    }

    const ctx = await resolveSchoolActorContext({ req, companyId, slug });
    if (ctx.role === "PARENT" && !ctx.linkedChildIds.includes(studentId)) {
      return NextResponse.json({ success: false, message: "Forbidden: Not linked to this student" }, { status: 403 });
    }
    if (!["PARENT", "TEACHER", "SCHOOL_ADMIN"].includes(ctx.role)) {
      return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    }

    const rows = await prisma.aIAgentTask.findMany({
      where: {
        companyId: ctx.companyId,
        taskType: "PARENT_TEACHER_MESSAGE",
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    const thread = rows
      .filter((r: any) => r.result?.studentId === studentId)
      .map((r: any) => ({
        id: r.id,
        senderName: r.result?.senderName || "User",
        senderRole: r.result?.senderRole || "PARENT",
        message: r.result?.message || r.prompt,
        createdAt: r.createdAt,
      }));

    return NextResponse.json({ success: true, data: thread });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: "Failed to fetch messages" },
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
    const { studentId, message, companyId, slug } = body;

    if (!studentId || !message?.trim()) {
      return NextResponse.json({ success: false, message: "studentId and message are required" }, { status: 400 });
    }

    const ctx = await resolveSchoolActorContext({ req, companyId, slug });
    if (ctx.role === "PARENT" && !ctx.linkedChildIds.includes(studentId)) {
      return NextResponse.json({ success: false, message: "Forbidden: Not linked to this student" }, { status: 403 });
    }
    if (!["PARENT", "TEACHER", "SCHOOL_ADMIN"].includes(ctx.role)) {
      return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    }

    const created = await prisma.aIAgentTask.create({
      data: {
        companyId: ctx.companyId,
        userId: ctx.userId || ctx.actorId,
        taskType: "PARENT_TEACHER_MESSAGE",
        prompt: message.trim().slice(0, 200),
        status: "COMPLETED",
        result: {
          studentId,
          senderName: ctx.actorName,
          senderRole: ctx.role,
          message: message.trim(),
        },
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: created.id,
          senderName: ctx.actorName,
          senderRole: ctx.role,
          message: message.trim(),
          createdAt: created.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: "Failed to send message" },
      { status: err.statusCode || 401 }
    );
  }
}
