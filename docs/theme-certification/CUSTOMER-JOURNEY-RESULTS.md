# SALESMANPRO — LIVE CUSTOMER JOURNEY WALKTHROUGH RESULTS

**Date:** 2026-11-26  
**Environment:** Local Next.js 15.5.29 (`http://127.0.0.1:3000`), Headless Chrome via `playwright-core`, Viewports `1440x900`, `768x1024`, `375x812`.  
**Ghuba Exclusion:** 0 Ghuba stores visited or modified.  
**Themes Executed in Live Playwright Browser:** 15 priority themes spanning all business verticals.

| # | Theme ID | Store Slug | HTTP | Page Title | Hero | H1 Detected | CTAs | Images (Broken) | Console Errs | Runtime Crash | Admin Unauth Guard | Screenshot |
|---:|---|---|---:|---|---|---|---:|---|---:|---|---|---|
| 1 | `ecommerce-default@v1` | `duka-yangu` | 200 | Duka Yangu — Official Storefront | Yes | Summer Collection: Up to 50% Off | 38 | 20 (0) | 10 | No | Timeout | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/ecommerce-default_v1-desktop.png) |
| 2 | `ecommerce-baby@v1` | `baby-duka` | 200 | Baby Duka — Official Storefront | Yes | None | 17 | 1 (0) | 8 | **YES** | OK (/signin) | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/ecommerce-baby_v1-desktop.png) |
| 3 | `ecommerce-cake@v1` | `cake-duka` | 200 | Cake Duka — Official Storefront | Yes | Experience Sweet Perfection | 78 | 17 (0) | 7 | No | Timeout | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/ecommerce-cake_v1-desktop.png) |
| 4 | `ecommerce-watch@v1` | `watch-duka` | 200 | Watch Duka — Official Storefront | Yes | Horology | 25 | 1 (0) | 7 | No | OK (/signin) | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/ecommerce-watch_v1-desktop.png) |
| 5 | `ecommerce-agrovet@v1` | `agrovet` | 200 | Agrovet — Official Storefront | Yes | High-Yield Hybrids | 50 | 15 (0) | 8 | No | OK (/signin) | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/ecommerce-agrovet_v1-desktop.png) |
| 6 | `ecommerce-accessories@v1` | `automotive-store` | 200 | Automotive Store - Temporarily Offli | No | Automotive Store | 3 | 1 (0) | 0 | No | OK (/signin) | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/ecommerce-accessories_v1-desktop.png) |
| 7 | `automotive@v1` | `automotive` | 200 | Automotive — Official Storefront | Yes | LUXURY MEETS PERFORMANCE | 40 | 8 (0) | 6 | No | Timeout | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/automotive_v1-desktop.png) |
| 8 | `automotive-2@v1` | `automotive-2` | 200 | Automotive 2 — Official Storefront | Yes | DRIVE THE EXCEPTIONAL | 44 | 8 (0) | 3 | No | OK (/signin) | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/automotive-2_v1-desktop.png) |
| 9 | `events@v1` | `event-ticketing` | 200 | Event & Ticketing — Official Storefr | Yes | Premium Live Events & Conference | 47 | 11 (0) | 6 | No | OK (/signin) | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/events_v1-desktop.png) |
| 10 | `courses@v1` | `educational-online-courses` | 200 | Mount Moriah International School —  | Yes | None | 19 | 1 (0) | 6 | **YES** | OK (/signin) | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/courses_v1-desktop.png) |
| 11 | `school@v1` | `school-portal-demo` | 200 | Greenfield Academy Portal — Official | Yes | None | 14 | 0 (0) | 3 | **YES** | OK (/signin) | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/school_v1-desktop.png) |
| 12 | `real-estate@v1` | `real-estate` | 200 | Real Estate — Official Storefront | Yes | Find Your Perfect Dream Property | 66 | 26 (0) | 6 | **YES** | OK (/signin) | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/real-estate_v1-desktop.png) |
| 13 | `property-management@v1` | `property-management` | 200 | Property Management — Official Store | Yes | Find Your Perfect Dream Property | 36 | 4 (0) | 4 | No | OK (/signin) | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/property-management_v1-desktop.png) |
| 14 | `media@v1` | `media-entertainment` | 200 | Media & Entertainment — Official Sto | Yes | None | 24 | 1 (0) | 4 | **YES** | OK (/signin) | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/media_v1-desktop.png) |
| 15 | `healthcare@v1` | `healthcare-clinics` | 200 | Healthcare & Clinics — Official Stor | Yes | None | 25 | 1 (0) | 5 | No | OK (/signin) | [View](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/healthcare_v1-desktop.png) |

## Key Live Runtime Findings

- **`ecommerce-baby@v1` (`baby-duka`):** HTTP=200, brokenImgs=0, mobileOverflow=false, runtimeErrors=1 — `%o  %s ReferenceError: idx is not defined     at PromoSection (webpack-internal:///(app-pages-browser)/./components/site/layouts/EcommerceBabyLayout/body/components/PromoSection/in`
- **`courses@v1` (`educational-online-courses`):** HTTP=200, brokenImgs=0, mobileOverflow=false, runtimeErrors=1 — `%o  %s ReferenceError: CalendarIcon is not defined     at LatestEventsSection (webpack-internal:///(app-pages-browser)/./components/site/layouts/CoursesLayout/body/components/Popul`
- **`school@v1` (`school-portal-demo`):** HTTP=200, brokenImgs=0, mobileOverflow=false, runtimeErrors=1 — `%o  %s ReferenceError: CalendarIcon is not defined     at LatestEventsSection (webpack-internal:///(app-pages-browser)/./components/site/layouts/CoursesLayout/body/components/Popul`
- **`real-estate@v1` (`real-estate`):** HTTP=200, brokenImgs=0, mobileOverflow=false, runtimeErrors=1
- **`media@v1` (`media-entertainment`):** HTTP=200, brokenImgs=0, mobileOverflow=false, runtimeErrors=2 — `TypeError: Failed to construct 'URL': Invalid URL     at defaultLoader (webpack-internal:///(app-pages-browser)/./node_modules/next/dist/shared/lib/image-loader.js:54:29)     at ev`
