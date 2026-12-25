/**
 * tests/staff-admin-api-access.test.ts
 *
 * Every admin API open to staff (STAFF_API_POLICIES), called through its real handler against a real
 * database with two companies. For each method of each route:
 *   - staff without the permission get 403
 *   - staff of another company who name this company get 403
 *   - staff of another company who send this company's record ids, in the path or the body, read nothing,
 *     change nothing and link to nothing
 *   - staff with the permission can read
 * Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/staff_api_test?replicaSet=rs0" npm run test:staff-api
 *
 * Pass a pattern to test some routes only, e.g. "^fitness", so groups can run side by side on separate
 * databases. Set VERBOSE=1 to print the status of every call.
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.NEXTAUTH_SECRET = "test-only-secret-at-least-32-characters";

import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
// Outside a running Next.js server this has no store to work with.
const cacheModule = require.resolve("next/cache");
require(cacheModule);
require.cache[cacheModule]!.exports = { unstable_cache: (fn: any) => fn, revalidateTag: () => {}, revalidatePath: () => {} };

import { Prisma } from "@prisma/client";
import prisma from "../server/db/prismadb";
import { ALL_PERMISSION_IDS, STAFF_API_POLICIES } from "../lib/rbac";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";

// Plan limits are not under test.
Object.assign(require("../lib/subscriptions/enforce-limits"), {
  enforceStaffLimit: async () => ({ allowed: true }),
  enforceSalesAgentLimit: async () => ({ allowed: true }),
});
(NotificationService as any).publishEvent = async () => ({ success: true });
(EmailService as any).sendEmail = async () => ({ success: true, provider: "SMTP" });
globalThis.fetch = (async () => {
  throw new Error("network blocked in tests");
}) as any;
const report = console.log;
if (!process.env.VERBOSE) console.log = console.warn = console.error = () => {};

/** Values a read needs besides ids. */
const PERIOD = { startDate: "2026-01-01", endDate: "2026-12-31" };
const EXTRA_QUERY: Record<string, Record<string, string>> = {
  "automotive/consumer-history": { clientName: "N" },
 
  "health-reports/appointments": { startDate: "2026-01-01", endDate: "2026-12-31" },
  "health-reports/inventory": { startDate: "2026-01-01", endDate: "2026-12-31" },
  "health-reports/sales": { startDate: "2026-01-01", endDate: "2026-12-31" },
  "health-reports/staff-performance": { startDate: "2026-01-01", endDate: "2026-12-31" },
 
  "reports/best-selling-products": PERIOD,
  "reports/order-by-status": PERIOD,
  "reports/sales-agent-revenue": PERIOD,
  "reports/total-revenue": PERIOD,
 
  "departments/roster": { department: "D" },
  "automotive/vin-decode": { vin: "ABCD1234", query: "ABCD1234" }, "marketplace/bulk-import": { action: "TEMPLATE" } };
/** Not for staff: only the platform team changes the shared industry list. */
const PLATFORM_ONLY = new Set(["POST site-categories"]);
/** Open to visitors: the storefront contact, offer and viewing forms. */
const PUBLIC = new Set(["POST inquiries", "POST offers", "POST showings"]);
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
/** Finds the company by its slug, then checks permissions for that company itself. */
const CHECKS_INSIDE = new Set(["[slug]/content-finance", "[slug]/search-analytics"]);
/** Needs a stored file or a connected provider, which the test does not have. */
const NO_FILE = new Set(["documents/[id]/download", "offers/[offerId]/documents/[documentId]", "email/oauth/[provider]/start"]);
/** Handlers that check rights in lib/blog/access.ts instead of `requiredPermissions`. `npm run test:blog` covers them. */
const OWN_CHECK = /^(post-blog|get-all-blogs|dashboard\/blog|\[slug\]\/(blog|newsletter)|inquiries|writers)/;

/** The model behind each `[param]`. A path segment before it decides when the name alone does not. */
const PARAM_MODEL: Record<string, string> = {
  "fitness-bookings/[bookingId]": "booking",
  "fitness-classes/[programId]": "course",
  "fitness-clients/[clientId]": "consumer",
  "fitness-curriculum/[id]": "course",
  "fitness-curriculum/lesson/[id]": "lesson",
  "fitness-curriculum/material/[id]": "courseMaterial",
  "fitness-curriculum/module/[id]": "module",
  "fitness-equipment/[id]": "equipment",
  "fitness-memberships/[id]": "fitnessMembership",
  "fitness-memberships/[id]/payments": "fitnessMembership",
  "fitness-bookings/[bookingId]/payments": "booking",
  "fitness-class-schedules/[scheduleId]": "fitnessClassSchedule",
  "fitness-memberships/plans/[id]": "membershipPlan",
  "trainers/[trainerId]": "educator",
  "communications/[commId]": "communication",
  "locationsv2/[id]": "companyLocation",
  "virtual-tours/[tourId]": "content",
  "library/acquisitions/[id]": "libraryAcquisition",
  "library/books/[id]": "libraryBook",
  "library/categories/[id]": "libraryCategory",
  "library/fines/[id]": "libraryFine",
  "library/inventory/[id]": "libraryCategory",
  "library/issuance/[id]": "libraryIssuance",
  "library/maintenance/[id]": "libraryCategory",
  "library/members/[id]": "libraryMember",
  "library/reports/[id]": "libraryBook",
  "library/reservations/[id]": "libraryReservation",
  "library/returns/[id]": "libraryBook",
  "library/suppliers/[id]": "librarySupplier",
  "library/suppliers-categories/[id]": "librarySupplierCategory",
  "hostel/maintenance/[id]": "hostelMaintenanceRequest",
  "hostel/residents/[id]": "hostelMember",
  "hostel/rooms/[id]": "hostelRoom",
  "hostel/staff/[id]": "hostelStaff",
  "products/[id]": "product",
  "orders/[id]": "customerOrder",
  "customer-orders/[id]": "customerOrder",
  "properties/[id]": "marketplaceListings",
  "property/fees/[id]": "hostelFee",
  "property/leases/[id]": "propertyLease",
  "property/maintenance/[id]": "hostelMaintenanceRequest",
  "property/owners/[id]": "propertyOwner",
  "property/residents/[id]": "hostelMember",
  "property/rooms/[id]": "hostelRoom",
  "property/staff/[id]": "hostelStaff",
  "properties-agents/[id]": "salesAgent",
  "properties-clients/[id]": "client",
  "academic-levels/[id]": "academicLevel",
  "academic-terms/[id]": "term",
  "academic-years/[id]": "academicYear",
  "announcements/[id]": "announcement",
  "assignment-questions/[id]": "examQuestion",
  "class-schedules/[id]": "classSchedule",
  "classrooms/[id]": "classroom",
  "course-assignments/[id]": "courseAssignment",
  "course-lessons/[id]": "lesson",
  "course-materials/[id]": "courseMaterial",
  "course-modules/[id]": "module",
  "courses/[id]": "course",
  "departments/[id]": "department",
  "educators/[id]": "educator",
  "exam-categories/[id]": "examCategory",
  "exam-questions/[id]": "examQuestion",
  "exam-submissions/[id]": "examSubmission",
  "exams/[id]": "exam",
  "assignment-submissions/[id]": "assignmentSubmission",
  "fee-structure/[id]": "feeStructure",
  "student-fee-records/[id]": "studentFeeRecord",
  "report-card/[studentId]": "student",
  "fee-items/[id]": "feeItem",
  "fees/[id]": "studentFeeRecord",
  "fees/invoice/[recordId]": "studentFeeRecord",
  "fees/receipt/[paymentId]": "studentFeeRecord",
  "parents/[id]": "parent",
  "students/[id]": "student",
  "product-categories/[id]": "productCategory",
  "store-categories/[id]": "storeCategory",
  // Stored inside its category, not as a record of its own.
  "store-categories/[id]/subcategories/[subId]": "storeCategory",
  "procurement/purchase-orders/[id]": "purchaseOrder",
  "quotations/[id]": "quotation",
  "orders/[id]/order-items/[itemId]": "orderItem",
  "store-packages/[id]": "storePackage",
  "staff/[id]": "staffProfile",
  "roles/[id]": "role",
  "agents/[agentId]": "salesAgent",
  "sales-agents/[id]": "salesAgent",
  "payments/[id]": "payment",
  "etims/invoices/[id]": "eTIMSInvoice",
  "donors/[id]": "donor",
  "expenses/[id]": "expense",
  "cases/[id]": "case",
  "documents/[id]": "document",
  "experts/[expertId]": "expert",
  "faqs/[showingId]": "fAQ",
  "finance-appointments/[clientId]": "financeAppointment",
  "finance-clients/[clientId]": "client",
  "invoices/[id]": "invoice",
  "packages/[id]": "package",
  "testimonials/[id]": "testimonial",
  "deliveries/[deliveryId]": "delivery",
  "delivery-requests/[id]": "deliveryRequest",
  "delivery-requests/[id]/bids/[bidId]": "deliveryBid",
  "delivery-vehicles/[vehicleId]": "transportVehicle",
  "appointments/[id]": "appointment",
  "doctors/[id]": "doctor",
  "health-billing/[id]": "patientInvoices",
  "health-services/[id]": "service",
  "patients/[id]": "patient",
  "prescriptions/[id]": "prescription",
  "riders/[agentId]": "salesAgent",
  "transport/routes/[id]": "transportRoute",
  "transport/vehicles/[id]": "transportVehicle",
  "transport/drivers/[id]": "transportAssignment",
  "transport/shifts/[id]": "transportShift",
  "consumers/[consumerId]": "consumer",
  "email/accounts/[id]": "emailAccount",
  "email/threads/[id]": "emailThread",
  "email/automations/[id]": "emailAutomationRule",
  "email/domains/[id]": "emailDomain",
  "email/identities/[id]": "emailIdentity",
  "email/signatures/[id]": "emailSignature",
  "email/templates/[id]": "emailTemplate",
  "offers/[offerId]": "offerContract",
  "automotive/deals/[offerId]": "offerContract",
  "leads/[id]": "lead",
  "outreach/campaigns/[id]": "outreachCampaign",
  "whatsapp/conversations/[id]": "whatsAppConversation",
  "whatsapp/templates/[id]": "whatsAppTemplate",
  "company-locations/[id]": "companyLocation",
  "locations/[id]": "location",
  "galleries/[id]": "gallery",
  "content/[id]": "content",
  "media/jobs/[jobId]": "mediaJob",
  "photos/[id]": "photo",
  "videos/[id]": "video",
  "photo-albums/[id]": "photoAlbum",
  "photos-albums/[id]": "photoAlbum",
  "video-albums/[id]": "videoAlbum",
  "videos-albums/[id]": "videoAlbum",
  "sponsors/[id]": "sponsor",
  "podcasts/[id]": "podcast",
  "my-market-place/[id]": "marketplaceListings",
  "my-market-place/update/[id]": "marketplaceListings",
  "my-market-place/delete/[id]": "marketplaceListings",
  "marketplace-gh/[id]": "marketplaceListings",
  "projects/[id]": "project",
  "project-milestones/[id]": "projectMilestone",
  "project-members/[id]": "projectMember",
  "events/[id]": "event",
  "attendees/[id]": "eventTicketAttendee",
  "check-in/[registrationId]": "eventTicketAttendee",
  "tickets/[id]": "eventTicket",
  "event-orders/[id]": "eventTicketPurchase",
  "events/[id]/tickets/[ticketId]": "eventTicket",
  "event-registrations/[id]": "eventRegistration",
  "destinations/[id]": "destination",
  "travel-bookings/[bookingId]": "booking",
  "travel-departures/[departureId]": "tourDeparture",
  "travel-packages/[id]": "tourPackage",
  "travel-users/[userId]": "user",
  "promotion-discount/[promotionId]": "promotionDiscount",
  "showings/[showingId]": "showing",
};

/** Routes whose id is not what their folder suggests. */
const ROUTE_MODEL: Record<string, string> = {};

/** Path segments that are a fixed choice, not a record. */
// A document is stored inside its application: the guard is on the application, and no file exists here to open.
const FIXED_PARAM: Record<string, string> = { provider: "google", documentId: "none" };

/** Reference lists every company shares. */
const SHARED = new Set(["properties-categories", "site-categories"]);

/** Names in request bodies that do not spell their model. */
const ID_ALIAS: Record<string, string> = {
  trainer: "educator",
  instructor: "educator",
  teacher: "educator",
  member: "consumer",
  plan: "membershipPlan",
  "students:parent": "parent",
  "parents:parent": "parent",
  parent: "location",
  property: "marketplaceListings",
  block: "hostelBlock",
  room: "hostelRoom",
  targetRoom: "hostelRoom",
  allocation: "hostelAllocation",
  vendor: "hostelVendor",
  owner: "propertyOwner",
  lease: "propertyLease",
  agent: "salesAgent",
  classRoom: "classroom",
  attendee: "eventTicketAttendee",
  ticket: "eventTicket",
  tourPackage: "tourPackage",
  departure: "tourDeparture",
  destination: "destination",
  organizer: "user",
  lead: "lead",
  "nonprofit:assignment": "volunteerAssignment",
  "nonprofit:volunteer": "volunteerProfile",
  "nonprofit:opportunity": "volunteerOpportunity",
  "email:account": "emailAccount",
  "email:template": "emailTemplate",
  "leads:campaign": "outreachCampaign",
  "outreach:campaign": "outreachCampaign",
  conversation: "whatsAppConversation",
  identity: "emailIdentity",
  signature: "emailSignature",
  thread: "emailThread",
  offerContract: "offerContract",
  assignedToUser: "user",
  "health-billing:patient": "user",
  vehicle: "transportVehicle",
  driver: "transportDriver",
  driverProfile: "transportDriver",
  route: "transportRoute",
  encounter: "clinicalEncounter",
  bid: "deliveryBid",
  deliveryRequest: "deliveryRequest",
  referringDoctor: "doctor",
  client: "client",
  expert: "expert",
  order: "customerOrder",
  bill: "supplierBill",
  document: "document",
  account: "chartOfAccount",
  retainer: "clientRetainer",
  invoice: "invoice",
  originalInvoice: "eTIMSInvoice",
  donor: "donor",
  campaign: "campaign",
  program: "program",
  staff: "staffProfile",
  listing: "marketplaceListings",
  marketplaceListing: "marketplaceListings",
  category: "productCategory",
  booking: "serviceBooking",
  jobCard: "serviceJobCard",
  term: "term",
  createdBy: "educator",
  createdByEducator: "educator",
  assignment: "courseAssignment",
  courseAssignment: "courseAssignment",
  head: "educator",
  uploadedBy: "educator",
  "library:book": "libraryBook",
  "library:profile": "student",
  "library:order": "libraryAcquisition",
  "library:fine": "libraryFine",
  "library:member": "libraryMember",
  "library:category": "libraryCategory",
  "fitness-bookings:member": "consumer",
};

const models = new Map(Prisma.dmmf.datamodel.models.map((m) => [m.name[0].toLowerCase() + m.name.slice(1), m]));
const oid = () => randomBytes(12).toString("hex");
/** Every account's stored password. No response may contain it. */
const HASH = "STOREDPASSWORDHASH";

type Company = { id: string; slug: string; mark: string; made: Map<string, string>; bookingType?: string };

/** The smallest valid record of a model in this company, with the records it depends on. One per model. */
async function make(company: Company, model: string): Promise<string> {
  if (model === "company") return company.id;
  const known = company.made.get(model);
  if (known) return known;
  const id = oid();
  company.made.set(model, id);
  const meta = models.get(model)!;
  const relation = new Map<string, string>();
  for (const f of meta.fields) for (const from of f.relationFromFields || []) relation.set(from, f.type[0].toLowerCase() + f.type.slice(1));
  const data: any = {};
  for (const f of meta.fields) {
    if (f.kind === "object" || f.isId) continue;
    if (f.name === "companyId") data.companyId = company.id;
    else if (relation.has(f.name) && (f.isRequired || f.name === "userId")) data[f.name] = await make(company, relation.get(f.name)!);
    else if (f.isRequired && !f.hasDefaultValue && !f.isUpdatedAt && !f.isList) data[f.name] = sample(f, company);
  }
  if (model === "user") Object.assign(data, { password: HASH, role: "CONSUMER", email: `${id}@example.com`, name: company.mark });
  // The travel and gym screens each refuse the other kind of booking.
  if (model === "booking") data.bookingType = company.bookingType || "TOUR_PACKAGE_BOOKING";
  await (prisma as any)[model].create({ data: { id, ...data } });
  return id;
}

function sample(f: any, company: Company): any {
  if (f.kind === "enum") return Prisma.dmmf.datamodel.enums.find((e) => e.name === f.type)!.values[0].name;
  if (f.type === "String") return /Id$/.test(f.name) ? oid() : `${company.mark}-${randomBytes(4).toString("hex")}`;
  if (f.type === "DateTime") return new Date();
  if (f.type === "Boolean") return false;
  if (f.type === "Json") return {};
  return 1;
}

async function makeCompany(mark: string): Promise<Company> {
  const company = { id: oid(), slug: `${mark.toLowerCase()}${oid()}`, mark, made: new Map() };
  const owner = await person("ADMIN", company.id);
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: company.id }, name: mark, slug: company.slug, category: "Education", businessModel: "HYBRID", educationModel: "HYBRID", contactEmail: "t@example.com", userId: { $oid: owner.user } }],
  });
  // On the top plan, so that plan limits do not hide the answer.
  await topPlan(company.id);
  const plan = await prisma.subscriptionCompany.create({ data: { companyId: company.id, userId: owner.user, planId, status: "ACTIVE" } as any });
  fixtures.add(plan.id).add(planId);
  return company;
}

let planId = "";
let planReady: Promise<void> | null = null;
const topPlan = (companyId: string) =>
  (planReady ??= prisma.plan
    .upsert({ where: { name: "Ghuba Growth" }, update: {}, create: { name: "Ghuba Growth", currency: "KES", features: {}, companyId } as any })
    .then((plan) => void (planId = plan.id)));

async function person(role: string, companyId: string) {
  const user = oid();
  await prisma.$runCommandRaw({
    insert: "User",
    documents: [{ _id: { $oid: user }, name: role, password: HASH, email: `${user}@example.com`, role, isActive: true, authVersion: 1, companyId: { $oid: companyId } }],
  });
  const token = await encode({ token: { id: user, sub: user, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { user, token };
}

async function staff(company: Company, permissions: string[]) {
  const p = await person("STAFF", company.id);
  const role = await prisma.role.create({ data: { name: oid(), companyId: company.id, permissions } as any });
  await prisma.staffProfile.create({ data: { userId: p.user, companyId: company.id, jobTitle: "Test", department: "Test", roleId: role.id } as any });
  return p.token;
}

const source = (route: string) =>
  fs.readFileSync(path.join("app/api/admin", route, "route.ts"), "utf8").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "");

/** A body that names a record of `target` in every id field the handler mentions, with plausible values elsewhere. */
async function bodyFor(route: string, target: Company): Promise<any> {
  const text = source(route);
  const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString();
  const body: any = {
    name: "N", title: "T", subject: "S", content: "C", description: "D", notes: "N", email: `${oid()}@example.com`, password: "Passw0rd!x",
    phone: "0700000000", code: oid(), category: "General", type: undefined, price: 10, amount: 10, date: day(1), startTime: day(1), endTime: day(1.1),
    startDate: day(1), endDate: day(2), duration: "60", order: 7, address: "A", city: "Nairobi", country: "Kenya", specialty: "Yoga",
    membershipType: "Gold", membershipStatus: "ACTIVE", bookingType: "PERSONAL_TRAINING", location: "L", videoUrl: "https://example.com/v",
    thumbnailUrl: "https://example.com/t", communicationType: "EMAIL", recipients: ["all"], relation: "Friend", capacity: 2, floor: 1,
    roomNumber: "1", rentAmount: 10, scheduledDate: day(1), dueDate: day(1), invoiceNumber: oid(), phoneNumber: "0700000000", isOnDuty: true,
    staffId: oid(), bio: "B",
  };
  for (const [, name, plural] of text.matchAll(/\b([a-z]\w*?)Id(s?)\b/g)) {
    if (/^(company|tenant|store|school|business|authorizedCompany)$/i.test(name) || !new RegExp(`\\b${name}Id${plural}\\b`).test(text)) continue;
    const model = ID_ALIAS[`${route.split("/")[0]}:${name}`] || ID_ALIAS[name] || name;
    if (!models.has(model)) continue;
    const value = await make(target, model);
    body[`${name}Id${plural}`] = plural ? [value] : value;
  }
  // "@model" stands for the id of that record.
  const fill = async (v: any): Promise<any> => {
    if (typeof v === "string" && v.startsWith("@")) return make(target, v.slice(1));
    if (Array.isArray(v)) return Promise.all(v.map(fill));
    if (!v || typeof v !== "object") return v;
    return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await fill(x)])));
  };
  // Other names a handler might take the company from.
  for (const key of ["schoolId", "tenantId", "businessId", "company", "companySlug", "adminSlug", "slug"]) {
    if (new RegExp(`\\b${key}\\b`).test(text)) body[key] = /slug/i.test(key) ? target.slug : target.id;
  }
  return { ...body, ...(await fill(EXTRA_BODY[route] || {})) };
}
const EXTRA_BODY: Record<string, any> = {
  "library/acquisitions": { status: "Received" },
  "library/books": { author: "A" },
  "library/returns": { author: "A" },
  "library/issuance": { dueDate: "2030-01-01" },
  "library/members": { type: "STUDENT", memberId: undefined },
  "library/suppliers": { contactEmail: "supplier@example.com" },
  "hostel/allocate": { educatorId: undefined, endDate: undefined },
  "hostel/blocks": { id: "@hostelBlock", type: "BOYS" },
  "hostel/infrastructure": { entity: "ROOM", id: "@hostelRoom", data: { blockId: "@hostelBlock", roomNumber: "9", type: "SINGLE", capacity: 2, floor: 1 } },
  "hostel/maintenance": { priority: "LOW", reportedBy: "@user" },
  "hostel/maintenance/new": { priority: "LOW" },
  "hostel/rooms": { type: "SINGLE" },
  "hostel/visitors": { id: "@hostelVisitor" },
  "property/blocks": { id: "@hostelBlock", type: "STUDIO" },
  "property/deposits": { id: "@propertyDeposit" },
  "property/expenses": { id: "@propertyExpense", maintenanceId: "@hostelMaintenanceRequest", category: "REPAIRS", status: "APPROVED" },
  "property/infrastructure": { entity: "ROOM", id: "@hostelRoom", data: { blockId: "@hostelBlock", roomNumber: "9", type: "SINGLE", capacity: 2, floor: 1 } },
  "property/inspections": { id: "@propertyInspection" },
  "property/maintenance/new": { priority: "LOW" },
  "property/owners": { id: "@propertyOwner" },
  "property/residents/[id]": { status: "ACTIVE" },
  "property/rooms": { type: "SINGLE" },
  "store-categories": { id: "@storeCategory", categoryId: "@productCategory", displayName: "D" },
  "store-categories/[id]": { categoryId: "@productCategory", displayName: "D" },
  "reorder-store-categories": { categories: [{ id: "@storeCategory", sortOrder: 5 }] },
  "my-market-place/bulk-create": { listings: [{ id: "@marketplaceListings", name: "N", subCategory: {}, productId: "@product" }] },
  "post-market-list": { id: "@marketplaceListings", productCategoryId: "@productCategory", sellingPrice: 5 },
  "post-product": { id: "@product", productCategoryId: "@productCategory", sellingPrice: 5, costPrice: 1, quantity: 3, location: undefined, status: undefined, bedrooms: undefined },
  "marketplace/link": { action: "LINK", listingId: "@marketplaceListings", productId: "@product" },
  "inventory/adjust": { productId: "@product", movementType: "RESTOCK", quantity: 1, reason: "R", action: "UPDATE_REORDER_THRESHOLD", reorderThreshold: 4 },
  "inventory/audit": { items: [{ productId: "@product", countedStock: 4, systemStock: 1, name: "N" }], stage: "COMPLETED" },
  "post-restock": { productId: "@product", quantity: 2, damaged: 0, action: "RESTOCK", salesAgentId: undefined },
  "procurement/purchase-orders": { items: [{ productId: "@product", marketplaceListingId: "@marketplaceListings", quantityOrdered: 1, unitCost: 2, description: "D" }] },
  "procurement/purchase-orders/[id]": { action: "RECEIVE_GOODS" },
  quotations: { customerName: "C", items: [{ productId: "@product", marketplaceListingId: "@marketplaceListings", description: "D", quantity: 1, unitPrice: 2 }] },
  "quotations/[id]": { items: [{ productId: "@product", marketplaceListingId: "@marketplaceListings", description: "D", quantity: 1, unitPrice: 2 }] },
  suppliers: { id: "@supplier" },
  "staff/[id]": { jobTitle: "Clerk" },
  events: { startDateTime: "2030-01-01", organizerId: "@user" },
  "projects/bulk": { ids: ["@project"], action: "ARCHIVE" },
  "project-members": { projectId: "@project", userId: "@user", role: "R" },
  "project-members/[id]": { role: "R" },
  "nonprofit/volunteers": { action: "ASSIGN_VOLUNTEER", volunteerId: "@volunteerProfile", opportunityId: "@volunteerOpportunity" },
  "calendar-services": { orderItemId: "@orderItem", orderId: undefined, status: "PROCESSING", riderId: undefined },
  "marketplace-gh/[id]": { showOnGhuba: false },
  attendees: { attendeeId: "@eventTicketAttendee", checkInStatus: "CHECKED_IN" },
  "event-attendees": { attendeeId: "@eventTicketAttendee", checkInStatus: "CHECKED_IN" },
  "check-in/[registrationId]": { status: "ATTENDED" },
  "check-in": { registrationId: "@eventTicketAttendee", status: "ATTENDED" },
  "events/[id]/staff": { kind: "ISSUE", title: "T" },
  "events/[id]/tickets/[ticketId]": { price: 5 },
  "check-in/scan": { code: "@eventTicketAttendee" },
  "event-orders/[id]/status": { status: "REFUNDED" },
  "event-registrations": { userId: "@user", eventId: "@event", status: "REGISTERED" },
  "events/[id]/tickets": { quantityTotal: 5, price: 5, ticketType: "PAID" },
  "travel-bookings": { totalPrice: 5 },
  "travel-departures": { departureDate: "2030-01-01", totalCapacity: 5 },
  "travel-packages": { imageUrl: "u" },
  "promotion-discount": { code: "P1", discountValue: 5, discountType: "PERCENTAGE" },
  "company-locations": { locationId: "@location" },
  "locations/[id]": { parentId: undefined },
  locations: { slug: undefined, parentId: undefined },
  "galleries-items": { id: "@galleryItem", galleryId: "@gallery", images: [{ url: "u" }] },
  "galleries-items/reorder": { galleryId: "@gallery", orderedIds: ["@galleryItem"] },
  "media/jobs/[jobId]": { action: "retry" },
  "media-featured-picks": { id: "@video", type: "Video", isFeatured: true },
  podcasts: { audioUrl: "u", duration: 5, episodeNumber: 1, releaseDate: "2026-01-01", creatorId: "x", creatorType: "company", categories: ["@productCategory"] },
  "podcasts/[id]": { duration: 5, categories: ["@productCategory"] },
  sponsors: { companyName: "C", contactName: "N", contactEmail: "c@example.com", websiteUrl: "https://example.com" },
  "fees/batch": { targetType: "CLASS", targetValue: "@classroom" },
  clients: { clientId: "@client" },
  "marketing/email/broadcast": { subject: "S", bodyText: "B", filter: "CUSTOM", customEmails: ["x@example.com"] },
  "whatsapp/broadcasts": { templateId: "@whatsAppTemplate", audienceSegment: "CUSTOM_LIST", customNumbers: ["0700000000"] },
  "whatsapp/messages": { conversationId: "@whatsAppConversation", text: "Hi", message: "Hi" },
  "whatsapp/messages/send": { conversationId: "@whatsAppConversation", text: "Hi", message: "Hi" },
  "email/messages/bulk": { threadIds: ["@emailThread"], action: "TRASH" },
  "email/messages/send": { to: ["x@example.com"], htmlBody: "B", threadId: "@emailThread", accountId: "@emailAccount" },
  "email/threads/[id]/notes": { content: "N", note: "N", body: "N" },
  leads: { phone: "0711111111" },
  "leads/bulk": { leadIds: ["@lead"], action: "TAG", tag: "x" },
  "leads/[id]/tasks": { taskId: "@leadTask", title: "T" },
  "leads/convert": { leadId: "@lead" },
  "outreach/send-direct": { leadId: "@lead", recipient: "x@example.com", channel: "EMAIL", contentBody: "B" },
  "nonprofit/beneficiaries": { action: "UPDATE_CASE", beneficiaryId: "@beneficiary" },
  "nonprofit/members": { id: "@nonprofitMember" },
  "nonprofit/groups": { groupId: "@communityGroup" },
  "automotive/financing": { id: "@financingApplication", offerContractId: "@offerContract" },
  "automotive/trade-ins": { id: "@tradeInAppraisal", offerContractId: "@offerContract" },
  "automotive/deals/[offerId]/payments": { kind: "DEPOSIT", amount: 1, method: "MPESA" },
  "automotive/status": { listingId: "@marketplaceListings", status: "SOLD" },
  "deliveries/[deliveryId]/status": { status: "IN_TRANSIT" },
  "deliveries/route-plan": { vehicleId: "@transportVehicle", deliveryIds: ["@delivery"] },
  deliveries: { pickupAddress: "A", deliveryAddress: "B", customerName: "C", customerContact: "0700000000", orderIds: ["@customerOrder"], riderId: undefined },
  shipments: { pickupAddress: "A", deliveryAddress: "B" },
  "transport/fuel": { liters: 5, cost: 5, vehicleId: "@transportVehicle" },
  "transport/incidents": { id: "@transportIncident", type: "BREAKDOWN", severity: "LOW" },
  "transport/routes": { startPoint: "A", endPoint: "B" },
  appointments: { userId: "@user", doctorId: "@doctor", service: "S", time: "10:00", status: "PENDING" },
  "health-emr": { id: "@clinicalEncounter", patientId: "@patient", patientUserId: undefined },
  "health-lab": { id: "@labOrder", patientId: "@patient", patientUserId: undefined, testName: "T" },
  "health-referrals": { id: "@referral", patientId: "@patient", patientUserId: undefined, reason: "R" },
  "health-inventory": { id: "@inventoryItem", sku: "S", stock: 1, sellingPrice: 1, costPrice: 1 },
  "health-queue": { appointmentId: "@appointment", status: "CONFIRMED" },
  prescriptions: { medication: "M", dosage: "D", instructions: "I", issuedDate: "2026-01-01" },
  "health-services": { price: 5, duration: 30 },
  expenses: { expenseId: undefined, status: "Paid" },
  invoices: { items: [{ productId: "@product", marketplaceListingId: "@marketplaceListings", quantity: 1, unitPrice: 5 }], orderId: "@customerOrder" },
  "invoices/[id]": { items: [{ productId: "@product", marketplaceListingId: "@marketplaceListings", quantity: 1, unitPrice: 5 }] },
  "procurement/bills": { billId: "@supplierBill", amount: 0.5 },
  "rider-payouts": { orderId: "@customerOrder", amount: 1, riderPhone: "0700000000" },
  "etims/credit-note": { originalInvoiceId: "@eTIMSInvoice", reason: "R" },
  "fees/batch-apply": { targetType: "CLASS", targetValue: "@classroom", academicYear: "2026", term: "1" },
  donations: { donorId: "@donor" },
  donors: { userId: "@user" },
  testimonials: { quote: "Q", authorId: "@user" },
  faqs: { question: "Q", answer: "A" },
  cases: { clientId: "@client", caseNumber: "C1" },
  "finance-contracts": { id: "@legalContract", clientId: "@client", documentId: "@document" },
  "finance-compliance": { id: "@complianceObligation", framework: "F" },
  "finance/accounts": { id: "@chartOfAccount", code: "9999", type: "ASSET" },
  "finance/budgets": { id: "@budget", allocatedAmount: 5 },
  "finance/journals": { id: "@journalEntry", action: "POST", lines: [{ accountId: "@chartOfAccount", debit: 1 }, { accountId: "@chartOfAccount", credit: 1 }] },
  "finance/retainers": { clientId: "@client", action: "DEPOSIT" },
  staff: { jobTitle: "Clerk", department: "D", roleId: undefined },
  "staff/invite": { jobTitle: "Clerk", department: "D", roleId: undefined },
  roles: { permissions: ["orders.view"] },
  "share-login-code": { targetType: "STAFF", targetId: "@staffProfile" },
  "commission-rates": { id: "@commissionRate", commissionType: "COST", rate: 5, appliesTo: "PRODUCT", targetId: "@product" },
  "leave/create": { userId: "@user", type: "ANNUAL" },
  "leave/freeze": { label: "L" },
  "leave/policy": { policies: [{ type: "ANNUAL", days: 10 }] },
  leave: { requestId: "@leaveRequest", status: "APPROVED" },
  "payroll/approve": { isLocked: true },
  "payroll/update-salary": { staffId: "@staffProfile", salary: 100 },
  performance: { employeeId: "@user", staffId: undefined, reviewerId: "@user" },
  "staff/performance": { employeeId: "@user", staffId: undefined, reviewerId: "@user" },
  "store-packages/entitlements": { action: "REVOKE", reason: "R" },
};

async function call(handler: any, method: string, route: string, params: Record<string, string>, token: string, body: any, query: Record<string, string> = {}) {
  const address = `/api/admin/${route}`.replace(/\[(\w+)\]/g, (_, k) => params[k]);
  const req = new NextRequest(`http://localhost${address}?${new URLSearchParams(query)}`, {
    method,
    ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
    headers: { "Content-Type": "application/json", authorization: `Bearer ${token}` },
  });
  const res = await handler(req, { params: Promise.resolve(params) });
  return { status: res.status as number, text: (await res.text()) as string };
}

/** Every stored record that belongs to `company` or was made for it, as text. */
async function snapshot(company: Company): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  await Promise.all(
    [...company.made].map(async ([model, id]) => out.set(`${model} ${id}`, JSON.stringify(await (prisma as any)[model].findUnique({ where: { id } })))),
  );
  return out;
}

/** Records of any other company that point at one of these ids, and records added to these companies. */
async function strayRecords(idToRoute: Map<string, string>, fixtures: Set<string>): Promise<string[]> {
  const stray = new Set<string>();
  const scan = async ([model, meta]: [string, any]) => {
    // Written for every caller, or created on first read.
    if (/^(sync|auditLog|routeAccess|monitoring|generatedDocumentLog|notification$|emailUsage|emailCreditTransaction|storeSettlementBalance|storeDeliveryConfig|whatsAppAIConfig|aICreditTransaction|role$|staffProfile$|user$)|settings$/i.test(model)) return;
    const fields = meta.fields.filter((f: any) => f.kind === "scalar" && f.type === "String" && /Ids?$|^id$/.test(f.name)).map((f: any) => f.name);
    const rows: any[] = await (prisma as any)[model].findMany({ select: Object.fromEntries(fields.map((f: string) => [f, true])) }).catch(() => []);
    for (const row of rows) {
      if (fixtures.has(row.id)) continue;
      for (const field of fields) {
        const hit = field !== "id" && [row[field]].flat().find((v) => idToRoute.has(v));
        if (hit) stray.add(`${idToRoute.get(hit)}: left ${model}.${field} pointing at our records`);
      }
    }
  };
  await Promise.all([...models].map(scan));
  return [...stray];
}

const failures: string[] = [];
const fail = (what: string) => failures.push(what);
let calls = 0;
const idToRoute = new Map<string, string>();
const fixtures = new Set<string>();

async function checkRoute(route: string, anyOf: string[]) {
  const file = path.join("app/api/admin", route, "route.ts");
  if (!fs.existsSync(file)) return fail(`${route}: no such route`);
  const api = require(path.resolve(file));
  const text = source(route);
  const open = METHODS.filter((m) => PUBLIC.has(`${m} ${route}`) || PLATFORM_ONLY.has(`${m} ${route}`)).length;
  const wrapped = (text.match(/withApiHandler(<[^>]*>)?\(/g) || []).length - open;
  if (!OWN_CHECK.test(route) && !CHECKS_INSIDE.has(route) && wrapped > (text.match(/\brequire(d|All)Permissions:/g) || []).length) {
    fail(`${route}: a method has no requiredPermissions`);
  }
  // Two companies of its own, so routes can be checked side by side.
  const [ours, theirs] = await Promise.all([makeCompany("OURSECRET"), makeCompany("THEIRS")]);
  if (route.startsWith("fitness")) ours.bookingType = theirs.bookingType = "PERSONAL_TRAINING";

  const params: Record<string, string> = {};
  const theirParams: Record<string, string> = {};
  const dynamic: Array<[string, string]> = [];
  let prefix = "";
  for (const part of route.split("/")) {
    prefix += (prefix ? "/" : "") + part;
    const key = part.match(/^\[(\w+)\]$/)?.[1];
    if (!key) continue;
    if (key === "slug") {
      params.slug = ours.slug;
      theirParams.slug = theirs.slug;
    } else if (FIXED_PARAM[key]) {
      params[key] = theirParams[key] = FIXED_PARAM[key];
    } else if (OWN_CHECK.test(route)) {
      params[key] = theirParams[key] = oid();
    } else if (ROUTE_MODEL[route] || PARAM_MODEL[prefix]) {
      const model = ROUTE_MODEL[route] || PARAM_MODEL[prefix];
      dynamic.push([key, model]);
      params[key] = await make(ours, model);
      theirParams[key] = await make(theirs, model);
    } else return fail(`${prefix}: add its model to PARAM_MODEL`);
  }
  const body = await bodyFor(route, ours);
  const [nobody, outsider, insider] = await Promise.all([
    staff(ours, ["dashboard.view"]),
    staff(theirs, ALL_PERMISSION_IDS as string[]),
    staff(ours, anyOf),
  ]);
  for (const id of ours.made.values()) fixtures.add(id);
  for (const id of [ours.id, ...ours.made.values()]) idToRoute.set(id, route);

  for (const method of METHODS.filter((m) => api[m] && !PUBLIC.has(`${m} ${route}`))) {
    const name = `${method} ${route}`;
    const line: number[] = [];
    type Result = { status: number; text: string };
    const expect = async (what: string, ok: (r: Result) => boolean, p: any, token: string, b: any, query?: any) => {
      calls++;
      let r = await call(api[method], method, route, p, token, b, query);
      // On a new database, creating a collection can abort a transaction that is already open.
      if (r.status === 500) r = await call(api[method], method, route, p, token, b, query);
      line.push(r.status);
      if (r.text.includes(HASH)) fail(`${name}: the answer contains a password hash`);
      if (!ok(r)) fail(`${name}: ${what}, got ${r.status} ${r.text.slice(0, 160)}`);
    };
    // Everyone may see and move the tasks given to them. Someone with none gets an empty list, never the store's tasks.
    const ownWork = route === "tasks" && ["GET", "PATCH"].includes(method);
    if (ownWork) await expect("staff see only their own work", (r) => r.status < 500 && !r.text.includes(ours.mark) && (method === "GET" || r.status >= 400), params, nobody, body);
    else await expect("staff without the permission must get 403", (r) => r.status === 403, params, nobody, body);
    await expect("another company's staff must get 403", (r) => r.status === 403, params, outsider, { ...body, companyId: ours.id }, { companyId: ours.id });

    if (!OWN_CHECK.test(route)) {
      const before = await snapshot(ours);
      const quiet = (r: Result) => (SHARED.has(route) || !r.text.includes(ours.mark)) && r.status < 500;
      // Their own company, our record ids: first in the path, then only in the body or query.
      if (dynamic.length) {
        await expect("our record in the path must be refused", (r) => quiet(r) && r.status >= 400, { ...params, ...(params.slug ? { slug: theirs.slug } : {}) }, outsider, body);
      }
      if (method !== "DELETE") await expect("our ids in the body must not reach our data", quiet, theirParams, outsider, body);
      const ids = Object.fromEntries(Object.entries(body).filter(([k, v]) => /(Id|^id|slug|company)$/i.test(k) && typeof v === "string")) as Record<string, string>;
      if (Object.keys(ids).length) await expect("our ids in the query must not reach our data", quiet, theirParams, outsider, body, ids);
      const after = await snapshot(ours);
      for (const [key, value] of before) if (after.get(key) !== value) fail(`${name}: another company's staff changed our ${key.split(" ")[0]}`);

      if (method === "GET") {
        await expect("staff with the permission can read", (r) => r.status === 200 || (NO_FILE.has(route) && r.status !== 403 && r.status < 501), params, insider, body, { ...ids, ...params, ...EXTRA_QUERY[route], companyId: ours.id });
      } else {
        await expect("staff with the permission can use it", (r) => (r.status === 403) === PLATFORM_ONLY.has(name), theirParams, outsider, await bodyFor(route, theirs));
        // A delete removes the record this route is tested with.
        for (const [key, model] of dynamic) {
          if (await (prisma as any)[model].count({ where: { id: theirParams[key] } })) continue;
          theirs.made.delete(model);
          theirParams[key] = await make(theirs, model);
        }
      }
    }
    console.log(`CALL ${name}: ${line.join(" ")} (${Math.round(process.uptime())}s)`);
  }
}

async function main() {
  const only = new RegExp(process.argv.slice(2).find((a) => !a.startsWith("-")) || ".");
  const queue = STAFF_API_POLICIES.flatMap((p) => p.paths.map((route) => ({ route, anyOf: p.anyOf as string[] }))).filter((r) => only.test(r.route));
  const total = queue.length;
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { route, anyOf } = next;
      await checkRoute(route, anyOf).catch((e) => fail(`${route}: ${String(e?.message || e).slice(-300)}`));
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  (await strayRecords(idToRoute, fixtures)).forEach(fail);

  failures.forEach((f) => report(`FAIL  ${f}`));
  report(`\n=== ${total} routes, ${calls} calls, ${failures.length} failed, ${Math.round(process.uptime())}s ===`);
  await prisma.$disconnect();
  process.exit(failures.length || !total ? 1 : 0);
}
main().catch((e) => {
  report(e);
  process.exit(1);
});
