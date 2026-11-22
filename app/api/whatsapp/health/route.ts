/**
 * app/api/whatsapp/health/route.ts
 */

import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { redisConnection } from "@/lib/redis";
import { getWhatsAppWorkerHealth } from "@/lib/whatsapp/workerHealth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { verifyAuth } from "@/lib/verifyAuth";
import { getAuthSession } from "@/lib/auth";
import { enforceApiRouteAccess } from "@/lib/route-access/enforcement";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  const secret = process.env.HEALTH_CHECK_SECRET || process.env.CRON_SECRET;
  const suppliedSecret =
    req.headers.get("x-health-secret") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    "";
  const hasValidSecret = Boolean(secret && suppliedSecret && suppliedSecret === secret);

  let authUser: any = null;
  if (!hasValidSecret) {
    const auth = await verifyAuth(req);
    if (auth.success && auth.user) {
      authUser = auth.user;
    } else {
      const session = await getAuthSession();
      authUser = session?.user || null;
    }

    const role = (authUser?.role || "").toUpperCase();
    if (!authUser?.id || !["SUPER_ADMIN", "ADMIN", "GHUBA_ADMIN"].includes(role)) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
  }

  const accessDenial = await enforceApiRouteAccess(req, {
    pathname: "/api/whatsapp/health",
    method: "GET",
    user: hasValidSecret
      ? { id: "system-health-probe", role: "SUPER_ADMIN", isActive: true, emailVerified: true }
      : authUser,
    authoritativeCompanyId: authUser?.companyId || null,
  });
  if (accessDenial) {
    return accessDenial;
  }

  const startTime = Date.now();
  const checks: Record<
    string,
    { status: "HEALTHY" | "UNHEALTHY" | "WARNING"; latencyMs?: number; message?: string }
  > = {};

  try {
    const dbStart = Date.now();
    await prisma.company.findFirst({ select: { id: true } });
    checks.database = { status: "HEALTHY", latencyMs: Date.now() - dbStart };
  } catch (dbError) {
    checks.database = {
      status: "UNHEALTHY",
      message: "Database ping failed",
    };
  }

  try {
    const redisStart = Date.now();
    const pong = await redisConnection.ping();
    checks.redis = {
      status: pong === "PONG" ? "HEALTHY" : "UNHEALTHY",
      latencyMs: Date.now() - redisStart,
    };
  } catch {
    checks.redis = { status: "UNHEALTHY", message: "Redis ping failed" };
  }

  checks.worker = await getWhatsAppWorkerHealth();

  const hasVerifyToken = Boolean(process.env.WHATSAPP_VERIFY_TOKEN);
  const hasAppSecret = Boolean(process.env.WHATSAPP_APP_SECRET);
  const hasAIKey = Boolean(process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY);
  const tenantAccounts = await prisma.whatsAppAccount.count({
    where: { isActive: true },
  }).catch(() => 0);

  checks.configuration = {
    status:
      hasVerifyToken && hasAIKey && (hasAppSecret || tenantAccounts > 0)
        ? "HEALTHY"
        : "WARNING",
    message: `Verify token configured: ${hasVerifyToken}. AI provider configured: ${hasAIKey}. Active WhatsApp accounts: ${tenantAccounts}.`,
  };

  const isHealthy =
    checks.database.status === "HEALTHY" &&
    checks.redis.status === "HEALTHY" &&
    checks.worker.status !== "UNHEALTHY";

  return NextResponse.json(
    {
      status: isHealthy ? "HEALTHY" : "DEGRADED",
      timestamp: new Date().toISOString(),
      durationMs: Date.now() - startTime,
      checks,
    },
    {
      status: isHealthy ? 200 : 503,
    },
  );
}
