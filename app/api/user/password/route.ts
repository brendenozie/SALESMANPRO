import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import bcrypt from "bcryptjs";
import prisma from "@/server/db/prismadb";
import { authOptions } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const updatePasswordSchema = z.object({
  oldPassword: z.string().optional(),
  newPassword: z.string().min(6, "New password must be at least 6 characters").max(200),
});

export async function PUT(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  const session = await getServerSession(authOptions());
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const parsedBody = await parseJsonBody(req, updatePasswordSchema);
  if (!parsedBody.success) return parsedBody.response;
  const { oldPassword, newPassword } = parsedBody.data;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
  });

  if (!user) {
    return NextResponse.json({ message: "User not found" }, { status: 404 });
  }

  // If user has a password, verify oldPassword
  if (user.password) {
    if (!oldPassword) {
      return NextResponse.json(
        { message: "Current password is required" },
        { status: 400 }
      );
    }
    const valid = await bcrypt.compare(oldPassword, user.password);
    if (!valid) {
      return NextResponse.json(
        { message: "Current password is incorrect" },
        { status: 400 }
      );
    }
  }

  const hashed = await bcrypt.hash(newPassword, 12);

  await prisma.user.update({
    where: { id: user.id },
    data: { password: hashed },
  });

  return NextResponse.json({ message: "Password updated successfully" });
}
