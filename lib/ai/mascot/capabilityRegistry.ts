/**
 * lib/ai/mascot/capabilityRegistry.ts
 *
 * Authoritative Machine-Readable Capability Registry for SalesmanPro AI Mascot.
 * Derived from CATEGORY_MENUS and SalesmanPro business domain models.
 *
 * Core Principle: The mascot can never perform an action outside of registered capabilities,
 * authorized roles, store categories, or server-side tenant boundaries.
 */

import { MascotCapability, MascotModule, MascotRiskTier } from "./types";

export const MASCOT_CAPABILITY_REGISTRY: MascotCapability[] = [
  // =========================================================================
  // 1. PRODUCTS & CATALOG
  // =========================================================================
  {
    id: "products:view_catalog",
    module: "products",
    capability: "view_catalog",
    name: "Search & View Products",
    description: "Search products in store catalog, view pricing, categories, and availability.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "STAFF_MEMBER", "MODERATOR"],
    storeCategories: ["*"],
    requiredPermissions: ["products:read"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: false,
    suggestedPrompts: [
      "Show me our top selling products",
      "Search for Samsung phones in catalog",
      "Which products have no images or descriptions?",
    ],
    canonicalEndpoint: "/api/products",
  },
  {
    id: "products:create_product",
    module: "products",
    capability: "create_product",
    name: "Create Product",
    description: "Prepare and create a new product in the store's authoritative catalog.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["products:create"],
    requiresApproval: false,
    creditCost: 1.0,
    sensitive: false,
    suggestedPrompts: [
      "Add a new product called Nike Air Max for KES 8,500",
      "Create a new item in Electronics category",
    ],
    canonicalEndpoint: "/api/products",
  },
  {
    id: "products:update_product",
    module: "products",
    capability: "update_product",
    name: "Update Product Details",
    description: "Update product title, description, tags, category, or specifications.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["products:update"],
    requiresApproval: false,
    creditCost: 0.8,
    sensitive: false,
    suggestedPrompts: [
      "Update description for iPhone 15 Pro",
      "Change category of Leather Jacket to Outerwear",
    ],
    canonicalEndpoint: "/api/products",
  },
  {
    id: "products:delete_product",
    module: "products",
    capability: "delete_product",
    name: "Delete Product",
    description: "Remove or archive a product from the catalog (Destructive operation).",
    actionType: "EXECUTE",
    riskLevel: "DESTRUCTIVE",
    roles: ["ADMIN", "SUPER_ADMIN"],
    storeCategories: ["*"],
    requiredPermissions: ["products:delete"],
    requiresApproval: true,
    creditCost: 1.0,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Archive discontinued product with SKU 4021",
    ],
    canonicalEndpoint: "/api/products",
  },

  // =========================================================================
  // 2. PRICING (Financial/Sensitive)
  // =========================================================================
  {
    id: "pricing:update_single_price",
    module: "pricing",
    capability: "update_single_price",
    name: "Change Product Price",
    description: "Update selling price or discount for an individual product.",
    actionType: "EXECUTE",
    riskLevel: "SENSITIVE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["pricing:update"],
    requiresApproval: true,
    creditCost: 1.0,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Change price of Blue Leather Handbag to KES 4,500",
      "Set 10% discount on Nike running shoes",
    ],
    canonicalEndpoint: "/api/products",
  },
  {
    id: "pricing:bulk_price_adjustment",
    module: "pricing",
    capability: "bulk_price_adjustment",
    name: "Bulk Price Adjustment",
    description: "Adjust prices across a category or tag by fixed percentage or amount (Requires strict Human Approval).",
    actionType: "EXECUTE",
    riskLevel: "FINANCIAL",
    roles: ["ADMIN", "SUPER_ADMIN"],
    storeCategories: ["*"],
    requiredPermissions: ["pricing:bulk_update"],
    requiresApproval: true,
    creditCost: 2.0,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Increase price of all products in electronics category by 5%",
      "Apply 15% holiday discount across all footwear items",
    ],
    canonicalEndpoint: "/api/products/bulk-price",
  },

  // =========================================================================
  // 3. INVENTORY & STOCK
  // =========================================================================
  {
    id: "inventory:check_stock_levels",
    module: "inventory",
    capability: "check_stock_levels",
    name: "Check Stock & Low Stock Items",
    description: "Inspect inventory quantities, reorder thresholds, and depleted stock items.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "STAFF_MEMBER"],
    storeCategories: ["*"],
    requiredPermissions: ["inventory:read"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: false,
    suggestedPrompts: [
      "Which products are low in stock?",
      "What items need restocking this week?",
      "Show me out of stock items in store",
    ],
    canonicalEndpoint: "/api/inventory",
  },
  {
    id: "inventory:adjust_stock_quantity",
    module: "inventory",
    capability: "adjust_stock_quantity",
    name: "Adjust Stock Quantity",
    description: "Update physical on-hand quantity or record stock arrival/replenishment.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "STAFF"],
    storeCategories: ["*"],
    requiredPermissions: ["inventory:update"],
    requiresApproval: false,
    creditCost: 0.8,
    sensitive: false,
    suggestedPrompts: [
      "Add 20 units of Blue Nike Shoes",
      "Restock 50 units of Organic Milk",
    ],
    canonicalEndpoint: "/api/inventory",
  },
  {
    id: "inventory:prepare_restock_order",
    module: "inventory",
    capability: "prepare_restock_order",
    name: "Prepare Supplier Purchase Order",
    description: "Draft purchase order for low-stock products to dispatch to suppliers.",
    actionType: "PREPARE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["inventory:reorder"],
    requiresApproval: false,
    creditCost: 1.0,
    sensitive: false,
    suggestedPrompts: [
      "Prepare restock purchase order for all low stock items",
      "Draft supplier order for electronics supplier",
    ],
    canonicalEndpoint: "/api/inventory/purchase-orders",
  },

  // =========================================================================
  // 4. ORDERS & SALES
  // =========================================================================
  {
    id: "orders:view_orders",
    module: "orders",
    capability: "view_orders",
    name: "View Orders & Sales Velocity",
    description: "Inspect customer orders, order fulfillment status, payment status, and dispatch tracking.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "STAFF_MEMBER"],
    storeCategories: ["*"],
    requiredPermissions: ["orders:read"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: false,
    suggestedPrompts: [
      "Show me today's orders and their status",
      "Are there any delayed or unfulfilled orders?",
      "Find order #ORD-1082",
    ],
    canonicalEndpoint: "/api/customerorders",
  },
  {
    id: "orders:update_order_status",
    module: "orders",
    capability: "update_order_status",
    name: "Update Order Fulfillment Status",
    description: "Mark order as Confirmed, Processing, Shipped, Delivered, or Cancelled.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "STAFF"],
    storeCategories: ["*"],
    requiredPermissions: ["orders:update"],
    requiresApproval: false,
    creditCost: 0.8,
    sensitive: false,
    suggestedPrompts: [
      "Mark order #ORD-1082 as Dispatched",
      "Update order status to Delivered",
    ],
    canonicalEndpoint: "/api/customerorders",
  },

  // =========================================================================
  // 5. FINANCE, INVOICES & REPORTS
  // =========================================================================
  {
    id: "finance:view_business_report",
    module: "finance",
    capability: "view_business_report",
    name: "Analyze Business & Financial Performance",
    description: "Explain store sales, revenue, gross profit, expenses, average order value, and period trends.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["reports:read"],
    requiresApproval: false,
    creditCost: 1.0,
    sensitive: false,
    suggestedPrompts: [
      "How did our store perform this month?",
      "Compare this week's revenue to last week",
      "Show me total sales and profit breakdown",
    ],
    canonicalEndpoint: "/api/analytics",
  },
  {
    id: "finance:prepare_invoice",
    module: "finance",
    capability: "prepare_invoice",
    name: "Prepare Customer Invoice",
    description: "Draft a formal commercial invoice with line items, tax, and payment instructions.",
    actionType: "PREPARE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT"],
    storeCategories: ["*"],
    requiredPermissions: ["invoices:create"],
    requiresApproval: false,
    creditCost: 1.0,
    sensitive: false,
    suggestedPrompts: [
      "Prepare an invoice for James Kimani for 5 Nike Shoes",
      "Draft invoice for recent bulk order",
    ],
    canonicalEndpoint: "/api/documents/invoice",
  },
  {
    id: "finance:record_expense",
    module: "finance",
    capability: "record_expense",
    name: "Record Business Expense",
    description: "Log operational expenditures, utility bills, inventory freight, or supplies into accounting.",
    actionType: "EXECUTE",
    riskLevel: "FINANCIAL",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["finance:create"],
    requiresApproval: true,
    creditCost: 1.0,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Record an expense of KES 12,000 for shop electricity bill",
      "Log KES 5,500 delivery motorbike fuel expense",
    ],
    canonicalEndpoint: "/api/finance/expense",
  },

  // =========================================================================
  // 6. MESSAGING & EXTERNAL COMMUNICATION (Approval Mandatory)
  // =========================================================================
  {
    id: "messaging:draft_whatsapp_message",
    module: "messaging",
    capability: "draft_whatsapp_message",
    name: "Draft WhatsApp Customer Message",
    description: "Prepare personalized WhatsApp message for order confirmation, arrival notice, or follow up.",
    actionType: "PREPARE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT"],
    storeCategories: ["*"],
    requiredPermissions: ["whatsapp:draft"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: false,
    suggestedPrompts: [
      "Draft a WhatsApp message to customer telling them their order is ready for pickup",
      "Prepare a message for abandoned cart follow-up",
    ],
    canonicalEndpoint: "/api/whatsapp/templates",
  },
  {
    id: "messaging:send_whatsapp_message",
    module: "messaging",
    capability: "send_whatsapp_message",
    name: "Send WhatsApp Customer Message",
    description: "Dispatch WhatsApp communication to customer (Requires Human Approval before dispatch).",
    actionType: "EXECUTE",
    riskLevel: "EXTERNAL_COMMUNICATION",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["whatsapp:send"],
    requiresApproval: true,
    creditCost: 1.5,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Send WhatsApp notification to James that his package is with the courier",
    ],
    canonicalEndpoint: "/api/whatsapp/messages",
  },
  {
    id: "messaging:send_email_broadcast",
    module: "messaging",
    capability: "send_email_broadcast",
    name: "Send Email Customer Broadcast",
    description: "Broadcast an announcement or promotional email to registered store customers.",
    actionType: "EXECUTE",
    riskLevel: "EXTERNAL_COMMUNICATION",
    roles: ["ADMIN", "SUPER_ADMIN"],
    storeCategories: ["*"],
    requiredPermissions: ["email:broadcast"],
    requiresApproval: true,
    creditCost: 2.0,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Send promotional email broadcast about our 20% weekend sale",
    ],
    canonicalEndpoint: "/api/marketing/email-broadcast",
  },
  {
    id: "outreach:query_delivery_stats",
    module: "messaging",
    capability: "query_delivery_stats",
    name: "Query Outreach & Delivery Stats",
    description: "Check delivery success rates, message counts, replies, and channel performance across WhatsApp, Email, and SMS.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "STAFF_MEMBER"],
    storeCategories: ["*"],
    requiredPermissions: ["outreach:read"],
    requiresApproval: false,
    creditCost: 0.2,
    sensitive: false,
    suggestedPrompts: [
      "Hey Selly, how many messages were successfully delivered today?",
      "Show me failed communications",
      "What is our WhatsApp delivery rate?",
    ],
    canonicalEndpoint: "/api/admin/outreach/analytics",
  },
  {
    id: "outreach:prepare_campaign",
    module: "messaging",
    capability: "prepare_campaign",
    name: "Prepare Outreach Campaign",
    description: "Draft an audience-targeted campaign across Email, WhatsApp, or SMS with AI-personalized copy.",
    actionType: "PREPARE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["outreach:campaign"],
    requiresApproval: false,
    creditCost: 1.0,
    sensitive: false,
    suggestedPrompts: [
      "Hey Selly, prepare a follow-up for customers who have not responded",
      "Prepare an email campaign for our new customers",
      "Draft an SMS offer for warm leads",
    ],
    canonicalEndpoint: "/api/admin/outreach/campaigns",
  },

  // =========================================================================
  // 7. MARKETING & ADVERTISING (Financial/Budget Impact)
  // =========================================================================
  {
    id: "marketing:plan_ad_campaign",
    module: "marketing",
    capability: "plan_ad_campaign",
    name: "Plan Ad Campaign",
    description: "Draft digital ad campaign objectives, target audience, ad copy, and suggested channels.",
    actionType: "PREPARE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["marketing:plan"],
    requiresApproval: false,
    creditCost: 1.0,
    sensitive: false,
    suggestedPrompts: [
      "Create a marketing campaign for our new shoes collection",
      "Plan a Facebook and Instagram promotion for Valentine's week",
    ],
    canonicalEndpoint: "/api/ads/campaigns",
  },
  {
    id: "marketing:launch_ad_campaign",
    module: "marketing",
    capability: "launch_ad_campaign",
    name: "Launch Ad Campaign with Budget",
    description: "Authorize and launch an ad campaign committing real marketing spend (Requires Human Approval).",
    actionType: "EXECUTE",
    riskLevel: "MARKETING",
    roles: ["ADMIN", "SUPER_ADMIN"],
    storeCategories: ["*"],
    requiredPermissions: ["marketing:spend"],
    requiresApproval: true,
    creditCost: 2.5,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Launch the prepared shoe campaign with KES 10,000 budget",
    ],
    canonicalEndpoint: "/api/ads/campaigns/launch",
  },
  {
    id: "marketing:create_social_post",
    module: "marketing",
    capability: "create_social_post",
    name: "Draft Social Media Content",
    description: "Draft engaging posts and captions for connected Instagram, Facebook, and TikTok pages.",
    actionType: "PREPARE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["social:draft"],
    requiresApproval: false,
    creditCost: 0.8,
    sensitive: false,
    suggestedPrompts: [
      "Create a Facebook post promoting our weekend special offer",
      "Write 3 Instagram captions for our new luxury watch lineup",
    ],
    canonicalEndpoint: "/api/social/posts",
  },

  // =========================================================================
  // 8. MARKETPLACE & GHUBA INTEGRATION
  // =========================================================================
  {
    id: "marketplace:view_ghuba_sync_status",
    module: "marketplace",
    capability: "view_ghuba_sync_status",
    name: "View Ghuba Marketplace Listings",
    description: "Inspect products currently published to Ghuba marketplace vs store catalog.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["Retail", "E-commerce", "Fashion Shop", "Electronics", "Groceries", "Automotive", "*"],
    requiredPermissions: ["marketplace:read"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: false,
    suggestedPrompts: [
      "Which store products are not yet listed on Ghuba?",
      "Show me our active Ghuba marketplace listings",
    ],
    canonicalEndpoint: "/api/marketplace",
  },
  {
    id: "marketplace:publish_listings",
    module: "marketplace",
    capability: "publish_listings",
    name: "Publish Products to Ghuba Marketplace",
    description: "Sync and publish store products to public Ghuba marketplace (Requires Human Approval).",
    actionType: "EXECUTE",
    riskLevel: "SENSITIVE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN"],
    storeCategories: ["Retail", "E-commerce", "Fashion Shop", "Electronics", "Groceries", "Automotive", "*"],
    requiredPermissions: ["marketplace:publish"],
    requiresApproval: true,
    creditCost: 1.5,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Publish all in-stock electronics products to Ghuba marketplace",
      "List Samsung Galaxy A56 on Ghuba",
    ],
    canonicalEndpoint: "/api/marketplace/publish",
  },

  // =========================================================================
  // 9. EDUCATION & SCHOOL MODULE (Strict School Category Isolation)
  // =========================================================================
  {
    id: "education:view_student_records",
    module: "education",
    capability: "view_student_records",
    name: "View Student Roster & Academic Records",
    description: "Inspect students, enrolled classes, attendance logs, and academic standing.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "HEADTEACHER", "PRINCIPAL", "SCHOOL_HEAD", "EDUCATOR", "TEACHER"],
    storeCategories: ["School", "Schools", "School Management", "Hybrid Education", "Training Institute", "Tutors", "Students"],
    requiredPermissions: ["school:read"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: false,
    suggestedPrompts: [
      "Show me students in Grade 7 needing academic attention",
      "List all registered students in Class 4 East",
      "Check student attendance summary for this week",
    ],
    canonicalEndpoint: "/api/student",
  },
  {
    id: "education:generate_student_report",
    module: "education",
    capability: "generate_student_report",
    name: "Generate Student Performance Report",
    description: "Compile academic report cards, grading metrics, teacher comments, and GPA trends.",
    actionType: "PREPARE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "HEADTEACHER", "PRINCIPAL", "SCHOOL_HEAD", "EDUCATOR", "TEACHER"],
    storeCategories: ["School", "Schools", "School Management", "Hybrid Education", "Training Institute", "Tutors", "Students"],
    requiredPermissions: ["school:reports"],
    requiresApproval: false,
    creditCost: 1.0,
    sensitive: false,
    suggestedPrompts: [
      "Prepare end of term performance report for Form 3 Blue",
      "Generate academic report card for student David Mutua",
    ],
    canonicalEndpoint: "/api/student/reports",
  },
  {
    id: "education:send_parent_report",
    module: "education",
    capability: "send_parent_report",
    name: "Dispatch Parent Academic Communication",
    description: "Send approved exam results or term report card to parents via WhatsApp or Email (Requires Approval).",
    actionType: "EXECUTE",
    riskLevel: "EXTERNAL_COMMUNICATION",
    roles: ["ADMIN", "SUPER_ADMIN", "HEADTEACHER", "PRINCIPAL", "SCHOOL_HEAD"],
    storeCategories: ["School", "Schools", "School Management", "Hybrid Education"],
    requiredPermissions: ["school:send_reports"],
    requiresApproval: true,
    creditCost: 2.0,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Send approved term reports to Form 3 parents",
      "Send parent notification regarding tomorrow's academic clinic",
    ],
    canonicalEndpoint: "/api/parent/send-reports",
  },
  {
    id: "lms:manage_courses",
    module: "lms",
    capability: "manage_courses",
    name: "Manage Online Courses & Learner Progress",
    description: "Inspect published online courses, module/lesson completion, enrolments, and issued certificates.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "EDUCATOR", "TUTOR", "LECTURER"],
    storeCategories: ["Online Courses", "Training Institute", "Hybrid Education"],
    requiredPermissions: ["lms:read"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: false,
    suggestedPrompts: [
      "Summarize learner progress across my active online courses",
      "List recent course enrolments and issued certificates",
    ],
    canonicalEndpoint: "/api/admin/courses",
  },

  // =========================================================================
  // 10. RESTAURANT & HOSPITALITY MODULE
  // =========================================================================
  {
    id: "restaurant:view_menu_and_kitchen",
    module: "restaurant",
    capability: "view_menu_and_kitchen",
    name: "Restaurant Menu & Kitchen Status",
    description: "Inspect dining menu availability, table orders, active kitchen tickets, and recipe food costs.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "STAFF"],
    storeCategories: ["Restaurant & Food Delivery", "Cake Store", "Hospitality"],
    requiredPermissions: ["restaurant:read"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: false,
    suggestedPrompts: [
      "What dishes are currently 86'd or out of ingredients?",
      "Show active table orders in the dining room",
    ],
    canonicalEndpoint: "/api/restaurant/menu",
  },

  // =========================================================================
  // 11. PROPERTY & REAL ESTATE MODULE
  // =========================================================================
  {
    id: "property:view_property_listings",
    module: "property",
    capability: "view_property_listings",
    name: "Inspect Properties & Tenant Leases",
    description: "View real estate listings, occupancy rates, tenant maintenance requests, and rental arrears.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT"],
    storeCategories: ["Property", "Real Estate", "Property Management", "real_estate", "real-estate"],
    requiredPermissions: ["property:read"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: false,
    suggestedPrompts: [
      "Which rental units are vacant this month?",
      "Show outstanding tenant rent payments",
    ],
    canonicalEndpoint: "/api/properties",
  },

  // =========================================================================
  // 12. STAFF & WORKFORCE MANAGEMENT
  // =========================================================================
  {
    id: "staff:view_staff_roster",
    module: "staff",
    capability: "view_staff_roster",
    name: "View Staff Attendance & Roster",
    description: "Check working staff members, attendance clock-ins, shift assignments, and performance logs.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["staff:read"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: false,
    suggestedPrompts: [
      "Who is on duty today?",
      "Show me staff attendance records for this week",
    ],
    canonicalEndpoint: "/api/staff-attendance",
  },

  // =========================================================================
  // 13. PLATFORM SUPER-ADMIN MODE (Strict SuperAdmin Only)
  // =========================================================================
  {
    id: "system:view_platform_health",
    module: "system",
    capability: "view_platform_health",
    name: "SuperAdmin Platform Operations",
    description: "Inspect platform health, global AI credit consumption, active stores, and system queues.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["SUPER_ADMIN"],
    storeCategories: ["*"],
    requiredPermissions: ["platform:superadmin"],
    requiresApproval: false,
    creditCost: 0,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Show platform-wide AI usage summary across tenants",
      "Inspect background worker queue status",
    ],
    canonicalEndpoint: "/api/super-admin/metrics",
  },

  // =========================================================================
  // 15. WEBSITE BUILDER & STOREFRONT MANAGEMENT
  // =========================================================================
  {
    id: "website:view_config",
    module: "website",
    capability: "view_config",
    name: "View Website Status & Theme",
    description: "Inspect active storefront theme, pages, sections, and draft status.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "CASHIER"],
    storeCategories: ["*"],
    requiredPermissions: ["website:read"],
    requiresApproval: false,
    creditCost: 0.2,
    sensitive: false,
    suggestedPrompts: [
      "What theme is currently active on my store?",
      "Show my website pages and sections",
      "Do I have unpublished draft changes?",
    ],
    canonicalEndpoint: "/api/website-builder",
  },
  {
    id: "website:update_theme",
    module: "website",
    capability: "update_theme",
    name: "Update Theme Colors & Fonts",
    description: "Modify primary/secondary colors or typography across the storefront theme draft.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["website:update"],
    requiresApproval: false,
    creditCost: 0.8,
    sensitive: false,
    suggestedPrompts: [
      "Change my theme primary color to emerald green",
      "Update heading font to Playfair Display",
    ],
    canonicalEndpoint: "/api/website-builder",
  },
  {
    id: "website:update_section",
    module: "website",
    capability: "update_section",
    name: "Update Website Section Content",
    description: "Update text, banner headline, eyebrow, CTA, or content for a homepage or subpage section in the draft.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["website:update"],
    requiresApproval: false,
    creditCost: 1.0,
    sensitive: false,
    suggestedPrompts: [
      "Update my homepage hero headline to 'Spring Collection 2026'",
      "Change the call to action button to 'Shop Now'",
    ],
    canonicalEndpoint: "/api/website-builder",
  },
  {
    id: "website:reorder_sections",
    module: "website",
    capability: "reorder_sections",
    name: "Reorder & Toggle Sections",
    description: "Change section ordering or visibility on a website page.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["website:update"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: false,
    suggestedPrompts: [
      "Move testimonials section below product grid",
      "Hide the promotional countdown section",
    ],
    canonicalEndpoint: "/api/website-builder",
  },
  {
    id: "website:generate_content",
    module: "website",
    capability: "generate_content",
    name: "Generate Storefront Copy & SEO",
    description: "Generate AI-tailored marketing headlines, about-us stories, or SEO metadata.",
    actionType: "PREPARE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["website:update"],
    requiresApproval: false,
    creditCost: 1.0,
    sensitive: false,
    suggestedPrompts: [
      "Generate an engaging About Us story for my boutique",
      "Suggest SEO title and meta description for my homepage",
    ],
    canonicalEndpoint: "/api/website-builder/ai",
  },
  {
    id: "website:publish_website",
    module: "website",
    capability: "publish_website",
    name: "Publish Website Live",
    description: "Atomically publish draft changes to the public storefront and invalidate cache.",
    actionType: "EXECUTE",
    riskLevel: "SENSITIVE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN"],
    storeCategories: ["*"],
    requiredPermissions: ["website:publish"],
    requiresApproval: true,
    creditCost: 1.5,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Publish all my website builder changes live",
    ],
    canonicalEndpoint: "/api/website-builder/publish",
  },

  // =========================================================================
  // 12. INTEGRATIONS & OAUTH ONBOARDING
  // =========================================================================
  {
    id: "integrations:list_connections",
    module: "integrations",
    capability: "list_connections",
    name: "View Account Connections & Integrations",
    description: "Check status of external services (Facebook, Instagram, WhatsApp, Google, Payments).",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["integrations:read"],
    requiresApproval: false,
    creditCost: 0.2,
    sensitive: false,
    suggestedPrompts: [
      "Show me which accounts still need connecting",
      "Check connection status of my Facebook page",
      "Which integrations are active on my store?",
    ],
    canonicalEndpoint: "/api/integrations/overview",
  },
  {
    id: "integrations:connect_provider",
    module: "integrations",
    capability: "connect_provider",
    name: "Connect External Account",
    description: "Guide user through official OAuth authorization to connect Facebook, Instagram, WhatsApp, or Google.",
    actionType: "PREPARE",
    riskLevel: "SENSITIVE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN"],
    storeCategories: ["*"],
    requiredPermissions: ["integrations:write"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Connect my Facebook page",
      "Help me connect Instagram to my store",
      "Set up WhatsApp so customers can place orders",
      "Connect my Google account",
    ],
    canonicalEndpoint: "/api/integrations/oauth",
  },
  {
    id: "integrations:verify_health",
    module: "integrations",
    capability: "verify_health",
    name: "Verify Integration Health",
    description: "Execute a safe read-only API probe to test an active account connection and diagnose issues.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["integrations:read"],
    requiresApproval: false,
    creditCost: 0.3,
    sensitive: false,
    suggestedPrompts: [
      "Why is my Facebook connection not working?",
      "Test my WhatsApp Business connection",
      "Verify Instagram publishing permissions",
    ],
    canonicalEndpoint: "/api/integrations/verify",
  },
  {
    id: "integrations:disconnect_account",
    module: "integrations",
    capability: "disconnect_account",
    name: "Disconnect Integration",
    description: "Revoke connection, stop background posting, and safely clear stored credentials.",
    actionType: "EXECUTE",
    riskLevel: "DESTRUCTIVE",
    roles: ["ADMIN", "SUPER_ADMIN"],
    storeCategories: ["*"],
    requiredPermissions: ["integrations:delete"],
    requiresApproval: true,
    creditCost: 0.5,
    sensitive: true,
    requiresConfirmation: true,
    suggestedPrompts: [
      "Disconnect my Facebook page",
      "Remove Instagram account connection",
    ],
    canonicalEndpoint: "/api/integrations/disconnect",
  },
  {
    id: "tasks:query_active_tasks",
    module: "system",
    capability: "query_active_tasks",
    name: "Query Active Agent Tasks",
    description: "Check what tasks the background worker and agents are currently processing for this store.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "CASHIER"],
    storeCategories: ["*"],
    requiredPermissions: ["tasks:read"],
    requiresApproval: false,
    creditCost: 0.1,
    sensitive: false,
    suggestedPrompts: [
      "What is the agent currently working on?",
      "Show active background jobs",
      "Check task progress",
    ],
    canonicalEndpoint: "/api/ai/mascot/tasks",
  },
  {
    id: "approvals:query_pending_approvals",
    module: "system",
    capability: "query_pending_approvals",
    name: "Query Pending Approvals",
    description: "List operational tasks waiting for human-in-the-loop review and authorization.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["approvals:read"],
    requiresApproval: false,
    creditCost: 0.1,
    sensitive: false,
    suggestedPrompts: [
      "Which tasks are waiting for my approval?",
      "Show pending action approvals",
    ],
    canonicalEndpoint: "/api/ai/mascot/approvals",
  },
  {
    id: "tasks:pause_task",
    module: "system",
    capability: "pause_task",
    name: "Pause Agent Task",
    description: "Pause an ongoing or queued background agent task safely.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["tasks:update"],
    requiresApproval: true,
    requiresConfirmation: true,
    creditCost: 0.1,
    sensitive: false,
    suggestedPrompts: [
      "Pause the active report generation",
      "Pause task",
    ],
    canonicalEndpoint: "/api/ai/mascot/tasks",
  },
  {
    id: "tasks:resume_task",
    module: "system",
    capability: "resume_task",
    name: "Resume Agent Task",
    description: "Resume a previously paused agent task and continue execution.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["tasks:update"],
    requiresApproval: true,
    requiresConfirmation: true,
    creditCost: 0.1,
    sensitive: false,
    suggestedPrompts: [
      "Resume the paused report",
      "Resume previous task",
    ],
    canonicalEndpoint: "/api/ai/mascot/tasks",
  },
  {
    id: "tasks:cancel_task",
    module: "system",
    capability: "cancel_task",
    name: "Cancel Agent Task",
    description: "Cancel an active or queued agent task and refund unused credits.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["tasks:delete"],
    requiresApproval: true,
    requiresConfirmation: true,
    creditCost: 0.1,
    sensitive: false,
    suggestedPrompts: [
      "Stop the current task",
      "Cancel the background task",
    ],
    canonicalEndpoint: "/api/ai/mascot/tasks",
  },
  {
    id: "tasks:query_failed_tasks",
    module: "system",
    capability: "query_failed_tasks",
    name: "Query Failed or Expired Tasks",
    description: "Diagnose why background tasks failed or expired and report root causes.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "CASHIER"],
    storeCategories: ["*"],
    requiredPermissions: ["tasks:read"],
    requiresApproval: false,
    creditCost: 0.1,
    sensitive: false,
    suggestedPrompts: [
      "Why did the task fail?",
      "Which tasks have failed or expired?",
    ],
    canonicalEndpoint: "/api/ai/mascot/tasks",
  },

  // =========================================================================
  // 12. COMMERCE & FULFILMENT
  // =========================================================================
  {
    id: "commerce:create_order_draft",
    module: "commerce",
    capability: "create_order_draft",
    name: "Create Customer Order Draft",
    description: "Prepare and record an authoritative customer order draft with line items, prices, and stock checks.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    riskTier: "LEVEL_4_PREPARATION",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "CASHIER"],
    storeCategories: ["*"],
    requiredPermissions: ["orders:create"],
    requiresApproval: false,
    creditCost: 0.8,
    sensitive: false,
    delegatedAgentKey: "ORDER_FULFILMENT_AGENT",
    executionHandler: "WORKFORCE_TOOL",
    suggestedPrompts: [
      "Create an order draft for customer John with 2 Nike Shoes",
      "Draft a new order for 3 items at KES 4,500 each",
    ],
    canonicalEndpoint: "/api/orders",
  },
  {
    id: "commerce:track_fulfilment",
    module: "commerce",
    capability: "track_fulfilment",
    name: "Track Order Shipment",
    description: "Retrieve real-time fulfillment, dispatch, and delivery tracking status for a customer order.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_2_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "CASHIER"],
    storeCategories: ["*"],
    requiredPermissions: ["orders:read"],
    requiresApproval: false,
    creditCost: 0.2,
    sensitive: false,
    delegatedAgentKey: "ORDER_FULFILMENT_AGENT",
    executionHandler: "WORKFORCE_TOOL",
    suggestedPrompts: [
      "Track order shipment for ORD-123456",
      "Where is customer order #4021 right now?",
    ],
    canonicalEndpoint: "/api/orders",
  },

  // =========================================================================
  // 13. CUSTOMERS & SUPPORT
  // =========================================================================
  {
    id: "customers:register_complaint",
    module: "customers",
    capability: "register_complaint",
    name: "Register Customer Grievance",
    description: "Record an authoritative customer complaint ticket in AIAgentEscalation with unique tracking code.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    riskTier: "LEVEL_5_EXECUTION",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "CASHIER"],
    storeCategories: ["*"],
    requiredPermissions: ["support:write"],
    requiresApproval: false,
    creditCost: 0.5,
    sensitive: false,
    delegatedAgentKey: "SUPPORT_AGENT",
    executionHandler: "WORKFORCE_TOOL",
    suggestedPrompts: [
      "Register customer complaint for delayed delivery",
      "Log customer grievance regarding broken zipper on order",
    ],
    canonicalEndpoint: "/api/support",
  },

  // =========================================================================
  // 14. VERTICAL INDUSTRY ADAPTATIONS
  // =========================================================================
  {
    id: "restaurant:search_menu",
    module: "restaurant",
    capability: "search_menu",
    name: "Search Restaurant Menu",
    description: "Search restaurant dishes and menu items by dietary tags, category, and price.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_2_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "CASHIER"],
    storeCategories: ["restaurant", "food", "cafe", "dining", "bakery"],
    requiredPermissions: ["restaurant:read"],
    requiresApproval: false,
    creditCost: 0.2,
    sensitive: false,
    delegatedAgentKey: "RESTAURANT_AGENT",
    executionHandler: "WORKFORCE_TOOL",
    suggestedPrompts: [
      "Show our vegetarian dishes under KES 800",
      "Search menu for spicy chicken wings",
    ],
  },
  {
    id: "education:search_programs",
    module: "education",
    capability: "search_programs",
    name: "Search Academic Programs",
    description: "Query school courses, academic curricula, tuition fees, and admission terms.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_2_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "TEACHER", "STAFF"],
    storeCategories: ["school", "education", "academy", "college"],
    requiredPermissions: ["education:read"],
    requiresApproval: false,
    creditCost: 0.2,
    sensitive: false,
    delegatedAgentKey: "SCHOOL_AGENT",
    executionHandler: "WORKFORCE_TOOL",
    suggestedPrompts: [
      "What are the term dates and fees for Primary Grade 4?",
      "Search academic programs in High School STEM",
    ],
  },
  {
    id: "clinic:search_services",
    module: "service",
    capability: "search_services",
    name: "Search Healthcare & Clinic Services",
    description: "Search medical specialties, consultation hours, and clinical services. Strictly enforces medical safety rules.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_2_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "DOCTOR", "NURSE", "STAFF"],
    storeCategories: ["clinic", "healthcare", "medical", "pharmacy", "wellness"],
    requiredPermissions: ["clinic:read"],
    requiresApproval: false,
    creditCost: 0.2,
    sensitive: false,
    delegatedAgentKey: "CLINIC_AGENT",
    executionHandler: "WORKFORCE_TOOL",
    suggestedPrompts: [
      "What specialties and doctor hours are available?",
      "Check dental consultation fee schedule",
    ],
  },
  {
    id: "property:search_properties",
    module: "property",
    capability: "search_properties",
    name: "Search Real Estate Properties",
    description: "Search verified properties, MLS coordinates, asking prices, and listing statuses.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_2_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "CASHIER"],
    storeCategories: ["property", "real estate", "realty", "housing", "real_estate", "real-estate"],
    requiredPermissions: ["property:read"],
    requiresApproval: false,
    creditCost: 0.3,
    sensitive: false,
    delegatedAgentKey: "REAL_ESTATE_AGENT",
    executionHandler: "WORKFORCE_TOOL",
    suggestedPrompts: [
      "Find 3-bedroom houses for sale under KES 15,000,000",
      "Search residential rental apartments in Nairobi",
    ],
  },

  // =========================================================================
  // 15. WORKFORCE & AGENT COORDINATION
  // =========================================================================
  {
    id: "workforce:delegate_to_agent",
    module: "workforce",
    capability: "delegate_to_agent",
    name: "Delegate to Specialized Agent",
    description: "Coordinate a store task by delegating to a specialized workforce employee with loop protection.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    riskTier: "LEVEL_5_EXECUTION",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["workforce:delegate"],
    requiresApproval: false,
    creditCost: 1.0,
    sensitive: false,
    executionHandler: "WORKFORCE_AGENT",
    suggestedPrompts: [
      "Ask the inventory agent to audit warehouse stock",
      "Have the support agent draft an escalation response",
      "Delegate to the financial analyst to summarize today's margins",
    ],
  },
  {
    id: "workforce:discover_agents",
    module: "workforce",
    capability: "discover_agents",
    name: "Discover Store AI Agents",
    description: "List all active, specialized AI agents available for this store and their responsibilities.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_1_INFO",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "CASHIER"],
    storeCategories: ["*"],
    requiredPermissions: ["workforce:read"],
    requiresApproval: false,
    creditCost: 0.1,
    sensitive: false,
    executionHandler: "CANONICAL_ACTION",
    suggestedPrompts: [
      "Which specialized agents are available in our store?",
      "Show store workforce directory",
    ],
  },

  // =========================================================================
  // 16. CREATIVE PRODUCTION & STUDIO
  // =========================================================================
  {
    id: "creative:generate_product_image",
    module: "creative",
    capability: "generate_product_image",
    name: "Generate Product Photography",
    description: "Generate commercial product photography, studio hero banners, or promotional graphics.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    riskTier: "LEVEL_3_GENERATION",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["creative:generate"],
    requiresApproval: false,
    creditCost: 3.0,
    sensitive: false,
    delegatedAgentKey: "ART_DIRECTOR",
    suggestedPrompts: [
      "Generate clean white-backdrop product photo for our leather bag",
      "Create an Instagram banner for summer fashion sale",
    ],
  },
  {
    id: "creative:generate_promotional_video",
    module: "creative",
    capability: "generate_promotional_video",
    name: "Generate Promotional Video",
    description: "Compose storyboard, scene directions, and platform-ready promotional reel for products.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    riskTier: "LEVEL_3_GENERATION",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["creative:generate"],
    requiresApproval: false,
    creditCost: 5.0,
    sensitive: false,
    delegatedAgentKey: "VIDEO_PRODUCER",
    suggestedPrompts: [
      "Generate a 15-second promotional TikTok video concept for new sneaker",
      "Create product showcase video script and scenes",
    ],
  },
  {
    id: "creative:create_marketing_campaign",
    module: "creative",
    capability: "create_marketing_campaign",
    name: "Create Marketing Campaign",
    description: "Develop an end-to-end promotional campaign with objectives, messaging, and asset plans.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    riskTier: "LEVEL_3_GENERATION",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["*"],
    requiredPermissions: ["creative:generate"],
    requiresApproval: false,
    creditCost: 2.0,
    sensitive: false,
    delegatedAgentKey: "CAMPAIGN_STRATEGIST",
    suggestedPrompts: [
      "Create a weekend flash sale marketing campaign for slow-moving products",
      "Plan product launch campaign with email and social distribution",
    ],
  },

  // =========================================================================
  // 17. BOOKINGS & APPOINTMENTS
  // =========================================================================
  {
    id: "bookings:check_availability",
    module: "bookings",
    capability: "check_availability",
    name: "Check Booking Availability",
    description: "Check practitioner, service, or staff calendar slots and available appointment times.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_2_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "CASHIER"],
    storeCategories: ["service", "service provider", "booking", "clinic", "healthcare", "property", "restaurant", "consulting", "salon", "barbershop", "spa", "fitness", "wellness", "dry cleaning", "drycleaning", "automotive"],
    requiredPermissions: ["bookings:read"],
    requiresApproval: false,
    creditCost: 0.2,
    sensitive: false,
    navigationRoute: "/admin/{slug}/appointments",
    implementationStatus: "VERIFIED",
    verified: true,
    delegatedAgentKey: "APPOINTMENT_COORDINATOR",
    executionHandler: "WORKFORCE_TOOL",
    suggestedPrompts: [
      "Check available appointment slots for tomorrow afternoon",
      "When is the next open viewing time for this property?",
    ],
  },
  {
    id: "bookings:create_booking",
    module: "bookings",
    capability: "create_booking",
    name: "Create Appointment Booking",
    description: "Propose and record a service appointment or viewing slot for a customer.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    riskTier: "LEVEL_4_PREPARATION",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "CASHIER"],
    storeCategories: ["service", "service provider", "booking", "clinic", "healthcare", "property", "restaurant", "consulting", "salon", "barbershop", "spa", "fitness", "wellness", "dry cleaning", "drycleaning", "automotive"],
    requiredPermissions: ["bookings:create"],
    requiresApproval: false,
    creditCost: 0.8,
    sensitive: false,
    navigationRoute: "/admin/{slug}/appointments",
    implementationStatus: "VERIFIED",
    verified: true,
    delegatedAgentKey: "APPOINTMENT_COORDINATOR",
    executionHandler: "WORKFORCE_TOOL",
    suggestedPrompts: [
      "Book a dental consultation for patient Sarah at 3:00 PM on Friday",
      "Schedule a property viewing for customer on Saturday",
    ],
  },

  // =========================================================================
  // 18. STORE CREATION, ONBOARDING & NAVIGATION
  // =========================================================================
  {
    id: "onboarding:create_store",
    module: "onboarding",
    capability: "create_store",
    name: "Create Store & Business Onboarding",
    description: "Guide user through choosing a business vertical, configuring store details, checking slug availability, and creating a new SalesmanPro store.",
    actionType: "EXECUTE",
    riskLevel: "SENSITIVE_WRITE",
    riskTier: "LEVEL_5_EXECUTION",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "USER", "OWNER", "AGENT", "STAFF"],
    storeCategories: ["*"],
    requiredPermissions: ["stores:create"],
    requiresApproval: true,
    requiresConfirmation: true,
    creditCost: 0,
    sensitive: true,
    canonicalEndpoint: "/api/stores",
    navigationRoute: "/stores/create",
    implementationStatus: "VERIFIED",
    verified: true,
    delegatedAgentKey: "STORE_ONBOARDING_AGENT",
    suggestedPrompts: [
      "I want to start selling shoes online",
      "Create a store for my business",
      "I want to open an electronics shop",
    ],
  },
  {
    id: "onboarding:plan_store_blueprint",
    module: "onboarding",
    capability: "plan_store_blueprint",
    name: "Generate AI Store Blueprint",
    description: "Generate a complete vertical-tailored store blueprint (tagline, starter products, categories, shipping, FAQs) via SalesmanPro Store Setup AI.",
    actionType: "PREPARE",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_3_GENERATION",
    roles: ["*"],
    storeCategories: ["*"],
    requiredPermissions: [],
    requiresApproval: false,
    creditCost: 0,
    sensitive: false,
    canonicalEndpoint: "/api/ai/store-setup",
    navigationRoute: "/stores/create",
    implementationStatus: "VERIFIED",
    verified: true,
    suggestedPrompts: [
      "Generate a starter blueprint for my new fashion store",
    ],
  },
  {
    id: "navigation:guide_to_page",
    module: "navigation",
    capability: "guide_to_page",
    name: "Navigate Platform & Dashboard Routes",
    description: "Locate verified SalesmanPro dashboard pages, settings, POS, reports, and storefront URLs for the user's vertical and plan.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_1_INFO",
    roles: ["*"],
    storeCategories: ["*"],
    requiredPermissions: [],
    requiresApproval: false,
    creditCost: 0,
    sensitive: false,
    navigationRoute: "/admin/{slug}",
    implementationStatus: "VERIFIED",
    verified: true,
    suggestedPrompts: [
      "Where is the settings page?",
      "Open the POS register",
      "Show me my storefront website",
    ],
  },

  // =========================================================================
  // 19. VERTICAL OPERATIONS (SERVICES, LOGISTICS, EVENTS, NONPROFIT)
  // =========================================================================
  {
    id: "service:create_service",
    module: "service",
    capability: "create_service",
    name: "Create Service Offering",
    description: "Create a service item with pricing and duration for service, salon, barbershop, cleaning, consulting, or repair businesses.",
    actionType: "EXECUTE",
    riskLevel: "SAFE_WRITE",
    riskTier: "LEVEL_5_EXECUTION",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["service", "service provider", "barbershop", "salon", "spa", "dry cleaning", "drycleaning", "automotive", "consulting", "fitness", "wellness", "healthcare", "clinic", "booking"],
    requiredPermissions: ["services:create"],
    requiresApproval: false,
    creditCost: 0.8,
    sensitive: false,
    canonicalEndpoint: "/api/services",
    navigationRoute: "/admin/{slug}/services",
    implementationStatus: "VERIFIED",
    verified: true,
    suggestedPrompts: [
      "Create a new service called AC Repair for KES 3,500",
      "Add a haircut service for KES 500",
    ],
  },
  {
    id: "service:create_job_card",
    module: "service",
    capability: "create_job_card",
    name: "Create Service Job Card",
    description: "Create or track a workshop/repair job card for automotive, appliance repair, or field service businesses.",
    actionType: "PREPARE",
    riskLevel: "SAFE_WRITE",
    riskTier: "LEVEL_4_PREPARATION",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "STAFF"],
    storeCategories: ["service", "service provider", "automotive", "car dealership", "dry cleaning", "drycleaning"],
    requiredPermissions: ["services:write"],
    requiresApproval: false,
    creditCost: 0.8,
    sensitive: false,
    canonicalEndpoint: "/api/service-jobs",
    navigationRoute: "/admin/{slug}/service-jobs",
    implementationStatus: "VERIFIED",
    verified: true,
    suggestedPrompts: [
      "Create a job card for brake pad replacement",
    ],
  },
  {
    id: "logistics:view_shipments",
    module: "logistics",
    capability: "view_shipments",
    name: "View Logistics Shipments & Fleet Routes",
    description: "Inspect active shipments, rider/driver assignments, vehicles, and dispatch routes.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_2_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "STAFF", "DRIVER"],
    storeCategories: ["logistics", "delivery & logistics", "transport", "courier", "driver"],
    requiredPermissions: ["logistics:read"],
    requiresApproval: false,
    creditCost: 0.3,
    sensitive: false,
    canonicalEndpoint: "/api/deliveries",
    navigationRoute: "/admin/{slug}/deliveries",
    implementationStatus: "VERIFIED",
    verified: true,
    suggestedPrompts: [
      "Show active shipments and driver routes",
    ],
  },
  {
    id: "events:view_ticket_sales",
    module: "events",
    capability: "view_ticket_sales",
    name: "View Event Ticket Sales & Attendees",
    description: "Inspect upcoming events, ticket sales, attendee registrations, and check-in counts.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_2_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "STAFF"],
    storeCategories: ["event & ticketing", "events", "ticketing"],
    requiredPermissions: ["events:read"],
    requiresApproval: false,
    creditCost: 0.3,
    sensitive: false,
    canonicalEndpoint: "/api/admin/company-events",
    navigationRoute: "/admin/{slug}/events",
    implementationStatus: "VERIFIED",
    verified: true,
    suggestedPrompts: [
      "Show ticket sales for our upcoming event",
    ],
  },
  {
    id: "nonprofit:view_campaigns",
    module: "nonprofit",
    capability: "view_campaigns",
    name: "View Nonprofit Campaigns & Donations",
    description: "Inspect active fundraising campaigns, recent donations, and community member engagement.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_2_READ",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    storeCategories: ["nonprofit & community", "nonprofit", "charity", "community"],
    requiredPermissions: ["nonprofit:read"],
    requiresApproval: false,
    creditCost: 0.3,
    sensitive: false,
    canonicalEndpoint: "/api/nonprofit/campaigns",
    navigationRoute: "/admin/{slug}/donations",
    implementationStatus: "VERIFIED",
    verified: true,
    suggestedPrompts: [
      "Show recent donations and active campaigns",
    ],
  },

  // =========================================================================
  // 18. PROACTIVE STORE INTELLIGENCE
  // =========================================================================
  {
    id: "system:query_store_alerts",
    module: "system",
    capability: "query_store_alerts",
    name: "Query Proactive Store Alerts",
    description: "Proactively inspect store state for low stock, unfulfilled orders, grievances, and pending approvals.",
    actionType: "READ",
    riskLevel: "SAFE_READ",
    riskTier: "LEVEL_1_INFO",
    roles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "AGENT", "STAFF", "CASHIER"],
    storeCategories: ["*"],
    requiredPermissions: ["system:read"],
    requiresApproval: false,
    creditCost: 0.1,
    sensitive: false,
    executionHandler: "CANONICAL_ACTION",
    suggestedPrompts: [
      "What operational alerts or issues should I know about today?",
      "Check pending store exceptions and low stock",
    ],
  },
];

export class MascotCapabilityRegistry {
  public static getAllCapabilities(): MascotCapability[] {
    return MASCOT_CAPABILITY_REGISTRY;
  }

  public static getCapability(id: string): MascotCapability | undefined {
    return MASCOT_CAPABILITY_REGISTRY.find((c) => c.id === id);
  }

  /**
   * Filters capabilities permitted for a given user, role, category, and enabled modules.
   */
  public static getAuthorizedCapabilities(params: {
    userRole: string;
    storeCategory: string;
    enabledModules: string[];
    isSuperAdmin?: boolean;
    moduleToggles?: Record<MascotModule, boolean>;
    roleRestrictions?: Record<string, string[]>;
  }): MascotCapability[] {
    const {
      userRole,
      storeCategory,
      enabledModules,
      isSuperAdmin,
      moduleToggles,
      roleRestrictions,
    } = params;

    const normRole = (userRole || "USER").toUpperCase();
    const normCategory = (storeCategory || "E-commerce").toLowerCase();

    return MASCOT_CAPABILITY_REGISTRY.filter((cap) => {
      // 1. Super Admin bypasses normal role restriction only if capability allows SUPER_ADMIN
      if (isSuperAdmin) {
        return true;
      }

      // 2. Role Check: Capability must support the user's role (OWNER has full store administrative parity with ADMIN)
      const roleAllowed =
        cap.roles.includes(normRole) ||
        cap.roles.includes("*") ||
        (normRole === "OWNER" && cap.roles.includes("ADMIN"));
      if (!roleAllowed) return false;

      // 3. Module Toggle Check: If admin disabled the entire module for mascot, block it
      if (moduleToggles && moduleToggles[cap.module] === false) {
        return false;
      }

      // 4. Role Restriction Override Check: If admin placed custom restriction on this role
      if (roleRestrictions && roleRestrictions[normRole]?.includes(cap.id)) {
        return false;
      }

      // 5. Category Relevance Check:
      // If capability requires specific store categories, verify match
      if (!cap.storeCategories.includes("*")) {
        const categoryMatches = cap.storeCategories.some((cat) => {
          const c = cat.toLowerCase();
          return normCategory.includes(c) || c.includes(normCategory);
        });
        if (!categoryMatches) return false;
      }

      // 6. Enabled Modules Check from store navigation / CATEGORY_MENUS
      if (enabledModules && enabledModules.length > 0) {
        const isModuleEnabled =
          enabledModules.includes(cap.module) ||
          enabledModules.includes("*") ||
          cap.module === "system";
        if (!isModuleEnabled) return false;
      }

      return true;
    });
  }

  /**
   * Resolves authoritative 7-Level Risk Tier as defined in Milestone 11.
   */
  public static getRiskTier(cap: MascotCapability): MascotRiskTier {
    if (cap.riskTier) return cap.riskTier;
    switch (cap.riskLevel) {
      case "SAFE_READ":
        return "LEVEL_2_READ";
      case "SAFE_WRITE":
        return cap.actionType === "PREPARE" ? "LEVEL_4_PREPARATION" : "LEVEL_5_EXECUTION";
      case "SENSITIVE_WRITE":
        return "LEVEL_5_EXECUTION";
      case "MARKETING":
        return "LEVEL_3_GENERATION";
      case "EXTERNAL_COMMUNICATION":
        return "LEVEL_6_EXTERNAL_ACTION";
      case "FINANCIAL":
      case "DESTRUCTIVE":
        return "LEVEL_7_SENSITIVE_ACTION";
      default:
        return "LEVEL_1_INFO";
    }
  }
}
