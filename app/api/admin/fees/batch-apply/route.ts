import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";


import { formatResponse } from '@/lib/formatResponse';
import { getStudentsByTarget, batchApplySpecificFees } from '@/lib/data';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function batchApply(request: Request, context: { companyId?: string }) {
  const schoolId = context.companyId!;

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  const { 
    feeItemIds,     // Array of IDs from the checkboxes
    targetType,     // "ALL" | "ACADEMIC_LEVEL" | "CLASS"
    targetValue,    // The ID of the Class or Level
    academicYear, 
    term,
  } = body;

  // 1. Resolve which students are affected
  const students = await getStudentsByTarget(schoolId, targetType, targetValue, academicYear, term);

  if (!students.length) {
    return formatResponse(false, null, 'No students found for this selection.', 404);
  }

  // 2. Apply the specific fees to those students
  const studentIds = students.map(s => s.id);
  const report = await batchApplySpecificFees({
    schoolId,
    studentIds,
    feeItemIds,
    academicYear,
    term
  });

  try {
    await cacheDel(`tenant:${schoolId}:fees:*`);
    await cacheDel(`admin:fees:*`);
  } catch (e) {}
  
  return formatResponse(true, report, "Batch processing complete.", 201);
}


// import { withApiHandler } from '@/lib/hooks/withApiHandler';
// import { formatResponse } from '@/lib/formatResponse';
// import { 
//   getStudentsByTarget, // New Helper: Filter by Class or Level
//   batchApplyFeesToStudents 
// } from '@/lib/data';


// async function handleBatchFeeGeneration(request: Request) {
//   const body = await request.json();
//   const { 
//     feeItemIds, 
//     targetType, 
//     targetValue, 
//     academicYear, 
//     term, 
//     schoolId 
//   } = body;

//   if (!feeItemIds?.length || !targetType || !schoolId) {
//     return formatResponse(false, null, 'Incomplete batch parameters.', 400);
//   }

//   // 1. Fetch the relevant student IDs based on the modal selection
//   const students = await getStudentsByTarget(schoolId, targetType, targetValue);

//   if (!students.length) {
//     return formatResponse(false, null, 'No students found for the selected criteria.', 404);
//   }

//   // 2. Execute the batch creation logic
//   // This helper should handle creating the StudentFeeRecord AND the linked StudentFeeItems
//   const result = await batchApplyFeesToStudents({
//     studentIds: students.map(s => s.id),
//     feeItemIds,
//     academicYear,
//     term,
//     schoolId
//   });

//   return formatResponse(true, { processed: students.length }, 'Fees applied successfully.', 201);
// }

// export const POST = withApiHandler(handleBatchFeeGeneration);
export const POST = withApiHandler(batchApply, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["finance.transactions"],
  companyRecords: { schoolId: "company", feeItemIds: "feeItem", targetValue: ["academicLevel", "classroom"] },
});
