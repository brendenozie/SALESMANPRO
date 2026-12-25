import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/student-fee-records/[id]/route.ts

import { getStudentFeeRecordById, updateStudentFeeRecord, deleteStudentFeeRecord, StudentFeeRecord } from '@/lib/data';
import { formatResponse } from "@/lib/formatResponse";

import { withApiHandler } from '@/lib/hooks/withApiHandler';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
interface Context {
  params: { id: string };
}

// GET handler
async function getStudentFee(req: Request, context: Context) {

  try {
    const { id } = context.params;
    const record = await getStudentFeeRecordById(id);
    if (!record) {
      return formatResponse(false, null, 'Student fee record not found.', 404);
    }
    try {
      await cacheDel(`tenant:${id}:studentFeeRecords:*`);
      await cacheDel(`admin:studentFeeRecords:*`);
    } catch (e) {}
    return formatResponse(true, record);
  } catch (error: any) {
    console.error('Error fetching student fee record:', error);
    return formatResponse(false, null, 'Failed to fetch student fee record', 500);
  }
}

// PUT handler
async function updateStudentFee(req: Request, context: Context) {

  try {
    const { id } = context.params;
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body: Partial<Pick<StudentFeeRecord, 'dueDate' | 'invoiceNumber'>> = parsed_body.data as any;

    if (Object.keys(body).length === 0) {
      return formatResponse(false, null, 'No update data provided.', 400);
    }

    const updatedRecord = await updateStudentFeeRecord(id, body);
    if (!updatedRecord) {
      return formatResponse(false, null, 'Student fee record not found or failed to update.', 404);
    }

    try {
      await cacheDel(`tenant:${id}:studentFeeRecords:*`);
      await cacheDel(`admin:studentFeeRecords:*`);
    } catch (e) {}
    return formatResponse(true, updatedRecord, 'Student fee record updated successfully.');
  } catch (error: any) {
    console.error('Error updating student fee record:', error);
    return formatResponse(false, null, 'Failed to update student fee record', 500);
  }
}

// DELETE handler
async function deleteStudentFee(req: Request, context: Context) {
  
  try {
    const { id } = context.params;
    const success = await deleteStudentFeeRecord(id);
    if (!success) {
      return formatResponse(false, null, 'Student fee record not found or failed to delete.', 404);
    }
    
    try {
      await cacheDel(`tenant:${id}:studentFeeRecords:*`);
      await cacheDel(`admin:studentFeeRecords:*`);
    } catch (e) {}
    return formatResponse(true, null, 'Student fee record deleted successfully.', 200);
  } catch (error: any) {
    console.error('Error deleting student fee record:', error);
    return formatResponse(false, null, 'Failed to delete student fee record', 500);
  }
}

// Export handlers wrapped with withApiHandler
export const GET = withApiHandler(getStudentFee, { requireAuth: true, requireTenant: true, requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { id: "studentFeeRecord" } });
export const PUT = withApiHandler(updateStudentFee, { requireAuth: true, requireTenant: true, requiredPermissions: ["finance.transactions"], companyRecords: { id: "studentFeeRecord" } });
export const DELETE = withApiHandler(deleteStudentFee, { requireAuth: true, requireTenant: true, requiredPermissions: ["finance.transactions"], companyRecords: { id: "studentFeeRecord" } });
