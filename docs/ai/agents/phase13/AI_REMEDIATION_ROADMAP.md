# SalesmanPro — Continuous Remediation Roadmap (Phase 13+)

**Audit Date:** 2026-11-20  
**Current P0 Defects:** **0** | **Current P1 Defects:** **0**

All P0 and P1 defects from Phases 1–13 have been remediated and locked with regression tests (`npm run test:agents-cert` + `npm run test:agents-ops`). Remaining items are P2/P3 continuous excellence enhancements:

| Priority | Item | Affected Files / Agents | Effort | Impact |
|---|---|---|---|---|
| **P2** | Refresh Groq & Gemini API keys in `.env` / Super Admin AI Control Center and run live LLM multi-agent E2E smoke test | `.env`, Super Admin AI Control Center | Low (15m) | Eliminates live LLM failover latency |
| **P2** | Consolidate or add specialized tools for remaining single-tool Level 2/3 informational agents (`DEMO_AGENT`, `SEO_AGENT`, `PARTNERSHIP_AGENT`, `DEMAND_INTELLIGENCE_AGENT`) | `lib/ai/workforce/agentRegistry.ts`, `toolRegistry.ts` | Medium (1d) | Raises Level 2/3 average from 83–86 to 90+ |
| **P2** | Add Zod `inputSchema` to remaining 32 read-only tools | `lib/ai/workforce/toolRegistry.ts` | **DONE** | **50 / 50 (100%)** runtime schema coverage (`TOOL-01`) |
| **P3** | Eliminate N+1 `getTaskById` query in `MascotTaskService.getTasksForTenant()` | `lib/ai/mascot/taskService.ts` | **DONE** | Single batched query + `Promise.all` (`PERF-01`) |
| **P3** | Add 60s Redis response caching for `auditStoreLaunchReadiness` and `getStoreOperationalSummary` | `lib/ai/workforce/toolRegistry.ts` | **DONE** | 60s `withToolCache` with graceful fallback (`PERF-02`) |
