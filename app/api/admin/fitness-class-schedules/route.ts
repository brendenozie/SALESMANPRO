import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { listClassSchedules, createClassSchedule } from "@/server/services/fitnessService";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const createScheduleSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  educatorId: z.string().optional().nullable(),
  locationId: z.string().optional().nullable(),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  maxCapacity: z.coerce.number().int().min(1).optional(),
  price: z.coerce.number().min(0).optional(),
});

export const GET = withApiHandler(
  async (request, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    }
    const { searchParams } = new URL(request.url);
    const upcomingOnly = searchParams.get("upcomingOnly") === "true";

    const schedules = await listClassSchedules(companyId, { upcomingOnly });
    return formatResponse(true, schedules, "Class schedules retrieved", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage"] }
);

export const POST = withApiHandler(
  async (request, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    }
    const parsed = await parseJsonBody(request, createScheduleSchema);
    if (!parsed.success) return parsed.response;

    try {
      const schedule = await createClassSchedule(companyId, parsed.data);
      return formatResponse(true, schedule, "Class schedule created", 201);
    } catch (err: any) {
      return formatResponse(false, null, err?.message || "Failed to create class schedule", 400);
    }
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
