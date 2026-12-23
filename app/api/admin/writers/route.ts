// app/api/admin/writers/route.ts
import { randomInt } from "crypto";
import bcrypt from "bcryptjs";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { WRITER_SELECT, listWriters, writerInputSchema } from "@/lib/blog/writers";

export const GET = withApiHandler(
  async (_request, context) => {
    const writers = await listWriters(context.companyId!);
    return formatResponse(true, writers, "Writers fetched successfully", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish", "staff.view"] },
);

export const POST = withApiHandler(
  async (request, context) => {
    const companyId = context.companyId!;
    const parsed = await parseJsonBody(request, writerInputSchema);
    if (!parsed.success) return parsed.response;
    const { name, email, password, role = "WRITER", phone, bio, address, profilePicture, status = "Active" } = parsed.data;

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true, companyId: true, staffProfile: { select: { companyId: true } }, Writer: { select: { id: true }, take: 1 } },
    });

    let userId: string;
    if (existing) {
      const belongsHere = existing.companyId === companyId || existing.staffProfile?.companyId === companyId;
      if (!belongsHere) {
        return formatResponse(false, null, "This email already has an account. Invite them from Staff instead.", 409);
      }
      if (existing.Writer.length > 0) {
        return formatResponse(false, null, "This person is already a writer.", 409);
      }
      // Keep the role they already have: they may be an editor or an admin.
      userId = existing.id;
    } else {
      if (!password) {
        return formatResponse(false, null, "Set a password of at least 8 characters so they can sign in.", 400);
      }
      const user = await prisma.user.create({
        data: {
          email,
          name,
          role,
          companyId,
          password: await bcrypt.hash(password, 12),
          isActive: true,
          status: "ACTIVE",
          emailVerified: true,
          staffProfile: {
            create: { companyId, jobTitle: "Writer", department: "Content", employmentStatus: "ACTIVE" },
          },
        },
        select: { id: true },
      });
      userId = user.id;
    }

    let loginCode = "";
    while (!loginCode) {
      const candidate = String(randomInt(100_000, 1_000_000));
      const taken = await prisma.writer.findUnique({ where: { loginCode: candidate }, select: { id: true } });
      if (!taken) loginCode = candidate;
    }

    const writer = await prisma.writer.create({
      data: { userId, companyId, phone, bio, address, profilePicture, loginCode, status },
      select: WRITER_SELECT,
    });
    return formatResponse(
      true,
      { ...writer, totalArticles: 0, articlesThisMonth: 0, lastArticleDate: null },
      "Writer created successfully",
      201,
    );
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["staff.create"] },
);
