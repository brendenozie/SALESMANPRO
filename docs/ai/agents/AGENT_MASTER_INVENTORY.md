# SalesmanPro — AI Agent Master Inventory (Phase 1)

**Audit Date:** 2026-11-20  
**Scope:** Authoritative codebase-verified inventory of every AI agent, orchestrator, and agentic subsystem in SalesmanPro.  
**Sources Inspected:** `lib/ai/workforce/agentRegistry.ts`, `lib/ai/workforce/toolRegistry.ts`, `lib/ai/workforce/orchestrator.ts`, `lib/ai/workforce/capabilityPlan.ts`, `lib/ai/workforce/scheduler.ts`, `lib/ai/agents/agentRunner.ts`, `lib/ai/agents/domainTools.ts`, `lib/ai/mascot/*`, `lib/ai/routing/agentTaskRegistry.ts`, `lib/ai/actionRegistry.ts`, `lib/ai/production/creativeProductionOrchestrator.ts`.

---

## 1. Executive Summary of Discovered AI Agent Subsystems

SalesmanPro does **not** have a single unified agent runtime; it currently runs **4 overlapping AI agent subsystems** plus **1 legacy dead-code module**:

| Subsystem | Location | Count | Execution Model | Status (Baseline) |
|---|---|---:|---|---|
| **1. 3-Tier AI Workforce** | `lib/ai/workforce/` | **33 agents** (18 Store + 9 Platform + 6 Marketplace) | Bounded JSON ReAct loop (max 4–6 steps) via `WorkforceOrchestrator`; sync HTTP or BullMQ `salesmanpro-ai-workforce` | **Degraded** (3 API routes crash on Prisma `agent.key`; HITL approval short-circuit broken; 16/40 tools orphaned; tool whitelist not enforced) |
| **2. Platform AI Mascot** | `lib/ai/mascot/` | **1 universal assistant** (55 capabilities, 56 handlers, 7 async task types) | Deterministic regex planner (`MascotTaskPlanner`) -> `MascotActionEngine` + BullMQ `salesmanpro-mascot-tasks` | **Functional w/ P0 Security Gaps** (approval bypass in `/chat` & `/actions`; triple PromptGuard XML wrapping; `enqueueMascotJob` input envelope wipe) |
| **3. Creative Production Orchestrator** | `lib/ai/production/` | **1 multi-deliverable orchestrator** + QA Critic | Sequential/staged LLM pipeline (Concept -> Listing/Social/WhatsApp/Video -> QA Engine) | **Partial** (cross-tenant IDOR in `generateCreativeConcepts` product lookup) |
| **4. Routing Policy Registry (`PLATFORM_AGENTS`)** | `lib/ai/routing/agentTaskRegistry.ts` | **11 routing policy profiles** | Metadata-only policies consumed by `IntelligentRouter` | **Disconnected** (`WorkforceOrchestrator` never passes `agentKey` or `stage`) |
| **5. Legacy Agent Runner & Domain Tools** | `lib/ai/agents/` | `agentRunner.ts` (wrapper) + `domainTools.ts` (3 tools) | Thin adapter delegating to `WorkforceOrchestrator` | `domainTools.ts` is **100% dead code**; `agentRunner.ts:72` returns `toolCalls: undefined` |

> **Inventory Discrepancy Found:** `lib/ai/workforce/agentRegistry.ts` header comments and `tests/ai-workforce.test.ts` still state **28 agents (13 Store + 9 Platform + 6 Marketplace)**, whereas the actual registry contains **33 agents (18 Store + 9 Platform + 6 Marketplace)**. Five vertical Store agents (`ORDER_FULFILMENT_AGENT`, `RESTAURANT_AGENT`, `SCHOOL_AGENT`, `CLINIC_AGENT`, `REAL_ESTATE_AGENT`) were added without updating the header, `capabilityPlan.ts`, or `tests/ai-workforce.test.ts`.

---

## 2. Authoritative Inventory — Level 1: Store AI Workforce (18 Agents)

| # | Agent ID | Name | Category / Domain | Intended User | Permission | Daily Credit Limit | Channels | Assigned Tools (Baseline) | Trigger / Execution | Memory | Baseline Status | Key Limitations (Baseline) |
|---:|---|---|---|---|---|---:|---|---|---|---|---|---|
| 1 | `STORE_MANAGER` | AI Store Manager | Core / Operations | Store Owner, Manager | `RECOMMEND` | 150 | WEB, WHATSAPP | `getStoreOperationalSummary`, `checkInventoryLevels`, `lookupOrders`, `searchCatalog` | Manual API + Daily 07:00 EAT Cron; Sync/BullMQ ReAct | Reads 3 `AIAgentMemory`; cron writes daily briefing | **Partial** | 100% read-only; no write tools; no real `delegateToAgent`; cannot fix store config |
| 2 | `SALES_AGENT` | AI Sales Specialist | Core / Sales & Revenue | Shoppers, Sales Staff | `RECOMMEND` | 200 | WEB, WHATSAPP, MARKETPLACE | `searchCatalog`, `lookupOrders` | Manual API, WhatsApp webhook; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Partial** | Cannot create order drafts (`createOrderDraft` not assigned); no promotion/discount tools |
| 3 | `SUPPORT_AGENT` | AI Customer Support Specialist | Core / Support | Customers, Support Staff | `EXECUTE` | 150 | WEB, WHATSAPP, EMAIL | `lookupOrders`, `searchCatalog`, `escalateToHuman` | Manual API, WhatsApp webhook; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Partial** | `registerCustomerComplaint` orphaned; escalation status `"PENDING"` vs metrics `"OPEN"`; no shipment tracking |
| 4 | `MARKETING_MANAGER` | AI Marketing Manager | Growth / Marketing | Owner, Manager | `RECOMMEND` | 150 | WEB, WHATSAPP, EMAIL, SOCIAL | `draftMarketingCampaign`, `searchCatalog`, `getCustomerInsights` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Partial** | Missing all 11 orphaned ad & marketing intelligence tools (`getMarketingAnalytics`, `recommendAdCampaign`, `createAdCampaignDraft`, `sendAIEmailBroadcast`, etc.) |
| 5 | `SOCIAL_MEDIA_MANAGER` | AI Social Media Manager | Growth / Social Media | Owner, Marketing Staff | `RECOMMEND` | 100 | SOCIAL | `searchCatalog`, `draftMarketingCampaign` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Partial** | Missing `getConnectedSocialAccounts` and `publishSocialPost` (both orphaned!); `publishSocialPost` HITL broken |
| 6 | `INVENTORY_MANAGER` | AI Inventory Controller | Core / Inventory | Owner, Manager, Inventory Staff | `RECOMMEND` | 100 | WEB | `checkInventoryLevels`, `searchCatalog` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Partial** | 100% read-only; no stock adjustment, transfer, supplier, or PO tools |
| 7 | `BUSINESS_ANALYST` | AI Business Analyst | Operational / BI & Analytics | Owner, Manager | `READ` | 100 | WEB | `getStoreOperationalSummary`, `getCustomerInsights`, `lookupOrders` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Partial** | Missing `getMarketingAnalytics`, `compareMarketingChannels`, `getAdPerformance`; no period-over-period comparison tool |
| 8 | `RETENTION_AGENT` | AI Customer Retention Agent | Growth / Retention | Owner, Manager | `RECOMMEND` | 100 | WHATSAPP, EMAIL | `getCustomerInsights`, `draftMarketingCampaign` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Partial** | Missing `sendAIEmailBroadcast`; cannot execute WhatsApp reactivation directly |
| 9 | `LEAD_CRM_AGENT` | AI Lead & CRM Specialist | Growth / CRM | Owner, Sales Staff | `RECOMMEND` | 100 | WEB, WHATSAPP | `lookupOrders`, `searchCatalog` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Weak / Misaligned** | Zero CRM/Lead tools (only `lookupOrders` and `searchCatalog`); cannot read/update `Lead` or `Inquiry` models |
| 10 | `STORE_MARKETPLACE_AGENT` | AI Marketplace Assistant | Core / Ghuba Marketplace | Owner, Manager | `RECOMMEND` | 100 | WEB | `optimizeMarketplaceListing`, `searchCatalog` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Partial** | Missing `boostMarketplaceListing` (orphaned); cannot publish/sync listings |
| 11 | `FINANCE_ASSISTANT` | AI Finance Assistant | Core / Finance | Owner, Manager | `READ` | 100 | WEB | `getStoreOperationalSummary`, `lookupOrders` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Partial** | No invoice, receipt, expense, payment gateway, or reconciliation tools |
| 12 | `APPOINTMENT_AGENT` | AI Appointment & Booking Concierge | Vertical / Services & Bookings | Clients, Service Staff | `RECOMMEND` | 100 | WEB, WHATSAPP | `searchStoreServices`, `checkAppointmentAvailability`, `listStoreAppointments`, `proposeAppointmentBooking`, `getStoreOperationalSummary` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Broken Write** | `proposeAppointmentBooking` is a stub (fabricates `bk_${Date.now()}`) and HITL short-circuit prevents persistence |
| 13 | `STORE_ONBOARDING_AGENT` | AI Store Setup & Onboarding Assistant | Core / Onboarding | New Store Owner | `RECOMMEND` | 100 | WEB | `getStoreOperationalSummary`, `searchCatalog` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Informational** | Cannot inspect payment/WhatsApp/website readiness or configure store settings |
| 14 | `ORDER_FULFILMENT_AGENT` | AI Order Fulfilment & Dispatch Specialist | Core / Orders & Fulfillment | Operations Staff, Customers | `EXECUTE` | 150 | WEB, WHATSAPP | `lookupOrders`, `trackOrderShipment`, `checkInventoryLevels`, `escalateToHuman` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Partial** | Missing from `capabilityPlan.ts`; `trackOrderShipment` hardcodes `"1-2 business days"` and ignores `deliveryStatus` |
| 15 | `RESTAURANT_AGENT` | AI Restaurant & Dining Concierge | Vertical / Restaurant | Diners, Restaurant Staff | `RECOMMEND` | 150 | WEB, WHATSAPP | `searchRestaurantMenu`, `checkAppointmentAvailability`, `proposeAppointmentBooking`, `createOrderDraft`, `searchCatalog` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Partial / Buggy** | Missing from `capabilityPlan.ts` (active in all stores); `searchRestaurantMenu` ignores `dietaryFilter`; `proposeAppointmentBooking` stub |
| 16 | `SCHOOL_AGENT` | AI Academic & School Concierge | Vertical / Education | Parents, Students, School Staff | `RECOMMEND` | 150 | WEB, WHATSAPP | `searchSchoolPrograms`, `getStoreOperationalSummary`, `escalateToHuman`, `searchCatalog` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Broken Domain Tool** | Missing from `capabilityPlan.ts`; `searchSchoolPrograms` queries `prisma.product` instead of School models and ignores `programQuery`/`level` |
| 17 | `CLINIC_AGENT` | AI Clinic & Healthcare Concierge | Vertical / Healthcare | Patients, Clinic Staff | `RECOMMEND` | 150 | WEB, WHATSAPP | `searchClinicServices`, `checkAppointmentAvailability`, `proposeAppointmentBooking`, `escalateToHuman` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Broken Domain Tool** | Missing from `capabilityPlan.ts`; `searchClinicServices` queries `prisma.product` instead of `prisma.service` and ignores `specialtyQuery` |
| 18 | `REAL_ESTATE_AGENT` | AI Real Estate & Property Specialist | Vertical / Real Estate | Buyers, Tenants, Agents | `RECOMMEND` | 150 | WEB, WHATSAPP | `searchRealEstateProperties`, `checkAppointmentAvailability`, `proposeAppointmentBooking`, `escalateToHuman` | Manual API; Sync/BullMQ | Reads 3 `AIAgentMemory` | **Partial / Buggy** | Missing from `capabilityPlan.ts`; `searchRealEstateProperties` ignores `location` filter; `proposeAppointmentBooking` stub |

---

## 3. Authoritative Inventory — Level 2: SalesmanPro Platform Workforce (9 Agents, Super Admin Only)

| # | Agent ID | Name | Domain | Permission | Daily Limit | Assigned Tools (Baseline) | Baseline Status | Key Limitations |
|---:|---|---|---|---|---:|---|---|---|
| 19 | `GROWTH_AGENT` | SalesmanPro Growth Intelligence Agent | Platform Growth | `READ` | 500 | `searchPublicBusinesses`, `getPlatformGrowthPipeline` | **Functional (Read)** | Depends on SerpApi/Google Search key for live web results; otherwise CRM-only |
| 20 | `PROSPECT_RESEARCH_AGENT` | Prospect Research & Qualification Agent | Prospecting | `EXECUTE` | 500 | `searchPublicBusinesses`, `createProspectRecord` | **Functional** | Lead score formula conflicts with `growth/prospects/route.ts` |
| 21 | `OUTBOUND_AGENT` | Outbound Acquisition Outreach Agent | Outreach | `HUMAN_APPROVAL_REQUIRED` | 300 | `draftOutboundOutreach`, `searchPublicBusinesses` | **Broken HITL** | `draftOutboundOutreach` short-circuited before `execute()`, so prospect email/phone is never populated in `approvalPayload` |
| 22 | `PLATFORM_SALES_AGENT` | SalesmanPro Platform Sales Specialist | Sales Pipeline | `READ` | 300 | `getPlatformGrowthPipeline`, `searchPublicBusinesses` | **Informational** | Read-only pipeline summary; cannot update prospect stages |
| 23 | `DEMO_AGENT` | Personalized Demo Store Architect | Demo Architect | `RECOMMEND` | 300 | `searchPublicBusinesses` | **Informational** | Cannot actually provision a demo store; generates text only |
| 24 | `ONBOARDING_SALESMANPRO_AGENT` | Store Activation & Onboarding Agent | Platform Activation | `READ` | 300 | `getPlatformGrowthPipeline` | **Misaligned** | Prompt claims to monitor newly signed-up stores with 0 products, but only has `getPlatformGrowthPipeline` (total store count) |
| 25 | `SEO_AGENT` | Continuous SEO & Content Strategist | Platform SEO | `RECOMMEND` | 200 | `getPlatformGrowthPipeline` | **Informational** | No SEO audit, blog, or keyword tools; only has `getPlatformGrowthPipeline` |
| 26 | `PARTNERSHIP_AGENT` | SME & Ecosystem Partnership Agent | Partnerships | `RECOMMEND` | 200 | `searchPublicBusinesses` | **Informational** | Generates text proposals only |
| 27 | `CHURN_RETENTION_AGENT` | SaaS Retention & Churn Prevention Agent | Platform Retention | `READ` | 200 | `getPlatformGrowthPipeline` | **Misaligned** | Prompt claims to detect declining store logins/orders, but only has `getPlatformGrowthPipeline` (no store activity tool) |

---

## 4. Authoritative Inventory — Level 3: Ghuba Marketplace Workforce (6 Agents, Super Admin Only)

| # | Agent ID | Name | Domain | Permission | Daily Limit | Assigned Tools (Baseline) | Baseline Status | Key Limitations |
|---:|---|---|---|---|---:|---|---|---|
| 28 | `SUPPLY_ACQUISITION_AGENT` | Ghuba Supply Acquisition Agent | Marketplace Supply | `READ` | 400 | `detectSupplyGaps`, `recruitSellerForGap` | **Partial** | `recruitSellerForGap` returns template text without creating outreach/prospect records |
| 29 | `DEMAND_INTELLIGENCE_AGENT` | Marketplace Demand Intelligence Agent | Demand Intel | `READ` | 300 | `detectSupplyGaps` | **Informational** | Only reads `MarketplaceSupplyGap`; no live search analytics tool |
| 30 | `SELLER_RECRUITMENT_AGENT` | Merchant Recruitment & Onboarding Agent | Seller Recruitment | `RECOMMEND` | 400 | `recruitSellerForGap`, `detectSupplyGaps` | **Partial** | Overlaps heavily with `SUPPLY_ACQUISITION_AGENT` |
| 31 | `BUYER_ACQUISITION_AGENT` | High-Intent Buyer Acquisition Agent | Buyer Growth | `RECOMMEND` | 300 | `detectSupplyGaps` | **Informational** | Missing ad/marketing tools (`recommendAdCampaign`, `createAdCampaignDraft`, `getAdPerformance`) |
| 32 | `LIQUIDITY_AGENT` | Marketplace Liquidity & Conversion Auditor | Marketplace Liquidity | `READ` | 300 | `detectSupplyGaps` | **Informational** | Only reads `MarketplaceSupplyGap`; no order/conversion metrics tool |
| 33 | `PLATFORM_MARKETING_AGENT` | Ghuba Marketplace Marketing Specialist | Marketplace Promo | `RECOMMEND` | 300 | `detectSupplyGaps` | **Informational** | Missing ad/email/marketing tools (`createAdCampaignDraft`, `sendAIEmailBroadcast`, `analyzeMarketingOpportunities`) |

---

## 5. Non-Workforce AI Agents & Orchestrators

| Agent / System | Location | Capabilities / Scope | Baseline Status |
|---|---|---|---|
| **SalesmanPro AI Mascot** (`SALESMANPRO_MASCOT`) | `lib/ai/mascot/*` | 55 capabilities across products, pricing, inventory, orders, finance, website builder, messaging, outreach, marketing, marketplace, education, services, logistics, events, nonprofit, onboarding, integrations, tasks, approvals | **Strongest Operational Agent**, but has 3 P0 security bugs (`/chat` approval bypass, `/actions` unverified `approvalId`, `TaskRepository` fail-open) and 3 P1 reliability bugs (`mascotQueue` metadata wipe, triple `PromptGuard` XML wrap, `taskOrchestrator` stubs) |
| **Creative Production Orchestrator** | `lib/ai/production/creativeProductionOrchestrator.ts` | Generates multi-deliverable packages (Marketplace listing, Social campaign, WhatsApp broadcast, Video storyboard, Graphics) with QA Critic scoring | **Partial** — P0 cross-tenant IDOR on `product.findUnique({ where: { id: productId } })` |
| **WhatsApp AI Concierge** | `lib/whatsapp/*` | Inbound WhatsApp customer inquiries, catalog lookup, order tracking, routing to `SALES_AGENT` / `SUPPORT_AGENT` | **Functional** (integration-dependent on Meta WhatsApp credentials) |
| **Support AI Chat** | `app/api/support/ai-chat` | Help-center article retrieval and support ticket triage | **Functional (Informational)** |

---

## 6. Structural Defects Identified in Inventory

1. **Duplicate / Overlapping Agents:** `SUPPLY_ACQUISITION_AGENT` and `SELLER_RECRUITMENT_AGENT` share the exact same two tools (`detectSupplyGaps`, `recruitSellerForGap`). Four Marketplace agents (`DEMAND_INTELLIGENCE_AGENT`, `BUYER_ACQUISITION_AGENT`, `LIQUIDITY_AGENT`, `PLATFORM_MARKETING_AGENT`) all have ONLY `detectSupplyGaps` — effectively identical tool-wise, differing only in system prompt.
2. **Orphaned Tools (16/40):** `getConnectedSocialAccounts`, `publishSocialPost`, `recommendAdCampaign`, `createAdCampaignDraft`, `getAdPerformance`, `boostMarketplaceListing`, `optimizeAdCampaign`, `getMarketingConnections`, `getMarketingAnalytics`, `compareMarketingChannels`, `analyzeMarketingOpportunities`, `getMarketingHealthScore`, `syncMarketingProvider`, `sendAIEmailBroadcast`, `registerCustomerComplaint`, `delegateToAgent`.
3. **Missing Vertical Agents for Implemented Verticals:** SalesmanPro implements deep modules for **Automotive Repair / Job Cards**, **Fitness & Wellness**, **Travel & Tourism**, **Events & Ticketing**, **Logistics & Fleet**, **Nonprofit & Community**, **Finance & Legal**, **Media & Entertainment**, **Blog/Editorial**, and **Salon/Barbershop/Dry Cleaning** (11 service profiles), yet only 5 vertical workforce agents exist (`APPOINTMENT_AGENT`, `RESTAURANT_AGENT`, `SCHOOL_AGENT`, `CLINIC_AGENT`, `REAL_ESTATE_AGENT`). Rather than proliferating 15 more thin prompt-only agents, Phase 8 recommends consolidating around capability-driven Store & Vertical agents plus Mascot's unified action engine.
4. **Dead Code:** `lib/ai/agents/domainTools.ts` is completely unused. `docs/agents/AGENT_ARCHITECTURE.md` documents human sales staff portals, not AI agents.
