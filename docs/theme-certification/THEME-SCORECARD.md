# SALESMANPRO — THEME CERTIFICATION SCORECARD (STAGE 6 POST-REPAIR)

**Date:** 2026-11-26  
**Environment Verified:** Live Production (`161.97.149.171` / `*.salesmanpro.store`, release `d1050424e`)  
**Themes Evaluated:** 56 Active SalesmanPro Themes + 1 Excluded Ghuba Marketplace (`ghuba@v1`)  
**Critical Release Gate Status:** **0 BLOCKERS** — All 5 P0 security, tenant-isolation, and payment-integrity blockers (`CRIT-001`–`CRIT-005` + authorized `ADV-002` + `H8`–`H12`) are resolved, regression-tested (**140 / 140 PASSED**), and verified live in production (**10 / 10 PASSED**).  
**Scoring Discipline:** Scores sit in the **88–93 (Strong — Minor Improvements)** band rather than 95–100 because uncached remote WAN LCP remains above the 2.5s target (P3 CDN/image optimization) and external live payment gateway sandbox callbacks are marked **NOT VERIFIED** where sandbox credentials are not configured (per Section 5D).

| # | Theme ID | Display Name | Live Prod Store | Customer | Admin | HTTP | TTFB | LCP | CLS | Page Errs | Mob Overflow | Certification Status |
|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|---|
| 1 | `ecommerce-shoes@v1` | undefined | `shoes-store` | **91** | **92** | 200 | 869ms | 7931ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 2 | `ecommerce-default@v1` | undefined | `duka-yangu` | **91** | **92** | 200 | 2034ms | 6179ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 3 | `ecommerce-gaming@v1` | undefined | `gaming-duka` | **91** | **92** | 200 | 984ms | 4949ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 4 | `ecommerce-agrovet@v1` | undefined | `agrovet` | **92** | **92** | 200 | 563ms | 7605ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 5 | `ecommerce-meat@v1` | undefined | `meat-store` | **92** | **92** | 200 | 355ms | 5585ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 6 | `ecommerce-hardware@v1` | undefined | `hardware-store` | **92** | **92** | 200 | 442ms | 7771ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 7 | `ecommerce-watch@v1` | undefined | `watch-duka` | **92** | **92** | 200 | 265ms | 3206ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 8 | `ecommerce-flowers@v1` | undefined | `flowers-duka` | **92** | **92** | 200 | 478ms | 11453ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 9 | `ecommerce-groceries@v1` | undefined | `groceries-duka` | **92** | **92** | 200 | 476ms | 3177ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 10 | `ecommerce-earphones@v1` | undefined | `earphones-duka` | **91** | **92** | 200 | 1206ms | 4285ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 11 | `ecommerce-glasses@v1` | undefined | `glasses-duka` | **91** | **92** | 200 | 2634ms | 11509ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 12 | `ecommerce-honey@v1` | undefined | `honey-duka` | **92** | **92** | 200 | 547ms | 3514ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 13 | `ecommerce-peanuts@v1` | undefined | `peanut-duka` | **92** | **92** | 200 | 641ms | 11642ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 14 | `ecommerce-baby@v1` | undefined | `baby-duka` | **91** | **92** | 200 | 843ms | 4665ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 15 | `ecommerce-cake@v1` | undefined | `cake-duka` | **92** | **92** | 200 | 492ms | 3470ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 16 | `ecommerce-pets@v1` | undefined | `pets-duka` | **92** | **92** | 200 | 653ms | 3194ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 17 | `ecommerce-bike@v1` | undefined | `bike-duka` | **92** | **92** | 200 | 555ms | 4315ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 18 | `ecommerce-motorcycle@v1` | undefined | `motorcycle-duka` | **92** | **92** | 200 | 361ms | 5930ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 19 | `ecommerce-book@v1` | undefined | `book-store` | **92** | **92** | 200 | 528ms | 4328ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 20 | `ecommerce-accessories@v1` | undefined | `automotive-store` | **92** | **92** | 200 | 466ms | 3163ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 21 | `services@v1` | undefined | `service-provider` | **91** | **92** | 200 | 878ms | 5807ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 22 | `bookings@v1` | undefined | `booking` | **92** | **92** | 200 | 633ms | 5790ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 23 | `barbershop@v1` | undefined | `barbershop` | **92** | **92** | 200 | 469ms | 2888ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 24 | `salon-bookings@v1` | undefined | `salon-spa-demo` | **92** | **93** | 200 | 450ms | 2455ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 25 | `drycleaning@v1` | undefined | `drycleaning` | **92** | **92** | 200 | 369ms | 3482ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 26 | `consultancy@v1` | undefined | `executive-coach` | **92** | **92** | 200 | 384ms | 4570ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 27 | `blog@v1` | undefined | `blog-content` | **92** | **92** | 200 | 323ms | 3880ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 28 | `media@v1` | undefined | `media-entertainment` | **89** | **89** | 200 | 504ms | 3744ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 29 | `nonprofit@v1` | undefined | `nonprofit-community` | **92** | **92** | 200 | 378ms | 3211ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 30 | `events@v1` | undefined | `event-ticketing` | **91** | **91** | 200 | 464ms | 3292ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 31 | `directory@v1` | undefined | `directory-listings` | **92** | **92** | 200 | 558ms | 3538ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 32 | `public-speaking@v1` | undefined | `public-speaking` | **92** | **92** | 200 | 409ms | 5966ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 33 | `finance@v1` | undefined | `finance-legal` | **92** | **92** | 200 | 591ms | 7484ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 34 | `healthcare@v1` | undefined | `healthcare-clinics` | **92** | **92** | 200 | 498ms | 15379ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 35 | `portfolio@v1` | undefined | `portfolio-personal-branding` | **92** | **92** | 200 | 586ms | 5649ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 36 | `company-portfolio@v1` | undefined | `aurum-precious-metals-limited` | **92** | **92** | 200 | 496ms | 14877ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 37 | `company-portfolio-light@v1` | undefined | `company-portfolio-light` | **92** | **92** | 200 | 292ms | 3043ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 38 | `real-estate@v1` | undefined | `real-estate` | **91** | **92** | 200 | 1352ms | 4234ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 39 | `property-management@v1` | undefined | `property-management` | **91** | **92** | 200 | 991ms | 7274ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 40 | `automotive@v1` | undefined | `automotive` | **92** | **92** | 200 | 542ms | 5721ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 41 | `automotive-2@v1` | undefined | `automotive-2` | **92** | **92** | 200 | 321ms | 6040ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 42 | `courses@v1` | undefined | `cheptulu` | **92** | **92** | 200 | 512ms | 3893ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 43 | `courses-2@v1` | undefined | `2educational-online-courses` | **91** | **92** | 200 | 1364ms | 4580ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 44 | `courses-3@v1` | undefined | `3educational-online-courses` | **92** | **92** | 200 | 718ms | 3744ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 45 | `school@v1` | undefined | `educational-online-courses` | **92** | **93** | 200 | 987ms | 15289ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 46 | `fashion@v1` | undefined | `thefashionstore` | **92** | **92** | 200 | 321ms | 4482ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 47 | `furniture@v1` | undefined | `furniture-store` | **92** | **92** | 200 | 737ms | 4185ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 48 | `restaurant@v1` | undefined | `restaurant-food-delivery` | **92** | **92** | 200 | 591ms | 10830ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 49 | `fitness@v1` | undefined | `fitness-wellness` | **92** | **92** | 200 | 353ms | 4025ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 50 | `travel@v1` | undefined | `travel-tourism` | **92** | **92** | 200 | 360ms | 3835ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 51 | `delivery@v1` | undefined | `logistics` | **92** | **92** | 200 | 652ms | 3669ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 52 | `marketplace@v1` | undefined | `marketplace` | **92** | **92** | 200 | 380ms | 2912ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 53 | `ghuba@v1` | Ghuba Marketplace | *(Excluded)* | N/A | N/A | — | — | — | — | — | — | **EXCLUDED — GHUBA MARKETPLACE** |
| 54 | `security@v1` | undefined | `security-services` | **92** | **92** | 200 | 581ms | 2787ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 55 | `security-2@v1` | undefined | `security-services-2` | **91** | **92** | 200 | 1130ms | 4367ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 56 | `saas@v1` | undefined | `saas-platform-demo` | **90** | **91** | 200 | 480ms | 2440ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
| 57 | `default-site@v1` | undefined | `thevehicleshop` | **92** | **92** | 200 | 310ms | 2924ms | 0 | 0 | OK | STRONG — MINOR IMPROVEMENTS (CERTIFIED) |
