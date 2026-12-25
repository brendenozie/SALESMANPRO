import { PermissionId } from "./permissions";
import { StaffAccessScopeValue } from "./roleTemplates";

export type RoleExperienceCategory =
  | "ADMIN"
  | "PROFESSIONAL"
  | "OPERATIONAL"
  | "CUSTOMER_PORTAL";

export type DashboardExperienceType =
  | "ADMIN_DASHBOARD"
  | "PRINCIPAL_DASHBOARD"
  | "TEACHER_WORKSPACE"
  | "STUDENT_PORTAL"
  | "PARENT_PORTAL"
  | "PLAYGROUP_HUB"
  | "SCHOOL_STAFF_WORKSPACE"
  | "ONLINE_INSTRUCTOR_WORKSPACE"
  | "ONLINE_LEARNER_PORTAL"
  | "POS_TERMINAL"
  | "INVENTORY_WORKSPACE"
  | "CLINICAL_WORKSPACE"
  | "PATIENT_PORTAL"
  | "AGENT_WORKSPACE"
  | "LANDLORD_PORTAL"
  | "TENANT_PORTAL"
  | "TRAINER_WORKSPACE"
  | "MEMBER_PORTAL"
  | "EDITORIAL_WORKSPACE"
  | "KITCHEN_DISPLAY"
  | "DELIVERY_WORKSPACE"
  | "GARAGE_WORKSPACE"
  | "STAFF_OPERATIONAL_WORKSPACE"
  | "CUSTOMER_ACCOUNT";

export interface VerticalRoleSpec {
  roleKey: string;
  label: string;
  category: RoleExperienceCategory;
  experience: DashboardExperienceType;
  landingSubpath: string;
  defaultScope: StaffAccessScopeValue;
  permissions: PermissionId[];
  sensitiveDataAccess?: boolean;
}

export interface VerticalRegistryEntry {
  verticalKey: string;
  label: string;
  roles: VerticalRoleSpec[];
}

const FULL_ADMIN_PERMS: PermissionId[] = [
  "dashboard.view",
  "staff.view",
  "staff.create",
  "staff.edit",
  "staff.assign_roles",
  "roles.view",
  "roles.manage",
  "finance.view",
  "finance.transactions",
  "finance.reports",
  "reports.sales",
  "reports.finance",
  "reports.staff",
  "settings.store",
  "settings.company",
];

export const VERTICAL_ROLE_REGISTRY: Record<string, VerticalRegistryEntry> = {
  ecommerce: {
    verticalKey: "ecommerce",
    label: "Ecommerce & Retail",
    roles: [
      { roleKey: "owner", label: "Owner / Administrator", category: "ADMIN", experience: "ADMIN_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", permissions: [...FULL_ADMIN_PERMS, "products.view", "products.create", "products.edit", "products.publish", "inventory.view", "inventory.adjust", "orders.view", "orders.process", "pos.access", "pos.create_sale"] },
      { roleKey: "store_manager", label: "Store Manager", category: "OPERATIONAL", experience: "STAFF_OPERATIONAL_WORKSPACE", landingSubpath: "", defaultScope: "ASSIGNED_STORES", permissions: ["dashboard.view", "pos.access", "pos.create_sale", "pos.discount", "pos.refund", "products.view", "products.edit", "inventory.view", "inventory.adjust", "orders.view", "orders.process", "customers.view", "reports.sales", "staff.view"] },
      { roleKey: "sales_representative", label: "Sales Representative", category: "OPERATIONAL", experience: "STAFF_OPERATIONAL_WORKSPACE", landingSubpath: "/orders", defaultScope: "ASSIGNED_STORES", permissions: ["dashboard.view", "products.view", "orders.view", "orders.create", "orders.process", "customers.view", "customers.create", "reports.sales"] },
      { roleKey: "cashier", label: "Cashier / POS Operator", category: "OPERATIONAL", experience: "POS_TERMINAL", landingSubpath: "/storepos", defaultScope: "ASSIGNED_STORES", permissions: ["dashboard.view", "pos.access", "pos.create_sale", "pos.open_shift", "pos.close_shift", "pos.print", "products.view", "orders.create"] },
      { roleKey: "inventory_manager", label: "Inventory Manager", category: "OPERATIONAL", experience: "INVENTORY_WORKSPACE", landingSubpath: "/inventory", defaultScope: "ASSIGNED_STORES", permissions: ["dashboard.view", "products.view", "products.create", "products.edit", "inventory.view", "inventory.create", "inventory.edit", "inventory.adjust", "inventory.transfer", "reports.inventory"] },
      { roleKey: "warehouse_officer", label: "Warehouse Staff", category: "OPERATIONAL", experience: "INVENTORY_WORKSPACE", landingSubpath: "/inventory", defaultScope: "ASSIGNED_LOCATIONS", permissions: ["dashboard.view", "inventory.view", "inventory.transfer", "orders.view", "orders.process"] },
      { roleKey: "procurement_officer", label: "Procurement Officer", category: "OPERATIONAL", experience: "INVENTORY_WORKSPACE", landingSubpath: "/inventory", defaultScope: "ASSIGNED_STORES", permissions: ["dashboard.view", "inventory.view", "inventory.create", "inventory.edit", "products.view"] },
      { roleKey: "delivery_rider", label: "Delivery Staff", category: "OPERATIONAL", experience: "DELIVERY_WORKSPACE", landingSubpath: "/store-transport-routes", defaultScope: "OWN_RECORDS", permissions: ["dashboard.view", "logistics.view", "orders.view"] },
      { roleKey: "customer", label: "Customer / Shopper", category: "CUSTOMER_PORTAL", experience: "CUSTOMER_ACCOUNT", landingSubpath: "/clients", defaultScope: "OWN_RECORDS", permissions: [] },
    ],
  },

  "school-management": {
    verticalKey: "school-management",
    label: "Education & Schools",
    roles: [
      { roleKey: "school_administrator", label: "School Administrator", category: "ADMIN", experience: "PRINCIPAL_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", permissions: [...FULL_ADMIN_PERMS, "school.view", "school.manage", "cms.view", "cms.publish"] },
      { roleKey: "principal", label: "Principal", category: "ADMIN", experience: "PRINCIPAL_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", permissions: [...FULL_ADMIN_PERMS, "school.view", "school.manage"] },
      { roleKey: "headteacher", label: "Headteacher", category: "ADMIN", experience: "PRINCIPAL_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", permissions: ["dashboard.view", "school.view", "school.manage", "staff.view", "reports.staff", "cms.view", "customers.view"] },
      { roleKey: "teacher", label: "Teacher", category: "PROFESSIONAL", experience: "TEACHER_WORKSPACE", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: ["dashboard.view", "school.view", "cms.view"] },
      { roleKey: "bursar", label: "Bursar", category: "OPERATIONAL", experience: "SCHOOL_STAFF_WORKSPACE", landingSubpath: "/fee", defaultScope: "COMPANY", sensitiveDataAccess: true, permissions: ["dashboard.view", "finance.view", "finance.transactions", "finance.reports", "reports.finance"] },
      { roleKey: "accountant", label: "Accountant", category: "OPERATIONAL", experience: "SCHOOL_STAFF_WORKSPACE", landingSubpath: "/fee", defaultScope: "COMPANY", sensitiveDataAccess: true, permissions: ["dashboard.view", "finance.view", "finance.transactions", "finance.reports", "reports.finance", "finance.export"] },
      { roleKey: "librarian", label: "Librarian", category: "OPERATIONAL", experience: "SCHOOL_STAFF_WORKSPACE", landingSubpath: "/library-books", defaultScope: "COMPANY", permissions: ["dashboard.view", "inventory.view", "inventory.edit"] },
      { roleKey: "secretary", label: "Secretary", category: "OPERATIONAL", experience: "SCHOOL_STAFF_WORKSPACE", landingSubpath: "/students", defaultScope: "COMPANY", permissions: ["dashboard.view", "school.view", "customers.view", "cms.view"] },
      { roleKey: "transport_staff", label: "Transport Staff", category: "OPERATIONAL", experience: "DELIVERY_WORKSPACE", landingSubpath: "/school-driver-routes", defaultScope: "OWN_RECORDS", permissions: ["dashboard.view", "logistics.view"] },
      { roleKey: "student", label: "Student", category: "CUSTOMER_PORTAL", experience: "STUDENT_PORTAL", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: [] },
      { roleKey: "junior", label: "Early Years Pupil", category: "CUSTOMER_PORTAL", experience: "PLAYGROUP_HUB", landingSubpath: "/play", defaultScope: "OWN_RECORDS", permissions: [] },
      { roleKey: "parent", label: "Parent / Guardian", category: "CUSTOMER_PORTAL", experience: "PARENT_PORTAL", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: [] },
    ],
  },

  "online-courses": {
    verticalKey: "online-courses",
    label: "Online Courses & Academy",
    roles: [
      { roleKey: "owner", label: "Academy Administrator", category: "ADMIN", experience: "ADMIN_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", permissions: [...FULL_ADMIN_PERMS, "school.view", "school.manage", "cms.view", "cms.publish"] },
      { roleKey: "instructor", label: "Instructor / Tutor", category: "PROFESSIONAL", experience: "ONLINE_INSTRUCTOR_WORKSPACE", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: ["dashboard.view", "school.view", "cms.view"] },
      { roleKey: "learner", label: "Learner", category: "CUSTOMER_PORTAL", experience: "ONLINE_LEARNER_PORTAL", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: [] },
    ],
  },

  "healthcare-clinics": {
    verticalKey: "healthcare-clinics",
    label: "Healthcare & Hospitals",
    roles: [
      { roleKey: "hospital_administrator", label: "Hospital Administrator", category: "ADMIN", experience: "ADMIN_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", sensitiveDataAccess: true, permissions: [...FULL_ADMIN_PERMS, "healthcare.view", "healthcare.manage"] },
      { roleKey: "medical_director", label: "Medical Director", category: "PROFESSIONAL", experience: "CLINICAL_WORKSPACE", landingSubpath: "", defaultScope: "COMPANY", sensitiveDataAccess: true, permissions: ["dashboard.view", "healthcare.view", "healthcare.manage", "staff.view"] },
      { roleKey: "doctor", label: "Doctor", category: "PROFESSIONAL", experience: "CLINICAL_WORKSPACE", landingSubpath: "", defaultScope: "ASSIGNED_BRANCHES", sensitiveDataAccess: true, permissions: ["dashboard.view", "healthcare.view", "healthcare.manage", "customers.view"] },
      { roleKey: "nurse", label: "Nurse", category: "PROFESSIONAL", experience: "CLINICAL_WORKSPACE", landingSubpath: "/health-queue", defaultScope: "ASSIGNED_BRANCHES", sensitiveDataAccess: true, permissions: ["dashboard.view", "healthcare.view", "healthcare.triage", "customers.view"] },
      { roleKey: "receptionist", label: "Clinic Receptionist", category: "OPERATIONAL", experience: "STAFF_OPERATIONAL_WORKSPACE", landingSubpath: "/health-appointments", defaultScope: "ASSIGNED_BRANCHES", permissions: ["dashboard.view", "healthcare.view", "customers.view", "customers.create", "pos.access", "pos.create_sale"] },
      { roleKey: "pharmacist", label: "Pharmacist", category: "PROFESSIONAL", experience: "CLINICAL_WORKSPACE", landingSubpath: "/health-prescriptions", defaultScope: "ASSIGNED_BRANCHES", sensitiveDataAccess: true, permissions: ["dashboard.view", "healthcare.view", "healthcare.pharmacy", "inventory.view", "inventory.adjust"] },
      { roleKey: "lab_technician", label: "Laboratory Technician", category: "PROFESSIONAL", experience: "CLINICAL_WORKSPACE", landingSubpath: "/health-lab", defaultScope: "ASSIGNED_BRANCHES", sensitiveDataAccess: true, permissions: ["dashboard.view", "healthcare.view", "healthcare.lab"] },
      { roleKey: "accountant", label: "Hospital Accountant", category: "OPERATIONAL", experience: "STAFF_OPERATIONAL_WORKSPACE", landingSubpath: "/health-billing", defaultScope: "COMPANY", sensitiveDataAccess: true, permissions: ["dashboard.view", "finance.view", "finance.transactions", "finance.reports"] },
      { roleKey: "patient", label: "Patient", category: "CUSTOMER_PORTAL", experience: "PATIENT_PORTAL", landingSubpath: "/patient", defaultScope: "OWN_RECORDS", permissions: [] },
    ],
  },

  "real-estate": {
    verticalKey: "real-estate",
    label: "Real Estate",
    roles: [
      { roleKey: "agency_administrator", label: "Agency Administrator", category: "ADMIN", experience: "ADMIN_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", permissions: [...FULL_ADMIN_PERMS, "property.view", "property.manage", "customers.view"] },
      { roleKey: "branch_manager", label: "Branch Manager", category: "OPERATIONAL", experience: "STAFF_OPERATIONAL_WORKSPACE", landingSubpath: "", defaultScope: "ASSIGNED_BRANCHES", permissions: ["dashboard.view", "property.view", "property.manage", "customers.view", "staff.view"] },
      { roleKey: "property_agent", label: "Property / Sales Agent", category: "PROFESSIONAL", experience: "AGENT_WORKSPACE", landingSubpath: "/properties", defaultScope: "OWN_RECORDS", permissions: ["dashboard.view", "property.view", "customers.view", "customers.create"] },
      { roleKey: "listing_manager", label: "Listing Manager", category: "OPERATIONAL", experience: "STAFF_OPERATIONAL_WORKSPACE", landingSubpath: "/properties", defaultScope: "ASSIGNED_BRANCHES", permissions: ["dashboard.view", "property.view", "property.manage", "cms.publish"] },
      { roleKey: "valuation_officer", label: "Valuation Officer", category: "PROFESSIONAL", experience: "AGENT_WORKSPACE", landingSubpath: "/properties", defaultScope: "ASSIGNED_BRANCHES", permissions: ["dashboard.view", "property.view"] },
      { roleKey: "landlord", label: "Property Owner / Landlord", category: "CUSTOMER_PORTAL", experience: "LANDLORD_PORTAL", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: [] },
      { roleKey: "buyer_tenant", label: "Buyer / Tenant", category: "CUSTOMER_PORTAL", experience: "TENANT_PORTAL", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: [] },
    ],
  },

  "property-management": {
    verticalKey: "property-management",
    label: "Property Management",
    roles: [
      { roleKey: "property_administrator", label: "Property Administrator", category: "ADMIN", experience: "ADMIN_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", permissions: [...FULL_ADMIN_PERMS, "property.view", "property.manage"] },
      { roleKey: "property_manager", label: "Property / Estate Manager", category: "OPERATIONAL", experience: "STAFF_OPERATIONAL_WORKSPACE", landingSubpath: "/property-blocks", defaultScope: "ASSIGNED_LOCATIONS", permissions: ["dashboard.view", "property.view", "property.manage", "finance.view", "customers.view"] },
      { roleKey: "maintenance_technician", label: "Maintenance Technician / Caretaker", category: "OPERATIONAL", experience: "STAFF_OPERATIONAL_WORKSPACE", landingSubpath: "/property-maintenance-requests", defaultScope: "ASSIGNED_LOCATIONS", permissions: ["dashboard.view", "property.view", "services.manage"] },
      { roleKey: "finance_officer", label: "Finance Officer", category: "OPERATIONAL", experience: "STAFF_OPERATIONAL_WORKSPACE", landingSubpath: "/property-fee-management", defaultScope: "COMPANY", sensitiveDataAccess: true, permissions: ["dashboard.view", "finance.view", "finance.transactions", "finance.reports"] },
      { roleKey: "landlord", label: "Landlord", category: "CUSTOMER_PORTAL", experience: "LANDLORD_PORTAL", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: [] },
      { roleKey: "tenant", label: "Tenant", category: "CUSTOMER_PORTAL", experience: "TENANT_PORTAL", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: [] },
    ],
  },

  "fitness-wellness": {
    verticalKey: "fitness-wellness",
    label: "Gym & Fitness",
    roles: [
      { roleKey: "gym_owner", label: "Gym Owner", category: "ADMIN", experience: "ADMIN_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", permissions: [...FULL_ADMIN_PERMS, "services.view", "services.manage"] },
      { roleKey: "gym_manager", label: "Gym Manager", category: "OPERATIONAL", experience: "STAFF_OPERATIONAL_WORKSPACE", landingSubpath: "/fitness-dashboard", defaultScope: "ASSIGNED_LOCATIONS", permissions: ["dashboard.view", "services.view", "services.manage", "customers.view", "customers.create", "customers.edit", "staff.view", "reports.sales"] },
      { roleKey: "personal_trainer", label: "Personal Trainer / Instructor", category: "PROFESSIONAL", experience: "TRAINER_WORKSPACE", landingSubpath: "/fitness-trainer-portal", defaultScope: "OWN_RECORDS", permissions: ["dashboard.view", "fitness.coach"] },
      { roleKey: "receptionist", label: "Receptionist / Membership Officer", category: "OPERATIONAL", experience: "STAFF_OPERATIONAL_WORKSPACE", landingSubpath: "/fitness-check-in", defaultScope: "ASSIGNED_LOCATIONS", permissions: ["dashboard.view", "fitness.desk", "customers.view", "customers.create", "pos.access", "pos.create_sale"] },
      { roleKey: "member", label: "Member", category: "CUSTOMER_PORTAL", experience: "MEMBER_PORTAL", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: [] },
    ],
  },

  "blog-content": {
    verticalKey: "blog-content",
    label: "Blog & Content",
    roles: [
      { roleKey: "publisher", label: "Publisher", category: "ADMIN", experience: "ADMIN_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", permissions: [...FULL_ADMIN_PERMS, "cms.view", "cms.publish", "marketing.view", "marketing.manage"] },
      { roleKey: "editor_in_chief", label: "Editor-in-Chief / Managing Editor", category: "PROFESSIONAL", experience: "EDITORIAL_WORKSPACE", landingSubpath: "/blogs", defaultScope: "COMPANY", permissions: ["dashboard.view", "cms.view", "cms.publish", "marketing.view"] },
      { roleKey: "author", label: "Author / Contributor", category: "PROFESSIONAL", experience: "EDITORIAL_WORKSPACE", landingSubpath: "/blogs", defaultScope: "OWN_RECORDS", permissions: ["dashboard.view", "cms.view"] },
      { roleKey: "seo_manager", label: "SEO Manager", category: "OPERATIONAL", experience: "EDITORIAL_WORKSPACE", landingSubpath: "/search-analytics", defaultScope: "COMPANY", permissions: ["dashboard.view", "cms.view", "marketing.view", "reports.sales"] },
      { roleKey: "subscriber", label: "Subscriber / Reader", category: "CUSTOMER_PORTAL", experience: "CUSTOMER_ACCOUNT", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: [] },
    ],
  },

  "restaurant-food-delivery": {
    verticalKey: "restaurant-food-delivery",
    label: "Restaurant & Food Delivery",
    roles: [
      { roleKey: "restaurant_owner", label: "Restaurant Owner", category: "ADMIN", experience: "ADMIN_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", permissions: [...FULL_ADMIN_PERMS, "restaurant.view", "restaurant.manage", "pos.access"] },
      { roleKey: "restaurant_manager", label: "Restaurant Manager", category: "OPERATIONAL", experience: "STAFF_OPERATIONAL_WORKSPACE", landingSubpath: "", defaultScope: "ASSIGNED_STORES", permissions: ["dashboard.view", "restaurant.view", "restaurant.manage", "pos.access", "pos.create_sale", "pos.discount", "products.view", "products.create", "products.edit", "inventory.view", "inventory.adjust", "orders.view", "orders.create", "orders.process", "orders.cancel", "logistics.view", "logistics.manage", "staff.view"] },
      { roleKey: "chef", label: "Chef / Kitchen Staff", category: "OPERATIONAL", experience: "KITCHEN_DISPLAY", landingSubpath: "/pos/kds", defaultScope: "ASSIGNED_STORES", permissions: ["dashboard.view", "restaurant.view", "orders.view", "orders.process"] },
      { roleKey: "waiter", label: "Waiter", category: "OPERATIONAL", experience: "POS_TERMINAL", landingSubpath: "/pos", defaultScope: "ASSIGNED_STORES", permissions: ["dashboard.view", "restaurant.view", "pos.access", "pos.create_sale", "orders.create"] },
      { roleKey: "cashier", label: "Cashier", category: "OPERATIONAL", experience: "POS_TERMINAL", landingSubpath: "/pos", defaultScope: "ASSIGNED_STORES", permissions: ["dashboard.view", "pos.access", "pos.create_sale", "pos.open_shift", "pos.close_shift", "pos.print"] },
      { roleKey: "delivery_rider", label: "Delivery Rider", category: "OPERATIONAL", experience: "DELIVERY_WORKSPACE", landingSubpath: "/orders", defaultScope: "OWN_RECORDS", permissions: ["dashboard.view", "logistics.view", "orders.view"] },
      { roleKey: "customer", label: "Customer", category: "CUSTOMER_PORTAL", experience: "CUSTOMER_ACCOUNT", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: [] },
    ],
  },

  automotive: {
    verticalKey: "automotive",
    label: "Automotive & Garage",
    roles: [
      { roleKey: "garage_administrator", label: "Garage Administrator", category: "ADMIN", experience: "ADMIN_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", permissions: [...FULL_ADMIN_PERMS, "services.view", "services.manage", "inventory.view"] },
      { roleKey: "service_manager", label: "Service Manager / Advisor", category: "OPERATIONAL", experience: "GARAGE_WORKSPACE", landingSubpath: "/job-cards", defaultScope: "ASSIGNED_STORES", permissions: ["dashboard.view", "services.view", "services.manage", "customers.view", "inventory.view"] },
      { roleKey: "mechanic", label: "Mechanic / Technician", category: "PROFESSIONAL", experience: "GARAGE_WORKSPACE", landingSubpath: "/job-cards", defaultScope: "OWN_RECORDS", permissions: ["dashboard.view", "services.view", "services.manage"] },
      { roleKey: "parts_manager", label: "Parts Manager", category: "OPERATIONAL", experience: "INVENTORY_WORKSPACE", landingSubpath: "/inventory", defaultScope: "ASSIGNED_STORES", permissions: ["dashboard.view", "inventory.view", "inventory.create", "inventory.edit", "inventory.adjust"] },
      { roleKey: "vehicle_owner", label: "Vehicle Owner", category: "CUSTOMER_PORTAL", experience: "CUSTOMER_ACCOUNT", landingSubpath: "/clients", defaultScope: "OWN_RECORDS", permissions: [] },
    ],
  },

  logistics: {
    verticalKey: "logistics",
    label: "Delivery & Logistics",
    roles: [
      { roleKey: "logistics_admin", label: "Logistics Administrator", category: "ADMIN", experience: "ADMIN_DASHBOARD", landingSubpath: "", defaultScope: "COMPANY", permissions: [...FULL_ADMIN_PERMS, "logistics.view", "logistics.manage"] },
      { roleKey: "delivery_manager", label: "Dispatch / Fleet Manager", category: "OPERATIONAL", experience: "DELIVERY_WORKSPACE", landingSubpath: "/logistics-routes", defaultScope: "ASSIGNED_LOCATIONS", permissions: ["dashboard.view", "logistics.view", "logistics.manage", "orders.view"] },
      { roleKey: "delivery_rider", label: "Driver / Rider", category: "OPERATIONAL", experience: "DELIVERY_WORKSPACE", landingSubpath: "/store-transport-routes", defaultScope: "OWN_RECORDS", permissions: ["dashboard.view", "logistics.view"] },
      { roleKey: "customer", label: "Shipper / Customer", category: "CUSTOMER_PORTAL", experience: "CUSTOMER_ACCOUNT", landingSubpath: "", defaultScope: "OWN_RECORDS", permissions: [] },
    ],
  },
};

// Alias additional verticals cleanly without duplicating role definitions
const VERTICAL_ALIASES: Record<string, string> = {
  "hybrid-education": "school-management",
  "school-principal": "school-management",
  "training-institute": "online-courses",
  "educational-online-courses": "online-courses",
  "automotive-2": "automotive",
  "automotive-store": "ecommerce",
  "delivery-logistics": "logistics",
  "travel-tourism": "ecommerce",
  "event-ticketing": "ecommerce",
  "booking": "ecommerce",
  "salon-spa": "ecommerce",
  "barbershop": "ecommerce",
  "drycleaning": "ecommerce",
  "finance-legal": "ecommerce",
  "consultant-coach": "online-courses",
  "executive-coach": "online-courses",
  "public-speaking": "online-courses",
  "company-portfolio": "blog-content",
  "media-entertainment": "blog-content",
  "nonprofit-community": "ecommerce",
  "service-provider": "ecommerce",
  "saas": "ecommerce",
};

export function getVerticalRoleRegistryEntry(verticalKey: string): VerticalRegistryEntry {
  const key = VERTICAL_ALIASES[verticalKey] || verticalKey;
  return VERTICAL_ROLE_REGISTRY[key] || VERTICAL_ROLE_REGISTRY.ecommerce;
}

export function findVerticalRoleSpec(
  verticalKey: string,
  roleNameOrKey?: string | null
): VerticalRoleSpec | null {
  if (!roleNameOrKey) return null;
  const entry = getVerticalRoleRegistryEntry(verticalKey);
  const needle = roleNameOrKey.toLowerCase().replace(/[\s-]+/g, "_");
  return (
    entry.roles.find(
      (r) =>
        r.roleKey === needle ||
        r.label.toLowerCase().replace(/[\s/]+/g, "_") === needle ||
        needle.includes(r.roleKey)
    ) || null
  );
}
