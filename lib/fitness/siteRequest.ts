/** lib/fitness/siteRequest.ts: what the gym's public endpoints share. */
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { ownMember } from "./members";
import { FitnessError, type Actor } from "./rules";

// Only this store's own pages, whatever the browser asks for.
export { returnUrl } from "@/lib/travel/customerAccess";

export const refuse = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

export function limited(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  return rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs) ? null : refuse("Too many requests", 429);
}

export function failed(error: unknown, where: string) {
  if (error instanceof FitnessError) return refuse(error.message, error.status);
  console.error(where, error);
  return refuse("Something went wrong. Please try again.", 500);
}

/** The signed-in person and their customer record. Refuses with 401 when nobody is signed in. */
export async function signedIn(companyId: string, message = "Please sign in"): Promise<{ userId: string; consumerId: string; loginCode: string | null; actor: Actor }> {
  const user = (await getServerSession(authOptions).catch(() => null))?.user as { id?: string; name?: string | null; email?: string | null } | undefined;
  if (!user?.id) throw new FitnessError(message, 401);
  const member = await ownMember(companyId, user.id);
  return { userId: user.id, consumerId: member.id, loginCode: member.loginCode, actor: { id: user.id, name: user.name || user.email || "A member" } };
}
