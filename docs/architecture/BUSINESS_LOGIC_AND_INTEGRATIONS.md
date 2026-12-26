# Business Logic and Integrations

For each domain: the file to use, and the rules it holds. Status is in [FEATURE_IMPLEMENTATION_STATUS](FEATURE_IMPLEMENTATION_STATUS.md).

## 1. Orders and checkout

```mermaid
flowchart LR
  S[Storefront] & P[POS] & WA[WhatsApp] & O[Offline sync] --> CO[createOrder]
  CO --> PR[calculateOrderPricing] --> TX[Transaction: order, items, stock, log]
  TX --> PP[processOrderPayment] --> G[Provider]
  G -->|webhook or verification| SP[syncAuthoritativePayment] --> L[Settlement ledger]
```

| Step | File |
| --- | --- |
| Create | `lib/orders/centralizedCreateOrder.ts` |
| Price | `lib/pricing/index.ts` |
| Start payment | `lib/orders/processOrderPayment.ts` |
| Public endpoint | `app/api/shop/orders/route.ts` |

- Prices, discounts and totals are recalculated on the server.
- Order creation and stock deduction share one transaction. Idempotency keys return the existing order on retry.
- `cash` and `split` complete immediately, so the endpoint requires a staff session for them.
- Offline POS arrives at `app/api/pos/sync/route.ts`, goes through `lib/sync/syncCommandProcessor.ts`, and reaches `createOrder`. Online gateways are never confirmed offline.
- Admin cancellation restores `InventoryItem` and logs a `RETURN` (`app/api/admin/customer-orders/route.ts`).
- Revenue reports must exclude cancelled and failed orders.

Not on this path: `lib/orders/createOrder.ts` (legacy, no longer called by a live route), and about a dozen routes that create orders directly, including KDS, logistics, LMS checkout and service bookings.

## 2. Payments

| Concern | File |
| --- | --- |
| Confirm a payment | `lib/payments/syncPayment.ts` |
| Provider credentials, platform or company | `lib/payments/resolver.ts` |
| Who receives the money, commission | `lib/payments/attribution.ts` |
| Seller settlement and withdrawals | `lib/payments/ledgerService.ts` |
| Rider earnings | `lib/payments/riderLedger.ts` |
| Till payments | `lib/payments/tillService.ts` |

Providers: M-Pesa (STK, paybill, till), Paystack, Stripe, PayPal, Ghuba, cash and cash on delivery.

- Starting a payment proves nothing. Only a verified webhook, or a server-side query to the provider, may complete one.
- `syncAuthoritativePayment` writes the payment, updates the order and its bookings, and credits settlement in one transaction.
- Webhook handlers are in `app/api/webhooks/`. The older `app/api/payments/[gateway]/webhook/route.ts` only forwards Paystack events to the signed handler. M-Pesa results are processed by `lib/whatsapp/payments/mpesaCallbackHandler.ts`, which despite its location handles all channels, including AI credits and subscriptions.
- The Paystack webhook accepts the platform's key or a store's own key. A store's key settles only that store's own orders, tickets, donations and bookings, and never marketplace orders, whose money the platform collects (`isMarketplaceOrder` in `lib/payments/resolver.ts`). Credits, listing slots, subscriptions and sponsor funding need the platform's key. Credits and slots are granted from the recorded purchase, not from the event.
- An M-Pesa callback is only a hint. `lib/payments/mpesaPrompt.ts` records each prompt sent (`MpesaPrompt`), asks Safaricom for the result with the keys of the account it was sent from, and settles it once with the recorded amount. Code that sends a prompt must call `recordMpesaPrompt`, or its payment is never confirmed. `POST /api/cron/subscriptions/dunning` asks again about prompts without an answer.
- The default Ghuba commission is 5%; the value in `attribution.ts` is authoritative.

Not on this path: the return-URL verifier `app/api/payments/verify/route.ts` and `app/api/webhooks/paystack/order/route.ts`. They write the order and payment themselves, so settlement credit depends on another path also running. `lib/paymentsv2/` is still imported.

**M-Pesa at the POS.** The screens send `posMpesa` to the order routes: either a confirmed prompt's id, or the code and amount of a payment made directly to the store's till. `lib/pos/posMpesaSettlement.ts` checks it before the order is created and refuses used codes; `lib/pos/posMpesaTender.ts` holds the rules shared with the screens. A typed code is the cashier's word, so it never counts as money held by Ghuba. Direct paybill payments whose account number is an order's tracking number are matched by `processMpesaC2bCallback` in `lib/whatsapp/payments/mpesaCallbackHandler.ts`, once Safaricom's notices are registered to `app/api/webhooks/mpesa/route.ts`.

## 3. Inventory

Stock is held on the listing, the product and the inventory item (see [DATABASE_ARCHITECTURE](DATABASE_ARCHITECTURE.md)). `createOrder` deducts all three, including variants through `lib/products/variant-engine.ts`. Other movements: `lib/inventory/inventory-service.ts` and `app/api/admin/post-restock/route.ts`. `lib/inventory/stockMovementLedger.ts` is used only by offline sync.

## 4. Ghuba marketplace

A listing appears when published and `showOnGhuba` is set.

A `SERVICE` listing with `showOnGhuba: false` is shown only on the store's own website. It needs no marketplace plan and uses no listing slot; the check happens when it moves to Ghuba. Every Ghuba listing query must include `NOT_WEBSITE_ONLY` from `lib/marketplace/websiteOnly.ts` (ADR-017).

| Concern | File |
| --- | --- |
| Publish and visibility | `lib/marketplace/publicationService.ts` |
| Product to listing policy | `lib/marketplace/productListingPolicy.ts`, `lib/marketplace/linkingService.ts` |
| Paid listing capacity | `lib/marketplace/listingCapacityService.ts` |
| Category attributes | `lib/marketplace/categoryAttributeRegistry.ts` |
| Feed | `lib/ghuba-feed-service.ts` |
| Search | `lib/search/searchService.ts` |
| Order coordination between seller, buyer and rider | `lib/orders/ghubaCoordinationService.ts` |
| Escrow release rules | `lib/orders/escrowRelease.ts` |
| Whether an order may be paid out | `lib/orders/payoutEligibility.ts` |
| Store balance: order payouts and withdrawals both draw on it, through guarded updates inside `runBalanceTransaction`. Never write a balance computed from an earlier read | `lib/payments/ledgerService.ts` |
| Opening balance: a store without a balance record starts with its own share of earlier Ghuba payments that the platform holds (`isHeldByPlatform`). The `BOOTSTRAP-` ledger entry lists each counted payment in `metadata.openingPayments`; older entries have no list | `lib/payments/openingBalance.ts` |
| Refunds: each store gives back its credited earnings in proportion to the amount refunded, so Ghuba gives up its commission on that part. A store that was already paid goes below zero and its next sales cover it | `deductRefundsFromBalances` in `lib/payments/ledgerService.ts` |
| Partial refunds: the order keeps `paymentStatus` `COMPLETED` and the customer's access, and its payout shrinks by the refunded share. Once refunds add up to the full payment, the order becomes `REFUNDED` and access is revoked. A repeated confirmation of that charge does not reopen it; any route that marks an order paid must check `isFullyRefundedCharge` (`syncAuthoritativePayment` does) | `getRefundedShare` in `lib/orders/payoutEligibility.ts` |

Escrow is released only by the buyer or platform staff, and only for a paid order. Release completes the order and never writes the payment status.

Payouts need money that Ghuba received: a completed payment record into Ghuba's account. Cash the store collected, and payments into the store's own gateway, are never paid out. For cash on Ghuba-managed deliveries, platform staff confirm receipt at approval, and that is recorded in the ledger and order audit.

## 5. Services and bookings

Every booking is created, moved and closed by `lib/services/serviceLifecycle.ts`, whichever screen it came from.

| Concern | Code |
| --- | --- |
| Create a booking, change its status, time or person | `createAuthoritativeServiceBooking`, `transitionServiceBookingStatus` in `lib/services/serviceLifecycle.ts` |
| Is a slot free? One rule for the public calendar and the writer | `evaluateSlot` in `lib/services/availabilityEngine.ts` |
| Saved booking rules, business time | `lib/services/bookingPolicies.ts` |
| Two bookings at once | `lib/services/dayGuard.ts`: writes for a company's day conflict in the database, across processes |
| Booking and job card stay in step | `lib/services/jobCardSync.ts` (booking to card), `lib/services/jobCardLifecycle.ts` (card to booking) |
| Total, received, still owed | `getBookingBalance` in `lib/services/bookingBalance.ts` |
| Money reaching a booking | `lib/services/bookingPayment.ts`, called by `syncAuthoritativePayment` |
| Telling customers and staff, with retries | `lib/services/bookingNotifier.ts` |
| Who sees which bookings | `lib/services/serviceAccess.ts` |
| Who customers can book, and automatic assignment | `takesBookings` and `leastBusy` in `lib/services/availabilityEngine.ts` |
| What a booking website shows about the business | `lib/services/bookingSite.ts` |
| Which storefront folder a business's customers use | `lib/services/serviceBase.ts`, `storefrontBase.ts` |

How it works:

- **Online checkout** (`app/api/shop/serviceOrders/route.ts`): price the order, reserve the slot, then start the payment. The booking is `AWAITING_DEPOSIT` with `holdExpiresAt` until the gateway confirms. An expired hold stops blocking at once and the cron worker closes it. Money that arrives after the slot was taken puts the booking in `PENDING_APPROVAL` for a person to settle.
- **Several services in one booking**: `items` with quantities on the checkout and `items=` on the quote. Each becomes a `ServiceBookingItem`. Work measured in days takes no diary time beyond the visit. A cleaning order's garment ticket starts from these rows (`syncJobCardsFromBooking`).
- **Where a booking takes place** must be one of the business's `servicePlaces` (booking policies). For a dry cleaner, `CUSTOMER_LOCATION` means collection. When the business lists `serviceAreas`, the customer must choose one and `calculateOrderPricing` adds its fee.
- **Return of clean clothes**: `lib/services/returnVisit.ts`, stored in `propertyDetails.returnVisit`. It sets the garment ticket's ready-by date and does not hold a place in the diary.
- **Package visits** (`app/api/site/[slug]/me/packages/route.ts`) are booked through the same lifecycle. Cancelling or rejecting the booking gives the visit back (`returnPackageVisit`).
- **Prices** for services come from `calculateOrderPricing`. A listing with `itemType: "SERVICE"` has no stock. Named packages (`pricingTiers`) apply only when chosen. `app/api/services/quote/route.ts` gives customers the same figure.
- **Customer updates** are stored on the booking in the same transaction as the change, then sent by WhatsApp, email or SMS. They are marked sent only when a channel accepted them.
- **Self-service** (`app/api/services/bookings/public/route.ts`): signed link, or reference and phone. Moving a booking never approves it or waives its payment.
- Walk-ins skip the slot check. Staff may book outside opening hours, but not over other work.

## 6. School and learning

`Company` has an education model (`lib/education/educationModelGuard.ts`): SCHOOL, ONLINE_COURSES, TRAINING_INSTITUTE or HYBRID. It decides which features apply.

| Concern | File |
| --- | --- |
| Who the caller is in the school | `lib/school/schoolAuthContext.ts` |
| Which pupils a person may reach, and what a teacher teaches | `lib/school/portalAccess.ts`; `/api/teacher` through `lib/school/teacherApi.ts` |
| What parents and pupils see | `lib/school/portalData.ts`, for the portal pages and their API |
| Saving a mark, a register, handed-in work | `marks.ts`, `register.ts`, `handIn.ts` in `lib/school/`. Do not write these records elsewhere |
| Family messages, notices, results and fee receipts | `lib/school/communication.ts` |
| Applications for a place | `lib/school/admissions.ts`: an `Inquiry` of kind ADMISSION from the website, enrolled from Enquiries |
| Reports page figures | `lib/school/schoolReports.ts` |
| Competency-based curriculum assessment | `lib/school/cbcEngine.ts` |
| Promotion and term closing | `lib/school/academicProgressionService.ts`, `lib/school/termClosingService.ts` |
| Payroll | `lib/school/payrollService.ts` |
| Adaptive learning | `lib/learning-engine/` |
| Online courses | `lib/lms/`, see below |

Parents may see only their own children, and teachers their assigned classes and subjects. A teacher nobody has assigned reaches no pupil. A mark stays with staff until its term or exam is published, except homework marks, which show at once (`RELEASED_GRADES`). Registers are stored once per pupil and day, at midnight UTC; a rate without a register is null, never 100%. A paybill payment whose admission number exists in two schools is left for the office. Report: [school-management-certification](../school-management-certification.md), test: `npm run test:school`.

### Online courses

An academy (`isCourseBusiness`: ONLINE_COURSES or TRAINING_INSTITUTE) shares models and website themes with schools, but not rules or pages. Report: [online-courses-certification](../online-courses-certification.md).

- **Access** (`lib/lms/access.ts`): `courseAccess` decides from the course's own company. Full access needs an active enrolment, a granted benefit, a free published course, or staff rights in that company.
- **Paying**: `/api/lms/checkout` prices on the server and creates its own order (several courses share it by price). `fulfillOrderAccessEntitlements` opens the courses after `syncAuthoritativePayment`. An M-Pesa prompt replaces the order's `trackingNumber`, so find course orders by `channelMetadata.courseId`.
- **Finishing** (`lib/lms/progress.ts`): all visible lessons and every published quiz at half marks. Certificates are made there only, once per person and course.
- **Visible lessons**: once any lesson of a course is published, unpublished ones are hidden. Courses where none was ever marked show all.
- **Money**: `lib/lms/revenue.ts` counts confirmed orders less refunds, for the dashboard and instructor payouts alike.
- **Messages** (`lib/lms/notifications.ts`): through NotificationService, linking to the academy's website for learners.

## 7. Property, hospitality and restaurants

Property Management has its own reference: [property-management](../property-management.md). Restaurants and travel have their own sections below.

### Tenancies, rent and repairs

| Question | Answer |
| --- | --- |
| Who changes a lease, an occupant or a unit's availability | `lib/properties/tenancies.ts` and `syncUnit` in `lib/properties/units.ts`. The website listing follows |
| When is rent or a stay paid | `settlePropertyPayment` in `lib/properties/payments.ts`, after the gateway confirms, or `recordRentPayment` when staff received it |
| Which references are ours | `PRPR-` for rent and `PRPS-` for stays. M-Pesa prompts are found through `paymentRefs` |
| How an application becomes a tenancy | `startTenancy`, from `/api/admin/offers/[offerId]/tenancy` |
| Who may update a repair | A manager, or the person it is assigned to: `changeTicket` in `lib/properties/maintenance.ts` |
| Invoices and reminders | `lib/properties/rentAutomationWorker.ts`. One invoice per lease and period; one reminder before the due date, then weekly while overdue |

### Property listings and leads

| Question | Answer |
| --- | --- |
| What stage is a property at | `getPropertyStage` in `lib/properties/propertyStatus.ts`. Always write `status`, `listingMarketStatus` and `isAvailable` together with `propertyStatusFields` |
| What does the website show | `lib/properties/publicSearch.ts`: open properties in search, sold and rented ones only by link, drafts and archived ones never. It selects public columns only |
| May a visitor act on it | `resolveLeadListing` in `lib/properties/leads.ts`, used by the inquiry, viewing and offer APIs. It never trusts a company, customer or agent id sent by a visitor |
| Who gets the lead | The active agent whose email is on the listing, and the company's admins. Assigned staff are told by `notifyTeam` |
| Telling the customer | `tellCustomer`: WhatsApp, then email, then SMS through `deliverToCustomer`. The real outcome is saved in the record's `activity` |
| Which leads staff see | `visibleLeads`: staff with the OWN_RECORDS scope get those assigned to them |
| Viewings | `Requested`, then `Scheduled` (confirmed), then `Completed`, `Canceled` or `No_Show` (ADR-031). Reminders: `lib/properties/viewingReminders.ts`, run by the cron worker |
| Tenant names | On the user, not on `Consumer`: `lib/properties/tenants.ts` |

### Restaurants

Every change to a restaurant order goes through `transitionRestaurantOrder` in `lib/restaurant/orderLifecycle.ts`. It checks the step is allowed, writes the audit entry and queues the customer's message in one transaction.

| Question | Answer |
| --- | --- |
| What stage is an order at | `getOrderStage`. It is read from `status`, `storeConfirmationStatus` and `kitchenStatus`; no separate status is stored |
| Who may do what | `ACTION_PERMISSIONS` in the lifecycle, applied by `performOrderAction` in `lib/restaurant/orderService.ts`. Riders with own-record access see only their deliveries |
| When does the kitchen get an online order | At once when it is paid later; when the gateway confirms if it is paid online |
| May a customer order now | `lib/restaurant/orderPolicies.ts` (paused, hours, delivery areas, minimum, pay later), enforced in `createOrder` by `assertOnlineOrderAllowed`. The storefront reads the same rules from `/api/shop/restaurant/info` |
| Telling the customer | `lib/restaurant/orderNotifier.ts`. Stored on the order, sent by WhatsApp, email or SMS, retried by the cron worker, one message per event |
| Options | Sizes are required and single. Groups named add-on, extra, topping or side are optional and can be combined (`lib/restaurant/dishOptions.ts`) |
| Ingredients | Used when cooking starts. Given back on cancellation only if it had not |
| Tables | Each round sent to the kitchen is an order. Paying joins the rounds into one bill and settles it (`TAKE_PAYMENT`); it never places another order |

A delivery step moves its order, and the board's rider buttons move the delivery: both meet in `transitionDeliveryStatus`. Menu and register screens: `app/admin/[slug]/menu`, `/orders` (the live board), `/pos`, `/pos/kds`, `/recipes`, `/reservations`.

### Fitness and wellness

Memberships, classes, sessions and check-ins are changed only by `server/services/fitnessService.ts`, whichever screen or worker asks. Rules, money, messages and access are in `lib/fitness/`.

| Question | Where |
| --- | --- |
| Is a membership current | `isCurrent` and `currentWhere` in `lib/fitness/rules.ts`: `ACTIVE` and not past its end, with three days of grace while an automatic renewal waits for its payment |
| What may a membership become | The transition table in `updateMembershipStatus`. Pausing keeps the days that were left |
| Taking a payment | `startFitnessPayment`, then `settleFitnessPayment` once the gateway confirms, in `lib/fitness/payments.ts`. References start with `FITM-` or `FITB-`. Staff record money with `recordStaffPayment` |
| Refunds | `recordStaffRefund` records money already returned; nothing is sent from here. `reconcileFitnessRefund` handles a Paystack notice. The two are compared, not added |
| A place in a class | `bookClassWithCapacity` takes it atomically. A class without a price is for members. A full class has a waiting list, and a place that frees up goes to the first in line |
| Class packs | One credit when a place is booked, given back when it is cancelled in time, and not charged again at the door |
| Who came | `markBookingAttendance` for classes and sessions, `performGymCheckIn` at the door |
| Income | `listIncome` in `lib/fitness/reports.ts`. Each payment counts once, on its membership, its session or its order. The dashboard and the report both use it |
| Telling people | `queueFitnessUpdate` writes the message with the change; the cron worker retries it. The gym's own people are told by `notifyFitnessTeam` |
| Who sees and does what | `lib/fitness/access.ts`. Trainers get the classes and sessions they lead, and the members in them |
| Who is a member here | `memberWhere` in `lib/fitness/members.ts`. Do not filter `Consumer` by `companyId` alone: it is only the first business a person joined |
| What the public sees | `lib/fitness/publicFitness.ts` selects public columns only. Lesson contents come from `getProgramLessons`, after `verifyEntitlement` |

Money the platform collects is credited to the gym less commission through `lib/events/ticketSettlement.ts`.

### Travel and tours

Every travel booking is created, moved, changed or cancelled by `lib/travel/bookings.ts`, whichever screen it came from. Seats, balance, history and the customer's message are written in one transaction.

| Question | Answer |
| --- | --- |
| What may a booking become | `mayMove` in `lib/travel/bookingRules.ts`: `PENDING`, `CONFIRMED`, then `COMPLETED` or `NO_SHOW`, or `CANCELLED`. "Waiting for payment", "refund to settle" and "on the road" are read from `holdExpiresAt`, the money and the departure, not stored as statuses |
| Is there a place | `takeSeats` and `giveBackSeats`. Never write `bookedSeats` elsewhere |
| What does it cost | `calculateTravelBookingPrice`: departure price, then season, then package, then group discount, then promo code. Always on the server |
| Balance and payment status | `moneyOf`. Never compute them in a route |
| Taking a payment | `startTravelPayment`, then `settleTravelPayment` once a gateway confirms, in `lib/travel/payments.ts`. Staff record money they received with `recordStaffPayment` |
| Refunds | `recordStaffRefund` records money already returned; nothing is sent from here. `reconcileTravelRefund` handles a Paystack notice and takes the store's credit back. The two are compared, not added |
| Unpaid online bookings | Keep their seats for 30 minutes (`HOLD_MINUTES`), then the cron worker cancels them. Late money takes the seats back, or raises a critical notice when they are gone |
| Changes to a departure | `lib/travel/departures.ts`: new dates move its bookings, cancelling cancels them, finishing completes them |
| Telling customers | `queueTravelUpdate` writes the message on the booking in the same write as the change. It is sent by email, then WhatsApp or SMS, and retried by the cron worker. SENT means a channel accepted it |
| Who sees and does what | `lib/travel/access.ts`. Staff with own-record access see bookings given to them and departures they lead; they report progress and problems, and write to customers |
| What the public sees | `lib/travel/publicTravel.ts`. It selects public columns only: never supplier cost, staff notes or drafts |
| Opening a booking without an account | A signed link (`travelToken`), or reference plus email or phone. `lib/travel/customerAccess.ts` |

A package whose `bookingMode` is `REQUEST_TO_BOOK` takes no money until the store confirms. Money the platform collects is credited to the store less commission through `lib/events/ticketSettlement.ts` (`kind: "TRAVEL"`).

## 8. Finance and compliance

Double-entry posting: `lib/finance/accountingEngine.ts` and `lib/finance/autoPostLedger.ts`. Reporting: `lib/finance/financeService.ts`. Kenya tax invoices: `lib/etims/`.

## 9. Delivery

`lib/delivery-lifecycle.ts` owns status changes for every delivery. `lib/dispatch/` finds marketplace riders.

A **logistics business** sells the delivery itself. Its shipment is a `Delivery` with one `CustomerOrder` for the money and one `Invoice`. Full reference: [logistics.md](../logistics.md).

| Concern | Where |
| --- | --- |
| Booking, quotes, approval, dates, messages, recorded payments and refunds | `lib/logistics/shipments.ts` |
| Services, rates, zones and payment terms | `lib/logistics/settings.ts`, stored in `StoreDeliveryConfig.logisticsSettings` |
| Price of a trip | `lib/logistics-pricing.ts`. A distance is never guessed: without positions or a zone price, the booking waits for a quote |
| Address positions | `lib/logistics/places.ts`. Prices use only positions the server signed |
| Online payment | `lib/logistics/shipmentPayment.ts`, then `afterShipmentPayment` from `syncAuthoritativePayment` |
| Messages to customers, the team and drivers | `lib/logistics/shipmentNotifier.ts`. Kept on the delivery and retried by the cron worker |
| Handover | A PIN sent to the customer. Without it, only a manager can complete a delivery, with a reason that is recorded |

`DeliveryTracking.deliveryId` is text and `Delivery.id` an ObjectId, so a filter such as `delivery: { companyId }` on tracking events matches nothing. Look up the delivery ids first.

## 10. AI

| Concern | File |
| --- | --- |
| Model calls | `lib/ai/aiService.ts` |
| Provider choice and fallback | `lib/ai/routing/intelligentRouter.ts`, `lib/ai/modelRegistry.ts` |
| Credits | `lib/ai/creditLedger.ts` (reserve, then settle or refund) |
| Selly assistant | `lib/ai/mascot/` |
| Autonomous agents | `lib/ai/workforce/` |
| Image and video production | `lib/ai/production/` |

AI may propose content or actions. It is never the source of prices, stock or balances. Chargeable calls go through the ledger.

## 11. Other domains

| Domain | Location | Rule to know |
| --- | --- | --- |
| Fitness | `server/services/fitnessService.ts`, `lib/fitness/` | See "Fitness and wellness" above |
| Event sales | `app/api/events/checkout/route.ts` | Prices, limits and capacity come from the server. A lock and a guarded increment prevent overselling |
| Event payments | `lib/events/paymentReconciliation.ts`, `lib/events/ticketPayment.ts` | The only place a ticket order becomes paid, cancelled or refunded, for the whole checkout (ADR-028) |
| Ticket money held by the platform | `lib/events/ticketSettlement.ts` | Credited to the store less 5% once a gateway confirms it, taken back on a gateway refund (ADR-030) |
| Public events | `lib/events/publicEvents.ts` | One rule for what customers see and can buy. The joining link is shown to paid ticket holders only |
| Event messages | `lib/events/ticketNotifier.ts` | Buyers' messages are stored on the purchase and retried by the cron worker. Changes and cancellations go out from `lib/events/eventChanges.ts` |
| Event check-in | `lib/events/checkIn.ts` | A ticket checks in once, whichever screen is used |
| Event staff | `lib/events/eventStaff.ts` | Duties and problems are `Task` records (ADR-029) |
| Benefits and packages | `lib/benefits/`, `lib/packages/` | |
| Subscriptions and limits | `lib/subscriptions/` | |
| CRM and outreach | `lib/crm/`, `lib/outreach/` | |
| Clinic appointments | `lib/healthcare/appointments.ts` | The only place an `Appointment` is offered, booked, moved or changed, for the website, reception, queue, doctors and patients. `date` is the clinic's wall-clock time written as UTC |
| Clinic messages | `lib/healthcare/appointmentNotifier.ts` | Saved with the change, sent, then retried by the cron worker. Never name the service or any clinical detail |
| Clinic patients | `lib/healthcare/patients.ts` | Who is a clinic's patient, and which file a website booking joins (ADR-033) |
| Clinic billing | `lib/healthcare/billing.ts`, `/api/admin/health-billing/[id]/payments` | An invoice becomes paid only through recorded payments. Nothing is charged |
| Clinic website | `lib/healthcare/publicClinic.ts`, `components/site/healthcare/clinic.tsx` | Services, doctors, hours and contact details come from records; only the wording is edited in the builder |
| Nonprofit | `lib/nonprofit/` | |
| Car dealerships | `lib/automotive/` | See below. A shop selling parts is an online store, not a dealership: `isVehicleBusiness` |
| Documents and PDF | `lib/documents/`, `lib/pdf-editor/` | |

### Car dealerships

| Question | Answer |
| --- | --- |
| What stage is a vehicle at | `getVehicleStage` in `lib/automotive/vehicleStatus.ts`. Always write the status fields with `vehicleStatusFields` |
| Who may change it | `setVehicleStage` or a deal, in `lib/automotive/deals.ts`. Saving the vehicle form never does |
| What does the website show | `lib/automotive/publicVehicles.ts`: available and reserved vehicles in lists, sold ones by link, the rest never. Public columns only |
| May a visitor act on it | `resolveLeadListing`. Questions about reserved vehicles are welcome; test drives and reservations are not |
| Reservations and sales | `changeDealStatus`: Pending, Accepted (held), Closed (sold), Rejected. Selling the last one ends other offers and test drives and tells those customers |
| Payments | `recordDealPayment`. Staff record money; the first payment confirms the deal. A sale with a balance needs confirming |
| Trade-ins and financing | `lib/automotive/requests.ts`: a row in their own queue and an `Inquiry` for contact, assignment and history |
| Rentals and workshop | `ServiceBooking`, handled under Appointments |
| Service reminders | `serviceRetentionNotifier.ts`, to the buyer on the deal. One that cannot be delivered stays in the staff member's tasks |

### Blog and content

One set of rules in `lib/blog/`, used by the admin studio, the APIs, the storefront and the cron worker.

| Question | Answer |
| --- | --- |
| Who may do what | `lib/blog/access.ts` turns a person's RBAC context into a row of the table in `lib/blog/permissions.ts`. A staff role with `cms.publish` publishes; `cms.view` alone writes and submits |
| Saving an article | `saveArticle` in `lib/blog/lifecycle.ts`, behind `/api/admin/post-blog` and `/api/admin/[slug]/blogs`. Do not call `upsertBlog` from a route |
| Moving between statuses | `transitionBlogStatus`. Every target status has a rule in `mayMoveTo`. DRAFT, SUBMITTED, UNDER_REVIEW, REVISION_REQUESTED, APPROVED, SCHEDULED, PUBLISHED, ARCHIVED, REJECTED |
| Is it public | `publicBlogWhere` in `lib/blog/contentService.ts`. Every public reader uses it |
| Comments | `lib/blog/comments.ts`. The store chooses which wait for approval; by default those from people who are not signed in |
| Enquiries | Saved as `Inquiry` through `POST /api/admin/inquiries` and read at `/admin/[slug]/inquiries` |

- Signed-off articles (approved, scheduled, live, archived) are never changed by autosave, or by someone who cannot publish. Their edits are kept as a revision that an editor can apply.
- Changing an article's address keeps the old one in `redirectFrom`, and the article page redirects from it.
- Views come from `BlogDailyMetric`, likes from `BlogReaction`, and paid unlocks from completed `ContentAccess` records. A browser cannot report a sale.
- A paid article belongs to the company on the article, whatever the request says, and needs a signed-in buyer.

### Media and entertainment

| Question | Answer |
| --- | --- |
| Is it public, and what does it cost | `lib/media/catalogue.ts`: `listPublicMedia` for lists, `getMediaItem` for one. Never query `Video`, `Content`, `PhotoAlbum` or `Podcast` for visitors directly |
| Who may open it | `checkMediaAccess` in `lib/media/access.ts`: content staff, free items, buyers, members |
| Taking a payment | `startPurchase`, then `settlePurchase` once a gateway confirms, in `lib/media/purchases.ts`. Nothing else completes a `ContentAccess` |
| Refunding | `lib/media/refunds.ts`. Staff record money they returned themselves (`POST /api/admin/media-subscriptions/refund`); no money is sent from here, and the store keeps its credit. A Paystack refund notice takes the credit back. The two are compared, not added, so one refund seen twice counts once. A full refund ends access, a part refund does not |
| How long a membership lasts | `membershipOf` in `lib/media/subscriptions.ts`, from the payments themselves |
| Where the file is | Only `/api/content/stream` tells a browser. Lists and pages never carry `mediaUrl` or `photos` |
| Views, likes, saved items | `lib/media/engagement.ts` for videos, galleries and library items. Articles and podcasts keep their own metrics |
| Changing media in the admin | Validate with the schemas in `lib/media/adminService.ts` and call `clearMediaCaches` afterwards |

- An album sold through a paid article is paid everywhere it is shown, and buying the article opens it.
- `Content.status` decides; `published` is kept in step for older readers.
- Links to stored files expire after 15 minutes.

## 12. External services

| Service | Code | Used for |
| --- | --- | --- |
| Safaricom M-Pesa | `lib/payments/mpesa.ts`, `lib/pos/mpesaService.ts` | Payments |
| Paystack, Stripe, PayPal | `lib/payments/`, `lib/paymentsv2/` | Payments |
| Meta WhatsApp Cloud API | `lib/whatsapp/` | Commerce and support chat |
| OpenAI, Gemini, Groq | `lib/ai/providers/` | AI |
| AWS S3 and CloudFront | `lib/media/` | Media |
| Cloudinary | `server/cloudinary.ts` | Some media |
| KRA eTIMS | `lib/etims/` | Tax invoices |
| Social networks | `lib/social/` | Publishing |
| Email and SMS | `lib/email/`, `lib/sms/` | Messaging |
| Hikvision, ZKTeco | `lib/access/` | Door and attendance hardware |

Credentials come from the environment or encrypted company settings. Never document their values.
