/** lib/auth/conversationAccess.ts: who may open a conversation in the staff inbox. */
import prisma from "@/server/db/prismadb";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { resolveAuthorizationContext } from "@/lib/rbac";

const RUNS_THE_BUSINESS = new Set(["ADMIN", "HEADTEACHER"]);

/** A participant, or someone who runs the business the conversation belongs to. Null for everyone else. */
export async function conversationAccess(user: any, conversationId: string): Promise<{ companyId: string; isParticipant: boolean; runsBusiness: boolean } | null> {
  if (!user?.id) return null;
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { companyId: true, participants: { where: { userId: user.id }, select: { id: true } } },
  });
  if (!conversation) return null;
  const { companyId } = conversation;
  const tenant = await resolveAuthorizedCompany(user, companyId);
  const auth = tenant.authorized ? await resolveAuthorizationContext(user, companyId) : null;
  const runsBusiness = Boolean(auth?.authorized && (auth.isSuperAdmin || auth.isCompanyOwner || RUNS_THE_BUSINESS.has(auth.userRole)));
  const isParticipant = conversation.participants.length > 0;
  return isParticipant || runsBusiness ? { companyId, isParticipant, runsBusiness } : null;
}
