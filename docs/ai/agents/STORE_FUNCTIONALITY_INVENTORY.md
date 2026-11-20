# SalesmanPro — Complete Store Functionality Inventory (Phase 2)

**Audit Date:** 2026-11-20  
**Methodology:** Direct codebase inspection of `app/admin/[slug]/` (~360+ route directories), `app/api/`, `constant/CATEGORY_MENUS.ts`, `constant/SITE_TYPES.ts`, `lib/vertical-dashboard-resolver.ts`, `lib/services/verticalProfiles.ts`, `lib/website-builder/template-registry.ts`, and `prisma/schema.prisma` (16,249 lines).

---

## 1. Core Cross-Cutting Store Functionality

| Domain | Feature / Workflow | Implementation Status | Routes / APIs | Primary Prisma Models | Responsible AI Agent(s) |
|---|---|---|---|---|---|
| **Company & Store Management** | Company & Store Creation / Onboarding | **Fully Implemented** | `/api/stores/[id]`, `StoreCreationWorkflow` | `Company`, `CompanySettings`, `CompanyCategory` | `SALESMANPRO_MASCOT`, `STORE_ONBOARDING_AGENT` |
| **Company & Store Management** | Store Settings, Branding, Business Profile, Hours | **Fully Implemented** | `/admin/[slug]/settings`, `/api/admin/settings` | `Company`, `CompanySettings`, `Settings`, `Banner`, `Policy`, `FAQ` | `STORE_MANAGER`, `STORE_ONBOARDING_AGENT` |
| **Company & Store Management** | Multi-Location & Store Addresses | **Fully Implemented** | `/admin/[slug]/company-locations`, `/api/admin/company-locations` | `CompanyLocation`, `CompanyAddress`, `Location` | `STORE_MANAGER` (no tool yet) |
| **Company & Store Management** | Custom Domains & SSL | **Fully Implemented** | `/api/custom-domain`, `workers/domain-ssl-worker.ts` | `Company` (domain fields) | `STORE_ONBOARDING_AGENT` (informational) |
| **Products & Inventory** | Product CRUD, Variants, Categories, Collections | **Fully Implemented** | `/admin/[slug]/inventory`, `/api/admin/products` | `Product`, `ProductCategory`, `Variant`, `Collection` | `SALESMANPRO_MASCOT` (CRUD), `INVENTORY_MANAGER` (read) |
| **Products & Inventory** | Stock Adjustments, Audits, Low-Stock Alerts | **Fully Implemented** | `/admin/[slug]/inventory/audit`, `/api/admin/inventory` | `InventoryItem`, `InventoryLog`, `InventoryAudit` | `SALESMANPRO_MASCOT`, `INVENTORY_MANAGER`, `scheduler.ts` |
| **Products & Inventory** | Multi-Warehouse Stock Transfers | **Fully Implemented** | `/admin/[slug]/inventory/stock-transfer`, `/api/stock-transfer` | `StockTransfer`, `StockTransferItem`, `StockAllocation` | None (Deterministic workflow recommended) |
| **Products & Inventory** | Suppliers, Purchase Orders, Supplier Bills | **Fully Implemented** | `/admin/[slug]/inventory-purchase-orders`, `/api/admin/procurement` | `Supplier`, `PurchaseOrder`, `PurchaseOrderItem`, `SupplierBill` | `SALESMANPRO_MASCOT` (prepare PO) |
| **Products & Inventory** | Fixed Assets & Depreciation Tracking | **Fully Implemented** | `/admin/[slug]/asset-tracking`, `/api/admin/asset-tracking` | `Asset`, `AssetTracking` | None (Deterministic workflow) |
| **Products & Inventory** | Bulk CSV Imports & Catalog Optimization | **Fully Implemented** | `/admin/[slug]/bulkcsvlistingsgenerator`, `lib/ai/productAI.ts` | `Product` | `STORE_MARKETPLACE_AGENT`, `SALESMANPRO_MASCOT` |
| **Orders & Fulfillment** | Order Creation, Lookup, Status Updates | **Fully Implemented** | `/admin/[slug]/customerorders`, `/api/admin/customer-orders` | `CustomerOrder`, `OrderItem` | `ORDER_FULFILMENT_AGENT`, `SALES_AGENT`, `SALESMANPRO_MASCOT` |
| **Orders & Fulfillment** | Returns, Cancellations, Exceptions | **Fully Implemented** | `/admin/[slug]/orders/[orderId]` | `Return`, `DeliveryException` | `SUPPORT_AGENT`, `ORDER_FULFILMENT_AGENT` |
| **Orders & Fulfillment** | Delivery Dispatch, Riders & Live Tracking | **Fully Implemented** | `/admin/[slug]/deliveries`, `/api/orders/track`, `/api/rider/*` | `Delivery`, `DeliveryTracking`, `DeliveryAssignment`, `RiderProfile` | `ORDER_FULFILMENT_AGENT`, `SALESMANPRO_MASCOT` |
| **Orders & Fulfillment** | Point of Sale (POS) & Offline Hardware Sync | **Fully Implemented** | `/admin/[slug]/storepos`, `/api/pos/*`, `/api/sync/*` | `PosSession`, `PosMpesaTransaction`, `StorePrinter`, `RegisteredDevice` | Deterministic POS UI (No AI agent needed) |
| **Customers & CRM** | Customer Profiles, History, Loyalty & Credit Accounts | **Fully Implemented** | `/admin/[slug]/customers`, `/loyalty`, `/credit-accounts` | `Consumer`, `Client`, `LoyaltyProgram`, `CustomerCreditAccount` | `RETENTION_AGENT`, `BUSINESS_ANALYST` |
| **Customers & CRM** | Leads, Deals, Inquiries & Sales Agents/Commissions | **Fully Implemented** | `/admin/[slug]/leads`, `/inquiries`, `/sales-agents`, `/commissions` | `Lead`, `LeadConversation`, `Deal`, `Inquiry`, `SalesAgent`, `Commission` | `LEAD_CRM_AGENT` (currently missing CRM tools) |
| **Customers & CRM** | Customer Support Desk & Escalations | **Fully Implemented** | `/api/support/*`, `/api/ai/workforce/escalations` | `SupportTicket`, `TicketMessage`, `AIAgentEscalation` | `SUPPORT_AGENT`, `SALESMANPRO_MASCOT` |
| **Marketing & Growth** | Multi-Channel Campaigns & Outreach (Email/WA/SMS) | **Fully Implemented** | `/admin/[slug]/campaigns`, `/api/admin/outreach` | `OutreachCampaign`, `AIAgentCampaign`, `WhatsAppCampaign` | `MARKETING_MANAGER`, `RETENTION_AGENT`, `SALESMANPRO_MASCOT` |
| **Marketing & Growth** | Promotions & Discounts | **Fully Implemented** | `/admin/[slug]/promotions`, `/api/admin/promotion-discount` | `Promotion`, `PromotionDiscount` | `MARKETING_MANAGER`, `SALESMANPRO_MASCOT` |
| **Marketing & Growth** | Social Media Management & Publishing | **Integration-Dependent** | `/admin/[slug]/social`, `/api/social/*` | `SocialAccount`, `SocialMediaPost`, `SocialPublication` | `SOCIAL_MEDIA_MANAGER`, `SALESMANPRO_MASCOT` |
| **Marketing & Growth** | Paid Ads (Ghuba Ads, Meta Ads, Google Ads, GA4) | **Integration-Dependent** | `/admin/[slug]/ads`, `/marketing`, `/api/ads/*`, `/api/marketing/*` | `AdCampaign`, `AdCreative`, `MarketingConnection`, `MarketingMetricSnapshot` | `MARKETING_MANAGER` (tools orphaned in baseline!) |
| **Payments & Finance** | Payment Gateways (M-Pesa, Paystack, Stripe, PayPal) | **Integration-Dependent** | `/admin/[slug]/payments`, `/api/payments/*`, `/api/webhooks/*` | `Payment`, `PaymentSettings`, `TransactionLedger` | `FINANCE_ASSISTANT`, `SALESMANPRO_MASCOT` |
| **Payments & Finance** | Direct Pay Links, Settlements & Withdrawals | **Fully Implemented** | `/admin/[slug]/pay-links`, `/api/admin/withdrawals` | `DirectPayLink`, `StoreSettlementBalance`, `WithdrawalRequest` | `FINANCE_ASSISTANT` (read-only; payouts restricted) |
| **Payments & Finance** | Invoices, Quotations, Expenses & KRA eTIMS Tax | **Fully Implemented** | `/admin/[slug]/invoices`, `/quotations`, `/etims`, `/api/admin/etims` | `Invoice`, `Quotation`, `Expense`, `KraConfiguration`, `ETIMSInvoice` | `SALESMANPRO_MASCOT`, `FINANCE_ASSISTANT` |
| **Website & Content** | Website Builder (56 Templates, Theme, Sections, Publish) | **Fully Implemented** | `/admin/[slug]/website-builder`, `/api/website-builder/[slug]` | `Website`, `WebsitePage`, `WebsiteSection`, `WebsiteRevision` | `SALESMANPRO_MASCOT` (full CRUD + publish) |
| **Website & Content** | Blog, Editorial Workflow, SEO & Newsletter | **Fully Implemented** | `/admin/[slug]/blogs`, `/api/seo/*`, `/api/admin/post-blog` | `Blog`, `SeoBlog`, `SEO`, `NewsletterCampaign` | `SEO_AGENT` (Platform), `SALESMANPRO_MASCOT` |
| **Services & Bookings** | Service Catalog, Staff Schedules, Bookings, Queue, Job Cards | **Fully Implemented** | `/admin/[slug]/services`, `/appointments`, `/job-cards`, `/api/services/*` | `Service`, `Appointment`, `Booking`, `ServiceBooking`, `ServiceJobCard`, `ServiceQueueTicket` | `APPOINTMENT_AGENT`, `SALESMANPRO_MASCOT` |
| **Integrations & Comms** | WhatsApp Business, Email SMTP, SMS, OAuth, Webhooks | **Integration-Dependent** | `/admin/[slug]/whatsapp`, `/email-settings`, `/api/integrations/*` | `WhatsAppAccount`, `EmailConfiguration`, `SmsConfiguration` | `SALESMANPRO_MASCOT` (onboarding/verification) |
| **Reports & BI** | Sales, Inventory, Customer, Marketing & Store Analytics | **Fully Implemented** | `/admin/[slug]/analytics`, `/analytics-pro`, `/revenuereport` | `StoreDailyMetric`, `ListingDailyMetric`, `ProductMetrics`, `SalesSummary` | `BUSINESS_ANALYST`, `STORE_MANAGER`, `SALESMANPRO_MASCOT` |
| **HR, Payroll & Access** | Staff Roster, Attendance, Leave, Payroll, Biometric Access | **Fully Implemented** | `/admin/[slug]/staff-*`, `/access`, `/api/access/*` | `StaffProfile`, `StaffPayroll`, `LeaveRequest`, `AccessDevice`, `AccessEvent` | `SALESMANPRO_MASCOT` (roster read only; payroll restricted) |

---

## 2. Implemented Business Verticals Inventory (18 Verticals)

| # | Vertical | Implementation Status | Key Routes / APIs | Dedicated Prisma Models | Dedicated AI Agent? |
|---:|---|---|---|---|---|
| 1 | **E-Commerce & Specialty Retail (22 Store Variants)** | **Fully Implemented** | `/storepos`, `/inventory`, `/customerorders`, `/mymarketplace` | `Product`, `Variant`, `CustomerOrder`, `marketplaceListings` | Yes (`SALES_AGENT`, `INVENTORY_MANAGER`, `ORDER_FULFILMENT_AGENT`, `STORE_MARKETPLACE_AGENT`) |
| 2 | **Restaurant & Food Delivery** | **Fully Implemented** | `/menu`, `/reservations`, `/recipes`, `/pos/kds`, `/api/pos/restaurant` | `RestaurantArea`, `RestaurantTable`, `TableSession`, `RestaurantReservation`, `RestaurantIngredient`, `RecipeItem` | Yes (`RESTAURANT_AGENT` + Mascot) |
| 3 | **Unified Services (Salon, Barbershop, Spa, Dry Cleaning, Cleaning, Plumbing, Consulting, Photography)** | **Fully Implemented** | `/services`, `/appointments`, `/job-cards`, `/service-pos`, `/api/services/*` | `Service`, `ServiceBooking`, `ServiceJobCard`, `ServiceQueueTicket`, `ServiceResource` | Partial (`APPOINTMENT_AGENT` + Mascot `service:create_service` / `create_job_card`) |
| 4 | **Automotive (Dealerships & Repair)** | **Fully Implemented** | `/vehicle-dashboard`, `/vehicles`, `/job-cards`, `/api/admin/automotive` | `Product`, `ServiceJobCard`, `Request`, `Inquiry` | Partial (`APPOINTMENT_AGENT` + Mascot `service:create_job_card`) |
| 5 | **Education — K–12 School (+ Library, Hostel, Transport, CBC)** | **Fully Implemented** | `/students`, `/teachers`, `/exams`, `/fee-invoices`, `/library-*`, `/hostel-*`, `/transport-*` | `Student`, `Educator`, `AcademicYear`, `Term`, `Exam`, `Grade`, `FeeStructure`, `LibraryBook`, `HostelRoom`, `TransportRoute` | Yes (`SCHOOL_AGENT` + Mascot + 14 `SCHOOL_*` AI actions) |
| 6 | **Education — Online Courses / LMS & Training** | **Fully Implemented** | `/courses`, `/course-builder`, `/cohorts`, `/api/lms/*` | `Course`, `Module`, `Lesson`, `CourseEnrollment`, `CourseCertificate` | Partial (Mascot `lms:manage_courses`) |
| 7 | **Healthcare & Clinics** | **Fully Implemented** | `/dashboarddaktari`, `/health-patients`, `/health-lab`, `/health-prescriptions`, `/api/admin/health-*` | `Doctor`, `Patient`, `ClinicalEncounter`, `LabOrder`, `Prescription`, `PatientInvoices` | Yes (`CLINIC_AGENT` — admin/scheduling only, strict no-diagnosis guardrail) |
| 8 | **Fitness & Wellness** | **Fully Implemented** | `/fitness-dashboard`, `/fitness-memberships`, `/fitness-check-in`, `/api/admin/fitness-*` | `MembershipPlan`, `FitnessMembership`, `GymCheckIn`, `FitnessTrainingPlan` | Partial (`APPOINTMENT_AGENT` only) |
| 9 | **Real Estate Brokerage** | **Fully Implemented** | `/properties-dashboard`, `/properties`, `/properties-showings`, `/properties-offers` | `Property`, `Showing`, `OfferContract`, `Inquiry` | Yes (`REAL_ESTATE_AGENT` + Mascot) |
| 10 | **Property Management / Rentals** | **Fully Implemented** | `/property-blocks`, `/property-leases`, `/property-maintenance-requests` | `PropertyOwner`, `PropertyLease`, `PropertyDeposit`, `PropertyInspection` | Partial (`REAL_ESTATE_AGENT` — missing lease/maintenance tools) |
| 11 | **Travel & Tourism** | **Fully Implemented** | `/travel-dashboard`, `/travel-packages`, `/travel-bookings` | `Destination`, `TourPackage`, `TourDeparture`, `Booking` | None (General Store + Appointment agents) |
| 12 | **Events & Ticketing** | **Fully Implemented** | `/manage-events`, `/manage-tickets`, `/manage-check-in` | `Event`, `EventTicket`, `EventTicketPurchase`, `EventTicketAttendee` | Partial (Mascot `events:view_ticket_sales`) |
| 13 | **Logistics, Freight & Last-Mile Delivery** | **Fully Implemented** | `/logistics-shipments`, `/deliveries-dispatch`, `/riders`, `/api/logistics/*` | `Hub`, `Delivery`, `DeliveryException`, `RiderProfile`, `TransportVehicle` | Partial (`ORDER_FULFILMENT_AGENT` + Mascot `logistics:view_shipments`) |
| 14 | **Nonprofit & Community** | **Fully Implemented** | `/donations`, `/donors`, `/grants`, `/volunteers`, `/beneficiaries` | `NonprofitProgram`, `Campaign`, `Donation`, `Donor`, `Grant`, `VolunteerProfile` | Partial (Mascot `nonprofit:view_campaigns`) |
| 15 | **Finance & Legal** | **Fully Implemented** | `/finance-cases`, `/finance-contracts`, `/finance-compliance` | `Case`, `LegalContract`, `ComplianceObligation`, `ChartOfAccount`, `JournalEntry` | Partial (`FINANCE_ASSISTANT` read-only) |
| 16 | **Media & Entertainment** | **Fully Implemented** | `/media-dashboard`, `/media-videos`, `/podcast` | `Content`, `Video`, `Podcast`, `Sponsor` | None (General Marketing/Social agents) |
| 17 | **Blog & Editorial Publishing** | **Fully Implemented** | `/blogs`, `/writers`, `/api/admin/post-blog` | `Blog`, `Writer`, `BlogRevision`, `NewsletterCampaign` | Partial (`SEO_AGENT` platform-only) |
| 18 | **Security Services & Hardware Access Control** | **Fully Implemented** | `/access`, `/api/access/*` | `AccessPoint`, `AccessDevice`, `AccessPolicy`, `VisitorPass`, `AccessEvent` | None (Deterministic security control recommended) |

### Verticals NOT Separately Modeled (Factual Boundaries)
- **Agriculture ERP:** Only retail Agrovet store variant (`ecommerce-agrovet@v1`); no farm/crop/livestock models.
- **Manufacturing ERP:** No BOM or production-line models (only restaurant `RecipeItem`).
- **Hotel PMS / OTA Channel Manager:** No nightly room-rate calendar or OTA sync (only `Hostel` and `PropertyLease`).
- **Standalone Rental Fleet Booking:** No rental-duration calendar outside `Automotive` and `Travel`.
