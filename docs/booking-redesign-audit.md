# Booking, Barbershop and Dry Cleaning: redesign audit (2026-12-26)

Three versions are compared: the **original** designs (before commit `8d8a66d5b`), the **rewrite** in that commit, and the websites **now**. All three ran on the same local test server. How the code is laid out: [booking-appointments.md](booking-appointments.md).

## What went wrong

The rewrite connected the websites to the real booking engine, which the originals never were. But it drew Barbershop and Dry Cleaning from one shared set of sections (`themeKit.tsx`) that differed only in borders and type. Three trades ended up with one layout. The originals looked right and told visitors things that were not true.

So: **the original designs are back, and every fact in them now comes from the business.** Only code without an appearance is shared.

| Area | Original | Rewrite | Now |
| --- | --- | --- | --- |
| Visual identity | Strong and different per trade | One skeleton in three skins | Original look, drawn by each theme itself |
| Hero | Full-screen photo, booking card | Smaller, plainer | Original composition. The card uses the live diary |
| Navigation | Dead links (`/order`, `/academy`, `/team`), white on white in light mode | Working, plain | Original style, working links, readable in both modes |
| Content order | Marketing first | Same order everywhere | A different order for each trade |
| Services | Photo cards, `$` prices, sample services when empty | Lists | Original cards with real prices, lengths and categories |
| Booking | Four fixed times that ignored the diary | Live times | Live times in the original card |
| Mobile | Blank sections until an animation ran | Fine | Nothing hidden before it moves. No sideways scroll |
| Admin link | Hours, team, gallery and figures were made up | Connected | Connected, plus garments, collection and tracking |

Invented content removed for good: "150.7K rituals", "4.9 from 2,400+ garments", "Top 1% master barbers", "GreenEarth", press names, sample reviews, made-up plans and discounts, "Systems operational".

---

## 1. Booking & Appointments

![Original](images/booking-redesign/booking-1-original.jpg)
![Now](images/booking-redesign/booking-3-now.jpg)

1. **Original:** a clear stepped "ticket" beside the headline, quick service buttons, a search-first service finder. Wording from a software company: "Built for modern scaling", "Start Free Trial".
2. **Rewrite:** correct data and honest text, with a flatter hero and plain cards.
3. **Improved by the rewrite:** live times, staff, hours, map, reviews, dark mode in every section.
4. **Regressed:** the ticket, the photo frame, the finder and the midnight-blue help desk.
5. **Was missing:** choosing a professional.
6. **Navigation problems:** "Sign up" was the main button of a booking website. It is now "Book now".
7. **Backend problems:** the original sent prices and made-up times in the link.
8. **Broken journey:** the original led to times the diary did not have.
9. **Mobile:** the original header hid the booking action. It is now under the headline.
10. **Recommended and done:** ticket in four steps with the professional optional, finder with search and categories, people with the services they do.
11. **Where:** `BookingsLayout/`: `HeroSection` (ticket), `MessagesSection` (finder), `TeamSection`, `FAQsSection`, `parts.tsx`.
12. **Remaining:** none specific to this theme.

## 2. Barbershop

![Original](images/booking-redesign/barbershop-1-original.jpg)
![Rewrite](images/booking-redesign/barbershop-2-rewrite.jpg)
![Now](images/booking-redesign/barbershop-3-now.jpg)

1. **Original:** black and white photograph, heavy capitals against gold serif italics, "Book the Chair", tall service photographs, a portfolio wall and a scoreboard. Unmistakably a barbershop.
2. **Rewrite:** a price list and text blocks. It could have been any trade.
3. **Improved by the rewrite:** real services, barbers, hours, map and reviews.
4. **Regressed:** all of the identity above.
5. **Was missing in the original:** the barbers themselves, hours, directions.
6. **Navigation problems:** links to pages that did not exist. White header text on a white background in light mode.
7. **Backend problems:** the portfolio always showed the same stock photos. It now reads the Gallery in the dashboard.
8. **Broken journey:** no way to choose a barber. Each barber now has a "Book Otieno" button that opens the booking with them chosen.
9. **Mobile:** 20 screens long. Photos are now shorter and the portfolio is two across.
10. **Recommended and done:** all of the above.
11. **Where:** `BarbershopBookingsLayout/`: `parts.tsx` (`BookPanel`, `Drawer`), `TeamSection`, `StyleGallerySection`, `VisitSection`.
12. **Remaining:** before-and-after pairs are not supported by the Gallery, and there is no public walk-in queue on the home page.

## 3. Dry cleaning

![Original](images/booking-redesign/drycleaning-1-original.jpg)
![Rewrite](images/booking-redesign/drycleaning-2-rewrite.jpg)
![Now](images/booking-redesign/drycleaning-3-now.jpg)

1. **Original:** a fresh, premium look with a numbered pickup card and photo price tags. It ordered one item at a time and promised free pickup, insurance and certified solvents for every business.
2. **Rewrite:** a booking page with different words.
3. **Improved by the rewrite:** true prices and turnaround.
4. **Regressed:** the pickup card, photo cards, category filter.
5. **Was missing in both:** quantities, several garments in one order, collection or drop-off, tracking.
6. **Navigation problems:** no way to find an order. "Track order" is now in the header.
7. **Backend problems:** garment tickets had room for garments, but nothing from the website reached them.
8. **Broken journey:** a customer with two suits and a duvet had to book three times.
9. **Mobile:** the order bar follows the price list, so the total is always in view.
10. **Recommended and done:** a garment basket, collection or drop-off, tracking in the customer's words, a message form with topics.
11. **Where:** `DrycleaningBookingsLayout/`: `parts.tsx` (`OrderProvider`), `HeroSection` (order card), `MessagesSection` (price list), `OrderTrackingSection`. Backend: `/api/services/quote`, `/api/shop/serviceOrders`, `lib/services/jobCardSync.ts`. Models: `ServiceBooking`, `ServiceBookingItem`, `ServiceJobCard`. No schema change.
12. **Remaining:** the agreed return time does not hold a place in the diary, so several returns can fall in the same hour.

Added after the first version of this report: collection areas with fees (Settings, Booking Policies), and a return time the customer chooses at checkout. Both are covered by tests G4 and G5. Both were then clicked through in a browser on a production build.

---

## New for businesses

- **Settings, Booking Policies, "Where customers can be served".** A dry cleaner who does not collect, or a barber who does not make visits, turns that off. The website, the checkout and the server all follow it. Everything stays on until changed.
- **Gallery** photos fill the portfolio.
- Every heading, text, button and photo of every section can be edited in the website builder. Section ids did not change, so published websites keep their sections and order. A dry cleaner who published earlier can add "Order Tracking" in the builder.

## How it was tested

On a local server with a disposable database and three made-up businesses. A real browser did the customer's part, and the API was called as the owner, staff and a second business.

| Journey | Result |
| --- | --- |
| Booking: service, chosen professional, tomorrow, time, details, pay later (desktop) | Confirmed. The owner and the chosen professional see it, the colleague does not |
| Barbershop: "Book Kevin", service, day, time, details (phone) | Confirmed with that barber |
| Dry cleaning: 2 suits and a duvet, collection, address and stain note (phone) | One order, KES 2,600. The owner sees garments, address and note |
| Same order: checked in, washing, pressing, ready | The garment ticket has both garments. The customer sees each step |
| Collection without an address | Refused with a message |
| Tracking with the wrong phone number, or from another business | Refused |
| Collection switched off in the settings | The website changes to drop-off, and the server refuses collection |
| Closed day, full day and a failed lookup in each booking card | A clear message, and "Try again" brings the times back (seen on Barbershop and Dry cleaning) |
| Tampered prices, another business's service in the basket, ten people for two places | Covered by `npm run test:bookings`: 22 of 22 |
| Settings screen: areas Kilimani 200 and Karen 450, free from 5,000, online visits off | Saved, and the checkout follows it |
| Dry cleaning: 2 suits, collection in Kilimani, chosen return time (phone) | KES 1,800 + 200 = 2,000. Refused until an area is chosen. The owner sees address, area and return time |
| Owner changes the return time | Saved and shown on the order |
| Message form on each site | A bad email address is stopped. The dry cleaning message was seen in the owner's inbox |
| A package on each site | Shown with its price, and opens its own page |
| Builder on each site: change the headline and a section title, publish | The live site shows the new text |
| Phone (390), tablet (820), desktop (1360), light and dark | No sideways scroll. One hydration warning found and fixed (barber date field). One was seen once on the Booking home page and did not come back in eight more loads |

| Requirement | Booking | Barbershop | Dry cleaning | Based on |
| --- | --- | --- | --- | --- |
| Industry identity | 5 | 5 | 5 | Side by side pictures |
| Navigation | 5 | 5 | 5 | Every link leads to a page (test F1) |
| Hero and main action | 5 | 5 | 5 | The booking card is in the first screen on desktop. On a phone its button is |
| Service presentation | 5 | 5 | 5 | Real prices, lengths, categories |
| Customer journey | 5 | 5 | 5 | Journeys above |
| Phone | 5 | 4 | 4 | Works well. Pages are long when every section is on |
| Admin and backend | 5 | 5 | 5 | Tests and journeys above |
| Booking and orders | 5 | 5 | 5 | Tests and journeys above |
| Loading and errors | 5 | 5 | 5 | Skeletons, retry, full day, closed day, refused fields |
| Production readiness | 4 | 4 | 4 | See below |

**Not tested, so not claimed:** paying through a live gateway, delivery of real WhatsApp, SMS or email messages, loading speed on a real network, and the desktop and mobile apps.

**Production build:** the code compiles and the compiled site was used for the checks above. The build command has not been seen to finish: it stopped moving while generating pages (3 of 966 in an hour, on a busy machine with blank settings). The cause is not known.

**Two late fixes** came from these checks and have not been seen in a browser: the "Choose your area" message now clears once an area is chosen, and the owner's list now shows the quantity when an order has one kind of item ("2 x Two-piece Suit").
