import { cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// ✅ PUT: Update an Exam Category
const updateExamCategory = async (request: Request, context: HandlerContext) => {
  const id = context.params?.id;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { name, description, companyId: bodyCompanyId } = body;
  const companyId = context.companyId;

  if (!id) {
    return NextResponse.json({ message: "Exam Category ID is required." }, { status: 400 });
  }

  try {
    // 1. Check if the category exists and belongs to the company
    const existingCategory = await prisma.examCategory.findFirst({
      where: { id, ...(companyId ? { companyId } : {}) },
    });

    if (!existingCategory) {
      return NextResponse.json({ message: "Exam Category not found in this company." }, { status: 404 });
    }

    // 2. If name or companyId is changing, check for uniqueness conflict
    if (name || companyId) {
      const conflictCheck = await prisma.examCategory.findFirst({
        where: {
          companyId: companyId || existingCategory.companyId,
          name: name || existingCategory.name,
          NOT: { id },
        },
      });

      if (conflictCheck) {
        return NextResponse.json(
          { message: "A category with this name already exists for this company." },
          { status: 409 }
        );
      }
    }

    // 3. Perform the update
    const updatedCategory = await prisma.examCategory.update({
      where: { id: existingCategory.id },
      data: {
        name: name ?? undefined,
        description: description ?? undefined,
        companyId: companyId ?? undefined,
      },
    });

    // Invalidate caches
    try { await cacheDel(`admin:exam-categories:school:${updatedCategory.companyId}`); } catch (e) {}

    return NextResponse.json(updatedCategory, { status: 200 });
  } catch (error: any) {
    console.error("[PUT /api/admin/exam-categories/[id]] Error:", error);
    return NextResponse.json({ message: "Update failed" }, { status: 500 });
  }
};

// ✅ DELETE: Remove an Exam Category
const deleteExamCategory = async (request: Request, context: HandlerContext) => {
  const id = context.params?.id;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
  const searchParams = new URL(request.url).searchParams;
  const companyId = context.companyId;

  if (!id) {
    return NextResponse.json({ message: "Exam Category ID is required." }, { status: 400 });
  }

  try {
    // 1. Check if the category has related exams (Prevent accidental orphaned data)
    const categoryWithExams = await prisma.examCategory.findFirst({
      where: { id, ...(companyId ? { companyId } : {}) },
      include: { _count: { select: { exams: true } } },
    });

    if (!categoryWithExams) {
      return NextResponse.json({ message: "Exam Category not found in this company." }, { status: 404 });
    }

    if (categoryWithExams._count.exams > 0) {
      return NextResponse.json(
        { message: "Cannot delete category: It contains active exams. Delete or reassign exams first." },
        { status: 400 }
      );
    }

    // 2. Delete the record
    await prisma.examCategory.delete({
      where: { id: categoryWithExams.id },
    });

    // Invalidate caches
    try { await cacheDel(`admin:exam-categories:school:${categoryWithExams.companyId}`); } catch (e) {}

    return NextResponse.json({ message: "Category deleted successfully." }, { status: 200 });
  } catch (error: any) {
    console.error("[DELETE /api/admin/exam-categories/[id]] Error:", error);
    return NextResponse.json({ message: "Delete failed" }, { status: 500 });
  }
};

// ✅ Export wrapped handlers
export const PUT = withApiHandler(updateExamCategory, { requireAuth: true, requireRateLimit: true, requiredPermissions: ["school.manage"], companyRecords: { id: "examCategory" } });
export const DELETE = withApiHandler(deleteExamCategory, { requireAuth: true, requireRateLimit: true, requiredPermissions: ["school.manage"], companyRecords: { id: "examCategory" } });