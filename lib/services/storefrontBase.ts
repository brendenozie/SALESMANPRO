/** lib/services/storefrontBase.ts: which storefront folder a company's customers belong in (server side). */
import { resolveCanonicalTemplate } from "../website-builder/template-registry";
import { serviceBaseForTemplate, type ServiceBase } from "./serviceBase";

export function serviceBaseForCompany(company?: {
  category?: string | null;
  variant?: string | null;
  website?: { templateKey?: string | null } | null;
} | null): ServiceBase {
  if (!company?.category && !company?.website?.templateKey) return "/service-provider";
  const template = resolveCanonicalTemplate(company.category || undefined, company.variant || undefined, company.website?.templateKey || undefined);
  return serviceBaseForTemplate(template?.id);
}

/** What a query must select for `serviceBaseForCompany`. */
export const SERVICE_BASE_SELECT = { category: true, variant: true, website: { select: { templateKey: true } } } as const;
