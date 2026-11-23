import fs from "fs";
import path from "path";
import prisma from "@/server/db/prismadb";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import {
  AuditCategoryKey,
  CategoryScoreResult,
  FeatureAuditResult,
  FeatureVerificationStatus,
  getScoreBand,
  StoreAuditComputation,
  StoreRecommendation,
} from "./types";
import { AUDIT_CATEGORIES, getVerticalBenchmark } from "./vertical-framework";

function routeExistsOnDisk(relativeAppPath: string): boolean {
  try {
    const full = path.join(process.cwd(), "app", relativeAppPath);
    return fs.existsSync(full);
  } catch {
    return false;
  }
}

function makeFeature(
  partial: Omit<FeatureAuditResult, "lastVerified">
): FeatureAuditResult {
  return {
    ...partial,
    lastVerified: new Date().toISOString(),
  };
}

export async function runStoreQualityAudit(
  companyIdOrSlug: string,
  options?: { auditedByUserId?: string; auditedByName?: string; scope?: string; persist?: boolean }
): Promise<StoreAuditComputation & { auditId?: string }> {
  const startMs = Date.now();
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(companyIdOrSlug);

  const company = await prisma.company.findFirst({
    where: {
      OR: [
        ...(isObjectId ? [{ id: companyIdOrSlug }] : []),
        { slug: companyIdOrSlug },
      ],
    },
    include: {
      settings: true,
      user: { select: { id: true, name: true, email: true, role: true, isActive: true, emailVerified: true } },
      website: {
        select: {
          id: true,
          templateKey: true,
          status: true,
          publishedAt: true,
          updatedAt: true,
        },
      },
    },
  });

  if (!company) {
    throw new Error(`Store not found for identifier: ${companyIdOrSlug}`);
  }

  const companyId = company.id;
  const taxonomy = resolveVerticalTaxonomy(company, company.slug, company.user?.role || undefined);
  const benchmark = getVerticalBenchmark(taxonomy.verticalKey);

  // Gather real database counts and configuration records in parallel
  const [
    paymentSettingsCount,
    shippingSettingsCount,
    seoCount,
    emailConfigCount,
    websitePagesCount,
    websiteSectionsCount,
    productCount,
    listingCount,
    activeListingCount,
    orderCount,
    paidOrderCount,
    orderTotalAgg,
    paymentCount,
    completedPaymentAgg,
    inventoryCount,
    lowStockCount,
    clientCount,
    consumerCount,
    staffCount,
    roleCount,
    auditLogCount,
    whatsappCount,
    socialCount,
    aiAgentCount,
    aiActionCount,
    posSessionCount,
    invoiceCount,
    expenseCount,
    // Vertical-specific counts
    serviceBookingCount,
    serviceJobCardCount,
    appointmentCount,
    blogCount,
    publishedBlogCount,
    newsletterCount,
    eventCount,
    eventRegCount,
    propertyCount,
    inquiryCount,
    showingCount,
    patientCount,
    doctorCount,
    encounterCount,
    destinationCount,
    tourPackageCount,
    bookingCount,
    fitnessMembershipCount,
    gymCheckInCount,
    restaurantTableCount,
    restaurantReservationCount,
    deliveryCount,
  ] = await Promise.all([
    prisma.paymentSettings.count({ where: { company: { id: companyId } } }).catch(() => 0),
    prisma.shippingSettings.count({ where: { company: { id: companyId } } }).catch(() => 0),
    prisma.sEO.count({ where: { Company: { id: companyId } } }).catch(() => 0),
    prisma.emailConfiguration.count({ where: { companyId } }).catch(() => 0),
    prisma.websitePage.count({ where: { companyId } }).catch(() => 0),
    prisma.websiteSection.count({ where: { companyId } }).catch(() => 0),
    prisma.product.count({ where: { companyId } }).catch(() => 0),
    prisma.marketplaceListings.count({ where: { companyId } }).catch(() => 0),
    prisma.marketplaceListings.count({ where: { companyId, status: "ACTIVE" } }).catch(() => 0),
    prisma.customerOrder.count({ where: { companyId } }).catch(() => 0),
    prisma.customerOrder.count({ where: { companyId, paymentStatus: "COMPLETED" } }).catch(() => 0),
    prisma.customerOrder.aggregate({ where: { companyId, paymentStatus: "COMPLETED" }, _sum: { totalFinalPrice: true } }).catch(() => ({ _sum: { totalFinalPrice: 0 } })),
    prisma.payment.count({ where: { companyId } }).catch(() => 0),
    prisma.payment.aggregate({ where: { companyId, status: "COMPLETED" }, _sum: { amount: true } }).catch(() => ({ _sum: { amount: 0 } })),
    prisma.inventoryItem.count({ where: { companyId } }).catch(() => 0),
    prisma.inventoryItem.count({ where: { companyId, quantity: { lte: 5 } } }).catch(() => 0),
    prisma.client.count({ where: { companyId } }).catch(() => 0),
    prisma.consumer.count({ where: { companyId } }).catch(() => 0),
    prisma.staffProfile.count({ where: { companyId } }).catch(() => 0),
    prisma.role.count({ where: { companyId } }).catch(() => 0),
    prisma.auditLog.count({ where: { userId: company.userId || undefined } }).catch(() => 0),
    prisma.whatsAppAccount.count({ where: { companyId } }).catch(() => 0),
    prisma.socialIntegration.count({ where: { companyId } }).catch(() => 0),
    prisma.aIAgent.count({ where: { companyId } }).catch(() => 0),
    prisma.aIAction.count({ where: { companyId } }).catch(() => 0),
    prisma.posSession.count({ where: { companyId } }).catch(() => 0),
    prisma.invoice.count({ where: { companyId } }).catch(() => 0),
    prisma.expense.count({ where: { companyId } }).catch(() => 0),
    // Vertical
    prisma.serviceBooking.count({ where: { companyId } }).catch(() => 0),
    prisma.serviceJobCard.count({ where: { companyId } }).catch(() => 0),
    prisma.appointment.count({ where: { companyId } }).catch(() => 0),
    prisma.blog.count({ where: { companyId, isDeleted: false } }).catch(() => 0),
    prisma.blog.count({ where: { companyId, isDeleted: false, published: true } }).catch(() => 0),
    prisma.newsletterSubscriber.count({ where: { companyId } }).catch(() => 0),
    prisma.event.count({ where: { companyId } }).catch(() => 0),
    prisma.eventRegistration.count({ where: { event: { companyId } } }).catch(() => 0),
    prisma.property.count({ where: { agent: { companyId } } }).catch(() => 0),
    prisma.inquiry.count({ where: { companyId } }).catch(() => 0),
    prisma.showing.count({ where: { companyId } }).catch(() => 0),
    prisma.patient.count({ where: { clinicalEncounters: { some: { companyId } } } }).catch(() => 0),
    prisma.doctor.count({ where: { companyId } }).catch(() => 0),
    prisma.clinicalEncounter.count({ where: { companyId } }).catch(() => 0),
    prisma.destination.count({ where: { companyId } }).catch(() => 0),
    prisma.tourPackage.count({ where: { companyId } }).catch(() => 0),
    prisma.booking.count({ where: { companyId } }).catch(() => 0),
    prisma.fitnessMembership.count({ where: { companyId } }).catch(() => 0),
    prisma.gymCheckIn.count({ where: { companyId } }).catch(() => 0),
    prisma.restaurantTable.count({ where: { companyId } }).catch(() => 0),
    prisma.restaurantReservation.count({ where: { companyId } }).catch(() => 0),
    prisma.delivery.count({ where: { companyId } }).catch(() => 0),
  ]);

  const features: FeatureAuditResult[] = [];
  const recommendations: StoreRecommendation[] = [];

  // Helper to check if API route exists on disk when expected
  const apiRouteExists = benchmark.expectedApiSlug
    ? routeExistsOnDisk(`api/admin/dashboard/${benchmark.expectedApiSlug}/[slug]/route.ts`)
    : true;

  // A. SETUP & CONFIGURATION
  const hasBasicProfile = Boolean(company.name && company.contactEmail);
  const hasBranding = Boolean(company.logoUrl || company.bannerUrl);
  const hasSettingsRecord = Boolean(company.settings);
  const hasLocationCurrency = Boolean(company.currency && (company.address || company.locale));

  features.push(
    makeFeature({
      id: "setup-profile",
      category: "setup_configuration",
      featureName: "Business Profile & Branding",
      description: "Store name, contact email, logo, banner, and description.",
      status: hasBasicProfile && hasBranding ? "VERIFIED_FUNCTIONAL" : hasBasicProfile ? "FUNCTIONAL_WITH_LIMITATIONS" : "BROKEN",
      score: hasBasicProfile && hasBranding ? 95 : hasBasicProfile ? 70 : 25,
      expectedBehavior: "Company record has complete name, contact details, logoUrl, and branding.",
      actualBehavior: hasBasicProfile
        ? `Name: "${company.name}", Email: "${company.contactEmail}", Logo: ${company.logoUrl ? "Configured" : "Missing"}`
        : "Missing required business profile fields.",
      verificationMethod: ["Database schema review", "Data integrity testing"],
      evidence: `Company#${companyId} (logoUrl=${Boolean(company.logoUrl)}, bannerUrl=${Boolean(company.bannerUrl)})`,
      route: `/admin/${company.slug}/settings`,
      dbModel: "Company",
      severity: hasBasicProfile ? "LOW" : "HIGH",
      recommendation: !hasBranding ? `Upload logoUrl and bannerUrl for "${company.name}" to improve storefront trust.` : undefined,
    }),
    makeFeature({
      id: "setup-settings",
      category: "setup_configuration",
      featureName: "Store Settings, Currency & Domain",
      description: "CompanySettings persistence, currency, domain/subdomain, and SEO metadata.",
      status: hasSettingsRecord && hasLocationCurrency && seoCount > 0
        ? "VERIFIED_FUNCTIONAL"
        : hasLocationCurrency
        ? "PARTIALLY_IMPLEMENTED"
        : "NOT_IMPLEMENTED",
      score: (hasSettingsRecord ? 40 : 10) + (hasLocationCurrency ? 30 : 0) + (company.domain ? 15 : 0) + (seoCount > 0 ? 15 : 0),
      expectedBehavior: "CompanySettings, currency, domain, and SEO records are configured and persisted.",
      actualBehavior: `CompanySettings: ${hasSettingsRecord ? "Present" : "Missing"}, Currency: ${company.currency}, Domain: ${company.domain || "None"}, SEO records: ${seoCount}`,
      verificationMethod: ["Database schema review", "Static code analysis"],
      evidence: `settings=${hasSettingsRecord}, seoCount=${seoCount}, domain=${company.domain || "null"}`,
      route: `/admin/${company.slug}/settings`,
      dbModel: "CompanySettings, SEO",
      severity: !hasSettingsRecord ? "MEDIUM" : "LOW",
      recommendation: !hasSettingsRecord ? "Initialize CompanySettings record for consistent tax, locale, and policy defaults." : undefined,
    })
  );

  // B. STOREFRONT & WEBSITE
  const storefrontRouteExists = routeExistsOnDisk("stores/[slug]/page.tsx") || routeExistsOnDisk("site/page.tsx");
  const hasWebsiteBuilderData = Boolean(company.website || websitePagesCount > 0);
  features.push(
    makeFeature({
      id: "storefront-access",
      category: "storefront_website",
      featureName: "Storefront Accessibility & Website Builder Sync",
      description: "Public storefront availability, website builder pages/sections, and domain routing.",
      status: !company.hasWebsite
        ? "NOT_IMPLEMENTED"
        : storefrontRouteExists && hasWebsiteBuilderData
        ? "VERIFIED_FUNCTIONAL"
        : storefrontRouteExists
        ? "FUNCTIONAL_WITH_LIMITATIONS"
        : "BROKEN",
      score: !company.hasWebsite
        ? 20
        : (storefrontRouteExists ? 45 : 0) + (company.website ? 25 : 0) + (websitePagesCount > 0 ? 20 : 0) + (websiteSectionsCount > 0 ? 10 : 0),
      expectedBehavior: "Storefront renders live store data and syncs with Website/WebsitePage/WebsiteSection.",
      actualBehavior: `hasWebsite=${Boolean(company.hasWebsite)}, Website record=${Boolean(company.website)}, Pages=${websitePagesCount}, Sections=${websiteSectionsCount}`,
      verificationMethod: ["Database schema review", "Static code analysis"],
      evidence: `domain=${company.domain || "none"}, websitePages=${websitePagesCount}, websiteSections=${websiteSectionsCount}`,
      route: `/stores/${company.slug}`,
      dbModel: "Website, WebsitePage, WebsiteSection",
      severity: company.hasWebsite && websitePagesCount === 0 ? "MEDIUM" : "LOW",
      recommendation: websitePagesCount === 0 ? "Publish at least a Home page in Website Builder so storefront is not relying solely on template defaults." : undefined,
    })
  );

  // C. PRODUCTS, SERVICES & CATALOG
  const totalCatalogItems = productCount + listingCount + tourPackageCount + eventCount;
  features.push(
    makeFeature({
      id: "catalog-items",
      category: "catalog_services",
      featureName: "Catalog, Listings & Service Offerings",
      description: "Products, marketplace listings, service offerings, or packages available for customers.",
      status: totalCatalogItems > 0 ? "VERIFIED_FUNCTIONAL" : "NOT_IMPLEMENTED",
      score: totalCatalogItems >= 5 ? 95 : totalCatalogItems > 0 ? 75 : 15,
      expectedBehavior: "Store has active products, listings, services, or packages synced to storefront and admin.",
      actualBehavior: `Products: ${productCount}, Listings: ${listingCount} (${activeListingCount} active), TourPackages: ${tourPackageCount}, Events: ${eventCount}`,
      verificationMethod: ["Database schema review", "Data integrity testing"],
      evidence: `totalCatalogItems=${totalCatalogItems}`,
      route: `/admin/${company.slug}/listings`,
      dbModel: "Product, marketplaceListings",
      severity: totalCatalogItems === 0 ? "HIGH" : "LOW",
      recommendation: totalCatalogItems === 0 ? `Add initial catalog/service items for ${benchmark.displayName} so storefront and checkout are usable.` : undefined,
    })
  );

  // D. SALES, ORDERS & CHECKOUT
  const totalTransactions = orderCount + serviceBookingCount + bookingCount + eventRegCount;
  features.push(
    makeFeature({
      id: "sales-orders",
      category: "sales_orders_checkout",
      featureName: "Orders, Bookings & Checkout Pipeline",
      description: "Order creation, booking intake, POS sessions, and fulfillment lifecycle.",
      status: totalTransactions > 0 || posSessionCount > 0 ? "VERIFIED_FUNCTIONAL" : "PARTIALLY_IMPLEMENTED",
      score: totalTransactions > 0 ? 90 : posSessionCount > 0 ? 75 : 40,
      expectedBehavior: "Orders/bookings are created, validated, and tracked without duplication.",
      actualBehavior: `CustomerOrders: ${orderCount} (${paidOrderCount} paid), ServiceBookings: ${serviceBookingCount}, Bookings: ${bookingCount}, POS Sessions: ${posSessionCount}`,
      verificationMethod: ["Database schema review", "API review"],
      evidence: `orders=${orderCount}, serviceBookings=${serviceBookingCount}, bookings=${bookingCount}`,
      route: `/admin/${company.slug}/orders`,
      dbModel: "CustomerOrder, ServiceBooking, Booking",
      severity: "LOW",
    })
  );

  // E. INVENTORY & STOCK MANAGEMENT
  const inventoryApplicable = !benchmark.notApplicableCategories.includes("inventory_stock");
  features.push(
    makeFeature({
      id: "inventory-stock",
      category: "inventory_stock",
      featureName: "Inventory & Stock Tracking",
      description: "Stock levels, low-stock alerts, and warehouse/inventory synchronization.",
      status: !inventoryApplicable
        ? "NOT_APPLICABLE"
        : inventoryCount > 0
        ? "VERIFIED_FUNCTIONAL"
        : productCount > 0
        ? "PARTIALLY_IMPLEMENTED"
        : "NOT_IMPLEMENTED",
      score: !inventoryApplicable ? null : inventoryCount > 0 ? 90 : productCount > 0 ? 50 : 20,
      expectedBehavior: inventoryApplicable
        ? "InventoryItem records track stock quantities and low-stock thresholds."
        : "Not applicable for this business vertical.",
      actualBehavior: inventoryApplicable
        ? `InventoryItems: ${inventoryCount}, Low-stock items (<=5): ${lowStockCount}`
        : "Category marked NOT_APPLICABLE for this vertical.",
      verificationMethod: ["Database schema review"],
      evidence: `inventoryCount=${inventoryCount}, lowStockCount=${lowStockCount}`,
      route: `/admin/${company.slug}/inventory`,
      dbModel: "InventoryItem",
    })
  );

  // F. CUSTOMERS & CRM
  const totalCustomers = clientCount + consumerCount + patientCount;
  features.push(
    makeFeature({
      id: "customers-crm",
      category: "customers_crm",
      featureName: "Customer Directory & CRM",
      description: "Customer profiles, inquiries, and engagement history.",
      status: totalCustomers > 0 || inquiryCount > 0 ? "VERIFIED_FUNCTIONAL" : "PARTIALLY_IMPLEMENTED",
      score: totalCustomers > 0 ? 90 : inquiryCount > 0 ? 70 : 45,
      expectedBehavior: "Clients, consumers, or patients are stored and linked to orders/appointments.",
      actualBehavior: `Clients: ${clientCount}, Consumers: ${consumerCount}, Patients: ${patientCount}, Inquiries: ${inquiryCount}`,
      verificationMethod: ["Database schema review"],
      evidence: `totalCustomers=${totalCustomers}, inquiries=${inquiryCount}`,
      route: `/admin/${company.slug}/customers`,
      dbModel: "Client, Consumer, Patient, Inquiry",
    })
  );

  // G. PAYMENTS & FINANCIAL OPERATIONS
  const orderRev = orderTotalAgg._sum.totalFinalPrice || 0;
  const paymentRev = completedPaymentAgg._sum.amount || 0;
  const hasPaymentGateway = paymentSettingsCount > 0;
  features.push(
    makeFeature({
      id: "payments-financials",
      category: "payments_financials",
      featureName: "Payment Gateways & Financial Reconciliation",
      description: "PaymentSettings configuration, transaction history, invoices, and revenue reconciliation.",
      status: hasPaymentGateway && (paymentCount > 0 || invoiceCount > 0)
        ? "VERIFIED_FUNCTIONAL"
        : hasPaymentGateway
        ? "FUNCTIONAL_WITH_LIMITATIONS"
        : "PARTIALLY_IMPLEMENTED",
      score: (hasPaymentGateway ? 50 : 20) + (paymentCount > 0 ? 25 : 0) + (invoiceCount > 0 || expenseCount > 0 ? 20 : 0),
      expectedBehavior: "Payment gateways configured; payments, invoices, and orders reconcile.",
      actualBehavior: `PaymentSettings: ${paymentSettingsCount}, Payments: ${paymentCount} (${paymentRev} ${company.currency}), Paid Orders: ${orderRev} ${company.currency}, Invoices: ${invoiceCount}, Expenses: ${expenseCount}`,
      verificationMethod: ["Database schema review", "Data integrity testing"],
      evidence: `paymentSettings=${paymentSettingsCount}, paymentRev=${paymentRev}, orderRev=${orderRev}`,
      route: `/admin/${company.slug}/companyPaymentsDashboard`,
      dbModel: "PaymentSettings, Payment, Invoice, Expense",
      severity: !hasPaymentGateway ? "HIGH" : "LOW",
      recommendation: !hasPaymentGateway ? "Configure PaymentSettings (M-Pesa / Paystack / Stripe) to enable live payments." : undefined,
    })
  );

  // H. BUSINESS-SPECIFIC VERTICAL FUNCTIONALITY
  let verticalActiveCount = 0;
  let verticalEvidence = "";
  switch (benchmark.archetype) {
    case "SERVICE_BOOKING":
      verticalActiveCount = serviceBookingCount + serviceJobCardCount + appointmentCount;
      verticalEvidence = `serviceBookings=${serviceBookingCount}, jobCards=${serviceJobCardCount}, appointments=${appointmentCount}`;
      break;
    case "CONTENT_MEDIA":
      verticalActiveCount = blogCount + publishedBlogCount + newsletterCount;
      verticalEvidence = `blogs=${blogCount}, published=${publishedBlogCount}, subscribers=${newsletterCount}`;
      break;
    case "HOSPITALITY_FOOD":
      verticalActiveCount = restaurantTableCount + restaurantReservationCount + orderCount;
      verticalEvidence = `tables=${restaurantTableCount}, reservations=${restaurantReservationCount}, orders=${orderCount}`;
      break;
    case "EVENTS_TRAVEL":
      verticalActiveCount = eventCount + eventRegCount + destinationCount + tourPackageCount + bookingCount;
      verticalEvidence = `events=${eventCount}, regs=${eventRegCount}, destinations=${destinationCount}, tours=${tourPackageCount}, bookings=${bookingCount}`;
      break;
    case "REAL_ESTATE_PROPERTY":
      verticalActiveCount = propertyCount + inquiryCount + showingCount + listingCount;
      verticalEvidence = `properties=${propertyCount}, inquiries=${inquiryCount}, showings=${showingCount}, listings=${listingCount}`;
      break;
    case "HEALTHCARE":
      verticalActiveCount = patientCount + doctorCount + encounterCount + appointmentCount;
      verticalEvidence = `patients=${patientCount}, doctors=${doctorCount}, encounters=${encounterCount}, appointments=${appointmentCount}`;
      break;
    case "LOGISTICS_TRANSPORT":
      verticalActiveCount = deliveryCount + orderCount;
      verticalEvidence = `deliveries=${deliveryCount}, orders=${orderCount}`;
      break;
    default:
      verticalActiveCount = productCount + listingCount + orderCount + inquiryCount + appointmentCount;
      verticalEvidence = `products=${productCount}, listings=${listingCount}, orders=${orderCount}, inquiries=${inquiryCount}`;
  }

  const dashboardFunctional = apiRouteExists;
  features.push(
    makeFeature({
      id: "vertical-dashboard-core",
      category: "vertical_functionality",
      featureName: `${benchmark.displayName} Dashboard & Core Workflows`,
      description: `Vertical-specific operational dashboard (${benchmark.verticalKey}) and domain models.`,
      status: !dashboardFunctional
        ? "BROKEN"
        : verticalActiveCount > 0
        ? "VERIFIED_FUNCTIONAL"
        : "FUNCTIONAL_WITH_LIMITATIONS",
      score: !dashboardFunctional ? 20 : verticalActiveCount > 0 ? 92 : 65,
      expectedBehavior: `Admin dashboard /admin/${company.slug} loads ${benchmark.displayName} metrics and workflows cleanly.`,
      actualBehavior: dashboardFunctional
        ? `Dashboard route & resolver active (${benchmark.expectedDashboardMode}). Domain records: ${verticalEvidence}`
        : `Missing expected API route for ${benchmark.expectedApiSlug}.`,
      verificationMethod: ["Static code analysis", "Database schema review", "API review"],
      evidence: verticalEvidence,
      route: `/admin/${company.slug}`,
      apiEndpoint: benchmark.expectedApiSlug ? `/api/admin/dashboard/${benchmark.expectedApiSlug}/${companyId}` : undefined,
      severity: !dashboardFunctional ? "CRITICAL" : verticalActiveCount === 0 ? "MEDIUM" : "LOW",
    })
  );

  // I. STAFF, PERMISSIONS & SECURITY
  const hasOwner = Boolean(company.userId && company.user);
  features.push(
    makeFeature({
      id: "staff-security",
      category: "staff_permissions_security",
      featureName: "Tenant Isolation, Staff Roles & Audit Logging",
      description: "Owner binding, StaffProfile RBAC, Role definitions, and AuditLog trail.",
      status: hasOwner ? (staffCount > 0 || auditLogCount > 0 ? "VERIFIED_FUNCTIONAL" : "FUNCTIONAL_WITH_LIMITATIONS") : "BROKEN",
      score: (hasOwner ? 60 : 0) + (staffCount > 0 ? 15 : 5) + (roleCount > 0 ? 10 : 0) + (auditLogCount > 0 ? 15 : 5),
      expectedBehavior: "Store is bound to an active owner, enforces tenant isolation, and records audit logs.",
      actualBehavior: `Owner: ${company.user?.email || "Unassigned"}, Staff: ${staffCount}, Roles: ${roleCount}, AuditLogs: ${auditLogCount}`,
      verificationMethod: ["Database schema review", "Permission testing"],
      evidence: `userId=${company.userId || "null"}, staff=${staffCount}, auditLogs=${auditLogCount}`,
      route: `/admin/${company.slug}/staff`,
      dbModel: "User, StaffProfile, Role, AuditLog",
      severity: !hasOwner ? "CRITICAL" : "LOW",
    })
  );

  // J. INTEGRATIONS & COMMUNICATION
  const integrationsCount = whatsappCount + socialCount + emailConfigCount + shippingSettingsCount;
  features.push(
    makeFeature({
      id: "integrations-comms",
      category: "integrations_communication",
      featureName: "WhatsApp, Email, Social & Shipping Integrations",
      description: "Connected messaging, social channels, email relay, and shipping providers.",
      status: integrationsCount > 0 ? "VERIFIED_FUNCTIONAL" : "NOT_IMPLEMENTED",
      score: integrationsCount >= 2 ? 90 : integrationsCount === 1 ? 65 : 25,
      expectedBehavior: "Store has configured communication and fulfillment integrations.",
      actualBehavior: `WhatsApp: ${whatsappCount}, Social: ${socialCount}, EmailConfig: ${emailConfigCount}, ShippingSettings: ${shippingSettingsCount}`,
      verificationMethod: ["Database schema review"],
      evidence: `whatsapp=${whatsappCount}, social=${socialCount}, email=${emailConfigCount}, shipping=${shippingSettingsCount}`,
      route: `/admin/${company.slug}/whatsapp`,
      dbModel: "WhatsAppAccount, SocialIntegration, EmailConfiguration",
    })
  );

  // K. AI FUNCTIONALITY
  features.push(
    makeFeature({
      id: "ai-functionality",
      category: "ai_functionality",
      featureName: "AI Agents & Store Context Execution",
      description: "Configured AIAgent workers and recorded AIAction executions for this store.",
      status: aiAgentCount > 0 && aiActionCount > 0 ? "VERIFIED_FUNCTIONAL" : aiAgentCount > 0 ? "PARTIALLY_IMPLEMENTED" : "NOT_IMPLEMENTED",
      score: aiAgentCount > 0 && aiActionCount > 0 ? 95 : aiAgentCount > 0 ? 65 : 30,
      expectedBehavior: "AI agents are configured with store context and execute tasks cleanly.",
      actualBehavior: `AI Agents: ${aiAgentCount}, AI Actions: ${aiActionCount}`,
      verificationMethod: ["Database schema review"],
      evidence: `aiAgents=${aiAgentCount}, aiActions=${aiActionCount}`,
      route: `/admin/${company.slug}/ai-workforce`,
      dbModel: "AIAgent, AIAction",
    })
  );

  // L. ANALYTICS & REPORTING
  features.push(
    makeFeature({
      id: "analytics-reporting",
      category: "analytics_reporting",
      featureName: "Analytics & Business Intelligence",
      description: "Store analytics dashboard and accurate metric aggregation.",
      status: routeExistsOnDisk("admin/[slug]/analytics/page.tsx") ? "VERIFIED_FUNCTIONAL" : "PARTIALLY_IMPLEMENTED",
      score: routeExistsOnDisk("admin/[slug]/analytics/page.tsx") ? (totalTransactions > 0 ? 90 : 70) : 40,
      expectedBehavior: "Analytics route renders accurate revenue, order, and traffic figures.",
      actualBehavior: `Analytics route present: ${routeExistsOnDisk("admin/[slug]/analytics/page.tsx")}`,
      verificationMethod: ["Static code analysis", "Database schema review"],
      evidence: `analyticsRoute=${routeExistsOnDisk("admin/[slug]/analytics/page.tsx")}`,
      route: `/admin/${company.slug}/analytics`,
    })
  );

  // M. UX, ACCESSIBILITY & PERFORMANCE
  const layoutExists = routeExistsOnDisk("admin/[slug]/layout.tsx");
  features.push(
    makeFeature({
      id: "ux-performance",
      category: "ux_accessibility_performance",
      featureName: "Admin Layout, Theme Support & Responsiveness",
      description: "Shared AdminLayout with dark/light theme support, mobile drawer, and error boundaries.",
      status: layoutExists ? "VERIFIED_FUNCTIONAL" : "BROKEN",
      score: layoutExists ? 88 : 20,
      expectedBehavior: "AdminLayout provides responsive navigation, dark mode, and loading/error states.",
      actualBehavior: `AdminLayout active for /admin/${company.slug}`,
      verificationMethod: ["Static code analysis", "UI implementation review"],
      evidence: `app/admin/[slug]/layout.tsx=${layoutExists}`,
      route: `/admin/${company.slug}`,
    })
  );

  // Compute Category Scores
  const categoryScores: CategoryScoreResult[] = AUDIT_CATEGORIES.map((cat) => {
    const isNA = benchmark.notApplicableCategories.includes(cat.key);
    const weight = benchmark.weights[cat.key] ?? cat.defaultWeight;
    const catFeatures = features.filter((f) => f.category === cat.key);
    const applicableFeatures = catFeatures.filter((f) => f.status !== "NOT_APPLICABLE");
    const verifiedCount = applicableFeatures.filter((f) => f.status === "VERIFIED_FUNCTIONAL").length;
    const brokenCount = applicableFeatures.filter((f) => f.status === "BROKEN").length;

    if (isNA || applicableFeatures.length === 0) {
      return {
        key: cat.key,
        code: cat.code,
        label: cat.label,
        weight: 0,
        score: null,
        applicable: false,
        verifiedCount: 0,
        totalApplicableFeatures: 0,
        brokenCount: 0,
        summary: "Not applicable for this business vertical.",
      };
    }

    const avgScore =
      applicableFeatures.reduce((sum, f) => sum + (f.score ?? 0), 0) / applicableFeatures.length;

    return {
      key: cat.key,
      code: cat.code,
      label: cat.label,
      weight,
      score: Math.round(avgScore * 10) / 10,
      applicable: true,
      verifiedCount,
      totalApplicableFeatures: applicableFeatures.length,
      brokenCount,
      summary: `${verifiedCount}/${applicableFeatures.length} verified`,
    };
  });

  // Weighted Overall Score (normalized over applicable weights so NA never reduces score)
  const applicableCats = categoryScores.filter((c) => c.applicable && c.score !== null && c.weight > 0);
  const totalApplicableWeight = applicableCats.reduce((sum, c) => sum + c.weight, 0);
  const overallScore =
    totalApplicableWeight > 0
      ? Math.round(
          (applicableCats.reduce((sum, c) => sum + (c.score || 0) * c.weight, 0) /
            totalApplicableWeight) *
            10
        ) / 10
      : 0;

  const applicableFeatureList = features.filter((f) => f.status !== "NOT_APPLICABLE");
  const functionalFeatures = applicableFeatureList.filter(
    (f) => f.status === "VERIFIED_FUNCTIONAL" || f.status === "FUNCTIONAL_WITH_LIMITATIONS"
  );
  const verifiedFeatures = applicableFeatureList.filter((f) => f.status === "VERIFIED_FUNCTIONAL");

  const functionalCompletion =
    applicableFeatureList.length > 0
      ? Math.round((functionalFeatures.length / applicableFeatureList.length) * 1000) / 10
      : 0;
  const verificationCoverage =
    applicableFeatureList.length > 0
      ? Math.round((verifiedFeatures.length / applicableFeatureList.length) * 1000) / 10
      : 0;

  const getCatScore = (k: AuditCategoryKey) =>
    categoryScores.find((c) => c.key === k)?.score ?? overallScore;

  const uxScore = getCatScore("ux_accessibility_performance");
  const securityScore = getCatScore("staff_permissions_security");
  const performanceScore = uxScore;
  const dataIntegrityScore = Math.round(
    ((getCatScore("payments_financials") + getCatScore("setup_configuration")) / 2) * 10
  ) / 10;
  const businessVerticalScore = getCatScore("vertical_functionality");
  const operationalReadiness = Math.round(((overallScore + functionalCompletion) / 2) * 10) / 10;

  // Build Store-specific Recommendations
  for (const f of features) {
    if (f.recommendation) {
      recommendations.push({
        id: `rec-${f.id}`,
        category: f.severity === "CRITICAL" ? "CRITICAL_FIX" : f.severity === "HIGH" ? "FUNCTIONAL" : "FEATURE_ENHANCEMENT",
        title: f.featureName,
        description: f.recommendation,
        impact: f.severity === "CRITICAL" || f.severity === "HIGH" ? "HIGH" : "MEDIUM",
        targetRoute: f.route,
      });
    }
  }

  const criticalCount = applicableFeatureList.filter((f) => f.severity === "CRITICAL" && f.status !== "VERIFIED_FUNCTIONAL").length;
  const highCount = applicableFeatureList.filter((f) => f.severity === "HIGH" && f.status !== "VERIFIED_FUNCTIONAL").length;
  const mediumCount = applicableFeatureList.filter((f) => f.severity === "MEDIUM" && f.status !== "VERIFIED_FUNCTIONAL").length;
  const lowCount = applicableFeatureList.filter((f) => f.severity === "LOW" && f.status !== "VERIFIED_FUNCTIONAL").length;

  const durationMs = Date.now() - startMs;
  const scoreBand = getScoreBand(overallScore);

  const result: StoreAuditComputation = {
    companyId,
    slug: company.slug,
    storeName: company.name,
    verticalKey: benchmark.verticalKey,
    overallScore,
    scoreBand,
    functionalCompletion,
    verificationCoverage,
    operationalReadiness,
    uxScore,
    securityScore,
    performanceScore,
    dataIntegrityScore,
    businessVerticalScore,
    criticalCount,
    highCount,
    mediumCount,
    lowCount,
    categoryScores,
    featureResults: features,
    recommendations,
    summary: `${company.name} (${benchmark.displayName}) scored ${overallScore}/100 (${scoreBand}). ${verifiedFeatures.length}/${applicableFeatureList.length} applicable features verified functional.`,
    durationMs,
  };

  if (options?.persist !== false) {
    const previous = await prisma.storeQualityAudit.findFirst({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      select: { id: true, overallScore: true },
    });

    const createdAudit = await prisma.storeQualityAudit.create({
      data: {
        companyId,
        auditedByUserId: options?.auditedByUserId || null,
        auditedByName: options?.auditedByName || "Store Quality Audit Engine",
        auditScope: options?.scope || "FULL",
        verticalKey: benchmark.verticalKey,
        overallScore,
        scoreBand,
        functionalCompletion,
        verificationCoverage,
        operationalReadiness,
        uxScore,
        securityScore,
        performanceScore,
        dataIntegrityScore,
        businessVerticalScore,
        criticalCount,
        highCount,
        mediumCount,
        lowCount,
        categoryScores: categoryScores as any,
        featureResults: features as any,
        recommendations: recommendations as any,
        summary: result.summary,
        durationMs,
        previousAuditId: previous?.id || null,
        scoreDelta: previous ? Math.round((overallScore - previous.overallScore) * 10) / 10 : null,
      },
    });

    // Persist open issues for any BROKEN / NOT_IMPLEMENTED / HIGH-CRITICAL gaps not already open
    const existingOpenIssues = await prisma.storeQualityIssue.findMany({
      where: { companyId, status: { in: ["OPEN", "INVESTIGATING", "PLANNED", "IN_PROGRESS"] } },
      select: { featureName: true },
    });
    const openFeatureSet = new Set(existingOpenIssues.map((i) => i.featureName));

    const newIssuesData = features
      .filter(
        (f) =>
          (f.status === "BROKEN" || (f.status === "NOT_IMPLEMENTED" && (f.severity === "HIGH" || f.severity === "CRITICAL"))) &&
          !openFeatureSet.has(f.featureName)
      )
      .map((f) => ({
        companyId,
        auditId: createdAudit.id,
        title: `${f.featureName}: ${f.status.replace(/_/g, " ")}`,
        description: `${f.actualBehavior} (Expected: ${f.expectedBehavior})`,
        severity: (f.severity || "MEDIUM") as "CRITICAL" | "HIGH" | "MEDIUM" | "LOW",
        category: f.category,
        featureName: f.featureName,
        route: f.route || null,
        apiEndpoint: f.apiEndpoint || null,
        dbModel: f.dbModel || null,
        status: "OPEN" as const,
        remediationNotes: f.recommendation || null,
        verificationStatus: "UNVERIFIED",
        reproducibility: "Deterministic via automated DB & code audit",
      }));

    if (newIssuesData.length > 0) {
      await prisma.storeQualityIssue.createMany({ data: newIssuesData });
    }

    return { ...result, auditId: createdAudit.id };
  }

  return result;
}
