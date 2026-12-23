# Event & Ticketing: Audit Report

Audited and corrected on 2026-12-23. Current rules live in [BUSINESS_LOGIC](../architecture/BUSINESS_LOGIC_AND_INTEGRATIONS.md) section 11, ADR-028 and ADR-029. This is a point-in-time record.

## Result

Before this work a visitor could not complete the central journey: guests were refused at checkout, tickets bought by guests could not be opened, and drafts were on the public site. An administrator can now publish an event, a guest can buy a ticket, staff can admit it once, and the administrator sees the money and the attendance without reconciling anything by hand.

| Area | Before | Now | What keeps it from 100 |
| --- | --- | --- | --- |
| **Overall** | **38** | **86** | |
| Public website | 30 | 88 | No map view, one image per event |
| Administrator dashboard | 60 | 86 | Dashboard page not opened in a browser, only its data was tested |
| Staff dashboard | 25 | 82 | Assignment informs staff, it does not limit which events they can open |
| Backend integration | 50 | 92 | Ticket sales are not part of the store's general finance reports |
| Payment and ticketing reliability | 40 | 88 | No live or sandbox gateway was called; refunds are recorded, not sent |
| Customer experience | 25 | 87 | No calendar file or wallet pass |
| Communication and notifications | 5 | 84 | Real delivery not tested; no free-text message to all ticket holders |
| Attendance and check-in | 65 | 88 | Needs a connection |
| Security and permissions | 55 | 90 | |
| Global theme | 80 | 92 | Event cards and the home page keep the theme's own dark design |

Scores are a judgement, not a measurement.

## How the parts communicate

```
ADMINISTRATOR  manage-events, manage-tickets
   | saves          lib/events/eventChanges.ts: default ticket, caches, messages
   v
DATABASE  Event, EventTicket ------------------> PUBLIC SITE  lib/events/publicEvents.ts
                                                     | buys
                                                     v
                                                 CHECKOUT  /api/events/checkout
                                                     | seats held, gateway asked
                                                     v
GATEWAY  webhook, M-Pesa query, or return page -> SETTLEMENT  lib/events/paymentReconciliation.ts
                                                     |
             +---------------------------------------+-----------------------+
             v                                       v                       v
CUSTOMER  message with a signed link        ADMINISTRATOR  sale,     attendee list
          /events/trackorder                capacity, payment         for STAFF
             | refund request --------------> problem, refund              |
             v                                       ^                      v
          decision by message  <---- orders ---------+---- CHECK-IN  lib/events/checkIn.ts
                                                     |                      |
STAFF  duties and problems (Task) <---- lib/events/eventStaff.ts ---> dashboard figures and alerts
```

## Broken connections found and corrected

### Payments, tickets, isolation (P0)

| Problem | Correction |
| --- | --- |
| Guests were refused at checkout by the central route policy | Checkout and its page are public; identity is optional |
| A payment arriving after the 30 minute hold was accepted and ignored: money taken, no ticket, nobody told | Seats are taken back if free. Otherwise the order is flagged and the store alerted |
| Too small a payment left no trace | Flagged with the amount received |
| Webhooks for a store's own Paystack account were rejected, because the payment did not name the store | The payment names the store, and its key can settle only its own orders |
| Ghuba-managed stores could not take M-Pesa for tickets, and a store with several gateways could send money to the platform's | Uses the same credential resolver as store orders |
| PayPal payments were approved but never captured; a store's own Stripe never reported back | The return page asks the gateway and captures |
| A gateway error after reserving kept the seats | Seats are given back at once |
| Refunding one ticket type left the rest of the same checkout valid | The whole checkout changes together, once, under concurrent requests |
| Refunds made at Paystack were ignored | A full refund voids the tickets, a part refund is flagged |
| Drafts, staff events and the online joining link were sent to every visitor | One rule for what is public; the link is only on a paid ticket |
| Anyone could reserve all seats with "cash on arrival" | Staff only |
| The buyer's account id came from the request | Taken from the sign-in |
| Two check-in routes could admit a ticket again or overwrite who admitted it; one always crashed | All go through one atomic rule |
| `/api/shop/events` trusted the price it was sent | Retired (410) |
| Ticket money collected by the platform never reached the store | Credited to its withdrawable balance less 5%, and taken back on a gateway refund (ADR-030) |
| Event capacity was never enforced | Checked across ticket types |

### Journeys and communication (P1)

| Problem | Correction |
| --- | --- |
| Guests had no way to open their tickets | A signed link shows the order, live payment status, QR codes, printing and refund request |
| My Tickets showed invented people, events and statistics | Shows only real orders from that store |
| The event list hid free events and those priced by ticket type, ignored most filters, and failed when served from cache | Rebuilt: search, place, date, category, price order, paging |
| Editing an event showed blank dates and could not be saved | Dates load and can be cleared |
| Orders, Tickets and Attendees opened empty, because their server request had no address | Read directly |
| Box office sales failed without an idempotency key, and receipts showed dollars | Fixed; uses the ticket's currency |
| An event with registration but no ticket type was a dead end | A General Admission ticket is made on publishing |
| No message was ever sent to customers, administrators or staff | See below |
| Staff could not be assigned, instructed or report anything | Duties and problems on the shared task model |

### Information and presentation (P2)

Sales windows, included items and visibility can be set per ticket. Programme, terms and refund policy are on the event. Orders show the gateway reference, who collected the money, message delivery, refund reason and decisions. The dashboard alerts on payments needing a decision, refund requests, unrefunded orders of cancelled events and open problems. Placeholder policy, cart and help pages, an invented address and dead footer links are gone. Sample reviews and packages appear only in the website builder.

## New functionality

- Customer messages: tickets ready, reservation, expiry, change, cancellation, reminder, refund steps. Stored on the order, retried, sent once.
- Administrator alerts: sales, nearly full, payment problems, refund requests, staff problems. Staff alerts: duties, changes, cancellations.
- Camera scanning at the gate (existing POS scanner component) and a list that refreshes itself.
- Website builder: the home page's event heading, subtitle, button and empty message are editable.

Reused, not rebuilt: payment resolver and gateways, M-Pesa confirmation, notification service, `deliverToCustomer`, signed tracking tokens, `Task`, permissions, media library, promo codes, POS sessions.

## Reviewed

- **Public pages**: `events`, `products`, `products/[id]`, `checkout/[eventId]`, `trackorder`, `profile`, `cart`, `categories`, `contact`, `about`, `helpcenter`, `returns`, `shipping`, `termsofservice`, `privacypolicy`.
- **Admin pages**: `manage-events`, `manage-tickets`, `manage-event-orders`, `manage-attendees`, `manage-check-in`, `company-pos`, `company-events`, and the event dashboard.
- **APIs**: `events/checkout`, `events/orders`, `events/validate-promo`, `events-attendees`, `site/events`, `site/[slug]/me/events`, `shop/events`, `shop/events/pay`; under `admin`: `events`, `events/[id]`, `events/[id]/tickets`, `events/[id]/tickets/[ticketId]`, `events/[id]/check-in-attendees`, `events/[id]/staff`, `tickets/[id]`, `event-orders`, `event-orders/[id]/status`, `event-orders/reconcile-expired`, `event-attendees`, `attendees`, `check-in`, `check-in/[registrationId]`, `check-in/scan`, `dashboard/events/[slug]`, `company-events-pos-sale`; the Paystack, Stripe, PayPal and M-Pesa callbacks; `cron/events/reconcile-expired`.
- **Models**: `Event`, `EventTicket`, `EventTicketPurchase`, `EventTicketAttendee`, `EventRegistration`, `Task`, `Notification`, `NotificationRecipient`, `MpesaPrompt`, `PaymentSettings`, `Payment`, `StoreCategory`, `StaffProfile`, `PosSession`, `PromotionDiscount`.
- **Inspected only**: `company-events`, `company-attendees`, `company-check-in`, `company-orders/company-tickets` and `event-registrations`. They serve the school and registration screens, not ticketing.

## What was tested

| Workflow | Handlers and database (`npm run test:events`) | Browser |
| --- | --- | --- |
| 1 Publication | Yes | Edit form opened, not saved from there; list and detail checked |
| 2 Purchase | Yes, with 15 simultaneous buyers for 5 tickets | Guest purchase through a stand-in gateway, desktop; ticket page on mobile and dark |
| 3 Operations | Yes, with 5 simultaneous scans of one ticket | Assignment, scan, second scan, problem report |
| 4 Changes | Yes | Not in a browser |
| 5 Refund | Yes, with 3 simultaneous refunds | Request sent, seen by the administrator |
| 6 Access | Yes, across two stores | Staff refused on the orders page and API |

The gateways, email and WhatsApp were replaced by stand-ins. No real payment, message or customer record was used.

## Before release

1. `npx prisma db push`, for three new indexes. The new fields are optional.
2. Buy one ticket with each gateway in sandbox mode, and confirm that the message arrives.
3. Check that the cron worker runs: it sends reminders and retries, and releases unpaid seats.

## Outstanding

- Refunds are recorded after staff have returned the money. They are not sent to the gateway. Stripe and PayPal refunds are not reported back.
- Ticket money in another currency than the store's balance is not credited automatically. It is listed as a payment exception for the platform.
- Check-in needs a connection.
- `EventTicket.requiresApproval` is stored but nothing uses it.
- The dashboard loads all of a store's orders to compute its figures, which will slow down for large stores.

## Recommendations

Refunds through the gateway, offline check-in in the desktop app, a message to all ticket holders, limiting gate staff to their assigned events, calendar files, and several images per event.
