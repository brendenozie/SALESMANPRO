/**
 * lib/rbac/routePolicies.ts
 *
 * Centralized route-to-permission policy map for /admin/[slug]/* and /agents/[slug]/*.
 * Enforced both server-side (in layouts/pages) and client-side (in navigation filtering).
 */

import { PermissionId } from "./permissions";

export interface RoutePolicy {
  /** Subpath segment after /admin/[slug]/ (e.g. "staff-payroll", "inventory", "pos") */
  prefix: string;
  /** User must hold AT LEAST ONE of these permissions (unless owner / SUPER_ADMIN) */
  anyOf: PermissionId[];
  /** Optional: only company owner or SUPER_ADMIN (never delegated unless explicitly granted) */
  ownerOnly?: boolean;
  /** Human-readable section name */
  label: string;
}

export const ADMIN_ROUTE_POLICIES: RoutePolicy[] = [
  // Staff & Roles
  { prefix: "staff-roles", anyOf: ["roles.view", "roles.manage"], label: "Roles & Permissions" },
  { prefix: "staff-members", anyOf: ["staff.view", "staff.create", "staff.edit"], label: "Staff Directory" },
  { prefix: "staff-departments", anyOf: ["staff.view", "staff.edit"], label: "Departments" },
  { prefix: "staff-payroll", anyOf: ["payroll.view", "payroll.manage"], label: "Staff Payroll" },
  { prefix: "staff-attendance", anyOf: ["staff.view", "staff.edit"], label: "Staff Attendance" },
  { prefix: "staff-leave-management", anyOf: ["staff.view", "staff.edit"], label: "Leave Management" },
  { prefix: "staff-performance-reviews", anyOf: ["staff.view", "staff.edit"], label: "Performance Reviews" },
  { prefix: "staff-recruitment", anyOf: ["staff.create", "staff.edit"], label: "Recruitment" },
  { prefix: "staff-reports", anyOf: ["reports.staff", "staff.view"], label: "Staff Reports" },
  { prefix: "staff-schedules", anyOf: ["staff.view", "staff.edit"], label: "Staff Schedules" },
  { prefix: "commissions", anyOf: ["finance.view", "payroll.view"], label: "Commissions" },
  { prefix: "commisions", anyOf: ["finance.view", "payroll.view"], label: "Commissions" },

  // Settings & Sensitive Admin
  { prefix: "db-management", anyOf: ["settings.company"], ownerOnly: true, label: "Database Management" },
  { prefix: "subscriptions", anyOf: ["settings.company", "finance.view"], label: "Subscriptions" },
  { prefix: "subscriptionpayments", anyOf: ["settings.company", "finance.view"], label: "Subscription Payments" },
  { prefix: "settings/devices", anyOf: ["settings.store", "settings.company"], label: "Device & Printer Settings" },
  { prefix: "settings/pos-hardware", anyOf: ["settings.store", "settings.company"], label: "POS Hardware" },
  { prefix: "settings/tables", anyOf: ["restaurant.manage", "settings.store"], label: "Table Settings" },
  { prefix: "settings", anyOf: ["settings.company", "settings.store"], label: "Settings" },
  { prefix: "company-locations", anyOf: ["settings.store", "settings.company"], label: "Store Locations" },
  { prefix: "locations", anyOf: ["settings.store", "settings.company"], label: "Locations" },
  { prefix: "access", anyOf: ["settings.store", "staff.edit"], label: "Physical Access Control" },
  { prefix: "etims", anyOf: ["finance.view", "finance.transactions", "settings.company"], label: "KRA eTIMS" },

  // Finance & Payments
  { prefix: "payments", anyOf: ["finance.view", "finance.transactions"], label: "Payments" },
  { prefix: "companyPaymentsDashboard", anyOf: ["finance.view", "finance.transactions"], label: "Payments Dashboard" },
  { prefix: "pay-links", anyOf: ["finance.view", "finance.transactions"], label: "Payment Links" },
  { prefix: "invoices", anyOf: ["finance.view", "finance.transactions"], label: "Invoices" },
  { prefix: "revenuereport", anyOf: ["finance.reports", "reports.finance", "reports.sales"], label: "Revenue Report" },
  { prefix: "finance", anyOf: ["finance.view", "finance.transactions"], label: "Finance" },
  { prefix: "fee", anyOf: ["finance.view", "finance.transactions", "school.manage"], label: "School Fees" },

  // POS & Sales
  { prefix: "pos/kds", anyOf: ["restaurant.view", "restaurant.manage", "pos.access"], label: "Kitchen Display" },
  { prefix: "pos", anyOf: ["pos.access", "pos.create_sale"], label: "Point of Sale" },
  { prefix: "company-pos", anyOf: ["pos.access", "pos.create_sale"], label: "Company POS" },
  { prefix: "storepos", anyOf: ["pos.access", "pos.create_sale"], label: "Store POS" },
  { prefix: "service-pos", anyOf: ["pos.access", "services.manage"], label: "Service POS" },
  { prefix: "servicepos", anyOf: ["pos.access", "services.manage"], label: "Service POS" },
  { prefix: "health-pos", anyOf: ["pos.access", "healthcare.manage"], label: "Healthcare POS" },
  { prefix: "fitness-pos", anyOf: ["pos.access", "services.manage"], label: "Fitness POS" },
  { prefix: "sales", anyOf: ["orders.view", "reports.sales", "pos.access"], label: "Sales" },
  { prefix: "quotations", anyOf: ["orders.view", "orders.create"], label: "Quotations" },

  // Inventory & Products
  { prefix: "inventory", anyOf: ["inventory.view", "inventory.edit", "inventory.adjust"], label: "Inventory" },
  { prefix: "asset-tracking", anyOf: ["inventory.view", "inventory.edit"], label: "Asset Tracking" },
  { prefix: "listings", anyOf: ["products.view", "products.create", "products.edit"], label: "Product Listings" },
  { prefix: "categories", anyOf: ["products.view", "products.edit"], label: "Categories" },
  { prefix: "bulkcsvlistingsgenerator", anyOf: ["products.create", "products.edit"], label: "Bulk Product Import" },

  // Orders
  { prefix: "orders", anyOf: ["orders.view", "orders.process"], label: "Orders" },
  { prefix: "customerorders", anyOf: ["orders.view", "orders.process"], label: "Customer Orders" },
  { prefix: "clientorders", anyOf: ["orders.view", "orders.process"], label: "Client Orders" },
  { prefix: "agentorders", anyOf: ["orders.view", "orders.process"], label: "Agent Orders" },

  // Customers & CRM
  { prefix: "customers", anyOf: ["customers.view", "customers.create", "customers.edit"], label: "Customers" },
  { prefix: "consumers", anyOf: ["customers.view"], label: "Consumers" },
  { prefix: "clients", anyOf: ["customers.view", "customers.edit"], label: "Clients" },
  { prefix: "storeclients", anyOf: ["customers.view", "customers.edit"], label: "Store Clients" },
  { prefix: "credit-accounts", anyOf: ["customers.view", "finance.view"], label: "Credit Accounts" },
  { prefix: "loyalty", anyOf: ["customers.view", "marketing.view"], label: "Loyalty" },
  { prefix: "leads", anyOf: ["customers.view", "customers.create"], label: "Leads" },
  { prefix: "salesleads", anyOf: ["customers.view", "customers.create"], label: "Sales Leads" },
  { prefix: "inquiries", anyOf: ["customers.view"], label: "Inquiries" },
  { prefix: "whatsapp", anyOf: ["customers.view", "marketing.view"], label: "WhatsApp CRM" },

  // Reports & Analytics
  { prefix: "analytics", anyOf: ["reports.sales", "reports.finance", "reports.inventory"], label: "Analytics" },
  { prefix: "search-analytics", anyOf: ["reports.sales", "marketing.view"], label: "Search Analytics" },

  // Marketing & CMS
  { prefix: "marketing", anyOf: ["marketing.view", "marketing.manage"], label: "Marketing" },
  { prefix: "campaigns", anyOf: ["marketing.view", "marketing.manage"], label: "Campaigns" },
  { prefix: "promotions", anyOf: ["marketing.view", "marketing.manage"], label: "Promotions" },
  { prefix: "ads", anyOf: ["marketing.view", "marketing.manage"], label: "Ads" },
  { prefix: "social", anyOf: ["marketing.view", "marketing.manage"], label: "Social Media" },
  { prefix: "website-builder", anyOf: ["cms.view", "cms.publish", "settings.store"], label: "Website Builder" },
  { prefix: "blogs", anyOf: ["cms.view", "cms.publish"], label: "Blogs" },
  { prefix: "media-", anyOf: ["cms.view", "cms.publish"], label: "Media" },

  // Services, Restaurant, School, Healthcare, Property, Logistics
  { prefix: "services", anyOf: ["services.view", "services.manage"], label: "Services" },
  { prefix: "appointments", anyOf: ["services.view", "services.manage"], label: "Appointments" },
  { prefix: "job-cards", anyOf: ["services.view", "services.manage"], label: "Job Cards" },
  { prefix: "menu", anyOf: ["restaurant.view", "restaurant.manage"], label: "Restaurant Menu" },
  { prefix: "recipes", anyOf: ["restaurant.view", "restaurant.manage"], label: "Recipes" },
  { prefix: "reservations", anyOf: ["restaurant.view", "services.view"], label: "Reservations" },
  { prefix: "health-", anyOf: ["healthcare.view", "healthcare.manage"], label: "Healthcare" },
  { prefix: "properties", anyOf: ["property.view", "property.manage"], label: "Real Estate" },
  { prefix: "property-", anyOf: ["property.view", "property.manage"], label: "Property Management" },
  { prefix: "hostel-", anyOf: ["property.view", "property.manage"], label: "Hostel Management" },
  { prefix: "deliveries", anyOf: ["logistics.view", "logistics.manage"], label: "Deliveries" },
  { prefix: "delivery", anyOf: ["logistics.view", "logistics.manage"], label: "Delivery" },
  { prefix: "riders", anyOf: ["logistics.view", "logistics.manage"], label: "Riders" },
  { prefix: "logistics-", anyOf: ["logistics.view", "logistics.manage"], label: "Logistics" },
  { prefix: "store-transport-", anyOf: ["logistics.view", "logistics.manage"], label: "Store Transport" },
];

/**
 * Extracts the subpath after `/admin/[slug]/` and finds the most specific matching RoutePolicy.
 */
export function matchAdminRoutePolicy(pathname: string): RoutePolicy | null {
  const clean = pathname.split("?")[0].replace(/\/+$/, "");
  const match = clean.match(/^\/admin\/[^/]+\/(.+)$/);
  if (!match) return null;
  const subPath = match[1].toLowerCase();

  // Sort by longest prefix match so "pos/kds" matches before "pos" and "settings/tables" before "settings"
  let best: RoutePolicy | null = null;
  for (const policy of ADMIN_ROUTE_POLICIES) {
    const p = policy.prefix.toLowerCase();
    const isMatch = p.endsWith("-")
      ? subPath.startsWith(p)
      : subPath === p || subPath.startsWith(`${p}/`) || subPath.startsWith(`${p}-`);
    if (isMatch) {
      if (!best || p.length > best.prefix.length) {
        best = policy;
      }
    }
  }
  return best;
}

/**
 * Recommends the best landing URL for a staff member based on their effective permissions.
 */
export function getRecommendedStaffLandingPath(
  slug: string,
  permissions: Set<string> | string[],
): string {
  const set = permissions instanceof Set ? permissions : new Set(permissions);
  if (set.has("dashboard.view")) return `/admin/${slug}`;
  if (set.has("pos.access")) return `/admin/${slug}/pos`;
  if (set.has("inventory.view")) return `/admin/${slug}/inventory`;
  if (set.has("orders.view")) return `/admin/${slug}/orders`;
  if (set.has("finance.view")) return `/admin/${slug}/finance`;
  if (set.has("services.view")) return `/admin/${slug}/appointments`;
  if (set.has("logistics.view")) return `/admin/${slug}/deliveries`;
  if (set.has("customers.view")) return `/admin/${slug}/customers`;
  return `/admin/${slug}`;
}
