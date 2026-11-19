import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { resolveCompany } from "@/server/services/fitnessService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (_request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }
    const userId = (session.user as any).id;
    const { slug } = await params;
    const company = await resolveCompany(slug);
    if (!company) {
      return NextResponse.json({ success: false, message: "Gym not found" }, { status: 404 });
    }

    const consumer = await prisma.consumer.findFirst({
      where: { companyId: company.id, userId },
      select: { id: true },
    });
    if (!consumer) {
      return NextResponse.json({ success: true, data: { workoutLogs: [], assessments: [] } });
    }

    const [workoutLogs, assessments] = await Promise.all([
      prisma.fitnessWorkoutLog.findMany({
        where: { companyId: company.id, consumerId: consumer.id },
        orderBy: { completedAt: "desc" },
        take: 30,
      }),
      prisma.fitnessAssessment.findMany({
        where: { companyId: company.id, consumerId: consumer.id },
        include: { trainer: { select: { user: { select: { name: true } } } } },
        orderBy: { assessedAt: "desc" },
        take: 20,
      }),
    ]);

    return NextResponse.json({ success: true, data: { workoutLogs, assessments } });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || "Failed to load progress" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }
    const userId = (session.user as any).id;
    const { slug } = await params;
    const company = await resolveCompany(slug);
    if (!company) {
      return NextResponse.json({ success: false, message: "Gym not found" }, { status: 404 });
    }

    const consumer = await prisma.consumer.findFirst({
      where: { companyId: company.id, userId },
      select: { id: true },
    });
    if (!consumer) {
      return NextResponse.json({ success: false, message: "Member profile not found" }, { status: 404 });
    }

    const parsedBody = await parseJsonBody(request, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    if (!body.workoutTitle) {
      return NextResponse.json({ success: false, message: "workoutTitle is required" }, { status: 400 });
    }

    const log = await prisma.fitnessWorkoutLog.create({
      data: {
        companyId: company.id,
        consumerId: consumer.id,
        trainingPlanId: body.trainingPlanId || null,
        workoutTitle: body.workoutTitle,
        durationMin: body.durationMin ? parseInt(body.durationMin, 10) : 45,
        notes: body.notes || null,
        exercisesJson: body.exercisesJson || null,
      },
    });

    return NextResponse.json({ success: true, data: log, message: "Workout logged!" }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || "Failed to log workout" }, { status: 500 });
  }
}
