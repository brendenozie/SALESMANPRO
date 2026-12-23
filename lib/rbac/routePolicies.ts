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
  { prefix: "packages", anyOf: ["products.view", "products.create", "products.edit", "orders.process"], label: "Packages & Bundles" },
  { prefix: "categories", anyOf: ["products.view", "products.edit"], label: "Categories" },
  { prefix: "bulkcsvlistingsgenerator", anyOf: ["products.create", "products.edit"], label: "Bulk Product Import" },

  // Orders
  { prefix: "orders", anyOf: ["orders.view", "orders.process", "logistics.view"], label: "Orders" },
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
  { prefix: "portfolio-profile", anyOf: ["cms.view", "cms.publish", "settings.store"], label: "Leadership, Awards & SEO" },
  { prefix: "blogs", anyOf: ["cms.view", "cms.publish"], label: "Blogs" },
  { prefix: "media-", anyOf: ["cms.view", "cms.publish"], label: "Media" },

  // Services, Restaurant, School, Healthcare, Property, Logistics
  { prefix: "services", anyOf: ["services.view", "services.manage"], label: "Services" },
  { prefix: "appointments", anyOf: ["services.view", "services.manage"], label: "Appointments" },
  { prefix: "calendar", anyOf: ["services.view", "services.manage"], label: "Calendar" },
  { prefix: "job-cards", anyOf: ["services.view", "services.manage"], label: "Job Cards" },
  { prefix: "schedule", anyOf: ["services.view", "services.manage", "staff.view"], label: "Schedule" },
  { prefix: "manage-event-orders", anyOf: ["orders.view", "finance.view", "services.manage"], label: "Event Orders" },
  { prefix: "manage-", anyOf: ["services.view", "services.manage"], label: "Events & Ticketing" },
  { prefix: "menu", anyOf: ["restaurant.view", "restaurant.manage"], label: "Restaurant Menu" },
  { prefix: "recipes", anyOf: ["restaurant.view", "restaurant.manage"], label: "Recipes" },
  { prefix: "reservations", anyOf: ["restaurant.view", "services.view", "pos.access"], label: "Reservations" },
  { prefix: "health-", anyOf: ["healthcare.view", "healthcare.manage"], label: "Healthcare" },
  { prefix: "dashboarddaktari", anyOf: ["healthcare.view", "healthcare.manage"], label: "Doctor Dashboard" },
  { prefix: "properties", anyOf: ["property.view", "property.manage"], label: "Real Estate" },
  { prefix: "property-", anyOf: ["property.view", "property.manage"], label: "Property Management" },
  { prefix: "hostel-", anyOf: ["property.view", "property.manage"], label: "Hostel Management" },
  { prefix: "showings", anyOf: ["property.view", "property.manage", "products.view", "services.view", "customers.view"], label: "Test Drives & Viewings" },
  { prefix: "deliveries", anyOf: ["logistics.view", "logistics.manage"], label: "Deliveries" },
  { prefix: "delivery", anyOf: ["logistics.view", "logistics.manage"], label: "Delivery" },
  { prefix: "riders", anyOf: ["logistics.view", "logistics.manage"], label: "Riders" },
  { prefix: "logistics-", anyOf: ["logistics.view", "logistics.manage"], label: "Logistics" },
  { prefix: "store-transport-", anyOf: ["logistics.view", "logistics.manage"], label: "Store Transport" },
  { prefix: "transport-", anyOf: ["logistics.view", "logistics.manage", "school.manage"], label: "Transport Fleet" },

  // AI, Mascot, Email, Docs, Benefits, Marketplace & Extra Verticals
  { prefix: "ai-", anyOf: ["marketing.manage", "settings.company", "cms.publish"], label: "AI Studio & Workforce" },
  { prefix: "mascot", anyOf: ["marketing.manage", "settings.company"], label: "AI Mascot" },
  { prefix: "email-billing", anyOf: ["settings.company", "finance.view"], label: "Email Usage & Billing" },
  { prefix: "email-settings", anyOf: ["settings.company"], label: "Email Settings" },
  { prefix: "email", anyOf: ["marketing.view", "customers.view", "settings.company"], label: "Email Platform" },
  { prefix: "document-settings", anyOf: ["settings.company", "settings.store"], label: "Document Settings" },
  { prefix: "documents-ai", anyOf: ["settings.company", "cms.view"], label: "AI Documents" },
  { prefix: "pdf-editor", anyOf: ["cms.view", "cms.publish", "settings.store"], label: "PDF Editor" },
  { prefix: "benefits", anyOf: ["finance.view", "settings.company"], label: "Benefits & Grants" },
  { prefix: "marketplace-gh", anyOf: ["products.view", "orders.view", "settings.store"], label: "Ghuba Marketplace" },
  { prefix: "mymarketplace", anyOf: ["products.view", "products.publish"], label: "My Marketplace" },
  { prefix: "cated", anyOf: ["products.view", "products.edit"], label: "Store Categories" },
  { prefix: "site-categories", anyOf: ["products.view", "products.edit"], label: "Site Categories" },
  { prefix: "locat", anyOf: ["settings.store", "settings.company"], label: "Locations" },
  { prefix: "sync-images", anyOf: ["products.edit", "cms.publish"], label: "Sync Images" },
  { prefix: "samplelistingsgenerator", anyOf: ["products.create"], label: "Sample Listings" },
  { prefix: "agents", anyOf: ["staff.view", "customers.view"], label: "Sales Agents" },
  { prefix: "sales-agents", anyOf: ["staff.view", "staff.edit"], label: "Sales Agents" },
  { prefix: "targets", anyOf: ["staff.view", "reports.sales"], label: "Sales Targets" },
  { prefix: "members", anyOf: ["customers.view", "services.view"], label: "Members" },
  { prefix: "client-history", anyOf: ["customers.view"], label: "Client History" },
  { prefix: "offers", anyOf: ["customers.view", "orders.view"], label: "Offers" },
  { prefix: "departments", anyOf: ["staff.view", "school.manage"], label: "Departments" },
  { prefix: "company-events", anyOf: ["marketing.view", "services.view"], label: "Company Events" },
  { prefix: "companies-full-site", anyOf: ["settings.company"], label: "Company Site" },
  { prefix: "ebooks", anyOf: ["cms.view", "cms.publish"], label: "eBooks" },
  { prefix: "podcast", anyOf: ["cms.view", "cms.publish"], label: "Podcasts" },
  { prefix: "gallery", anyOf: ["cms.view", "cms.publish"], label: "Gallery" },
  { prefix: "content-library", anyOf: ["cms.view", "cms.publish"], label: "Content Library" },
  { prefix: "writers", anyOf: ["cms.publish", "staff.view"], label: "Writers" },
  { prefix: "fitness-", anyOf: ["services.view", "services.manage"], label: "Fitness & Gym" },
  { prefix: "travel-", anyOf: ["services.view", "services.manage"], label: "Travel & Hospitality" },
  { prefix: "vehicle", anyOf: ["products.view", "inventory.view", "services.view"], label: "Automotive" },
  { prefix: "saas-", anyOf: ["finance.view", "settings.company"], label: "SaaS Management" },
  { prefix: "nonprofit-", anyOf: ["finance.view", "reports.sales"], label: "Nonprofit" },
  { prefix: "beneficiaries", anyOf: ["customers.view", "services.view"], label: "Beneficiaries" },
  { prefix: "community-groups", anyOf: ["customers.view", "services.view"], label: "Community Groups" },
  { prefix: "donations", anyOf: ["finance.view", "finance.transactions"], label: "Donations" },
  { prefix: "donors", anyOf: ["customers.view", "finance.view"], label: "Donors" },
  { prefix: "governance", anyOf: ["settings.company", "finance.view"], label: "Governance" },
  { prefix: "grants", anyOf: ["finance.view", "finance.transactions"], label: "Grants" },
  { prefix: "impact", anyOf: ["reports.sales", "reports.finance"], label: "Impact Reports" },
  { prefix: "programs", anyOf: ["services.view", "services.manage"], label: "Programs" },
  { prefix: "projects", anyOf: ["services.view", "services.manage"], label: "Projects" },
  { prefix: "volunteers", anyOf: ["staff.view", "services.view"], label: "Volunteers" },
  { prefix: "library-", anyOf: ["school.view", "school.manage", "inventory.view"], label: "Library" },
  { prefix: "school", anyOf: ["school.view", "school.manage"], label: "School Management" },
  { prefix: "academic-", anyOf: ["school.view", "school.manage"], label: "Academics" },
  { prefix: "classes", anyOf: ["school.view", "school.manage"], label: "Classes" },
  { prefix: "classrooms", anyOf: ["school.view", "school.manage"], label: "Classrooms" },
  { prefix: "cohorts", anyOf: ["school.view", "school.manage"], label: "Cohorts" },
  { prefix: "subjects", anyOf: ["school.view", "school.manage"], label: "Subjects" },
  { prefix: "courses", anyOf: ["school.view", "school.manage"], label: "Courses" },
  { prefix: "course-", anyOf: ["school.view", "school.manage"], label: "Courses" },
  { prefix: "learning-paths", anyOf: ["school.view", "school.manage"], label: "Learning Paths" },
  { prefix: "lessons", anyOf: ["school.view", "school.manage"], label: "Lessons" },
  { prefix: "learn", anyOf: ["school.view", "school.manage"], label: "LMS" },
  { prefix: "certificates", anyOf: ["school.view", "school.manage"], label: "Certificates" },
  { prefix: "assignments", anyOf: ["school.view", "school.manage"], label: "Assignments" },
  { prefix: "exams", anyOf: ["school.view", "school.manage"], label: "Exams" },
  { prefix: "exam-", anyOf: ["school.view", "school.manage"], label: "Exams" },
  { prefix: "attendance", anyOf: ["school.view", "staff.view"], label: "Attendance" },
  { prefix: "results", anyOf: ["school.view", "school.manage"], label: "Results" },
  { prefix: "grading-report-card", anyOf: ["school.view", "school.manage"], label: "Report Cards" },
  { prefix: "report-card", anyOf: ["school.view", "school.manage"], label: "Report Cards" },
  { prefix: "students", anyOf: ["school.view", "school.manage"], label: "Students" },
  { prefix: "student-id", anyOf: ["school.view", "school.manage"], label: "Student IDs" },
  { prefix: "parents", anyOf: ["school.view", "school.manage"], label: "Parents" },
  { prefix: "teachers", anyOf: ["school.view", "school.manage", "staff.view"], label: "Teachers" },
  { prefix: "resources", anyOf: ["school.view", "cms.view"], label: "Resources" },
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
 * Admin APIs open to staff, with the permission that opens each. Add one only when its handler checks
 * the caller's permission and company itself: every other `/api/admin` route stays closed to staff.
 */
const STAFF_API_POLICIES: Array<{ path: RegExp; anyOf: PermissionId[] }> = [
  { path: /^\/api\/admin\/(post-blog|get-all-blogs)$/, anyOf: ["cms.view", "cms.publish"] },
  { path: /^\/api\/admin\/dashboard\/blog\/[^/]+$/, anyOf: ["cms.view", "cms.publish"] },
  {
    path: /^\/api\/admin\/[^/]+\/(blogs(\/[^/]+(\/(ai|distribute))?)?|blog-(analytics|categories|comments|embeddables)|newsletter)$/,
    anyOf: ["cms.view", "cms.publish"],
  },
  { path: /^\/api\/admin\/writers(\/[^/]+)?$/, anyOf: ["cms.view", "cms.publish", "staff.view"] },
  { path: /^\/api\/admin\/(orders|customer-orders)(\/[^/]+)?$/, anyOf: ["orders.view", "orders.process", "orders.create", "orders.cancel"] },
  { path: /^\/api\/admin\/products(\/[^/]+)?$/, anyOf: ["products.view", "products.create", "products.edit", "restaurant.view", "restaurant.manage"] },
  { path: /^\/api\/admin\/dashboard\/restaurent\/[^/]+$/, anyOf: ["reports.sales", "restaurant.manage"] },
  { path: /^\/api\/admin\/inquiries(\/[^/]+(\/(status|reply))?)?$/, anyOf: ["customers.view"] },
];

export function staffMayCallAdminApi(pathname: string, permissions: string[]): boolean {
  const clean = pathname.split("?")[0].replace(/\/+$/, "");
  return STAFF_API_POLICIES.some((p) => p.path.test(clean) && p.anyOf.some((id) => permissions.includes(id)));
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

/**
 * Enforces direct-URL subpath access for Education roles (`STUDENT`, `JUNIOR`, `SENIOR`,
 * `PARENT`, `TEACHER`, `EDUCATOR`, `SCHOOL_DRIVER`, `PRINCIPAL`/`HEAD_TEACHER`).
 */
export function canAccessEducationRoute(
  userRole: string,
  pathname: string,
): { allowed: boolean; reason?: string } {
  const role = String(userRole || "").toUpperCase();
  const clean = pathname.split("?")[0].replace(/\/+$/, "");
  const match = clean.match(/^\/admin\/[^/]+(?:\/(.+))?$/);
  if (!match) return { allowed: true };
  const subPath = (match[1] || "").toLowerCase();

  // Root dashboard /admin/[slug] is always allowed (page.tsx renders role-specific view)
  if (!subPath) return { allowed: true };

  const sharedAllowed = ["notifications", "calendar"];
  if (sharedAllowed.some((p) => subPath === p || subPath.startsWith(`${p}/`))) {
    return { allowed: true };
  }

  if (["STUDENT", "SENIOR", "SOPHOMORE", "FRESHMAN"].includes(role)) {
    if (subPath === "students" || subPath.startsWith("students/")) {
      return { allowed: false, reason: "Students cannot access the school student directory." };
    }
    const ok = ["student-", "studentclasses", "studentassignments", "studentgrades", "studentschedule", "studentmessages", "studentresources", "play", "learn", "report-card", "activities"].some(
      (p) => subPath === p || subPath.startsWith(`${p}/`) || (p.endsWith("-") && subPath.startsWith(p))
    );
    return ok ? { allowed: true } : { allowed: false, reason: "Students cannot access staff or administrative pages." };
  }

  if (role === "JUNIOR") {
    if (subPath === "students" || subPath.startsWith("students/")) {
      return { allowed: false, reason: "Early years pupils cannot access the student directory." };
    }
    const ok = ["play", "student-portal", "studentclasses", "studentassignments", "studentmessages", "studentresources", "activities"].some(
      (p) => subPath === p || subPath.startsWith(`${p}/`)
    );
    return ok ? { allowed: true } : { allowed: false, reason: "Early years pupils can only access the Pupil Play Hub." };
  }

  if (role === "PARENT") {
    if (subPath === "parents" || subPath.startsWith("parents/")) {
      return { allowed: false, reason: "Parents cannot access the school parent directory." };
    }
    const ok = ["parent-", "parentchildren", "parentgrades", "parentmessages", "parentresources", "report-card", "student-id"].some(
      (p) => subPath === p || subPath.startsWith(`${p}/`) || (p.endsWith("-") && subPath.startsWith(p))
    );
    return ok ? { allowed: true } : { allowed: false, reason: "Parents can only access the Parent Portal and linked child documents." };
  }

  if (role === "SCHOOL_DRIVER") {
    const ok = subPath.startsWith("school-driver");
    return ok ? { allowed: true } : { allowed: false, reason: "School drivers can only access transport driver routes." };
  }

  if (["TEACHER", "EDUCATOR", "TUTOR", "LECTURER"].includes(role)) {
    const restricted = ["fee", "staff-payroll", "staff-roles", "db-management", "subscriptions", "subscriptionpayments", "etims", "payments", "invoices", "settings"];
    if (restricted.some((p) => subPath === p || subPath.startsWith(`${p}/`) || subPath.startsWith(`${p}-`))) {
      return { allowed: false, reason: "Teachers cannot access school finance, payroll, or system settings." };
    }
    return { allowed: true };
  }

  // Principal / Headteacher / School Admin
  if (subPath === "db-management" || subPath.startsWith("db-management/")) {
    return { allowed: false, reason: "Database management is restricted to platform owners." };
  }

  return { allowed: true };
}
