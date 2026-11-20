# SalesmanPro — Agent Responsibility & Capability Matrix (Phase 3)

**Audit Date:** 2026-11-20  
**Goal:** Map every major store functionality to its primary responsible agent, supporting agents, tools, permissions, and verification path — explicitly distinguishing where an AI agent adds value versus where deterministic application UI is optimal.

---

## 1. Store Functionality to AI Agent Coverage Matrix (Baseline)

| Domain | Functionality | Primary Agent | Supporting Agent(s) | Actual Tools (Baseline) | Coverage Status (Baseline) | Architectural Recommendation |
|---|---|---|---|---|---|---|
| **Store Mgmt** | Store creation & onboarding | `SALESMANPRO_MASCOT` | `STORE_ONBOARDING_AGENT` | `onboarding:create_store`, `onboarding:plan_store_blueprint` | **Verified (Mascot)** / **Informational (Workforce)** | Keep Mascot `StoreCreationWorkflow` as canonical path |
| **Store Mgmt** | Store health & launch readiness audit | `STORE_MANAGER` | `SALESMANPRO_MASCOT` (`ProactiveIntelligenceService`) | `getStoreOperationalSummary`, `system:query_store_alerts` | **Partial** (checks orders/stock/grievances; lacks payment/website/domain checklist) | Expand `STORE_MANAGER` + `ProactiveIntelligenceService` |
| **Store Mgmt** | Settings, locations, domains, hours | Deterministic UI | `STORE_ONBOARDING_AGENT` | None in Workforce | **Missing / Deterministic** | Keep deterministic UI for DNS/SSL; expose read-only config audit to `STORE_MANAGER` |
| **Products** | Product search & catalog audit | `SALES_AGENT` | `INVENTORY_MANAGER`, `SALESMANPRO_MASCOT` | `searchCatalog`, `products:view_catalog` | **Verified** | Keep unified |
| **Products** | Product creation, editing, deletion | `SALESMANPRO_MASCOT` | — | `products:create_product` (implemented); `update`/`delete` missing handler in `actionEngine` | **Partial** | Implement missing handlers in `actionEngine` or route via canonical service |
| **Products** | Pricing & bulk price adjustments | `SALESMANPRO_MASCOT` | — | `pricing:bulk_price_adjustment` (buggy: ignores category/direction); `update_single_price` missing handler | **Broken / Partial** | Fix `handleBulkPriceAdjustment` & require strict HITL approval |
| **Inventory** | Low-stock & out-of-stock audit | `INVENTORY_MANAGER` | `STORE_MANAGER`, `SALESMANPRO_MASCOT` | `checkInventoryLevels`, `inventory:check_stock_levels` | **Verified** | Keep |
| **Inventory** | Stock quantity adjustment | `SALESMANPRO_MASCOT` | `INVENTORY_MANAGER` (missing tool) | `inventory:adjust_stock_quantity` | **Verified (Mascot)** / **Missing (Workforce)** | Expose audited stock adjustment tool or delegate to Mascot |
| **Inventory** | Stock transfers, fixed assets, suppliers, POs | Deterministic UI | `SALESMANPRO_MASCOT` | `inventory:prepare_restock_order` (missing handler) | **Missing / Deterministic** | Keep transfers/assets deterministic; wire PO draft |
| **Orders** | Order lookup & status tracking | `ORDER_FULFILMENT_AGENT` | `SUPPORT_AGENT`, `SALES_AGENT`, `SALESMANPRO_MASCOT` | `lookupOrders`, `trackOrderShipment`, `orders:view_orders` | **Partial** (`trackOrderShipment` hardcodes ETA) | Fix `trackOrderShipment` to read real `deliveryStatus` |
| **Orders** | Order draft creation | `RESTAURANT_AGENT` | `SALES_AGENT` (missing!), `SALESMANPRO_MASCOT` | `createOrderDraft`, `commerce:create_order_draft` | **Partial** (`SALES_AGENT` lacks `createOrderDraft`; Mascot hardcodes dummy item) | Assign `createOrderDraft` to `SALES_AGENT` |
| **Orders** | Order status update, cancellations, refunds | Deterministic UI / `SALESMANPRO_MASCOT` | `SUPPORT_AGENT` (escalates) | `orders:update_order_status` (missing handler); `escalateToHuman` | **Restricted / Partial** | Keep refunds strictly human-approved / escalated |
| **CRM** | Repeat & dormant customer insights | `RETENTION_AGENT` | `BUSINESS_ANALYST`, `MARKETING_MANAGER` | `getCustomerInsights` | **Verified** | Keep |
| **CRM** | Leads, inquiries & pipeline qualification | `LEAD_CRM_AGENT` | — | `lookupOrders`, `searchCatalog` (no Lead/Inquiry tools!) | **Broken / Missing Tools** | Add real Lead/Inquiry lookup or consolidate into `SALES_AGENT` |
| **Support** | Complaints & human escalations | `SUPPORT_AGENT` | `ORDER_FULFILMENT_AGENT`, `SALESMANPRO_MASCOT` | `escalateToHuman`, `registerCustomerComplaint` (orphaned!) | **Broken Status Mismatch** | Assign `registerCustomerComplaint` to `SUPPORT_AGENT`; unify status to `"OPEN"` |
| **Marketing** | Campaigns, Ads, Channel Analytics, Health Score | `MARKETING_MANAGER` | `SOCIAL_MEDIA_MANAGER`, `RETENTION_AGENT` | `draftMarketingCampaign` (+ **11 orphaned marketing/ad tools!**) | **Severely Under-Wired** | Assign all 11 orphaned marketing/ad/email tools to `MARKETING_MANAGER`, `SOCIAL_MEDIA_MANAGER`, `RETENTION_AGENT`, `BUSINESS_ANALYST` |
| **Social** | Connected accounts & post publishing | `SOCIAL_MEDIA_MANAGER` | `SALESMANPRO_MASCOT` | `getConnectedSocialAccounts` (orphaned), `publishSocialPost` (orphaned + HITL broken) | **Broken / Orphaned** | Assign both tools to `SOCIAL_MEDIA_MANAGER` & fix HITL pipeline |
| **Finance** | Revenue summary, unpaid orders, invoices, expenses | `FINANCE_ASSISTANT` | `SALESMANPRO_MASCOT` | `getStoreOperationalSummary`, `lookupOrders`, `finance:view_business_report`, `finance:prepare_invoice`, `finance:record_expense` | **Partial** (Workforce is read-only; Mascot handles invoices/expenses) | Keep payouts/refunds strictly prohibited; retain read-only + approved draft invoices |
| **Website** | Website config, theme, sections, copy, publish | `SALESMANPRO_MASCOT` | — | 6 `website:*` capabilities | **Verified (w/ P0 publish approval bypass)** | Fix `/chat` approval gate for `website:publish_website` |
| **Services** | Services catalog, availability, bookings, job cards | `APPOINTMENT_AGENT` | `SALESMANPRO_MASCOT` | `searchStoreServices`, `checkAppointmentAvailability`, `listStoreAppointments`, `proposeAppointmentBooking` (stub), `service:create_service`, `service:create_job_card` | **Partial / Broken Write** | Fix `proposeAppointmentBooking` HITL & persistence |
| **Integrations** | WhatsApp, Email, Social, Payments health & onboarding | `SALESMANPRO_MASCOT` | — | `integrations:list_connections`, `connect_provider`, `verify_health`, `disconnect_account` | **Verified (Mascot)** | Keep centralized in Mascot |
| **Vertical: Restaurant** | Menu search (dietary), table booking, food orders | `RESTAURANT_AGENT` | `SALESMANPRO_MASCOT` | `searchRestaurantMenu` (ignores `dietaryFilter`), `createOrderDraft`, `proposeAppointmentBooking` | **Partial / Buggy** | Fix `dietaryFilter` + add `RESTAURANT_AGENT` to `capabilityPlan.ts` |
| **Vertical: School** | Programs, fees, students, lessons, assessments | `SCHOOL_AGENT` | `SALESMANPRO_MASCOT` + 14 `SCHOOL_*` actions | `searchSchoolPrograms` (queries `Product`!), `education:*` | **Broken Workforce Tool** | Fix `searchSchoolPrograms` to query `AcademicLevel`/`Course`/`FeeStructure` + add to `capabilityPlan.ts` |
| **Vertical: Clinic** | Specialties, fees, appointments (no diagnosis) | `CLINIC_AGENT` | `SALESMANPRO_MASCOT` | `searchClinicServices` (queries `Product`!), `checkAppointmentAvailability`, `proposeAppointmentBooking` | **Broken Workforce Tool** | Fix `searchClinicServices` to query `Service` + add to `capabilityPlan.ts` |
| **Vertical: Real Estate** | Property search, viewings, inquiries | `REAL_ESTATE_AGENT` | `SALESMANPRO_MASCOT` | `searchRealEstateProperties` (ignores `location`), `proposeAppointmentBooking` | **Partial / Buggy** | Fix `location` filter + add `REAL_ESTATE_AGENT` to `capabilityPlan.ts` |
| **Platform / Ghuba** | Prospect discovery, qualification, outreach, supply gaps | 9 Platform + 6 Marketplace Agents | — | `searchPublicBusinesses`, `createProspectRecord`, `draftOutboundOutreach` (HITL broken), `detectSupplyGaps`, `recruitSellerForGap` | **Partial / Broken HITL** | Fix `draftOutboundOutreach` HITL; wire ad/marketing tools to Marketplace agents |

---

## 2. Structural Coverage Anomalies Detected

1. **16 Orphaned Tools:** Fully implemented in `lib/ai/workforce/toolRegistry.ts` (over 600 lines of real code for Social, Ads, Marketing Intelligence, Email Broadcast, Complaints, and Delegation) yet **zero agents in `agentRegistry.ts` were granted access to them**.
2. **Duplicate / Shadowed Capabilities:** `MascotActionEngine` implements 56 handlers (including write operations for products, inventory, website, invoices, expenses, job cards) that the 33 Workforce agents cannot access, while `WorkforceToolRegistry` implements 40 tools (including ads, marketing intelligence, social, outreach) that Mascot barely touches.
3. **Deterministic-First Boundaries (Where Agents Should NOT Be Forced):**
   - POS checkout & hardware printer/offline sync (`/pos`, `/api/sync/*`) — deterministic real-time UI.
   - Financial payouts, bank account changes, KRA eTIMS tax filing, payroll disbursement — strictly deterministic with RBAC.
   - Hardware access control (Hikvision/ZKTeco door unlock policies) — strictly deterministic security system.
   - Fixed asset depreciation & multi-warehouse stock transfers — deterministic ERP workflows.
