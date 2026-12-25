# Database Architecture

**The schema is the source of truth: `prisma/schema.prisma`.** This document says which models are authoritative and how they relate. It does not repeat fields. Jump to a model with `npm run arch:find -- <Model>`.

MongoDB through Prisma. Consequences:

- No migrations. Schema changes apply with `prisma db push` (indexes and uniques only); renamed fields leave old data behind and need a backfill script.
- Transactions need a replica set.
- Relations and cascades are enforced by Prisma, not the database. Direct writes bypass them. 291 relations cascade on delete, so deleting a `Company` or `User` reaches widely.

## Tenant ownership

`Company` is the tenant root. Most business models carry `companyId`. Three kinds do not follow the simple rule:

| Kind | Examples | How to scope |
| --- | --- | --- |
| Global identity | User, Account, Session | Membership through StaffProfile, Consumer, Student or company ownership |
| Child records | OrderItem, ServiceBookingItem | Through the parent |
| Cross-tenant by design | Ghuba reads of marketplaceListings | Only published listings |

Never infer that a model is tenant-scoped; check it for `companyId`.

## Authoritative models

### Tenancy, people and access

| Model | Role |
| --- | --- |
| `Company` | Tenant root: profile, settings, subscription, AI credit balance. Very large; select only what you need |
| `Location` | A place. Its slug is globally unique |
| `CompanyLocation` | A company's store or branch. Unique per company and location |
| `User` | Login identity, global across tenants |
| `StaffProfile` | A user's staff membership and permissions. One per user, so a user is staff at one company only |
| `UserRole` | Additional role assignments with scope |
| `Consumer` | Customer record for commerce. `userId` is unique, so one per user globally |
| `Client` | CRM client, and portal and invoicing customer. Not the same as Consumer |

### Commerce

| Model | Role |
| --- | --- |
| `Product` | Internal catalogue item |
| `marketplaceListings` | The sellable, public item (lowercase model name). Linked to Product by `productId`; `showOnGhuba` publishes it |
| `InventoryItem` | Stock per product and company |
| `InventoryLog` | Stock movement history |
| `CustomerOrder` | The order, for every channel |
| `OrderItem` | Order line, pointing to a listing, product or appointment |
| `Payment` | Payment record. `transactionId` is unique, which prevents double recording |
| `Invoice` | Bill for a client, consumer or order |
| `PosSession` | Cashier shift |
| `Delivery` | Physical delivery linked to orders. A logistics booking also has `serviceType`, sender and recipient, `messages`, `customerUpdates` and `bookingKey`: write it only through `lib/logistics/` |
| `StoreDeliveryConfig` | Rider marketplace settings, and a logistics business's services and rates in `logisticsSettings` |
| `DeliveryRequest` | Rider dispatch request |

Stock lives in **three places**: `marketplaceListings.quantity`, `Product.quantity` and `InventoryItem.quantity`. `createOrder` updates all three together. Any other stock write must do the same.

### Services and property

| Model | Role |
| --- | --- |
| `ServiceBooking` | Booking for a service listing. Use this for new service work |
| `ServiceJobCard` | Work performed against a booking |
| `ServiceDayGuard` | One row per company and day, written with every booking change so simultaneous bookings conflict. Holds no business data |
| `MpesaPrompt` | One row per M-Pesa prompt sent: ids, amount, shortcode and outcome. Payments are settled from it (ADR-025). Filter open ones with `settledAt: null`, which is written on create |
| `Event`, `EventTicket` | An event and its ticket types. `quantitySold` includes unpaid orders that still hold seats |
| `EventTicketPurchase` | One ticket type in one checkout. Rows of a checkout share `checkoutReference` and change together (ADR-028) |
| `EventTicketAttendee` | One ticket with its code. It has no `companyId`: scope it through `event` |
| `Task` | Store task. With `eventId` it is work at an event, by `kind` (ADR-029) |
| `Appointment` | Clinic appointment. Change it only through `lib/healthcare/appointments.ts`. `contactName`, `contactEmail` and `contactPhone` are what was typed when booking and may differ from the account |
| `Booking` | Shared by travel, fitness and property. For travel, write it only through `lib/travel/`, for gyms only through `server/services/fitnessService.ts` (`membershipId` and `creditUsed` say what paid for a place). `payments` holds every payment attempt and refund, `paymentRefs` finds a booking from a gateway notice, `customerUpdates` holds messages and their delivery. Bookings made before 2026-12-24 may have a user id in `consumerId` |
| `TourDeparture` | One dated run of a `TourPackage`. `bookedSeats` is changed only by `lib/travel/bookings.ts`. `guideId` is a user id |
| `FitnessMembership` | Written only through `server/services/fitnessService.ts` and `lib/fitness/payments.ts`. `price` is what has been billed so far, or empty when an order holds the money. `payments`, `paymentRefs` and `customerUpdates` work as on a travel `Booking` |
| `Consumer` | One per person: `userId` is unique, and `companyId` is only the first business they joined. A gym finds its members with `memberWhere` in `lib/fitness/members.ts` |
| `PatientInvoices` | Patient bill. `payments` and `amountPaid` change together. Invoices paid before payments were recorded have no `amountPaid` |
| `Booking` | Property and accommodation booking |
| `FinanceAppointment` | Legal and finance appointments |
| `PropertyLease` | Tenancy and rent. Write it only through `lib/properties/tenancies.ts` |
| `HostelRoom`, `HostelAllocation`, `HostelMember` | A unit, who is in it, and a person's resident record at one business. `isAvailable` is written only by `syncUnit`; `listingId` is the website listing that advertises the unit |
| `HostelFee` | Rent invoice. `payments` and `amountPaid` change together in `lib/properties/payments.ts`; `status` follows them |
| `HostelMaintenanceRequest` | Repair. `assignedToId` is a user id, `activity` its history |
| `Inquiry`, `Showing`, `OfferContract` | Leads on a property or vehicle. `activity` holds notes, replies, assignments and messages sent. `OfferContract.leaseId` is the tenancy a rental application became, and `documents` its private files. `Showing.clientId` is unset for a visitor without an account |

These coexist. `lib/services/unifiedBookingsReader.ts` reads them as one list.

### School and learning

| Model | Role |
| --- | --- |
| `Student` | Learner, optionally linked to a user and parent. `admissionNumber` is globally unique, not per school |
| `Parent` | Guardian |
| `Educator` | Teacher or instructor |
| `Course` | Course, shared by school and online learning. `publicInfo` holds what an academy's website says about it (`lib/lms/courseInfo.ts`) |
| `CourseEnrollment` | A person in a course: `studentId` in schools, `userId` for online learners |

### Content, sync and AI

| Model | Role |
| --- | --- |
| `Website` | One per company; `publishedConfig` holds the live builder settings |
| `Blog` | Articles. `status` decides what is live; `published` only mirrors it. `BlogRevision`, `BlogEditorialComment` and `BlogAuditLog` hold its history |
| `Video`, `PhotoAlbum`, `Content`, `Podcast` | What a media store publishes. `isPremium` with a `price` sells one; both unset means free. `Content` can show a video or photo album. Read through `lib/media/catalogue.ts` |
| `ContentAccess` | A content or membership payment (`contentType: MEDIA_SUBSCRIPTION`, `contentId` the plan) and the access it buys. `collectedBy` is PLATFORM or STORE. Completed only by `lib/media/purchases.ts`; `refunds` lists money returned and is written only by `lib/media/refunds.ts` |
| `SyncChangeLog` | Ordered change feed for desktop. Unique per company and sequence |
| `AICreditTransaction` | AI credit ledger, paired with the balance on Company |

## Main relationships

```mermaid
erDiagram
  Company ||--o{ StaffProfile : employs
  User ||--o| StaffProfile : "is staff"
  User ||--o| Consumer : "is customer"
  Company ||--o{ Product : owns
  Company ||--o{ marketplaceListings : sells
  Product ||--o{ marketplaceListings : "listed as"
  Product ||--o{ InventoryItem : "stocked as"
  Company ||--o{ CustomerOrder : receives
  CustomerOrder ||--o{ OrderItem : contains
  CustomerOrder ||--o{ Payment : "paid by"
  CustomerOrder }o--o| Delivery : "shipped in"
  Company ||--o{ ServiceBooking : schedules
  Company ||--o{ Student : enrols
  Student ||--o{ CourseEnrollment : has
  Course ||--o{ CourseEnrollment : has
```

## Constraints that cause surprises

- One `StaffProfile` and one `Consumer` per user globally. Multi-company staff, or a customer record per store, needs a schema change.
- `Student.admissionNumber` and `Student.loginCode` are unique across all schools, so two schools cannot both issue the same admission number.
- `Company.slug` and `Company.domain` are unique and used for routing.
- A `null` filter does not match a field that was never written. Prisma leaves unset optional fields out of the document, so use `AND: isUnset("field")` from `lib/isUnset.ts`, or add `{ field: { isSet: false } }` beside `{ field: null }` in an existing `OR`. `{ field: { not: value } }` skips unset fields too. Prisma rejects `null` on required fields and lists, and `isEmpty` misses lists that were never stored. `npm run test:unset-filters` covers this.
- `trackStock: false` on Product and marketplaceListings means made to order: ignore `quantity`. Unset means counted, as before.
- `contains` and case-insensitive `equals` reach MongoDB as a pattern. Escape text that people type, or `(` fails and `.*` matches everything.
- Every `StaffProfile` has `posRole: CASHIER` by default, so do not read it as a job.
- `PaymentStatus` has `COMPLETED`, not `PAID`. `OrderStatus` has both `PAID` and `COMPLETED`.

## Writing to synced models

Product, marketplaceListings, InventoryItem, CustomerOrder, Consumer, Expense, StaffProfile and StockTransfer are captured for desktop sync by `lib/sync/prismaSyncMiddleware.ts`, for `create`, `update`, `upsert` and `delete` only. After a bulk write, append to the log with `lib/sync/changeLogService.ts`.

## Dependencies and risk

Changing these affects the most code: Company, marketplaceListings, User, CustomerOrder, Student, Product. About 40 models have no direct Prisma delegate use (for example the WhatsApp agent, automation and knowledge models, `deal`, `hub`, `monitoringMetric`). They may be written through relations or be unused; confirm before relying on or removing them.
