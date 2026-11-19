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
    const { slug } = await params;
    const company = await resolveCompany(slug);
    if (!company) {
      return NextResponse.json({ success: false, message: "Gym not found" }, { status: 404 });
    }

    const [trainers, locations] = await Promise.all([
      prisma.educator.findMany({
        take: 200,
        where: { companyId: company.id, status: "ACTIVE" },
        include: { user: { select: { id: true, name: true, email: true, image: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.location.findMany({
        take: 200,
        where: { companyId: company.id },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({ success: true, data: { trainers, locations } });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || "Failed to load" }, { status: 500 });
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
      return NextResponse.json({ success: false, message: "Please sign in to book a session" }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const { slug } = await params;
    const company = await resolveCompany(slug);
    if (!company) {
      return NextResponse.json({ success: false, message: "Gym not found" }, { status: 404 });
    }

    const parsedBody = await parseJsonBody(request, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const {
      title,
      bookingType = "PERSONAL_TRAINING",
      educatorId,
      locationId,
      startTime,
      endTime,
      capacity = 20,
      notes,
    } = body;

    if (!title || !startTime || !endTime) {
      return NextResponse.json(
        { success: false, message: "title, startTime, and endTime are required" },
        { status: 400 }
      );
    }

    const start = new Date(startTime);
    const end = new Date(endTime);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start >= end) {
      return NextResponse.json({ success: false, message: "Invalid start/end time" }, { status: 400 });
    }

    // Ensure Consumer record exists
    let consumer = await prisma.consumer.findFirst({
      where: { companyId: company.id, userId },
    });
    if (!consumer) {
      const loginCode = Math.floor(100000 + Math.random() * 900000).toString();
      consumer = await prisma.consumer.create({
        data: { companyId: company.id, userId, loginCode, membershipStatus: "PENDING" },
      });
    }

    // Member double-booking check
    const memberConflict = await prisma.booking.findFirst({
      where: {
        companyId: company.id,
        consumerId: consumer.id,
        status: { in: ["CONFIRMED", "PENDING"] },
        AND: [{ startTime: { lt: end } }, { endTime: { gt: start } }],
      },
    });
    if (memberConflict) {
      return NextResponse.json(
        { success: false, message: "You already have a booking during this time slot" },
        { status: 409 }
      );
    }

    // Trainer conflict check for 1-on-1 PT
    if (bookingType === "PERSONAL_TRAINING" && educatorId) {
      const trainerConflict = await prisma.booking.findFirst({
        where: {
          companyId: company.id,
          educatorId,
          status: { in: ["CONFIRMED", "PENDING"] },
          AND: [{ startTime: { lt: end } }, { endTime: { gt: start } }],
        },
      });
      if (trainerConflict) {
        return NextResponse.json(
          { success: false, message: "Trainer is already booked during this time slot" },
          { status: 409 }
        );
      }
    }

    // Capacity enforcement for Group Classes
    if (bookingType === "CLASS") {
      const currentCount = await prisma.booking.count({
        where: {
          companyId: company.id,
          bookingType: "CLASS",
          title,
          startTime: start,
          status: { in: ["CONFIRMED", "PENDING"] },
        },
      });
      if (currentCount >= Number(capacity || 20)) {
        return NextResponse.json(
          { success: false, message: "This class session has reached full capacity" },
          { status: 409 }
        );
      }
    }

    const booking = await prisma.booking.create({
      data: {
        title,
        bookingType,
        startTime: start,
        endTime: end,
        status: "CONFIRMED",
        notes: notes || null,
        company: { connect: { id: company.id } },
        consumer: { connect: { id: consumer.id } },
        ...(educatorId && { educator: { connect: { id: educatorId } } }),
        ...(locationId && { location: { connect: { id: locationId } } }),
      },
    });

    // Event-driven in-app notification for booking confirmation
    await prisma.notification
      .create({
        data: {
          userId,
          companyId: company.id,
          title: "Booking Confirmed",
          message: `Your ${bookingType === "CLASS" ? "class" : "personal training"} "${title}" is confirmed for ${start.toLocaleString()}.`,
          type: "BOOKING",
          isRead: false,
        } as any,
      })
      .catch(() => {});

    return NextResponse.json({ success: true, data: booking, message: "Booking confirmed!" }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to create booking" },
      { status: 500 }
    );
  }
}

export async function DELETE(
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

    const { searchParams } = new URL(request.url);
    const bookingId = searchParams.get("bookingId");
    if (!bookingId) {
      return NextResponse.json({ success: false, message: "bookingId is required" }, { status: 400 });
    }

    const consumer = await prisma.consumer.findFirst({
      where: { companyId: company.id, userId },
      select: { id: true },
    });
    if (!consumer) {
      return NextResponse.json({ success: false, message: "Member not found" }, { status: 404 });
    }

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, companyId: company.id, consumerId: consumer.id },
      select: { id: true },
    });
    if (!booking) {
      return NextResponse.json({ success: false, message: "Booking not found" }, { status: 404 });
    }

    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: "CANCELLED" },
    });

    return NextResponse.json({ success: true, message: "Booking cancelled" });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || "Failed to cancel booking" }, { status: 500 });
  }
}
