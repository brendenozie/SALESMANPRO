/**
 * app/api/site/[slug]/me/fitness/route.ts
 * 
 * GET /api/site/[slug]/me/fitness
 * Returns user's fitness programs, memberships, check-ins, and bookings.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { getUserFitness } from "@/lib/db";
import { mapToFitnessProgramDTO, FitnessListDTO } from "@/types/dto";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { clampLimit } from "@/lib/api/pagination";
import { membershipMoney, onlineMethods, paymentsOf } from "@/lib/fitness/payments";
import { findGym } from "@/lib/fitness/publicFitness";
import { FITNESS_BOOKING, membershipLabel, moneyOf } from "@/lib/fitness/rules";
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    
    if (!session || !session.user) {
      return NextResponse.json(
        { error: "Unauthenticated" },
        { status: 401 }
      );
    }

    const userId = (session.user as any).id;
    if (!userId) {
      return NextResponse.json(
        { error: "User ID not found in session" },
        { status: 401 }
      );
    }

    const { slug } = await params;
    const { searchParams } = new URL(request.url);
    
    const filters = {
      status: searchParams.get("status") || undefined,
      limit: clampLimit(searchParams.get("limit"), 20, 100),
      cursor: searchParams.get("cursor") || undefined,
      sort: (searchParams.get("sort") || "desc") as "asc" | "desc",
    };

    // A person has one customer record; what is shown is only what belongs to this gym.
    const company = await findGym(slug);
    if (!company) return NextResponse.json({ error: "Gym not found" }, { status: 404 });
    const companyId = company.id;
    const consumer = await prisma.consumer.findUnique({ where: { userId }, select: { id: true, loginCode: true } });
    const mine = { companyId, consumerId: consumer?.id || "000000000000000000000000" };

    const [enrollments, memberships, checkIns, trainingPlans, bookings, assessments, payments, methods, inquiries] = await Promise.all([
      getUserFitness(userId, slug, filters),
      prisma.fitnessMembership.findMany({ where: mine, include: { plan: true }, orderBy: { createdAt: "desc" }, take: 50 }),
      prisma.gymCheckIn.findMany({ where: { ...mine, status: "SUCCESS" }, include: { location: { select: { name: true } } }, orderBy: { checkInTime: "desc" }, take: 20 }),
      prisma.fitnessTrainingPlan.findMany({ where: { ...mine, status: { not: "DRAFT" } }, include: { trainer: { select: { user: { select: { name: true } } } } }, orderBy: { createdAt: "desc" }, take: 50 }),
      prisma.booking.findMany({
        where: { ...mine, ...FITNESS_BOOKING }, orderBy: { startTime: "desc" }, take: 60,
        include: { educator: { select: { id: true, user: { select: { name: true } } } }, location: { select: { name: true } } },
      }),
      prisma.fitnessAssessment.findMany({ where: mine, orderBy: { assessedAt: "desc" }, take: 20 }),
      consumer ? paymentsOf(companyId, consumer.id) : [],
      onlineMethods(companyId),
      session.user.email ? prisma.inquiry.findMany({ where: { companyId, clientId: userId }, orderBy: { receivedAt: "desc" }, take: 20, select: { id: true, message: true, propertyName: true, status: true, receivedAt: true, activity: true } }) : [],
    ]);

    const programDTOs = enrollments.map(mapToFitnessProgramDTO);
    
    const response: FitnessListDTO & {
      memberships?: any[];
      checkIns?: any[];
      trainingPlans?: any[];
      bookings?: any[];
      consumer?: any;
      [key: string]: any;
    } = {
      items: programDTOs,
      nextCursor: enrollments.length === filters.limit ? enrollments[enrollments.length - 1]?.id || null : null,
      total: programDTOs.length,
      // Staff notes, references and message logs stay with the gym.
      memberships: memberships.map((m) => ({
        id: m.id, status: membershipLabel(m), startDate: m.startDate, endDate: m.endDate, gracePeriodEndsAt: m.gracePeriodEndsAt, remainingCredits: m.remainingCredits, autoRenew: m.autoRenew, money: membershipMoney(m),
        plan: { id: m.plan.id, name: m.plan.name, price: m.plan.price, durationDays: m.plan.durationDays, planType: m.plan.planType, isActive: m.plan.isActive },
      })),
      checkIns: checkIns.map((c) => ({ id: c.id, status: c.status, checkInTime: c.checkInTime, location: c.location })),
      trainingPlans,
      bookings: bookings.map((b) => ({
        id: b.id, title: b.title, bookingType: b.bookingType, startTime: b.startTime, endTime: b.endTime, status: b.status, waitlistPosition: b.waitlistPosition, awaitingPayment: Boolean(b.status === "PENDING" && b.holdExpiresAt && b.holdExpiresAt > new Date()),
        holdExpiresAt: b.holdExpiresAt, balanceDue: moneyOf(b).balanceDue, currency: b.currency, isClass: Boolean(b.classScheduleId), educator: b.educator, location: b.location,
      })),
      assessments: assessments.map(({ companyId: _c, consumerId: _m, ...a }) => a),
      payments,
      methods,
      currency: company.currency || "KES",
      messages: inquiries.map((q) => ({
        id: q.id, about: q.propertyName, status: q.status,
        thread: [{ from: "ME", text: q.message, at: q.receivedAt }, ...(Array.isArray(q.activity) ? (q.activity as any[]) : []).filter((a) => a?.type === "REPLY").map((a) => ({ from: "GYM", text: a.text, at: a.at }))],
      })),
      consumer,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("Error fetching user fitness data:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
