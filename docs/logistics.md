# Delivery & Logistics: project reference

Read this before working on the vertical. It records where things are and which rules hold. For a business that sells deliveries; shop and restaurant deliveries use the same `Delivery` record but not this service.

## How it fits together

```
Website booking ---+                                    +--> customer: WhatsApp, email or SMS, tracking page
Desk (admin) ------+--> lib/logistics/shipments.ts -----+--> team: in-app notice
Customer actions --+    one transaction for each change +--> driver: in-app notice, own list
Driver screen -----+             |
Gateways --> syncAuthoritativePayment --> afterShipmentPayment
                                 v
        Delivery + CustomerOrder + Invoice, DeliveryTracking (history), DeliveryProof (PIN and proof)
```

## Life of a shipment

`REQUESTED` (needs a price or approval) → `QUOTED` → `PENDING_PAYMENT` or `CONFIRMED` → `DRIVER_ASSIGNED` → `DRIVER_EN_ROUTE_TO_PICKUP` → `ARRIVED_AT_PICKUP` → `PICKED_UP` → (`IN_TRANSIT`) → `OUT_FOR_DELIVERY` → `DELIVERED`. A booking with a price and no approval rule starts at `CONFIRMED` or `PENDING_PAYMENT`. Failed attempts go to `RESCHEDULED` or `RETURNED`. The allowed moves are in `VALID_DELIVERY_TRANSITIONS`; the words people see are in `lib/logistics/shipmentView.ts`.

## Website (theme `delivery@v1`, "Courier & Express Logistics")

The only theme of this vertical. Code: `components/site/layouts/DeliveryLayout/`, shared page parts in `components/site/logistics/`. Builder sections are `DELIVERY_SECTIONS` in `lib/website-builder/registry/lifestyle.ts`; section ids are stored in published sites, so do not rename them. Text on inner pages is edited with `<Words id="page.place">`.

| Page (`/logistics/…`) | What it is |
| --- | --- |
| `services` (also `products`) | Services, rates and zones |
| `book` | Addresses, goods or move, contact, price, payment choice. Open to guests |
| `trackorder` | Progress for anyone; details, price, messages and changes for the person who booked |
| `checkout` | Online payment |
| `profile` | A signed-in customer's shipments, receipts and saved addresses |
| `about`, `blog`, `contact`, `helpcenter`, `returns`, `shipping`, `privacypolicy`, `termsofservice` | The business's own content |
| `cart`, `categories` | Lead to the services |

Short and older addresses (`/track`, `/book`, `/logistics/faq`) are mapped in `lib/logistics/sitePages.ts`.

## Admin and staff (`/admin/[slug]/…`)

| Page | For |
| --- | --- |
| `logistics-shipments` | Every booking. `ShipmentPanel` is the one place to price, approve, assign, message, take payment and close |
| `deliveries-dispatch` | Shipments without a driver |
| `logistics-settings` | Services, rates, zones, approval and payment terms |
| `deliveries` | Managers: all deliveries. Drivers: their own list and steps |
| `logistics-tracking`, `logistics-drivers`, `logistics-billing`, `logistics-reports`, `store-transport-*` | Map, people, money, results, fleet |
| `inquiries` | Questions from the contact form, answered by email or WhatsApp |

| Role | Permissions | Can |
| --- | --- | --- |
| Owner, administrator | all | Everything, including refunds |
| Dispatcher or delivery manager | `logistics.view`, `logistics.manage` | Everything about shipments, except recording refunds (`finance.transactions`) |
| Driver or rider | `logistics.view`, scope OWN_RECORDS | Their own deliveries: steps, failure, handover with PIN, payment received, messages |

## Rules to keep

- The website shows only what is true. A section with nothing real hides itself, except in the builder.
- A price from the browser is never used, and a distance is never guessed.
- The PIN is shown to the customer (signed link or account) and to managers. Never to drivers, and never by phone number alone. The message log stores `{PIN}`, not the number.
- A position is where the driver was when they pressed a button. Do not call it live.
- Staff-recorded payments use a transaction id starting with `CASH-`: that money is already with the business.

## Tests

`npm run test:logistics` needs `TEST_DATABASE_URL` set to a disposable local replica set. Pass `"^A"` to `"^D"` to run one group.
