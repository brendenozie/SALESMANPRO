# Routes and Modules

Areas and owners. For individual routes use `npm run arch:find -- <term>`; the file system is the authority. Access enforcement: [AUTH_AND_PERMISSIONS](AUTH_AND_PERMISSIONS.md).

## Pages

| Audience | Location | Guard |
| --- | --- | --- |
| Public and marketing | `app/page.tsx`, `app/about/`, `app/pricing/`, `app/blog/`, `app/careers/`, `app/contact/`, `app/help-center/` | None |
| Sign-in and onboarding | `app/signin/`, `app/signup/`, `app/auth/`, `app/accept-invite/`, `app/verify-email/`, `app/get-started/`, `app/desktop-login/`, `app/setup-service/` | None |
| Business admin | `app/admin/[slug]/` (about 465 pages) | Session, membership, RBAC, route access |
| Platform admin | `app/super-admin/` | Super-admin layout |
| Sales agents and staff | `app/agents/[slug]/` | Agent guard |
| Client portal | `app/clients/[slug]/` | Layout |
| School portal | `app/school/[slug]/` | School access |
| Healthcare portals | `app/doctor/`, `app/patient/` (each sends the person to their own `[slug]` page) | Layout |
| POS displays | `app/pos/cfd/`, `app/pos/kds/` | Layout |
| Storefront and customer account | `app/site/[slug]/` (about 820 pages) | Public; account pages need a session |
| Ghuba marketplace | `app/ghuba/` | Public browsing; seller, rider and orders need a session |
| Internal dashboards | `app/dashboards/` | Layout |
| Store creation and selection | `app/stores/` | Layout |
| Billing and payment results | `app/pay/`, `app/payments/`, `app/subscription/`, `app/checkout/` | Mixed |

`app/site/[slug]/` holds one folder per theme or industry (for example `app/site/[slug]/fashionecommerce/`, `app/site/[slug]/healthcare/`), which is why it is large. Shared account pages are in `app/site/[slug]/me/`, and builder-made pages are served by the catch-all `app/site/[slug]/[...pageSlug]/`.

## API areas

| Area | Location | Default protection |
| --- | --- | --- |
| Business admin | `app/api/admin/` | Middleware JWT and role, then `withApiHandler` |
| Platform admin | `app/api/super-admin/` | Middleware super-admin role |
| Storefront | `app/api/site/`, `app/api/shop/` | Mostly public; orders are priced on the server |
| Ghuba | `app/api/ghuba/` | Per handler |
| Payments | `app/api/payments/`, `app/api/pay/`, `app/api/pay-links/` | Per handler |
| Webhooks | `app/api/webhooks/`, `app/api/mpesa/` | Provider signature or shared secret |
| POS and devices | `app/api/pos/`, `app/api/devices/`, `app/api/access/` | Per handler |
| Staff and agents | `app/api/agent/`, `app/api/staff/`, `app/api/attendance/` | Per handler |
| School | `app/api/school/`, `app/api/teacher/`, `app/api/student/`, `app/api/parent/`, `app/api/learning/` | `resolveSchoolActorContext`, `withTeacherApi` or `authorizeStudent` |
| Online courses | `app/api/lms/`, `app/api/site/[slug]/me/courses/` | Staff routes: `school.view`, `school.manage` or `finance.*`. Learner routes: `courseAccess` in `lib/lms/access.ts`. Public: reviews, checkout preview, certificate check |
| Services | `app/api/services/`, `app/api/site/[slug]/me/bookings/` | `services.view` or `services.manage`; staff with `OWN_RECORDS` get only their own work. Public: `availability`, `quote`, `bookings` (POST), `bookings/public`, `queue/public`, `app/api/site/[slug]/booking-info/` |
| Healthcare | `app/api/admin/health-*/`, `app/api/admin/patients/`, `doctors/`, `prescriptions/`; `app/api/doctor/`, `app/api/patient/`; `app/api/site/[slug]/me/healthcare/` | `healthcare.*` permissions; the portals show a person's own records. Public: `app/api/site/[slug]/healthcare/booking/` |
| Fitness | `app/api/fitness/` | Per handler |
| Delivery | `app/api/rider/`, `app/api/driver/`, `app/api/logistics/`, `app/api/site/[slug]/logistics-info/`, `me/logistics/` | Per handler. Drivers reach only what is assigned to them |
| Customer benefits | `app/api/benefits/`, `app/api/loyalty/`, `app/api/member/` | Per handler |
| AI | `app/api/ai/` | `resolveAIAuth` |
| Media, documents, PDF | `app/api/media/`, `app/api/documents/`, `app/api/pdf/` | Per handler |
| Messaging | `app/api/whatsapp/`, `app/api/social/`, `app/api/notifications/`, `app/api/support/` | Per handler |
| Desktop sync | `app/api/sync/` | Device registration and session |
| Scheduled jobs | `app/api/cron/` | Cron secret |
| Auth | `app/api/auth/` | Public by nature, rate limited |

"Per handler" means nothing protects the route unless its own code does.

## Modules

| Module | Admin UI | API | Services |
| --- | --- | --- | --- |
| Orders | `app/admin/[slug]/customerorders/` | `app/api/admin/customer-orders/`, `app/api/shop/orders/` | `lib/orders/`, `lib/pricing/` |
| POS | `app/admin/[slug]/company-pos/` | `app/api/pos/` | `lib/pos/`, `lib/printing/` |
| Marketplace | listing pages in admin, `app/ghuba/seller/` | `app/api/ghuba/` | `lib/marketplace/` |
| Finance | `app/admin/[slug]/finance/` | `app/api/admin/finance/` | `lib/finance/`, `lib/etims/` |
| School | academic, class, exam and fee pages in admin | `app/api/school/`, `app/api/admin/cbc/` | `lib/school/`, `lib/learning-engine/` |
| Online courses | `app/admin/[slug]/courses/`, `course-builder/`, `course-assignments/`, `enrollments/`, `certificates/`, `discussions/`, `learning-paths/`, `payouts/`; storefront `app/site/[slug]/courses/` | `app/api/lms/`, `app/api/admin/course*/` | `lib/lms/`, `lib/education/` |
| Services | `app/admin/[slug]/appointments/`, `job-cards/`, `staff-schedules/`, `services/`; storefronts `app/site/[slug]/service-provider/` and `bookings/` (see `docs/booking-appointments.md`) with shared parts in `components/site/services/` | `app/api/services/` | `lib/services/` |
| Blog and content | `app/admin/[slug]/blogs/`, `writers/`, `inquiries/`; storefront `app/site/[slug]/blog/` with shared parts in `components/blog/` | `app/api/admin/post-blog/`, `app/api/admin/[slug]/blogs/`, `app/api/site/[slug]/blog/` | `lib/blog/` |
| Media and entertainment | `app/admin/[slug]/media-*/`, `podcast/`; storefront `app/site/[slug]/media/` with shared parts in `components/site/layouts/MediaLayout/shared.tsx`. Articles and episodes open in the blog pages | `app/api/admin/videos*/`, `photo*/`, `content/`, `podcasts/`, `media-*/`, `sponsors/`; `app/api/content/` (access, checkout, stream); `app/api/site/[slug]/media/`, `me/content`, `me/purchases` | `lib/media/` |
| Travel and tours | `app/admin/[slug]/travel-*/` (`travel-bookings` holds bookings and departures); storefront `app/site/[slug]/travel/` and `me/travel/`, with shared parts in `components/site/travel/` and `components/site/layouts/TravelLayout/shared.tsx`. `products` and `cart` show the same trips as `listings` | `app/api/admin/travel-*/`, `destinations/`, `virtual-tours/`; `app/api/site/[slug]/travel/` (`packages`, `bookings`, `bookings/manage` for signed links, `bookings/verify`, `reviews`) |
| Car dealerships | `app/admin/[slug]/` `vehicles`, `inquiries`, `showings`, `offers` (deals) and `appointments` (workshop, rentals); storefront `app/site/[slug]/automotive/` with shared parts in `components/site/automotive/`; APIs `/api/admin/automotive/*`, `/api/site/[slug]/automotive/*`, `/api/site/[slug]/me/automotive` |
| Fitness | `app/admin/[slug]/fitness-*/`; storefront `app/site/[slug]/fitness/`, with shared parts in `components/site/fitness/` and `components/site/layouts/FitnessLayout/shared.tsx`. `cart` and `checkout` show the plans, `categories` the programmes, `trackorder` the member's account | `app/api/admin/fitness-*/`, `trainers/`, `app/api/fitness/`; `app/api/site/[slug]/fitness/` and `me/fitness/` | `server/services/fitnessService.ts`, `lib/fitness/` |
| Events | `app/admin/[slug]/manage-events/`, `manage-tickets/`, `manage-event-orders/`, `manage-attendees/`, `manage-check-in/`; storefront `app/site/[slug]/events/` | `app/api/events/`, `app/api/admin/events/`, `app/api/admin/event-orders/`, `app/api/admin/check-in/` | `lib/events/` |
| Delivery | `app/admin/[slug]/deliveries/` (a driver gets their own list), `deliveries-dispatch/`, `logistics-*/`; storefront `app/site/[slug]/logistics/`, with older addresses mapped in `lib/logistics/sitePages.ts` | `app/api/rider/`, `app/api/logistics/`, `app/api/admin/shipments/`, `logistics-settings/`, `deliveries/[deliveryId]/shipment/` | `lib/dispatch/`, `lib/logistics/` |
| AI | `app/admin/[slug]/ai-studio/`, `app/admin/[slug]/ai-workforce/` | `app/api/ai/` | `lib/ai/` |
| Benefits | `app/admin/[slug]/benefits/` | `app/api/benefits/` | `lib/benefits/` |
| Email and campaigns | `app/admin/[slug]/email/`, `app/admin/[slug]/campaigns/` | `app/api/admin/campaigns/` | `lib/email/`, `lib/outreach/` |

Which modules a business sees depends on its category, through `constant/CATEGORY_MENUS.ts` and `lib/vertical-dashboard-resolver.ts`.

## Related documents

[ADMIN_AGENT_FEATURE_MAP](ADMIN_AGENT_FEATURE_MAP.md) maps admin features to AI agents. [ROUTE_ACCESS_AUDIT](ROUTE_ACCESS_AUDIT.md) is a generated route inventory from 2026-12-05 and has since drifted.
