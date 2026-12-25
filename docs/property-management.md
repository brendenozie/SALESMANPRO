# Property Management: project reference

Read this before working on the vertical. It records where things are and which rules hold. Real Estate shares the listings, leads and tenancy code; the two differ in website theme.

## How it fits together

```
Website (visitor, tenant, landlord) --> lib/properties/* --> MongoDB --> admin pages --> staff
        ^                                   |
        +------ WhatsApp, email or SMS -----+----> in-app notice and email to the team
Gateways --> mpesaCallbackHandler / webhooks/paystack --> lib/properties/payments.ts
```

| Question | Only answer |
| --- | --- |
| What stage is a listing at, may a visitor act on it | `propertyStatus.ts` |
| What the public sees | `publicSearch.ts` (public columns only) and `publicUnits` in `units.ts` (never who lives there) |
| Is a unit vacant | `syncUnit` in `units.ts`. Call it after anything that changes a lease or an occupant; never write `isAvailable` elsewhere |
| Who lives where, under which lease | `tenancies.ts`: moving in, transfer, checkout, lease, renewal, end, application to tenancy |
| Is a rent invoice or stay paid | `payments.ts`. Starting a payment changes nothing |
| Repairs | `maintenance.ts` |
| Files of an application | `applicationDocuments.ts`. Never return a file's address; staff get a two-minute link |
| Links in messages | `links.ts`: the store's own address, never `/site/<slug>`, where the website's links do not work |
| Who has no unit, who lives in which | `roomAssignments.ts`, for the page and its API |
| A listing's photos | `media.ts`, which shows a building when there are none |
| Invoices and reminders | `rentAutomationWorker.ts`, run by the cron worker |

## Rules

1. **One live lease per unit.** Two requests at once both write to the unit, so the database lets one through. A lease puts its tenant in the unit; ending it empties the unit.
2. **A tenant with a lease is not checked out.** The lease is ended, or rent would go on being billed.
3. **A deposit agreed is not a deposit held.** It is recorded when staff say it was received, and moves to the renewed lease.
4. **A payment is bound to its bill** by the reference in `paymentRefs`, is counted once, and settles without the payer's browser. Money the platform's account collects is credited to the business less commission, as for tickets (ADR-030).
5. **Paid is worked out, never typed.** `HostelFee.status` follows `amountPaid` and the due date.
6. **Nights are sold only where the price is for a night** (`isShortStay`). A monthly rent is never multiplied by nights. Unpaid dates are held for 30 minutes; money that arrives after someone else took them is kept on record and the office is told.
7. **A person's tenancy is found by `HostelMember.companyId`**, not `Consumer.companyId`, which is only the first business they joined.
8. **A guest's email proves nothing.** A stay joins an account only when its owner is signed in, or by a verified email.
9. A listing linked to a building stays on the website while one of its units is free.

## Website (theme `property-management@v1`)

`components/site/layouts/PropertyManagementLayout/`. Builder sections are `PROPERTY_MANAGEMENT_SECTIONS` in `lib/website-builder/registry/property.ts`; section ids are stored in published sites, so do not rename them. Headings use `<Words>` from `sectionText.tsx`, which keeps the accent colour after the text is edited. A section with nothing to show is left out of the website and explained in the builder. The theme has no light or dark setting of its own: the header button changes the site-wide one.

| Page (`/propertymanagement/…`) | What it is |
| --- | --- |
| `listings`, `listings/[id]` | Search and a property. Shares the Real Estate search page, with this theme's card |
| `profile` | Tenant and landlord portal. `?tab=` opens tenancies, maintenance, bookings, saved, tours, offers or inquiries |
| `checkout` | Rent invoice (its tenant only) or short stay |
| `about`, `contact`, `categories`, `helpcenter`, `privacypolicy`, `termsofservice` | The business's own content |
| `cart`, `products`, `returns`, `shipping`, `trackorder` | Lead to the page that fits |

## Admin and staff (`/admin/[slug]/…`)

| Page | Needs |
| --- | --- |
| `properties-inquiries`, `properties-showings`, `properties-offers` | `property.view`. Staff with own-record scope see what is assigned to them |
| `property-maintenance-requests` | `property.view`. `property.manage` assigns; others update their own tickets |
| `property-blocks`, `property-rooms`, `property-residents`, `property-room-assignments`, `property-visitors`, `property-staff` | `property.view`, changes need `property.manage` |
| `property-leases`, `property-fee-management`, `property-reports`, and the money on the dashboard and property workspace | `property.manage` or `finance.view`. Recording money: `property.manage` or `finance.transactions` |

## Life of an application

`Pending` → (information or files requested) → `Accepted` → tenancy started (`leaseId`, `Closed`) or `Rejected`. One open application per person and property. After it became a tenancy, its status no longer changes.

## Not built

- Service, cleaning and tax rates of short stays are fixed in `variantBooking.ts`.
- One person can be a resident of one business on the platform (`HostelMember.consumerId` is unique).
- Owner statements are worked out, but payouts are not sent or recorded.
- Quarterly and yearly leases are billed the first time their period comes up, not on the lease's anniversary.
- Stock and vendors (`property-inventory`) have no data model; the page leads elsewhere.
- Virtual documents for signing: `documentUrl` holds a link, there is no e-signature.

## Tests

`npm run test:property-management` needs a disposable local MongoDB replica set (see the top of the file). `npm run test:real-estate` covers the shared leads. Live gateways, message delivery and file storage are replaced in both.
