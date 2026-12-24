/**
 * lib/rbac/roleTemplates.ts
 *
 * 22 default role templates spanning general SME, retail, finance, logistics,
 * services, school, healthcare, restaurant, and real estate verticals.
 * Companies can instantiate, customize, duplicate, or create entirely custom roles.
 */

import { PermissionId, mapPosPermissionsToCanonical } from "./permissions";

export type StaffAccessScopeValue =
  | "COMPANY"
  | "ASSIGNED_STORES"
  | "ASSIGNED_BRANCHES"
  | "ASSIGNED_LOCATIONS"
  | "OWN_RECORDS";

export interface RoleTemplate {
  key: string;
  name: string;
  description: string;
  vertical: string;
  defaultScope: StaffAccessScopeValue;
  landingSection: string;
  permissions: PermissionId[];
}

export const ROLE_TEMPLATES: RoleTemplate[] = [
  {
    key: "store_manager",
    name: "Store Manager",
    description: "Full operational management of assigned store(s): POS, inventory, orders, staff schedules, and store reports.",
    vertical: "general",
    defaultScope: "ASSIGNED_STORES",
    landingSection: "dashboard",
    permissions: [
      "dashboard.view",
      "pos.access", "pos.create_sale", "pos.discount", "pos.refund", "pos.open_shift", "pos.close_shift", "pos.print",
      "products.view", "products.create", "products.edit", "products.publish",
      "inventory.view", "inventory.create", "inventory.edit", "inventory.adjust", "inventory.transfer",
      "orders.view", "orders.create", "orders.process", "orders.cancel", "orders.refund", "orders.export",
      "customers.view", "customers.create", "customers.edit",
      "reports.sales", "reports.inventory", "reports.staff",
      "staff.view", "staff.edit",
      "settings.store",
    ],
  },
  {
    key: "assistant_manager",
    name: "Assistant Manager",
    description: "Assists Store Manager with daily operations, order processing, POS overrides, and inventory checks.",
    vertical: "general",
    defaultScope: "ASSIGNED_STORES",
    landingSection: "dashboard",
    permissions: [
      "dashboard.view",
      "pos.access", "pos.create_sale", "pos.discount", "pos.open_shift", "pos.close_shift", "pos.print",
      "products.view", "products.edit",
      "inventory.view", "inventory.edit", "inventory.transfer",
      "orders.view", "orders.create", "orders.process",
      "customers.view", "customers.create", "customers.edit",
      "reports.sales", "reports.inventory",
      "staff.view",
    ],
  },
  {
    key: "sales_representative",
    name: "Sales Representative",
    description: "Manages leads, customers, quotations, and assigned sales orders.",
    vertical: "general",
    defaultScope: "ASSIGNED_STORES",
    landingSection: "orders",
    permissions: [
      "dashboard.view",
      "pos.access", "pos.create_sale", "pos.print",
      "products.view",
      "inventory.view",
      "orders.view", "orders.create", "orders.process",
      "customers.view", "customers.create", "customers.edit",
      "reports.sales",
    ],
  },
  {
    key: "cashier",
    name: "Cashier",
    description: "Operates POS terminal, opens/closes own shift, prints receipts, and views assigned store catalog.",
    vertical: "retail",
    defaultScope: "ASSIGNED_STORES",
    landingSection: "pos",
    permissions: [
      "dashboard.view",
      "pos.access", "pos.create_sale", "pos.open_shift", "pos.close_shift", "pos.print",
      "products.view",
      "inventory.view",
      "orders.view", "orders.create",
      "customers.view", "customers.create",
    ],
  },
  {
    key: "inventory_manager",
    name: "Inventory Manager",
    description: "Controls product catalog, stock counts, adjustments, transfers, suppliers, and inventory reports.",
    vertical: "retail",
    defaultScope: "ASSIGNED_STORES",
    landingSection: "inventory",
    permissions: [
      "dashboard.view",
      "products.view", "products.create", "products.edit", "products.publish",
      "inventory.view", "inventory.create", "inventory.edit", "inventory.adjust", "inventory.transfer",
      "orders.view",
      "reports.inventory", "reports.export",
    ],
  },
  {
    key: "warehouse_officer",
    name: "Warehouse Officer",
    description: "Handles stock receiving, transfers, bin audits, and order packing at assigned warehouse/location.",
    vertical: "logistics",
    defaultScope: "ASSIGNED_LOCATIONS",
    landingSection: "inventory",
    permissions: [
      "dashboard.view",
      "products.view",
      "inventory.view", "inventory.create", "inventory.edit", "inventory.adjust", "inventory.transfer",
      "orders.view", "orders.process",
      "reports.inventory",
    ],
  },
  {
    key: "accountant",
    name: "Accountant",
    description: "Manages financial overview, reconciliation, invoices, tax/eTIMS, and financial/payroll reporting.",
    vertical: "finance",
    defaultScope: "COMPANY",
    landingSection: "finance",
    permissions: [
      "dashboard.view",
      "finance.view", "finance.transactions", "finance.reports", "finance.export",
      "payroll.view",
      "orders.view", "orders.export",
      "products.view", "inventory.view", "customers.view",
      "reports.sales", "reports.inventory", "reports.finance", "reports.export",
    ],
  },
  {
    key: "customer_support",
    name: "Customer Support",
    description: "Handles customer inquiries, WhatsApp inbox, order status checks, and customer records.",
    vertical: "general",
    defaultScope: "COMPANY",
    landingSection: "customers",
    permissions: [
      "dashboard.view",
      "customers.view", "customers.create", "customers.edit",
      "orders.view", "orders.process",
      "products.view",
      "services.view",
    ],
  },
  {
    key: "marketing_officer",
    name: "Marketing Officer",
    description: "Manages campaigns, promotions, social media calendar, blogs, and storefront content.",
    vertical: "general",
    defaultScope: "COMPANY",
    landingSection: "marketing",
    permissions: [
      "dashboard.view",
      "marketing.view", "marketing.manage",
      "cms.view", "cms.publish",
      "products.view", "products.publish",
      "customers.view",
      "reports.sales",
    ],
  },
  {
    key: "order_fulfilment_officer",
    name: "Order Fulfilment Officer",
    description: "Processes, packs, and dispatches orders for assigned stores.",
    vertical: "retail",
    defaultScope: "ASSIGNED_STORES",
    landingSection: "orders",
    permissions: [
      "dashboard.view",
      "orders.view", "orders.process",
      "inventory.view", "inventory.transfer",
      "products.view",
      "logistics.view",
    ],
  },
  {
    key: "delivery_manager",
    name: "Delivery Manager",
    description: "Oversees dispatch, fleet, riders, routes, and delivery performance.",
    vertical: "logistics",
    defaultScope: "ASSIGNED_LOCATIONS",
    landingSection: "deliveries",
    permissions: [
      "dashboard.view",
      "logistics.view", "logistics.manage",
      "orders.view", "orders.process",
      "customers.view",
      "staff.view",
      "reports.sales",
    ],
  },
  {
    key: "delivery_rider",
    name: "Delivery Rider",
    description: "Views assigned deliveries, updates delivery status, and accesses fulfilment contact info only.",
    vertical: "logistics",
    defaultScope: "OWN_RECORDS",
    landingSection: "deliveries",
    permissions: [
      "dashboard.view",
      "logistics.view",
      "orders.view", "orders.process",
    ],
  },
  {
    key: "service_technician",
    name: "Service Technician",
    description: "Views and completes assigned service bookings and job cards, and checks spare parts inventory.",
    vertical: "services",
    defaultScope: "OWN_RECORDS",
    landingSection: "job-cards",
    permissions: [
      "dashboard.view",
      "services.view", "services.manage",
      "inventory.view",
      "customers.view",
    ],
  },
  {
    key: "receptionist",
    name: "Receptionist",
    description: "Books appointments, checks in clients, and handles front-desk inquiries.",
    vertical: "services",
    defaultScope: "ASSIGNED_LOCATIONS",
    landingSection: "appointments",
    permissions: [
      "dashboard.view",
      "services.view", "services.manage",
      "customers.view", "customers.create", "customers.edit",
      "pos.access", "pos.create_sale", "pos.print",
    ],
  },
  {
    key: "teacher",
    name: "Teacher",
    description: "Manages assigned classes, attendance, assignments, exams, and student grades.",
    vertical: "school",
    defaultScope: "OWN_RECORDS",
    landingSection: "school",
    permissions: [
      "dashboard.view",
      "school.view", "school.manage",
    ],
  },
  {
    key: "school_administrator",
    name: "School Administrator",
    description: "Administers school academics, staff, students, timetables, and school reports.",
    vertical: "school",
    defaultScope: "COMPANY",
    landingSection: "school",
    permissions: [
      "dashboard.view",
      "school.view", "school.manage",
      "staff.view", "staff.create", "staff.edit",
      "finance.view", "finance.transactions",
      "reports.staff", "reports.finance",
    ],
  },
  {
    key: "clinic_receptionist",
    name: "Clinic Receptionist",
    description: "Manages patient check-in, clinic queue, appointments, and front-desk billing.",
    vertical: "healthcare",
    defaultScope: "ASSIGNED_LOCATIONS",
    landingSection: "health-queue",
    permissions: [
      "dashboard.view",
      "healthcare.view",
      "customers.view", "customers.create", "customers.edit",
      "pos.access", "pos.create_sale", "pos.print",
    ],
  },
  {
    key: "clinic_nurse",
    name: "Nurse",
    description: "Records triage and vitals and moves patients through the queue. Cannot open clinical notes.",
    vertical: "healthcare",
    defaultScope: "ASSIGNED_LOCATIONS",
    landingSection: "health-queue",
    permissions: ["dashboard.view", "healthcare.view", "healthcare.triage"],
  },
  {
    key: "clinic_lab_technician",
    name: "Laboratory Technician",
    description: "Processes lab orders, enters results and verifies them.",
    vertical: "healthcare",
    defaultScope: "ASSIGNED_LOCATIONS",
    landingSection: "health-lab",
    permissions: ["dashboard.view", "healthcare.view", "healthcare.lab"],
  },
  {
    key: "clinic_pharmacist",
    name: "Pharmacist",
    description: "Sees prescriptions and dispenses them from stock.",
    vertical: "healthcare",
    defaultScope: "ASSIGNED_LOCATIONS",
    landingSection: "health-prescriptions",
    permissions: ["dashboard.view", "healthcare.view", "healthcare.pharmacy", "inventory.view", "inventory.adjust"],
  },
  {
    key: "healthcare_professional",
    name: "Healthcare Professional",
    description: "Manages clinical consultations, patient records, prescriptions, and lab requests.",
    vertical: "healthcare",
    defaultScope: "ASSIGNED_LOCATIONS",
    landingSection: "health-appointments",
    permissions: [
      "dashboard.view",
      "healthcare.view", "healthcare.manage",
      "inventory.view",
    ],
  },
  {
    key: "restaurant_manager",
    name: "Restaurant Manager",
    description: "Manages restaurant POS, tables, menu, recipes, kitchen display, staff shifts, and sales reports.",
    vertical: "restaurant",
    defaultScope: "ASSIGNED_STORES",
    landingSection: "pos",
    permissions: [
      "dashboard.view",
      "restaurant.view", "restaurant.manage",
      "pos.access", "pos.create_sale", "pos.discount", "pos.refund", "pos.open_shift", "pos.close_shift", "pos.print",
      "products.view", "products.create", "products.edit", "products.publish",
      "inventory.view", "inventory.create", "inventory.edit", "inventory.adjust",
      "orders.view", "orders.create", "orders.process", "orders.cancel",
      "customers.view",
      "logistics.view", "logistics.manage",
      "staff.view", "staff.edit",
      "reports.sales", "reports.inventory",
    ],
  },
  {
    key: "waiter",
    name: "Waiter",
    description: "Takes table orders, manages assigned tables, and prints bills.",
    vertical: "restaurant",
    defaultScope: "ASSIGNED_STORES",
    landingSection: "tables",
    permissions: [
      "dashboard.view",
      "restaurant.view",
      "pos.access", "pos.create_sale", "pos.print",
      "orders.view", "orders.create",
    ],
  },
  {
    key: "kitchen_staff",
    name: "Kitchen Staff",
    description: "Operates Kitchen Display System (KDS) and updates food preparation status.",
    vertical: "restaurant",
    defaultScope: "ASSIGNED_STORES",
    landingSection: "kds",
    permissions: [
      "dashboard.view",
      // Not restaurant.manage: the kitchen works tickets, it does not change menus, tables or recipes.
      "restaurant.view",
      "orders.view", "orders.process",
    ],
  },
  {
    key: "property_manager",
    name: "Property Manager",
    description: "Manages properties, units, leases, tenant inquiries, showings, and maintenance requests.",
    vertical: "property",
    defaultScope: "ASSIGNED_LOCATIONS",
    landingSection: "properties",
    permissions: [
      "dashboard.view",
      "property.view", "property.manage",
      "customers.view", "customers.create", "customers.edit",
      "finance.view",
      "reports.sales",
    ],
  },
  {
    key: "real_estate_agent",
    name: "Real Estate Agent",
    description: "Follows up assigned inquiries, viewings and offers. Sees listings, not finances.",
    vertical: "property",
    defaultScope: "OWN_RECORDS",
    landingSection: "properties-inquiries",
    permissions: [
      "dashboard.view",
      "property.view",
      "customers.view", "customers.create", "customers.edit",
    ],
  },
  {
    key: "vehicle_sales_manager",
    name: "Vehicle Sales Manager",
    description: "Runs vehicle stock, enquiries, test drives, deals and payments, and assigns them to the team.",
    vertical: "automotive",
    defaultScope: "COMPANY",
    landingSection: "inquiries",
    permissions: [
      "dashboard.view",
      "products.view", "products.create", "products.edit", "products.publish",
      "inventory.view",
      "customers.view", "customers.create", "customers.edit",
      "orders.view", "orders.create", "orders.process",
      "services.view",
      "finance.view",
      "reports.sales",
      "staff.view",
    ],
  },
  {
    key: "vehicle_sales_representative",
    name: "Vehicle Sales Representative",
    description: "Follows up the enquiries, test drives and deals assigned to them. Sees stock, not costs or profit.",
    vertical: "automotive",
    defaultScope: "OWN_RECORDS",
    landingSection: "inquiries",
    permissions: [
      "dashboard.view",
      "products.view",
      "customers.view", "customers.create", "customers.edit",
      "orders.view", "orders.create", "orders.process",
    ],
  },
  {
    key: "test_drive_coordinator",
    name: "Test Drive Coordinator",
    description: "Confirms, assigns and records every test drive. No deals, payments or stock changes.",
    vertical: "automotive",
    defaultScope: "COMPANY",
    landingSection: "showings",
    permissions: ["dashboard.view", "products.view", "customers.view", "customers.edit"],
  },
  {
    key: "vehicle_stock_officer",
    name: "Vehicle Stock Officer",
    description: "Adds and edits vehicles, records inspections and puts them on sale. Does not see customers or profit.",
    vertical: "automotive",
    defaultScope: "COMPANY",
    landingSection: "vehicles",
    permissions: ["dashboard.view", "products.view", "products.create", "products.edit", "products.publish", "inventory.view", "cms.view"],
  },
  {
    key: "gym_manager",
    name: "Gym Manager",
    description: "Runs plans, classes, trainers, members, and bookings, and sees attendance and sales reports.",
    vertical: "fitness",
    defaultScope: "ASSIGNED_LOCATIONS",
    landingSection: "fitness-dashboard",
    permissions: [
      "dashboard.view", "services.view", "services.manage",
      "customers.view", "customers.create", "customers.edit",
      "staff.view", "staff.create", "staff.edit", "reports.sales", "cms.view",
    ],
  },
  {
    key: "gym_front_desk",
    name: "Gym Front Desk",
    description: "Registers members, sells memberships, checks people in, books classes, and takes payments. Cannot change plans, classes, or prices.",
    vertical: "fitness",
    defaultScope: "ASSIGNED_LOCATIONS",
    landingSection: "fitness-check-in",
    permissions: ["dashboard.view", "fitness.desk", "customers.view", "customers.create", "customers.edit", "pos.access", "pos.create_sale", "pos.print"],
  },
  {
    key: "gym_trainer",
    name: "Gym Trainer",
    description: "Sees the classes and sessions they lead, records attendance, and keeps assessments and training plans for their own members.",
    vertical: "fitness",
    defaultScope: "OWN_RECORDS",
    landingSection: "fitness-trainer-portal",
    permissions: ["dashboard.view", "fitness.coach"],
  },
];

/** Job titles of people added on a gym's Trainers page. Accounts from before 2026-12-24 have the shorter one. */
export const GYM_TRAINER_TITLE = "Gym Trainer";
const GYM_TRAINER_TITLES = [GYM_TRAINER_TITLE.toUpperCase(), "TRAINER"];
/** Job title given to agents added on the Real Estate Agents page. */
export const REAL_ESTATE_AGENT_TITLE = "Real Estate Agent";
/** Job title given to agents added on a dealership's Agents page. */
export const VEHICLE_SALES_TITLE = "Vehicle Sales Representative";

export const ROLE_TEMPLATE_MAP = new Map<string, RoleTemplate>(
  ROLE_TEMPLATES.map((t) => [t.key, t]),
);

/**
 * Backward-compatible fallback permissions for existing staff accounts that do
 * not yet have a `StaffProfile.roleId` assigned. Never grants owner-level finance,
 * payroll, role management, or company settings by default.
 */
export function getFallbackPermissionsForLegacyStaff(opts: {
  userRole?: string | null;
  posRole?: string | null;
  posPermissions?: string[] | null;
  jobTitle?: string | null;
}): PermissionId[] {
  const role = String(opts.userRole || "").toUpperCase();
  const posRole = String(opts.posRole || "").toUpperCase();
  const title = String(opts.jobTitle || "").toUpperCase();

  const out = new Set<PermissionId>(["dashboard.view"]);

  // Editorial accounts and doctors first: every staff profile has a POS role by default, which would make them cashiers.
  if (role === "EDITOR" || role === "WRITER" || role === "SOCIAL_MANAGER" || role === "EDITORIAL_MANAGER") {
    ROLE_TEMPLATE_MAP.get("marketing_officer")?.permissions.forEach((p) => out.add(p));
  } else if (role === "DOCTOR") {
    ROLE_TEMPLATE_MAP.get("healthcare_professional")?.permissions.forEach((p) => out.add(p));
  } else if (role === "CONTRIBUTOR" || role === "MODERATOR" || role === "ANALYST") {
    // Enough to open the Blogs page. lib/blog/permissions.ts decides what each may do there.
    out.add("cms.view");
  } else if (title === REAL_ESTATE_AGENT_TITLE.toUpperCase()) {
    // Before the POS role: every staff profile is a cashier by default.
    ROLE_TEMPLATE_MAP.get("real_estate_agent")?.permissions.forEach((p) => out.add(p));
  } else if (title === VEHICLE_SALES_TITLE.toUpperCase()) {
    ROLE_TEMPLATE_MAP.get("vehicle_sales_representative")?.permissions.forEach((p) => out.add(p));
  } else if (role === "EDUCATOR" && GYM_TRAINER_TITLES.includes(title)) {
    // Every staff profile is a cashier by default, and an educator would otherwise get school access.
    ROLE_TEMPLATE_MAP.get("gym_trainer")?.permissions.forEach((p) => out.add(p));
  } else if (posRole === "MANAGER" || role === "MANAGER" || title.includes("MANAGER")) {
    ROLE_TEMPLATE_MAP.get("store_manager")?.permissions.forEach((p) => out.add(p));
  } else if (posRole === "CASHIER" || role === "CASHIER" || title.includes("CASHIER")) {
    ROLE_TEMPLATE_MAP.get("cashier")?.permissions.forEach((p) => out.add(p));
  } else if (posRole === "WAITER" || posRole === "BARTENDER" || title.includes("WAITER")) {
    ROLE_TEMPLATE_MAP.get("waiter")?.permissions.forEach((p) => out.add(p));
  } else if (title.includes("KITCHEN") || title.includes("CHEF")) {
    ROLE_TEMPLATE_MAP.get("kitchen_staff")?.permissions.forEach((p) => out.add(p));
  } else if (title.includes("INVENTORY") || title.includes("STOCK") || title.includes("WAREHOUSE")) {
    ROLE_TEMPLATE_MAP.get("inventory_manager")?.permissions.forEach((p) => out.add(p));
  } else if (title.includes("ACCOUNTANT") || role === "FINANCE" || role === "FINANCE_OFFICER") {
    ROLE_TEMPLATE_MAP.get("accountant")?.permissions.forEach((p) => out.add(p));
  } else if (role === "RIDER" || role === "STORE_DRIVER" || title.includes("DRIVER") || title.includes("RIDER")) {
    ROLE_TEMPLATE_MAP.get("delivery_rider")?.permissions.forEach((p) => out.add(p));
  } else if (role === "EDUCATOR" || role === "TEACHER") {
    ROLE_TEMPLATE_MAP.get("teacher")?.permissions.forEach((p) => out.add(p));
  } else if (role === "HEADTEACHER" || role === "PRINCIPAL") {
    ROLE_TEMPLATE_MAP.get("school_administrator")?.permissions.forEach((p) => out.add(p));
  } else if (role === "AGENT" || title.includes("SALES")) {
    ROLE_TEMPLATE_MAP.get("sales_representative")?.permissions.forEach((p) => out.add(p));
  } else if (role === "SERVICE_PROVIDER" || title.includes("TECHNICIAN")) {
    ROLE_TEMPLATE_MAP.get("service_technician")?.permissions.forEach((p) => out.add(p));
  } else {
    // Least-privilege baseline for generic STAFF / STAFF_MEMBER
    out.add("products.view");
    out.add("orders.view");
  }

  for (const p of mapPosPermissionsToCanonical(opts.posPermissions)) {
    out.add(p);
  }

  return Array.from(out);
}
