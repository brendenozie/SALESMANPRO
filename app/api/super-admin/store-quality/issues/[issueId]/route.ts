import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { requireStoreQualityAdmin } from "@/lib/store-quality/auth";

const ALLOWED_STATUSES = new Set([
  "OPEN",
  "INVESTIGATING",
  "PLANNED",
  "IN_PROGRESS",
  "FIXED",
  "VERIFIED",
  "DEFERRED",
  "WONT_FIX",
]);

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ issueId: string }> }
) {
  const auth = await requireStoreQualityAdmin();
  if (!auth.authorized) return auth.response;

  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Forbidden: Only SUPER_ADMIN can update issue remediation state" },
      { status: 403 }
    );
  }

  const { issueId } = await context.params;
  const body = await request.json().catch(() => ({}));
  const { status, assignedTo, remediationNotes, verificationStatus } = body as {
    status?: string;
    assignedTo?: string;
    remediationNotes?: string;
    verificationStatus?: string;
  };

  if (status && !ALLOWED_STATUSES.has(status)) {
    return NextResponse.json({ success: false, message: "Invalid issue status" }, { status: 400 });
  }

  try {
    const updated = await prisma.storeQualityIssue.update({
      where: { id: issueId },
      data: {
        ...(status ? { status: status as any } : {}),
        ...(assignedTo !== undefined ? { assignedTo } : {}),
        ...(remediationNotes !== undefined ? { remediationNotes } : {}),
        ...(verificationStatus !== undefined ? { verificationStatus } : {}),
        ...(status === "FIXED" || status === "VERIFIED" ? { resolvedAt: new Date() } : {}),
      },
    });
    return NextResponse.json({ success: true, issue: updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to update issue" },
      { status: 500 }
    );
  }
}
