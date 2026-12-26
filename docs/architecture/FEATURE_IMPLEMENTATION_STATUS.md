# Feature Implementation Status

**How to read this.** Status comes from reading code (UI, API, service and model all present and connected), not from using the running product. "Implemented" means the path is complete in code. "Tests" names a suite that exists; unless marked passed, it was not run for this review.

| Status | Meaning |
| --- | --- |
| Implemented | Complete path in code |
| Partial | Works with a verified gap |
| Legacy | Live but superseded |
| Unverified | Present, not traced end to end |

## Core

| Feature | Status | Location | Tests | Notes |
| --- | --- | --- | --- | --- |
| Tenancy and custom domains | Implemented | `lib/tenant/`, `lib/company-fetcher.ts` | `npm run test:domain` | |
| Sign-in and handover | Implemented | `lib/auth.ts`, `lib/auth/` | | |
| Staff RBAC | Partial | `lib/rbac/` | `npm run test:staff-rbac` passed 2026-12-22 | Engine complete; rollout to routes continues |
| Route access control | Implemented | `lib/route-access/` | `npm run test:route-access` | |
| Subscriptions and limits | Implemented | `lib/subscriptions/` | | |
| Website builder and themes | Implemented | `lib/website-builder/` | `npm run test:theme-ecosystem` | |

## Commerce

| Feature | Status | Location | Tests | Notes |
| --- | --- | --- | --- | --- |
| Storefront checkout | Implemented | `app/api/shop/orders/route.ts` | | |
| Payment confirmation | Partial | `lib/payments/syncPayment.ts` | `npm run test:payment-bypass` passed 2026-12-22 | Older routes are being consolidated |
| Inventory | Partial | `lib/inventory/`, `lib/orders/centralizedCreateOrder.ts` | | Cancellation restores only part of the stock |
| POS | Implemented | `lib/pos/`, `app/api/pos/` | `npm run test:pos-ecosystem` | |
| Offline sync | Partial | `lib/sync/` | `npm run test:offline-first` | Bulk writes are not captured |
| Ghuba marketplace | Implemented | `lib/marketplace/`, `app/ghuba/` | `npm run test:ghuba-fulfillment` | Payouts require money received by Ghuba (`npm run test:payout-eligibility` passed 2026-12-22) and draw on the same balance as withdrawals (`npm run test:double-payout` passed 2026-12-22); Paystack refunds reduce that balance |
| Rider dispatch | Partial | `lib/dispatch/` | `npm run test:rider` | The queue has no deployed worker |
| Loyalty lookup | Partial | `app/api/loyalty/` | | |

## Industry modules

| Feature | Status | Location | Tests | Notes |
| --- | --- | --- | --- | --- |
| Blog and content | Implemented | `lib/blog/`, `app/site/[slug]/blog/` | `npm run test:blog` (passed 2026-12-23) | Report: [blog-content-certification](../blog-content-certification.md) |
| Services and bookings | Implemented | `lib/services/` | `npm run test:services` (passed 2026-12-23) | Coexists with older booking models |
| Booking & Appointments websites (hub, salon, barbershop, dry cleaning), admin and staff | Implemented | `docs/booking-appointments.md` | `npm run test:bookings` (passed 2026-12-26) | Live gateways and message delivery not tried. Return times for clothes do not hold a place in the diary |
| Delivery & Logistics: website, bookings, dispatch, drivers, tracking, payments | Implemented | `lib/logistics/`, `docs/logistics.md` | `npm run test:logistics` (passed 2026-12-25) | Live gateways and message delivery not tried. No warehouse screens: transfers between locations are not recorded |
| School management | Implemented | `lib/school/`, `app/school/`, `app/admin/[slug]/teacher*`, `parent*`, `student*` | `npm run test:school` | [Report](../school-management-certification.md) |
| Online courses: website, payments, learning, marking, certificates, instructors | Implemented | `lib/lms/`, `lib/education/` | `npm run test:online-courses` (passed 2026-12-25) | Live gateways and message delivery not tried. No recurring course subscriptions. Report: [online-courses-certification](../online-courses-certification.md) |
| Adaptive learning | Unverified | `lib/learning-engine/` | | |
| Property management: units, tenancies, applications, rent, repairs, portal | Implemented | `lib/properties/`, `docs/property-management.md` | `npm run test:property-management` (passed 2026-12-25), `npm run test:real-estate` | Live gateways, message delivery and file storage not tried. No owner payouts, e-signature, or property stock and vendors |
| Restaurant, kitchen, tables and food delivery | Implemented | `lib/restaurant/`, `lib/pos/restaurantService.ts` | `npm run test:restaurant` (passed 2026-12-23) | Split bills are recorded but not paid share by share. Report: [restaurant-certification](../restaurant-certification.md) |
| Fitness | Implemented | `server/services/fitnessService.ts`, `lib/fitness/`, `app/admin/[slug]/fitness-*`, `app/site/[slug]/fitness/` | `npm run test:fitness-business` | One website theme. Refunds are recorded, not sent to the gateway. See `docs/fitness-certification.md` |
| Events and ticketing | Implemented | `app/api/events/`, `lib/events/` | `tests/event-ticketing-workflows.test.ts` | Refunds are recorded, not sent to the gateway. No offline check-in. `EventTicket.requiresApproval` is stored but not used |
| Finance and legal | Implemented | `lib/finance/` | `npm run test:finance-legal` | |
| KRA eTIMS | Unverified | `lib/etims/` | | Needs live credentials to confirm |
| Healthcare and clinics | Implemented | `lib/healthcare/`, `app/admin/[slug]/health-*`, `app/site/[slug]/healthcare/` | `npm run test:healthcare` | No online payment of patient bills, telemedicine or insurance claims. Departments are a text field on staff. See `docs/healthcare-certification.md` |
| Travel and tours | Implemented | `lib/travel/`, `app/admin/[slug]/travel-*`, `app/site/[slug]/travel/` | `npm run test:travel-business` | Refunds are recorded, not sent to the gateway. No supplier or room allocation. See `docs/travel-certification.md` |
| Car dealerships | Implemented | `lib/automotive/`, `app/site/[slug]/automotive/`, `components/admin/automotive/` | `npm run test:automotive-business` | Deposits are recorded, not taken online. See `docs/automotive-certification.md` |
| Nonprofit | Unverified | `lib/nonprofit/` | | |

## Platform services

| Feature | Status | Location | Tests | Notes |
| --- | --- | --- | --- | --- |
| AI services and credits | Implemented | `lib/ai/` | | |
| Selly assistant | Implemented | `lib/ai/mascot/` | `npm run test:mascot` | |
| AI workforce | Unverified | `lib/ai/workforce/` | `npm run test:agents-ops` | |
| WhatsApp commerce | Implemented | `lib/whatsapp/` | `npm test` | Several WhatsApp agent and knowledge models look unused |
| Social publishing | Partial | `lib/social/` | `npm run test:social` | The queue has no deployed worker |
| Media library and transcoding | Implemented | `lib/media/` | `npm run test:media` | |
| Media business: publishing, paid items, memberships, website | Implemented | `lib/media/`, `app/site/[slug]/media/` | `npm run test:media-business` | Refunds are recorded, not sent to the gateway. Card payment has an API but no form |
| Media AI processing | Partial | `lib/media/queue/` | | Producer and consumer use different queue names |
| Device discovery | Partial | `app/api/devices/` | `npm run test:device-discovery` | |
| Hardware access control | Unverified | `lib/access/` | | Needs devices to confirm |
| Backups | Implemented | `lib/backup/`, `workers/backup-worker.ts` | | Restore not tested |

## Legacy or unused

| Item | State |
| --- | --- |
| `lib/paymentsv1/` | No importers |
| `lib/paymentsv2/` | Still imported; superseded by `lib/payments/` |
| `lib/orders/createOrder.ts` | One live caller |
| `lib/orders/processOrder.ts`, `lib/orders/updateOrderStatus.ts` | No live callers |
| `workers/reconcileOrders.ts` | Entirely commented out |
| `deploy/ecosystem.config.js` | Older process layout, not used by the release script |

## Planned

No planned feature was verified. Plans in older reports are not recorded here as commitments.
