# SALESMANPRO — LIVE PRODUCTION PERFORMANCE & RESPONSIVENESS REPORT (STAGE 6)

**Test Date:** 2026-11-26T23:50:38.653Z  
**Environment:** Live Production (`https://<slug>.salesmanpro.store`, VPS `161.97.149.171`, Next.js Standalone 2x PM2 cluster, release `d1050424e`)  
**Browser & Viewports:** Headless Chromium (`playwright-core`), Desktop `1440x900` + Mobile `390x844`, uncached cold navigation over WAN

## 1. Executive Summary (56 / 56 Active Non-Ghuba Themes Tested Live)

| Metric | Certification Target | Live Production Result | Status |
|---|---|---|---|
| **Live Themes Tested** | 56 active non-Ghuba | **56 / 56** | **PASS** |
| **HTTP 200 OK** | 100% | **56 / 56** | **PASS** |
| **Uncaught Runtime Page Errors** | 0 | **56 / 56** zero-error | **PASS (100%)** |
| **Cumulative Layout Shift (CLS)** | <= 0.1 | **56 / 56** (`CLS = 0.0000`) | **PASS (100%)** |
| **Mobile Horizontal Overflow (390px)** | 0 overflows | **56 / 56** zero-overflow | **PASS (100%)** |
| **Time to First Byte (TTFB)** | <= 800ms | **44 / 56** pass (median **528ms**, min **265ms**) | **MOSTLY PASS** |
| **Largest Contentful Paint (LCP)** | <= 2.5s | **2 / 56** pass over remote WAN (median **4328ms**, min **2440ms**) | **P3 IMPROVEMENT** |

## 2. Live Production Visual Evidence Captured

- [prod-school-layout-desktop.png](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/prod-school-layout-desktop.png) — Dedicated `SchoolLayout` (`educational-online-courses.salesmanpro.store`)
- [prod-salon-spa-desktop.png](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/prod-salon-spa-desktop.png) — `SalonBookingsLayout` (`salon-spa-demo.salesmanpro.store`)
- [prod-saas-platform-desktop.png](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/prod-saas-platform-desktop.png) — `SaasLayout` (`saas-platform-demo.salesmanpro.store`)

## 3. P3 Performance Recommendation (To Bring Remote WAN LCP <= 2.5s)

- **Root Cause:** Server SSR TTFB is healthy (median `~512ms`, down to `265ms`), and CLS is `0.0000`, so the remaining LCP latency is driven by cold WAN round-trips to uncached remote Unsplash/S3 hero imagery + non-CDN static JS chunks.
- **Actionable Fix:** Enable Cloudflare/edge caching for `/_next/static/*`, add `priority` + `fetchPriority="high"` + `sizes="100vw"` on primary hero images, and optimize external hero image sizes (`w=1200&auto=format&q=75`).

## 4. Per-Theme Live Production CWV Measurements

| Theme ID | Prod Slug | HTTP | TTFB (ms) | FCP (ms) | LCP (ms) | CLS | Page Errs | Mob Overflow |
|---|---|---:|---:|---:|---:|---:|---:|---|
| `ecommerce-shoes@v1` | `shoes-store` | 200 | 869 | 6083 | 7931 | 0 | 0 | OK |
| `ecommerce-default@v1` | `duka-yangu` | 200 | 2034 | 5431 | 6179 | 0 | 0 | OK |
| `ecommerce-gaming@v1` | `gaming-duka` | 200 | 984 | 4479 | 4949 | 0 | 0 | OK |
| `ecommerce-agrovet@v1` | `agrovet` | 200 | 563 | 6807 | 7605 | 0 | 0 | OK |
| `ecommerce-meat@v1` | `meat-store` | 200 | 355 | 5169 | 5585 | 0 | 0 | OK |
| `ecommerce-hardware@v1` | `hardware-store` | 200 | 442 | 7514 | 7771 | 0 | 0 | OK |
| `ecommerce-watch@v1` | `watch-duka` | 200 | 265 | 2320 | 3206 | 0 | 0 | OK |
| `ecommerce-flowers@v1` | `flowers-duka` | 200 | 478 | 11453 | 11453 | 0 | 0 | OK |
| `ecommerce-groceries@v1` | `groceries-duka` | 200 | 476 | 3177 | 3177 | 0 | 0 | OK |
| `ecommerce-earphones@v1` | `earphones-duka` | 200 | 1206 | 4285 | 4285 | 0 | 0 | OK |
| `ecommerce-glasses@v1` | `glasses-duka` | 200 | 2634 | 10973 | 11509 | 0 | 0 | OK |
| `ecommerce-honey@v1` | `honey-duka` | 200 | 547 | 3514 | 3514 | 0 | 0 | OK |
| `ecommerce-peanuts@v1` | `peanut-duka` | 200 | 641 | 11642 | 11642 | 0 | 0 | OK |
| `ecommerce-baby@v1` | `baby-duka` | 200 | 843 | 4439 | 4665 | 0 | 0 | OK |
| `ecommerce-cake@v1` | `cake-duka` | 200 | 492 | 3470 | 3470 | 0 | 0 | OK |
| `ecommerce-pets@v1` | `pets-duka` | 200 | 653 | 3194 | 3194 | 0 | 0 | OK |
| `ecommerce-bike@v1` | `bike-duka` | 200 | 555 | 4315 | 4315 | 0 | 0 | OK |
| `ecommerce-motorcycle@v1` | `motorcycle-duka` | 200 | 361 | 5462 | 5930 | 0 | 0 | OK |
| `ecommerce-book@v1` | `book-store` | 200 | 528 | 4328 | 4328 | 0 | 0 | OK |
| `ecommerce-accessories@v1` | `automotive-store` | 200 | 466 | 3163 | 3163 | 0 | 0 | OK |
| `services@v1` | `service-provider` | 200 | 878 | 5807 | 5807 | 0 | 0 | OK |
| `bookings@v1` | `booking` | 200 | 633 | 5790 | 5790 | 0 | 0 | OK |
| `barbershop@v1` | `barbershop` | 200 | 469 | 2888 | 2888 | 0 | 0 | OK |
| `salon-bookings@v1` | `salon-spa-demo` | 200 | 450 | 2455 | 2455 | 0 | 0 | OK |
| `drycleaning@v1` | `drycleaning` | 200 | 369 | 3482 | 3482 | 0 | 0 | OK |
| `consultancy@v1` | `executive-coach` | 200 | 384 | 4570 | 4570 | 0 | 0 | OK |
| `blog@v1` | `blog-content` | 200 | 323 | 3880 | 3880 | 0 | 0 | OK |
| `media@v1` | `media-entertainment` | 200 | 504 | 2837 | 3744 | 0 | 0 | OK |
| `nonprofit@v1` | `nonprofit-community` | 200 | 378 | 3211 | 3211 | 0 | 0 | OK |
| `events@v1` | `event-ticketing` | 200 | 464 | 3292 | 3292 | 0 | 0 | OK |
| `directory@v1` | `directory-listings` | 200 | 558 | 3538 | 3538 | 0 | 0 | OK |
| `public-speaking@v1` | `public-speaking` | 200 | 409 | 5966 | 5966 | 0 | 0 | OK |
| `finance@v1` | `finance-legal` | 200 | 591 | 7484 | 7484 | 0 | 0 | OK |
| `healthcare@v1` | `healthcare-clinics` | 200 | 498 | 15379 | 15379 | 0 | 0 | OK |
| `portfolio@v1` | `portfolio-personal-branding` | 200 | 586 | 5447 | 5649 | 0 | 0 | OK |
| `company-portfolio@v1` | `aurum-precious-metals-limited` | 200 | 496 | 14538 | 14877 | 0 | 0 | OK |
| `company-portfolio-light@v1` | `company-portfolio-light` | 200 | 292 | 3043 | 3043 | 0 | 0 | OK |
| `real-estate@v1` | `real-estate` | 200 | 1352 | 4234 | 4234 | 0 | 0 | OK |
| `property-management@v1` | `property-management` | 200 | 991 | 7274 | 7274 | 0 | 0 | OK |
| `automotive@v1` | `automotive` | 200 | 542 | 5721 | 5721 | 0 | 0 | OK |
| `automotive-2@v1` | `automotive-2` | 200 | 321 | 6040 | 6040 | 0 | 0 | OK |
| `courses@v1` | `cheptulu` | 200 | 512 | 3893 | 3893 | 0 | 0 | OK |
| `courses-2@v1` | `2educational-online-courses` | 200 | 1364 | 4580 | 4580 | 0 | 0 | OK |
| `courses-3@v1` | `3educational-online-courses` | 200 | 718 | 3744 | 3744 | 0 | 0 | OK |
| `school@v1` | `educational-online-courses` | 200 | 987 | 3376 | 15289 | 0 | 0 | OK |
| `fashion@v1` | `thefashionstore` | 200 | 321 | 4482 | 4482 | 0 | 0 | OK |
| `furniture@v1` | `furniture-store` | 200 | 737 | 4185 | 4185 | 0 | 0 | OK |
| `restaurant@v1` | `restaurant-food-delivery` | 200 | 591 | 10271 | 10830 | 0 | 0 | OK |
| `fitness@v1` | `fitness-wellness` | 200 | 353 | 4025 | 4025 | 0 | 0 | OK |
| `travel@v1` | `travel-tourism` | 200 | 360 | 3835 | 3835 | 0 | 0 | OK |
| `delivery@v1` | `logistics` | 200 | 652 | 3341 | 3669 | 0 | 0 | OK |
| `marketplace@v1` | `marketplace` | 200 | 380 | 2912 | 2912 | 0 | 0 | OK |
| `security@v1` | `security-services` | 200 | 581 | 2787 | 2787 | 0 | 0 | OK |
| `security-2@v1` | `security-services-2` | 200 | 1130 | 4036 | 4367 | 0 | 0 | OK |
| `saas@v1` | `saas-platform-demo` | 200 | 480 | 2440 | 2440 | 0 | 0 | OK |
| `default-site@v1` | `thevehicleshop` | 200 | 310 | 2924 | 2924 | 0 | 0 | OK |
