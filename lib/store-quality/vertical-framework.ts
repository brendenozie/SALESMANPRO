import { CanonicalVerticalKey } from "@/lib/vertical-dashboard-resolver";
import { AuditCategoryKey } from "./types";

export interface CategoryDefinition {
  key: AuditCategoryKey;
  code: string;
  label: string;
  defaultWeight: number;
}

export const AUDIT_CATEGORIES: CategoryDefinition[] = [
  { key: "setup_configuration", code: "A", label: "Setup & Configuration", defaultWeight: 5 },
  { key: "storefront_website", code: "B", label: "Storefront & Website", defaultWeight: 10 },
  { key: "catalog_services", code: "C", label: "Products, Services & Catalog", defaultWeight: 10 },
  { key: "sales_orders_checkout", code: "D", label: "Sales, Orders & Checkout", defaultWeight: 15 },
  { key: "inventory_stock", code: "E", label: "Inventory & Stock Management", defaultWeight: 10 },
  { key: "customers_crm", code: "F", label: "Customers & CRM", defaultWeight: 5 },
  { key: "payments_financials", code: "G", label: "Payments & Financial Operations", defaultWeight: 10 },
  { key: "vertical_functionality", code: "H", label: "Business-Specific Vertical Features", defaultWeight: 15 },
  { key: "staff_permissions_security", code: "I", label: "Staff, Permissions & Security", defaultWeight: 5 },
  { key: "integrations_communication", code: "J", label: "Integrations & Communication", defaultWeight: 5 },
  { key: "ai_functionality", code: "K", label: "AI Functionality", defaultWeight: 3 },
  { key: "analytics_reporting", code: "L", label: "Analytics & Reporting", defaultWeight: 3 },
  { key: "ux_accessibility_performance", code: "M", label: "UX, Accessibility & Performance", defaultWeight: 4 },
];

export interface VerticalBenchmarkProfile {
  verticalKey: string;
  displayName: string;
  archetype:
    | "RETAIL_COMMERCE"
    | "SERVICE_BOOKING"
    | "CONTENT_MEDIA"
    | "HOSPITALITY_FOOD"
    | "HEALTHCARE"
    | "REAL_ESTATE_PROPERTY"
    | "LOGISTICS_TRANSPORT"
    | "EDUCATION"
    | "EVENTS_TRAVEL"
    | "AUTOMOTIVE"
    | "PORTFOLIO_COACHING";
  weights: Record<AuditCategoryKey, number>;
  notApplicableCategories: AuditCategoryKey[];
  expectedDashboardMode: "DIRECT_SERVICE" | "API_ROUTE" | "HYBRID";
  expectedApiSlug?: string;
  keyAdminRoutes: string[];
  verticalFeatureNames: string[];
}

const DEFAULT_WEIGHTS: Record<AuditCategoryKey, number> = {
  setup_configuration: 5,
  storefront_website: 10,
  catalog_services: 10,
  sales_orders_checkout: 15,
  inventory_stock: 10,
  customers_crm: 5,
  payments_financials: 10,
  vertical_functionality: 15,
  staff_permissions_security: 5,
  integrations_communication: 5,
  ai_functionality: 3,
  analytics_reporting: 3,
  ux_accessibility_performance: 4,
};

const SERVICE_BOOKING_WEIGHTS: Record<AuditCategoryKey, number> = {
  setup_configuration: 6,
  storefront_website: 12,
  catalog_services: 12,
  sales_orders_checkout: 10,
  inventory_stock: 0, // Not applicable for pure service/booking unless retail hybrid
  customers_crm: 10,
  payments_financials: 10,
  vertical_functionality: 20,
  staff_permissions_security: 5,
  integrations_communication: 5,
  ai_functionality: 3,
  analytics_reporting: 3,
  ux_accessibility_performance: 4,
};

const CONTENT_PORTFOLIO_WEIGHTS: Record<AuditCategoryKey, number> = {
  setup_configuration: 8,
  storefront_website: 18,
  catalog_services: 8,
  sales_orders_checkout: 5,
  inventory_stock: 0,
  customers_crm: 10,
  payments_financials: 6,
  vertical_functionality: 22,
  staff_permissions_security: 5,
  integrations_communication: 6,
  ai_functionality: 4,
  analytics_reporting: 4,
  ux_accessibility_performance: 4,
};

const HEALTHCARE_WEIGHTS: Record<AuditCategoryKey, number> = {
  setup_configuration: 6,
  storefront_website: 8,
  catalog_services: 10,
  sales_orders_checkout: 8,
  inventory_stock: 6,
  customers_crm: 10,
  payments_financials: 10,
  vertical_functionality: 20,
  staff_permissions_security: 9,
  integrations_communication: 4,
  ai_functionality: 3,
  analytics_reporting: 3,
  ux_accessibility_performance: 3,
};

const LOGISTICS_WEIGHTS: Record<AuditCategoryKey, number> = {
  setup_configuration: 5,
  storefront_website: 8,
  catalog_services: 8,
  sales_orders_checkout: 12,
  inventory_stock: 5,
  customers_crm: 7,
  payments_financials: 10,
  vertical_functionality: 25,
  staff_permissions_security: 6,
  integrations_communication: 5,
  ai_functionality: 2,
  analytics_reporting: 3,
  ux_accessibility_performance: 4,
};

export function getVerticalBenchmark(verticalKey: CanonicalVerticalKey | string): VerticalBenchmarkProfile {
  switch (verticalKey) {
    case "service-provider":
      return {
        verticalKey,
        displayName: "Service Provider & Agency",
        archetype: "SERVICE_BOOKING",
        weights: SERVICE_BOOKING_WEIGHTS,
        notApplicableCategories: ["inventory_stock"],
        expectedDashboardMode: "DIRECT_SERVICE",
        keyAdminRoutes: ["service-bookings", "job-cards", "listings", "staff", "invoices"],
        verticalFeatureNames: ["Service Bookings", "Job Card Pipeline", "Staff Assignment", "Client Testimonials"],
      };
    case "blog-content":
      return {
        verticalKey,
        displayName: "Blog & Content Magazine",
        archetype: "CONTENT_MEDIA",
        weights: CONTENT_PORTFOLIO_WEIGHTS,
        notApplicableCategories: ["inventory_stock"],
        expectedDashboardMode: "DIRECT_SERVICE",
        keyAdminRoutes: ["blogs", "media-articles", "marketing", "seo"],
        verticalFeatureNames: ["Editorial Publishing", "Drafts & Scheduled Posts", "Newsletter Subscribers", "Reader Analytics"],
      };
    case "restaurant-food-delivery":
      return {
        verticalKey,
        displayName: "Restaurant & Food Delivery",
        archetype: "HOSPITALITY_FOOD",
        weights: DEFAULT_WEIGHTS,
        notApplicableCategories: [],
        expectedDashboardMode: "DIRECT_SERVICE",
        keyAdminRoutes: ["menu", "orders", "deliveries", "company-pos"],
        verticalFeatureNames: ["Menu & Food Categories", "Table & Reservation Management", "Kitchen/Order Workflow", "Takeaway & Delivery"],
      };
    case "event-ticketing":
      return {
        verticalKey,
        displayName: "Event & Ticketing",
        archetype: "EVENTS_TRAVEL",
        weights: SERVICE_BOOKING_WEIGHTS,
        notApplicableCategories: ["inventory_stock"],
        expectedDashboardMode: "API_ROUTE",
        expectedApiSlug: "events",
        keyAdminRoutes: ["manage-events", "manage-tickets", "manage-attendees", "manage-check-in", "manage-event-orders"],
        verticalFeatureNames: ["Event Creation", "Ticket Tiers & Pricing", "Attendee Check-in", "Event Revenue Tracking"],
      };
    case "real-estate":
      return {
        verticalKey,
        displayName: "Real Estate Agency",
        archetype: "REAL_ESTATE_PROPERTY",
        weights: SERVICE_BOOKING_WEIGHTS,
        notApplicableCategories: ["inventory_stock"],
        expectedDashboardMode: "API_ROUTE",
        expectedApiSlug: "real-estate",
        keyAdminRoutes: ["listings", "inquiries", "appointments", "offers", "agents"],
        verticalFeatureNames: ["Property Listings", "Lead Inquiries", "Property Showings", "Offers & Contracts"],
      };
    case "property-management":
      return {
        verticalKey,
        displayName: "Property Management",
        archetype: "REAL_ESTATE_PROPERTY",
        weights: SERVICE_BOOKING_WEIGHTS,
        notApplicableCategories: ["inventory_stock"],
        expectedDashboardMode: "DIRECT_SERVICE",
        keyAdminRoutes: ["properties", "leases", "invoices", "expenses"],
        verticalFeatureNames: ["Blocks & Units", "Tenant & Resident Directory", "Rent Collection", "Maintenance Requests"],
      };
    case "healthcare-clinics":
      return {
        verticalKey,
        displayName: "Healthcare & Clinics",
        archetype: "HEALTHCARE",
        weights: HEALTHCARE_WEIGHTS,
        notApplicableCategories: [],
        expectedDashboardMode: "DIRECT_SERVICE",
        keyAdminRoutes: ["health-appointments", "health-patients", "health-doctors", "health-billing", "health-prescriptions", "health-lab"],
        verticalFeatureNames: ["Patient Management", "Clinical Encounters", "Doctor Scheduling", "Prescriptions & Lab Orders", "Clinic Billing"],
      };
    case "automotive":
    case "automotive-2":
    case "automotive-store":
      return {
        verticalKey,
        displayName: verticalKey === "automotive-2" ? "Automotive Dealership v2" : "Automotive Dealership",
        archetype: "AUTOMOTIVE",
        weights: DEFAULT_WEIGHTS,
        notApplicableCategories: [],
        expectedDashboardMode: verticalKey === "automotive" ? "API_ROUTE" : "DIRECT_SERVICE",
        expectedApiSlug: verticalKey === "automotive" ? "automotive" : undefined,
        keyAdminRoutes: ["listings", "orders", "appointments", "customers"],
        verticalFeatureNames: ["Vehicle Inventory", "Test Drive / Service Bookings", "Vehicle Sales Orders", "Inquiry & Lead Tracking"],
      };
    case "travel-tourism":
      return {
        verticalKey,
        displayName: "Travel & Tourism",
        archetype: "EVENTS_TRAVEL",
        weights: SERVICE_BOOKING_WEIGHTS,
        notApplicableCategories: ["inventory_stock"],
        expectedDashboardMode: "API_ROUTE",
        expectedApiSlug: "travel",
        keyAdminRoutes: ["travel-destinations", "travel-packages", "travel-bookings", "travel-inquiries"],
        verticalFeatureNames: ["Destinations Catalog", "Tour Packages", "Tour Bookings & Balances", "Tour Guides"],
      };
    case "fitness-wellness":
      return {
        verticalKey,
        displayName: "Fitness & Wellness",
        archetype: "SERVICE_BOOKING",
        weights: SERVICE_BOOKING_WEIGHTS,
        notApplicableCategories: ["inventory_stock"],
        expectedDashboardMode: "API_ROUTE",
        expectedApiSlug: "fitness",
        keyAdminRoutes: ["fitness-memberships", "fitness-classes", "fitness-check-in", "fitness-trainers", "fitness-bookings"],
        verticalFeatureNames: ["Memberships & Plans", "Gym Check-Ins", "Class Scheduling", "Trainer Portal"],
      };
    case "booking":
    case "barbershop":
    case "salon-spa":
      return {
        verticalKey,
        displayName:
          verticalKey === "barbershop"
            ? "Barbershop & Grooming"
            : verticalKey === "salon-spa"
            ? "Salon & Spa"
            : "Booking & Appointments",
        archetype: "SERVICE_BOOKING",
        weights: SERVICE_BOOKING_WEIGHTS,
        notApplicableCategories: ["inventory_stock"],
        expectedDashboardMode:
          verticalKey === "barbershop" || verticalKey === "salon-spa"
            ? "DIRECT_SERVICE"
            : "API_ROUTE",
        expectedApiSlug: verticalKey === "booking" ? "booking" : undefined,
        keyAdminRoutes: ["appointments", "service-bookings", "staff", "company-pos"],
        verticalFeatureNames: ["Appointment Calendar", "Service Duration & Pricing", "Staff Assignment", "POS & Walk-ins"],
      };
    case "drycleaning":
      return {
        verticalKey,
        displayName: "Drycleaning & Laundry",
        archetype: "SERVICE_BOOKING",
        weights: SERVICE_BOOKING_WEIGHTS,
        notApplicableCategories: ["inventory_stock"],
        expectedDashboardMode: "DIRECT_SERVICE",
        keyAdminRoutes: ["job-cards", "orders", "customers", "deliveries"],
        verticalFeatureNames: ["Garment Intake", "Wash/Dry/Press Stage Tracking", "Ready for Collection", "Pickup & Delivery"],
      };
    case "portfolio-personal-branding":
    case "company-portfolio":
    case "executive-coach":
    case "public-speaking":
    case "consultant-coach":
      return {
        verticalKey,
        displayName:
          verticalKey === "executive-coach"
            ? "Executive Coaching"
            : verticalKey === "public-speaking"
            ? "Public Speaking"
            : verticalKey === "company-portfolio"
            ? "Company Portfolio & Commodities"
            : verticalKey === "consultant-coach"
            ? "Consultant & Coach"
            : "Portfolio & Personal Branding",
        archetype: "PORTFOLIO_COACHING",
        weights: CONTENT_PORTFOLIO_WEIGHTS,
        notApplicableCategories: ["inventory_stock"],
        expectedDashboardMode:
          verticalKey === "portfolio-personal-branding" || verticalKey === "consultant-coach"
            ? "API_ROUTE"
            : "DIRECT_SERVICE",
        expectedApiSlug:
          verticalKey === "portfolio-personal-branding"
            ? "portfolio"
            : verticalKey === "consultant-coach"
            ? "coach"
            : undefined,
        keyAdminRoutes: ["listings", "inquiries", "appointments", "blogs"],
        verticalFeatureNames: ["Portfolio/Program Showcase", "Client Inquiries", "Session Bookings", "Testimonials & Case Studies"],
      };
    case "security-services":
      return {
        verticalKey,
        displayName: "Security Services",
        archetype: "SERVICE_BOOKING",
        weights: SERVICE_BOOKING_WEIGHTS,
        notApplicableCategories: ["inventory_stock"],
        expectedDashboardMode: "DIRECT_SERVICE",
        keyAdminRoutes: ["access", "staff", "service-bookings", "incidents"],
        verticalFeatureNames: ["Guard & Staff Roster", "Access Control & Passes", "Security Incidents", "Client Contracts"],
      };
    case "logistics":
    case "delivery-logistics":
      return {
        verticalKey,
        displayName: "Logistics & Delivery",
        archetype: "LOGISTICS_TRANSPORT",
        weights: LOGISTICS_WEIGHTS,
        notApplicableCategories: [],
        expectedDashboardMode: "DIRECT_SERVICE",
        keyAdminRoutes: ["logistics-shipments", "logistics-drivers", "logistics-vehicles", "logistics-routes", "logistics-tracking"],
        verticalFeatureNames: ["Shipment Dispatch", "Driver Management", "Fleet & Vehicles", "Live Delivery Tracking"],
      };
    default:
      return {
        verticalKey: verticalKey || "ecommerce",
        displayName: "Retail & E-Commerce",
        archetype: "RETAIL_COMMERCE",
        weights: DEFAULT_WEIGHTS,
        notApplicableCategories: [],
        expectedDashboardMode: "DIRECT_SERVICE",
        keyAdminRoutes: ["listings", "orders", "inventory", "customers", "company-pos"],
        verticalFeatureNames: ["Product Catalog", "Cart & Checkout", "POS Terminal", "Order Fulfillment"],
      };
  }
}
