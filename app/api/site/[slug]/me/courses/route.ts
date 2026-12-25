import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { LmsError, usesLms } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";
import { getLearnerHome } from "@/lib/lms/learnerPortal";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

async function academy(context: any) {
  const company = await prisma.company.findUnique({ where: { slug: String(context.params.slug) }, select: { id: true } });
  if (!company || !(await usesLms(company.id))) throw new LmsError("Academy not found", 404);
  return company.id;
}

/** The signed-in person's own courses, marks, certificates and payments at this academy. */
export const GET = withApiHandler(async (_request: Request, context: any) =>
  answer(async () => formatResponse(true, await getLearnerHome(await academy(context), context.user.id), null, 200)),
);

const schema = z.object({ name: z.string().trim().min(1, "Enter your name.").max(120), phone: z.string().trim().max(30).optional().nullable() });

export const PATCH = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    await academy(context);
    const parsed = await parseJsonBody(request, schema);
    if (!parsed.success) return parsed.response;
    const saved = await prisma.user.update({ where: { id: context.user.id }, data: { name: parsed.data.name, phone: parsed.data.phone || null }, select: { name: true, phone: true } });
    return formatResponse(true, saved, "Your details are saved", 200);
  }),
);
