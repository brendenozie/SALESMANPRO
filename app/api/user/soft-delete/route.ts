import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import bcrypt from "bcryptjs";
import prisma from "@/server/db/prismadb";
import { authOptions } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const softDeleteSchema = z.object({
  password: z.string().optional(),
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

  const parsedBody = await parseJsonBody(req, softDeleteSchema);
  if (!parsedBody.success) return parsedBody.response;
  const { password } = parsedBody.data;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
  });

  if (!user) {
    return NextResponse.json({ message: "User not found" }, { status: 404 });
  }

  // 🔐 Require password if credentials user
  if (user.password) {
    if (!password) {
      return NextResponse.json(
        { message: "Password confirmation required" },
        { status: 400 }
      );
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return NextResponse.json(
        { message: "Incorrect password" },
        { status: 400 }
      );
    }
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      isActive: false,
      deletedAt: new Date(),
    },
  });

  return NextResponse.json({
    message: "Account deactivated. You can restore it within 30 days.",
  });
}
