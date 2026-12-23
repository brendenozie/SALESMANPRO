// app/api/admin/writers/[id]/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler, type HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { invalidateUserAuthCache } from "@/lib/rbac";
import { WRITER_ROLES, WRITER_SELECT, withArticleFigures, writerInputSchema } from "@/lib/blog/writers";

async function findWriter(context: HandlerContext) {
  const { id } = await context.params;
  if (!isValidObjectId(id)) return null;
  return prisma.writer.findFirst({ where: { id, companyId: context.companyId! }, select: WRITER_SELECT });
}

export const GET = withApiHandler(
  async (_request, context) => {
    const writer = await findWriter(context);
    if (!writer) return formatResponse(false, null, "Writer not found", 404);
    const [result] = await withArticleFigures(context.companyId!, [writer]);
    return formatResponse(true, result, "Writer fetched successfully", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish", "staff.view"] },
);

export const PUT = withApiHandler(
  async (request, context) => {
    const writer = await findWriter(context);
    if (!writer) return formatResponse(false, null, "Writer not found", 404);

    const parsed = await parseJsonBody(request, writerInputSchema.partial());
    if (!parsed.success) return parsed.response;
    const { name, email, role, phone, bio, address, profilePicture, status } = parsed.data;

    if (writer.userId && writer.user) {
      // Only writer accounts are edited here. An admin or editor listed as a writer keeps their login and role.
      const isWriterAccount = (WRITER_ROLES as readonly string[]).includes(writer.user.role || "");
      if (!isWriterAccount && ((email && email !== writer.user.email) || role)) {
        return formatResponse(false, null, "Change this person's email or role from Staff.", 403);
      }
      if (email && email !== writer.user.email) {
        const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
        if (taken) return formatResponse(false, null, "Another account uses this email.", 409);
      }
      await prisma.user.update({
        where: { id: writer.userId },
        data: { ...(name ? { name } : {}), ...(email ? { email } : {}), ...(role ? { role } : {}) },
      });
      if (role) await invalidateUserAuthCache(writer.userId, context.companyId);
    }

    const updated = await prisma.writer.update({
      where: { id: writer.id },
      data: { phone, bio, address, profilePicture, status },
      select: WRITER_SELECT,
    });
    const [result] = await withArticleFigures(context.companyId!, [updated]);
    return formatResponse(true, result, "Writer updated successfully", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["staff.edit"] },
);

export const DELETE = withApiHandler(
  async (_request, context) => {
    const writer = await findWriter(context);
    if (!writer) return formatResponse(false, null, "Writer not found", 404);
    await prisma.writer.delete({ where: { id: writer.id } });
    return formatResponse(true, null, "Writer removed. Their login is managed in Staff.", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["staff.delete"] },
);
