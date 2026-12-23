# Real Estate certification

Date: 2026-12-24. Scope: the Real Estate website, admin, agent and customer account, and the rent routes shared with Property Management.

**Result: certified for the workflows below, with the limits listed under "Not verified" and "Outstanding".**

## How it was tested

| Check | Result |
| --- | --- |
| `npm run test:real-estate`: 28 scenarios through the real API handlers and a real MongoDB with two companies | 28 passed on the final code |
| Same 28 scenarios on the code before this work | 0 passed. Six failed only because the module they test did not exist yet |
| Staff access suite, lead, listing and property routes | 491 calls on 46 routes, 0 failed |
| Blog suite (shares the inquiry API) | 26 of 26 |
| Role, theme, property management and dashboard suites | All pass |
| Real screens in a browser, isolated from the rest of the app, using the real page loaders and APIs | Landing, listings, property, account, dashboard, properties, inquiries, viewings and offers load. Guest inquiry, viewing request, agent confirmation, note and "mark sold" done by hand |
| Phone width (375 px) | No sideways scroll on landing, listings, property, inquiries and account |

Email was replaced by a recorder in every test. WhatsApp, SMS and payment gateways were not contacted.

## Scenarios

| Scenario | Test | Result |
| --- | --- | --- |
| 1 Publishing | A1, A3 | Draft hidden, published property appears and matches the record |
| 2 Inquiry | B1 to B5 | Saved, owner and agent told, visitor answered, reply recorded |
| 3 Viewing | C1 to C4 | Requested, confirmed, moved, canceled, reminded |
| 4 Rental application | D1 to D3 | An offer on a rental. No document upload |
| 5 Staff | E1, E2 | Agents see their own leads; the owner sees their changes |
| 6 Availability | A2 | Sold or rented closes inquiries, viewings and offers |
| 7 Payments | F1 to F4 | Books balance with two payments at once; receipt sent |
| 8 Isolation | G1, G2 | Neither company reads or changes the other's records |
| 9 Theme | Browser | Dark mode chosen in one place applies to admin and website |

## Routes

| Area | Paths |
| --- | --- |
| Website | `/site/[slug]` (landing), `/realestate/listings`, `/realestate/listings/[id]`, `/categories`, `/about`, `/contact`, `/helpcenter`, `/profile`, `/checkout`, `/privacypolicy`, `/termsofservice`. `/cart`, `/products`, `/returns`, `/shipping` and `/trackorder` redirect |
| Admin | `properties`, `properties/[id]`, `properties-inquiries`, `-showings`, `-offers`, `-agents`, `-categories`, `-locations`, `-reports`, `-media`, `-virtual-tours`, `-promotions`, `-testimonials`, `-faqs`, `-settings`, `-dashboard`, and `property-*` for tenancies |
| Public API | `POST /api/admin/inquiries`, `/showings`, `/offers`; `/api/properties/[id]/availability`, `/book`; `/api/site/[slug]/property-insights` (new) |
| Customer API | `/api/site/[slug]/me/properties-dashboard`, `/me/tenancy-actions`, `/me/owner-portfolio`, `/api/me/wishlist` |
| Staff API | `/api/admin/properties`, `/properties-agents`, `/inquiries`, `/showings`, `/offers`, `/property/*`, `/dashboard/real-estate/[slug]` |

## What was wrong and what changed

| Problem | Cause | Correction | Test |
| --- | --- | --- | --- |
| No screen could mark a property sold, rented, draft, for rent, featured or give it an agent | Three status fields, no control | `lib/properties/propertyStatus.ts`, controls on the property card | A1, A2 |
| Drafts opened by link; sold properties took inquiries | The page did not check status | `lib/properties/publicSearch.ts`, `resolveLeadListing` | A1, A2 |
| No filter for sale or rent, bedrooms, bathrooms, size, amenity, agent, keyword or sorting; category links found nothing | Filters missing, ids and slugs mixed up | Search rewritten, filter bar added | A3 |
| Landing contact form always failed | It sent fields the API does not accept | Sends an inquiry | B5 |
| Visitors were told a viewing was confirmed; nobody was notified; a guest's viewing sat in the owner's account | No request step, no notice, owner used as the customer | Request, confirm, notify (ADR-031) | C1 |
| Status updates offered values the database refuses | Route and enum disagreed | Enum and allowed steps aligned | C2 |
| Offers notified nobody and did not affect the property | Not connected | Notices, decisions, listing follows the deal | D1, D3 |
| A visitor could file a lead under another person's account or another company's property | Ids taken from the browser | Decided on the server | B2, D2 |
| Replies were marked sent when delivery failed | Result ignored | Only a delivered reply counts; failure returns 502 | B4 |
| "View details" on an inquiry led nowhere; no assignment, notes or history | Page did not exist | Details panel with all of them | B4 |
| Agents added by the business could not open any Real Estate page | They got a shop sales role | `real_estate_agent` role, own leads only, no finances | E1, E2 |
| Two rent payments at once lost one of them | Read, then write | Balance checked in the write | F1 |
| Rent invoices, visitors, unit assignment, stay booking and tenant fault reports returned errors | They used fields that do not exist | `lib/properties/tenants.ts` and corrected fields | F2 to F4 |
| Two guests could book the same nights | Checks did not conflict | Bookings for a property now conflict | F4 |
| Deleting a property with an offer failed | Linked records | Archived instead | A4 |
| Invented content: listing counts, average prices, agent sales, ratings, "Verified" badges, a sample agency's name, "Est. 2018" | Placeholders | Real figures or nothing | H2, H3 |
| WhatsApp buttons opened a placeholder number, or the platform's | Hard-coded | The business's number, or no button | Browser |
| Builder text did not reach the landing sections | Components ignored it | Every section reads it | H3 |
| The website header kept its own dark mode | Local state | Uses the global theme | Browser |
| Dashboard counted sold homes as unpublished and missed rentals | Read one of three fields | Uses the property stage | H1 |

## Scores

Judgement based on the tests above, out of 10.

| Area | Before | After | Why not 10 |
| --- | --- | --- | --- |
| Frontend functionality | 4 | 8 | Not yet seen in the full production build |
| Backend connectivity | 3 | 9 | Property inventory and vendors do not work |
| Admin functionality | 4 | 8 | No calendar view |
| Staff functionality | 2 | 8 | Existing agents need the new role |
| Customer experience | 3 | 8 | No document upload for applications |
| Two-way communication | 2 | 8 | Live delivery not verified |
| Data integrity | 4 | 9 | |
| Security | 5 | 8 | Reviewed for this vertical only |
| Theme integration | 6 | 8 | Admin tables keep some light-only accents |
| Overall readiness | 3 | 8 | |

## Not verified

- The full Next.js build. The development server needed more memory than the test machine has.
- Real delivery by email, WhatsApp, SMS and push, and live payment gateways.
- Load and page speed.
- The website builder's own screen. Its saved text was tested through the storefront renderer.

## Outstanding

1. Agents created before this change keep their old permissions. Set their job title to "Real Estate Agent", or give them a role.
2. Rental applications have no document upload. It needs private storage for identity papers.
3. Property inventory and vendors use tables that do not exist.
4. The desktop app must accept the two new viewing statuses (see `contracts/platform-parity-manifest.json`).

## Worth adding next, by value

1. Document upload for rental applications.
2. A calendar of viewings for agents.
3. Saved searches with alerts.
4. A public page for each agent.
5. Commission on closed deals, using the existing commission records.

Shared services were reused: notifications, email, WhatsApp, SMS, permissions, bookings, wishlist and the website builder. Nothing was rebuilt for Real Estate.
