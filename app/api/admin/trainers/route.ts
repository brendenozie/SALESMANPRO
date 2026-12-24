import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/[adminSlug]/trainers/route.ts
import prisma from '@/server/db/prismadb';
import bcrypt from 'bcryptjs';
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from '@/lib/hooks/withApiHandler';
import { GYM_TRAINER_TITLE } from '@/lib/rbac/roleTemplates';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Helper to generate unique 6-digit login codes
async function generateUniqueLoginCode(): Promise<string> {
  let code = '';
  let isUnique = false;
  while (!isUnique) {
    code = Math.floor(100000 + Math.random() * 900000).toString().padStart(6, '0');
    const existing = await prisma.educator.findUnique({ where: { loginCode: code } });
    if (!existing) isUnique = true;
  }
  return code;
}

// GET /api/admin/trainers
async function handleGET(_request: Request, context: { companyId?: string }) {
  const companyId = context.companyId;

  if (!companyId) return formatResponse(false, null, 'Authorized tenant companyId is required', 403);

  try {
    
    const cacheKey = buildTenantCacheKey(companyId, "trainers", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } });
  if (!company) return formatResponse(false, null, 'Company not found', 404);

    const trainers = await prisma.educator.findMany({
      where: { companyId: company.id },
      take: 100,
      include: { user: { select: { id: true, name: true, email: true, phone: true } } },
      orderBy: { createdAt: 'desc' },
    });

    const formatted = trainers.map(trainer => ({
      id: trainer.id,
      userId: trainer.userId,
      name: trainer.user?.name || 'N/A',
      email: trainer.user?.email || 'N/A',
      phone: trainer.user?.phone || 'N/A',
      specialty: trainer.specialty || 'General Fitness',
      bio: trainer.bio || 'No bio available.',
      certifications: trainer.certifications || [],
      photoUrl: trainer.photoUrl || null,
      status: trainer.status,
      commissionRate: trainer.commissionRate ?? 0,
      flatSessionFee: trainer.flatSessionFee ?? 0,
    }));

    try{ await cacheSet(cacheKey, formatted, 60); } catch (e) {}

    return formatResponse(true, formatted, "Fetched (Cached)", 200);
  } catch (error: any) {
    console.error('Error fetching trainers:', error);
    return formatResponse(false, null, 'Failed to fetch trainers', 500);
  }
}

// POST /api/admin/trainers
async function handlePOST(request: Request, context: any) {
  const companyId = context.companyId;

  if (!companyId) return formatResponse(false, null, 'Authorized tenant companyId is required', 403);

  try {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, email, password, phone, specialty, bio, certifications, photoUrl, status, commissionRate, flatSessionFee } = body;

    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } });
    if (!company) return formatResponse(false, null, 'Company not found', 404);

    if (!name || !email || !password || !specialty)
      return formatResponse(false, null, 'Name, email, password, and specialty are required', 400);
    if (password.length < 8) return formatResponse(false, null, 'Password must be at least 8 characters long', 400);

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) return formatResponse(false, null, 'A user with this email already exists', 409);

    const hashedPassword = await bcrypt.hash(password, 10);

    const newTrainer = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          name,
          email,
          password: hashedPassword,
          phone: phone || null,
          role: 'EDUCATOR',
          status: 'ACTIVE',
          company: { connect: { id: companyId } },
          staffProfile: { create: { 
            companyId,
            jobTitle: GYM_TRAINER_TITLE,
            accessScope: 'OWN_RECORDS',
            department: 'Fitness',
            employmentStatus: 'ACTIVE',
           } },
        },
      });

      const loginCode = await generateUniqueLoginCode();

      const newEducator = await tx.educator.create({
        data: {
          userId: newUser.id,
          companyId,
          loginCode,
          specialty,
          bio: bio || null,
          certifications: certifications || [],
          photoUrl: photoUrl || null,
          status: status || 'ACTIVE',
          commissionRate: commissionRate !== undefined ? Number(commissionRate) || 0 : 0,
          flatSessionFee: flatSessionFee !== undefined ? Number(flatSessionFee) || 0 : 0,
        },
        include: { user: { select: { id: true, name: true, email: true, phone: true } } },
      });

      return newEducator;
    });

    const formatted = {
      id: newTrainer.id,
      userId: newTrainer.userId,
      name: newTrainer.user?.name || 'N/A',
      email: newTrainer.user?.email || 'N/A',
      phone: newTrainer.user?.phone || 'N/A',
      specialty: newTrainer.specialty || 'General Fitness',
      bio: newTrainer.bio || 'No bio available.',
      certifications: newTrainer.certifications || [],
      photoUrl: newTrainer.photoUrl || null,
      status: newTrainer.status,
    };

    try{ await cacheSet(`admin:trainers:${companyId || 'global'}:*`, formatted, 60); } catch (e) {}
    return formatResponse(true, formatted, "Trainer created successfully", 201);
  } catch (error: any) {
    console.error('Error creating trainer:', error);
    return formatResponse(false, null, 'Failed to create trainer', 500);
  }
}

// Export with handlers wrapped
export const GET = withApiHandler(handleGET, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage", "fitness.desk", "staff.view"] });
export const POST = withApiHandler(handlePOST, { requireAuth: true, requireTenant: true, requiredPermissions: ["staff.create"] });
