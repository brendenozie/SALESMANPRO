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
  { prefix: "fee", anyOf: ["finance.view", "finance.transactions"], label: "School Fees" },

  // POS & Sales
  { prefix: "pos/kds", anyOf: ["restaurant.view", "restaurant.manage", "pos.access"], label: "Kitchen Display" },
  { prefix: "pos", anyOf: ["pos.access", "pos.create_sale"], label: "Point of Sale" },
  { prefix: "company-pos", anyOf: ["pos.access", "pos.create_sale"], label: "Company POS" },
  { prefix: "storepos", anyOf: ["pos.access", "pos.create_sale"], label: "Store POS" },
  { prefix: "service-pos", anyOf: ["pos.access", "services.manage"], label: "Service POS" },
  { prefix: "servicepos", anyOf: ["pos.access", "services.manage"], label: "Service POS" },
  { prefix: "health-pos", anyOf: ["pos.access", "healthcare.manage"], label: "Healthcare POS" },
  { prefix: "fitness-pos", anyOf: ["pos.access", "services.manage", "fitness.desk"], label: "Fitness POS" },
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
  { prefix: "health-prescriptions", anyOf: ["healthcare.manage", "healthcare.pharmacy"], label: "Prescriptions" },
  { prefix: "health-lab", anyOf: ["healthcare.manage", "healthcare.lab"], label: "Laboratory" },
  { prefix: "health-referrals", anyOf: ["healthcare.manage"], label: "Referrals" },
  { prefix: "health-billing", anyOf: ["healthcare.manage", "pos.create_sale", "finance.view", "finance.transactions"], label: "Clinic Billing" },
  { prefix: "health-staff", anyOf: ["staff.view", "staff.edit"], label: "Clinic Staff" },
  { prefix: "health-settings", anyOf: ["settings.company", "settings.store"], label: "Clinic Settings" },
  { prefix: "health-reports", anyOf: ["healthcare.manage", "reports.sales", "reports.inventory", "reports.staff"], label: "Clinic Reports" },
  { prefix: "health-", anyOf: ["healthcare.view", "healthcare.manage"], label: "Healthcare" },
  { prefix: "dashboarddaktari", anyOf: ["healthcare.view", "healthcare.manage"], label: "Doctor Dashboard" },
  { prefix: "properties", anyOf: ["property.view", "property.manage"], label: "Real Estate" },
  { prefix: "property-", anyOf: ["property.view", "property.manage"], label: "Property Management" },
  // Rents, deposits, landlords' payout accounts and results are for managers and finance, not for every agent.
  { prefix: "property-fee-management", anyOf: ["property.manage", "finance.view", "finance.transactions"], label: "Rent & Invoices" },
  { prefix: "property-leases", anyOf: ["property.manage", "finance.view"], label: "Leases & Landlords" },
  { prefix: "property-reports", anyOf: ["property.manage", "finance.view"], label: "Property Reports" },
  { prefix: "hostel-", anyOf: ["property.view", "property.manage"], label: "Hostel Management" },
  { prefix: "showings", anyOf: ["property.view", "property.manage", "products.view", "services.view", "customers.view"], label: "Test Drives & Viewings" },
  { prefix: "deliveries", anyOf: ["logistics.view", "logistics.manage"], label: "Deliveries" },
  { prefix: "delivery", anyOf: ["logistics.view", "logistics.manage"], label: "Delivery" },
  { prefix: "riders", anyOf: ["logistics.view", "logistics.manage"], label: "Riders" },
  { prefix: "logistics-", anyOf: ["logistics.view", "logistics.manage"], label: "Logistics" },
  // Drivers hold logistics.view for their own work. Money, rates, results and colleagues' details are for managers.
  { prefix: "logistics-billing", anyOf: ["logistics.manage", "finance.view"], label: "Logistics Billing" },
  { prefix: "logistics-reports", anyOf: ["logistics.manage", "reports.finance"], label: "Logistics Reports" },
  { prefix: "logistics-drivers", anyOf: ["logistics.manage"], label: "Drivers" },
  { prefix: "logistics-settings", anyOf: ["logistics.manage"], label: "Services & Rates" },
  { prefix: "deliveries-dispatch", anyOf: ["logistics.manage", "orders.view"], label: "Dispatch" },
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
  { prefix: "fitness-testimonials", anyOf: ["cms.view", "cms.publish"], label: "Reviews & Feedback" },
  { prefix: "fitness-trainer-portal", anyOf: ["services.view", "services.manage", "fitness.coach"], label: "Trainer Portal" },
  { prefix: "fitness-workouts", anyOf: ["services.view", "services.manage", "fitness.coach"], label: "Workouts" },
  { prefix: "fitness-bookings", anyOf: ["services.view", "services.manage", "fitness.desk", "fitness.coach", "finance.transactions"], label: "Gym Bookings" },
  { prefix: "fitness-memberships", anyOf: ["services.view", "services.manage", "fitness.desk", "finance.transactions"], label: "Memberships" },
  { prefix: "fitness-clients", anyOf: ["services.view", "services.manage", "fitness.desk", "customers.view"], label: "Gym Members" },
  { prefix: "fitness-check-in", anyOf: ["services.view", "services.manage", "fitness.desk"], label: "Gym Check-In" },
  { prefix: "fitness-reports", anyOf: ["services.manage", "reports.sales", "finance.view", "finance.reports"], label: "Gym Reports" },
  { prefix: "fitness-dashboard", anyOf: ["services.view", "services.manage", "reports.sales", "finance.view"], label: "Gym Operations" },
  { prefix: "fitness-", anyOf: ["services.view", "services.manage"], label: "Fitness & Gym" },
  { prefix: "travel-bookings", anyOf: ["services.view", "services.manage", "finance.transactions"], label: "Travel Bookings" },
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
  { prefix: "enrollments", anyOf: ["school.view", "school.manage"], label: "Enrolments" },
  { prefix: "discussions", anyOf: ["school.view", "school.manage"], label: "Course Q&A" },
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
 * Admin APIs open to staff, by route pattern under `/api/admin/`, with the permissions that open each.
 * This gate only lets the call through: every method of a listed route must also declare its own
 * `requiredPermissions` and match records by the authorized company. `npm run test:staff-api` checks both.
 * Every other `/api/admin` route stays closed to staff.
 */
export const STAFF_API_POLICIES: Array<{ label: string; anyOf: PermissionId[]; paths: string[] }> = [
  {
    label: "Articles and newsletter",
    anyOf: ["cms.view", "cms.publish"],
    paths: [
      "post-blog",
      "get-all-blogs",
      "dashboard/blog/[slug]",
      "[slug]/blogs",
      "[slug]/blogs/[id]",
      "[slug]/blogs/[id]/ai",
      "[slug]/blogs/[id]/distribute",
      "[slug]/blog-analytics",
      "[slug]/blog-categories",
      "[slug]/blog-comments",
      "[slug]/blog-embeddables",
      "[slug]/newsletter",
    ],
  },
  {
    label: "Orders",
    anyOf: ["orders.view", "orders.process", "orders.create", "orders.cancel"],
    paths: ["orders", "orders/[id]", "customer-orders", "customer-orders/[id]"],
  },
  {
    label: "Products and restaurant menu",
    anyOf: ["products.view", "products.create", "products.edit", "restaurant.view", "restaurant.manage"],
    paths: ["products", "products/[id]"],
  },
  { label: "Restaurant dashboard", anyOf: ["reports.sales", "restaurant.manage"], paths: ["dashboard/restaurent/[slug]"] },
  { label: "Writers", anyOf: ["cms.view", "cms.publish", "staff.view"], paths: ["writers", "writers/[id]"] },
  {
    label: "Enquiries",
    anyOf: ["customers.view"],
    paths: ["inquiries", "inquiries/[inquiryId]", "inquiries/[inquiryId]/status", "inquiries/[inquiryId]/reply"],
  },
  {
    label: "Fitness",
    anyOf: ["services.view", "services.manage"],
    paths: [
      "fitness-classes",
      "fitness-classes/[programId]",
      "fitness-curriculum",
      "fitness-curriculum/[id]",
      "fitness-curriculum/[id]/curriculum",
      "fitness-curriculum/lesson",
      "fitness-curriculum/lesson/[id]",
      "fitness-curriculum/material",
      "fitness-curriculum/material/[id]",
      "fitness-curriculum/module",
      "fitness-curriculum/module/[id]",
      "fitness-equipment",
      "fitness-equipment/[id]",
      "fitness-equipment/maintenance",
      "fitness-memberships/plans/[id]",
      "fitness-memberships/reminders",
      "fitness-retention",
    ],
  },
  {
    label: "Gym classes and bookings",
    anyOf: ["services.view", "services.manage", "fitness.desk", "fitness.coach", "finance.transactions", "finance.view"],
    paths: ["fitness-bookings", "fitness-bookings/[bookingId]", "fitness-class-schedules", "fitness-class-schedules/[scheduleId]"],
  },
  { label: "Payments on gym bookings", anyOf: ["finance.transactions", "pos.create_sale", "fitness.desk", "orders.refund"], paths: ["fitness-bookings/[bookingId]/payments", "fitness-memberships/[id]/payments"] },
  {
    label: "Memberships",
    anyOf: ["services.view", "services.manage", "fitness.desk", "finance.transactions", "finance.view"],
    paths: ["fitness-memberships", "fitness-memberships/[id]", "fitness-memberships/plans"],
  },
  { label: "Coaching", anyOf: ["services.view", "services.manage", "fitness.coach"], paths: ["fitness-assessments", "fitness-workouts"] },
  { label: "Gym reports", anyOf: ["services.manage", "reports.sales", "finance.view", "finance.reports"], paths: ["fitness-report"] },
  {
    label: "Fitness clients",
    anyOf: ["services.view", "services.manage", "fitness.desk", "fitness.coach", "customers.view"],
    paths: ["fitness-clients", "fitness-clients/[clientId]"],
  },
  {
    label: "Fitness settings",
    anyOf: ["services.view", "services.manage", "settings.store", "settings.company"],
    paths: ["fitness-settings"],
  },
  {
    label: "Trainers",
    anyOf: ["services.view", "services.manage", "fitness.desk", "staff.view", "staff.create", "staff.edit", "staff.delete"],
    paths: ["trainers", "trainers/[trainerId]"],
  },
  { label: "Trainer payouts", anyOf: ["payroll.view", "payroll.manage", "finance.view"], paths: ["trainers/payouts"] },
  {
    label: "Member messages",
    anyOf: ["services.view", "services.manage", "marketing.view", "marketing.manage"],
    paths: ["communications", "communications/[commId]"],
  },
  {
    label: "Locations",
    anyOf: ["services.view", "services.manage", "settings.store", "settings.company"],
    paths: ["locationsv2", "locationsv2/[id]"],
  },
  {
    label: "Virtual tours",
    anyOf: ["services.view", "services.manage", "property.view", "property.manage"],
    paths: ["virtual-tours", "virtual-tours/[tourId]"],
  },
  {
    label: "Library",
    anyOf: ["school.view", "school.manage", "inventory.view", "inventory.edit"],
    paths: [
      "library/acquisitions",
      "library/acquisitions/[id]",
      "library/books",
      "library/books/[id]",
      "library/categories",
      "library/categories/[id]",
      "library/fines",
      "library/fines/[id]",
      "library/fines/bulk-waiver",
      "library/inventory",
      "library/inventory/[id]",
      "library/issuance",
      "library/issuance/[id]",
      "library/issuance/return-scan",
      "library/maintenance",
      "library/maintenance/[id]",
      "library/members",
      "library/members/[id]",
      "library/members/search-profiles",
      "library/reports",
      "library/reports/[id]",
      "library/reservations",
      "library/reservations/[id]",
      "library/returns",
      "library/returns/[id]",
      "library/suppliers",
      "library/suppliers-categories",
      "library/suppliers-categories/[id]",
      "library/suppliers/[id]",
    ],
  },
  {
    label: "Hostels",
    anyOf: ["property.view", "property.manage", "staff.create", "staff.edit", "staff.delete"],
    paths: [
      "hostel/allocate",
      "hostel/analytics",
      "hostel/blocks",
      "hostel/checkout",
      "hostel/infrastructure",
      "hostel/maintenance",
      "hostel/maintenance/[id]",
      "hostel/maintenance/new",
      "hostel/residents",
      "hostel/residents/[id]",
      "hostel/residents/checkout",
      "hostel/residents/search-profiles",
      "hostel/room-assignments",
      "hostel/rooms",
      "hostel/rooms/[id]",
      "hostel/staff",
      "hostel/staff/[id]",
      "hostel/staff/[id]/status",
      "hostel/staff/onboard",
      "hostel/transfer",
      "hostel/visitors",
      "hostel/visitors/checkin",
    ],
  },
  {
    label: "Property",
    anyOf: ["property.view", "property.manage", "staff.create", "staff.edit", "staff.delete"],
    paths: [
      "properties",
      "properties-agents",
      "properties-agents/[id]",
      "properties-categories",
      "properties/[id]",
      "properties/sync-vacant-unit",
      "property/allocate",
      "property/blocks",
      "property/checkout",
      "property/infrastructure",
      "property/inspections",
      "property/maintenance",
      "property/maintenance/[id]",
      "property/maintenance/new",
      "property/residents",
      "property/residents/[id]",
      "property/residents/checkout",
      "property/residents/search-profiles",
      "property/room-assignments",
      "property/rooms",
      "property/rooms/[id]",
      "property/staff",
      "property/staff/[id]",
      "property/staff/[id]/status",
      "property/staff/onboard",
      "property/transfer",
      "property/visitors",
      "property/visitors/checkin",
      "dashboard/real-estate/[slug]",
    ],
  },
  {
    label: "Property money",
    anyOf: ["property.manage", "finance.view", "finance.transactions"],
    paths: [
      "property/analytics",
      "property/deposits",
      "property/expenses",
      "property/fees",
      "property/fees/[id]",
      "property/fees/[id]/pay",
      "property/fees/[id]/send-payment-link",
      "property/leases",
      "property/leases/[id]",
      "property/leases/[id]/generate-invoice",
      "property/notifications/dispatch",
      "property/owners",
      "property/owners/[id]/statement",
    ],
  },
  {
    label: "Property clients and settings",
    anyOf: ["property.view", "property.manage", "customers.create", "customers.edit", "customers.delete", "settings.company"],
    paths: [
      "properties-clients",
      "properties-clients/[id]",
      "properties-settings",
    ],
  },
  {
    label: "School",
    anyOf: ["school.view", "school.manage"],
    paths: [
      "academic-levels",
      "academic-levels/[id]",
      "academic-terms",
      "academic-terms/[id]",
      "academic-terms/[id]/activate",
      "academic-years",
      "academic-years/[id]",
      "academic-years/[id]/activate",
      "academic-years/session",
      "announcements",
      "announcements/[id]",
      "assignment-questions",
      "assignment-questions/[id]",
      "assignment-submissions",
      "assignment-submissions/[id]",
      "attendance/monthly-register",
      "cbc/broadsheet",
      "class-schedules",
      "class-schedules/[id]",
      "classrooms",
      "classrooms/[id]",
      "course-assignments",
      "course-assignments/[id]",
      "course-lessons",
      "course-lessons/[id]",
      "course-materials",
      "course-materials/[id]",
      "course-modules",
      "course-modules/[id]",
      "courses",
      "courses/[id]",
      "exam-categories",
      "exam-categories/[id]",
      "exam-questions",
      "exam-questions/[id]",
      "exam-submissions",
      "exam-submissions/[id]",
      "exams",
      "exams/[id]",
      "grades",
      "grades/bulk",
      "grades/eligible",
      "parents",
      "parents/[id]",
      "report-card",
      "report-card/[studentId]",
      "report-card/bulk",
      "school/send-report-card",
      "students",
      "students/[id]",
      "students/[id]/promote",
      "students/[id]/repeat",
      "students/[id]/report-card",
      "school-reports",
      "students/bulk-import",
      "students/nemis-export",
    ],
  },
  {
    label: "Teachers and departments",
    anyOf: ["school.view", "school.manage", "staff.view", "staff.create", "staff.edit", "staff.delete"],
    paths: [
      "attendance",
      "attendance/manual",
      "departments",
      "departments/[id]",
      "educators",
      "educators/[id]",
    ],
  },
  {
    label: "School fees",
    anyOf: ["finance.view", "finance.transactions"],
    paths: [
      "fee-invoices",
      "fee-items",
      "fee-items/[id]",
      "fee-transactions",
      "fees",
      "fees/[id]/payments",
      "fees/invoice/[recordId]",
      "fees/receipt/[paymentId]",
      "school-fee-pay-links",
      "school-finance/send-reminder",
      "school-finance/sync-ancillary",
      "student-fee-records",
      "student-fee-records/[id]",
      "student-fee-records/[id]/payments",
      "fee-structure",
      "fee-structure/[id]",
      "school-finance/summary",
      "school-finance/carry-forward-arrears",
    ],
  },
  {
    label: "Product catalogue",
    anyOf: ["products.view", "products.create", "products.edit", "products.delete", "products.publish", "inventory.view"],
    paths: [
      "get-store-categories",
      "get-all-categories",
      "product-categories",
      "product-categories/[id]",
      "reorder-store-categories",
      "store-categories",
      "store-categories/[id]",
      "store-categories/[id]/subcategories",
      "store-categories/[id]/subcategories/[subId]",
      "my-market-place/bulk-create",
      "post-market-list",
      "post-product",
      "marketplace/bulk-import",
      "marketplace/link",
      "automotive/vin-decode",
      "automotive/status",
      "automotive/recon",
    ],
  },
  {
    label: "Vehicle payments",
    anyOf: ["orders.process", "finance.transactions"],
    paths: [
      "automotive/deals/[offerId]/payments",
    ],
  },
  {
    label: "Vehicle margins",
    anyOf: ["finance.view", "reports.finance"],
    paths: [
      "automotive/margins",
    ],
  },
  {
    label: "Vehicle service reminders",
    anyOf: ["customers.edit", "services.manage"],
    paths: [
      "automotive/service-reminder",
    ],
  },
  {
    label: "Listings",
    anyOf: ["products.view", "products.publish", "orders.view"],
    paths: [
      "my-market-place",
    ],
  },
  {
    label: "Stock and purchasing",
    anyOf: ["inventory.view", "inventory.create", "inventory.edit", "inventory.adjust", "inventory.delete", "products.view"],
    paths: [
      "get-all-inventory",
      "inventory/adjust",
      "inventory/audit",
      "inventory/label-products",
      "post-restock",
      "procurement/purchase-orders",
      "procurement/purchase-orders/[id]",
      "procurement/suppliers",
      "suppliers",
    ],
  },
  {
    label: "Stock agents",
    anyOf: ["inventory.view", "staff.view", "customers.view"],
    paths: [
      "get-all-agents",
    ],
  },
  {
    label: "Quotations and order requests",
    anyOf: ["orders.view", "orders.create", "orders.process", "orders.cancel"],
    paths: [
      "quotations",
      "quotations/[id]",
      "client-product-request",
      "orders/[id]/order-items/[itemId]",
    ],
  },
  {
    label: "Contact search",
    anyOf: ["customers.view", "customers.create"],
    paths: [
      "contacts/search",
    ],
  },
  {
    label: "Packages",
    anyOf: ["products.view", "products.create", "products.edit", "products.delete", "orders.view", "orders.process", "orders.refund"],
    paths: [
      "store-packages",
      "store-packages/[id]",
      "store-packages/entitlements",
      "store-packages/renewals",
    ],
  },
  {
    label: "Staff directory",
    anyOf: ["staff.view", "staff.create", "staff.edit", "staff.delete"],
    paths: [
      "staff",
      "staff/[id]",
      "staff/invite",
      "users/search",
      "departments/roster",
      "leave",
      "leave/calendar",
      "leave/conflicts",
      "leave/create",
      "leave/freeze",
      "leave/policy",
      "performance",
      "staff/performance",
      "recruitment",
      "recruitment/create",
      "staff/recruitment",
      "staff/recruitment/create",
      "vacancies",
    ],
  },
  {
    label: "Roles",
    anyOf: ["roles.view", "roles.manage", "staff.view", "staff.assign_roles"],
    paths: [
      "roles",
      "roles/[id]",
      "rbac/audit",
      "rbac/simulate",
    ],
  },
  {
    label: "Login codes",
    anyOf: ["staff.edit", "school.manage"],
    paths: [
      "share-login-code",
    ],
  },
  {
    label: "Payroll",
    anyOf: ["payroll.view", "payroll.manage"],
    paths: [
      "payroll",
      "payroll/export",
      "payroll/update-salary",
    ],
  },
  {
    label: "Commissions",
    anyOf: ["finance.view", "finance.transactions", "payroll.view", "payroll.manage"],
    paths: [
      "commissions",
      "commission-rates",
    ],
  },
  {
    label: "Sales agents and targets",
    anyOf: ["staff.view", "staff.create", "staff.edit", "staff.delete", "customers.view", "finance.view", "payroll.view", "property.view", "services.view", "products.view", "reports.sales"],
    paths: [
      "agents",
      "agents/[agentId]",
      "sales-agents",
      "sales-agents/[id]",
      "automotive/leaderboard",
      "targets",
    ],
  },
  {
    label: "Staff reports",
    anyOf: ["reports.staff", "payroll.view"],
    paths: [
      "reports",
      "school-staff/reports",
    ],
  },
  {
    label: "Register listings",
    anyOf: ["pos.access", "products.view", "services.view"],
    paths: [
      "pos-marketplace-listings",
    ],
  },
  {
    label: "Finance",
    anyOf: ["finance.view", "finance.transactions", "finance.reports", "finance.approve", "finance.export", "reports.finance"],
    paths: [
      "payments/[id]",
      "payments/export",
      "payments",
      "rider-payouts",
      "etims/credit-note",
      "etims/invoices/[id]/retry",
      "etims/invoices",
      "etims/reconciliation",
      "expenses/[id]",
      "expenses",
      "fees/batch-apply",
      "reports/profit-loss",
      "reports/profit-loss/trend",
      "[slug]/content-finance",
      "cases/[id]",
      "cases",
      "documents/[id]/download",
      "documents/[id]",
      "documents",
      "finance-appointments/[clientId]",
      "finance-appointments",
      "finance-clients/[clientId]",
      "finance-clients",
      "finance-compliance",
      "finance-contracts",
      "finance/accounts",
      "finance/budgets",
      "finance/journals",
      "finance/overview",
      "finance/reconciliation",
      "finance/retainers",
      "invoices/[id]",
      "invoices",
      "procurement/bills",
      "nonprofit/grants",
      "withdrawals",
    ],
  },
  {
    label: "Finance rules",
    anyOf: ["finance.view", "finance.approve", "settings.company"],
    paths: [
      "finance/governance",
    ],
  },
  {
    label: "Tax setup",
    anyOf: ["finance.view", "finance.transactions", "settings.company"],
    paths: [
      "etims/config",
    ],
  },
  {
    label: "Email billing",
    anyOf: ["finance.view", "finance.transactions", "settings.company", "marketing.manage"],
    paths: [
      "email/billing/export",
      "email/billing/held-jobs",
      "email/billing",
    ],
  },
  {
    label: "Donors",
    anyOf: ["finance.view", "finance.transactions", "customers.view"],
    paths: [
      "donations",
      "donors/[id]",
      "donors",
    ],
  },
  {
    label: "Advisers",
    anyOf: ["finance.view", "finance.transactions", "staff.view", "staff.edit"],
    paths: [
      "experts/[expertId]",
      "experts",
    ],
  },
  {
    label: "Site questions and testimonials",
    anyOf: ["cms.view", "cms.publish", "finance.view", "finance.transactions"],
    paths: [
      "faqs/[showingId]",
      "faqs",
      "testimonials/[id]",
      "testimonials",
    ],
  },
  {
    label: "Service packages",
    anyOf: ["products.view", "products.create", "products.edit", "products.delete"],
    paths: [
      "packages/[id]",
      "packages",
    ],
  },
  {
    label: "Sales reports",
    anyOf: ["finance.reports", "reports.finance", "reports.sales"],
    paths: [
      "reports/best-selling-products",
      "reports/order-by-status",
      "reports/sales-agent-revenue",
      "reports/total-revenue",
    ],
  },
  {
    label: "Deliveries",
    anyOf: ["logistics.view", "logistics.manage", "orders.process", "settings.store"],
    paths: [
      "deliveries/[deliveryId]/assign",
      "deliveries/[deliveryId]/shipment",
      "deliveries/[deliveryId]/notify-customer",
      "deliveries/[deliveryId]",
      "deliveries/[deliveryId]/status",
      "deliveries/[deliveryId]/verify-handover",
      "deliveries/nearby-riders",
      "deliveries/orders",
      "deliveries/route-plan",
      "deliveries",
      "deliveries/sla-check",
      "delivery-requests/[id]/bids/[bidId]/accept",
      "delivery-requests/[id]/cancel",
      "delivery-requests",
      "delivery-vehicles/[vehicleId]",
      "delivery-vehicles",
      "store-delivery-config",
      "logistics-settings",
      "shipments",
      "tracking",
    ],
  },
  {
    label: "Riders",
    anyOf: ["logistics.view", "logistics.manage", "staff.create", "staff.edit", "staff.delete"],
    paths: [
      "riders",
      "riders/[agentId]",
    ],
  },
  {
    label: "Transport",
    anyOf: ["logistics.view", "logistics.manage", "school.manage", "staff.create"],
    paths: [
      "transport/store-drivers",
      "transport/vehicles",
      "transport/dashboard",
      "transport/drivers",
      "transport/fuel",
      "transport/incidents",
      "transport/maintenance",
      "transport/routes/[id]",
      "transport/routes",
      "transport/shifts",
      "transport/vehicles/[id]",
      "transport/drivers/[id]",
      "transport/shifts/[id]/manifest",
    ],
  },
  {
    label: "Clinic",
    anyOf: ["healthcare.view", "healthcare.manage", "staff.create", "staff.edit", "staff.delete"],
    paths: [
      "appointments/[id]",
      "appointments",
      "doctors/[id]",
      "doctors",
      "health-inventory",
      "health-products",
      "health-queue",
      "health-services/[id]",
      "health-services",
      "patients/[id]",
      "patients",
    ],
  },
  {
    label: "Clinical records",
    anyOf: ["healthcare.manage", "healthcare.triage", "healthcare.lab", "healthcare.pharmacy"],
    paths: [
      "health-emr",
      "health-lab",
      "health-referrals",
      "prescriptions/[id]",
      "prescriptions/[id]/dispense",
      "prescriptions",
    ],
  },
  {
    label: "Clinic billing",
    anyOf: ["healthcare.manage", "pos.create_sale", "finance.view", "finance.transactions"],
    paths: [
      "health-billing",
      "health-billing/[id]",
      "health-billing/[id]/payments",
    ],
  },
  {
    label: "Clinic reports",
    anyOf: ["healthcare.manage", "reports.sales", "reports.inventory", "reports.staff"],
    paths: [
      "health-reports/appointments",
      "health-reports/inventory",
      "health-reports/sales",
      "health-reports/staff-performance",
    ],
  },
  {
    label: "Clinic settings",
    anyOf: ["settings.company", "settings.store"],
    paths: [
      "health-settings",
    ],
  },
  {
    label: "Search figures",
    anyOf: ["reports.sales", "marketing.view", "marketing.manage"],
    paths: [
      "[slug]/search-analytics",
    ],
  },
  {
    label: "Customers and leads",
    anyOf: ["customers.view", "customers.create", "customers.edit", "customers.delete"],
    paths: [
      "automotive/consumer-history",
      "clients",
      "consumers",
      "consumers/[consumerId]",
      "consumers/[consumerId]/timeline",
      "leads",
      "leads/[id]",
      "leads/[id]/activities",
      "leads/[id]/ai",
      "leads/[id]/tasks",
      "leads/analytics",
      "leads/bulk",
      "leads/convert",
      "leads/import",
      "leads/sent",
    ],
  },
  {
    label: "Offers",
    anyOf: ["customers.view", "customers.edit", "customers.delete", "orders.view", "orders.process", "orders.cancel"],
    paths: [
      "automotive/financing",
      "automotive/trade-ins",
      "offers",
      "offers/[offerId]",
    ],
  },
  {
    label: "Rental applications",
    anyOf: ["property.manage", "customers.view", "customers.edit"],
    paths: [
      "offers/[offerId]/documents/[documentId]",
      "offers/[offerId]/request-info",
      "offers/[offerId]/tenancy",
    ],
  },
  {
    label: "Marketing",
    anyOf: ["marketing.view", "marketing.manage", "customers.edit"],
    paths: [
      "campaigns",
      "marketing/email/audience",
      "marketing/email/broadcast",
      "outreach/campaigns",
      "outreach/campaigns/[id]",
      "outreach/campaigns/[id]/preflight",
      "outreach/campaigns/[id]/test-send",
      "outreach/send-direct",
    ],
  },
  {
    label: "Email inbox",
    anyOf: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"],
    paths: [
      "email/accounts",
      "email/accounts/[id]/sync",
      "email/erp-dispatch",
      "email/identities",
      "email/messages/bulk",
      "email/messages/send",
      "email/signatures",
      "email/templates",
      "email/threads",
      "email/threads/[id]",
      "email/threads/[id]/notes",
    ],
  },
  {
    label: "Email settings",
    anyOf: ["settings.company"],
    paths: [
      "email/accounts/[id]",
      "email/analytics",
      "email/automations",
      "email/automations/[id]",
      "email/domains",
      "email/domains/[id]",
      "email/domains/[id]/verify",
      "email/identities/[id]",
      "email/logs",
      "email/oauth/[provider]/start",
      "email/settings",
      "email/signatures/[id]",
      "email/templates/[id]",
      "email/test",
    ],
  },
  {
    label: "Communities",
    anyOf: ["customers.view", "customers.edit", "services.view", "services.manage"],
    paths: [
      "nonprofit/beneficiaries",
      "nonprofit/groups",
      "nonprofit/members",
    ],
  },
  {
    label: "WhatsApp",
    anyOf: ["marketing.view", "marketing.manage", "customers.edit", "settings.company"],
    paths: [
      "whatsapp/broadcasts",
      "whatsapp/conversations",
      "whatsapp/conversations/[id]",
      "whatsapp/conversations/[id]/handoff",
      "whatsapp/conversations/[id]/status",
      "whatsapp/conversations/logs",
      "whatsapp/messages",
      "whatsapp/messages/send",
      "whatsapp/overview",
      "whatsapp/settings",
      "whatsapp/templates",
      "whatsapp/templates/[id]",
    ],
  },
  {
    label: "Store locations",
    anyOf: ["settings.store", "settings.company", "products.view", "services.view", "cms.view"],
    paths: [
      "company-locations/[id]",
      "company-locations",
      "locations",
      "locations/[id]",
    ],
  },
  {
    label: "Content refunds",
    anyOf: ["finance.transactions", "orders.refund"],
    paths: ["media-subscriptions/refund"],
  },
  {
    label: "Tasks",
    anyOf: ["dashboard.view", "staff.view", "staff.edit"],
    paths: ["tasks"],
  },
  {
    label: "Media",
    anyOf: ["cms.view", "cms.publish", "finance.view"],
    paths: [
      "galleries-items/reorder",
      "galleries-items",
      "galleries/[id]",
      "galleries",
      "media",
      "content/[id]",
      "content",
      "media-analytics",
      "media-featured-picks",
      "media-subscriptions",
      "media-profile",
      "media/jobs/[jobId]",
      "media/jobs",
      "media/rights",
      "photo-albums/[id]",
      "photo-albums",
      "photos-albums",
      "photos/[id]",
      "photos",
      "sponsors/[id]",
      "sponsors",
      "video-albums/[id]",
      "video-albums",
      "videos-albums",
      "videos/[id]",
      "videos",
      "podcasts/[id]",
      "podcasts",
      "photos-albums/[id]",
      "videos-albums/[id]",
    ],
  },
  {
    label: "Governance",
    anyOf: ["settings.company"],
    paths: [
      "nonprofit/governance",
    ],
  },
  {
    label: "Store profile",
    anyOf: ["cms.view", "cms.publish", "settings.store"],
    paths: [
      "company-portfolio/profile",
    ],
  },
  {
    label: "Viewings",
    anyOf: ["property.view", "products.view", "services.view", "customers.view"],
    paths: [
      "showings",
    ],
  },
  {
    label: "Tax device setup",
    anyOf: ["settings.company"],
    paths: [
      "kra-config/initialize",
    ],
  },
  {
    label: "Store categories",
    anyOf: ["products.view", "products.edit", "settings.company"],
    paths: [
      "site-categories",
    ],
  },
  {
    label: "Fee batches",
    anyOf: ["finance.transactions"],
    paths: [
      "fees/batch",
    ],
  },
  {
    label: "Exam lists",
    anyOf: ["school.view", "school.manage"],
    paths: [
      "exams/[id]/eligible-students",
    ],
  },
  {
    label: "Events and tickets",
    anyOf: ["services.view", "services.manage", "customers.view"],
    paths: [
      "events",
      "events/[id]",
      "events/[id]/tickets",
      "events/[id]/check-in-attendees",
      "events/[id]/staff",
      "events/[id]/tickets/[ticketId]",
      "attendees",
      "check-in",
      "check-in/[registrationId]",
      "check-in/scan",
      "event-attendees",
      "tickets/[id]",
    ],
  },
  {
    label: "Event orders",
    anyOf: ["orders.view", "orders.refund", "orders.cancel", "finance.view", "finance.transactions", "services.manage"],
    paths: [
      "event-orders/[id]/status",
      "event-orders/reconcile-expired",
      "event-orders",
    ],
  },
  {
    label: "Event registrations",
    anyOf: ["services.view", "services.manage", "school.view", "school.manage"],
    paths: [
      "event-registrations/[id]",
      "event-registrations",
    ],
  },
  {
    label: "Travel",
    anyOf: ["services.view", "services.manage", "reports.sales", "settings.store", "settings.company"],
    paths: [
      "dashboard/travel/[slug]",
      "destinations/[id]",
      "destinations",
      "settings/company",
      "travel-departures/[departureId]/manifest",
      "travel-departures/[departureId]",
      "travel-departures",
      "travel-packages/[id]",
      "travel-packages",
    ],
  },
  {
    label: "Travel bookings",
    anyOf: ["services.view", "services.manage", "finance.transactions"],
    paths: [
      "travel-bookings/[bookingId]",
      "travel-bookings",
    ],
  },
  {
    label: "Travellers",
    anyOf: ["customers.view", "customers.create", "customers.delete", "services.view", "services.manage"],
    paths: [
      "travel-users/[userId]",
      "travel-users",
    ],
  },
  {
    label: "Promotions",
    anyOf: ["marketing.view", "marketing.manage", "services.view", "products.view"],
    paths: [
      "promotion-discount",
      "promotion-discount/[promotionId]",
    ],
  },
  {
    label: "Viewing details",
    anyOf: ["property.view", "property.manage", "products.view", "services.view", "services.manage", "customers.view", "customers.edit"],
    paths: [
      "showings/[showingId]",
    ],
  },
  {
    label: "Projects",
    anyOf: ["services.view", "services.manage"],
    paths: [
      "projects",
      "projects/[id]",
      "projects/bulk",
      "project-milestones",
      "project-milestones/[id]",
      "project-members",
      "project-members/[id]",
    ],
  },
  {
    label: "Nonprofit profile and reports",
    anyOf: ["finance.view", "reports.finance", "reports.sales", "settings.company", "services.view", "services.manage"],
    paths: [
      "nonprofit/profile",
      "nonprofit/reports",
      "nonprofit/impact",
    ],
  },
  {
    label: "Volunteers",
    anyOf: ["staff.view", "staff.edit", "services.view", "services.manage"],
    paths: [
      "nonprofit/volunteers",
    ],
  },
  {
    label: "Store listings",
    anyOf: ["products.view", "products.publish", "services.view", "services.manage", "property.view", "property.manage", "products.edit", "products.delete"],
    paths: [
      "my-market-place/[id]",
      "my-market-place/update/[id]",
      "my-market-place/delete/[id]",
      "marketplace-gh/[id]",
    ],
  },
  {
    label: "Sales figures",
    anyOf: ["orders.view", "reports.sales", "reports.finance", "reports.inventory"],
    paths: [
      "sales",
      "[slug]/analytics",
    ],
  },
  {
    label: "Product list",
    anyOf: ["products.view", "inventory.view"],
    paths: [
      "get-all-products",
    ],
  },
  {
    label: "Calendar bookings",
    anyOf: ["services.manage", "orders.process"],
    paths: [
      "calendar-services",
    ],
  },
  {
    label: "Transport route list",
    anyOf: ["logistics.view", "logistics.manage", "school.manage"],
    paths: [
      "routes",
    ],
  },
];

const STAFF_API_PERMISSIONS = new Map<string, PermissionId[]>(
  STAFF_API_POLICIES.flatMap((p) => p.paths.map((path) => [`/api/admin/${path}`, p.anyOf] as [string, PermissionId[]])),
);

/** `routePattern` is the matched route, such as `/api/admin/writers/[id]`, so a new sibling route is never opened by accident. */
export function staffMayCallAdminApi(routePattern: string, permissions: string[]): boolean {
  return STAFF_API_PERMISSIONS.get(routePattern)?.some((id) => permissions.includes(id)) ?? false;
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
    const restricted = ["fee", "staff-payroll", "staff-roles", "db-management", "subscriptions", "subscriptionpayments", "etims", "payments", "companypaymentsdashboard", "invoices", "settings",
      "pay-links", "payouts", "finance", "revenuereport", "commissions", "commisions", "sales", "orders", "saas-billing",
      "customerorders", "clientorders", "agentorders", "credit-accounts", "donations", "saas-plans",
      "pos", "company-pos", "storepos", "service-pos", "servicepos", "health-pos", "fitness-pos"];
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
