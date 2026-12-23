import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { z } from "zod";

const createProjectSchema = z.object({
  name: z.string().min(2, "Project name is required"),
  description: z.string().optional().nullable(),
  objectives: z.string().optional().nullable(),
  category: z.string().optional().nullable(),
  location: z.string().optional().nullable(),
  targetBeneficiaries: z.number().int().nonnegative().optional().nullable(),
  programId: z.string().optional().nullable(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  status: z.enum(["PLANNING", "ONGOING", "COMPLETED", "ARCHIVED", "CANCELLED"]).default("ONGOING"),
  budget: z.number().nonnegative().optional().nullable(),
  mediaUrls: z.string().optional().nullable(),
  isPublic: z.boolean().optional().default(false),
  isFeatured: z.boolean().optional().default(false),
  clientName: z.string().optional().nullable(),
  deliverables: z.string().optional().nullable(),
  outcomes: z.string().optional().nullable(),
  documentUrls: z.string().optional().nullable(),
  seoTitle: z.string().optional().nullable(),
  seoDescription: z.string().optional().nullable(),
});

export const GET = withApiHandler(
  async (_request: Request, { companyId }) => {
    if (!companyId) {
      return formatResponse(false, null, "Tenant companyId is required", 400);
    }

    const cacheKey = buildTenantCacheKey(companyId, "projects", {});
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch { }

    const projects = await prisma.project.findMany({
      where: { companyId },
      take: 200,
      include: {
        program: { select: { id: true, name: true } },
        milestones: { orderBy: { dueDate: "asc" } },
        impactIndicators: true,
        tasks: true,
        events: true,
        donations: { where: { status: "SUCCESS" }, select: { id: true, amount: true, currency: true } },
        members: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    try {
      await cacheSet(cacheKey, projects, 60);
    } catch { }

    return formatResponse(true, projects, "Projects fetched successfully", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { programId: "nonprofitProgram" } }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    const user = context.user;
    if (!companyId || !user?.id) {
      return formatResponse(false, null, "Unauthorized or missing tenant context", 401);
    }
    if (!hasNonprofitCapability(user, "PROJECT_MANAGE", context.permissions) && !context.authContext?.isCompanyOwner) {
      return formatResponse(false, null, "Forbidden: Insufficient permissions to create projects", 403);
    }

    const raw = await request.json();
    const parsed = createProjectSchema.safeParse({
      ...raw,
      budget: raw.budget !== undefined && raw.budget !== null && raw.budget !== "" ? Number(raw.budget) : null,
      targetBeneficiaries:
        raw.targetBeneficiaries !== undefined && raw.targetBeneficiaries !== null && raw.targetBeneficiaries !== ""
          ? Number(raw.targetBeneficiaries)
          : null,
    });
    if (!parsed.success) {
      return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid project payload", 400);
    }

    const data = parsed.data;
    if (data.programId) {
      const program = await prisma.nonprofitProgram.findFirst({ where: { id: data.programId, companyId } });
      if (!program) return formatResponse(false, null, "Program not found in this organization", 404);
    }

    const newProject = await prisma.project.create({
      data: {
        companyId,
        programId: data.programId || null,
        name: data.name,
        description: data.description || null,
        objectives: data.objectives || null,
        category: data.category || null,
        location: data.location || null,
        targetBeneficiaries: data.targetBeneficiaries ?? null,
        startDate: data.startDate ? new Date(data.startDate) : undefined,
        endDate: data.endDate ? new Date(data.endDate) : undefined,
        status: data.status,
        budget: data.budget ?? null,
        mediaUrls: data.mediaUrls || null,
        isPublic: data.isPublic ?? false,
        isFeatured: data.isFeatured ?? false,
        clientName: data.clientName || null,
        deliverables: data.deliverables || null,
        outcomes: data.outcomes || null,
        documentUrls: data.documentUrls || null,
        seoTitle: data.seoTitle || null,
        seoDescription: data.seoDescription || null,
      },
      include: {
        milestones: { orderBy: { dueDate: "asc" } },
      },
    });

    await recordNonprofitAudit({
      action: "PROJECT_CREATED",
      userId: user.id,
      companyId,
      entityType: "Project",
      entityId: newProject.id,
    });

    try {
      await cacheDel(`tenant:${companyId}:projects:*`);
      await revalidateCompanyCache(companyId);
    } catch { }

    return formatResponse(true, newProject, "Project created successfully", 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { programId: "nonprofitProgram" } }
);
