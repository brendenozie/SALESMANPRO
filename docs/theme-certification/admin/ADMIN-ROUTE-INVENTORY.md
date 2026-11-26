# SALESMANPRO — ADMINISTRATION ROUTE INVENTORY

**Last Updated:** 2026-11-26  
**Total Admin & Portal Page Routes Discovered:** 401 route groups / 530 total page routes (`456` under `/admin/[slug]/**`, plus `/dashboards`, `/super-admin`, `/school`, `/doctor`, `/patient`, `/pos`, `/agents`, `/clients`)  
**Total Vertical Sidebar Categories (`constant/CATEGORY_MENUS.ts`):** 80  
**Dead Sidebar Navigation Links Detected:** **117 occurrences across undefined unique non-existent route paths**  
**Unlinked (Orphaned) `/admin/[slug]` Routes on Disk:** **119**

---

## 1. Critical Finding: Dead Navigation Links in `constant/CATEGORY_MENUS.ts`

These routes are linked in the live admin sidebar for specific verticals, but **NO corresponding `page.tsx` exists on disk** (clicking them produces HTTP 404):

| # | Missing Route Path | Affected Vertical Categories (Sample) | Status |
|---:|---|---|---|
| 1 | `/admin/[slug]/transport` | E-commerce, Agrovet Store, Baby Store, Bike Store | **BROKEN (404)** |
| 2 | `/admin/[slug]/saas-settings` | Ghuba | **BROKEN (404)** |
| 3 | `/admin/[slug]/saas-analytics` | Ghuba | **BROKEN (404)** |
| 4 | `/admin/[slug]/saas-reports` | Ghuba | **BROKEN (404)** |
| 5 | `/admin/[slug]/saas-support` | Ghuba | **BROKEN (404)** |
| 6 | `/admin/[slug]/saas-announcements` | Ghuba | **BROKEN (404)** |
| 7 | `/admin/[slug]/saas-content` | Ghuba | **BROKEN (404)** |
| 8 | `/admin/[slug]/saas-api-keys` | Ghuba | **BROKEN (404)** |
| 9 | `/admin/[slug]/saas-audit-log` | Ghuba | **BROKEN (404)** |
| 10 | `/admin/[slug]/saas-status` | Ghuba | **BROKEN (404)** |
| 11 | `/admin/[slug]/service-transport-vehicles` | Service Provider, Company Portfolio | **BROKEN (404)** |
| 12 | `/admin/[slug]/booking-transport-vehicles` | Barbershop, Drycleaning | **BROKEN (404)** |
| 13 | `/admin/[slug]/portfolio-transport-vehicles` | Portfolio & Personal Branding | **BROKEN (404)** |
| 14 | `/admin/[slug]/reports` | Portfolio & Personal Branding | **BROKEN (404)** |
| 15 | `/admin/[slug]/library` | Educational & Online Courses | **BROKEN (404)** |
| 16 | `/admin/[slug]/hostel` | Educational & Online Courses | **BROKEN (404)** |
| 17 | `/admin/[slug]/staff` | Educational & Online Courses | **BROKEN (404)** |
| 18 | `/admin/[slug]/pages` | Multiple verticals | **BROKEN (404)** |
| 19 | `/admin/[slug]/blog` | Multiple verticals | **BROKEN (404)** |
| 20 | `/admin/[slug]/announcements` | Multiple verticals | **BROKEN (404)** |
| 21 | `/admin/[slug]/media` | Multiple verticals | **BROKEN (404)** |
| 22 | `/admin/[slug]/sponsors` | Multiple verticals | **BROKEN (404)** |
| 23 | `/admin/[slug]/users` | Multiple verticals | **BROKEN (404)** |
| 24 | `/admin/[slug]/roles` | Multiple verticals | **BROKEN (404)** |
| 25 | `/admin/[slug]/organizers` | Multiple verticals | **BROKEN (404)** |
| 26 | `/admin/[slug]/payouts` | Multiple verticals | **BROKEN (404)** |
| 27 | `/admin/[slug]/transactions` | Multiple verticals | **BROKEN (404)** |
| 28 | `/admin/[slug]/reports/revenue` | Multiple verticals | **BROKEN (404)** |
| 29 | `/admin/[slug]/reports/sales` | Multiple verticals | **BROKEN (404)** |
| 30 | `/admin/[slug]/settings/general` | Multiple verticals | **BROKEN (404)** |
| 31 | `/admin/[slug]/settings/profile` | Multiple verticals | **BROKEN (404)** |
| 32 | `/admin/[slug]/settings/integrations` | Multiple verticals | **BROKEN (404)** |
| 33 | `/admin/[slug]/settings/audit-log` | Multiple verticals | **BROKEN (404)** |
| 34 | `/admin/[slug]/travel-transport-vehicles` | Multiple verticals | **BROKEN (404)** |
| 35 | `/admin/[slug]/content` | Multiple verticals | **BROKEN (404)** |
| 36 | `/admin/[slug]/testimonials` | Multiple verticals | **BROKEN (404)** |
| 37 | `/admin/[slug]/faqs` | Multiple verticals | **BROKEN (404)** |
| 38 | `/admin/[slug]/refunds` | Multiple verticals | **BROKEN (404)** |
| 39 | `/admin/[slug]/social-calendar` | Multiple verticals | **BROKEN (404)** |
| 40 | `/admin/[slug]/social-posts` | Multiple verticals | **BROKEN (404)** |
| 41 | `/admin/[slug]/social-analytics` | Multiple verticals | **BROKEN (404)** |
| 42 | `/admin/[slug]/social-messages` | Multiple verticals | **BROKEN (404)** |
| 43 | `/admin/[slug]/social-settings` | Multiple verticals | **BROKEN (404)** |
| 44 | `/admin/[slug]/deliveries/today` | Multiple verticals | **BROKEN (404)** |
| 45 | `/admin/[slug]/deliveries/history` | Multiple verticals | **BROKEN (404)** |
| 46 | `/admin/[slug]/deliveries/proof` | Multiple verticals | **BROKEN (404)** |
| 47 | `/admin/[slug]/map` | Multiple verticals | **BROKEN (404)** |
| 48 | `/admin/[slug]/routes/optimize` | Multiple verticals | **BROKEN (404)** |
| 49 | `/admin/[slug]/vehicle` | Multiple verticals | **BROKEN (404)** |
| 50 | `/admin/[slug]/vehicle/fuel` | Multiple verticals | **BROKEN (404)** |
| 51 | `/admin/[slug]/earnings` | Multiple verticals | **BROKEN (404)** |
| 52 | `/admin/[slug]/performance` | Multiple verticals | **BROKEN (404)** |
| 53 | `/admin/[slug]/profile` | Multiple verticals | **BROKEN (404)** |

---

## 2. Sidebar Coverage by Vertical Category (`constant/CATEGORY_MENUS.ts`)

| Vertical Menu Key | Total Links | Working Routes | Dead Links (404) | Health |
|---|---:|---:|---:|---|
| `E-commerce` | 88 | 87 | 1 | PARTIAL |
| `Agrovet Store` | 88 | 87 | 1 | PARTIAL |
| `Baby Store` | 88 | 87 | 1 | PARTIAL |
| `Bike Store` | 88 | 87 | 1 | PARTIAL |
| `Book Store` | 88 | 87 | 1 | PARTIAL |
| `Cake Store` | 88 | 87 | 1 | PARTIAL |
| `Directory & Listings` | 88 | 87 | 1 | PARTIAL |
| `Earphones Store` | 88 | 87 | 1 | PARTIAL |
| `Fashion Shop` | 88 | 87 | 1 | PARTIAL |
| `Flowers Store` | 88 | 87 | 1 | PARTIAL |
| `Furniture Shop` | 88 | 87 | 1 | PARTIAL |
| `Gaming Store` | 88 | 87 | 1 | PARTIAL |
| `Glasses Store` | 88 | 87 | 1 | PARTIAL |
| `Groceries Store` | 88 | 87 | 1 | PARTIAL |
| `Hardware Shop` | 88 | 87 | 1 | PARTIAL |
| `Honey Store` | 88 | 87 | 1 | PARTIAL |
| `Meat Store` | 88 | 87 | 1 | PARTIAL |
| `Motorcycle Store` | 88 | 87 | 1 | PARTIAL |
| `Peanuts Store` | 88 | 87 | 1 | PARTIAL |
| `Pets Store` | 88 | 87 | 1 | PARTIAL |
| `Shoes Store` | 88 | 87 | 1 | PARTIAL |
| `Watch Store` | 88 | 87 | 1 | PARTIAL |
| `Automotive Store` | 88 | 87 | 1 | PARTIAL |
| `Marketplace` | 88 | 87 | 1 | PARTIAL |
| `Ghuba` | 124 | 114 | 10 | DEGRADED |
| `Service Provider` | 57 | 55 | 2 | PARTIAL |
| `Booking & Appointments` | 50 | 50 | 0 | OK |
| `Real Estate` | 35 | 35 | 0 | OK |
| `Healthcare & Clinics` | 52 | 52 | 0 | OK |
| `Barbershop` | 60 | 58 | 2 | PARTIAL |
| `Drycleaning` | 60 | 58 | 2 | PARTIAL |
| `Portfolio & Personal Branding` | 61 | 58 | 3 | DEGRADED |
| `Blog & Content` | 37 | 37 | 0 | OK |
| `Educational & Online Courses` | 111 | 107 | 4 | DEGRADED |
| `Online Courses` | 26 | 26 | 0 | OK |
| `Training Institute` | 22 | 22 | 0 | OK |
| `Nonprofit & Community` | 53 | 52 | 1 | PARTIAL |
| `Company Portfolio` | 43 | 40 | 3 | DEGRADED |
| `Restaurant & Food Delivery` | 53 | 52 | 1 | PARTIAL |
| `Event & Ticketing` | 44 | 44 | 0 | OK |
| `Content Management` | 19 | 14 | 5 | DEGRADED |
| `User Management` | 14 | 11 | 3 | DEGRADED |
| `Financials & Reports` | 15 | 11 | 4 | DEGRADED |
| `Settings` | 15 | 11 | 4 | DEGRADED |
| `SaaS & Web Apps` | 31 | 22 | 9 | DEGRADED |
| `Dashboards` | 40 | 31 | 9 | DEGRADED |
| `Media & Entertainment` | 37 | 37 | 0 | OK |
| `Finance & Legal` | 41 | 41 | 0 | OK |
| `Automotive` | 36 | 36 | 0 | OK |
| `Car Dealership` | 36 | 36 | 0 | OK |
| `Car Dealership 2` | 36 | 36 | 0 | OK |
| `Travel & Tourism` | 61 | 59 | 2 | PARTIAL |
| `Property Management` | 50 | 50 | 0 | OK |
| `Fitness & Wellness` | 54 | 54 | 0 | OK |
| `Marketing & Engagement` | 18 | 15 | 3 | DEGRADED |
| `Billing & Finance` | 14 | 13 | 1 | PARTIAL |
| `Consultant & Coach` | 35 | 35 | 0 | OK |
| `Public Speaking` | 44 | 44 | 0 | OK |
| `Security` | 38 | 38 | 0 | OK |
| `Delivery & Logistics` | 49 | 48 | 1 | PARTIAL |
| `Social Media Manager` | 33 | 28 | 5 | DEGRADED |
| `SCHOOL_DRIVER` | 18 | 18 | 0 | OK |
| `STORE_DRIVER` | 24 | 14 | 10 | DEGRADED |
| `Tutor` | 17 | 17 | 0 | OK |
| `Lecturer` | 17 | 17 | 0 | OK |
| `Teacher` | 22 | 22 | 0 | OK |
| `Educator` | 22 | 22 | 0 | OK |
| `Student` | 20 | 20 | 0 | OK |
| `OnlineLearner` | 16 | 16 | 0 | OK |
| `OnlineInstructor` | 20 | 20 | 0 | OK |
| `Pupil` | 26 | 26 | 0 | OK |
| `Parent` | 16 | 16 | 0 | OK |
| `School Head` | 68 | 68 | 0 | OK |
| `Head Teacher` | 71 | 71 | 0 | OK |
| `Security Services` | 38 | 37 | 1 | PARTIAL |
| `Barbershop Store` | 30 | 30 | 0 | OK |
| `Dry Cleaning` | 31 | 31 | 0 | OK |
| `Other` | 13 | 13 | 0 | OK |
| `School Management` | 111 | 107 | 4 | DEGRADED |
| `Hybrid Education` | 115 | 111 | 4 | DEGRADED |

---

## 3. Sample of Unlinked (Orphaned) `/admin/[slug]` Routes on Disk (119 Total)

These routes exist as `page.tsx` files under `app/admin/[slug]/` but are not linked from any menu in `constant/CATEGORY_MENUS.ts`:

- `/admin/[slug]/ai-tasks`
- `/admin/[slug]/analytics-pro`
- `/admin/[slug]/assignments/[assignmentId]/grades`
- `/admin/[slug]/assignments/[assignmentId]/questions`
- `/admin/[slug]/assignments/[assignmentId]/submissions`
- `/admin/[slug]/classes`
- `/admin/[slug]/client-history`
- `/admin/[slug]/clientorders`
- `/admin/[slug]/clients`
- `/admin/[slug]/commisions`
- `/admin/[slug]/commisions/[id]`
- `/admin/[slug]/commissions`
- `/admin/[slug]/company-events`
- `/admin/[slug]/company-locations`
- `/admin/[slug]/content-library`
- `/admin/[slug]/courses/[courseId]/courseCurriculum`
- `/admin/[slug]/courses/[courseId]/materials`
- `/admin/[slug]/customers`
- `/admin/[slug]/dashboarddaktari`
- `/admin/[slug]/deliveries-vehicles`
- `/admin/[slug]/documents-ai`
- `/admin/[slug]/exams/[examId]/grades`
- `/admin/[slug]/exams/[examId]/questions`
- `/admin/[slug]/exams/[examId]/submissions`
- `/admin/[slug]/finance-team-public`
- `/admin/[slug]/fitness-check-in/kiosk`
- `/admin/[slug]/fitness-classes/[programId]`
- `/admin/[slug]/hostel-fee-management`
- `/admin/[slug]/hostel-floor-plan`
- `/admin/[slug]/hostel-inventory`
- `/admin/[slug]/leads`
- `/admin/[slug]/learn/[courseId]`
- `/admin/[slug]/listings`
- `/admin/[slug]/logistics-drivers`
- `/admin/[slug]/logistics-routes`
- `/admin/[slug]/logistics-vehicles`
- `/admin/[slug]/marketing`
- `/admin/[slug]/marketplace-gh/payments`
- `/admin/[slug]/media-articles`
- `/admin/[slug]/media-dashboard`
- `/admin/[slug]/orders/[orderId]`
- `/admin/[slug]/parentchildren/[studentId]/academics`
- `/admin/[slug]/parentchildren/[studentId]/assignments`
- `/admin/[slug]/parentchildren/[studentId]/attendance`
- `/admin/[slug]/parentchildren/[studentId]/parentassignment`
- `/admin/[slug]/parentchildren/[studentId]/parentschedule`
- `/admin/[slug]/parentchildren/[studentId]/schedule`
- `/admin/[slug]/parentgrades`
- `/admin/[slug]/play/drawing/[promptId]`
- `/admin/[slug]/play/make-friends/[activityId]`
