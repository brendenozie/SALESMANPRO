# Architectural Change Ledger

Changes that alter how the system fits together, newest first. Not a release changelog: skip styling, copy and contained fixes. `npm run arch:status` finds candidates.

Format: **Change** → architectural impact. Affected docs.

## 2026-12-23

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
