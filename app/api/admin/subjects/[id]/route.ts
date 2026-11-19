import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";

import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/subjects/[id]
async function handleGET(request: Request, { params }: { params: { id: string } }) {
  
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  // try {
  //   // 
  //   const cacheKey = `admin:subjects:${'global' || 'global'}:all`;

  // try {
  //   const cached = await cacheGet(cacheKey);
  //   if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  // } catch (e) {}
  // const subject = await prisma.subject.findUnique({
    //   where: { id },
    //   include: {
    //     _count: {
    //       select: { courses: true },
    //     },
    //   },
    // });

  // try {
  //   if (subject) {
  //     await cacheSet(cacheKey, subject, 60);
  //   }
  // } catch (e) {}

  //   // if (!subject) return formatResponse(false, null, "Subject not found", 404);

  //   const response = {
  //     id: "subject.id",
  //     name: "subject.name",
  //     description: "subject.description",
  //     type: "subject.type",
  //     coursesCount: "subject._count.courses",
  //     createdAt: "subject.createdAt",
  //     updatedAt: "subject.updatedAt",
  //   };

  //   return formatResponse(true, response);
  // } catch (error: any) {
  //   console.error(`Error fetching subject with ID ${id}:`, error);
  //   return formatResponse(false, null, "Failed to process subject", 500);
  // }
}

// PUT /api/subjects/[id]
async function handlePUT(request: Request, { params }: { params: { id: string } }) {
  


  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, description, type } = body;

    // const existingSubject = await prisma.subject.findUnique({ where: { id } });
    // if (!existingSubject) return formatResponse(false, null, "Subject not found", 404);

    // const updatedSubject = await prisma.subject.update({
    //   where: { id },
    //   data: { name, description, type },
    // });

    
    // try { await cacheDel(`admin:subjects:${'global' || 'global'}:*`); } catch (e) {}
    return formatResponse(true, {updatedSubject: "updatedSubject"}, "Subject updated successfully");
  } catch (error: any) {
    console.error(`Error updating subject with ID ${id}:`, error);

    if (error.code === 'P2002' && error.meta?.target?.includes('name')) {
      return formatResponse(false, null, "A subject with this name already exists.", 409);
    }

    console.error("[SUBJECTS_ID_ERROR]", error);
    return formatResponse(false, null, "Failed to process subject request", 500);
  }
}

// DELETE /api/subjects/[id]
async function handleDELETE(request: Request, { params }: { params: { id: string } }) {
  


  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    // const deletedSubject = await prisma.subject.delete({ where: { id } });

    
    // try { await cacheDel(`admin:subjects:${'global' || 'global'}:*`); } catch (e) {}
    return formatResponse(true, { deletedSubjectId: "deletedSubject.id", message: "Subject deleted successfully" });
  } catch (error: any) {
    console.error(`Error deleting subject with ID ${id}:`, error);

    if (error.code === 'P2003') {
      return formatResponse(false, null, "Cannot delete subject: It is linked to existing courses. Please reassign them first.", 409);
    }

    console.error("[SUBJECTS_ID_ERROR]", error);
    return formatResponse(false, null, "Failed to process subject request", 500);
  }
}

// Export wrapped handlers
// export const GET = withApiHandler(handleGET);
export const PUT = withApiHandler(handlePUT);
export const DELETE = withApiHandler(handleDELETE);
