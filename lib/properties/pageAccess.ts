import { resolveAuthorizationContext } from "@/lib/rbac";
import { seesOwnLeadsOnly, visibleLeads, type LeadModel } from "./leads";

/** The filter an admin page must add to its lead query, the same as the API's. */
export async function leadPageScope(user: unknown, companyId: string, model: LeadModel) {
  const authContext = await resolveAuthorizationContext(user as any, companyId);
  return { where: visibleLeads({ authContext }, model), ownOnly: seesOwnLeadsOnly(authContext), authContext };
}
