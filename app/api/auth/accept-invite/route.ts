import crypto from "crypto";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { hashPOSCode } from "@/lib/pos/posStaffService";
import {
  invalidateUserAuthCache,
  mapCanonicalToPosPermissions,
  normalizePermissions,
} from "@/lib/rbac";

const acceptSchema = z.object({
  token: z.string().trim().min(32, "Invalid invitation token"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(30).optional(),
});

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

// GET /api/auth/accept-invite?token=... — verify invitation validity & preview details
export async function GET(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") || "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(`invite-get:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
  }

  const rawToken = req.nextUrl.searchParams.get("token")?.trim();
  if (!rawToken || rawToken.length < 32) {
    return NextResponse.json({ success: false, error: "Invalid invitation token" }, { status: 400 });
  }

  const invite = await (prisma as any).staffInvitation.findUnique({
    where: { tokenHash: hashToken(rawToken) },
  });

  if (!invite) {
    return NextResponse.json({ success: false, error: "Invitation not found" }, { status: 404 });
  }
  if (invite.status !== "PENDING") {
    return NextResponse.json(
      { success: false, error: `Invitation is already ${invite.status.toLowerCase()}` },
      { status: 410 },
    );
  }
  if (new Date(invite.expiresAt) < new Date()) {
    await (prisma as any).staffInvitation.update({
      where: { id: invite.id },
      data: { status: "EXPIRED" },
    });
    return NextResponse.json({ success: false, error: "Invitation has expired" }, { status: 410 });
  }

  const [company, role] = await Promise.all([
    prisma.company.findUnique({ where: { id: invite.companyId }, select: { name: true, slug: true, logoUrl: true } }),
    invite.roleId
      ? prisma.role.findUnique({ where: { id: invite.roleId }, select: { name: true } })
      : Promise.resolve(null),
  ]);

  return NextResponse.json({
    success: true,
    data: {
      email: invite.email,
      name: invite.name || "",
      jobTitle: invite.jobTitle || "Staff Member",
      department: invite.department || "General",
      roleName: role?.name || "Staff Member",
      companyName: company?.name || "SalesmanPro",
      companySlug: company?.slug || "",
      companyLogo: company?.logoUrl || null,
      expiresAt: invite.expiresAt,
    },
  });
}

// POST /api/auth/accept-invite — set password, activate account, and create/link StaffProfile
export async function POST(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") || "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(`invite-post:${ip}`, 15, 60_000)) {
    return NextResponse.json({ success: false, error: "Too many attempts. Please try again shortly." }, { status: 429 });
  }

  try {
    const rawBody = await req.json().catch(() => ({}));
    const parsed = acceptSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 },
      );
    }

    const { token, password, name, phone } = parsed.data;
    const invite = await (prisma as any).staffInvitation.findUnique({
      where: { tokenHash: hashToken(token) },
    });

    if (!invite || invite.status !== "PENDING") {
      return NextResponse.json({ success: false, error: "Invitation is invalid or already used" }, { status: 400 });
    }
    if (new Date(invite.expiresAt) < new Date()) {
      await (prisma as any).staffInvitation.update({
        where: { id: invite.id },
        data: { status: "EXPIRED" },
      });
      return NextResponse.json({ success: false, error: "Invitation has expired" }, { status: 410 });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const emailLower = invite.email.toLowerCase();

    let user = await prisma.user.findUnique({ where: { email: emailLower } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          email: emailLower,
          name: name || invite.name || emailLower.split("@")[0],
          phone: phone || undefined,
          password: hashedPassword,
          role: "STAFF",
          companyId: invite.companyId,
          isActive: true,
          status: "ACTIVE",
          emailVerified: true,
        },
      });
    } else {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          password: hashedPassword,
          name: name || user.name || invite.name,
          phone: phone || user.phone,
          companyId: user.companyId || invite.companyId,
          role: user.role === "USER" || user.role === "CONSUMER" ? "STAFF" : user.role,
          isActive: true,
          status: "ACTIVE",
          emailVerified: true,
        },
      });
    }

    let rolePerms: string[] = [];
    if (invite.roleId) {
      const roleRec = await prisma.role.findFirst({
        where: { id: invite.roleId, companyId: invite.companyId },
        select: { permissions: true },
      });
      if (roleRec) rolePerms = normalizePermissions(roleRec.permissions);
    }

    const grantedPermissions = normalizePermissions(invite.grantedPermissions);
    const posPermissions = mapCanonicalToPosPermissions([...rolePerms, ...grantedPermissions]);
    const loginCode = Math.floor(100000 + Math.random() * 900000).toString();

    const existingStaff = await prisma.staffProfile.findUnique({ where: { userId: user.id } });
    if (!existingStaff) {
      await (prisma.staffProfile as any).create({
        data: {
          userId: user.id,
          companyId: invite.companyId,
          jobTitle: invite.jobTitle || "Staff Member",
          department: invite.department || "General",
          employmentStatus: "ACTIVE",
          startDate: new Date(),
          loginCode,
          codeHash: hashPOSCode(loginCode),
          roleId: invite.roleId || undefined,
          accessScope: invite.accessScope || "COMPANY",
          assignedLocationIds: Array.isArray(invite.assignedLocationIds) ? invite.assignedLocationIds : [],
          grantedPermissions,
          posPermissions,
          isPosActive: true,
        },
      });
    } else if (existingStaff.companyId === invite.companyId) {
      await (prisma.staffProfile as any).update({
        where: { id: existingStaff.id },
        data: {
          employmentStatus: "ACTIVE",
          suspendedAt: null,
          roleId: invite.roleId || existingStaff.roleId,
          accessScope: invite.accessScope || existingStaff.accessScope,
          assignedLocationIds: Array.isArray(invite.assignedLocationIds)
            ? invite.assignedLocationIds
            : existingStaff.assignedLocationIds,
          grantedPermissions,
          posPermissions,
        },
      });
    }

    await (prisma as any).staffInvitation.update({
      where: { id: invite.id },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });

    await invalidateUserAuthCache(user.id, invite.companyId);

    const company = await prisma.company.findUnique({
      where: { id: invite.companyId },
      select: { slug: true },
    });

    return NextResponse.json({
      success: true,
      message: "Account activated successfully! You can now sign in.",
      data: {
        email: emailLower,
        loginCode,
        signInUrl: `/signin?email=${encodeURIComponent(emailLower)}`,
        companySlug: company?.slug || "",
      },
    });
  } catch (err) {
    console.error("[ACCEPT_INVITE_ERROR]", err);
    return NextResponse.json({ success: false, error: "Failed to activate staff account" }, { status: 500 });
  }
}
