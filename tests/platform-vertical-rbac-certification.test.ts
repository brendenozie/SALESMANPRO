import assert from "assert";
import {
  canAccessEducationRoute,
  findVerticalRoleSpec,
  getVerticalRoleRegistryEntry,
  resolveDashboardExperience,
} from "../lib/rbac";

function runVerticalCertification() {
  console.log("=== SALESMANPRO MULTI-VERTICAL RBAC & EXPERIENCE CERTIFICATION ===");

  // 1. Ecommerce & Retail (including Permission vs Entitlement separation)
  const ecomOwner = resolveDashboardExperience({
    slug: "my-shop",
    verticalKey: "ecommerce",
    userRole: "ADMIN",
    isCompanyOwner: true,
    permissions: ["inventory.view", "finance.view"],
    entitlements: ["basic_inventory"], // lacks advanced_forecasting
  });
  assert.strictEqual(ecomOwner.experience, "ADMIN_DASHBOARD");
  assert.strictEqual(ecomOwner.checkAccess("inventory.view"), true);
  assert.strictEqual(ecomOwner.checkAccess("inventory.view", "advanced_forecasting"), false);

  const cashier = resolveDashboardExperience({
    slug: "my-shop",
    verticalKey: "ecommerce",
    userRole: "STAFF",
    roleName: "Cashier",
    isStaff: true,
    permissions: ["pos.access", "pos.create_sale"],
    platform: "WEB",
  });
  assert.strictEqual(cashier.experience, "POS_TERMINAL");
  assert.strictEqual(cashier.destinationPath, "/admin/my-shop/storepos");
  assert.strictEqual(cashier.checkAccess("finance.approve"), false);
  assert.strictEqual(cashier.checkAccess("settings.company"), false);

  const warehouse = resolveDashboardExperience({
    slug: "my-shop",
    verticalKey: "ecommerce",
    userRole: "STAFF",
    roleName: "Warehouse Officer",
    isStaff: true,
    permissions: ["inventory.view", "inventory.transfer"],
  });
  assert.strictEqual(warehouse.experience, "INVENTORY_WORKSPACE");
  assert.strictEqual(warehouse.checkAccess("staff.assign_roles"), false);
  console.log("[PASS] 1. Ecommerce & Retail (Owner, Cashier, Warehouse, Entitlement separation)");

  // 2. Education & Schools vs Online Courses
  const principal = resolveDashboardExperience({
    slug: "mount-moriah",
    verticalKey: "school-management",
    educationModel: "SCHOOL",
    userRole: "PRINCIPAL",
    permissions: ["school.manage", "finance.view"],
  });
  assert.strictEqual(principal.experience, "PRINCIPAL_DASHBOARD");

  const teacher = resolveDashboardExperience({
    slug: "mount-moriah",
    verticalKey: "school-management",
    educationModel: "SCHOOL",
    userRole: "TEACHER",
    permissions: ["school.view"],
  });
  assert.strictEqual(teacher.experience, "TEACHER_WORKSPACE");
  assert.strictEqual(teacher.checkAccess("finance.approve"), false);

  const bursar = resolveDashboardExperience({
    slug: "mount-moriah",
    verticalKey: "school-management",
    educationModel: "SCHOOL",
    userRole: "STAFF",
    roleName: "Bursar",
    isStaff: true,
    permissions: ["finance.view", "finance.transactions"],
  });
  assert.strictEqual(bursar.experience, "SCHOOL_STAFF_WORKSPACE");
  assert.strictEqual(bursar.destinationPath, "/admin/mount-moriah/fee");
  assert.strictEqual(bursar.checkAccess("school.manage"), false);

  const student = resolveDashboardExperience({
    slug: "mount-moriah",
    verticalKey: "school-management",
    educationModel: "SCHOOL",
    userRole: "STUDENT",
    permissions: [],
  });
  assert.strictEqual(student.experience, "STUDENT_PORTAL");
  assert.strictEqual(student.isCustomerPortal, true);

  const parent = resolveDashboardExperience({
    slug: "mount-moriah",
    verticalKey: "school-management",
    educationModel: "SCHOOL",
    userRole: "PARENT",
    permissions: [],
  });
  assert.strictEqual(parent.experience, "PARENT_PORTAL");

  const onlineInstructor = resolveDashboardExperience({
    slug: "apex-academy",
    verticalKey: "online-courses",
    educationModel: "ONLINE_COURSES",
    userRole: "EDUCATOR",
    permissions: ["school.view"],
  });
  assert.strictEqual(onlineInstructor.experience, "ONLINE_INSTRUCTOR_WORKSPACE");
  console.log("[PASS] 2. Education & Schools vs Online Courses");

  // 3. Healthcare & Clinics
  const doctor = resolveDashboardExperience({
    slug: "city-clinic",
    verticalKey: "healthcare-clinics",
    userRole: "DOCTOR",
    permissions: ["healthcare.view", "healthcare.manage"],
  });
  assert.strictEqual(doctor.experience, "CLINICAL_WORKSPACE");

  const patient = resolveDashboardExperience({
    slug: "city-clinic",
    verticalKey: "healthcare-clinics",
    userRole: "PATIENT",
    permissions: [],
  });
  assert.strictEqual(patient.experience, "PATIENT_PORTAL");
  assert.strictEqual(patient.checkAccess("healthcare.manage"), false);
  const receptionistSpec = findVerticalRoleSpec("healthcare-clinics", "clinic_receptionist");
  assert.ok(receptionistSpec && !receptionistSpec.sensitiveDataAccess);
  console.log("[PASS] 3. Healthcare & Clinics (Doctor, Patient, Receptionist sensitivity)");

  // 4. Real Estate & Property Management
  const agent = resolveDashboardExperience({
    slug: "prime-homes",
    verticalKey: "real-estate",
    userRole: "STAFF",
    roleName: "Property Agent",
    isStaff: true,
    permissions: ["property.view", "customers.view"],
  });
  assert.strictEqual(agent.experience, "AGENT_WORKSPACE");

  const tenant = resolveDashboardExperience({
    slug: "prime-estates",
    verticalKey: "property-management",
    userRole: "STAFF",
    roleName: "Tenant",
    isStaff: true,
    permissions: [],
  });
  assert.strictEqual(tenant.experience, "TENANT_PORTAL");
  assert.strictEqual(tenant.checkAccess("property.manage"), false);
  console.log("[PASS] 4. Real Estate & Property Management");

  // 5. Gym & Fitness
  const trainer = resolveDashboardExperience({
    slug: "iron-gym",
    verticalKey: "fitness-wellness",
    userRole: "STAFF",
    roleName: "Personal Trainer",
    isStaff: true,
    permissions: ["services.view"],
  });
  assert.strictEqual(trainer.experience, "TRAINER_WORKSPACE");
  assert.strictEqual(trainer.destinationPath, "/admin/iron-gym/fitness-trainer-portal");
  console.log("[PASS] 5. Gym & Fitness");

  // 6. Blog & Content (Contributor cannot publish)
  const authorSpec = findVerticalRoleSpec("blog-content", "author");
  assert.ok(authorSpec && !authorSpec.permissions.includes("cms.publish"));
  const editorSpec = findVerticalRoleSpec("blog-content", "editor_in_chief");
  assert.ok(editorSpec && editorSpec.permissions.includes("cms.publish"));
  console.log("[PASS] 6. Blog & Content (Author vs Editor publish boundary)");

  // 7. Restaurant & Food Delivery
  const chef = resolveDashboardExperience({
    slug: "bistro-one",
    verticalKey: "restaurant-food-delivery",
    userRole: "STAFF",
    roleName: "Chef",
    isStaff: true,
    permissions: ["restaurant.view", "orders.process"],
  });
  assert.strictEqual(chef.experience, "KITCHEN_DISPLAY");
  assert.strictEqual(chef.destinationPath, "/admin/bistro-one/pos/kds");

  const rider = resolveDashboardExperience({
    slug: "bistro-one",
    verticalKey: "restaurant-food-delivery",
    userRole: "RIDER",
    permissions: [],
  });
  assert.strictEqual(rider.experience, "DELIVERY_WORKSPACE");
  console.log("[PASS] 7. Restaurant & Food Delivery (Chef KDS, Delivery Rider)");

  // 8. Automotive & Logistics Registry Coverage
  const mechanic = resolveDashboardExperience({
    slug: "auto-pro",
    verticalKey: "automotive",
    userRole: "STAFF",
    roleName: "Mechanic",
    isStaff: true,
    permissions: ["services.view", "services.manage"],
  });
  assert.strictEqual(mechanic.experience, "GARAGE_WORKSPACE");
  assert.strictEqual(mechanic.destinationPath, "/admin/auto-pro/job-cards");

  const logisticsEntry = getVerticalRoleRegistryEntry("delivery-logistics");
  assert.strictEqual(logisticsEntry.verticalKey, "logistics");
  console.log("[PASS] 8. Automotive & Logistics");

  // 9. Education Route Policy Enforcement (Direct URL Guard)
  assert.strictEqual(canAccessEducationRoute("STUDENT", "/admin/mount-moriah/student-portal").allowed, true);
  assert.strictEqual(canAccessEducationRoute("STUDENT", "/admin/mount-moriah/play/activity/123").allowed, true);
  assert.strictEqual(canAccessEducationRoute("STUDENT", "/admin/mount-moriah/teacherclasslist").allowed, false);
  assert.strictEqual(canAccessEducationRoute("STUDENT", "/admin/mount-moriah/fee").allowed, false);
  assert.strictEqual(canAccessEducationRoute("STUDENT", "/admin/mount-moriah/staff-payroll").allowed, false);
  assert.strictEqual(canAccessEducationRoute("STUDENT", "/admin/mount-moriah/students").allowed, false);
  assert.strictEqual(canAccessEducationRoute("JUNIOR", "/admin/mount-moriah/play").allowed, true);
  assert.strictEqual(canAccessEducationRoute("JUNIOR", "/admin/mount-moriah/fee").allowed, false);
  assert.strictEqual(canAccessEducationRoute("PARENT", "/admin/mount-moriah/parent-portal").allowed, true);
  assert.strictEqual(canAccessEducationRoute("PARENT", "/admin/mount-moriah/teachers").allowed, false);
  assert.strictEqual(canAccessEducationRoute("TEACHER", "/admin/mount-moriah/teachersubjectlist").allowed, true);
  assert.strictEqual(canAccessEducationRoute("TEACHER", "/admin/mount-moriah/fee").allowed, false);
  assert.strictEqual(canAccessEducationRoute("TEACHER", "/admin/mount-moriah/staff-payroll").allowed, false);
  console.log("[PASS] 9. Education Direct-URL Route Policy Enforcement");

  console.log("ALL MULTI-VERTICAL RBAC & EXPERIENCE CERTIFICATION CHECKS PASSED (9/9)");
}

runVerticalCertification();
