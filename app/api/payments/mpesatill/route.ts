import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { getLaunchPackage, launchBillingCycle, computeRenewalDate } from "@/lib/subscriptions/subscription-plans";
import { resolveLaunchIncludedPlan } from "@/lib/subscriptions/launch-packages.server";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const mpesaTillPlanSchema = z.object({
  companyId: objectIdSchema,
  planId: z.string().trim().min(1, "planId is required"),
  phone: z.string().trim().min(7, "phone is required").max(25),
  reference: z.string().trim().max(100).optional(),
  amount: z.coerce.number().finite().positive().optional(),
  billingPeriod: z.string().trim().optional(),
});

export async function POST(req: Request) {
  try {
    const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
    }

    // ✅ Auth
    const session = await getAuthSession();
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const parsedBody = await parseJsonBody(req, mpesaTillPlanSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { companyId, planId, phone, reference, amount: clientAmount, billingPeriod } = parsedBody.data;
    let amount = clientAmount;

    // ✅ Validate company ownership
    const company = await prisma.company.findFirst({
      where: { id: companyId, userId },
    });

    if (!company) {
      return NextResponse.json(
        { message: "Company not found" },
        { status: 404 },
      );
    }

    // ✅ Validate plan (or Done-For-You launch package, which grants the Starter Store plan)
    const launchPkg = getLaunchPackage(planId);
    const plan = launchPkg
      ? await resolveLaunchIncludedPlan()
      : await prisma.plan.findUnique({ where: { id: planId } });

    if (!plan) {
      return NextResponse.json({ message: "Plan not found" }, { status: 404 });
    }

    // Launch packages are priced server-side; never trust the client amount for them.
    if (launchPkg) amount = launchPkg.price;
    const resolvedPlanId = plan.id;
    const resolvedCycle = launchPkg ? launchBillingCycle(launchPkg) : billingPeriod;

    // ✅ Compute amount
    let unitPrice = plan.priceMonthly ?? plan.price ?? 0;

    // if (billingCycle === "ANNUALLY") {
    //   unitPrice =
    //     plan.priceAnnually ??
    //     (plan.priceMonthly ?? plan.price ?? 0) * 12;
    // }

    // const amount =
    //   billingCycle === "ANNUALLY"
    //     ? unitPrice * yearsPaidFor
    //     : unitPrice * monthsPaidFor;

    if (amount <= 0) {
      return NextResponse.json({ message: "Invalid amount" }, { status: 400 });
    }

    // ✅ Prevent duplicate pending subscriptions
    const existing = await prisma.subscriptionCompany.findFirst({
      where: {
        companyId,
        status: "PENDING",
      },
    });

    if (existing) {
      return NextResponse.json(
        { message: "You already have a pending subscription" },
        { status: 400 },
      );
    }

    // ✅ Temp reference (real mpesa ref comes from SMS)
    // const tempRef = `TILL-${Date.now()}`;
    // Calculate renewal duration based on billing period
    const renewalDate = computeRenewalDate(resolvedCycle);

    // ✅ Create subscription + payment
    const subscription = await prisma.subscriptionCompany.create({
      data: {
        companyId,
        userId,
        planId: resolvedPlanId,
        // status: "PENDING",
        billingCycle: resolvedCycle,
        amountPaid: amount,
        currency: "KES",
        gateway: "MPESA_TILL",
        startedAt: new Date(),
        status: "AWAITING_CONFIRMATION",
        //give a day for testing purposes
        renewalDate: renewalDate,
        meta: {
          phone,
          ...(launchPkg ? { launchPackageId: launchPkg.id, launchPackageName: launchPkg.name } : {}),
          // monthsPaidFor,
          // yearsPaidFor,
        },
        payments: {
          create: {
            amount,
            currency: "KES",
            status: "PENDING",
            type: "INITIAL",
            gateway: "MPESA_TILL",
            gatewayRef: reference,
            gatewayMessage: "Awaiting Till confirmation",
            meta: { phone },
          },
        },
      },
      include: { payments: true },
    });

    // 2. Clear Next.js App Router Cache for the specific company
    if (companyId) {
      // Fetch lightweight company details to get slug and domain
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, slug: true, domain: true },
      });

      if (company) {
        // Because Next.js `unstable_cache` keys rely on the identifier string the user navigated to,
        // we must revalidate all possible identifiers (id, slug, and domain) to ensure the UI updates everywhere.
        await revalidateCompanyCache(company.id);
        if (company.slug) await revalidateCompanyCache(company.slug);
        if (company.domain) await revalidateCompanyCache(company.domain);

        // Handle www. variations if your frontend might cache them differently
        if (company.domain && !company.domain.startsWith("www.")) {
          await revalidateCompanyCache(`www.${company.domain}`);
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: "Subscription created. Pay via Till and wait for confirmation.",
      subscriptionId: subscription.id,
      amount,
      tillNumber: process.env.NEXT_PUBLIC_TILL_NUMBER,
    });
  } catch (err: any) {
    console.error("Till subscribe error:", err);

    return NextResponse.json(
      { message: "Server error" },
      { status: 500 }
    );
  }
}