const BARE_ADMIN_SUBROUTES = new Set([
  "inventory",
  "customerorders",
  "orders",
  "deliveries",
  "deliveries-dispatch",
  "salesleads",
  "whatsapp",
  "whatsapp-inbox",
  "whatsapp-conversations",
  "school",
  "ai",
  "marketplace-gh",
  "subscriptionpayments",
  "notifications",
  "payments",
  "storepos",
  "products",
  "clients",
  "settings",
  "blogs",
  "fee",
  "fee-invoices",
  "fee-transactions",
  "appointments",
  "calendar",
  "travel-bookings",
  "manage-events",
  "manage-tickets",
  "manage-attendees",
  "manage-check-in",
  "manage-event-orders",
]);

function extractSlugFromBrowserPath(): string | null {
  if (typeof window === "undefined") return null;
  const match = window.location.pathname.match(/^\/admin\/([^/?#]+)/);
  if (!match) return null;
  const candidate = match[1];
  if (BARE_ADMIN_SUBROUTES.has(candidate) || candidate === "observability") {
    return null;
  }
  return candidate;
}

/**
 * Normalizes legacy/slugless notification actionUrls into valid Next.js App Router paths.
 */
export function resolveNotificationActionUrl(
  actionUrl?: string | null,
  currentSlug?: string | null,
): string | null {
  if (!actionUrl || typeof actionUrl !== "string") return null;
  const trimmed = actionUrl.trim();
  if (!trimmed) return null;

  // Preserve external URLs as-is
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const [pathnamePart, searchPart] = normalizedPath.split("?");
  const params = new URLSearchParams(searchPart || "");

  // 1. Fix observability alert links -> /super-admin/observability?tab=alerts&...
  if (
    pathnamePart === "/admin/observability/alerts" ||
    pathnamePart === "/admin/observability" ||
    pathnamePart === "/super-admin/observability/alerts"
  ) {
    if (!params.has("tab")) {
      params.set("tab", "alerts");
    }
    const qs = params.toString();
    return qs ? `/super-admin/observability?${qs}` : "/super-admin/observability?tab=alerts";
  }

  // 2. Fix bare /admin/<subroute> links that are missing /[slug]/
  const adminMatch = pathnamePart.match(/^\/admin\/([^/]+)(\/.*)?$/);
  if (adminMatch) {
    const firstSeg = adminMatch[1];
    const rest = adminMatch[2] || "";
    if (BARE_ADMIN_SUBROUTES.has(firstSeg)) {
      const slug = currentSlug || extractSlugFromBrowserPath();
      if (slug) {
        const qs = searchPart ? `?${searchPart}` : "";
        return `/admin/${slug}/${firstSeg}${rest}${qs}`;
      }
    }
  }

  return normalizedPath;
}
