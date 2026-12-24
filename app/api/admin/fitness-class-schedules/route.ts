import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { createClassSchedule, listClassSchedules } from "@/server/services/fitnessService";
import { classScope, FITNESS_VIEW, fitnessAbilities } from "@/lib/fitness/access";
import { answer } from "@/lib/fitness/http";

const createScheduleSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().max(2000).optional(),
  educatorId: z.string().optional().nullable(),
  locationId: z.string().optional().nullable(),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  maxCapacity: z.coerce.number().int().min(1).max(5000).optional(),
  price: z.coerce.number().min(0).optional(),
  repeatWeeks: z.coerce.number().int().min(1).max(26).optional(),
});

export const GET = withApiHandler(
  async (request, context) => {
    const { searchParams } = new URL(request.url);
    const schedules = await listClassSchedules(context.companyId!, { upcomingOnly: searchParams.get("upcomingOnly") === "true", scope: classScope(context.authContext) });
    return formatResponse(true, schedules, "Class schedules retrieved", 200, { abilities: fitnessAbilities(context.authContext) } as any);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: FITNESS_VIEW }
);

export const POST = withApiHandler(
  (request, context) =>
    answer(async () => {
      const parsed = await parseJsonBody(request, createScheduleSchema);
      if (!parsed.success) return parsed.response;
      return formatResponse(true, await createClassSchedule(context.companyId!, parsed.data), "Class schedule created", 201);
    }, "[FITNESS_CLASS_CREATE]"),
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
