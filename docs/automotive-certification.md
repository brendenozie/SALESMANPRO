# Automotive: audit and certification

2026-12-24. Verified by `npm run test:automotive-business`: 31 checks through the real API routes and a real local database, with invented dealerships and people. Checks marked "both" ran once for each theme. Both websites and the admin were also used by hand in a browser.

Four different words are used below, and they are not the same:

- **Implemented**: the code exists.
- **Connected**: the screen, the API and the database agree on what is sent and stored.
- **Tested**: an automated check runs it through the real API and database.
- **Seen**: it was used by hand in a browser on a local copy.

## A. Architecture

```mermaid
flowchart LR
  T1[Theme 1: automotive@v1] & T2[Theme 2: automotive-2@v1] --> C[components/site/automotive: list, vehicle, forms, account]
  C --> PA["/api/site/[slug]/automotive/*, me/automotive"]
  A[Admin: vehicles, enquiries, test drives, deals] & S[Staff: own leads and deals] --> AA["/api/admin/automotive/*, offers, showings, inquiries"]
  PA & AA --> V[vehicleStatus.ts: one stage per vehicle]
  PA & AA --> D[deals.ts: hold, sell, release, payments]
  PA & AA --> L[lib/properties/leads.ts: enquiries and test drives]
  V & D --> DB[(marketplaceListings, OfferContract)]
  L --> DB2[(Inquiry, Showing, Client, Task)]
  D & L --> N[Customer: email, WhatsApp, SMS. Team: in-app notices]
  DB --> G[Ghuba listings]
  K[Cron worker] --> N
```

A vehicle is one `marketplaceListings` record, so the website, the admin and Ghuba show the same thing. It has one stage: draft, being inspected, on sale, reserved, sold or archived. Only `deals.ts` moves it by selling, and it changes the deal and the vehicle in one transaction (ADR-036). The two themes have their own header, footer, home page and look, and share the list, vehicle, form and account components.

## B. Routes

| Area | Routes | State |
| --- | --- | --- |
| Website | `/automotive`, `listings`, `listings/[id]`, `categories`, `trade-in`, `financing`, `service`, `services`, `contact`, `about`, `privacy`, `terms` | Seen on both themes |
| Website, needs sign-in | `profile` | Seen on both themes |
| Website, shop addresses kept for old links | `cart`, `checkout`, `products`, `products/[id]`, `trackorder`, `returns`, `shipping`, `helpcenter`, `privacypolicy`, `termsofservice` | `cart`, `products` and `checkout` lead to the vehicles; the rest show the dealership's own policies |
| Public API | `automotive/vehicles`, `requests`, `reserve`, `rental-booking`, `service-booking`, `me/automotive`, `me/automotive/saved`; `inquiries` and `showings` for visitors | Tested |
| Admin | dashboard, `vehicles`, `inquiries`, `showings`, `offers` (deals, trade-ins, financing) | Tested, and seen |
| Admin | `appointments` (workshop and rentals), `job-cards`, `quotations`, `tasks`, `staff-members` | Shared with other businesses. Menu links checked; not clicked through for a dealership |
| Admin API | `automotive/{status,recon,margins,trade-ins,financing,leaderboard,consumer-history,service-reminder,deals/[offerId]/payments}`, `offers`, `showings`, `inquiries`, `my-market-place`, `post-market-list`, `dashboard/automotive` | Tested |
| Staff | The same admin pages, limited by role and to their own leads | Tested, and seen |

## C. The two themes

| | Theme 1, Car Dealership | Theme 2, Car Dealership 2 |
| --- | --- | --- |
| Look | Full-screen photograph, blue, header over the picture | Contact bar above the header, amber, picture beside the text |
| Home search | Location, type, make, top price | Type, make, location |
| Home sections | Hero, featured, how it works, by type, locations, latest, videos, average prices with a payment calculator, reviews | The same nine, in its own design |
| Problems found only here | Menu unreadable over the dark picture in light mode; menu wrapped at laptop width; fixed WhatsApp number | Its own dark mode switch; header stayed pale in dark mode until scrolled; footer looked for a logo field that does not exist; newsletter form that did nothing |
| Phone, tablet, laptop | Seen at 375, 768 and 1280 pixels, no sideways scrolling | The same |
| Checks that ran on it | A1, B1, B2, C1, C3, C4, D1, E1, H1 | The same nine, separately |

## D. Website: what was wrong, and is fixed

| Problem | Fix | Check |
| --- | --- | --- |
| The vehicle list page crashed | Rebuilt on one public vehicle search | B2 |
| Drafts and vehicles still being inspected were public | Public only when on sale or reserved | B1 |
| Home search, sort and filters did nothing, in both themes | They open the list with the filters in the address | B2, seen |
| The "featured" feed only found vehicles priced at zero. This affected every shop | A missing price limit is no longer read as zero | B3 |
| The test drive form sent a time the server could not read | A date and a time; past dates are refused | A1, seen |
| Share, save and message buttons did nothing; saved vehicles were lost | They work; saved vehicles stay on the account | F2 |
| Trade-in and financing had no page | Pages, forms and a payment calculator | C1, seen |
| Both home pages showed invented places, prices, reviews and claims | They show the dealership's records or hide the section | H1 |
| New dealerships were given claims such as "0% APR" and "7-day return policy" | Removed from the starting text | H2 |
| On phones the bottom menu and the vehicle's action bar were on top of each other | The vehicle page keeps only its own bar | Seen |

## E. Admin and staff

| Problem | Fix | Check |
| --- | --- | --- |
| Four screens wrote a vehicle's status in four ways; "Archived" could not be saved | One stage | D5 |
| A sale left the vehicle on sale, and other buyers were not told | Selling the last unit closes other offers, cancels its test drives and tells those customers | D1, D2 |
| No way to record a deposit, balance or refund | A payment list on each deal, with what is still owed. Handing over an unpaid vehicle needs a second tick | D3, seen |
| Job cards and history entries failed without saying so | Repaired | A1 |
| The dashboard counted shop orders, so it always showed no sales | Counts deals and recorded payments | A1, seen |
| "View" on an enquiry opened a missing page | Opens the enquiry; staff can assign, reply and set a follow-up, which becomes a task | C2, F2 |
| Saving the vehicle form could put a sold vehicle back on sale | The form never changes the stage | D5 |
| No dealership jobs among the staff roles | Sales manager, sales representative, test drive coordinator, stock officer | E1 |

**Staff limits, checked on the server:** a sales representative sees and changes only their own leads and deals, and is refused margins and staff records. Vehicle status needs product permissions; margins need finance permissions.

## F. Website to admin

| Customer does | Staff see | Changes | Customer sees | Verified |
| --- | --- | --- | --- | --- |
| Asks a question or for a quote | Enquiries | `Inquiry`, `Client` | Reply, and the thread in their account | C2 |
| Asks for a test drive | Test drives, "Requested" | `Showing` | Confirmed, moved, cancelled; a reminder the day before | A1, F1, seen |
| Asks to reserve | Deals, "To confirm" | `OfferContract`. The vehicle is not held yet | Reference number, then the decision | A1, D1, seen |
| Pays the dealership | Staff record it | The vehicle becomes reserved; the website shows it at once | Receipt message | D3, seen |
| Collects the vehicle | Handover list, then "Complete the sale" | Vehicle sold and off the website and Ghuba | Message; the sale in their account | A1, seen |
| Offers a trade-in, asks for financing | Deals, own tabs | `TradeInAppraisal`, `FinancingApplication` | The estimate or decision | C1 |
| Rents a vehicle | Workshop and rentals | `ServiceBooking`. Dates cannot overlap | Confirmed by staff | C4 |

## G. Communication

- **Customer to staff**: in-app notices to administrators and the assigned person. Repeats within a short time are joined, and bots are ignored (C2).
- **Staff to customer**: replies, confirmations, changes, payments, decisions and handover are sent and kept with the record, so the account page shows them (A1, C1).
- **Automatic**: the day before a test drive, and when a service is due. Service reminders used to go to the dealer's own contact and were marked done when nothing had been sent (F1).
- **Not proven**: delivery by a real email, WhatsApp or SMS provider.

## H. Kept apart from shops

| Rule | How |
| --- | --- |
| No cart | No "Add to cart", no cart in the phone menu; `/cart` leads to the vehicles. Digital downloads appear in the account only if the customer has some |
| A request is not a reservation, and a reservation is not a sale | Three separate states, and the page says which |
| Listed price is not income | Income is only what staff recorded as paid |
| No shop orders | Deals never create a `CustomerOrder` (ADR-036) |
| Parts shops stay shops | `isVehicleBusiness` leaves them out (G1) |

## I. What changed

New: `lib/automotive/`, the shared website components, the deal screen, five website pages, four API routes, four staff roles, the test suite. Shared code touched: `lib/properties/leads.ts` (property businesses keep their wording and rules), `productsByFlag`, the category picker's empty message, the phone menu. No packages were added and no Automotive theme switch exists.

Database: optional fields on `Inquiry`, `OfferContract`, `TradeInAppraisal` and `FinancingApplication`. Nothing has to be moved.

## J. Test results

**Passed**

| Suite | Result |
| --- | --- |
| Automotive, end to end (`npm run test:automotive-business`) | 31 of 31 |
| Staff access to every admin API | 570 routes, 5,609 calls. Routes that timed out while three groups shared the computer passed when run again. The new payments route was missing from the suite and was added |
| Property leads, which share code | 28 of 28 |
| Travel; media; service listings | 29 of 29; 28 of 28; 4 of 4 |
| Staff roles; theme gate | 32 of 32; 53 of 53 |
| Routes open to the public | 15 of 15, one after a repeat for the same reason |
| Route access; destination links | 21 of 21; 9 of 9 |
| Type check | Clean for the files in use. Errors remain in unused files and in older code outside this work |

**Failed, and not from this work**

| Suite | Result |
| --- | --- |
| Service providers | 47 of 48. H1c calls an admin route by an address outside `/api/admin`, where the business is not looked up, so it gets 404 instead of 403. The route is right; the test needs its real address |
| Phone menu | Stops at a folder comparison before the dealership checks, as it did before |

**Seen in a browser**, on a local copy with two invented dealerships: both home pages, the vehicle list, the vehicle page, a test drive request, a reservation, the account page, light and dark, three widths. Then as the owner: the reservation arriving, a deposit, the vehicle changing to reserved on the website, the handover list, the sale, the vehicle leaving the website, the vehicle list, test drives and enquiries. Then as a sales representative: the shorter menu, no unassigned leads, margins refused.

**Not tested:** real email, WhatsApp and SMS; uploading pictures to real storage; a production build; the desktop and mobile apps; page speed; screen readers; the live website editor by hand.

## K. Gaps

| Item | Kind | Note |
| --- | --- | --- |
| Paying a deposit online | Improvement | Staff record money they received. Online payment needs the gateway settlement travel and media use |
| Customer identity and logbook documents | Improvement | Needs private storage. The handover list records that they were checked |
| Enquiry form wording on Ghuba | Improvement | Works, but is worded for any product |
| Reports and quotation prefill | Not verified | Shared screens, not tried for a dealership |
| Vehicle categories | Setup | A dealership chooses its categories before adding a vehicle; the form now says so |

## L. Scores

These are judgements, not measurements. Marks are lost for whatever was not tested.

| Area | Score | Why not higher |
| --- | ---: | --- |
| Automotive architecture | 88 | Test drives and enquiries share code with property under property names |
| Theme 1 functionality | 86 | Seen with six sample vehicles |
| Theme 2 functionality | 86 | The same |
| Vehicle discovery | 87 | Speed not measured with a large stock |
| Vehicle detail pages | 87 | Sample pictures; no video or 360 view tried |
| Customer interactions | 87 | Two forms used by hand on each side; the others by API |
| Enquiry management | 85 | Replies not delivered by a real provider |
| Test-drive management | 86 | No calendar view |
| Reservations and sales | 88 | No online deposit |
| Admin dashboard | 83 | Figures checked for one sale |
| Staff workflows | 84 | One of the four roles used by hand |
| Backend connectivity | 89 | Quotations and reports not tried |
| Database integrity | 88 | Prices are plain numbers, like the rest of the platform |
| Customer communication | 80 | No real delivery tested |
| Ghuba integration | 82 | Tested by API; the mobile app was not run |
| Ecommerce separation | 92 | |
| Responsive experience | 84 | Three widths, no real phone |
| Global theme integration | 86 | Not every page seen in dark |
| Security and tenant isolation | 88 | Automated checks, not an outside review |
| **Overall readiness** | **86** | Ready for a pilot dealership once one real message and one full sale are confirmed |

## After deploying

1. Run `npx prisma generate`, then `npx prisma db push`. It adds optional fields; no data changes.
2. Redeploy the workers: test drive and service reminders run there.
3. Dealerships whose website still shows the old invented claims should edit that text in the Website Builder. Text they already saved is not changed.
