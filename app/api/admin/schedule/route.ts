import { ContentStatus, VideoStatus } from "@prisma/client";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { clearMediaCaches } from "@/lib/media/adminService";

// The publishing schedule screen uses /api/admin/content. This is the older combined list.
const day = (date?: Date | null) => (date ? date.toISOString().split("T")[0] : "N/A");

const itemSchema = z.object({
  id: z.string().max(64).optional(),
  type: z.enum(["Article", "Video"]),
  title: z.string().trim().min(1).max(200).optional(),
  status: z.string().max(40).optional(),
  date: z.coerce.date().nullish(),
});

export const GET = withApiHandler(async (_req: Request, context: any) => {
  const companyId = context.companyId;
  const [contents, videos] = await Promise.all([
    prisma.content.findMany({
      where: { companyId, status: { in: ["Scheduled", "Draft"] } },
      take: 200,
      select: { id: true, title: true, status: true, publishDate: true },
    }),
    prisma.video.findMany({
      where: { companyId, status: { in: ["PUBLISHED", "PROCESSING", "DRAFT"] } },
      take: 200,
      select: { id: true, title: true, status: true, createdAt: true },
    }),
  ]);
  const items = [
    ...contents.map((c) => ({ ...c, date: day(c.publishDate), type: "Article" })),
    ...videos.map((v) => ({ ...v, date: day(v.createdAt), type: "Video" })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return formatResponse(true, items, "Schedule fetched successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"] });

export const PATCH = withApiHandler(async (req: Request, context: any) => {
  const parsed = await parseJsonBody(req, itemSchema);
  if (!parsed.success) return parsed.response;
  const { id, type, title, status, date } = parsed.data;
  const where = { id, companyId: context.companyId };
  const known = type === "Article" ? ContentStatus : VideoStatus;
  if (!id || (status && !(status in known))) return formatResponse(false, null, "Choose an item and a valid status.", 400);

  const updated =
    type === "Article"
      ? await prisma.content.update({
          where,
          data: { title, ...(status ? { status: status as ContentStatus, published: status === "Published" } : {}), ...(date ? { publishDate: date } : {}) },
        })
      : await prisma.video.update({ where, data: { title, ...(status ? { status: status as VideoStatus } : {}) } });
  await clearMediaCaches(context.companyId);
  return formatResponse(true, updated, "Content updated successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"] });
