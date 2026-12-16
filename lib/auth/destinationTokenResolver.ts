// lib/auth/destinationTokenResolver.ts

/**
 * Lightweight, synchronous, Edge-compatible destination resolver from JWT session tokens.
 * Safe for use in Next.js middleware without database TCP connections or Node.js-only modules.
 */
export function resolveDestinationFromToken(
  token: {
    role?: string | null;
    companyId?: string | null;
    companySlug?: string | null;
    emailVerified?: boolean | null;
    isActive?: boolean | null;
    hasTenantAccess?: boolean | null;
    email?: string | null;
  },
  opts?: { platform?: string; preferredDestination?: string | null; originHost?: string | null },
): string {
  if (token.isActive === false) return "/unauthorized?reason=inactive";
  if (token.emailVerified === false) {
    return `/verify-email?email=${encodeURIComponent(token.email || "")}`;
  }

  if (opts?.preferredDestination?.startsWith("/ghuba")) {
    return opts.preferredDestination;
  }

  const role = (token.role || "USER").toUpperCase();

  if (role === "RIDER") {
    return "/ghuba/rider/dashboard";
  }

  const isGhubaOrigin = opts?.originHost?.includes("ghuba");
  if (isGhubaOrigin) {
    if (role === "CLIENT" || role === "USER" || role === "CONSUMER") return "/";
    if (role === "ADMIN" && !token.companySlug) return "/ghuba/seller";
  }

  if (role === "SUPER_ADMIN") {
    if (opts?.preferredDestination) return opts.preferredDestination;
    return "/dashboards";
  }
  if (role === "ADMIN") {
    if (token.companySlug) return `/admin/${token.companySlug}`;
    return "/dashboards";
  }
  if (role === "STAFF" || role === "STAFF_MEMBER" || role === "CASHIER" || role === "MANAGER") {
    if (token.companySlug) {
      if (opts?.platform === "WPF" || opts?.platform === "ANDROID") {
        return `/admin/${token.companySlug}/storepos`;
      }
      return `/admin/${token.companySlug}`;
    }
    return "/stores";
  }
  if (role === "AGENT" || role === "SALES_AGENT") return "/agents";
  if (role === "DRIVER" || role === "TRANSPORT_DRIVER") {
    return token.companySlug ? `/admin/${token.companySlug}/store-transport-routes` : "/dashboards";
  }
  if (
    [
      "EDUCATOR",
      "TEACHER",
      "TUTOR",
      "LECTURER",
      "HEADTEACHER",
      "HEAD_TEACHER",
      "PRINCIPAL",
      "SCHOOL_HEAD",
      "HEAD_OF_SCHOOL",
      "STUDENT",
      "JUNIOR",
      "SENIOR",
      "PARENT",
    ].includes(role)
  ) {
    return token.companySlug ? `/admin/${token.companySlug}` : "/dashboards";
  }
  if (role === "DOCTOR") return "/doctor";
  if (role === "PATIENT") return "/patient";
  if (role === "CLIENT" || role === "USER" || role === "CONSUMER") return "/clients";

  return "/dashboards";
}
