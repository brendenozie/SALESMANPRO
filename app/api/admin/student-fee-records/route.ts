import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/student-fee-records/route.ts

import { getStudentFeeRecords, createStudentFeeRecord, StudentFeeRecord } from '@/lib/data';
import { formatResponse } from "@/lib/formatResponse";
import prisma from '@/server/db/prismadb';
import { withApiHandler } from '@/lib/hooks/withApiHandler';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
interface Context {
  params?: any;
}

// GET handler – fetch all student fee records
async function getAllStudentFees(req: Request, context: Context & { companyId?: string }) {
  
  // console.log('Fetching student fee records for company :', context);

  // const companySlug = req.params?.slug;
  const companyId = context.companyId;
  
  if (!companyId) {
    return formatResponse(false, null, 'Company slug is required.', 400);
  }

  const cacheKey = buildTenantCacheKey(companyId, "studentFeeRecords", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  try {
    const records = await getStudentFeeRecords(companyId);
    try { await cacheSet(cacheKey, records, 60); } catch (e) {}
    return formatResponse(true, records, 'Fetched student fee records successfully.');
  } catch (error: any) {
    console.error('Error fetching student fee records:', error);
    return formatResponse(false, null, 'Failed to fetch student fee records', 500);
  }
}
``
// POST handler – create a new student fee record
async function createStudentFee(req: Request, context: any) {
  const companyId = context.companyId;
  
  const parsedBody = await parseJsonBody(req, portalPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;

  try {
    const body: { studentId: string; academicYear: string; term: string } = parsedBody.data as any;
    const { studentId, academicYear, term } = body;

    if (!studentId || !academicYear || !term) {
      return formatResponse(false, null, 'Missing required fields: studentId, academicYear, term.', 400);
    }

    const newRecord = await createStudentFeeRecord(studentId, academicYear, term);

    if (!newRecord) {
      return formatResponse(false, null, 'Failed to create student fee record. Student not found or other issue.', 404);
    }

    try {
      await cacheDel(`tenant:${newRecord.studentId}:studentFeeRecords:*`);
      await cacheDel(`admin:studentFeeRecords:*`);
    } catch (e) {}
    return formatResponse(true, newRecord, 'Student fee record created successfully.', 201);
  } catch (error: any) {
    console.error('Error creating student fee record:', error);

    // Handle unique constraint violation for (studentId, academicYear, term)
    if (error.code === 'P2002' && error.meta?.target?.includes('studentId_academicYear_term')) {
      return formatResponse(false, null, 'A fee record for this student, academic year, and term already exists.', 409);
    }

    return formatResponse(false, null, 'Failed to create student fee record', 500);
  }
}

// Export handlers wrapped with withApiHandler
export const GET = withApiHandler(getAllStudentFees, { requireAuth: true, requireTenant: true, requiredPermissions: ["finance.view", "finance.transactions", "school.manage"], companyRecords: { studentId: "student" } });
export const POST = withApiHandler(createStudentFee, { requireAuth: true, requireTenant: true, requiredPermissions: ["finance.transactions"], companyRecords: { studentId: "student" } });
