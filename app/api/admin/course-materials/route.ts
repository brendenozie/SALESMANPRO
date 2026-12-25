import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import prisma from "@/server/db/prismadb";
import { z } from "zod";

enum CourseMaterialType {
  DOCUMENT = "DOCUMENT",
  VIDEO = "VIDEO",
  LINK = "LINK",
  IMAGE = "IMAGE",
  AUDIO = "AUDIO",
  OTHER = "OTHER",
}

const CourseMaterialSchema = z
  .object({
    courseId: z.string().min(1),
    title: z.string().min(1),
    description: z.string().optional(),
    // The form sends the unused one empty.
    fileUrl: z.preprocess((v) => v || undefined, z.string().url().optional()),
    linkUrl: z.preprocess((v) => v || undefined, z.string().url().optional()),
    type: z.nativeEnum(CourseMaterialType),
    uploadedById: z.string().optional().nullable(), // an academy owner need not be an instructor
  })
  .refine((data) => !(data.fileUrl && data.linkUrl), {
    message: "Provide either fileUrl or linkUrl, not both.",
  });

export const GET = withApiHandler(async (req: Request, context: any) => {
  const { searchParams } = new URL(req.url);
  const courseId = searchParams.get("courseId");
  const companyId = context.companyId;

  if (!courseId && !companyId) {
    return formatResponse(
      false,
      null,
      "Either courseId or companyId is required.",
      400
    );
  }

  const cacheKey = buildTenantCacheKey(companyId, "course-materials", { courseId });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const materials = await prisma.courseMaterial.findMany({
    take: 200,
    where: {
      ...(courseId && { courseId }),
      ...(companyId && {
        course: { companyId },
      }),
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      courseId: true,
      title: true,
      description: true,
      fileUrl: true,
      linkUrl: true,
      type: true,
      createdAt: true,
      updatedAt: true,
      course: { select: { title: true } },
      uploadedById: true,
    },
  });

  const response = materials.map((m) => ({
    id: m.id,
    courseId: m.courseId,
    courseTitle: m.course?.title ?? "N/A",
    title: m.title,
    description: m.description,
    fileUrl: m.fileUrl,
    linkUrl: m.linkUrl,
    type: m.type,
    uploadedById: m.uploadedById,
    uploadedByName: "N/A",
    uploadedByEmail: "N/A",
    createdAt: m.createdAt?.toISOString(),
    updatedAt: m.updatedAt?.toISOString(),
  }));

  try {
    await cacheSet(cacheKey, response, 60);
  } catch (e) {}

  return formatResponse(true, response, null, 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { courseId: "course" } });

export const POST = withApiHandler(async (req: Request, context: any) => {
  const companyId = context.companyId;
  const auth = await verifyAuth(req);
  if (!auth.success)
    return formatResponse(false, null, auth.error, 401);

  const body = await req.json();
  const parsed = CourseMaterialSchema.safeParse(body);

  if (!parsed.success) {
    return formatResponse(
      false,
      null,
      parsed.error.errors.map((e) => e.message).join(", "),
      400
    );
  }

  const { courseId, title, description, fileUrl, linkUrl, type, uploadedById } = parsed.data;

  const [course, educator] = await Promise.all([
    prisma.course.findUnique({ where: { id: courseId }, select: { id: true } }),
    uploadedById ? prisma.educator.findUnique({ where: { id: uploadedById }, select: { id: true } }) : Promise.resolve(null),
  ]);

  if (!course)
    return formatResponse(false, null, "Invalid courseId.", 400);

  if (uploadedById && !educator)
    return formatResponse(false, null, "Invalid uploadedById.", 400);

  const created = await prisma.courseMaterial.create({
    data: {
      courseId,
      title,
      description,
      fileUrl,
      linkUrl,
      type,
      uploadedById: uploadedById || undefined,
    },
    select: {
      id: true,
      courseId: true,
      title: true,
      description: true,
      fileUrl: true,
      linkUrl: true,
      type: true,
      createdAt: true,
      updatedAt: true,
      course: { select: { title: true } },
      uploadedById: true,
    },
  });

  try {
    await cacheDel(`tenant:${companyId || created.id}:course-materials:*`);
    await cacheDel(`admin:course-materials:*`);
  } catch (e) {}

  return formatResponse(
    true,
    {
      id: created.id,
      courseId: created.courseId,
      courseTitle: created.course?.title ?? "N/A",
      title: created.title,
      description: created.description,
      fileUrl: created.fileUrl,
      linkUrl: created.linkUrl,
      type: created.type,
      uploadedById: created.uploadedById,
      uploadedByName: "N/A",
      uploadedByEmail: "N/A",
      createdAt: created.createdAt?.toISOString(),
      updatedAt: created.updatedAt?.toISOString(),
    },
    "Created successfully",
    201
  );
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { courseId: "course" } });
