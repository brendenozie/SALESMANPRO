# ADMINISTRATION SPECIFICATION: `media@v1` — Film Studio & Media Entertainment

**Date:** 2026-11-26  
**Business Category:** Media, Entertainment & Short-Form Content (`media-entertainment`)  
**Administration Score:** **64 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Operate a content platform showcasing videos, audio, articles, and store-scoped short-form reels with free vs paid entitlement gating and playback.
2. **Owner Management Scope:** Media library & video/audio/reel upload; Free vs paid pricing & access rules; Featured/publish controls; Content & revenue analytics
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Views & engagement, Paid content revenue, Active subscribers).
4. **Staff Management Scope:** Content editor/producer: upload & draft content; Moderator: comments & publishing
5. **Customer Public Interaction:** Landing -> Content Categories / Short-Form Feed -> Content Detail / Video Player -> Free Playback or Paid Purchase/Subscription -> Verified Access -> Watch History & Saved Content
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`media-entertainment`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`MediaLayout`) and `16` sub-routes under `/site/[slug]/media`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`media-entertainment`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - RUNTIME-ERR: Live Playwright walkthrough detected client runtime exception on /site/media-entertainment.
    - LatestVideosSection falls back to hardcoded demo videos with dead /media/video/* links when store has 0 videos; short-form reels live at /site/[slug]/feed rather than integrated in MediaLayout.
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Admin publishes real video/short-form content; storefront shows DB content (no dead demo links); paid content blocks playback until payment verified; short-form feed works on mobile.
