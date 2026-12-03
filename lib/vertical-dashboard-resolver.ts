import { resolveCanonicalTemplate } from "@/lib/website-builder/template-registry";
import { normalizeCategory } from "@/utils/normalizeCategory";

export type EducationModelType =
  | "SCHOOL"
  | "ONLINE_COURSES"
  | "TRAINING_INSTITUTE"
  | "HYBRID";

export type CanonicalVerticalKey =
  | "service-provider"
  | "blog-content"
  | "educational-online-courses"
  | "school-management"
  | "online-courses"
  | "training-institute"
  | "hybrid-education"
  | "school-principal"
  | "nonprofit-community"
  | "restaurant-food-delivery"
  | "event-ticketing"
  | "real-estate"
  | "property-management"
  | "healthcare-clinics"
  | "media-entertainment"
  | "finance-legal"
  | "automotive"
  | "automotive-2"
  | "automotive-store"
  | "travel-tourism"
  | "fitness-wellness"
  | "booking"
  | "barbershop"
  | "salon-spa"
  | "drycleaning"
  | "portfolio-personal-branding"
  | "company-portfolio"
  | "security-services"
  | "logistics"
  | "delivery-logistics"
  | "executive-coach"
  | "public-speaking"
  | "consultant-coach"
  | "saas"
  | "ecommerce"
  | "uncategorized";

export interface VerticalTaxonomyResolution {
  verticalKey: CanonicalVerticalKey;
  menuCategoryType: string;
  templateId: string;
  categoryKey: string;
  variantLower: string;
  educationModel?: EducationModelType | null;
  isOnlineCoursesAcademy: boolean;
  isPhysicalSchoolCategory: boolean;
  isLastMileDelivery: boolean;
  isCommoditiesDesk: boolean;
  isSecurityConsulting: boolean;
}

const ECOMMERCE_VARIANT_MENUS: Record<string, string> = {
  "agrovet": "Agrovet Store",
  "agrovet store": "Agrovet Store",
  "baby store": "Baby Store",
  "bike store": "Bike Store",
  "book store": "Book Store",
  "cake store": "Cake Store",
  "earphones store": "Earphones Store",
  "fashion shop": "Fashion Shop",
  "flowers store": "Flowers Store",
  "furniture shop": "Furniture Shop",
  "gaming store": "Gaming Store",
  "glasses store": "Glasses Store",
  "groceries store": "Groceries Store",
  "hardware store": "Hardware Shop",
  "hardware shop": "Hardware Shop",
  "honey store": "Honey Store",
  "meat store": "Meat Store",
  "motorcycle store": "Motorcycle Store",
  "peanuts store": "Peanuts Store",
  "pets store": "Pets Store",
  "shoes store": "Shoes Store",
  "watch store": "Watch Store",
};

/**
 * Authoritative multi-vertical taxonomy resolver.
 * Resolves the operational dashboard vertical and sidebar menu category from
 * the company's canonical template (`resolveCanonicalTemplate`), `variant`, and `category`.
 * Sample company slugs are used only as a last-resort fallback when a legacy/sample record
 * has a generic parent category without a populated variant.
 */
export function resolveVerticalTaxonomy(
  company?: {
    id?: string | null;
    name?: string | null;
    slug?: string | null;
    category?: string | null;
    variant?: string | null;
    educationModel?: EducationModelType | string | null;
    educationModules?: string[] | null;
    website?: { templateKey?: string | null } | null;
  } | null,
  fallbackSlug?: string,
  userRole?: string
): VerticalTaxonomyResolution {
  const rawCategory = (company?.category || "").trim();
  const rawVariant = (company?.variant || "").trim();
  const rawName = (company?.name || "").trim();
  const effectiveSlug = (company?.slug || fallbackSlug || "").trim().toLowerCase();

  const categoryKey = normalizeCategory(rawCategory || userRole || "");
  const categoryLower = rawCategory.toLowerCase();
  const variantLower = rawVariant.toLowerCase();
  const nameLower = rawName.toLowerCase();
  const explicitEducationModel = (company?.educationModel || "").toUpperCase() as EducationModelType | "";

  let templateId = "";
  if (company && (company.category || company.variant || company.website?.templateKey)) {
    try {
      const resolved = resolveCanonicalTemplate(
        company.category,
        company.variant,
        company.website?.templateKey
      );
      templateId = resolved?.id || "";
    } catch {
      templateId = "";
    }
  }

  // 0. Authoritative Explicit EducationModel Classification (Takes Precedence Over Shared Slugs/Templates)
  if (explicitEducationModel === "SCHOOL") {
    return {
      verticalKey: "school-management",
      menuCategoryType: "School Management",
      templateId: templateId || "school@v1",
      categoryKey,
      variantLower,
      educationModel: "SCHOOL",
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: true,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (explicitEducationModel === "ONLINE_COURSES") {
    return {
      verticalKey: "online-courses",
      menuCategoryType: "Online Courses",
      templateId: templateId || "courses@v1",
      categoryKey,
      variantLower,
      educationModel: "ONLINE_COURSES",
      isOnlineCoursesAcademy: true,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (explicitEducationModel === "TRAINING_INSTITUTE") {
    return {
      verticalKey: "training-institute",
      menuCategoryType: "Training Institute",
      templateId: templateId || "courses@v1",
      categoryKey,
      variantLower,
      educationModel: "TRAINING_INSTITUTE",
      isOnlineCoursesAcademy: true,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (explicitEducationModel === "HYBRID") {
    return {
      verticalKey: "hybrid-education",
      menuCategoryType: "Hybrid Education",
      templateId: templateId || "courses@v1",
      categoryKey,
      variantLower,
      educationModel: "HYBRID",
      isOnlineCoursesAcademy: true,
      isPhysicalSchoolCategory: true,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 1. Legacy & Category-Based Distinction (When educationModel is not yet set)
  const hasExplicitSchoolSignal =
    templateId === "school@v1" ||
    effectiveSlug === "educational-online-courses" ||
    nameLower.includes("school") ||
    [
      "school",
      "schools",
      "school management",
      "education",
      "head teacher",
      "school head",
      "high school",
      "primary school",
      "academy",
      "college",
      "kindergarten",
      "daycare",
    ].includes(categoryKey);

  const isExplicitOnlineCourses =
    categoryKey === "online courses" ||
    categoryKey === "online-courses" ||
    (!hasExplicitSchoolSignal &&
      (templateId === "courses@v1" ||
        templateId === "courses-2@v1" ||
        templateId === "courses-3@v1" ||
        variantLower.includes("online course") ||
        variantLower.includes("courses layout")));

  const isExplicitTraining = categoryKey === "training institute" || categoryKey === "training-institute";
  const isExplicitHybrid = categoryKey === "hybrid education" || categoryKey === "hybrid-education";

  const isOnlineCoursesAcademy = isExplicitOnlineCourses || isExplicitTraining || isExplicitHybrid;
  const isPhysicalSchoolCategory =
    !isExplicitOnlineCourses &&
    !isExplicitTraining &&
    (hasExplicitSchoolSignal || categoryKey === "educational & online courses");

  // 2. Sub-vertical & Specialized Vertical Resolution (Template + Variant + Category First)

  // 2.1 Barbershop & Men's Grooming
  if (
    templateId === "barbershop@v1" ||
    variantLower.includes("barbershop") ||
    variantLower === "barber" ||
    categoryKey === "barbershop" ||
    categoryKey === "barbershop store" ||
    effectiveSlug === "barbershop"
  ) {
    return {
      verticalKey: "barbershop",
      menuCategoryType: variantLower.includes("store") || categoryKey === "barbershop store" ? "Barbershop Store" : "Barbershop",
      templateId: templateId || "barbershop@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 2.1b Salon & Spa (Dedicated Beauty Salon & Spa Bookings)
  if (
    templateId === "salon-bookings@v1" ||
    variantLower.includes("salon") ||
    variantLower === "spa" ||
    variantLower.includes("salon & spa") ||
    categoryKey === "salon & spa" ||
    categoryKey === "salon-spa" ||
    categoryKey === "salon" ||
    categoryKey === "spa" ||
    effectiveSlug === "salon-spa-demo"
  ) {
    return {
      verticalKey: "salon-spa",
      menuCategoryType: "Salon & Spa",
      templateId: templateId || "salon-bookings@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 2.2 Drycleaning & Garment Care
  if (
    templateId === "drycleaning@v1" ||
    variantLower.includes("drycleaning") ||
    variantLower.includes("dry cleaning") ||
    variantLower.includes("dry-cleaning") ||
    variantLower.includes("laundry") ||
    categoryKey === "drycleaning" ||
    categoryKey === "dry cleaning" ||
    effectiveSlug === "drycleaning"
  ) {
    return {
      verticalKey: "drycleaning",
      menuCategoryType: "Drycleaning",
      templateId: templateId || "drycleaning@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 2.3 Property Management (Distinct from Real Estate Sales/Brokerage)
  if (
    templateId === "property-management@v1" ||
    variantLower.includes("property management") ||
    variantLower.includes("property manager") ||
    variantLower.includes("property-management") ||
    categoryKey === "property management" ||
    effectiveSlug === "property-management"
  ) {
    return {
      verticalKey: "property-management",
      menuCategoryType: "Property Management",
      templateId: templateId || "property-management@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 2.4 Automotive Store (Auto Parts & Motor Accessories Retail — Distinct from Dealership)
  if (
    templateId === "ecommerce-accessories@v1" ||
    variantLower.includes("automotive store") ||
    variantLower.includes("automotive & motor accessories") ||
    variantLower.includes("auto parts") ||
    variantLower.includes("motor accessories") ||
    categoryKey === "automotive store" ||
    effectiveSlug === "automotive-store" ||
    effectiveSlug === "automotive store"
  ) {
    return {
      verticalKey: "automotive-store",
      menuCategoryType: "Automotive Store",
      templateId: templateId || "ecommerce-accessories@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 2.5 Automotive-2 (Multi-Brand Car Dealership 2 — Scoped strictly to Automotive)
  const isAutomotive2Variant =
    variantLower.includes("car dealership 2") ||
    variantLower.includes("dealership 2") ||
    variantLower.includes("dealership-2") ||
    variantLower.includes("automotive-2") ||
    variantLower.includes("automotive 2") ||
    (categoryKey === "automotive" && variantLower === "2");

  if (
    templateId === "automotive-2@v1" ||
    isAutomotive2Variant ||
    categoryKey === "car dealership 2" ||
    categoryKey === "automotive 2" ||
    effectiveSlug === "automotive-2"
  ) {
    return {
      verticalKey: "automotive-2",
      menuCategoryType: "Car Dealership 2",
      templateId: templateId || "automotive-2@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 2.6 Automotive (Standard Car Dealership & Service Bays)
  if (
    templateId === "automotive@v1" ||
    categoryKey === "automotive" ||
    categoryKey === "car dealership" ||
    variantLower.includes("car dealership") ||
    effectiveSlug === "automotive"
  ) {
    return {
      verticalKey: "automotive",
      menuCategoryType: "Car Dealership",
      templateId: templateId || "automotive@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 2.7 Public Speaking (Keynote Speaker & Stage Engagements)
  if (
    templateId === "public-speaking@v1" ||
    categoryKey === "public speaking" ||
    variantLower.includes("public speaking") ||
    variantLower.includes("speaker site") ||
    variantLower.includes("keynote") ||
    effectiveSlug === "public-speaking"
  ) {
    return {
      verticalKey: "public-speaking",
      menuCategoryType: "Public Speaking",
      templateId: templateId || "public-speaking@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 2.8 Executive Coach vs Consultant & Coach
  const isExecutiveCoachVariant =
    variantLower.includes("executive coach") ||
    variantLower.includes("executive") ||
    categoryKey === "executive coach" ||
    effectiveSlug === "executive-coach";

  if (
    isExecutiveCoachVariant &&
    (categoryKey === "consultant & coach" ||
      categoryKey === "executive coach" ||
      templateId === "consultancy@v1" ||
      effectiveSlug === "executive-coach")
  ) {
    return {
      verticalKey: "executive-coach",
      menuCategoryType: "Consultant & Coach",
      templateId: templateId || "consultancy@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId === "consultancy@v1" ||
    categoryKey === "consultant & coach" ||
    categoryKey === "consultancy" ||
    effectiveSlug === "consultant-coach"
  ) {
    return {
      verticalKey: "consultant-coach",
      menuCategoryType: "Consultant & Coach",
      templateId: templateId || "consultancy@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 2.9 Security Services & Security Consulting
  if (
    templateId === "security@v1" ||
    templateId === "security-2@v1" ||
    categoryKey === "security" ||
    categoryKey === "security services" ||
    categoryKey === "security consulting" ||
    variantLower.includes("security") ||
    effectiveSlug.startsWith("security-services")
  ) {
    const isSecurityConsulting =
      templateId === "security-2@v1" ||
      variantLower.includes("consulting") ||
      categoryKey === "security consulting";
    return {
      verticalKey: "security-services",
      menuCategoryType: "Security Services",
      templateId: templateId || (isSecurityConsulting ? "security-2@v1" : "security@v1"),
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting,
    };
  }

  // 2.10 Company Portfolio & Precious Metals / Commodities Trading Desk (Aurum)
  const isCommoditiesDesk =
    nameLower.includes("aurum") ||
    nameLower.includes("precious metal") ||
    nameLower.includes("bullion") ||
    variantLower.includes("aurum") ||
    variantLower.includes("precious metal") ||
    variantLower.includes("bullion") ||
    variantLower.includes("commodit") ||
    effectiveSlug.includes("aurum");

  if (
    isCommoditiesDesk ||
    templateId === "company-portfolio@v1" ||
    templateId === "company-portfolio-light@v1" ||
    templateId === "company-portfolio-premium@v1" ||
    categoryKey === "company portfolio" ||
    variantLower.includes("company portfolio")
  ) {
    return {
      verticalKey: "company-portfolio",
      menuCategoryType: "Company Portfolio",
      templateId: templateId || "company-portfolio@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk,
      isSecurityConsulting: false,
    };
  }

  // 2.11 Logistics (Freight & Supply Chain) vs Delivery & Logistics (Last-Mile Courier)
  const isRestaurantCategoryOrVariant =
    templateId.startsWith("restaurant") ||
    categoryKey === "restaurant & food delivery" ||
    variantLower.includes("restaurant") ||
    variantLower.includes("food delivery");

  if (
    !isRestaurantCategoryOrVariant &&
    (templateId === "delivery@v1" ||
      categoryKey === "delivery & logistics" ||
      categoryKey === "logistics" ||
      variantLower.includes("logistics") ||
      variantLower.includes("delivery") ||
      effectiveSlug === "logistics" ||
      effectiveSlug === "delivery-logistics")
  ) {
    const isLastMileDelivery =
      effectiveSlug === "delivery-logistics" ||
      (categoryKey === "delivery & logistics" && effectiveSlug !== "logistics" && !variantLower.includes("freight")) ||
      variantLower.includes("courier") ||
      variantLower.includes("last-mile") ||
      variantLower.includes("express delivery");

    return {
      verticalKey: isLastMileDelivery ? "delivery-logistics" : "logistics",
      menuCategoryType: "Delivery & Logistics",
      templateId: templateId || "delivery@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 2.12 Online Courses / Training Institute / Hybrid Education
  if (isExplicitHybrid) {
    return {
      verticalKey: "hybrid-education",
      menuCategoryType: "Hybrid Education",
      templateId: templateId || "courses@v1",
      categoryKey,
      variantLower,
      educationModel: "HYBRID",
      isOnlineCoursesAcademy: true,
      isPhysicalSchoolCategory: true,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (isExplicitTraining) {
    return {
      verticalKey: "training-institute",
      menuCategoryType: "Training Institute",
      templateId: templateId || "courses@v1",
      categoryKey,
      variantLower,
      educationModel: "TRAINING_INSTITUTE",
      isOnlineCoursesAcademy: true,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (isOnlineCoursesAcademy) {
    return {
      verticalKey: "online-courses",
      menuCategoryType: "Online Courses",
      templateId: templateId || "courses@v1",
      categoryKey,
      variantLower,
      educationModel: "ONLINE_COURSES",
      isOnlineCoursesAcademy: true,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 2.13 Physical K-12 Schools (including legacy "Educational & Online Courses" schools)
  if (isPhysicalSchoolCategory) {
    return {
      verticalKey: "school-management",
      menuCategoryType: "School Management",
      templateId: templateId || "school@v1",
      categoryKey,
      variantLower,
      educationModel: "SCHOOL",
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: true,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 3. Standard Primary Vertical Categories
  if (
    templateId.startsWith("serviceprovider") ||
    templateId === "services@v1" ||
    categoryKey === "service provider" ||
    categoryKey === "services" ||
    effectiveSlug === "service-provider"
  ) {
    return {
      verticalKey: "service-provider",
      menuCategoryType: "Service Provider",
      templateId: templateId || "services@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("booking") ||
    templateId === "salon-bookings@v1" ||
    categoryKey === "booking & appointments" ||
    categoryKey === "bookings" ||
    effectiveSlug === "booking"
  ) {
    return {
      verticalKey: "booking",
      menuCategoryType: "Booking & Appointments",
      templateId: templateId || "bookings@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("blog") ||
    categoryKey === "blog & content" ||
    effectiveSlug === "blog-content"
  ) {
    return {
      verticalKey: "blog-content",
      menuCategoryType: "Blog & Content",
      templateId: templateId || "blog@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("nonprofit") ||
    categoryKey === "nonprofit & community" ||
    effectiveSlug === "nonprofit-community"
  ) {
    return {
      verticalKey: "nonprofit-community",
      menuCategoryType: "Nonprofit & Community",
      templateId: templateId || "nonprofit@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("restaurant") ||
    categoryKey === "restaurant & food delivery" ||
    effectiveSlug === "restaurant-food-delivery"
  ) {
    return {
      verticalKey: "restaurant-food-delivery",
      menuCategoryType: "Restaurant & Food Delivery",
      templateId: templateId || "restaurant@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("events") ||
    categoryKey === "event & ticketing" ||
    effectiveSlug === "event-ticketing"
  ) {
    return {
      verticalKey: "event-ticketing",
      menuCategoryType: "Event & Ticketing",
      templateId: templateId || "events@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("realestate") ||
    templateId === "real-estate@v1" ||
    categoryKey === "real estate" ||
    effectiveSlug === "real-estate"
  ) {
    return {
      verticalKey: "real-estate",
      menuCategoryType: "Real Estate",
      templateId: templateId || "realestate@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("healthcare") ||
    categoryKey === "healthcare & clinics" ||
    effectiveSlug === "healthcare-clinics"
  ) {
    return {
      verticalKey: "healthcare-clinics",
      menuCategoryType: "Healthcare & Clinics",
      templateId: templateId || "healthcare@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("media") ||
    categoryKey === "media & entertainment" ||
    effectiveSlug === "media-entertainment"
  ) {
    return {
      verticalKey: "media-entertainment",
      menuCategoryType: "Media & Entertainment",
      templateId: templateId || "media@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("finance") ||
    categoryKey === "finance & legal" ||
    effectiveSlug === "finance-legal"
  ) {
    return {
      verticalKey: "finance-legal",
      menuCategoryType: "Finance & Legal",
      templateId: templateId || "finance@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("travel") ||
    categoryKey === "travel & tourism" ||
    effectiveSlug === "travel-tourism"
  ) {
    return {
      verticalKey: "travel-tourism",
      menuCategoryType: "Travel & Tourism",
      templateId: templateId || "travel@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("fitness") ||
    templateId === "gym@v1" ||
    categoryKey === "fitness & wellness" ||
    effectiveSlug === "fitness-wellness"
  ) {
    return {
      verticalKey: "fitness-wellness",
      menuCategoryType: "Fitness & Wellness",
      templateId: templateId || "fitness@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId === "company-portfolio@v1" ||
    templateId === "company-portfolio-light@v1" ||
    templateId === "company-portfolio-premium@v1" ||
    categoryKey === "corporate" ||
    categoryKey === "company portfolio" ||
    effectiveSlug === "company-portfolio" ||
    effectiveSlug === "company-portfolio-light" ||
    effectiveSlug === "company-portfolio-premium"
  ) {
    return {
      verticalKey: "company-portfolio",
      menuCategoryType: "Company Portfolio",
      templateId: templateId || "company-portfolio@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("portfolio") ||
    categoryKey === "portfolio & personal branding" ||
    effectiveSlug === "portfolio-personal-branding"
  ) {
    return {
      verticalKey: "portfolio-personal-branding",
      menuCategoryType: "Portfolio & Personal Branding",
      templateId: templateId || "portfolio@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  if (
    templateId.startsWith("saas") ||
    templateId === "dashboards@v1" ||
    categoryKey === "saas & web apps" ||
    categoryKey === "dashboards"
  ) {
    return {
      verticalKey: "saas",
      menuCategoryType: "SaaS & Web Apps",
      templateId: templateId || "saas@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  // 4. E-Commerce & Specialty Retail Variants
  const matchedSpecialtyMenu =
    ECOMMERCE_VARIANT_MENUS[variantLower] || ECOMMERCE_VARIANT_MENUS[categoryKey];
  if (
    matchedSpecialtyMenu ||
    templateId.startsWith("ecommerce") ||
    templateId.startsWith("furniture") ||
    templateId.startsWith("fashion") ||
    templateId.startsWith("marketplace") ||
    templateId.startsWith("directory") ||
    categoryKey === "ecommerce" ||
    categoryLower === "e-commerce" ||
    categoryKey === "marketplace" ||
    categoryKey === "directory & listings" ||
    categoryKey === "retail" ||
    categoryKey === "general store" ||
    categoryKey === "electronics" ||
    categoryKey === "fashion" ||
    categoryKey === "furniture"
  ) {
    let menuType = matchedSpecialtyMenu || "E-commerce";
    if (templateId.startsWith("furniture") || categoryKey === "furniture") menuType = "Furniture Shop";
    else if (templateId.startsWith("fashion") || categoryKey === "fashion") menuType = "Fashion Shop";
    if (categoryKey === "directory & listings") menuType = "Directory & Listings";
    return {
      verticalKey: "ecommerce",
      menuCategoryType: menuType,
      templateId: templateId || "ecommerce@v1",
      categoryKey,
      variantLower,
      isOnlineCoursesAcademy: false,
      isPhysicalSchoolCategory: false,
      isLastMileDelivery: false,
      isCommoditiesDesk: false,
      isSecurityConsulting: false,
    };
  }

  return {
    verticalKey: "uncategorized",
    menuCategoryType: rawCategory || "Other",
    templateId,
    categoryKey,
    variantLower,
    isOnlineCoursesAcademy: false,
    isPhysicalSchoolCategory: false,
    isLastMileDelivery: false,
    isCommoditiesDesk: false,
    isSecurityConsulting: false,
  };
}
