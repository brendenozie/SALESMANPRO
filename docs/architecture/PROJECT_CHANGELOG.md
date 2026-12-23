# Architectural Change Ledger

Changes that alter how the system fits together, newest first. Not a release changelog: skip styling, copy and contained fixes. `npm run arch:status` finds candidates.

Format: **Change** → architectural impact. Affected docs.

## 2026-12-23

- **Restaurant orders have one lifecycle** → `lib/restaurant/orderLifecycle.ts`. The storefront, kitchen display, POS, riders, payment confirmation, delivery screens, general order APIs and desktop sync all go through it. Staff work from `/api/pos/restaurant/orders`. New optional fields: `Company.restaurantOrderPolicies`, `CustomerOrder.customerUpdates` and `customerUpdateDueAt`. BUSINESS_LOGIC, DATABASE, AUTH, ADR-021. `npm run test:restaurant`.
- **The restaurant register uses server pricing** → `dishPrice` in `lib/restaurant/dishOptions.ts` replaces a fixed 16% tax. Registers no longer list other stores' items. Order and delivery writes retry through `lib/retryOnConflict.ts`. Report: `docs/restaurant-certification.md`.
- **Items can be made to order** → `trackStock: false` on Product and marketplaceListings means quantity is not counted. Unset keeps today's behaviour. DATABASE, ADR-022.
- **Public checkout separates staff from customers** → `/api/shop/orders` drops till, table and kitchen fields unless the caller is staff of that store, refuses counter payments for another store, and never stores card details. AUTH.
- **Dispatch keeps the order's tracking number** → `/api/admin/deliveries` no longer replaces it. Tracking also finds an order by the rider's reference.
- **Staff can use fitness, library, hostel, property and school** → their admin APIs now declare permissions, check record ids with `companyRecords`, and are listed in `STAFF_API_POLICIES`. New: `lib/auth/tenantRecords.ts`, `npm run test:staff-api`. AUTH, ADR-020.
- **Staff can call the admin APIs their role opens** → `STAFF_API_POLICIES` in `lib/rbac/routePolicies.ts`; article, writer, newsletter and enquiry APIs are listed. AUTH, ADR-019.
- **JSON bodies are peeked, not cloned** → `withApiHandler` reads `companyId` through `peekJsonBody`. On Node 22 the old clone could make a valid save fail as "Malformed JSON", in any module. DEVELOPMENT_STANDARDS.
- **Articles have one save path and one visibility rule** → `lib/blog/lifecycle.ts` (`saveArticle`) and `publicBlogWhere`. Rights now come from `lib/rbac/` through `lib/blog/access.ts` instead of the account role, so staff roles decide who publishes. New field `CompanySettings.blogCommentPolicy`: comments from people who are not signed in wait for approval unless the store changes it. BUSINESS_LOGIC, DATABASE, ADR-018.
- **Filters find records whose optional field was never set** → about 130 filters across companies, orders, media, benefits, staff, support, school, fitness and AI used `null` alone and skipped them. New helper: `lib/isUnset.ts`. Scheduled jobs that found nothing before now do work: fitness auto-renewal, daily AI briefings, overdue-order alerts, support escalation. DATABASE (null filters).
- **Published articles reach the storefront** → the public filter skipped every article without an expiry date, which was all of them. DATABASE (null filters).
- **Website messages go to the right store** → `/api/conversations/send-to-admin` delivers to that company's owner instead of the first admin in the database, and notifies them. `POST /api/admin/inquiries` notifies too.
- **Writers API is company-scoped** → `/api/admin/writers` needs `staff.*` permissions to change, accepts only writer roles, and returns named fields. Figures are counted from articles. `Writer.totalArticles` and its siblings are no longer read.
- **Editorial accounts keep editorial rights** → the legacy fallback in `lib/rbac/roleTemplates.ts` checks them before the default POS role, which had made writers cashiers. AUTH.

- **Service bookings share one engine** → the calendar, checkout, front desk, WhatsApp, desktop sync and job cards all go through `lib/services/serviceLifecycle.ts`. New: `ServiceDayGuard`, booking fields for holds, amounts, messages, customer updates and reviews, `/api/services/quote` and `/api/site/[slug]/me/bookings`. Service APIs now require `services.*` permissions. The cron worker releases unpaid holds and retries customer updates. Run `npx prisma db push` for the new indexes. BUSINESS_LOGIC, DATABASE, ROUTES, ADR-014, ADR-015.
- **Staff can open the admin pages their role allows** → the route access engine's role list no longer overrides `lib/rbac/routePolicies.ts` for staff on admin pages. A page with no policy there stays closed to staff. AUTH, ADR-016.
- **Website-only services need no marketplace plan** → `lib/marketplace/websiteOnly.ts` decides which listings are exempt and keeps them out of Ghuba queries. The plan gate for `/api/admin/post-market-list` and `/api/admin/my-market-place/[id]` moved from the route inventory into the handlers. BUSINESS_LOGIC, ADR-017.
- **Service checkout is open to guests** → `/site/[slug]/service-provider/checkout` and `/site/[slug]/bookings/checkout` are `PUBLIC` in the route inventory. Other checkouts still need sign-in. AUTH.
- **Builder sections match their own id first** → `createThemeSectionAdapter.tsx` prefers an exact or more specific key, so a section such as `services-pricing` no longer renders as `services`.
- **Paystack returns use the central payment service** → `/api/payments/verify` and `/api/webhooks/paystack/order` call `syncAuthoritativePayment` and refuse underpayments, so they also confirm bookings and credit stores.

- **Partial refunds no longer count as full** → a partly refunded order stays `COMPLETED`, keeps the customer's access and pays out a reduced amount. `REFUNDED` now means the whole payment was returned, and a repeated confirmation of the refunded charge no longer reopens the order. BUSINESS_LOGIC.
- **Five unused Paystack verify routes removed** (`/api/payments/{paystack,stripe,paypal,mpesa,ghuba}`) → they could not record a successful payment. Those addresses now reach `/api/payments/[gateway]`, which requires sign-in. `/api/payments/verify` is the route in use.
- **POS records direct till payments** → order routes accept `posMpesa` and settle it without a second prompt. A payment reference can pay only one order. Counter cash no longer adds to a store's withdrawable balance. Cash, split and service POS sales, which the order routes were refusing, work again. BUSINESS_LOGIC.

## 2026-12-22

- **Architecture reference established** (`AGENTS.md`, `docs/architecture/`, `scripts/architecture/arch.js`) → agents work from verified docs plus a git diff instead of rescanning. Replaces `docs/ARCHITECTURE_MAP.md` as the reference. No application code changed. All docs.
- **Two payment bypasses closed** → the legacy Paystack webhook address now forwards to the signed handler, so those payments also reach settlement. Ghuba escrow release requires a confirmed payment and is no longer open to store admins. The tracking API reports unpaid orders as `NOT_FUNDED` instead of `HELD`; mobile clients must handle that value. BUSINESS_LOGIC.
- **Seller payouts require received money** → request and approval both check `lib/orders/payoutEligibility.ts`; refusals return 409. The coordination API adds a `payout` field to each order. BUSINESS_LOGIC.
- **Order payouts and withdrawals share one balance** → approving an order payout now debits the store's balance in the same transaction, and is refused with 409 when the money was already withdrawn or reserved. Order payout ledger entries are now negative, like withdrawals. BUSINESS_LOGIC.
- **Refunds reduce store balances** → `syncAuthoritativePayment` deducts refunds in the same transaction, once per refund, and a balance can now be negative. Each partial refund keeps its own payment record. A withdrawal cannot be approved while the store owes money. BUSINESS_LOGIC.

Earlier changes are in git history and were not reconstructed.
