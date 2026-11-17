import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authenticatePatientRequest } from "@/lib/healthcare/auth";

export const GET = withApiHandler(async (request: Request) => {
  const authCtx = await authenticatePatientRequest(request);
  if (authCtx.error) return authCtx.error;

  if (!authCtx.patientId) {
    return formatResponse(true, [], "No verified lab results found", 200);
  }

  // Clinical safety gate: patients only receive VERIFIED lab results
  const verifiedOrders = await prisma.labOrder.findMany({
    where: {
      patientId: authCtx.patientId,
      status: "VERIFIED",
    },
    take: 100,
    orderBy: { verifiedAt: "desc" },
    select: {
      id: true,
      testName: true,
      testCategory: true,
      sampleCode: true,
      results: true,
      resultNotes: true,
      verifiedAt: true,
      createdAt: true,
    },
  });

  return formatResponse(true, verifiedOrders, "Verified lab results fetched", 200);
});
