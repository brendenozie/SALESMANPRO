/**
 * lib/stores/store-domain.ts
 *
 * Authoritative shared domain helpers for SalesmanPro store creation,
 * editing, authorization, and persistence integrity.
 *
 * Keeps store lifecycle logic deterministic and completely independent of AI.
 */

import { encrypt } from "@/lib/crypto/aes";

export interface StoreActor {
  id: string;
  role?: string | null;
  companyId?: string | null;
  email?: string | null;
}

const PRESERVED_PRIVILEGED_ROLES = new Set([
  "SUPER_ADMIN",
  "GHUBA_ADMIN",
  "ADMIN",
]);

/**
 * Returns true if the actor holds the platform SUPER_ADMIN role.
 * Never relies on hardcoded personal email addresses.
 */
export function isSuperAdminUser(user?: Pick<StoreActor, "role"> | null): boolean {
  return (user?.role || "").toUpperCase() === "SUPER_ADMIN";
}

/**
 * Determines whether the user's role should be promoted upon creating a store.
 * Returns "ADMIN" if promotion is warranted, or null if the existing role
 * must be preserved (e.g. SUPER_ADMIN, GHUBA_ADMIN, ADMIN).
 */
export function resolvePostStoreCreationRole(
  currentRole?: string | null
): "ADMIN" | null {
  const normalized = (currentRole || "").trim().toUpperCase();
  if (PRESERVED_PRIVILEGED_ROLES.has(normalized)) {
    return null;
  }
  return "ADMIN";
}

/**
 * Builds a Prisma `where` clause enforcing store ownership while allowing
 * SUPER_ADMIN parity across GET/PUT/DELETE operations.
 */
export function buildStoreOwnershipWhere(
  companyId: string,
  user: Pick<StoreActor, "id" | "role">
): { id: string; userId?: string } {
  if (isSuperAdminUser(user)) {
    return { id: companyId };
  }
  return { id: companyId, userId: user.id };
}

/**
 * Verifies whether an authenticated actor is authorized to manage a company.
 */
export function canUserManageCompany(
  user: StoreActor | null | undefined,
  company: { id: string; userId?: string | null } | null | undefined,
  options?: { allowAffiliated?: boolean }
): boolean {
  if (!user?.id || !company?.id) return false;
  if (isSuperAdminUser(user)) return true;
  if (company.userId && company.userId === user.id) return true;
  if (options?.allowAffiliated && user.companyId && user.companyId === company.id) {
    return true;
  }
  return false;
}

/**
 * Normalizes an optional custom domain value.
 * Converts empty/whitespace strings to `undefined` so MongoDB `@unique`
 * indexes do not collide on `""` across multiple stores without a custom domain.
 */
export function normalizeOptionalDomain(
  domain?: string | null
): string | undefined {
  if (typeof domain !== "string") return undefined;
  const cleaned = domain.trim().toLowerCase();
  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Strips `id` and encrypts all payment gateway secret keys using AES-GCM.
 * Shared across POST /api/stores, PUT /api/stores/[id], and payment settings updates.
 */
export function encryptPaymentSettingsSecrets<T extends Record<string, any>>(
  paymentSettings?: T | null
): Record<string, any> | undefined {
  if (!paymentSettings) return undefined;

  const { id: _id, ...rest } = paymentSettings;
  const encryptedPayload: Record<string, any> = { ...rest };

  const secretMappings: Array<{
    plainKey: string;
    encPrefix: string;
  }> = [
    { plainKey: "stripeSecretKey", encPrefix: "stripeSecret" },
    { plainKey: "paypalClientSecret", encPrefix: "paypalSecret" },
    { plainKey: "paystackSecretKey", encPrefix: "paystackSecret" },
    { plainKey: "ghubaApiKey", encPrefix: "ghubaSecret" },
    { plainKey: "mpesaConsumerSecret", encPrefix: "mpesaSecret" },
  ];

  for (const { plainKey, encPrefix } of secretMappings) {
    const rawValue = rest[plainKey];
    if (typeof rawValue === "string" && rawValue.trim().length > 0) {
      const encrypted = encrypt(rawValue);
      encryptedPayload[`${encPrefix}_encrypted`] = encrypted.value;
      encryptedPayload[`${encPrefix}_iv`] = encrypted.iv;
      encryptedPayload[`${encPrefix}_tag`] = encrypted.tag;
      encryptedPayload[plainKey] = null;
    }
  }

  return encryptedPayload;
}

/**
 * Validates that a returnUrl query parameter is a safe relative in-app path.
 */
export function isSafeRelativeReturnUrl(url?: string | null): url is string {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith("/")) return false;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return false;
  if (/[\r\n]/.test(trimmed)) return false;
  return true;
}
