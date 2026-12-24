/** lib/fitness/http.ts: turns the rules' refusals into answers a screen can show. */
import type { Prisma } from "@prisma/client";
import { formatResponse } from "@/lib/formatResponse";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import { FitnessError, type Actor } from "./rules";

export const actorOf = (context: HandlerContext): Actor => ({ id: context.user?.id || "system", name: (context.user as any)?.name || context.user?.email || "Staff" });

export async function answer(work: () => Promise<Response>, where: string): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof FitnessError) return formatResponse(false, null, error.message, error.status);
    console.error(where, error);
    return formatResponse(false, null, "Something went wrong. Please try again.", 500);
  }
}

/** Case-insensitive search over a person's name, email and phone. */
export const personSearch = (q: string): Prisma.ConsumerWhereInput => ({
  OR: [
    { loginCode: q },
    { user: { is: { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }] } } },
  ],
});
