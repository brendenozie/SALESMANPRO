import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const updateProfileSchema = z.object({
  name: z.string().trim().max(120).optional(),
  username: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  bio: z.string().trim().max(1000).optional(),
  address: z.string().trim().max(500).optional(),
  avatarUrl: z.string().trim().max(1000).optional(),
  profilePicture: z.string().trim().max(1000).optional(),
});

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  const session = await getServerSession(authOptions());
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      phone: true,
      bio: true,
      address: true,
      profilePicture: true,
      image: true,
      role: true,
      emailVerified: true,
      createdAt: true,
    },
  });

  if (!user) {
    return NextResponse.json({ message: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ user });
}

export async function PUT(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  const session = await getServerSession(authOptions());
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const parsedBody = await parseJsonBody(req, updateProfileSchema);
  if (!parsedBody.success) return parsedBody.response;
  const { name, username, phone, bio, address, avatarUrl, profilePicture } = parsedBody.data;
  const imageToSave = profilePicture || avatarUrl;

  const dataToUpdate: any = {};
  if (typeof name === "string") dataToUpdate.name = name;
  if (typeof username === "string") dataToUpdate.username = username;
  if (typeof phone === "string") dataToUpdate.phone = phone;
  if (typeof bio === "string") dataToUpdate.bio = bio;
  if (typeof address === "string") dataToUpdate.address = address;
  if (typeof imageToSave === "string") {
    dataToUpdate.image = imageToSave;
    dataToUpdate.profilePicture = imageToSave;
  }

  const updatedUser = await prisma.user.update({
    where: { id: session.user.id },
    data: dataToUpdate,
  });

  return NextResponse.json({
    message: "Profile updated successfully",
    user: {
      id: updatedUser.id,
      name: updatedUser.name,
      username: updatedUser.username,
      email: updatedUser.email,
      phone: updatedUser.phone,
      bio: updatedUser.bio,
      address: updatedUser.address,
      profilePicture: updatedUser.profilePicture || updatedUser.image,
    },
  });
}
