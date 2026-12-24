# Media & Entertainment: audit and certification

2026-12-24. Verified by `npm run test:media-business`: 25 checks through the real API routes, the real payment callback and a real local database, with invented stores and people and a pretend payment gateway.

The home page, item page, library and video screen were also looked at in a browser, in light and dark and at phone width, using the real components with sample answers. **The assembled site was not opened in a browser**: the development server did not finish compiling the page that bundles every theme. Open one media store on a build before release.

## Which business models are supported

| Model | Supported | How it earns |
| --- | --- | --- |
| Video on demand | Yes | One-off price per video or album, or membership |
| Digital publisher | Yes, through the blog module | Paid articles, membership, sponsors |
| Podcast and audio | Yes | Paid episodes with a server-cut preview, membership |
| Photo and gallery | Yes | Paid galleries, membership |
| Production company, creator | Portfolio, enquiries and goods | Enquiries go to staff; goods use the normal cart |
| Live events, cinema | Through the events module | Tickets |
| Live streaming, adverts between videos, creator payouts | No | Not built, and not claimed on the site |

The store picks its model with the media profile (`lib/media/mediaProfile.ts`), which decides the admin menu, the website menu and the catalogue tabs.

## What was wrong, and is fixed

### P0: could not do business, lost money, or showed private data

| Problem | Fix |
| --- | --- |
| **No video could be uploaded.** The screen sent a status that does not exist, so every upload failed and left an empty album. No screen could publish a video either | Upload, publish, unpublish, price, replace and delete, one button each |
| **No podcast episode could be uploaded**: audio was refused by the server. Edit, delete and "Live" used a missing id, and choosing a category broke saving | Fixed |
| **M-Pesa for content and memberships failed for every store on the platform's own payment setup** (the default) | Uses the platform's keys. The store's share goes to its balance, once, when the payment is confirmed |
| One card payment reference could activate any number of memberships | A payment buys one thing, in the right currency, whether it was an order, an item or a membership |
| A paid album played free through an item that showed it | The price follows the album |
| `GET /api/admin/photos` and `/api/admin/schedule` returned every store's photos and drafts, and the schedule could edit any store's items | Limited to the caller's store |
| Paid podcast recordings, and unreleased episodes, were in the source of every store's home page | Sent only after the access check |
| Editors were refused by the upload APIs, although their role allows publishing | Opened to people with `cms.publish` |

### P1: broken or missing workflows

| Problem | Fix |
| --- | --- |
| Buyers' payments page always failed, and the library failed for anyone who bought an article or library item | Fixed |
| Gallery cards led to "not found", so galleries could not be seen or bought | Galleries open, with a viewer |
| Videos and galleries had no price, so they could not be sold | Price on videos, galleries and library items |
| Scheduled items never went live | They open by themselves at their time |
| Taking an item down could leave it on the website | Fixed |
| Like did nothing, "Saved" and "Watched" could not be filled, video views were never counted | Kept per person, shown in the library, counted once a day |
| The home page showed invented articles, categories, IT-company text, reviews ("500+") and FAQs whenever a section was empty | Sections show the store's own records or stay hidden |
| Text set in the website builder did not reach the sections, and the reviews section showed a second banner | Every section takes its title and text from the builder |
| The home page form said "Message Transmitted" even when sending failed | A working newsletter signup that reports the real result |
| Footer links led to pages that do not exist; About claimed "12M+ streams"; Categories claimed "+2.4k active" | Real links and the store's own words |
| Staff could be added in a way that gave them no access | The menu opens the Staff Directory |
| The task board could not give work to anyone, and staff could not open it | Assign, notify, move, notify back |
| Members were counted by payment, and renewing early lost the days left | Counted by person; early renewal adds up |

### P2

White text on white fields in light mode. Dark-only customer pages. Actions visible only on hover, so not on a phone. Errors swallowed in silence on six admin screens. A failed photo upload saved an address that only worked in that browser. New sponsors appeared as a blank card. The video player had no seek bar, volume or full screen. Deleted albums stayed listed for a minute. Views added up likes, carts and page views.

## Routes

| Area | Routes | State |
| --- | --- | --- |
| Website | `/site/[slug]`; `/media/products`, `/media/products/[id]`, `/media/categories`, `/media/subscriptions`, `/media/dashboard`, `/media/about`, `/media/contact`, `/media/checkout`, `helpcenter`, `privacypolicy`, `termsofservice`, `returns`, `shipping`, `trackorder` | Working |
| Website, redirects | `/media/cart` to checkout, `/media/profile` to the library. Articles and episodes open under `/blog` | Working |
| Admin | `media-content`, `media-videos`, `media-gallery`, `podcast`, `media-schedule`, `media-featured-picks`, `media-subscriptions`, `media-sponsors`, `media-analytics`, `media-library`, `tasks`, `inquiries`, `staff-members`, `blogs`, `categories`, `website-builder` | Working |
| Admin, redirects | `media-users`, `media-dashboard`, `media-articles` | Working |
| Admin API | `videos`, `videos-albums`, `photos`, `photos-albums`, `content`, `podcasts`, `media-featured-picks`, `media-subscriptions`, `media-analytics`, `media-profile`, `media/rights`, `sponsors`, `tasks` | Tested |
| Public API | `/api/content/access`, `checkout`, `stream`; `/api/site/[slug]/media`, `media/subscriptions`, `me/content`, `me/purchases`, `newsletter/subscribe`; `POST /api/admin/inquiries` | Tested |

## How information travels

| Action | Stored in | Seen by | Message |
| --- | --- | --- | --- |
| Publish, unpublish, schedule | `Video`, `Content`, `PhotoAlbum`, `Podcast` | Website at once, or at its time | None |
| Buy an item | `ContentAccess` | Library, Memberships & Sales, dashboard, store balance | Store admins; receipt to the buyer |
| Join or renew | `ContentAccess` | The same, with the end date | The same |
| Cancelled payment | `ContentAccess` | The buyer's page says so; Memberships & Sales | None |
| Like, save, watch | `ProductInteractionEvent`, `Video.views` | Library, analytics | None |
| Enquiry | `Inquiry` | Enquiries | Store team |
| Newsletter signup | `NewsletterSubscriber` | Newsletter in the blog studio | None |
| Give a task, move a task | `Task` | The person it was given to; managers | The person; the manager |

## Website builder

Eleven sections can be moved, hidden, copied and edited: banner, categories, editor's picks, latest releases, videos, articles, memberships, reviews, partners, newsletter, questions. **Memberships** and **Partners** are new, because plans and sponsors could be created but were shown nowhere on the home page. Inside the builder an empty section shows a sample, so it can be found. Sites that already saved their sections keep them; add the two new ones from the builder.

## What was tested, and how

| Scenario | Result |
| --- | --- |
| 1. Publish content | Passed (A1 to A6) |
| 2. Staff publishing | Passed (B1): editor publishes, author looks, cashier refused, owner sees the work and whose it is |
| 3. Customer interaction | Passed (C1, C2) |
| 4. Paid content | Passed (D1 to D6), including a forged "paid" callback, a cancelled payment and a double click |
| 5. Membership | Passed (E1, E2) |
| 6. Media management | Passed (A1 to A3): replaced and removed files, no leftovers. Uploading to real storage was not exercised |
| 7. Support | Passed for the enquiry reaching staff (C2). Customers get replies by email, not on the website |
| 8. Two companies | Passed (G1): eight lists and eleven changes refused |
| 9. Theme | Passed by looking: the home page and item page follow the light and dark setting. No local switch. Changing the theme without a reload was not tried |
| 10. Failure recovery | Passed for payments, bad input, signed-out and unauthorized calls |

Other suites: staff API access (565 routes, 5,577 calls; 8 timed out under load and passed when run again), route access 21 of 21, staff permissions 32 of 32, older media audit passed, theme gate 51 of 53. The two theme failures are in the healthcare theme and were there before. Event ticketing 27 of 27 (one check needed a clean database), articles 26 of 26.

Not tested: real M-Pesa, Paystack, email and WhatsApp; uploading to real storage and converting video; a production build; page speed; screen readers; clicking through the admin screens.

## Scorecard

Marks are lost for what was not tested.

| Area | Score | Why not higher |
| --- | ---: | --- |
| Public website functionality | 84 | Assembled site not opened in a browser |
| Content discovery and presentation | 85 | The catalogue reads the newest 200 of each kind |
| Media management | 82 | Real uploads and video conversion not exercised |
| Customer interaction | 82 | No comments or ratings on videos |
| Administrator functionality | 82 | Not clicked through |
| Staff functionality | 88 | |
| Frontend and backend integration | 88 | |
| Database integrity | 88 | Prices are plain numbers, like the rest of the platform |
| Payments and subscriptions | 80 | Pretend gateway; refunds are recorded, not sent; no card form |
| Notifications and communication | 80 | Delivery through real gateways not tested |
| Security and permissions | 90 | Checked by automated tests, not by an outside review |
| Responsive design | 80 | One page seen at phone width |
| Global theme integration | 84 | Two pages seen in dark |
| Performance and reliability | N/A | Not measured |

**Overall: 84.** Ready for a trial with one store after the check above.

## Left for later

| Item | Priority | Note |
| --- | --- | --- |
| Sending a refund to the gateway from the dashboard | P2 | Staff return the money themselves, then record it under Memberships & Sales, which ends access. A refund made in Paystack is picked up by itself |
| Card payment form | P2 | The API is ready and tested; no page offers it |
| Comments and ratings on videos | P3 | Articles have comments |
| Continue watching from where you stopped | P3 | "Watched" lists items, not positions |

## After deploying

1. Run `npx prisma db push`. It adds optional fields and one index; no data changes.
2. Redeploy the workers: the M-Pesa recheck uses the new settlement code.
3. Ask stores with videos stuck as drafts to open Videos and press Publish.
