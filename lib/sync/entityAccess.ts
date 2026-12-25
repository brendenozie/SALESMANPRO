/**
 * lib/sync/entityAccess.ts
 *
 * What a signed-in person may download to and upload from a device, per kind of record. Sync reaches
 * most of the database, so it follows the same permissions as the pages for each record, and a kind
 * that is not listed here is refused in both directions.
 */
import prisma from "@/server/db/prismadb";
import { Prisma } from "@prisma/client";
import { hasAnyPermission, type AuthorizationContext } from "@/lib/rbac/authorize";
import type { PermissionId } from "@/lib/rbac/permissions";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { ownsRecords, writableFields } from "@/lib/auth/tenantRecords";

type P = PermissionId;
/** Every member of staff. Customers never reach these routes. */
const STAFF = "STAFF" as const;
/** Changed on the web only: money, credentials, accounts and access rights. */
const NEVER = "NEVER" as const;
type Rule = { read: P[] | typeof STAFF; write: P[] | typeof NEVER };

const SELL: P[] = ["pos.access", "pos.create_sale", "orders.create"];
const MONEY: P[] = ["finance.view", "finance.transactions"];
const SETTINGS: P[] = ["settings.store", "settings.company"];
const CONTENT: P[] = ["cms.publish", "marketing.manage"];
const CUSTOMERS: P[] = ["customers.view", "customers.edit", ...SELL];
const SCHOOL: P[] = ["school.view", "school.manage"];
const CLINIC: P[] = ["healthcare.view", "healthcare.manage"];
const PROPERTY: P[] = ["property.view", "property.manage"];
const SERVICE: P[] = ["services.view", "services.manage"];
const FOOD: P[] = ["restaurant.view", "restaurant.manage", "pos.access"];
const STOCK: P[] = ["inventory.view", "inventory.edit", "inventory.adjust"];
const ORDERS: P[] = ["orders.view", "orders.process", "pos.access"];
const DELIVERY: P[] = ["logistics.view", "logistics.manage"];
const TEAM: P[] = ["staff.view", "staff.edit"];

const RULES: [string, Rule][] = [
  ["categories productCategories collections marketplaceListings variants promotions", { read: STAFF, write: ["products.create", "products.edit", "products.publish"] }],
  ["branches locations companySettings documentTemplates storePrinters storePrinterAssignments", { read: STAFF, write: SETTINGS }],
  ["blogs seoBlogs writers podcasts faqs testimonials galleries banners policies pages announcements videos photos contents", { read: STAFF, write: CONTENT }],
  ["newsletters subscribers emailTemplates campaigns", { read: ["marketing.view", "marketing.manage", "cms.view"], write: ["marketing.manage"] }],
  ["staff", { read: [...TEAM, "payroll.view", "pos.access"], write: ["staff.edit"] }],
  ["users", { read: STAFF, write: NEVER }],
  ["roles", { read: [...TEAM, "roles.manage"], write: NEVER }],
  ["salesAgents staffSchedules staffAttendance leavePolicies staffPerformanceReviews", { read: TEAM, write: ["staff.edit"] }],
  ["leaveRequests staffLeaves", { read: TEAM, write: ["staff.edit"] }],
  ["payroll", { read: ["payroll.view", "payroll.manage"], write: NEVER }],
  ["suppliers purchaseOrders purchaseOrderItems inventoryItems stockAllocations stockTransfers stockTransferItems assets equipment", { read: STOCK, write: ["inventory.create", "inventory.edit", "inventory.transfer"] }],
  ["quotations quotationItems", { read: [...ORDERS, ...MONEY], write: ["orders.create", "pos.create_sale"] }],
  ["orderItems posSessions returns", { read: [...ORDERS, ...MONEY], write: NEVER }],
  ["expenses budgets", { read: MONEY, write: ["finance.transactions"] }],
  ["invoices invoiceItems", { read: MONEY, write: ["finance.transactions"] }],
  ["payments chartOfAccounts journalEntries journalLines etimsInvoices supplierPayments directPayLinks", { read: MONEY, write: NEVER }],
  ["posMpesaTransactions customerCreditAccounts creditTransactions loyaltyTransactions", { read: [...MONEY, "customers.view", "pos.access"], write: NEVER }],
  ["paymentSettings kraConfigurations smsConfigurations whatsappTemplates", { read: SETTINGS, write: NEVER }],
  ["clients leads tasks inquiries supportCategories supportTickets", { read: ["customers.view", "customers.edit"], write: ["customers.create", "customers.edit"] }],
  ["services serviceAddons serviceResources serviceRecurrenceRules bookings appointments jobCards serviceQueue", { read: [...SERVICE, "pos.access", ...CLINIC], write: ["services.manage", "healthcare.manage", "pos.access"] }],
  ["events tickets eventRegistrations destinations tourPackages tourDepartures", { read: SERVICE, write: ["services.manage"] }],
  ["deliveries deliveryRequests deliveryStops riderProfiles transportVehicles transportRoutes transportDrivers transportShifts", { read: [...DELIVERY, "school.manage"], write: ["logistics.manage"] }],
  ["deliveryProofs", { read: ["logistics.manage"], write: NEVER }],
  ["students teachers parents academicYears terms academicLevels classrooms courses departments exams examCategories attendance grades classSchedules studentAcademicLevels courseEnrollments courseAcademicLevels courseCertificates lessons", { read: SCHOOL, write: ["school.manage"] }],
  ["libraryBooks libraryMembers libraryCategories libraryAcquisitions libraryIssuances libraryReservations libraryFines", { read: SCHOOL, write: ["school.manage"] }],
  ["feeItems feeStructures feeStructureItems studentFeeRecords schoolFeePaymentLinks", { read: [...MONEY, "school.manage"], write: ["finance.transactions"] }],
  ["doctors patients", { read: CLINIC, write: ["healthcare.manage"] }],
  ["clinicalEncounters prescriptions diagnoses labOrders referrals", { read: ["healthcare.manage"], write: ["healthcare.manage"] }],
  ["patientInvoices", { read: [...CLINIC, ...MONEY], write: ["finance.transactions"] }],
  ["restaurantAreas restaurantTables tableSessions reservations", { read: FOOD, write: FOOD.filter((p) => p !== "restaurant.view") }],
  ["ingredients recipes", { read: [...FOOD, "inventory.view"], write: ["restaurant.manage", "inventory.edit"] }],
  ["properties propertyCategories propertyTypes propertyInspections tenantAccessWhitelist showings hostelBlocks hostelRooms hostelAllocations hostelMembers hostelStaff hostelVisitors", { read: PROPERTY, write: ["property.manage"] }],
  // Rents and landlords' payout accounts are for managers and finance (ADR-041).
  ["propertyOwners propertyLeases", { read: ["property.manage", ...MONEY], write: ["property.manage"] }],
  ["propertyDeposits propertyExpenses hostelFees", { read: ["property.manage", ...MONEY], write: ["finance.transactions", "property.manage"] }],
  ["membershipPlans fitnessMemberships gymCheckIns trainingPlans fitnessAssessments fitnessExercises", { read: SERVICE, write: ["services.manage"] }],
  ["fitnessEntitlements benefitAwards benefitEntitlements benefitCoupons", { read: SERVICE, write: NEVER }],
  ["benefitProgrammes benefitReservations nonprofitPrograms volunteers communityGroups impactIndicators", { read: [...SERVICE, "customers.view"], write: ["services.manage"] }],
  ["nonprofitMembers donors beneficiaries", { read: ["customers.view", ...MONEY], write: ["customers.edit"] }],
  ["donations grants", { read: MONEY, write: NEVER }],
];

export const COLLECTION_RULES = new Map<string, Rule>(
  RULES.flatMap(([names, rule]) => names.split(" ").map((name) => [name.toLowerCase(), rule] as [string, Rule])),
);

/** Operations with their own handling in `processSyncOperationsBatch`, and the change types web edits emit. */
const TYPE_RULES: Record<string, Rule> = Object.fromEntries(
  ([
    ["CUSTOMER CUSTOMER_CREATE", { read: CUSTOMERS, write: ["customers.create", "customers.edit", ...SELL] }],
    ["SALE SALE_CREATE", { read: ORDERS, write: SELL }],
    ["ORDER", { read: ORDERS, write: [...SELL, "orders.process"] }],
    ["ORDER_STATUS_UPDATE", { read: ORDERS, write: ["orders.process", "orders.cancel", "restaurant.manage", "pos.access"] }],
    ["RETURN RETURN_CREATE", { read: ORDERS, write: ["pos.refund", "orders.refund"] }],
    ["PRODUCT INVENTORY", { read: STAFF, write: NEVER }],
    ["INVENTORY_MOVEMENT INVENTORY_DELTA", { read: STAFF, write: ["inventory.adjust", "inventory.edit"] }],
    ["EXPENSE EXPENSE_CREATE", { read: MONEY, write: ["finance.transactions"] }],
    ["QUOTATION QUOTATION_CREATE", { read: [...ORDERS, ...MONEY], write: ["orders.create", "pos.create_sale"] }],
    ["INVOICE", { read: MONEY, write: NEVER }],
    ["SETTINGS", { read: STAFF, write: NEVER }],
    ["STAFF", { read: [...TEAM, "payroll.view", "pos.access"], write: NEVER }],
    ["SESSION_OPEN", { read: ORDERS, write: ["pos.access", "pos.open_shift"] }],
    ["SESSION_CLOSE", { read: ORDERS, write: ["pos.access", "pos.close_shift"] }],
    ["POS_SESSION", { read: [...ORDERS, ...MONEY], write: NEVER }],
    ["BOOKING SERVICE_BOOKING", { read: [...SERVICE, "pos.access"], write: ["services.manage", "pos.access"] }],
    ["STUDENT STUDENT_CREATE", { read: SCHOOL, write: ["school.manage"] }],
    ["ATTENDANCE ATTENDANCE_RECORD", { read: SCHOOL, write: SCHOOL }],
    ["STAFF_ATTENDANCE", { read: TEAM, write: ["dashboard.view"] }],
    ["FEE_RECORD", { read: [...MONEY, "school.manage"], write: ["finance.transactions", "school.manage"] }],
    ["SUPPLIER", { read: STOCK, write: ["inventory.create", "inventory.edit", "finance.transactions"] }],
    ["CLINIC_VISIT", { read: ["healthcare.manage"], write: CLINIC }],
    ["TABLE_SESSION", { read: FOOD, write: ["pos.access", "restaurant.manage"] }],
    ["CHECKIN_LOG", { read: SERVICE, write: [...SERVICE, "pos.access"] }],
    ["RENT_RECEIPT", { read: ["property.manage", ...MONEY], write: ["property.manage", "finance.transactions"] }],
    ["OUTBOUND_COMM", { read: ["customers.view", "marketing.view"], write: ["customers.edit", "marketing.manage", "pos.access"] }],
  ] as [string, Rule][]).flatMap(([names, rule]) => names.split(" ").map((name) => [name, rule])),
);

function ruleFor(entityType: string): Rule | undefined {
  const type = String(entityType || "").trim();
  return /^entity:/i.test(type) ? COLLECTION_RULES.get(type.slice(7).trim().toLowerCase()) : TYPE_RULES[type.toUpperCase()];
}

export function maySyncRead(auth: AuthorizationContext | null | undefined, entityType: string): boolean {
  const rule = ruleFor(entityType);
  if (!rule || !auth?.authorized || auth.isCustomer) return false;
  return rule.read === STAFF || hasAnyPermission(auth, rule.read);
}

/** Why this person may not upload such a record, or null. */
export function syncWriteProblem(auth: AuthorizationContext | null | undefined, entityType: string): string | null {
  const rule = ruleFor(entityType);
  if (!rule) return `Unsupported sync entityType: ${entityType}`;
  if (rule.write === NEVER) return "This can only be changed on the web";
  if (!auth?.authorized || auth.isCustomer || !hasAnyPermission(auth, rule.write)) {
    return `You do not have permission to change this (${rule.write.join(" or ")})`;
  }
  return null;
}

/** Fields of a kind of record that may be uploaded, where not all of them may. */
const UPLOAD_FIELDS: Record<string, string[]> = { staff: ["jobTitle", "department", "position"] };

/**
 * The columns of an uploaded record that may be saved: no nested writes, no company, and every link
 * must be to a record of this company.
 */
export async function uploadableFields(auth: AuthorizationContext | null | undefined, companyId: string, collection: string, delegate: string, payload: Record<string, any>) {
  const model = Prisma.dmmf.datamodel.models.find((m) => m.name.toLowerCase() === delegate.toLowerCase());
  if (!model) return { error: "Unknown record type" };
  const links = model.fields.filter((f) => /Ids?$/.test(f.name) && f.kind !== "object").map((f) => f.name);
  const allowed = UPLOAD_FIELDS[collection.toLowerCase()];
  const seesMoney = hasAnyPermission(auth, ["finance.transactions"]);
  const data = Object.fromEntries(
    Object.entries(writableFields(delegate, payload, links)).filter(
      ([name]) => !SECRET.test(name) && !PLATFORM_FIELDS.test(name) && (seesMoney || !PAID_FIELDS.test(name)) && (!allowed || allowed.includes(name)),
    ),
  );
  for (const relation of model.fields) {
    const [from] = relation.relationFromFields || [];
    const value = from ? data[from] : undefined;
    if (!value || relation.type === "Company") {
      if (from && relation.type === "Company") delete data[from];
      continue;
    }
    // A record created on the device has no server id yet.
    if (![value].flat().every((id) => isValidObjectId(String(id)))) continue;
    const target = relation.type.charAt(0).toLowerCase() + relation.type.slice(1);
    if (!(prisma as any)[target] || !(await ownsRecords(companyId, target, value).catch(() => false))) {
      return { error: `Linked record not found (${from})` };
    }
  }
  return { data };
}

const SECRET = /(password|secret|passkey|consumerKey|apiKey|privateKey|accessToken|refreshToken|resetToken|verificationToken|_encrypted$|_iv$|_tag$|codeHash|otpCode|authVersion)/i;
/** Decided by the platform, never by an upload. */
const PLATFORM_FIELDS = /^(ghubaAdminApproved|ghubaStatus|isVerified|loyaltyPoints|aiCreditBalance)$/;
/** Payments are recorded through the payment routes, or by someone who may record them. */
const PAID_FIELDS = /^(paymentStatus|amountPaid|balanceDue|paidAt|refundAmount|transactionId)$/;
const PAY = /^(salary|bankAccount|bankCode|bankName|netPay|grossPay)$/;
const USER_FIELDS = ["id", "name", "email", "phone", "image", "role", "status", "isActive", "companyId", "createdAt", "updatedAt"];

function withoutSecrets(value: any, drop: (key: string) => boolean, depth = 0): any {
  if (!value || typeof value !== "object" || value instanceof Date || depth > 4) return value;
  if (Array.isArray(value)) return value.map((v) => withoutSecrets(v, drop, depth + 1));
  return Object.fromEntries(Object.entries(value).filter(([k]) => !drop(k)).map(([k, v]) => [k, withoutSecrets(v, drop, depth + 1)]));
}

/** A record as it may be stored on a device: never credentials, and pay only for those who may see it. */
export function forDevice(auth: AuthorizationContext | null | undefined, entityType: string, row: any): any {
  const kind = String(entityType || "").replace(/^entity:/i, "").toLowerCase();
  if (!row || typeof row !== "object") return row;
  if (kind === "users") return Object.fromEntries(USER_FIELDS.filter((f) => row[f] !== undefined).map((f) => [f, row[f]]));
  const seesPay = hasAnyPermission(auth, ["payroll.view", "payroll.manage"]);
  // Sign-in codes of students and patients are handed out by the people who manage them.
  const seesCodes = kind !== "staff" && hasAnyPermission(auth, ["school.manage", "healthcare.manage", "customers.edit"]);
  return withoutSecrets(row, (key) => SECRET.test(key) || (PAY.test(key) && !seesPay) || (key === "loginCode" && !seesCodes));
}
