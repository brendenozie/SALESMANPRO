import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { resolveCompany, listClassSchedules, bookClassWithCapacity } from "@/server/services/fitnessService";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const bookSchema = z.object({
  classScheduleId: z.string().min(1),
  notes: z.string().optional(),
});

export const GET = withApiHandler(
  async (_request, { params }) => {
    const slug = params?.slug as string;
    const company = await resolveCompany(slug);
    if (!company) {
      return formatResponse(false, null, "Gym not found", 404);
    }

    const schedules = await listClassSchedules(company.id, { upcomingOnly: true });
    return formatResponse(true, schedules, "Upcoming class schedules retrieved", 200);
  },
  { requireAuth: false }
);

export const POST = withApiHandler(
  async (request, { params, user }) => {
    if (!user?.id) {
      return formatResponse(false, null, "Authentication required", 401);
    }
    const slug = params?.slug as string;
    const company = await resolveCompany(slug);
    if (!company) {
      return formatResponse(false, null, "Gym not found", 404);
    }

    const parsed = await parseJsonBody(request, bookSchema);
    if (!parsed.success) return parsed.response;

    const consumer = await prisma.consumer.findFirst({
      where: { companyId: company.id, userId: user.id },
      select: { id: true },
    });
    if (!consumer) {
      return formatResponse(false, null, "Active member profile not found for this gym", 404);
    }

    try {
      const result = await bookClassWithCapacity(company.id, {
        classScheduleId: parsed.data.classScheduleId,
        consumerId: consumer.id,
        notes: parsed.data.notes,
      });
      return formatResponse(
        true,
        result,
        result.waitlisted ? "Class is full; added to waitlist." : "Class spot reserved!",
        201
      );
    } catch (err: any) {
      return formatResponse(false, null, err?.message || "Failed to book class", 400);
    }
  },
  { requireAuth: true }
);
