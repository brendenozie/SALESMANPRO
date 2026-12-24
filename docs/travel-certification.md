# Travel & Tourism: audit and certification

2026-12-24. Verified by `npm run test:travel-business`: 29 checks through the real API routes, the real payment callbacks and a real local database, with invented stores and people and a pretend payment gateway.

Four different words are used below, and they are not the same:

- **Implemented**: the code exists.
- **Connected**: the screen, the API and the database agree on what is sent and stored.
- **Tested**: an automated check runs it through the real API and database.
- **Verified in a workflow**: it was exercised as part of the whole trip, from publishing to review.

## Architecture

```mermaid
flowchart LR
  W[Website: trips, booking form, signed link] --> PA["/api/site/[slug]/travel/*"]
  D[Admin: bookings and departures] & S[Staff: own bookings, trips they lead] --> AA["/api/admin/travel-*"]
  PA & AA --> B[lib/travel/bookings.ts: seats, status, history]
  PA & AA --> P[lib/travel/payments.ts]
  G[M-Pesa and Paystack answers] --> P
  B & P --> DB[(Booking, TourDeparture, TourPackage)]
  P --> L[Store balance and ledger]
  B & P --> Q[Message queue on the booking] --> C[Customer: email, WhatsApp, SMS]
  B & P --> N[In-app notices: admins, assigned staff, guide]
  K[Cron worker] --> B & Q
```

The rules are in [BUSINESS_LOGIC](architecture/BUSINESS_LOGIC_AND_INTEGRATIONS.md), "Travel and tours". The decision is ADR-035.

## What was wrong, and is fixed

### P0: could not do business, lost money, or showed private data

| Problem | Cause | Fix | Check |
| --- | --- | --- | --- |
| **A customer could pay by M-Pesa and stay unpaid** | The callback had nothing to match a trip to | Every attempt is recorded on the booking; the callback settles it | A1, D2 |
| **Money the platform collected for trips never reached the store** | No credit to the store's balance | Credited once, less commission; taken back on a gateway refund | A1, D1, D5 |
| **Signed-in customers' bookings were linked to a record that does not exist** | The account's id was stored as the customer record's id | Linked to the customer record, made on the first booking | F1 |
| **Supplier costs were sent to every visitor**, with view counts and staff notes | Whole records were passed to the browser | Public columns only | B1 |
| **Drafts could be opened by link, and were in the home page data** | No status check | Live packages only | B1 |
| **The home page contact form threw messages away** and said they were sent | It waited 1.5 seconds and showed success | Saved as an enquiry; the team is told | B5 |
| **Destinations could never be published or edited** | The form sent fields and a method the API does not have; pictures went to a missing address | Form rewritten around the real record | G1 |
| Verifying a payment returned the whole booking to anyone with its id | No proof of ownership | Needs the signed link; returns the customer's view | D1, F1 |
| Any refund cancelled the booking, even a small one | The screen always sent "cancelled" | Refunding and cancelling are separate | D5 |

### P1: broken or missing workflows

| Problem | Fix | Check |
| --- | --- | --- |
| `/travel/products/[id]` showed the same invented safari for every package; "Book Now" led to an empty page; the cart was a mock shop; the tracking page crashed | Real trips everywhere. The tracking page finds and manages a booking | B2, F1 |
| Package cards on the home page showed "KES 0" | Reads the package's own price | G2 |
| The home page showed invented trips, guides, reviews, an app, trip costs and a joke video | Sections show the store's records or stay hidden | G2 |
| Four builder sections never appeared on sites made with the builder | Section names match the builder's registry | G2 |
| Filters on the home page only showed an alert | Search, place, type, date, travellers, price and order are answered from real packages and departures | B2 |
| Nobody was told about a booking, payment or cancellation | In-app notices to admins, the person assigned and the guide, linked to the booking | A1, E1 |
| Customer messages were sent once and forgotten, whatever happened | Stored with the booking, retried, and marked sent only when a channel accepted them | F2 |
| Unpaid online bookings kept their seats for ever | Released after 30 minutes. Late money gets the seats back or raises an alarm | C4 |
| Customers could not pay a balance, ask for a change, or see a booking without an account | A signed link in every message | A1, D6, F1 |
| Staff could not be given a booking, and saw every booking or none | Assignment; own-record access; guides see the trips they lead | E1 |
| Changing or cancelling a departure left its bookings as they were | It moves, cancels or completes them, and tells the customers | E4 |
| A booking could go from any status to any other, for example completed before it started | One set of allowed steps | E2 |
| Promo codes made under Promotions could not be used on trips | Priced and used up by the server | B4 |
| Deleting a package deleted its departures and reviews and orphaned its bookings | Booked packages are archived | E3 |
| A destination on two packages disappeared from the first | Both are shown | B2 |
| Editing a traveller, expert, promotion or video failed or broke the list; deleting a traveller used the wrong id | Fixed | E3 for travellers; the others by reading and type checks only |
| Guests returning from the card page could be asked to sign in | The page is open; the booking needs its link | F1 |
| One deleted customer account hid every booking from the store, and showed zero on the dashboard | Accounts are looked up separately, so one may be missing | E5 |
| Reports counted refunded money as income and ignored money kept from cancelled trips | Counted as received less returned; a reminder lists refunds to settle | A1, D5 |

### P2

Travel screens that ignored dark mode. A travel blog screen that saved nothing (it now opens Blog & Content). A personal email address and phone number used as fallback contact details. Office addresses, awards, figures and refund policies invented for new stores. Bookings were near the bottom of the menu, with no way to staff or tasks. Jargon on the packages and bookings screens.

## Routes

| Area | Routes | State |
| --- | --- | --- |
| Website | `/travel/listings`, `listings/[id]`, `destinations/[id]`, `categories`, `checkout`, `trackorder`, `contact`, `about`, `profile`, `me/travel` | Connected. APIs tested |
| Website, same page under older addresses | `/travel/products`, `products/[id]`, `cart` | Connected |
| Website, the store's own policies | `helpcenter`, `privacypolicy`, `termsofservice`, `returns`, `shipping` | Connected |
| Admin | `travel-bookings` (bookings and departures), `travel-packages`, `travel-destinations`, `travel-users`, the dashboard | Connected. APIs tested |
| Admin | `travel-experts`, `travel-promotions`, `travel-virtual-tours`, `travel-testimonials`, `travel-experiences`, `travel-settings`, `travel-inquiries` | Connected by reading the code. Not tested end to end |
| Admin, redirect | `travel-blog` to `blogs` | Connected |
| Public API | `packages`, `bookings`, `bookings/manage` (new), `bookings/verify`, `bookings/[bookingId]/cancel`, `reviews`, `me/travel` | Tested |
| Admin API | `travel-bookings`, `travel-departures`, `manifest`, `travel-packages`, `travel-users`, `destinations`, `dashboard/travel` | Tested |

## Integration matrix

| Workflow | Website | API | Database | Admin | Staff | Customer told | Verified in a workflow |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Publish a package | Yes | Yes | Yes | Yes | – | – | Yes (A1) |
| Book and pay a deposit | Yes | Yes | Yes | Yes | Yes | Yes | Yes (A1) |
| Pay the balance | Yes | Yes | Yes | Yes | Yes | Yes | Yes (A1) |
| Request, confirm, then pay | Yes | Yes | Yes | Yes | Yes | Yes | Yes (D6) |
| Assign and lead a trip | – | Yes | Yes | Yes | Yes | – | Yes (A1, E1) |
| Messages both ways | Yes | Yes | Yes | Yes | Yes | Yes | Yes (A1) |
| Leave, report a problem, finish | – | Yes | Yes | Yes | Yes | Yes | Yes (A1) |
| Cancel and refund | Yes | Yes | Yes | Yes | Yes | Yes | Yes (D5) |
| Change or cancel a departure | – | Yes | Yes | Yes | Yes | Yes | Yes (E4) |
| Review | Yes | Yes | Yes | Notice | – | Invited | Yes (F4) |
| Enquiry | Yes | Yes | Yes | Yes | – | No | Partly (B5): replies are not tested |
| Reports | – | Yes | Yes | Yes | – | – | Yes (A1, D5) |

## Staff roles

No new roles were needed. **Receptionist** runs the booking desk, **Service Technician** (own records) fits a guide, **Customer Support** reads bookings, **Accountant** records payments and refunds, **Store Manager** does everything.

## Gaps

| Item | Kind | Note |
| --- | --- | --- |
| Sending a refund from the dashboard | Improvement | Staff return the money, then record it. A refund made in Paystack is picked up by itself |
| Vehicles, drivers and rooms per departure | Improvement | Notes on the departure hold them today. Transport has its own module, not linked |
| Traveller documents and emergency contacts | Improvement | Needs private storage for identity documents |
| Availability calendar | Optional | Departures are a list |
| Different deposits or refund rules by date | Optional | The policy is text; staff decide |

## What was tested

**In the test suites**

| Suite | Result |
| --- | --- |
| Travel, end to end (`npm run test:travel-business`) | 29 of 29 |
| Staff access to every admin API | 566 routes, 5,594 calls. Six timed out while the computer was busy and passed when run again. One used a gym session as its sample trip; the sample was corrected |
| Card payment notices (Paystack signatures) | 11 of 11, one after a repeat for the same reason |
| Event tickets, which share the settlement code | 27 of 27, seven after a repeat |
| Routes open to the public | 15 of 15, three after a repeat |
| Route access; destination links; live editing | Passed |
| Theme gate | 51 of 53. Both failures are in the healthcare theme and were there before |
| Editable fields; store packages | 73 of 97 and 16 of 20, the same as before this work |
| Phone menu | Travel is right. The suite stops earlier, at the contracts folder, as it did before |

**By hand in a browser**, on a local copy with two invented trips: the home page, trip list, trip page with live price, booking with the gateway switched off, and the customer's booking page; then, as the owner, the dashboard, destinations, packages, the booking list, assigning a guide, and recording a part payment, which confirmed the booking and left the right balance. Light, dark and phone width were checked on both sides. This found four faults the automated checks had missed: the deleted account row above, buttons cut off on narrow package cards, a label spilling out of a dashboard card, and unclear wording.

**Not tested:** real M-Pesa, Paystack, email, WhatsApp and SMS; uploading pictures to real storage; a production build; the desktop and mobile apps; page speed; screen readers.

## Scores

These are judgements, not measurements. "Before" comes from reading and running the code as it was. Marks are lost for whatever was not tested.

| Area | Before | Now | Why not higher |
| --- | ---: | ---: | --- |
| Public website | 25 | 84 | Seen with two sample trips, not a full catalogue |
| Booking experience | 20 | 86 | Seat release depends on the worker running |
| Administrator functionality | 40 | 86 | Five smaller screens (experts, promotions, videos, testimonials, listings) not clicked through |
| Staff functionality | 20 | 84 | No vehicles, drivers or rooms per departure |
| Frontend and backend integration | 30 | 87 | Some older admin screens checked by reading only |
| Database integrity | 40 | 87 | Prices are plain numbers, like the rest of the platform |
| Payments | 25 | 80 | Pretend gateway; refunds are recorded, not sent |
| Notifications | 15 | 82 | No real delivery tested |
| Customer and staff communication | 20 | 82 | Replies to enquiries go by email, outside the booking |
| Security and permissions | 35 | 89 | Automated checks, not an outside review |
| Responsive design | 60 | 80 | Checked at one phone width |
| Global theme | 55 | 85 | Not every page seen in dark |

## Risks that remain

| Risk | What to do |
| --- | --- |
| Gateways and message channels have only met pretend ones | Make one small real booking with a deposit, a balance and a refund before announcing |
| Held seats, message retries and M-Pesa rechecks stop if the cron worker stops | Watch the worker |
| A refund is recorded by hand, so it can be recorded and never sent | The dashboard lists cancelled trips that still hold money; reconcile monthly |
| Existing bookings keep whatever history they had | They still settle and open (D8); older ones may lack a contact email |

## After deploying

1. Run `npx prisma db push`. It adds optional fields and indexes; no data changes.
2. Redeploy the workers: releasing seats, retrying messages and rechecking M-Pesa run there.
3. Stores that could not publish destinations should open Destinations and press Publish.
4. "Bookings & Departures" is still on the Ghuba Pro plan while packages are on Starter, so a Starter store can receive bookings it cannot open from the menu. That is a pricing decision and was not changed.
