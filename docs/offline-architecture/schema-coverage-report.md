# SalesmanPro Offline Architecture Coverage & Gap Report

**Total Prisma Models:** 489  
**Tier A (Essential):** 188  
**Tier B (Supporting/Config):** 108  
**Tier C (Historical/Audit):** 49  
**Tier D (Deferred):** 101  
**Tier E (Cloud-Only):** 43  
**Dedicated SQLite Tables:** 29  
**Snapshot Specs (`verticalSnapshotService.ts`):** 168  

## Per-Vertical Offline Coverage Score (Tier A + B Essential/Supporting Models)

| Business Vertical | Tier A+B Models | Snapshot-Covered | Model Coverage % | Missing Critical Models (Top Gaps) |
|---|---:|---:|---:|---|
| cms_marketing | 23 | 4 | 17.4% | AdCreative, AdPlacement, AppPromo, ContentAccess, MarketingConnection, Tag, AccessPolicy, CompanyAddress (+11 more) |
| crm_comms | 10 | 6 | 60.0% | EmailConfiguration, Conversation, NotificationPreference, Message |
| education | 50 | 35 | 70.0% | CourseCertificate, LibraryAcquisition, LibrarySupplier, LibrarySupplierCategory, EducatorAcademicLevelAssignment, HeadTeacher, CourseAcademicLevel, CourseAssignment (+7 more) |
| finance_accounting | 32 | 13 | 40.6% | AdWallet, Idempotency, LegalContract, PaymentException, Subscription, SubscriptionCompany, AdTransaction, AICreditTransaction (+11 more) |
| fitness | 7 | 5 | 71.4% | FitnessEntitlement, FitnessExercise |
| healthcare | 9 | 8 | 88.9% | BenefitAward |
| hospitality | 6 | 6 | 100.0% | None |
| hr_staff | 18 | 9 | 50.0% | LeaveFreeze, OfferContract, SalesAgent, SupportDepartment, AccessSubject, Expert, candidate, StaffPerformanceReview (+1 more) |
| logistics_delivery | 5 | 3 | 60.0% | DeliveryProof, DeliveryStop |
| nonprofit_community | 25 | 13 | 52.0% | BenefitSponsor, GovernanceMeeting, Sponsor, VolunteerOpportunity, AssistanceRecord, BenefitApplication, BenefitSponsorFunding, CommunityGroupMember (+4 more) |
| platform_sync | 15 | 7 | 46.7% | Company, RegisteredDevice, AccessDevice, AccessPoint, Session, Settings, AccessDeviceAssignment, AccessCredential |
| property | 13 | 11 | 84.6% | EquipmentMaintenance, TransportMaintenance |
| retail_pos | 40 | 14 | 35.0% | ConsumerInventory, CustomerOrder, DigitalProductAsset, Product, marketplaceListings, Collection, SocialMediaPost, OrderItem (+18 more) |
| services_bookings | 31 | 15 | 48.4% | AdEvent, ETIMSSyncEvent, MediaAsset, Project, AccessEvent, VisitorPass, ProjectMilestone, TicketMessage (+8 more) |
| travel_transport | 12 | 7 | 58.3% | RouteAccessConfig, TransportIncident, TourReview, TransportAssignment, RiderVehicle |

## Relationship & Financial Precision Audit
- **Tier A+B Inter-Model Relations:** 622
- **Relations with both endpoints in Snapshot Service:** 201 (32.3%)
- **Models with Monetary Float/Decimal Fields needing Integer Minor-Unit Storage:** 154
- **Local SQLite Financial Columns Currently `REAL`:** `products.selling_price/final_price/cost_price`, `orders.subtotal/discount_amount/tax_amount/total_amount`, `expenses.amount`, `fee_records.amount`, `property_rent_receipts.amount`

## Priority Implementation Gaps Identified
1. **Missing Tier A+B Models in `verticalSnapshotService.ts`:** Core operational models such as `Product`, `Customer`, `CustomerOrder`, `OrderItem`, `Variant`, `InventoryItem`, `InventoryLog`, `StockAllocation`, `StockTransfer`, `PaymentSettings`, `KraConfiguration`, `ETIMSInvoice`, `StudentAcademicLevel`, `StudentFeeRecord`, `FeeStructure`, `FeeStructureItem`, `Patient`, `Appointment`, `HostelRoom`, `HostelAllocation`, `TableSession`, `StorePrinter`, `StorePrinterAssignment`, `CreditTransaction`, `CustomerCreditAccount` need explicit snapshot/delta specs or verified coverage.
2. **Financial Precision (`LocalDatabaseSchema.cs`):** Add `*_minor INTEGER` columns in Migration 9 for `products`, `orders`, `expenses`, `fee_records`, and `property_rent_receipts` so offline totals use exact integer minor units (cents/kobo).
3. **Schema Drift Protection:** Add automated CI/script check comparing `prisma/schema.prisma` against `verticalSnapshotService.ts` and `prisma-to-local-mapping.json`.