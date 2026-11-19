import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { authenticatePOSOperator } from "@/lib/pos/posSessionService";
import { formatResponse } from "@/lib/formatResponse";
import { getAuthSession } from "@/lib/auth";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const posLoginCodeSchema = z
  .object({
    companyId: objectIdSchema,
    loginCode: z.string().trim().min(1, "Missing required fields: companyId and loginCode"),
    terminalId: z.string().trim().optional(),
    openingBalance: z.coerce.number().finite().nonnegative().optional(),
    closeOverdueSession: z.boolean().optional(),
    countedCash: z.coerce.number().finite().nonnegative().optional(),
    closingBalance: z.coerce.number().finite().nonnegative().optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .passthrough();

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
    }

    const session = await getAuthSession().catch(() => null);
    const parsedBody = await parseJsonBody(req, posLoginCodeSchema);
    if (!parsedBody.success) return parsedBody.response;
    const {
      companyId,
      loginCode,
      terminalId,
      openingBalance,
      closeOverdueSession,
      countedCash,
      closingBalance,
      notes,
  } = parsedBody.data as any;

  const result = await authenticatePOSOperator({
    companyId,
    loginCode,
    terminalId: terminalId || "T01",
    openingBalance: openingBalance != null ? Number(openingBalance) : 0,
    closeOverdueSession: !!closeOverdueSession,
    countedCash: countedCash != null ? Number(countedCash) : undefined,
    closingBalance: closingBalance != null ? Number(closingBalance) : undefined,
    notes,
  });

  return formatResponse(true, result, "Operator authenticated successfully", 200);
} catch (error: any) {
  console.error("[POS_LOGIN_ERROR]", error);
  const status = error.message?.includes("denied") || error.message?.includes("authorized")
    ? 403
    : error.message?.includes("Invalid")
      ? 401
      : 400;

  return formatResponse(false, null, "Authentication failed", status);
}
}
