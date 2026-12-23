# Service Provider certification

Date: 2026-12-23. Branch: `feat/pos-paid-to-till`. How the system works is described in [BUSINESS_LOGIC, section 5](architecture/BUSINESS_LOGIC_AND_INTEGRATIONS.md). This report records what was checked, what was found and what is left.

## Result

**Ready for a staging trial with real gateways. Not yet certified for live payments and messages, which could not be tried here.**

All 47 lifecycle scenarios pass against a real database. A guest booking was also followed through the real screens: booked on a phone-sized page, assigned by the admin, started by the technician, and seen as "In progress" by the customer.

## How information travels

```
Storefront  /site/[slug]/service-provider/*      Ghuba, WhatsApp, front desk, desktop sync
      |  quote, availability, checkout, tracker          |
      v                                                  v
API   /api/services/*   /api/shop/serviceOrders   /api/payments/*  and gateway webhooks
      |                        |                         |
      v                        v                         v
lib/services/serviceLifecycle.ts  <----  bookingPayment.ts  <----  syncAuthoritativePayment
      |  one transaction per change, alone in that company's day
      |-- ServiceBooking (the status everyone sees)
      |-- ServiceJobCard (detail while work is in progress)
      |-- CustomerOrder, Payment
      `-- customer updates, admin and staff notices
      |
      v
Admin /admin/[slug]/appointments, calendar, job-cards     Staff: the same pages, own work only
```

## Inventory

**Storefront** (`app/site/[slug]/service-provider/`)

| Page | State now |
| --- | --- |
| Landing page (`components/site/layouts/ServicesLayout/`) | Live services and times. Every text target is still editable in the builder |
| `products`, `services`, `booking` | Service list with search, category, sort. The last two are the addresses the builder links to |
| `products/[id]` | Real price, packages, duration, terms, FAQs and reviews |
| `checkout` | One shared checkout, also used by `bookings/checkout` |
| `trackorder` | Track, move, cancel, pay, message, review |
| `profile` | The customer's own bookings |
| `payment-success`, `payment-failed` | Point to the booking's true state |
| `about`, `categories`, `contact`, `helpcenter`, `returns`, `shipping`, `privacypolicy`, `termsofservice` | The business's own content, or a plain note that there is none |
| `cart` | Sends visitors to the service list: services are booked one at a time |

**Admin and staff** (`app/admin/[slug]/`): `appointments`, `calendar`, `job-cards`, `staff-schedules`, `services`, `service-pos`, `settings` (booking policies), and the Service Provider dashboard. Staff use the same pages, limited by permission and access scope. There is no separate staff portal.

**API**

| Route | Who |
| --- | --- |
| `/api/services/availability`, `/api/services/quote` | Public |
| `/api/services/bookings` | POST public and staff; GET and PATCH staff |
| `/api/services/bookings/public` | Customer, with a signed link or reference and phone |
| `/api/services/jobcards`, `schedules`, `queue`, `recurring`, `resources`, `policies` | Staff |
| `/api/services/queue/public` | Public, no personal data |
| `/api/site/[slug]/me/bookings` | Signed-in customer |
| `/api/shop/serviceOrders` | Storefront and POS checkout |
| `/api/cron/services/reminders` | Cron secret or manager |

**Models**: `Company` 1-n `ServiceBooking` n-1 `marketplaceListings`, `StaffProfile`, `Consumer`, `CustomerOrder`. `ServiceBooking` 1-n `ServiceJobCard`, `ServiceBookingItem`, `Quotation`, `ServiceQueueTicket`. `StaffProfile` 1-n `StaffSchedule`. `ServiceDayGuard` serialises writes. **Background**: `workers/cron-worker.ts` (reminders, unpaid holds, unsent updates).

## Issues found and fixed

### P0: blocked bookings, or got money or time wrong

| Found | Fix |
| --- | --- |
| A service saved in the admin was stored as a product with no stock, so checkout refused it. One saved with stock sold out after its first booking | Services are priced and sold without stock |
| How long a service takes had no field in the form and was dropped on save, so everything was booked for 30 minutes | Field added and saved |
| Changing a price did not reach customers: the form sent the old final price back | The server works the price out |
| Any service with packages charged the price of the last package | A package applies only when chosen |
| The calendar and the booking writer used different rules. Overlapping times could both be booked; with two staff only one booking was taken | One rule for both, decided in the database |
| Closed days, past dates, notice and opening hours were not checked when booking | Checked in the same place |
| Online checkout charged first and booked second. Starting a payment counted as paying | Reserve, then pay, then confirm |
| Customers returning from Paystack had the order marked paid but not the booking | Returns use the central payment service |
| Recording cash for a booking raised the store's withdrawable balance | Recorded as money the store already holds |
| A double click could make two bookings | One booking |
| The landing page showed the service list seven times. Pricing, testimonials, questions, tips and the booking form never appeared | Each section shows its own content |
| Guests were sent to sign in at checkout and lost the time they had chosen | The two service checkout pages are open to guests, as the booking API already was |
| Staff could not open any admin page, whatever their permissions | Staff can open the pages their role allows. Pages with no permission rule stay closed |
| After a time-out, trying again said the time was taken, by the customer's own booking | Trying again returns the booking that was made |
| A visit booked from a purchased package skipped every slot check, so it could double-book | Uses the same booking code as everything else |
| Settling a booking at the POS failed. POS walk-ins were all filed at 09:00 and clashed | Both fixed |
| Automatic reminders never ran, and used the wrong time zone | Fixed |
| The contact form did nothing when sent, and looking up a booking by phone always failed, on every theme | Fixed |
| Bookings made by staff lost their price, items and walk-in flag | Fixed |
| Access to service data was too broad inside a business, and some self-service actions trusted the caller too much | Permissions, own-work scope and server checks added |

### P1: operations

| Found | Fix |
| --- | --- |
| Customers were not told about approval, changes, cancellation or payment | Every change sends an update, retried until a channel accepts it |
| Staff were not told about their work | Told when work is assigned, moved, confirmed or cancelled |
| Failed messages were reported as sent | Marked sent only when accepted; the booking shows what did not arrive |
| Bookings and job cards could disagree, and one booking could get several cards | They move together; one card per booking |
| Unpaid online bookings held a slot for ever | Released after 30 minutes |
| No way for customer and business to talk about a booking | Messages on the booking, both ways |
| Cancelling a visit booked from a package used up the visit | The visit goes back on the package |
| A declined reschedule ended the booking | The business can keep the original time |
| Clinic, class and advisory bookings were missing from the diary; barbershop order revenue always showed 0 | Queries fixed |
| A booking made at checkout was listed twice in the admin, and could not be found by its reference | Listed once, and searchable |
| Technicians were offered payment and reassignment buttons that the server refuses | Only the actions they may take are shown |
| The Advanced tab of the service form crashed; Delete did nothing | Fixed |
| "Show on Ghuba" looked off but was saved as on | Saved as shown |

### P2: storefront

Removed invented content: dated cleaning articles, claims of insurance and certification, ratings, review counts, packages with made-up prices, "24+ professionals", fixed time slots, a sample cart, a sample profile and a stranger's WhatsApp number. Sample testimonials and prices now appear only in the builder. The tips section shows the business's own published posts. Header text is readable on pages without a hero. Search, images, paging, and header and footer links work. Listings that are switched off are hidden.

## Assessment

Scores are for what was shown to work, not for pages that load.

| Area | Score | Evidence and what holds it back |
| --- | --- | --- |
| Booking and availability | 9/10 | A, B2, E, H2, J, including three separate processes competing for one slot |
| Booking lifecycle | 9/10 | B, C, E, F, J5 |
| Admin and staff communication | 8/10 | B1, C1, G3, I4, and the admin and technician screens in a browser. Calendar and job card screens were not opened |
| Payments | 7/10 | D1 to D7 with gateway answers simulated. No live gateway was used |
| Customer communication | 7/10 | I1 to I4 with delivery simulated. WhatsApp needs templates outside its 24-hour window |
| Security and tenant isolation | 8/10 | G1 to G6 |
| Service catalogue and pricing | 8/10 | A3, A4, A7, H1. Older services need their duration added |
| Website and builder | 7/10 | H1, H3, and seven theme suites. Landing page, list, detail, checkout and tracker opened in a browser. Editing inside the builder itself was not tried by hand |
| Job cards and delivery | 8/10 | C1 to C3 |
| Purchased service packages | 8/10 | C4, A3 |

## Tests run

Run `npm run test:services` with `TEST_DATABASE_URL` set to a disposable local replica set.

| Suite | Result |
| --- | --- |
| Lifecycle scenarios (`tests/service-provider-certification.test.ts`) | 47 of 47 |
| Service management, service operations, booking dashboard, salon and spa, service dashboard | Pass |
| Staff permissions 32, route access 21, payment security 23, payouts 69 and 17, catalogue security, tenant products | Pass |
| Theme and builder: integrity 53, live editing 40, routing 38, links 9, component binding 58 | Pass |
| Theme canvas | 243 pass, 5 fail: four Ghuba sections and the Salon layout, none changed here |
| Packages | 16 of 20. The four failures (05, 15, 16, 19) also failed before this work |
| Payment reconciliation | Stops at PayPal, which refuses to run without PayPal credentials |
| Type check of the changed areas | No new errors. Older errors remain |

Browser checks used a local demo store at phone, tablet and desktop widths.

## Not verified

- Live M-Pesa, Paystack, Stripe and PayPal payments, and real WhatsApp, SMS and email delivery.
- The desktop and Ghuba mobile apps. Their required changes are listed in `contracts/platform-parity-manifest.json`.
- Calendar, job card, staff schedule and settings screens, dark mode, and editing in the website builder, by hand in a browser.
- A production build.

## Before release

1. Run `npx prisma generate` and `npx prisma db push` (new fields and indexes; nothing is removed).
2. Set `CRON_SECRET`. The built-in fallback is gone.
3. Open each existing service, add how long it takes, and save.
4. In the Route Access screen, sync the registry if policies were saved to the database, so the guest checkout change applies.
5. Set booking rules, closed days and staff shifts. Give technicians the Service Technician role with the "own records" scope.

## Missing capabilities

| Capability | Why it matters, and for whom | Connects to | When |
| --- | --- | --- | --- |
| Approved WhatsApp templates | Updates and reminders reach customers who have not written in the last day | `bookingNotifier.ts` | Next |
| Refund from the booking | The front desk now has to open the order | Orders, `syncAuthoritativePayment` | Next |
| Travel charges and service areas | Mobile services cannot price distance | Pricing, `serviceLatitude` and `serviceLongitude` | Next |
| Which staff take bookings | Every active staff member is offered, unless limited by skill | `StaffProfile`, availability | Next |
| Several services in one visit | Customers now book twice | `ServiceBookingItem`, checkout | Later |
| Car rental dates checked in one transaction | Two people asking for the same vehicle at the same moment could both be accepted. Rentals span days, so they do not use the appointment diary | `automotive/rental-booking` | Next |
| Waitlist | Fills cancelled slots | `ServiceBooking`, notifier | Later |
| Customers setting up repeat bookings | Staff can already do it | `ServiceRecurrenceRule` | Later |
| Branch-level diaries | Bookings belong to the company, not a branch | `CompanyLocation` | Later: needs a data decision |
| Gift vouchers, loyalty, referrals | Bring customers back | Existing packages and benefits | Later |

Guest booking, extras, packages, deposits after a missed visit, staff choice, closed dates, cancellation rules, self-service changes, reviews and before-and-after photos are in place.
