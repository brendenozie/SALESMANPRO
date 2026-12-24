/**
 * lib/rbac/permissions.ts
 *
 * Single authoritative registry of canonical granular permissions across SalesmanPro.
 * Separates identity, roles, individual permissions, and data/store scopes.
 */

export interface PermissionDefinition {
  id: PermissionId;
  module: PermissionModuleId;
  action: string;
  label: string;
  description: string;
  sensitive?: boolean;
}

export type PermissionModuleId =
  | "dashboard"
  | "pos"
  | "products"
  | "inventory"
  | "orders"
  | "customers"
  | "finance"
  | "payroll"
  | "reports"
  | "staff"
  | "roles"
  | "settings"
  | "marketing"
  | "cms"
  | "services"
  | "restaurant"
  | "school"
  | "healthcare"
  | "fitness"
  | "property"
  | "logistics";

export const PERMISSION_DEFINITIONS = [
  // Dashboard
  { id: "dashboard.view", module: "dashboard", action: "view", label: "View Dashboard", description: "Access the operational dashboard overview" },

  // POS & Shifts
  { id: "pos.access", module: "pos", action: "access", label: "Access POS", description: "Open and operate the Point of Sale terminal" },
  { id: "pos.create_sale", module: "pos", action: "create", label: "Create POS Sales", description: "Ring up sales and issue receipts" },
  { id: "pos.discount", module: "pos", action: "discount", label: "Apply Discounts", description: "Apply manual discounts at checkout", sensitive: true },
  { id: "pos.refund", module: "pos", action: "refund", label: "Process POS Refunds", description: "Issue refunds or voids on POS sales", sensitive: true },
  { id: "pos.open_shift", module: "pos", action: "open_shift", label: "Open POS Shift", description: "Start a cash register shift" },
  { id: "pos.close_shift", module: "pos", action: "close_shift", label: "Close POS Shift", description: "Close and reconcile a cash register shift" },
  { id: "pos.print", module: "pos", action: "print", label: "Print Receipts", description: "Print receipts and kitchen/order tickets" },

  // Products & Catalog
  { id: "products.view", module: "products", action: "view", label: "View Products", description: "View product catalog and listings" },
  { id: "products.create", module: "products", action: "create", label: "Create Products", description: "Add new products and listings" },
  { id: "products.edit", module: "products", action: "edit", label: "Edit Products", description: "Update product details and prices" },
  { id: "products.delete", module: "products", action: "delete", label: "Delete Products", description: "Remove products from catalog", sensitive: true },
  { id: "products.publish", module: "products", action: "publish", label: "Publish Listings", description: "Publish or unpublish products to storefronts" },

  // Inventory & Warehouse
  { id: "inventory.view", module: "inventory", action: "view", label: "View Inventory", description: "View stock levels and inventory items" },
  { id: "inventory.create", module: "inventory", action: "create", label: "Create Inventory Items", description: "Add stock items, suppliers, and purchase orders" },
  { id: "inventory.edit", module: "inventory", action: "edit", label: "Edit Inventory", description: "Modify inventory records and assets" },
  { id: "inventory.adjust", module: "inventory", action: "adjust", label: "Adjust Stock", description: "Perform stock count adjustments and audits", sensitive: true },
  { id: "inventory.transfer", module: "inventory", action: "transfer", label: "Transfer Stock", description: "Transfer stock between stores or warehouses" },
  { id: "inventory.delete", module: "inventory", action: "delete", label: "Delete Inventory", description: "Delete inventory records", sensitive: true },

  // Orders & Fulfilment
  { id: "orders.view", module: "orders", action: "view", label: "View Orders", description: "View customer and store orders" },
  { id: "orders.create", module: "orders", action: "create", label: "Create Orders", description: "Create manual orders and quotations" },
  { id: "orders.process", module: "orders", action: "process", label: "Process Orders", description: "Confirm, pack, and update order fulfilment status" },
  { id: "orders.cancel", module: "orders", action: "cancel", label: "Cancel Orders", description: "Cancel customer orders", sensitive: true },
  { id: "orders.refund", module: "orders", action: "refund", label: "Refund Orders", description: "Approve and issue order refunds", sensitive: true },
  { id: "orders.export", module: "orders", action: "export", label: "Export Orders", description: "Export order lists and reports" },

  // Customers & CRM
  { id: "customers.view", module: "customers", action: "view", label: "View Customers", description: "View customer profiles, leads, and inquiries" },
  { id: "customers.create", module: "customers", action: "create", label: "Create Customers", description: "Add new customers and leads" },
  { id: "customers.edit", module: "customers", action: "edit", label: "Edit Customers", description: "Edit customer profiles and credit accounts" },
  { id: "customers.delete", module: "customers", action: "delete", label: "Delete Customers", description: "Delete customer records", sensitive: true },
  { id: "customers.export", module: "customers", action: "export", label: "Export Customers", description: "Export customer lists", sensitive: true },

  // Finance & Accounting
  { id: "finance.view", module: "finance", action: "view", label: "View Finance", description: "View financial dashboards and invoices", sensitive: true },
  { id: "finance.transactions", module: "finance", action: "transactions", label: "Manage Transactions", description: "Record and reconcile payments and invoices", sensitive: true },
  { id: "finance.reports", module: "finance", action: "reports", label: "Financial Reports", description: "View P&L, revenue, and tax/eTIMS reports", sensitive: true },
  { id: "finance.approve", module: "finance", action: "approve", label: "Approve Payouts", description: "Approve withdrawals, expenses, and settlements", sensitive: true },
  { id: "finance.export", module: "finance", action: "export", label: "Export Financial Data", description: "Export financial statements and ledgers", sensitive: true },

  // Payroll
  { id: "payroll.view", module: "payroll", action: "view", label: "View Payroll", description: "View staff salaries and payroll records", sensitive: true },
  { id: "payroll.manage", module: "payroll", action: "manage", label: "Manage Payroll", description: "Generate, edit, and approve staff payroll", sensitive: true },

  // Reports & Analytics
  { id: "reports.sales", module: "reports", action: "sales", label: "Sales Reports", description: "View sales analytics and revenue charts" },
  { id: "reports.inventory", module: "reports", action: "inventory", label: "Inventory Reports", description: "View stock valuation and movement reports" },
  { id: "reports.finance", module: "reports", action: "finance", label: "Finance Reports", description: "View financial analytics", sensitive: true },
  { id: "reports.staff", module: "reports", action: "staff", label: "Staff Reports", description: "View staff performance and attendance reports" },
  { id: "reports.export", module: "reports", action: "export", label: "Export Reports", description: "Download CSV/PDF analytical exports" },

  // Staff Management
  { id: "staff.view", module: "staff", action: "view", label: "View Staff", description: "View staff directory, schedules, and attendance" },
  { id: "staff.create", module: "staff", action: "create", label: "Create / Invite Staff", description: "Create or invite new staff accounts" },
  { id: "staff.edit", module: "staff", action: "edit", label: "Edit Staff", description: "Edit employee details, schedules, and store assignments" },
  { id: "staff.delete", module: "staff", action: "delete", label: "Deactivate / Delete Staff", description: "Suspend, deactivate, or delete staff accounts", sensitive: true },
  { id: "staff.assign_roles", module: "staff", action: "assign", label: "Assign Staff Roles", description: "Assign roles, individual permissions, and store scopes", sensitive: true },

  // Role Management
  { id: "roles.view", module: "roles", action: "view", label: "View Roles", description: "View custom roles and permission matrices" },
  { id: "roles.manage", module: "roles", action: "manage", label: "Manage Roles", description: "Create, edit, clone, and deactivate roles", sensitive: true },

  // Settings & Store Configuration
  { id: "settings.store", module: "settings", action: "configure", label: "Store Settings", description: "Manage store locations, hardware, and printers" },
  { id: "settings.company", module: "settings", action: "configure", label: "Company Settings", description: "Manage company profile, billing, and integrations", sensitive: true },

  // Marketing & CMS
  { id: "marketing.view", module: "marketing", action: "view", label: "View Marketing", description: "View campaigns, promotions, and social analytics" },
  { id: "marketing.manage", module: "marketing", action: "manage", label: "Manage Marketing", description: "Create and publish campaigns, ads, and promotions" },
  { id: "cms.view", module: "cms", action: "view", label: "View Website & Content", description: "View blogs, media library, and website builder" },
  { id: "cms.publish", module: "cms", action: "publish", label: "Edit & Publish Content", description: "Edit website pages and publish content" },

  // Vertical Modules
  { id: "services.view", module: "services", action: "view", label: "View Bookings & Jobs", description: "View service appointments and job cards" },
  { id: "services.manage", module: "services", action: "manage", label: "Manage Bookings & Jobs", description: "Create, assign, and complete service bookings and job cards" },
  { id: "restaurant.view", module: "restaurant", action: "view", label: "View Restaurant Ops", description: "View menu, tables, reservations, and kitchen display" },
  { id: "restaurant.manage", module: "restaurant", action: "manage", label: "Manage Restaurant Ops", description: "Manage menu, tables, kitchen orders, and recipes" },
  { id: "school.view", module: "school", action: "view", label: "View School Academics", description: "View classes, students, attendance, and grades" },
  { id: "school.manage", module: "school", action: "manage", label: "Manage School Ops", description: "Manage classes, exams, assignments, and school administration" },
  { id: "healthcare.view", module: "healthcare", action: "view", label: "View Clinical Records", description: "View clinic queue, appointments, and patient schedules" },
  { id: "healthcare.manage", module: "healthcare", action: "manage", label: "Manage Clinical Ops", description: "Manage consultations, prescriptions, labs, and clinic billing" },
  { id: "healthcare.triage", module: "healthcare", action: "triage", label: "Record Triage & Vitals", description: "Record patient vitals and triage level, without access to clinical notes" },
  { id: "healthcare.lab", module: "healthcare", action: "lab", label: "Process Lab Orders", description: "View lab orders, update samples, and enter and verify results" },
  { id: "fitness.desk", module: "fitness", action: "desk", label: "Run the Gym Front Desk", description: "Register members, sell memberships, check people in, and book classes and sessions" },
  { id: "fitness.coach", module: "fitness", action: "coach", label: "Coach Classes & Members", description: "Record attendance, assessments, and training plans" },
  { id: "healthcare.pharmacy", module: "healthcare", action: "pharmacy", label: "Dispense Prescriptions", description: "View prescriptions and dispense medication from stock" },
  { id: "property.view", module: "property", action: "view", label: "View Properties", description: "View properties, leases, showings, and maintenance" },
  { id: "property.manage", module: "property", action: "manage", label: "Manage Properties", description: "Manage listings, tenants, leases, and property operations" },
  { id: "logistics.view", module: "logistics", action: "view", label: "View Deliveries & Fleet", description: "View deliveries, routes, vehicles, and dispatches" },
  { id: "logistics.manage", module: "logistics", action: "manage", label: "Manage Deliveries & Fleet", description: "Dispatch riders, manage shipments, and fleet operations" },
] as const;

export type PermissionId = (typeof PERMISSION_DEFINITIONS)[number]["id"];

export const ALL_PERMISSION_IDS: PermissionId[] = PERMISSION_DEFINITIONS.map((p) => p.id);
export const ALL_PERMISSION_SET = new Set<string>(ALL_PERMISSION_IDS);

export const PERMISSION_MODULES: { id: PermissionModuleId; label: string; description: string }[] = [
  { id: "dashboard", label: "Dashboard", description: "Workspace overview and operational summaries" },
  { id: "pos", label: "Point of Sale (POS)", description: "Cash register, shifts, discounts, and refunds" },
  { id: "products", label: "Products & Catalog", description: "Listings, categories, and pricing" },
  { id: "inventory", label: "Inventory & Warehouse", description: "Stock counts, adjustments, transfers, and suppliers" },
  { id: "orders", label: "Orders & Fulfilment", description: "Order processing, cancellations, and refunds" },
  { id: "customers", label: "Customers & CRM", description: "Customer directory, leads, and WhatsApp CRM" },
  { id: "finance", label: "Finance & Accounting", description: "Transactions, reconciliation, eTIMS, and payouts" },
  { id: "payroll", label: "Payroll", description: "Employee salaries and payroll runs" },
  { id: "reports", label: "Reports & Analytics", description: "Sales, inventory, finance, and staff reports" },
  { id: "staff", label: "Staff Management", description: "Directory, onboarding, schedules, and role assignment" },
  { id: "roles", label: "Roles & Permissions", description: "Custom role templates and access policies" },
  { id: "settings", label: "Settings", description: "Store branches, hardware, and company settings" },
  { id: "marketing", label: "Marketing & Promotions", description: "Campaigns, ads, and social distribution" },
  { id: "cms", label: "Website & Content", description: "Website builder, blogs, and media library" },
  { id: "services", label: "Services & Bookings", description: "Appointments, job cards, and events" },
  { id: "restaurant", label: "Restaurant & Hospitality", description: "Menu, tables, reservations, and KDS" },
  { id: "school", label: "School & LMS", description: "Classes, students, teachers, and exams" },
  { id: "fitness", label: "Gym & Fitness", description: "Front desk, classes, and coaching" },
  { id: "healthcare", label: "Healthcare & Clinic", description: "Appointments, patients, lab, and prescriptions" },
  { id: "property", label: "Real Estate & Property", description: "Properties, leases, showings, and maintenance" },
  { id: "logistics", label: "Logistics & Delivery", description: "Deliveries, dispatch, riders, and fleet" },
];

const POS_TO_CANONICAL: Record<string, PermissionId[]> = {
  POS_ACCESS: ["pos.access", "pos.print"],
  POS_OPEN_SESSION: ["pos.open_shift"],
  POS_CLOSE_SESSION: ["pos.close_shift"],
  POS_CREATE_ORDER: ["pos.create_sale", "orders.create"],
  POS_DISCOUNT: ["pos.discount"],
  POS_REFUND: ["pos.refund", "orders.refund"],
  POS_VOID: ["pos.refund", "orders.cancel"],
  POS_SPLIT_BILL: ["pos.create_sale", "restaurant.manage"],
  POS_TRANSFER_TABLE: ["restaurant.manage"],
};

const LEGACY_MODULE_MAP: Record<string, Record<string, PermissionId[]>> = {
  finance: {
    create: ["finance.transactions"],
    view: ["finance.view", "finance.reports"],
    edit: ["finance.transactions", "finance.approve"],
    delete: ["finance.approve"],
  },
  inventory: {
    create: ["inventory.create", "products.create"],
    view: ["inventory.view", "products.view"],
    edit: ["inventory.edit", "inventory.adjust", "inventory.transfer"],
    delete: ["inventory.delete"],
  },
  hostels: {
    create: ["property.manage"],
    view: ["property.view"],
    edit: ["property.manage"],
    delete: ["property.manage"],
  },
  "staff directory": {
    create: ["staff.create"],
    view: ["staff.view"],
    edit: ["staff.edit"],
    delete: ["staff.delete"],
  },
};

export function mapPosPermissionsToCanonical(posPermissions?: string[] | null): PermissionId[] {
  if (!Array.isArray(posPermissions)) return [];
  const out = new Set<PermissionId>();
  for (const perm of posPermissions) {
    const key = String(perm || "").toUpperCase().trim();
    const mapped = POS_TO_CANONICAL[key];
    if (mapped) {
      for (const id of mapped) out.add(id);
    } else if (ALL_PERMISSION_SET.has(perm)) {
      out.add(perm as PermissionId);
    }
  }
  return Array.from(out);
}

export function mapCanonicalToPosPermissions(permissions: string[]): string[] {
  const set = new Set(permissions);
  const out = new Set<string>();
  if (set.has("pos.access")) out.add("POS_ACCESS");
  if (set.has("pos.open_shift")) out.add("POS_OPEN_SESSION");
  if (set.has("pos.close_shift")) out.add("POS_CLOSE_SESSION");
  if (set.has("pos.create_sale")) out.add("POS_CREATE_ORDER");
  if (set.has("pos.discount")) out.add("POS_DISCOUNT");
  if (set.has("pos.refund")) out.add("POS_REFUND");
  if (set.has("restaurant.manage")) {
    out.add("POS_SPLIT_BILL");
    out.add("POS_TRANSFER_TABLE");
  }
  return Array.from(out);
}

/**
 * Safely normalizes Role.permissions (supports canonical string[], POS_* strings,
 * and legacy [{ module, create, view, edit, delete }] matrix objects).
 */
export function normalizePermissions(raw: unknown): PermissionId[] {
  if (!raw) return [];
  const out = new Set<PermissionId>();

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string") {
        const trimmed = item.trim();
        if (ALL_PERMISSION_SET.has(trimmed)) {
          out.add(trimmed as PermissionId);
        } else {
          for (const mapped of mapPosPermissionsToCanonical([trimmed])) {
            out.add(mapped);
          }
        }
      } else if (item && typeof item === "object") {
        // Legacy matrix object: { module: "Finance", create: true, view: "ALL", edit: "OWN", delete: "NONE" }
        const obj = item as Record<string, any>;
        const modKey = String(obj.module || obj.category || "").toLowerCase().trim();
        const modMap = LEGACY_MODULE_MAP[modKey];
        if (modMap) {
          if (obj.create) modMap.create?.forEach((p) => out.add(p));
          if (obj.view && obj.view !== "NONE") modMap.view?.forEach((p) => out.add(p));
          if (obj.edit && obj.edit !== "NONE") modMap.edit?.forEach((p) => out.add(p));
          if (obj.delete && obj.delete !== "NONE") modMap.delete?.forEach((p) => out.add(p));
        }
      }
    }
  }

  return Array.from(out);
}
