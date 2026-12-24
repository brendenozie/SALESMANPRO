# Booking & Appointments certification

Date: 2026-12-25. Branch: `feat/travel-tourism`. Where things are: [booking-appointments.md](booking-appointments.md).

## Result

**A customer can book through either theme, and the administrator, the right staff member and the customer all see each step, on real data. Not certified for live payments and message delivery, which could not be tried here.**

## Scores

Scores are for what was shown to work.

| Area | Score | What holds it back |
| --- | --- | --- |
| Overall | 86 | The rows below |
| Theme 1, booking hub | 89 | Edited in tests, not by hand in the builder |
| Theme 2, salon and spa | 89 | The same |
| Barbershop, Dry Cleaning | 88 | Edited in tests, not by hand in the builder. Their own admin dashboards were not reviewed |
| Public website | 90 | |
| Admin dashboard | 84 | The salon dashboard and the calendar were not opened in a browser |
| Staff workflow | 88 | Leave requests were not followed from start to finish |
| Customer booking | 91 | |
| Backend integration | 88 | |
| Availability engine | 93 | One opening time for every open day |
| Payments | 72 | Gateways simulated. Refunds are made from the order, not the booking |
| Security and tenant isolation | 90 | |
| Responsive design | 86 | Phone, tablet and desktop checked on the main screens, not all |
| Global theme (light and dark) | 86 | Most other Settings tabs have no dark styles |

## Scenarios

| | Scenario | How it was checked | Result |
| --- | --- | --- | --- |
| A | Book through theme 1 | Browser, guest, desktop | Pass |
| B | Book through theme 2 | Browser, guest, phone, dark | Pass |
| | Book through Barbershop, choosing the barber | Browser, phone, light | Pass |
| | Book through Dry Cleaning, at the customer's address | Browser, phone, dark | Pass |
| C | Admin confirms, moves, reassigns, records cash | Browser | Pass. Cancelling: automated |
| D | Staff sees own work, updates it, adds notes | Browser and automated | Pass |
| E | Ten people, one slot, two therapists | Automated, real database | Exactly two booked |
| F | Deposit, full, unpaid, refund | Automated, gateway answers simulated | Pass |
| G | Admin changes reach the website | Browser (staff), automated (hours, rules, texts, prices) | Pass |
| H | Two businesses kept apart | Browser requests and automated | Pass |

## Main problems fixed

| Problem | Fix |
| --- | --- |
| The Booking dashboard always showed zero bookings: its query named a relation that does not exist, and the error was hidden | Query corrected. A failed read now shows as a failure |
| The dashboard ignored staff leave, used the wrong day after midnight, and dropped upcoming bookings for busy businesses | Fixed |
| Both themes offered made-up times, and their booking buttons failed on `/site/...` addresses | Live times. Links work on every address |
| Barbershop and Dry Cleaning had the same faults, and invented prices, plans and awards | Rebuilt on the same live data, each in its own design |
| The time picker said "No times are free" until the diary had loaded | It shows that it is loading |
| The builder matched the barbershop price list to another section, which would have hidden it on published sites | An exact section id now wins |
| Invented reviews, ratings, statistics, team, address and phone number | Removed. Only real records are shown |
| `/bookings` pages were a car market, a shoe list, a shopping cart and an invented customer | Replaced by booking pages |
| Service length and category never reached the website | Sent for services |
| Search, `/products`, `/track` and the phone bar sent booking customers to shop pages or a cart | They open booking pages |
| Staff could message about, or decide on, a colleague's booking | Refused |
| Cashiers were offered to customers | "Takes bookings" setting for each person |
| Nobody was told about a booking until the administrator assigned it | Optional automatic assignment, and a notice when nobody is assigned |
| Saving staff shifts too quickly could write one person's hours onto another | Save waits for the data |
| In Appointments, customer details looked editable but were never saved | Shown as text, with the full booking panel |

## Tests

| Suite | Result |
| --- | --- |
| `npm run test:bookings` (new) | 17 of 17, over all four themes |
| `npm run test:services` | 46 of 48 in the last full run. D1 failed under load and passes alone. H1c, a Ghuba rule, failed before this work |
| Booking dashboard, salon and spa, service visibility, destination links, route access | Pass |
| Theme integrity | 53 of 53 |
| Theme canvas 247 of 252, all themes 122 of 126, template repair 191 of 192, packages 16 of 20 | The failures are in other verticals or were recorded earlier |
| Types | No error on a changed line |

## Not verified

- Live M-Pesa, Paystack, Stripe and PayPal, and real WhatsApp, SMS and email.
- WhatsApp bookings. They use the same booking code, but were not run.
- The website builder by hand, the calendar, the salon dashboard, and a production build.
- The desktop and Ghuba mobile apps. See `contracts/platform-parity-manifest.json`.

## Still missing

| What | Note |
| --- | --- |
| Different hours on different days | Staff shifts can do it, the business hours cannot |
| Refund from the booking | Done from the order today |
| Several services in one visit, waiting list | Not built |
| Approved WhatsApp templates | Needed to reach customers who have not written in the last 24 hours |
