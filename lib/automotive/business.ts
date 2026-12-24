/**
 * lib/automotive/business.ts
 *
 * Is this company a dealership? A shop that sells car parts and accessories is an online store, not a dealership.
 */
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";

type Company = { category?: string | null; variant?: string | null } | null | undefined;

/** Decided from the business type only: a slug or theme alone must not change how leads are handled. */
export function isVehicleBusiness(company: Company): boolean {
  if (!company?.category && !company?.variant) return false;
  return ["automotive", "automotive-2"].includes(resolveVerticalTaxonomy({ category: company.category, variant: company.variant }).verticalKey);
}
