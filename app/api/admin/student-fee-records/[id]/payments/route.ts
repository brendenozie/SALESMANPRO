import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/student-fee-records/[id]/payments/route.ts

import { addPaymentToStudentFeeRecord } from '@/lib/data';
import { formatResponse } from "@/lib/formatResponse";

import { withApiHandler } from '@/lib/hooks/withApiHandler';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
interface Context {
  params: { id: string }; // studentFeeRecordId
}

async function postPayment(req:Request, context: Context) {

  const parsedBody = await parseJsonBody(req, portalPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const { id } = context.params;
  const { amount, date, method, receiptNumber } = parsedBody.data as any;

  // Validation
  if (amount === undefined || typeof amount !== 'number' || amount <= 0 || !date || !method) {
    return formatResponse(
      false,
      null,
      'Missing or invalid payment details (amount, date, method are required).',
      400
    );
  }

  try {
    const updatedRecord = await addPaymentToStudentFeeRecord(id, { amount, date, method, receiptNumber });

    if (!updatedRecord) {
      return formatResponse(false, null, 'Student fee record not found or failed to add payment.', 404);
    }

    try {
      await cacheDel(`tenant:${id}:studentFeeRecords:*`);
      await cacheDel(`admin:studentFeeRecords:*`);
    } catch (e) {}
    
    return formatResponse(true, updatedRecord, 'Payment added successfully');
  } catch (error: any) {
    console.error('Error adding payment to student fee record:', error);
    return formatResponse(false, null, 'Failed to add payment', 500);
  }
}

// Export the POST handler wrapped with withApiHandler
export const POST = withApiHandler(postPayment, { requireAuth: true, requireTenant: true, requiredPermissions: ["finance.transactions"], companyRecords: { id: "studentFeeRecord" } });
