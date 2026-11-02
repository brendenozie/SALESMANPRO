import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { carryForwardTermlyArrears } from "@/lib/school/ancillaryBillingService";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { companyId, fromTerm, toTerm, academicYear } = body;

    if (!companyId || !fromTerm || !toTerm) {
      return NextResponse.json(
        { success: false, message: "companyId, fromTerm, and toTerm are required." },
        { status: 400 }
      );
    }

    const result = await carryForwardTermlyArrears({
      companyId,
      fromTerm,
      toTerm,
      academicYear: academicYear || "2026",
    });

    return NextResponse.json({
      success: true,
      message: `Carried forward prior arrears for ${result.carriedCount} learners (Total: KES ${result.totalArrearsCarried.toLocaleString()}).`,
      data: result,
    });
  } catch (error: any) {
    console.error("[CARRY_FORWARD_ARREARS_ERROR]", error);
    return NextResponse.json(
      { success: false, message: error.message || "Failed to carry forward arrears" },
      { status: 500 }
    );
  }
}

