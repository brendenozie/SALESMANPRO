import prisma from "@/server/db/prismadb";
import { getUnifiedGhubaCategories } from "@/lib/marketplace/ghubaCategoriesService";

interface SnapshotQuerySpec {
  key: string;
  delegates: string[];
  take?: number;
  orderByField?: string;
  include?: Record<string, any>;
  includeGlobal?: boolean;
}

const UNIVERSAL_SPECS: SnapshotQuerySpec[] = [
  // Core Store / Org / Finance
  {
    key: "categories",
    delegates: ["storeCategory", "StoreCategory"],
    take: 300,
    include: {
      category: {
        select: {
          id: true,
          name: true,
          slug: true,
          image: true,
          icon: true,
          allBrands: true,
          tags: true,
          subcategories: true,
          attributes: true,
        },
      },
    },
  },
  { key: "productCategories", delegates: ["productCategory", "ProductCategory"], take: 500, includeGlobal: true },
  {
    key: "branches",
    delegates: ["companyLocation", "CompanyLocation"],
    take: 150,
    include: { location: true },
  },
  { key: "locations", delegates: ["locations", "Locations", "location"], take: 150 },
  { key: "staff", delegates: ["staffProfile", "StaffProfile"], take: 300 },
  { key: "salesAgents", delegates: ["salesAgent", "SalesAgent"], take: 200 },
  { key: "users", delegates: ["user", "User"], take: 300 },
  { key: "roles", delegates: ["role", "Role"], take: 150 },
  { key: "suppliers", delegates: ["supplier", "Supplier"], take: 300 },
  { key: "purchaseOrders", delegates: ["purchaseOrder", "PurchaseOrder"], take: 250 },
  { key: "expenses", delegates: ["expense", "Expense"], take: 300 },
  { key: "invoices", delegates: ["invoice", "Invoice"], take: 300 },
  { key: "quotations", delegates: ["quotation", "Quotation"], take: 250 },
  { key: "payments", delegates: ["payment", "Payment"], take: 300 },
  { key: "promotions", delegates: ["promotion", "Promotion", "promotionDiscount"], take: 200 },
  { key: "clients", delegates: ["client", "Client"], take: 300 },
  { key: "leads", delegates: ["lead", "Lead"], take: 300 },
  { key: "tasks", delegates: ["task", "Task"], take: 300 },
  { key: "assets", delegates: ["asset", "Asset"], take: 250 },
  { key: "chartOfAccounts", delegates: ["chartOfAccount", "ChartOfAccount"], take: 250 },
  { key: "budgets", delegates: ["budget", "Budget"], take: 150 },
  { key: "staffSchedules", delegates: ["staffSchedule", "StaffSchedule"], take: 250 },
  { key: "staffAttendance", delegates: ["staffAttendanceRecord", "StaffAttendanceRecord"], take: 250 },
  { key: "leaveRequests", delegates: ["leaveRequest", "LeaveRequest"], take: 200 },
  { key: "payroll", delegates: ["staffPayroll", "StaffPayroll", "payrollRecord"], take: 200 },

  // Blogs, Writers, Media & Website CMS
  { key: "blogs", delegates: ["blog", "Blog"], take: 250 },
  { key: "seoBlogs", delegates: ["seoBlog", "SeoBlog"], take: 250 },
  { key: "writers", delegates: ["writer", "Writer"], take: 150 },
  { key: "podcasts", delegates: ["podcast", "Podcast"], take: 200 },
  { key: "newsletters", delegates: ["newsletterCampaign", "NewsletterCampaign"], take: 200 },
  { key: "subscribers", delegates: ["newsletterSubscriber", "NewsletterSubscriber"], take: 300 },
  { key: "faqs", delegates: ["fAQ", "faq", "FAQ"], take: 200 },
  { key: "testimonials", delegates: ["testimonial", "Testimonial"], take: 200 },
  { key: "galleries", delegates: ["gallery", "Gallery"], take: 150 },
  { key: "banners", delegates: ["banner", "Banner"], take: 150 },
  { key: "policies", delegates: ["policy", "Policy"], take: 100 },
  { key: "pages", delegates: ["websitePage", "WebsitePage"], take: 150 },
  { key: "announcements", delegates: ["announcement", "Announcement"], take: 200 },
  { key: "videos", delegates: ["video", "Video"], take: 200 },
  { key: "photos", delegates: ["photo", "Photo"], take: 200 },
  { key: "contents", delegates: ["content", "Content"], take: 200 },

  // Services, Bookings, Job Cards, Events & Support
  { key: "services", delegates: ["service", "Service"], take: 300 },
  { key: "serviceAddons", delegates: ["serviceAddon", "ServiceAddon"], take: 250 },
  { key: "serviceResources", delegates: ["serviceResource", "ServiceResource"], take: 200 },
  { key: "serviceRecurrenceRules", delegates: ["serviceRecurrenceRule", "ServiceRecurrenceRule"], take: 200 },
  { key: "bookings", delegates: ["serviceBooking", "ServiceBooking", "booking", "Booking"], take: 300 },
  { key: "appointments", delegates: ["appointment", "Appointment"], take: 300 },
  { key: "jobCards", delegates: ["serviceJobCard", "ServiceJobCard"], take: 250 },
  { key: "events", delegates: ["event", "Event"], take: 200 },
  { key: "tickets", delegates: ["eventTicket", "EventTicket"], take: 250 },
  { key: "eventRegistrations", delegates: ["eventRegistration", "EventRegistration"], take: 250 },
  { key: "supportCategories", delegates: ["supportCategory", "SupportCategory"], take: 150 },
  { key: "supportTickets", delegates: ["supportTicket", "SupportTicket"], take: 250 },

  // Retail, Inventory, Finance, Compliance & Store Config (Audit Gap Closure)
  { key: "variants", delegates: ["variant", "Variant"], take: 500 },
  { key: "inventoryItems", delegates: ["inventoryItem", "InventoryItem"], take: 500 },
  { key: "stockAllocations", delegates: ["stockAllocation", "StockAllocation"], take: 400 },
  { key: "stockTransfers", delegates: ["stockTransfer", "StockTransfer"], take: 250 },
  { key: "stockTransferItems", delegates: ["stockTransferItem", "StockTransferItem"], take: 400 },
  { key: "orderItems", delegates: ["orderItem", "OrderItem"], take: 500 },
  { key: "purchaseOrderItems", delegates: ["purchaseOrderItem", "PurchaseOrderItem"], take: 400 },
  { key: "quotationItems", delegates: ["quotationItem", "QuotationItem"], take: 400 },
  { key: "invoiceItems", delegates: ["invoiceItem", "InvoiceItem"], take: 400 },
  { key: "collections", delegates: ["collection", "Collection"], take: 200 },
  { key: "marketplaceListings", delegates: ["marketplaceListings", "MarketplaceListings"], take: 400 },
  { key: "posSessions", delegates: ["posSession", "PosSession"], take: 200 },
  { key: "posMpesaTransactions", delegates: ["posMpesaTransaction", "PosMpesaTransaction"], take: 300 },
  { key: "returns", delegates: ["return", "Return"], take: 250 },
  { key: "customerCreditAccounts", delegates: ["customerCreditAccount", "CustomerCreditAccount"], take: 300 },
  { key: "creditTransactions", delegates: ["creditTransaction", "CreditTransaction"], take: 300 },
  { key: "loyaltyTransactions", delegates: ["loyaltyTransaction", "LoyaltyTransaction"], take: 300 },
  { key: "paymentSettings", delegates: ["paymentSettings", "PaymentSettings"], take: 50 },
  { key: "kraConfigurations", delegates: ["kraConfiguration", "KraConfiguration"], take: 50 },
  { key: "etimsInvoices", delegates: ["eTIMSInvoice", "ETIMSInvoice", "etimsInvoice"], take: 300 },
  { key: "journalEntries", delegates: ["journalEntry", "JournalEntry"], take: 300 },
  { key: "journalLines", delegates: ["journalLine", "JournalLine"], take: 500 },
  { key: "supplierPayments", delegates: ["supplierPayment", "SupplierPayment"], take: 250 },
  { key: "directPayLinks", delegates: ["directPayLink", "DirectPayLink"], take: 200 },
  { key: "companySettings", delegates: ["companySettings", "CompanySettings"], take: 20 },
  { key: "documentTemplates", delegates: ["documentTemplateSetting", "DocumentTemplateSetting"], take: 100 },
  { key: "storePrinters", delegates: ["storePrinter", "StorePrinter"], take: 100 },
  { key: "storePrinterAssignments", delegates: ["storePrinterAssignment", "StorePrinterAssignment"], take: 100 },
  { key: "emailTemplates", delegates: ["emailTemplate", "EmailTemplate"], take: 150 },
  { key: "smsConfigurations", delegates: ["smsConfiguration", "SmsConfiguration"], take: 50 },
  { key: "whatsappTemplates", delegates: ["whatsAppTemplate", "WhatsAppTemplate"], take: 150 },
  { key: "staffLeaves", delegates: ["staffLeave", "StaffLeave"], take: 200 },
  { key: "staffPerformanceReviews", delegates: ["staffPerformanceReview", "StaffPerformanceReview"], take: 200 },
  { key: "leavePolicies", delegates: ["leavePolicy", "LeavePolicy"], take: 100 },
  { key: "deliveries", delegates: ["delivery", "Delivery"], take: 300 },
  { key: "deliveryRequests", delegates: ["deliveryRequest", "DeliveryRequest"], take: 300 },
  { key: "deliveryStops", delegates: ["deliveryStop", "DeliveryStop"], take: 400 },
  { key: "deliveryProofs", delegates: ["deliveryProof", "DeliveryProof"], take: 300 },
  { key: "riderProfiles", delegates: ["riderProfile", "RiderProfile"], take: 200 },
];

const SCHOOL_SPECS: SnapshotQuerySpec[] = [
  { key: "students", delegates: ["student", "Student"], take: 400 },
  { key: "teachers", delegates: ["educator", "Educator"], take: 250 },
  { key: "parents", delegates: ["parent", "Parent"], take: 400 },
  { key: "academicYears", delegates: ["academicYear", "AcademicYear"], take: 100 },
  { key: "terms", delegates: ["term", "Term"], take: 100 },
  { key: "academicLevels", delegates: ["academicLevel", "AcademicLevel"], take: 150 },
  { key: "classrooms", delegates: ["classroom", "Classroom"], take: 200 },
  { key: "courses", delegates: ["course", "Course"], take: 250 },
  { key: "departments", delegates: ["department", "Department"], take: 150 },
  { key: "exams", delegates: ["exam", "Exam"], take: 250 },
  { key: "examCategories", delegates: ["examCategory", "ExamCategory"], take: 100 },
  { key: "feeItems", delegates: ["feeItem", "FeeItem"], take: 250 },
  { key: "attendance", delegates: ["attendanceRecord", "AttendanceRecord"], take: 300 },
  { key: "grades", delegates: ["grade", "Grade"], take: 300 },
  { key: "libraryBooks", delegates: ["libraryBook", "LibraryBook"], take: 300 },
  { key: "libraryMembers", delegates: ["libraryMember", "LibraryMember"], take: 300 },
  { key: "transportVehicles", delegates: ["transportVehicle", "TransportVehicle"], take: 100 },
  { key: "transportRoutes", delegates: ["transportRoute", "TransportRoute"], take: 150 },
  { key: "transportDrivers", delegates: ["transportDriver", "TransportDriver"], take: 150 },
  { key: "transportShifts", delegates: ["transportShift", "TransportShift"], take: 250 },
  { key: "classSchedules", delegates: ["classSchedule", "ClassSchedule"], take: 250 },
  { key: "feeStructures", delegates: ["feeStructure", "FeeStructure"], take: 150 },
  { key: "feeStructureItems", delegates: ["feeStructureItem", "FeeStructureItem"], take: 300 },
  { key: "studentFeeRecords", delegates: ["studentFeeRecord", "StudentFeeRecord"], take: 400 },
  { key: "studentAcademicLevels", delegates: ["studentAcademicLevel", "StudentAcademicLevel"], take: 400 },
  { key: "courseEnrollments", delegates: ["courseEnrollment", "CourseEnrollment"], take: 400 },
  { key: "courseAcademicLevels", delegates: ["courseAcademicLevel", "CourseAcademicLevel"], take: 300 },
  { key: "courseCertificates", delegates: ["courseCertificate", "CourseCertificate"], take: 300 },
  { key: "lessons", delegates: ["lesson", "Lesson"], take: 300 },
  { key: "schoolFeePaymentLinks", delegates: ["schoolFeePaymentLink", "SchoolFeePaymentLink"], take: 300 },
  { key: "libraryCategories", delegates: ["libraryCategory", "LibraryCategory"], take: 150 },
  { key: "libraryAcquisitions", delegates: ["libraryAcquisition", "LibraryAcquisition"], take: 250 },
  { key: "libraryIssuances", delegates: ["libraryIssuance", "LibraryIssuance"], take: 300 },
  { key: "libraryReservations", delegates: ["libraryReservation", "LibraryReservation"], take: 250 },
  { key: "libraryFines", delegates: ["libraryFine", "LibraryFine"], take: 250 },
];

const HEALTHCARE_SPECS: SnapshotQuerySpec[] = [
  { key: "doctors", delegates: ["doctor", "Doctor"], take: 200 },
  { key: "patients", delegates: ["patient", "Patient"], take: 400 },
  { key: "clinicalEncounters", delegates: ["clinicalEncounter", "ClinicalEncounter"], take: 300 },
  { key: "prescriptions", delegates: ["prescription", "Prescription"], take: 300 },
  { key: "diagnoses", delegates: ["diagnosis", "Diagnosis"], take: 300 },
  { key: "labOrders", delegates: ["labOrder", "LabOrder"], take: 250 },
  { key: "patientInvoices", delegates: ["patientInvoices", "PatientInvoices"], take: 300 },
  { key: "referrals", delegates: ["referral", "Referral"], take: 200 },
  { key: "serviceQueue", delegates: ["serviceQueueTicket", "ServiceQueueTicket"], take: 200 },
];

const HOSPITALITY_SPECS: SnapshotQuerySpec[] = [
  { key: "restaurantAreas", delegates: ["restaurantArea", "RestaurantArea"], take: 100 },
  { key: "restaurantTables", delegates: ["restaurantTable", "RestaurantTable"], take: 200 },
  { key: "tableSessions", delegates: ["tableSession", "TableSession"], take: 300 },
  { key: "reservations", delegates: ["restaurantReservation", "RestaurantReservation"], take: 250 },
  { key: "ingredients", delegates: ["restaurantIngredient", "RestaurantIngredient"], take: 300 },
  { key: "recipes", delegates: ["recipeItem", "RecipeItem"], take: 300 },
];

const PROPERTY_SPECS: SnapshotQuerySpec[] = [
  { key: "properties", delegates: ["property", "Property"], take: 300 },
  { key: "propertyCategories", delegates: ["propertyCategory", "PropertyCategory"], take: 100 },
  { key: "propertyTypes", delegates: ["propertyType", "PropertyType"], take: 100 },
  { key: "propertyOwners", delegates: ["propertyOwner", "PropertyOwner"], take: 200 },
  { key: "propertyLeases", delegates: ["propertyLease", "PropertyLease"], take: 250 },
  { key: "propertyDeposits", delegates: ["propertyDeposit", "PropertyDeposit"], take: 250 },
  { key: "propertyExpenses", delegates: ["propertyExpense", "PropertyExpense"], take: 250 },
  { key: "propertyInspections", delegates: ["propertyInspection", "PropertyInspection"], take: 200 },
  { key: "tenantAccessWhitelist", delegates: ["tenantAccessWhitelist", "TenantAccessWhitelist"], take: 300 },
  { key: "showings", delegates: ["showing", "Showing"], take: 200 },
  { key: "inquiries", delegates: ["inquiry", "Inquiry"], take: 250 },
  { key: "hostelBlocks", delegates: ["hostelBlock", "HostelBlock"], take: 150 },
  { key: "hostelRooms", delegates: ["hostelRoom", "HostelRoom"], take: 300 },
  { key: "hostelAllocations", delegates: ["hostelAllocation", "HostelAllocation"], take: 300 },
  { key: "hostelMembers", delegates: ["hostelMember", "HostelMember"], take: 300 },
  { key: "hostelFees", delegates: ["hostelFee", "HostelFee"], take: 250 },
  { key: "hostelStaff", delegates: ["hostelStaff", "HostelStaff"], take: 150 },
  { key: "hostelVisitors", delegates: ["hostelVisitor", "HostelVisitor"], take: 250 },
];

const FITNESS_TRAVEL_NONPROFIT_SPECS: SnapshotQuerySpec[] = [
  { key: "membershipPlans", delegates: ["membershipPlan", "MembershipPlan"], take: 150 },
  { key: "fitnessMemberships", delegates: ["fitnessMembership", "FitnessMembership"], take: 300 },
  { key: "gymCheckIns", delegates: ["gymCheckIn", "GymCheckIn"], take: 300 },
  { key: "trainingPlans", delegates: ["fitnessTrainingPlan", "FitnessTrainingPlan"], take: 200 },
  { key: "fitnessAssessments", delegates: ["fitnessAssessment", "FitnessAssessment"], take: 250 },
  { key: "fitnessEntitlements", delegates: ["fitnessEntitlement", "FitnessEntitlement"], take: 250 },
  { key: "fitnessExercises", delegates: ["fitnessExercise", "FitnessExercise"], take: 300 },
  { key: "benefitAwards", delegates: ["benefitAward", "BenefitAward"], take: 250 },
  { key: "equipment", delegates: ["equipment", "Equipment"], take: 250 },
  { key: "destinations", delegates: ["destination", "Destination"], take: 200 },
  { key: "tourPackages", delegates: ["tourPackage", "TourPackage"], take: 200 },
  { key: "tourDepartures", delegates: ["tourDeparture", "TourDeparture"], take: 200 },
  { key: "nonprofitPrograms", delegates: ["nonprofitProgram", "NonprofitProgram"], take: 200 },
  { key: "nonprofitMembers", delegates: ["nonprofitMember", "NonprofitMember"], take: 300 },
  { key: "donors", delegates: ["donor", "Donor"], take: 300 },
  { key: "donations", delegates: ["donation", "Donation"], take: 300 },
  { key: "beneficiaries", delegates: ["beneficiary", "Beneficiary"], take: 300 },
  { key: "volunteers", delegates: ["volunteerProfile", "VolunteerProfile"], take: 250 },
  { key: "grants", delegates: ["grant", "Grant"], take: 200 },
  { key: "campaigns", delegates: ["campaign", "Campaign"], take: 200 },
  { key: "benefitProgrammes", delegates: ["benefitProgramme", "BenefitProgramme"], take: 150 },
  { key: "benefitEntitlements", delegates: ["benefitEntitlement", "BenefitEntitlement"], take: 300 },
  { key: "benefitReservations", delegates: ["benefitReservation", "BenefitReservation"], take: 300 },
  { key: "benefitCoupons", delegates: ["benefitCoupon", "BenefitCoupon"], take: 300 },
  { key: "communityGroups", delegates: ["communityGroup", "CommunityGroup"], take: 200 },
  { key: "impactIndicators", delegates: ["impactIndicator", "ImpactIndicator"], take: 200 },
];

function sanitizeUser(row: any) {
  if (!row || typeof row !== "object") return row;
  const { password, hashedPassword, resetToken, verificationToken, ...rest } = row;
  return rest;
}

async function safeFind(
  spec: SnapshotQuerySpec,
  companyId: string,
  options?: { cursor?: string | null; take?: number }
): Promise<{ rows: any[]; totalCount: number; nextCursor: string | null }> {
  const client = prisma as any;
  const take = Math.min(Math.max(options?.take ?? spec.take ?? 500, 1), 1000);
  const cursor = options?.cursor ? { id: options.cursor } : undefined;
  const cursorArgs = cursor ? { cursor, skip: 1 } : {};

  for (const name of spec.delegates) {
    const model = client?.[name];
    if (!model || typeof model.findMany !== "function") continue;

    for (const tenantField of ["companyId", "schoolId", "storeId"] as const) {
      const where =
        spec.includeGlobal && tenantField === "companyId"
          ? { OR: [{ companyId }, { companyId: { isSet: false } }, { companyId: null }] }
          : { [tenantField]: companyId };
      try {
        const [rows, totalCount] = await Promise.all([
          model.findMany({
            where,
            take,
            ...(spec.include ? { include: spec.include } : {}),
            orderBy: { id: "asc" },
            ...cursorArgs,
          }),
          typeof model.count === "function"
            ? model.count({ where }).catch(() => 0)
            : Promise.resolve(0),
        ]);
        if (Array.isArray(rows)) {
          const clean = spec.key === "users" ? rows.map(sanitizeUser) : rows;
          const resolvedTotal = Math.max(totalCount || 0, clean.length);
          const lastId = clean.length > 0 ? clean[clean.length - 1]?.id : null;
          const nextCursor =
            clean.length === take && lastId && (resolvedTotal > clean.length || !!cursor)
              ? String(lastId)
              : null;
          return { rows: clean, totalCount: resolvedTotal, nextCursor };
        }
      } catch {
        try {
          const [rows, totalCount] = await Promise.all([
            model.findMany({
              where,
              take,
              ...(spec.include ? { include: spec.include } : {}),
              ...cursorArgs,
            }),
            typeof model.count === "function"
              ? model.count({ where }).catch(() => 0)
              : Promise.resolve(0),
          ]);
          if (Array.isArray(rows)) {
            const clean = spec.key === "users" ? rows.map(sanitizeUser) : rows;
            const resolvedTotal = Math.max(totalCount || 0, clean.length);
            const lastId = clean.length > 0 ? clean[clean.length - 1]?.id : null;
            const nextCursor =
              clean.length === take && lastId && (resolvedTotal > clean.length || !!cursor)
                ? String(lastId)
                : null;
            return { rows: clean, totalCount: resolvedTotal, nextCursor };
          }
        } catch {
          // Try next tenant field
        }
      }
    }
  }
  return { rows: [], totalCount: 0, nextCursor: null };
}

export const ALL_SNAPSHOT_SPECS: SnapshotQuerySpec[] = [
  ...UNIVERSAL_SPECS,
  ...SCHOOL_SPECS,
  ...HEALTHCARE_SPECS,
  ...HOSPITALITY_SPECS,
  ...PROPERTY_SPECS,
  ...FITNESS_TRAVEL_NONPROFIT_SPECS,
];

export function resolveDelegatesForCollection(collection: string): string[] {
  const lower = (collection || "").trim().toLowerCase();
  return ALL_SNAPSHOT_SPECS.find((s) => s.key.toLowerCase() === lower)?.delegates || [];
}

function selectSpecsForCategory(category?: string | null): SnapshotQuerySpec[] {
  const cat = (category || "").toLowerCase();
  const specs = [...UNIVERSAL_SPECS];

  const isGeneric = !cat || cat === "e-commerce" || cat === "retail" || cat === "general";

  if (isGeneric || /school|educat|academy|college|university|campus|tuition|learning/.test(cat)) {
    specs.push(...SCHOOL_SPECS);
  }
  if (isGeneric || /health|clinic|hospital|medical|dental|pharma|daktari|doctor|lab/.test(cat)) {
    specs.push(...HEALTHCARE_SPECS);
  }
  if (isGeneric || /restaurant|hotel|cafe|hospitality|bar|food|kitchen|catering/.test(cat)) {
    specs.push(...HOSPITALITY_SPECS);
  }
  if (isGeneric || /property|real.?estate|hostel|rental|apartment|housing/.test(cat)) {
    specs.push(...PROPERTY_SPECS);
  }
  if (
    isGeneric ||
    /fitness|gym|sport|travel|tour|safar|nonprofit|ngo|charity|church|foundation|club/.test(cat)
  ) {
    specs.push(...FITNESS_TRAVEL_NONPROFIT_SPECS);
  }

  return specs;
}

export async function fetchCompanyDomainSnapshots(
  companyId: string,
  companyCategory: string | null | undefined,
  options: {
    collection?: string | null;
    cursor?: string | null;
    take?: number;
    /** Collections this person may not see are left out. */
    mayRead: (key: string) => boolean;
    clean: (key: string, row: any) => any;
  }
) {
  const allSpecs = selectSpecsForCategory(companyCategory).filter((s) => options.mayRead(s.key));
  const specs = options?.collection
    ? allSpecs.filter((s) => s.key.toLowerCase() === options.collection!.trim().toLowerCase())
    : allSpecs;
  const snapshots: Record<string, any[]> = {};
  const counts: Record<string, number> = {};
  const expectedCounts: Record<string, number> = {};
  const completeness: Record<string, boolean> = {};
  const nextCursors: Record<string, string | null> = {};
  let totalRecords = 0;

  // Execute in bounded concurrent chunks to protect MongoDB connection pool
  const chunkSize = 18;
  for (let i = 0; i < specs.length; i += chunkSize) {
    const chunk = specs.slice(i, i + chunkSize);
    const settled = await Promise.all(
      chunk.map(async (spec) => {
        const found = await safeFind(spec, companyId, {
          cursor: options?.collection ? options.cursor : undefined,
          take: options?.take,
        });
        return {
          key: spec.key,
          rows: found.rows,
          totalCount: found.totalCount,
          nextCursor: found.nextCursor,
        };
      })
    );

    for (const item of settled) {
      expectedCounts[item.key] = item.totalCount;
      completeness[item.key] = !item.nextCursor && item.rows.length >= item.totalCount;
      if (item.nextCursor) {
        nextCursors[item.key] = item.nextCursor;
      }
      if (item.rows.length > 0) {
        snapshots[item.key] = item.rows.map((row) => options.clean(item.key, row));
        counts[item.key] = item.rows.length;
        totalRecords += item.rows.length;
      }
    }
  }

  // Provision unified Ghuba Marketplace taxonomy (categories, subcategories, brands, models, attribute schemas)
  const wantGhubaCategories =
    !options?.collection || options.collection.trim().toLowerCase() === "ghubacategories";
  if (wantGhubaCategories) {
    try {
      const { categories: ghubaCats } = await getUnifiedGhubaCategories();
      expectedCounts["ghubaCategories"] = ghubaCats.length;
      completeness["ghubaCategories"] = true;
      if (ghubaCats.length > 0) {
        snapshots["ghubaCategories"] = ghubaCats;
        counts["ghubaCategories"] = ghubaCats.length;
        totalRecords += ghubaCats.length;
      }
    } catch (err) {
      console.warn("[Snapshot] ghubaCategories provision failed:", err);
    }
  }

  return {
    syncedAt: new Date().toISOString(),
    totalRecords,
    counts,
    expectedCounts,
    completeness,
    nextCursors,
    snapshots,
  };
}
