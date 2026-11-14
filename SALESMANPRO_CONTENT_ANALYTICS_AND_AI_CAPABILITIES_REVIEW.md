# SALESMANPRO CONTENT ANALYTICS AND AI CAPABILITIES REVIEW
**Phase 0 — Baseline Assessment, Functional Verification & Upgrade Recommendations**  
**Audit Mode:** Strict Read-Only Investigation

---

## 1. Executive Summary
**Content Analytics** is grounded in real database records (`BlogDailyMetric`, `BlogReaction`, `Comment`, `NewsletterSubscriber`) with zero fabricated metrics, and `useContentTelemetry.ts` tracks genuine views, 30s/50% reads, likes, shares, bookmarks, and paywall unlocks. However, `blog-analytics/route.ts` **double-counts likes** and `BlogsClient.tsx` (public) hardcodes `views: 0`.  
**AI-Assisted Content** (`lib/blog/aiEditorialService.ts`, `app/api/admin/[slug]/blogs/[id]/ai/route.ts`) is **properly integrated** with `CentralAIService`, `enforceAiStudioAccess`, `USE_AI_ASSIST` RBAC, and atomic `creditLedger.reserveCredits` / `finalizeCharge` / `refundCredits`, always requiring human review before publication. Minor gaps include ignoring client `modelId` and missing internal-link/FAQ suggestions.

---

## 2. Capability Matrix

| Capability | Status | Evidence |
|---|---|---|
| Real DB-Backed Analytics API | **Implemented (double-count bug)** | `app/api/admin/[slug]/blog-analytics/route.ts:13-150`; `dashboard/blog/[slug]/route.ts:7-146` |
| Client Dwell/Scroll Telemetry | **Implemented** | `hooks/useContentTelemetry.ts:21-250` (`BLOG_VIEW`, `BLOG_READ` 30s/50%, paywall) |
| Public Listing View Counts | **Hardcoded `0`** | `app/site/[slug]/blog/listings/page.tsx:78` (`views: 0`) |
| AI Editorial Tasks (9 tasks) | **Implemented** | `lib/blog/aiEditorialService.ts:59-94` (`OUTLINE`, `DRAFT`, `HEADLINES`, `SUMMARY`, `PROOFREAD`, `SEO_META`, `SOCIAL_CAPTIONS`, `ALT_TEXT`, `TRANSLATE`) |
| AI Credit Reservation & Ledger | **Fully Implemented** | `lib/ai/aiService.ts:103-290`; `lib/ai/creditLedger.ts:156-430` |
| Human-in-the-Loop AI Safeguard | **Implemented** | `aiEditorialService.ts` returns `aiAssisted: true, requiresHumanReview: true`; never auto-publishes |
| Client `modelId` Selection | **Ignored** | `ai/route.ts:53` passes `modelId`, `aiService.ts:66-78` overrides with `IntelligentRouter` |

---

## 3. Detailed Findings

### ANLY-001 — Like Double-Counting in `blog-analytics` & Hardcoded `views: 0` on Public Listings
- **Finding ID:** ANLY-001
- **Severity:** Medium
- **Current behavior:**
  1. `app/api/admin/[slug]/blog-analytics/route.ts:136` computes `totalLikes: totalLikes + reactionCount`, adding date-filtered `BlogDailyMetric.likes` to unfiltered all-time `prisma.blogReaction.count({ where: { companyId } })`.
  2. `app/site/[slug]/blog/listings/page.tsx:78` hardcodes `views: 0` instead of aggregating `BlogDailyMetric` or `BlogMetrics`.
- **Exact evidence and file references:** `app/api/admin/[slug]/blog-analytics/route.ts:136`; `app/site/[slug]/blog/listings/page.tsx:78`.
- **Verification method:** Direct inspection of aggregation logic.
- **Root cause:** Legacy `BlogDailyMetric.likes` and `BlogReaction` counted together without reconciliation.
- **Business impact:** Inflated/inconsistent like counts in admin analytics; zeroed view counts on public listing cards.
- **Recommendation:** Use `BlogDailyMetric.likes` for time-series/period likes (or `BlogReaction` filtered by `createdAt >= startDate` and `blogId in blogIds`) without summing both; hydrate `views` on public listings from `BlogDailyMetric` sums.
- **Existing infrastructure to reuse:** `BlogDailyMetric`, `BlogReaction`.
- **Dependencies:** None.
- **Risks:** Low.
- **Acceptance criteria:** `blog-analytics` reports accurate, non-duplicated period metrics; public listing cards show real view counts when enabled.
- **Priority:** P2
- **Confidence level:** High

### AI-001 — Client `modelId` Ignored & Missing Internal-Link / FAQ AI Suggestions
- **Finding ID:** AI-001
- **Severity:** Low
- **Current behavior:** `app/api/admin/[slug]/blogs/[id]/ai/route.ts:53` accepts `body.modelId` and passes it to `aiEditorialService.ts:76`, but `lib/ai/aiService.ts:66-78` ignores client `modelId` in favor of `IntelligentRouter.resolveOptimalModel(...)`. Additionally, `aiEditorialService` omits `feature`/`source` metadata and does not include `INTERNAL_LINKS` or `FAQ_SUGGESTIONS` tasks.
- **Exact evidence and file references:** `app/api/admin/[slug]/blogs/[id]/ai/route.ts:53`; `lib/blog/aiEditorialService.ts:59-94`; `lib/ai/aiService.ts:66-78`.
- **Verification method:** Code inspection of AI service call chain.
- **Root cause:** Centralized model routing policy intentionally overrides client `modelId` for cost/reliability governance.
- **Business impact:** UI/API callers expecting a specific `modelId` silently use the router's choice; `AIUsage` lacks granular `feature: "BLOG_CMS"` tagging.
- **Recommendation:** Document `IntelligentRouter` behavior clearly in API response (`modelUsed`), pass `feature: "BLOG_CMS"` in `aiEditorialService.ts`, and optionally add `FAQ_SUGGESTIONS` and `INTERNAL_LINKS` (using tenant's published `Blog` titles/slugs) to `aiEditorialService.ts`.
- **Existing infrastructure to reuse:** `CentralAIService`, `creditLedger`, `aiEditorialService.ts`.
- **Dependencies:** None.
- **Risks:** Low.
- **Acceptance criteria:** `AIUsage` logs `feature: "BLOG_CMS"`; AI tasks continue to respect `creditLedger` reservations and human-review-only safeguards.
- **Priority:** P3
- **Confidence level:** High

