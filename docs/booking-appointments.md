# Booking & Appointments: project reference

Read this before working on the vertical. It records where things are, so they need not be found again. How the shared engine works is in [BUSINESS_LOGIC, section 5](architecture/BUSINESS_LOGIC_AND_INTEGRATIONS.md).

## Themes

| | Theme 1: booking hub | Theme 2: salon and spa |
| --- | --- | --- |
| Template id | `bookings@v1` | `salon-bookings@v1` |
| Chosen by | category "Booking & Appointments" | the same category with a salon or spa variant |
| Code | `components/site/layouts/BookingsLayout/` | `components/site/layouts/SalonBookingsLayout/` |
| Builder sections | `BOOKINGS_APPOINTMENTS_SECTIONS` | `SALON_BOOKINGS_SECTIONS` |
| Starting text | `HUB_COPY` | `SALON_COPY` |
| Edit targets | `bookings.home.*` | `salon.home.*` |
| Admin dashboard | `BookingAppointmentsDashboard` | `BarbershopDashboardClient` (salon mode) |

Two trades have their own theme on the same pages and engine:

| | Barbershop | Dry cleaning and laundry |
| --- | --- | --- |
| Template id | `barbershop@v1` | `drycleaning@v1` |
| Code | `components/site/layouts/BarbershopBookingsLayout/` | `components/site/layouts/DrycleaningBookingsLayout/` |
| Builder sections | `BARBERSHOP_BOOKINGS_SECTIONS` | `DRYCLEANING_BOOKINGS_SECTIONS` |
| Starting text | `BARBER_COPY` | `DRY_COPY` |
| Edit targets | `barbershop.home.*` | `drycleaning.home.*` |
| Admin dashboard | `BarbershopDashboardClient` | `DrycleaningDashboardClient` |

Every theme draws all of its own sections. `parts.tsx` in each theme folder holds its shapes, type and headings. **Do not share sections between themes**: that was tried, and the websites stopped looking like different businesses (see [the audit](booking-redesign-audit.md)). What is shared has no appearance:

| Shared piece (`components/site/services/`) | What it gives |
| --- | --- |
| `useBookingSite` | Services, hours, team, reviews, terms. The first copy comes with the page (`storeFormData.bookingInfo`, set in `app/site/[slug]/layout.tsx`) |
| `useQuickBook` | Day, person and live times, then on to the checkout |
| `usePackages.ts` | Packages, counted figures, gallery photos |
| `useInquiry` | The message form. Arrives in the business's inbox |
| `accent.ts` | Shades of the brand colour that can be read on white and on black: `--btn`, `--ink`, `--accent`, `--accent-lg` |
| `garmentProgress.ts` | The steps of a cleaning order |

**Dry cleaning orders.** A visitor fills a basket of garments (`OrderProvider` in the theme's `parts.tsx`). It travels to the checkout as `?items=<id>:<quantity>,...`, is priced by `/api/services/quote?items=`, and is stored as `ServiceBookingItem` rows on one booking. When staff check it in, the garment ticket (`ServiceJobCard.servicePayload.garments`) starts from those rows, and its stage drives the tracking the customer sees. A service lasting a day or more is shown as "Ready in 2 days" and takes only the visit's half hour in the diary.

**Collection areas and return times.** `serviceAreas` and `freeAreaFeeOver` in the booking policies hold where a business travels and what it charges. The fee is added in `calculateOrderPricing` (`serviceArea`), so the quote, order, booking and payment agree, and it is a line of its own on the booking. It applies to every theme: a barber's home visit too. The return time is `ServiceBooking.propertyDetails.returnVisit`, with its rules in `lib/services/returnVisit.ts`. It cannot be before the slowest garment is ready or on a closed day, moves with the collection, and becomes the garment ticket's ready-by date. Staff change it with `SET_RETURN`. It takes no place in the diary.

Sections and text are registered in `lib/website-builder/registry/bookings.ts` and `booking-copy.ts`. Section ids (`bookings-hero` and so on) are stored in published sites: do not rename them. To add a section, add it there, to the section map of each theme's site component, and to `editable-adapters.ts`.

## How it fits together

```
Theme 1 / Theme 2  ->  /site/[slug]/bookings/*  ->  POST /api/shop/serviceOrders
                                                            |
WhatsApp, POS, front desk, desktop sync  ------------------>|
                                                            v
                      lib/services/serviceLifecycle.ts (one transaction per change)
                        ServiceBooking -> ServiceJobCard, CustomerOrder -> Payment
                            |                    |                  |
                       admin notice        staff notice      customer update (tracking link)
```

## Public pages (`app/site/[slug]/bookings/`)

| Page | What it is |
| --- | --- |
| `/bookings`, `services`, `booking`, `products`, `listings` | The service list. Several addresses, because the builder and older links use them |
| `products/[id]`, `listings/[id]` | One service: price, packages, people, reviews |
| `checkout` | Time, details, payment, confirmation. Open to guests |
| `trackorder` | See, move, cancel, pay, message, review. Signed link, or reference and phone |
| `profile` | A signed-in customer's bookings. The only page that needs an account |
| `payment-success`, `payment-failed` | Return from a gateway |
| `about`, `categories`, `contact`, `helpcenter`, `returns`, `shipping`, `privacypolicy`, `termsofservice` | The business's own content |
| `cart` | Sends visitors to the service list. A cleaning order keeps its basket in the link, not in the shop cart |

Most files here re-export `service-provider/*`. `useServiceLook()` (`components/site/services/look.ts`) keeps links and style in the business's own theme. Short addresses such as `/services` or `/book` are mapped by `bookingPageFor` in `lib/services/serviceBase.ts`.

## Admin and staff (`app/admin/[slug]/`)

`page.tsx` (dashboard), `appointments`, `calendar`, `job-cards`, `services`, `categories`, `staff-schedules`, `staff-leave-management`, `staff-members`, `consumers`, `service-pos`, `packages`, `reviews`, `companyPaymentsDashboard`, `settings?tab=booking-policies`, `website-builder`. Staff use the same pages; the `OWN_RECORDS` scope limits them to their own appointments (`lib/services/serviceAccess.ts`). `BookingDetailPanel` is the one booking panel, used on the dashboard and in Appointments.

## API

| Route | Who |
| --- | --- |
| `/api/site/[slug]/booking-info` | Public: hours, team, reviews, terms. No personal data |
| `/api/services/availability`, `/api/services/quote` | Public |
| `/api/shop/serviceOrders` | Storefront and POS checkout |
| `/api/services/bookings/public` | Customer with a signed link, or reference and phone |
| `/api/site/[slug]/me/bookings` | Signed-in customer |
| `/api/services/bookings` | Staff. PATCH `action`: `MESSAGE`, `NOTE`, `SEND_REMINDER`, `DECLINE_RESCHEDULE`, `SET_RETURN` |
| `/api/services/jobcards`, `schedules`, `policies`, `resources`, `queue`, `recurring` | Staff |
| `/api/admin/dashboard/booking/[slug]` | Managers |

## Where settings live

| Setting | Stored in |
| --- | --- |
| Hours, closed days, notice, buffers, approval, deposits, automatic assignment, where customers can be served (`servicePlaces`), areas and fees (`serviceAreas`, `freeAreaFeeOver`) | `Company.serviceBookingPolicies`, read only through `normalizeBookingPolicies` |
| Shifts and breaks | `StaffSchedule`. Leave: `StaffLeave`, `LeaveRequest` |
| Takes bookings, website text and photo | `StaffProfile.permissions`: `takesBookings`, `publicBio`, `publicPhoto` |
| Services a person can do | `StaffProfile.permissions.qualifiedServiceIds` |
| Team notes | `ServiceBooking.propertyDetails.teamNotes`. Never sent to customers |

## Rules to keep

- The website shows only what is true: no sample reviews, ratings, team or hours. A section with nothing real hides itself, except in the builder.
- Opening hours on the website come from the booking rules, not from `Company.openingHours`.
- No cart, no stock and no theme switch in these themes.

## Tests

`npm run test:bookings` (this vertical) and `npm run test:services` (the engine). Both need `TEST_DATABASE_URL` set to a disposable local replica set. `tests/booking-dashboard-audit.test.ts` covers the dashboard sums.
