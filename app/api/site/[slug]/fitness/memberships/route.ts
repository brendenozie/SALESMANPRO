import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { resolveCompany, listMembershipPlans, createConsumerMembership } from "@/server/services/fitnessService";
import { createOrder } from "@/lib/orders/centralizedCreateOrder";
import { processOrderPayment } from "@/lib/orders/processOrderPayment";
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

    const plans = await listMembershipPlans(company.id, true);
    return NextResponse.json({ success: true, data: plans });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || "Failed to load plans" }, { status: 500 });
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
      return NextResponse.json({ success: false, message: "Please sign in to purchase a membership" }, { status: 401 });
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
    const { planId, paymentOption = "mpesa", mpesaPhone, phone } = body;
    if (!planId) {
      return NextResponse.json({ success: false, message: "planId is required" }, { status: 400 });
    }

    const plan = await prisma.membershipPlan.findFirst({
      where: { id: planId, companyId: company.id, isActive: true },
    });
    if (!plan) {
      return NextResponse.json({ success: false, message: "Membership plan not found" }, { status: 404 });
    }

    // Ensure Consumer record exists for this user + company
    let consumer = await prisma.consumer.findFirst({
      where: { companyId: company.id, userId },
    });
    if (!consumer) {
      const loginCode = Math.floor(100000 + Math.random() * 900000).toString();
      consumer = await prisma.consumer.create({
        data: {
          companyId: company.id,
          userId,
          loginCode,
          membershipType: plan.name,
          membershipStatus: "PENDING",
        },
      });
    }

    // Create canonical CustomerOrder
    const order = await createOrder({
      companyId: company.id,
      consumerId: consumer.id,
      name: (session.user as any).name || "Member",
      email: (session.user as any).email || "",
      phone: phone || (session.user as any).phone || "",
      orderType: "SERVICE",
      source: "WEBSITE",
      paymentOption,
      totalAmount: plan.price,
      items: [
        {
          title: `Membership: ${plan.name}`,
          quantity: 1,
          price: plan.price,
          metadata: { planId: plan.id, kind: "FITNESS_MEMBERSHIP" },
        },
      ],
    } as any);

    const paymentResult = await processOrderPayment({
      order,
      companyId: company.id,
      paymentOption,
      email: (session.user as any).email || "",
      phone: phone || (session.user as any).phone || "",
      mpesaPhone,
    });

    const refreshedOrder = await prisma.customerOrder.findUnique({
      where: { id: order.id },
      select: { id: true, paymentStatus: true, status: true },
    });

    const isVerifiedPaid =
      refreshedOrder?.paymentStatus === "COMPLETED" || refreshedOrder?.status === "PAID";

    let membership = null;
    if (isVerifiedPaid) {
      membership = await createConsumerMembership(company.id, {
        consumerId: consumer.id,
        planId: plan.id,
        orderId: order.id,
        notes: `Online purchase (${paymentOption})`,
      });
    }

    return NextResponse.json({
      success: true,
      verified: isVerifiedPaid,
      orderId: order.id,
      membership,
      payment: paymentResult,
      message: isVerifiedPaid
        ? "Membership purchased and activated!"
        : "Order created and payment initiated. Your membership will activate once payment is verified.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to process membership purchase" },
      { status: 500 }
    );
  }
}
