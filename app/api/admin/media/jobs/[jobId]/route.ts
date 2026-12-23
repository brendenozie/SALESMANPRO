import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const patchJobSchema = z.object({
  action: z.enum(["retry", "cancel"]),
});

async function getJob(_req: Request, { params, companyId }: { params: any; companyId?: string }) {
  const { jobId } = await params;
  if (!isValidObjectId(jobId)) {
    return NextResponse.json({ error: "Invalid job ID" }, { status: 400 });
  }
  const job = await prisma.mediaJob.findFirst({
    where: { id: jobId, companyId: companyId! },
    select: {
      id: true,
      status: true,
      progress: true,
      error: true,
      outputVersionId: true,
      media: {
        select: {
          currentVersionId: true,
          url: true,
        },
      },
    },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  return NextResponse.json({ job });
}

export const PATCH = withApiHandler(
  async (request: NextRequest, context) => {
    const companyId = context.companyId!;
    const resolvedParams = await (context.params instanceof Promise
      ? context.params
      : Promise.resolve(context.params));
    const jobId = resolvedParams?.jobId as string;

    if (!isValidObjectId(jobId)) {
      return NextResponse.json({ success: false, error: "Invalid job ID" }, { status: 400 });
    }

    const parsed = await parseJsonBody(request, patchJobSchema);
    if (!parsed.success) return parsed.response;

    const existing = await prisma.mediaJob.findFirst({
      where: { id: jobId, companyId },
      select: { id: true, status: true },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Job not found for this store" },
        { status: 404 }
      );
    }

    if (parsed.data.action === "retry") {
      const updated = await prisma.mediaJob.update({
        where: { id: existing.id },
        data: {
          status: "QUEUED",
          progress: 0,
          error: null,
          completedAt: null,
        },
      });
      return NextResponse.json({ success: true, job: updated });
    }

    const updated = await prisma.mediaJob.update({
      where: { id: existing.id },
      data: {
        status: "CANCELLED",
        completedAt: new Date(),
      },
    });
    return NextResponse.json({ success: true, job: updated });
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords: { jobId: "mediaJob" } }
);

export const GET = withApiHandler(getJob, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords: { jobId: "mediaJob" } });
