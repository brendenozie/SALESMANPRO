// app/api/profile/route.ts
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { authOptions } from "@/lib/auth";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
/** What a customer sees of their own account. Never the whole record: it holds the password hash. */
const PROFILE = { id: true, name: true, email: true, phone: true, image: true, createdAt: true } as const;

async function GETHandler() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const user = await prisma.user.findUnique({ where: { id: (session.user as any).id }, select: PROFILE });
  return NextResponse.json(user);
}

async function POSTHandler(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { name, image } = body;

  const updated = await prisma.user.update({
    where: { id: (session.user as any).id },
    data: { name, image },
    select: PROFILE,
  });

  return NextResponse.json(updated);
}

export const GET = withApiHandler(GETHandler);
export const POST = withApiHandler(POSTHandler);
export const PUT = withApiHandler(POSTHandler);