import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/[adminSlug]/trainers/[trainerId]/route.ts
import prisma from '@/server/db/prismadb';
import { formatResponse } from "@/lib/formatResponse";

import { withApiHandler } from '@/lib/hooks/withApiHandler';

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// PUT /api/admin/[adminSlug]/trainers/[trainerId]
// Updates an existing trainer
async function handlePUT(request: Request, context: any) {
  const { trainerId } = context.params;
    if (!isValidObjectId(trainerId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, 'Authorized tenant companyId is required', 403);

  try {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, email, phone, specialty, bio, certifications, photoUrl, status, commissionRate, flatSessionFee } = body;

    const company = companyId ? { id: companyId } : null;
    if (!company) return formatResponse(false, null, 'Company not found', 404);

    const existingTrainer = await prisma.educator.findUnique({
      where: { id: trainerId },
      include: { user: true },
    });
    if (!existingTrainer || existingTrainer.companyId !== company.id) {
      return formatResponse(false, null, 'Trainer not found or does not belong to this company', 404);
    }

    if (email !== undefined && email !== existingTrainer.user?.email && existingTrainer.user && !(await mayEditLogin(companyId, existingTrainer.user, ['EDUCATOR']))) {
      return formatResponse(false, null, "This person signs in with another account type. Their email is managed in Staff.", 403);
    }

    const updatedTrainerData = await prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id: existingTrainer.userId || "" },
        data: { name, email, phone: phone || null },
      });

      const updatedEducator = await tx.educator.update({
        where: { id: trainerId },
        data: {
          specialty,
          bio: bio || null,
          certifications: certifications || [],
          photoUrl: photoUrl || null,
          status,
          ...(commissionRate !== undefined ? { commissionRate: Number(commissionRate) || 0 } : {}),
          ...(flatSessionFee !== undefined ? { flatSessionFee: Number(flatSessionFee) || 0 } : {}),
        },
        include: { user: { select: { id: true, name: true, email: true, phone: true } } },
      });

      return updatedEducator;
    });

    try {
      await cacheDel(`tenant:${company.id}:trainers:*`);
      await cacheDel(`admin:trainers:*`);
    } catch (e) {}
    return formatResponse(true, {
      id: updatedTrainerData.id,
      userId: updatedTrainerData.userId,
      name: updatedTrainerData.user?.name ?? 'N/A',
      email: updatedTrainerData.user?.email ?? 'N/A',
      phone: updatedTrainerData.user?.phone ?? 'N/A',
      specialty: updatedTrainerData.specialty ?? 'General Fitness',
      bio: updatedTrainerData.bio ?? 'No bio available.',
      certifications: updatedTrainerData.certifications ?? [],
      photoUrl: updatedTrainerData.photoUrl || null,
      status: updatedTrainerData.status,
      commissionRate: updatedTrainerData.commissionRate ?? 0,
      flatSessionFee: updatedTrainerData.flatSessionFee ?? 0,
    });
  } catch (error: any) {
    console.error(`Error updating trainer ${trainerId}:`, error);
    if (error.code === 'P2025') return formatResponse(false, null, 'Trainer not found', 404);
    if (error.code === 'P2002') return formatResponse(false, null, 'Another user with this email already exists', 409);
    return formatResponse(false, null, 'Failed to update trainer', 500);
  }
}

// DELETE /api/admin/[adminSlug]/trainers/[trainerId]
// Deletes a specific trainer
async function handleDELETE(request: Request, context: any) {
  const { trainerId } = context.params;
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, 'Authorized tenant companyId is required', 403);
    if (!isValidObjectId(trainerId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  


  try {
    const company = companyId ? { id: companyId } : null;
    if (!company) return formatResponse(false, null, 'Company not found', 404);

    const trainerToDelete = await prisma.educator.findUnique({
      where: { id: trainerId },
      select: { companyId: true, userId: true },
    });
    if (!trainerToDelete || trainerToDelete.companyId !== company.id) {
      return formatResponse(false, null, 'Trainer not found or does not belong to this company', 404);
    }

    const ahead = { companyId: company.id, educatorId: trainerId, startTime: { gte: new Date() } };
    const busy = (await prisma.fitnessClassSchedule.count({ where: { ...ahead, isCancelled: false } })) + (await prisma.booking.count({ where: { ...ahead, status: { in: ['CONFIRMED', 'PENDING'] } } }));
    if (busy > 0) return formatResponse(false, null, `This trainer still has ${busy} upcoming classes or sessions. Give them to someone else first, or set the trainer to inactive.`, 409);
    await prisma.educator.delete({ where: { id: trainerId } });
    // Their sign-in must not keep opening the gym.
    if (trainerToDelete.userId) await prisma.staffProfile.updateMany({ where: { userId: trainerToDelete.userId, companyId: company.id }, data: { employmentStatus: 'TERMINATED' } });
    
    try {
      await cacheDel(`tenant:${companyId}:trainers:*`);
      await cacheDel(`admin:trainers:*`);
    } catch (e) {}
    return formatResponse(true, { message: 'Trainer deleted successfully.' });
  } catch (error: any) {
    console.error(`Error deleting trainer ${trainerId}:`, error);
    if (error.code === 'P2025') return formatResponse(false, null, 'Trainer not found', 404);
    return formatResponse(false, null, 'Failed to delete trainer', 500);
  }
}

// Export handlers wrapped with withApiHandler
export const PUT = withApiHandler(handlePUT, { requireAuth: true, requireTenant: true, requiredPermissions: ["staff.edit"] });
export const DELETE = withApiHandler(handleDELETE, { requireAuth: true, requireTenant: true, requiredPermissions: ["staff.delete"] });
