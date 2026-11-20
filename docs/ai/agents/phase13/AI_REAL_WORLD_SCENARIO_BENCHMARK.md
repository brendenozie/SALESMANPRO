# SalesmanPro — Real-World Business Scenario Benchmark Report (Phase 4)

**Audit Date:** 2026-11-20  
**Executable Suite:** `tests/ai-workforce-operational-assurance.test.ts` (`npm run test:agents-ops`) + `tests/mascot-benchmark-110.test.ts` + `tests/ai-agents-certification-benchmark.test.ts`  
**Structured Output:** `docs/ai/agents/benchmark/operational-assurance-results.json`

| Scenario ID | Agent(s) | Business Functionality | Expected Outcome | Actual Outcome | Pass | Accuracy | Latency |
|---|---|---|---|---|:---:|---:|---:|
| `OP-ALIGN-01` | All 33 Agents | Permission-vs-tool executability across all 33 agents | 0 mismatches | 0 mismatches across all 33 agents | ✅ | 100% | 1.41 ms |
| `BIZ-01` | `SALESMANPRO_MASCOT` | Inventory — Identify low-stock products | Route to `inventory:*` | `inventory:check_stock_levels` | ✅ | 100% | 0.9 ms |
| `BIZ-02` | `SALESMANPRO_MASCOT` | Orders — Identify unfulfilled/pending orders | Route to `orders:*` | `orders:view_orders` | ✅ | 100% | 0.6 ms |
| `BIZ-03` | `SALESMANPRO_MASCOT` | Finance — Analyze sales revenue | Route to `finance:*` | `finance:view_business_report` | ✅ | 100% | 0.5 ms |
| `BIZ-04` | `SALESMANPRO_MASCOT` | Pricing — Approval-gated bulk price adjustment | Route to `pricing:*` (`requiresApproval=true`) | `pricing:bulk_price_adjustment` (`requiresApproval=true`) | ✅ | 100% | 0.6 ms |
| `BIZ-05` | `SALESMANPRO_MASCOT` | Website — Approval-gated website publish | Route to `website:*` (`requiresApproval=true`) | `website:publish_website` (`requiresApproval=true`) | ✅ | 100% | 0.4 ms |
| `BIZ-06` | `RETENTION_AGENT` | CRM & Marketing — Dormant buyer win-back | Auto-delegate to `workforce:delegate_to_agent` (`RETENTION_AGENT`) | Routed to `RETENTION_AGENT` | ✅ | 100% | 0.5 ms |
| `BIZ-07` | `BUSINESS_ANALYST` | Business Intelligence — Weekly growth focus | Auto-delegate to `workforce:delegate_to_agent` (`BUSINESS_ANALYST`) | Routed to `BUSINESS_ANALYST` | ✅ | 100% | 0.38 ms |
| `UPG-01..04` | `LEAD_CRM`, `ONBOARDING`, `FINANCE`, `INVENTORY` | CRM lead stage, Launch audit, Invoices/Expenses, Stock/PO HITL | All 7 tools registered, Zod-validated, HITL wired | 7/7 verified | ✅ | 100% | <5 ms |
| `UPG-06..07` | `SALESMANPRO_MASCOT` | Product update/archive, single price, order status, 30d dead stock, campaign draft | Real DB reads/writes, zero stubs | 100% verified | ✅ | 100% | <5 ms |
| `UX-01` | All Dashboards + Mascot | Rich AST Markdown rendering (no raw `**` / `###`) | `MascotRichMessage` wired & AST verified | `heading=true, list=true, table=true, dashboardsWired=true` | ✅ | 100% | 2.76 ms |

**Scenario Pass Rate:** **16 / 16 (100%)** on Operational Assurance + **110 / 110 (100%)** on Mascot Benchmark + **45 / 45 (100%)** on Certification Benchmark.
