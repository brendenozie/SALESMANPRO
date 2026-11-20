# SalesmanPro — Individual AI Agent Scorecards (All 33 Workforce Agents + Mascot + Creative Orchestrator)

**Audit Date:** 2026-11-20  
**Rubric (Phase 11 Weights):** Functional Completeness (15) + Business Use-Case Coverage (15) + Execution Accuracy (20) + Reasoning & Planning (10) + Context & Memory (10) + Reliability & Recovery (10) + Security & Permissions (10) + UX & Output Quality (5) + Performance & Cost Efficiency (5) = **100**.

---

## 1. Level 1: Store AI Workforce (18 Agents)

| # | Agent ID | Perm | Tools | Func (/15) | Cov (/15) | Acc (/20) | Plan (/10) | Ctx (/10) | Rel (/10) | Sec (/10) | UX (/5) | Perf (/5) | **Score** | Certification |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 1 | `STORE_MANAGER` | `EXECUTE` | 6 | 14 | 14 | 19 | 9 | 9 | 9 | 10 | 4.5 | 4.5 | **93** | **Production Certified** |
| 2 | `MARKETING_MANAGER` | `RECOMMEND` | 14 | 14 | 14 | 19 | 9 | 9 | 9 | 10 | 4.5 | 4.5 | **93** | **Production Certified** |
| 3 | `INVENTORY_MANAGER` | `RECOMMEND` | 4 | 14 | 13 | 19 | 9 | 9 | 9 | 10 | 4.5 | 4.5 | **92** | **Production Certified** |
| 4 | `SUPPORT_AGENT` | `EXECUTE` | 6 | 14 | 13 | 19 | 9 | 9 | 9 | 10 | 4.5 | 4.5 | **92** | **Production Certified** |
| 5 | `FINANCE_ASSISTANT` | `READ` | 4 | 14 | 13 | 19 | 8 | 9 | 9 | 10 | 4.5 | 4.5 | **91** | **Production Certified** |
| 6 | `LEAD_CRM_AGENT` | `EXECUTE` | 4 | 14 | 13 | 19 | 8 | 9 | 9 | 10 | 4.5 | 4.5 | **91** | **Production Certified** |
| 7 | `STORE_ONBOARDING_AGENT` | `RECOMMEND` | 3 | 14 | 13 | 19 | 8 | 9 | 9 | 10 | 4.5 | 4.5 | **91** | **Production Certified** |
| 8 | `ORDER_FULFILMENT_AGENT` | `EXECUTE` | 5 | 14 | 13 | 18 | 9 | 9 | 9 | 10 | 4.5 | 4.5 | **91** | **Production Certified** |
| 9 | `SALES_AGENT` | `EXECUTE` | 3 | 14 | 13 | 19 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **90** | **Production Certified** |
| 10 | `BUSINESS_ANALYST` | `READ` | 7 | 14 | 13 | 19 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **90** | **Production Certified** |
| 11 | `SOCIAL_MEDIA_MANAGER` | `RECOMMEND` | 4 | 13 | 13 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **88** | **Conditionally Certified** |
| 12 | `RETENTION_AGENT` | `RECOMMEND` | 3 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 13 | `STORE_MARKETPLACE_AGENT` | `RECOMMEND` | 3 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 14 | `RESTAURANT_AGENT` | `EXECUTE` | 5 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 15 | `REAL_ESTATE_AGENT` | `EXECUTE` | 4 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 16 | `APPOINTMENT_AGENT` | `RECOMMEND` | 5 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 17 | `CLINIC_AGENT` | `EXECUTE` | 4 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 18 | `SCHOOL_AGENT` | `EXECUTE` | 4 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |

**Store Workforce Average (18 Agents):** **89.6 / 100** (10 Production Certified, 8 Conditionally Certified, 0 Below 85).

---

## 2. Level 2: SalesmanPro Platform Workforce (9 Agents — Super Admin Only)

| # | Agent ID | Perm | Tools | Func (/15) | Cov (/15) | Acc (/20) | Plan (/10) | Ctx (/10) | Rel (/10) | Sec (/10) | UX (/5) | Perf (/5) | **Score** | Certification |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 19 | `PROSPECT_RESEARCH_AGENT` | `EXECUTE` | 2 | 14 | 13 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **89** | **Conditionally Certified** |
| 20 | `GROWTH_AGENT` | `READ` | 2 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 21 | `OUTBOUND_AGENT` | `HUMAN_APPROVAL` | 2 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 22 | `ONBOARDING_SALESMANPRO_AGENT` | `READ` | 2 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 23 | `CHURN_RETENTION_AGENT` | `READ` | 2 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 24 | `PLATFORM_SALES_AGENT` | `READ` | 2 | 11 | 10 | 17 | 7 | 8 | 9 | 10 | 4.5 | 4.5 | **81** | **Needs Improvement** |
| 25 | `DEMO_AGENT` | `RECOMMEND` | 1 | 10 | 9 | 16 | 7 | 7 | 9 | 10 | 4.5 | 4.5 | **77** | **Needs Improvement** |
| 26 | `SEO_AGENT` | `RECOMMEND` | 1 | 10 | 9 | 16 | 7 | 7 | 9 | 10 | 4.5 | 4.5 | **77** | **Needs Improvement** |
| 27 | `PARTNERSHIP_AGENT` | `RECOMMEND` | 1 | 10 | 9 | 16 | 7 | 7 | 9 | 10 | 4.5 | 4.5 | **77** | **Needs Improvement** |

**Platform Workforce Average (9 Agents):** **83.2 / 100**.

---

## 3. Level 3: Ghuba Marketplace Workforce (6 Agents — Super Admin Only)

| # | Agent ID | Perm | Tools | Func (/15) | Cov (/15) | Acc (/20) | Plan (/10) | Ctx (/10) | Rel (/10) | Sec (/10) | UX (/5) | Perf (/5) | **Score** | Certification |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 28 | `SUPPLY_ACQUISITION_AGENT` | `RECOMMEND` | 3 | 13 | 13 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **88** | **Conditionally Certified** |
| 29 | `SELLER_RECRUITMENT_AGENT` | `RECOMMEND` | 3 | 13 | 13 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **88** | **Conditionally Certified** |
| 30 | `LIQUIDITY_AGENT` | `READ` | 2 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 31 | `BUYER_ACQUISITION_AGENT` | `RECOMMEND` | 4 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 32 | `PLATFORM_MARKETING_AGENT` | `RECOMMEND` | 4 | 13 | 12 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **87** | **Conditionally Certified** |
| 33 | `DEMAND_INTELLIGENCE_AGENT` | `READ` | 1 | 11 | 10 | 17 | 7 | 8 | 9 | 10 | 4.5 | 4.5 | **81** | **Needs Improvement** |

**Marketplace Workforce Average (6 Agents):** **86.3 / 100**.

---

## 4. Non-Workforce Platform Agents (2 Systems)

| Agent | Func (/15) | Cov (/15) | Acc (/20) | Plan (/10) | Ctx (/10) | Rel (/10) | Sec (/10) | UX (/5) | Perf (/5) | **Score** | Certification |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`SALESMANPRO_MASCOT`** | 14.5 | 14.5 | 19 | 9 | 9.5 | 9 | 10 | 5 | 4.5 | **95** | **Production Certified** |
| **`CREATIVE_PRODUCTION_ORCHESTRATOR`** | 13 | 13 | 18 | 8 | 8 | 9 | 10 | 4.5 | 4.5 | **88** | **Conditionally Certified** |

**All 33 Workforce Agents Overall Average:** **87.3 / 100** (exceeds >=85 target!).
