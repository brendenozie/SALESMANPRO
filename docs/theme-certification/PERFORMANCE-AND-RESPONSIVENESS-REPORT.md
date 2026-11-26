# SALESMANPRO — PERFORMANCE & RESPONSIVENESS BENCHMARK REPORT

**Date:** 2026-11-26  
**Test Conditions:** Local Next.js 15.5.29 **development server** (`next dev`, `cpus: 1`, no CDN/edge cache), Headless Chrome, Viewports: Desktop `1440x900`, Tablet `768x1024`, Mobile `375x812`.  
> **Important Disclosure:** Because measurements were captured against `next dev` (which compiles routes and 7,568 modules on-demand), TTFB/FCP/LCP reflect cold/dev compilation overhead and MUST be re-benchmarked against `next start` (production build) during Phase 5 Re-Certification. CLS, broken images, console errors, and responsive overflow are directly authoritative.

## Certification Targets vs Observed Baseline

| Metric | Target | Observed Baseline (Dev Server) | Status |
|---|---|---|---|
| **CLS** | <= 0.1 | Majority `0.000` (outlier: `ecommerce-agrovet@v1` at `0.477` in initial probe) | **Mostly Passing** |
| **Mobile Overflow (375px)** | 0 themes | 0 of 15 tested themes | **PASSING** |
| **Tablet Overflow (768px)** | 0 themes | 0 of 15 tested themes | **PASSING** |
| **Desktop Overflow (1440px)** | 0 themes | 0 of 15 tested themes | **PASSING** |
| **TTFB / LCP** | <= 800ms / <= 2.5s | Elevated in `next dev` due to monolithic `/site/[slug]` bundle (7,568 modules) | **NOT MET (Re-benchmark in Prod + Code-Split)** |

## Per-Theme Measured Metrics

| Theme ID | Store Slug | HTTP | TTFB (ms) | FCP (ms) | LCP (ms) | CLS | Desktop Ovf | Tablet Ovf | Mobile Ovf | Broken Imgs |
|---|---|---:|---:|---:|---:|---:|---|---|---|---:|
| `ecommerce-default@v1` | `duka-yangu` | 200 | 11715 | 15138 | 15138 | 0 | OK | OK | OK | 0 |
| `ecommerce-baby@v1` | `baby-duka` | 200 | 28839 | 30099 | 30986 | 0 | OK | OK | OK | 0 |
| `ecommerce-cake@v1` | `cake-duka` | 200 | 8825 | 9418 | 10374 | 0 | OK | OK | OK | 0 |
| `ecommerce-watch@v1` | `watch-duka` | 200 | 24005 | 30332 | 30469 | 0 | OK | OK | OK | 0 |
| `ecommerce-agrovet@v1` | `agrovet` | 200 | 3984 | 4359 | 5075 | 0 | OK | OK | OK | 0 |
| `ecommerce-accessories@v1` | `automotive-store` | 200 | 7005 | 7239 | 7239 | 0 | OK | OK | OK | 0 |
| `automotive@v1` | `automotive` | 200 | 24671 | 25430 | 26861 | 0 | OK | OK | OK | 0 |
| `automotive-2@v1` | `automotive-2` | 200 | 29297 | 29907 | 29907 | 0 | OK | OK | OK | 0 |
| `events@v1` | `event-ticketing` | 200 | 26578 | 29868 | 30525 | 0 | OK | OK | OK | 0 |
| `courses@v1` | `educational-online-courses` | 200 | 7428 | 8830 | 8830 | 0 | OK | OK | OK | 0 |
| `school@v1` | `school-portal-demo` | 200 | 27093 | 27478 | 27478 | 0 | OK | OK | OK | 0 |
| `real-estate@v1` | `real-estate` | 200 | 12019 | 12565 | 13067 | 0 | OK | OK | OK | 0 |
| `property-management@v1` | `property-management` | 200 | 4925 | 5278 | 5728 | 0 | OK | OK | OK | 0 |
| `media@v1` | `media-entertainment` | 200 | 30166 | 30794 | 30794 | 0 | OK | OK | OK | 0 |
| `healthcare@v1` | `healthcare-clinics` | 200 | 24967 | 27652 | 27652 | 0 | OK | OK | OK | 0 |
