# Architecture Decisions

**Never silently reverse a decision here.** To change one, add a new entry that supersedes it and mark the old one.

Entries 1 to 12 were reconstructed from code on 2026-12-22. Dates are when the implementing file first appears in git, so a decision may be older than its file. The discussions are not recorded: reasons marked *inferred* are the best reading of the code, not a record of what was said.

Template: Date, Decision, Reason, Alternatives, Affected modules, Migration.

## ADR-001: Shared database, tenant isolation in application code

- **Date**: not recorded
- **Decision**: All companies share one MongoDB database, separated by `companyId`.
- **Reason** *(inferred)*: Ghuba reads across tenants, and one database is simpler to run.
- **Alternatives**: A database per tenant.
- **Affects**: Every query; `lib/auth/tenantScope.ts`, `lib/hooks/withApiHandler.ts`.
- **Migration**: A missing filter is a data leak. Changing model means re-homing all data and redesigning Ghuba.

## ADR-002: Product and listing are separate

- **Date**: not recorded
- **Decision**: `Product` is the internal catalogue; `marketplaceListings` is what is sold.
- **Reason** *(inferred)*: Internal stock can exist without being public; one product can be listed differently.
- **Alternatives**: One model with a published flag.
- **Affects**: Orders, inventory, storefronts, Ghuba, sync.
- **Migration**: Stock is duplicated on both and must be updated together.

## ADR-003: One order creation service

- **Date**: 2026-08-25 (first commit of `lib/orders/centralizedCreateOrder.ts`)
- **Decision**: All channels create orders with `lib/orders/centralizedCreateOrder.ts`.
- **Reason**: One place for pricing, stock and idempotency.
- **Alternatives**: Per-channel creation, which remains in about a dozen routes.
- **Affects**: Checkout, POS, WhatsApp, sync.
- **Migration**: Move the remaining direct creators when touching them.

## ADR-004: One payment confirmation service

- **Date**: 2026-09-04 (first commit of `lib/payments/syncPayment.ts`)
- **Decision**: Payments complete through `lib/payments/syncPayment.ts` after provider verification.
- **Reason**: Order, booking and settlement must change together, once.
- **Alternatives**: Each gateway route updates orders itself, which remains in older routes.
- **Affects**: Webhooks, settlement, commission.
- **Migration**: Converge the routes listed in known issues, then remove `lib/paymentsv2/`.

## ADR-005: JWT sessions with cross-domain handover

- **Date**: 2026-08-31 (first commit of `lib/auth/handover.ts`)
- **Decision**: Stateless JWTs, with a short-lived token to start a session on another domain.
- **Reason**: Stores use their own domains, where a shared cookie is impossible.
- **Alternatives**: Database sessions.
- **Affects**: `lib/auth.ts`, `lib/auth/handover.ts`, desktop and mobile sign-in.
- **Migration**: Tokens cannot be revoked individually; revocation relies on database status checks.

## ADR-006: RBAC with templates plus overrides

- **Date**: 2026-12-02 (first commit of `lib/rbac/authorize.ts`)
- **Decision**: Permissions come from role templates with per-person grants and revocations, scoped to stores.
- **Reason** *(inferred)*: Businesses need to vary one person's access without new roles.
- **Alternatives**: Role checks only, still present as `allowedRoles`.
- **Affects**: `lib/rbac/`, admin layout, API wrapper.
- **Migration**: Add `requiredPermissions` to routes gradually.

## ADR-007: Route access is separate from RBAC

- **Date**: 2026-11-23 (first commit of `lib/route-access/`)
- **Decision**: Availability of a route or feature (`lib/route-access/`) is evaluated separately from a user's permission.
- **Reason**: Disabling or piloting a feature must not alter anyone's permissions.
- **Alternatives**: Feature flags inside RBAC.
- **Affects**: Layouts and the API wrapper.
- **Migration**: None. See [ROUTE_ACCESS_ARCHITECTURE](ROUTE_ACCESS_ARCHITECTURE.md).

## ADR-008: Desktop is offline-first, Ghuba mobile is online-first

- **Date**: 2026-10-30 (first commit of `lib/sync/syncCommandProcessor.ts`)
- **Decision**: Desktop syncs through a versioned change log and command protocol. Ghuba mobile does not work offline.
- **Reason**: Shops must sell without internet; marketplace stock and payment need live data.
- **Alternatives**: Last write wins on both.
- **Affects**: `lib/sync/`, `app/api/sync/`, `contracts/`.
- **Migration**: Deployed clients lag behind, so protocol changes must stay backward compatible.

## ADR-009: Themes are registered components with configuration on top

- **Date**: 2026-09-08 (first commit of `lib/website-builder/template-registry.ts`)
- **Decision**: Each storefront theme is code; the builder stores overrides in `Website.publishedConfig`.
- **Reason** *(inferred)*: Industry-specific designs with safe customization.
- **Alternatives**: Fully data-driven pages.
- **Affects**: `lib/website-builder/`, `components/site/`.
- **Migration**: Changes to a config shape must accept already published configurations.

## ADR-010: AI is advisory and metered

- **Date**: 2026-08-27 (first commit of `lib/ai/creditLedger.ts`)
- **Decision**: AI goes through one service, a router and a credit ledger, and never decides prices, stock or balances.
- **Reason**: Cost control and correctness.
- **Alternatives**: Direct provider calls.
- **Affects**: `lib/ai/`, WhatsApp, Selly.
- **Migration**: Route any new provider through `lib/ai/providers/`.

## ADR-011: Workers are separate PM2 processes

- **Date**: 2026-11-27 (first commit of `workers/core-workers.ts`)
- **Decision**: Queues and schedules run outside the web process, with light workers consolidated in `workers/core-workers.ts`.
- **Reason** *(inferred)*: Isolation from web traffic with limited server memory.
- **Alternatives**: One process per worker, the older layout in `deploy/ecosystem.config.js`.
- **Affects**: `workers/`, `ecosystem.config.js`, `deploy/deploy-release.sh`.
- **Migration**: Remove the older layout once confirmed unused.

## ADR-012: Builds do not fail on type errors

- **Date**: not recorded
- **Decision**: `next.config.js` ignores TypeScript and ESLint errors.
- **Reason** *(inferred)*: Existing errors, or the memory a full check needs, would block releases.
- **Alternatives**: Fail the build, or fail only on new errors.
- **Affects**: Every deployment.
- **Migration**: Baseline current errors, block new ones, then remove the setting.

## ADR-013: Architecture docs are maintained by git-based change detection

- **Date**: 2026-12-22
- **Decision**: `docs/architecture/` is the reference. `scripts/architecture/arch.js` compares git with the last verified commit, maps changes to documents and validates references. It supersedes `docs/ARCHITECTURE_MAP.md`.
- **Reason**: Agents should not rescan the repository, and unvalidated docs drift; the previous map had references to files that no longer exist.
- **Alternatives**: Generated documentation, which cannot explain intent; git hooks, which slow every commit.
- **Affects**: `AGENTS.md`, `docs/architecture/`, pull request checks.
- **Migration**: None.

## ADR-014: Booking conflicts are decided in the database

- **Date**: 2026-12-23
- **Decision**: Every booking write also writes one `ServiceDayGuard` row for that company and day, inside its transaction. Two simultaneous writes conflict, and one retries and sees the other.
- **Reason**: MongoDB transactions do not stop two requests that each read "free" and insert different documents. The previous lock was per start time and depended on Redis, so overlapping times and separate processes could both succeed.
- **Alternatives**: A Redis lock, which fails open when Redis is unavailable; a unique index on the slot, which cannot express overlaps or capacity above one.
- **Affects**: `lib/services/dayGuard.ts` and everything that writes bookings.
- **Migration**: None. The row id is the key, so no index has to be created first.

## ADR-015: Online bookings are reserved before they are paid

- **Date**: 2026-12-23
- **Decision**: Checkout reserves the slot, then starts the payment. The reservation lasts 30 minutes and is confirmed only by `syncAuthoritativePayment`.
- **Reason**: Charging first meant a customer could pay for a slot someone else had taken, and starting a payment was treated as having paid.
- **Alternatives**: Confirm on payment without a hold, which moves the conflict to after the charge.
- **Affects**: `app/api/shop/serviceOrders/route.ts`, `lib/services/bookingPayment.ts`, `workers/cron-worker.ts`.
- **Migration**: Older bookings have no `holdExpiresAt` and keep blocking until someone changes them.

## ADR-016: Staff reach admin pages through their permissions

- **Date**: 2026-12-23
- **Decision**: For staff, the route access engine accepts an admin page when their role holds that page's permission. Its built-in role list (ADMIN, SUPER_ADMIN, MANAGER) applies only when they do not.
- **Reason**: Every admin page carried that list, so no staff role could open any of them. This refines ADR-007: availability stays separate, and permissions decide who.
- **Alternatives**: Listing staff roles per page, which would duplicate `lib/rbac/`.
- **Affects**: `lib/route-access/evaluator.ts`, all `/admin/[slug]` pages. APIs are unchanged.
- **Migration**: A new admin page needs an entry in `lib/rbac/routePolicies.ts` before staff can open it.

## ADR-017: Services on a store's own website need no marketplace plan

- **Date**: 2026-12-23
- **Decision**: A `SERVICE` listing with `showOnGhuba: false` skips the marketplace plan and listing limit. Both apply when it is moved to Ghuba. Products are unchanged.
- **Reason**: Each service carries its own price and is sold on the store's own site, so it is not a marketplace listing.
- **Alternatives**: A separate limit for website services, which would bill for something that costs the marketplace nothing.
- **Affects**: `lib/marketplace/websiteOnly.ts`, the listing write routes, Ghuba feeds and the route inventory.
- **Migration**: Sync the route access registry where policies are stored in the database, or the old gate still applies.

## ADR-018: Signed-off articles change only through someone who can publish

- **Date**: 2026-12-23
- **Decision**: Editing an approved, scheduled, live or archived article without the matching right stores a proposed revision and tells the reviewers. The article stays as it was. Autosave follows the same rule for everyone.
- **Reason**: Autosave wrote to live articles every few seconds, and a contributor could rewrite approved text without review.
- **Alternatives**: Unpublishing on edit, which takes the page away from readers. A separate draft copy per article, which needs a new model when `BlogRevision` already holds one.
- **Affects**: `lib/blog/lifecycle.ts`, `lib/blog/contentService.ts`, the article editor.
- **Migration**: None. A proposal covers title, text and summary; other fields are changed by an editor.

## ADR-019: Staff reach an admin API only when it is listed

- **Date**: 2026-12-23
- **Decision**: The route access engine lets staff call an `/api/admin` route when `STAFF_API_POLICIES` in `lib/rbac/routePolicies.ts` lists it and their role holds the permission given there. Extends ADR-016, which covered pages only.
- **Reason**: Every admin API carried the ADMIN, SUPER_ADMIN and MANAGER list, so writers and editors could open the Blogs page but every save was refused.
- **Alternatives**: Opening every admin API at once, without checking each handler against staff permissions.
- **Affects**: `lib/route-access/evaluator.ts`. Listed now: article, writer, newsletter and enquiry APIs.
- **Migration**: Before listing a route, make its handler check permission and company itself.

## ADR-020: Routes declare the records they accept, and staff access follows the route pattern

- **Date**: 2026-12-23
- **Decision**: `withApiHandler` takes `companyRecords`, which maps request fields to models and answers 404 when an id is not the authorized company's. `STAFF_API_POLICIES` holds exact route patterns instead of regular expressions. Extends ADR-019.
- **Reason**: Authorizing the company says nothing about the ids in a request, and each handler checked them differently. A regular expression could open a new sibling route by accident.
- **Alternatives**: A check written by hand in every handler, which is easy to leave out and hard to test.
- **Affects**: `lib/hooks/withApiHandler.ts`, `lib/auth/tenantRecords.ts`, `lib/rbac/routePolicies.ts`, `lib/route-access/evaluator.ts`. The check skips SUPER_ADMIN, who works across companies.
- **Migration**: Declare `requiredPermissions` and `companyRecords` on a route before listing it, then add it to `tests/staff-admin-api-access.test.ts`.

## ADR-021: A restaurant order's stage is derived, not stored

- **Date**: 2026-12-23
- **Decision**: One lifecycle (`lib/restaurant/orderLifecycle.ts`) moves restaurant orders and reads their stage from the existing `status`, `storeConfirmationStatus` and `kitchenStatus`. General order APIs and desktop sync send their status changes through it. Other verticals are unchanged.
- **Reason**: The kitchen, admin, delivery and payment code each wrote different fields, so an order could be paid and never cooked, or delivered and still pending. A new status enum would have broken the desktop app and every shared order screen.
- **Alternatives**: Adding PREPARING and similar to `OrderStatus`; a separate restaurant order model.
- **Affects**: `/api/pos/kds`, `/api/pos/restaurant/orders`, `/api/admin/customer-orders`, `/api/admin/orders/[id]`, `lib/payments/syncPayment.ts`, `lib/delivery-lifecycle.ts`, `lib/sync/syncCommandProcessor.ts`.
- **Migration**: None. Existing orders get a stage from the fields they have. Never write a restaurant order's status directly.

## ADR-022: Made-to-order items are marked on the item

- **Date**: 2026-12-23
- **Decision**: `trackStock: false` turns off quantity checks, deductions and restores for that product and its listings.
- **Reason**: A dish was saved with quantity 1, so it went off the menu after one sale. A restaurant also sells counted items, such as bottled drinks, so the choice belongs to the item, not the business type.
- **Alternatives**: Skipping stock for every restaurant; storing a very large quantity.
- **Affects**: `lib/pricing/index.ts`, `lib/orders/centralizedCreateOrder.ts`, `lib/marketplace/publicationService.ts`, `lib/inventory/inventory-service.ts`, the menu screen.
- **Migration**: Older dishes keep counting until changed. `scripts/set-dishes-made-to-order.ts` lists them, and changes them with `--apply`.

## ADR-023: Staff can only pass on rights they hold

- **Date**: 2026-12-23
- **Decision**: Creating or editing a role, inviting, adding or editing staff is refused when it would give a permission or store access the person making the change does not have. The comparison uses the resulting rights, because job title and POS role also grant some when no role is assigned. Staff cannot change their own access, pay or employment, or decide their own leave. Email and PIN changes need at least the target's rights, since either lets you sign in as them.
- **Reason**: Opening the staff, role and payroll APIs to staff would otherwise let `staff.edit` or `roles.manage` lead to every other permission.
- **Alternatives**: Keeping these APIs for owners and admins, which leaves the Staff pages unusable for the roles meant to run them.
- **Affects**: `lib/rbac/delegation.ts` and the staff, role, invitation, login code, salary and leave APIs. Company admins hold every permission, so only the owner's own account is newly out of their reach.
- **Migration**: None. A new API that changes someone's rights or sign-in must call the same helpers.

## ADR-024: Only a super admin approves a store's platform subscription

- **Date**: 2026-12-23
- **Decision**: Approving, rejecting, reactivating, extending or re-pricing a subscription on a platform plan needs SUPER_ADMIN. A store may still pause or cancel its own, and its admin runs subscriptions its customers hold on the store's own plans. A plan is a platform plan when it belongs to the platform company or carries a platform plan name; a subscription without a plan counts as one.
- **Reason**: `SubscriptionCompany` holds both store activation and a software store's customers, so matching `companyId` alone cannot tell them apart.
- **Alternatives**: Closing the routes to every store admin, which would stop software stores from serving their customers.
- **Affects**: `lib/subscriptions/approval.ts`, the subscription approval, action, create and update APIs, till review and the self-service plan switch.
- **Migration**: None. An M-Pesa callback activates a subscription only after `settleMpesaPayment` has confirmed it with Safaricom.

## ADR-025: M-Pesa payments are settled on Safaricom's answer, not the callback

- **Date**: 2026-12-23
- **Decision**: Each prompt is recorded in `MpesaPrompt` with its ids, amount and shortcode. A callback triggers a status query, and the payment is settled once from the record and that answer. Nothing in the callback decides which payment, how much or whether it was paid. The receipt number is kept for reference.
- **Reason**: Safaricom does not sign its callbacks. Its status query gives the result but no amount, so the amount has to come from our own record.
- **Alternatives**: A shared secret in the callback address, which leaks into logs and cannot be set for stores that registered their own address.
- **Affects**: Orders, event tickets, AI and email credits, listing capacity, donations, school fees, paid content, register prompts and subscriptions.
- **Migration**: Run `npx prisma db push` once for the `MpesaPrompt` indexes. Prompts sent before the release have no record and need confirming by hand.

## ADR-026: Customers are not staff of the store they are linked to

- **Date**: 2026-12-23
- **Decision**: An account with a customer, student or patient role gets no default permissions, and routes that act for a store refuse it, unless it has a staff profile or role there. `resolveAuthorizationContext` marks it as `isCustomer`. Order tracking by number shows progress only; contact details, the address and the handover code are shown to the buyer.
- **Reason**: `User.companyId` links customers to a store as well as staff, so it cannot stand for working there. A tracking number is on the parcel and known to the rider.
- **Alternatives**: Clearing `companyId` on customer accounts, which customer lists and portals rely on.
- **Affects**: `lib/rbac/authorize.ts`, `lib/hooks/withApiHandler.ts` (`requireTenant`), `lib/rbac/requireStaffOf.ts`, `lib/orders/orderViewer.ts`, and the device, attendance, loyalty, sync, media and tracking APIs.
- **Migration**: Clients that search orders by phone or email must send the person's sign-in. Device and attendance calls need a sign-in.

## ADR-027: Device sync follows the permissions of each kind of record

- **Date**: 2026-12-23
- **Decision**: `lib/sync/entityAccess.ts` holds one rule per collection and operation for who may download and who may upload it. A kind without a rule is refused. Accounts, roles, payroll, payments, ledgers and credentials are changed on the web only, for everyone. Downloads leave out credentials and sign-in codes, and pay unless the person holds a payroll permission.
- **Reason**: Sync reaches most of the database, so a single permission for the whole route cannot fit it.
- **Alternatives**: Limiting sync to owners, which would stop registers, clinics and schools from working offline.
- **Affects**: `/api/sync/*`, `/api/pos/sync` and the desktop app. A refused upload returns `FAILED` with a reason and is recorded once as a `NOT_PERMITTED` conflict.
- **Migration**: Adding a collection to `verticalSnapshotService.ts` needs a rule; `test:open-routes` checks this. The desktop app should hide editing for collections that are web only.

## ADR-028: A ticket order changes state in one place, as a whole

- **Date**: 2026-12-23
- **Decision**: Event tickets keep their own `EventTicketPurchase` record, one per ticket type, joined by `checkoutReference`. Only `lib/events/paymentReconciliation.ts` marks them paid, cancelled or refunded, and always the whole checkout. Orders released for non-payment may take their seats back when the money arrives late; orders cancelled by staff may not. Money that cannot be matched to seats sets `needsAttention` and alerts the store. A confirmation signed with a store's own gateway secret settles only that store's orders.
- **Reason**: Payments arriving after the 30 minute hold were accepted and ignored, so customers paid and got nothing.
- **Alternatives**: Creating a `CustomerOrder` for each checkout. Its pricing and stock work on listings, and a paid order would start delivery and commission rules that do not apply to tickets.
- **Affects**: The payment webhooks, the M-Pesa callback, the cron worker, event checkout and the event order API.
- **Migration**: `npx prisma db push`. Purchases cancelled before this change have no `statusReason` and are treated as cancelled by staff.

## ADR-029: Work at an event is a Task

- **Date**: 2026-12-23
- **Decision**: Staff duties and reported problems at an event are `Task` records with an `eventId` and a `kind` (ASSIGNMENT or ISSUE), announced through `NotificationService`. `services.manage` assigns and decides; `services.view` sees its own work, updates it and reports problems. Undoing a check-in or voiding a ticket needs `services.manage`.
- **Reason**: The store already has a task board and one notification system. A separate event staffing system would split both.
- **Alternatives**: A new assignment model with event roles.
- **Affects**: `lib/events/eventStaff.ts`, `lib/events/checkIn.ts`, the event and check-in screens.
- **Migration**: None. An assignment tells people what to do; it does not limit which events staff with `services.view` can open.

## ADR-030: Ticket money collected by the platform is the store's, less 5%

- **Date**: 2026-12-23
- **Decision**: When the platform's gateway account receives a ticket payment, the store's withdrawable balance is credited in the same transaction that issues the tickets, less `DEFAULT_GHUBA_COMMISSION_RATE`. Only an amount the gateway confirmed is credited; an order marked paid by staff is not. A confirmation signed with a store's own gateway account cannot settle a platform-collected order. A gateway refund takes the store's share back and returns the commission on it. A refund staff only record does not touch the balance, since the store pays the customer.
- **Reason**: The money was collected and never reached the store. The balance can be withdrawn, so nothing a store does by itself may raise it.
- **Alternatives**: No commission, or a separate rate per store.
- **Affects**: `lib/events/ticketSettlement.ts`, `lib/events/paymentReconciliation.ts`, the store and platform withdrawal screens.
- **Migration**: None. Ticket orders from before `collectedBy` existed are not credited. Money in another currency than the balance is recorded as a `PaymentException` for the platform to settle.

## ADR-031: A property viewing is requested, then confirmed

- **Date**: 2026-12-24
- **Decision**: Inquiries, viewings and offers stay on `Inquiry`, `Showing` and `OfferContract`, with their history in `activity`. On Real Estate and Property Management websites a visitor's viewing starts as `Requested`; staff confirm it to `Scheduled`. An offer on a rental is the rental application. Accepting an offer holds the property, closing it marks it sold or rented. Agents added on the Agents page get the `real_estate_agent` permissions and the OWN_RECORDS scope.
- **Reason**: Visitors were told a viewing was confirmed before anyone had seen it, nobody was notified, and a sold property stayed open to inquiries.
- **Alternatives**: A separate rental application model. It would need private storage for identity documents, which does not exist yet.
- **Affects**: `lib/properties/`, the inquiry, viewing and offer APIs. Other verticals that use those APIs still book directly, and their listings do not follow offers.
- **Migration**: `npx prisma generate`. New fields are optional. Agents created earlier keep their sales permissions until their job title is set to "Real Estate Agent" or they are given a role.

## ADR-032: Clinical work has a permission per job

- **Date**: 2026-12-24
- **Decision**: `healthcare.manage` still covers all clinical work. Three narrower permissions open one job each: `healthcare.triage` records and reads vitals, `healthcare.lab` processes and verifies lab orders, `healthcare.pharmacy` reads prescriptions and dispenses. `healthcare.view` is the front desk: queue, appointments and patient details, no clinical record.
- **Reason**: Nurses, lab technicians and pharmacists held only `healthcare.view`, so every screen their role opened on refused them. Giving them `healthcare.manage` would have opened every patient's notes.
- **Alternatives**: Checking job titles in the routes, which would put permissions outside `lib/rbac/`.
- **Affects**: `lib/rbac/`, the clinic pages and `/api/admin` clinic routes. Notes sent by someone who may only triage are refused, not dropped.
- **Migration**: Give existing nurse, lab and pharmacy staff the new role templates. Desktop sync still asks for `healthcare.manage` for clinical records.

## ADR-033: A clinic's patient is registered there or has an appointment there

- **Date**: 2026-12-24
- **Decision**: `clinicPatientWhere` in `lib/healthcare/patients.ts` is the ownership rule for patients. A booking joins an account only when its owner is signed in, or when the account already belongs to that clinic as a customer. Any other email gets a new file holding just what was typed, with a placeholder sign-in address (`@guest.invalid`). The person finds those visits later by signing in with the same, verified email.
- **Reason**: Matching on `user.companyId` hid patients who already had an account elsewhere, and linking by a typed email let anyone attach a visit to another person's account.
- **Alternatives**: A patient record per clinic, separate from the account. Cleaner, but it means moving every clinical relation.
- **Affects**: Booking, all clinical routes, `lib/auth/tenantRecords.ts`.
- **Migration**: None. Do not send to `@guest.invalid` addresses; use the contact details on the appointment or patient.

## ADR-034: Content is sold through one record, and the platform passes the money on

- **Date**: 2026-12-24
- **Decision**: `ContentAccess` stays the record of a content payment and of the access it buys. Only `settlePurchase` in `lib/media/purchases.ts` completes one, after a gateway has confirmed. `collectedBy` says whose gateway account took the money; `PLATFORM` sales are credited to the store's balance less the same commission as tickets, in the transaction that opens the content. A video, gallery or library item has its own price, or takes the price of the album or article it is sold through. Memberships do not renew by themselves: paying early adds to the time left.
- **Reason**: Video had no price field, so pay-per-view could not be sold. Stores without their own gateway could not take M-Pesa for content at all, and money the platform collected would have had no way to reach them. One card reference could activate any number of memberships.
- **Alternatives**: `CustomerOrder` through `createOrder`. It would add stock, delivery and order screens to something that has none, and existing access records would need moving.
- **Affects**: `lib/media/`, `/api/content/*`, `/api/site/[slug]/media/*`, `lib/events/ticketSettlement.ts` (shared credit), `mpesaCallbackHandler.ts`. Goods sold by a media store still go through `createOrder`.
- **Migration**: `npx prisma db push`. Earlier content payments have no `collectedBy` and are not credited. Refunds go through `lib/media/refunds.ts`: staff record money they returned, and a Paystack refund notice takes the credit back.

## ADR-035: A travel booking keeps its own payments

- **Date**: 2026-12-24
- **Decision**: Travel stays on the shared `Booking` model. Each payment attempt and refund is an entry in `Booking.payments`, and `paymentRefs` finds the booking from a gateway's notice. Only `settleTravelPayment` in `lib/travel/payments.ts` marks an online payment received. Stages such as "waiting for payment" and "refund to settle" are worked out from the record, so no booking status was added. An unpaid online booking holds its seats for 30 minutes.
- **Reason**: `BookingStatus` is shared with fitness and property. One reference field could not hold a deposit, a retry and a balance, and M-Pesa answers had nothing to match, so a customer could pay and stay unpaid. Abandoned payments kept their seats for good.
- **Alternatives**: `CustomerOrder` through `createOrder`. It would add stock and delivery to trips and split a booking over two records. A payment table for bookings would be cleaner if other verticals need the same.
- **Affects**: `lib/travel/`, the travel routes, the Paystack webhook, `mpesaCallbackHandler.ts`, the cron worker, `lib/events/ticketSettlement.ts` (shared credit).
- **Migration**: `npx prisma db push`. Earlier bookings settle by `paymentReference` or `bookingRef`. Money collected by the platform for earlier trips was never credited and is not credited now.

## ADR-036: A vehicle sale is a deal, not an order

- **Date**: 2026-12-24
- **Decision**: A dealership's reservations, offers and sales are `OfferContract` records. Only `lib/automotive/deals.ts` changes their status, and it changes the vehicle in the same transaction. A visitor's reservation is a request: the vehicle is held when staff accept it or record money for it. Staff record payments in `OfferContract.payments`; nothing is charged online. Enquiries and test drives use the lead rules property businesses use, chosen by `leadKind`.
- **Reason**: The website locked a vehicle for anyone who filled in a form and claimed a payment that was never taken. Status was written by four screens in different ways, so a sold vehicle could be on sale elsewhere. Orders bring a cart, delivery and stock counts that a vehicle does not have.
- **Alternatives**: `CustomerOrder` through `createOrder`, for the reasons above. A separate reservation model, which would split one sale over two records. Online deposits, left for later: they need the gateway settlement travel and media have.
- **Affects**: `lib/automotive/`, `lib/properties/leads.ts`, the offers, showings and inquiries APIs, `post-market-list`, `my-market-place`, Ghuba listing queries, the dashboard.
- **Migration**: Optional fields only. Vehicles saved by older screens are read by `getVehicleStage`. Earlier deals count their typed deposit as paid until a payment is recorded.

## ADR-037: A gym membership keeps its own payments, and gyms have two narrow permissions

- **Date**: 2026-12-24
- **Decision**: `FitnessMembership` and gym `Booking` records hold their payment attempts, refunds and history, the way travel bookings do (ADR-035). Only `settleFitnessPayment` in `lib/fitness/payments.ts` marks an online payment received. A plan sold through an order keeps its money on the order, and its membership has no price. An unpaid online place is held for 30 minutes. A person is a gym's member when they are registered there, or hold a membership, booking or check-in there. `fitness.desk` opens reception's work and `fitness.coach` a trainer's; `services.manage` still covers both.
- **Reason**: The website sold plans through the shop checkout, which refused anything without a product, so nobody could join online, and a gateway's answer had nothing to match. `Consumer.userId` is unique, so a person could not belong to two gyms. Trainers had no permission that fitted, and giving them `services.manage` would open plans and prices.
- **Alternatives**: `CustomerOrder` through `createOrder`, which adds a cart, stock and delivery to a membership and splits renewals over many orders. One `Consumer` for each gym, which needs a change to a unique index that other verticals rely on. Permissions for each gym screen, which would be many for two jobs.
- **Affects**: `lib/fitness/`, `server/services/fitnessService.ts`, the gym routes, the Paystack webhook, `mpesaCallbackHandler.ts`, the cron worker, `lib/rbac/`.
- **Migration**: `npx prisma db push`. New fields are optional. Earlier memberships have no payment record. People who work at a gym need one of the three gym roles; trainers added on the Trainers page have theirs already.

## ADR-038: Staff booking settings live on the staff profile, and automatic assignment is opt-in

- **Date**: 2026-12-24
- **Decision**: `takesBookings`, `publicBio` and `publicPhoto` are kept in `StaffProfile.permissions` beside `qualifiedServiceIds`. Someone with `takesBookings: false` is neither offered nor counted as capacity. With `autoAssignStaff` in the booking rules, a booking without a chosen person goes to the free person with the least booked that day, inside the booking's own transaction. It is off unless the business turns it on.
- **Reason**: Every active employee was offered to customers, cashiers included. Without assignment, nobody but the administrator hears about a new booking. Turning it on for everyone would change how existing businesses share out work.
- **Alternatives**: New columns, which need a schema change and a desktop migration for three small settings.
- **Affects**: `lib/services/availabilityEngine.ts`, `serviceLifecycle.ts`, `bookingPolicies.ts`, Staff Schedules, booking settings.
- **Migration**: None. Unset means the person takes bookings.

## ADR-039: A shipment is a delivery with an order for its money, and is not priced on a guess

- **Date**: 2026-12-25
- **Decision**: A logistics booking stays a `Delivery` with one `CustomerOrder` and one `Invoice`. Only `lib/logistics/shipments.ts` creates and changes it, and status moves go through `delivery-lifecycle.ts`. It does not use `createOrder`. Prices come from the business's rates with positions the server signed, or from a zone price. Otherwise the booking is a request and the team sends a price. Messages, updates to the customer and services and rates are JSON on existing records.
- **Reason**: The price used a distance worked out from the letters of the two addresses. `createOrder` prices and counts listed products, and a shipment has none. The order is kept because gateways, settlement and refunds work on it.
- **Alternatives**: A shipment model, which would repeat drivers, vehicles, stops, proof and tracking, and need its own desktop sync. Refusing bookings without a position, which would turn away customers whose address is not on the map.
- **Affects**: `lib/logistics/`, `lib/logistics-pricing.ts`, `lib/delivery-lifecycle.ts`, `lib/payments/syncPayment.ts`, the cron worker, the logistics website, the admin delivery routes.
- **Migration**: `npx prisma db push`. New fields are optional. A business that has not saved its rates is charged for by the earlier fixed amounts until it does; the settings page says so. Shipments booked earlier have no PIN until a manager sends one.

## ADR-040: A tenancy is one thing, and rent settles by itself

- **Date**: 2026-12-25
- **Decision**: Leases, occupants and a unit's availability change together in `lib/properties/tenancies.ts`, and the website listing follows (`units.ts`). Rent invoices and short stays keep their own payments (`HostelFee.payments`, `Booking.payments`) and are settled by `lib/properties/payments.ts` from the gateway's notice, with the business's own gateway account when it has one. Money the platform collects is credited less the same commission as tickets (ADR-030). An accepted rental application becomes a tenancy on its `OfferContract`, with files as private media. This supersedes the last part of ADR-031: applications now take documents.
- **Reason**: A lease did not put anyone in the unit, ending one did not empty it, two leases could hold one unit, and a published unit never reached the website. A payment counted only if the payer's browser came back to report it, and went to the platform's account with no credit to the business.
- **Alternatives**: `syncAuthoritativePayment`, which works on orders, and an invoice is not one. A separate application model, which would repeat the offer screens.
- **Affects**: `lib/properties/`, `/api/admin/property`, `/api/admin/offers`, `/api/site/[slug]/me`, the M-Pesa and Paystack callbacks, the cron worker, the Property Management website and admin pages.
- **Migration**: `npx prisma db push` for new optional fields and indexes. A unit's availability corrects itself the next time its lease or occupant changes. Units published before this must be published again to appear.

## ADR-041: Rents and results need a manager or finance permission

- **Date**: 2026-12-25
- **Decision**: `property.view` opens properties, leads and assigned repairs. Leases, invoices, deposits, expenses, landlords, reports and the money on the dashboard need `property.manage` or `finance.view`; recording money needs `property.manage` or `finance.transactions`. Staff with `property.view` update the repairs assigned to them. No new permission or role.
- **Reason**: Every agent could read all rents and landlords' payout accounts, while the staff who do repairs could not update them.
- **Alternatives**: New permissions per job as in ADR-032. The existing ones already separate these jobs.
- **Affects**: `lib/rbac/routePolicies.ts`, `/api/admin/property`, the property pages.
- **Migration**: Give `finance.view` to staff who need the figures but do not manage properties.

## ADR-042: Learners study on the academy's website, and access follows the course

- **Date**: 2026-12-25
- **Decision**: The company of every online-course request is the course's own. Staff rights count only in that company. Learners use the player and account on the academy's website; the admin keeps the same player for its own people. Instructors of an academy cannot publish, price or delete. Quizzes and assignments of academies have their own screen and API, on the same models as schools.
- **Reason**: Routes trusted the caller's role from any business, and the player sat in the admin, which refuses customers. The shared assignments screen posted to addresses that do not exist.
- **Alternatives**: Letting learners into the admin, which would undo ADR-016's rule for customers. Separate course models, which would give two sources of truth.
- **Affects**: `lib/lms/`, `/api/lms`, `/api/admin/course*`, `app/site/[slug]/courses`, the three course themes. Schools are recognised by education model and keep their pages and rights.
- **Migration**: `npx prisma db push` for the optional field `Course.publicInfo`.

## ADR-043: A school record is reached through the pupil, and marks are shown when released

- **Date**: 2026-12-25
- **Decision**: Every request about a pupil passes `authorizeStudent`: the pupil, their own parent, or staff who reach them. Class teachers reach the classes, levels and subjects assigned to them; owners, administrators and head teachers reach the whole school. Families see a mark once its term or exam is published, and homework marks at once. Fees need `finance.view` or `finance.transactions`; `school.manage` no longer opens them.
- **Reason**: Routes under `/api/student`, `/api/parent` and `/api/teacher` trusted the id they were sent, drafts of marks reached parents, and every teacher could read the school's finances.
- **Alternatives**: New permissions for each class, which cannot say who teaches whom. The assignment records already do.
- **Affects**: `lib/school/`, `lib/rbac/routePolicies.ts`, the school APIs and the teacher, parent and student pages. Online academies keep ADR-042.
- **Migration**: Assign teachers to their classes and subjects; one without any sees no pupils. Give `finance.view` to staff who need fees.

## ADR-044: An application for a place is an enquiry

- **Date**: 2026-12-25
- **Decision**: A school's website application is an `Inquiry` with kind ADMISSION. The child's details are on its first activity entry. The office enrols from it, which makes or finds the parent account and closes the application in the same transaction.
- **Reason**: The website promised online applications but sent families to a general contact form. `Inquiry` already has the team's screen, replies, notes and assignment.
- **Alternatives**: An application model, which would repeat those screens and need its own desktop sync.
- **Affects**: `/api/admin/inquiries`, `/api/admin/students`, `lib/school/admissions.ts`, the school contact page. Only companies with the SCHOOL model accept applications.
- **Migration**: None.
