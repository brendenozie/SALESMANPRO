# Restaurant and Food Delivery certification

Date: 2026-12-23. Branch: `feat/pos-paid-to-till`. How the system works is described in [BUSINESS_LOGIC, Restaurants](architecture/BUSINESS_LOGIC_AND_INTEGRATIONS.md). This report records what was checked, what was found and what is left.

## Result

The restaurant journey works from menu to delivery or table service, for the restaurant, its staff and its customers. Three things keep it from a full pass: no live payment or message provider was used, split bills cannot be paid share by share, and refunds are made outside the system.

## How information travels

```
Storefront /site/[slug]/restaurent/*      POS /pos      table QR code
      |  info, quote, checkout, tracker      |
      v                                      v
/api/shop/restaurant/info, /api/shop/pricing, /api/shop/orders      gateway webhooks
      |                                                                   |
      v                                                                   v
createOrder (price, stock, ordering rules)                 syncAuthoritativePayment
      |                                                                   |
      +-----------> lib/restaurant/orderLifecycle.ts <--------------------+
                      one transaction per step: status, history, customer message
                      |            |              |                |
              /pos/kds kitchen   /orders board   transitionDeliveryStatus   general order APIs,
              (cooks)            (managers,      (riders, delivery          desktop sync
                                 cashiers,        screens)
                                 riders)
                      |
                      +--> ingredients, stock, staff notices
                      +--> WhatsApp, email or SMS to the customer, retried by the cron worker
```

## Inventory

**Storefront** (`app/site/[slug]/restaurent/`)

| Page | State now |
| --- | --- |
| Home (`RestaurantLayout`) | Restaurant's own dishes, categories, photos and hours |
| `products`, `products/[id]`, `categories` | Live menu, sizes and combinable extras, sold-out dishes cannot be ordered |
| `cart`, `checkout` | Rewritten |
| `trackorder`, `liveOrderTracker` | Kitchen steps for restaurants |
| `reservations` | New: book a table |
| `about`, `gallery`, `privacypolicy`, `termsofservice`, `returns`, `shipping` | The restaurant's own content, or a plain note that there is none |
| `contact`, `helpcenter`, `profile` | Links fixed |
| `checkoutFlow`, `groupOrderDashboard` | Redirects. Group ordering was only a mock-up |

**Admin and staff** (`app/admin/[slug]/`): dashboard, `orders` (live board), `orders/[orderId]`, `menu`, `recipes`, `reservations`, `pos`, `pos/kds`, `settings` (Online Ordering, Tables), `staff-members`, `staff-roles`, `inquiries`, `promotions`, `deliveries`. Staff use the same pages, limited by permission.

**API**

| Route | Who |
| --- | --- |
| `/api/shop/restaurant/info`, `/api/shop/pricing`, `/api/shop/orders`, `/api/shop/orders/track`, `/api/shop/restaurant/reservations` | Public |
| `/api/pos/restaurant/orders` | Staff: board, accept, cook, ready, rider, dispatch, complete, cancel, payment |
| `/api/pos/kds` | Kitchen, register |
| `/api/pos/restaurant/` `areas`, `tables`, `sessions`, `transfer`, `merge`, `split`, `ingredients`, `recipes`, `reservations`, `policies` | Staff, by permission |
| `/api/admin/products`, `/api/admin/customer-orders`, `/api/admin/orders`, `/api/admin/dashboard/restaurent/[slug]` | Admin, and staff whose role allows |

**Models**: `Company` 1-n `Product` 1-n `marketplaceListings` (what customers order). `Company` 1-n `CustomerOrder` 1-n `OrderItem`, 1-n `Payment`, n-1 `Delivery` 1-n `DeliveryProof`, `DeliveryTracking`. `RestaurantArea` 1-n `RestaurantTable` 1-n `TableSession`, `RestaurantReservation`. `Product` 1-n `RecipeItem` n-1 `RestaurantIngredient` 1-n `IngredientStockLog`.

## Issues found and fixed

### P0: stopped orders, or got money wrong

| Found | Fix |
| --- | --- |
| Checkout sent guests to a sign-in page | Open to guests, as the order API already was |
| A dish made in the menu could be sold once, then went off the menu | Dishes are made to order unless the owner sets portions |
| Orders paid by M-Pesa or card never reached the kitchen | They go there when the payment is confirmed |
| Every dish with extras demanded one, and only one, extra | Extras are optional and can be combined |
| Paying a table's bill placed a second order: two kitchen tickets, stock and sales counted twice | The existing bill is paid. Later rounds are joined into it |
| Reopening a table showed an empty bill | Shows every unpaid round |
| Checkout saved card numbers and security codes with the order | Never stored. The card form is gone; customers pay on the provider's page |
| Takeaway and dine-in were charged for delivery; delivery itself was often free | The way the customer receives the meal decides |
| The register added 16% tax to every direct sale, while the order recorded each dish's own rate: the cashier could collect more than the books show | Register and server use one price rule |
| Two taps at the same moment could place two orders | The database refuses the second |
| The cart page was a mock-up of another shop | Working cart |
| Kitchen tickets fired from the general register used the browser's prices | Priced by the server |
| Assigning a delivery replaced the customer's tracking number | It never changes |
| Marking a delivery returned or on hold always failed | Fixed |
| Changing an order, creating a delivery or assigning a rider could fail when a payment was being recorded at the same moment | Tried again automatically |

### P1: operations and access

| Found | Fix |
| --- | --- |
| Customers were told nothing after ordering | Told at each step, once, and retried until a channel accepts it |
| Tapping a dish on the kitchen screen did nothing: the server refused it and the screen hid the error | Works, and errors are shown |
| "Recall" on the kitchen screen showed the oldest tickets ever, not the latest | Last six hours, newest first |
| Kitchen, tables, reservations, staff, enquiries and promotions were missing from the restaurant's menu | Added |
| No way to accept, decline or give a reason, assign a rider who then sees the job, or record cash | The orders board |
| Recipes written for a product were never used up by website orders | Used when cooking starts, with a low-stock notice |
| Cash orders never counted as sales, and completed orders always showed 0 | Cash is recorded on handover; figures fixed |
| Any signed-in member of a restaurant could change its tables, recipes, orders and stock | Each API needs the right permission |
| A register with no items yet showed every other company's items (restaurant and shop registers) | Shows its own store only |
| Editing a product without a sub-category could fail to update its website listing | Fixed |
| Records in the tables API could be changed by id from another restaurant | Checked against the company |
| Staff with the right role were refused by the order and menu APIs | Opened by permission |
| Staff of one store could record a counter sale for another, and guests could send till and kitchen fields | Refused or dropped |
| Dispatch messages could go out from another store's WhatsApp number | Uses the store's own |
| The customer profile API returned the whole account record | Returns named fields |
| Desktop order updates always failed | Fixed, and limited to the company |
| Every paid website order was announced to the restaurant as a Ghuba order | Only real ones are |

### P2: storefront honesty

Removed: a stranger's WhatsApp number, an invented founder quote, "4.9" ratings, "Bestseller" and "Award winning" on every dish, a seafood chef's note, wine pairings at made-up prices, prep times nobody set, another restaurant's photos, "08 master chefs", a taste quiz that did nothing, and a newsletter form that did nothing. The table QR code opened a page that does not exist; it now opens the menu and fills in the table at checkout.

## Assessment

| Area | Status | Notes |
| --- | --- | --- |
| Menu, options and availability | PASS | C1, C2, B5, B6, B8 |
| Cart and checkout | PASS | A, B, D. Followed in a browser at phone size |
| Order lifecycle and history | PASS | E1 to E6 |
| Kitchen | PASS | F2, F3. Stations are guessed from the category name |
| Tables and bills | PARTIAL | F1. Shares of a split bill are recorded but cannot be paid one by one |
| Delivery and riders | PASS | A1, E3, E4. Own riders. Ghuba's on-demand riders were not tested |
| Cash payment | PASS | A1, A2, F1 |
| M-Pesa, Paystack, card | PARTIAL | B1 to B3 with the gateway's answer simulated. No live payment was made |
| Refunds | PARTIAL | A cancelled paid order asks an admin to refund. The refund itself is made in the provider's dashboard |
| Staff roles | PASS | G1, G2 |
| Tenant isolation | PASS | G3 and the staff API suite |
| Customer messages | PARTIAL | E6 with delivery simulated. WhatsApp needs approved templates outside its 24-hour window |
| Reservations | PASS | H1 |
| Recipes, ingredients, low-stock notices | PASS | A1, C3 |
| Reporting | PASS | A1, F1, H2 |
| Theme | PASS | The kitchen display's own light and dark switch is gone |

## Tests run

All against throwaway local databases, on 2026-12-23.

| Suite | Result |
| --- | --- |
| `npm run test:restaurant` (new) | 32 passed |
| `tests/restaurant-food-delivery.test.ts` | Passed |
| `test:route-access` | 21 passed |
| `test:staff-rbac` | 32 passed |
| `test:staff-api` (products, orders, customer orders) | 70 calls, 0 failed |
| `test:payment-bypass` | 23 passed |
| `test:pos-till` | 24 passed |
| `test:order-tracking` | 13 passed |
| `test:rider` | 21 passed |
| `test:services` | 48 passed |
| `test:double-payout` | 69 passed |
| `test:blog` | 26 passed |
| `tests/product-variant-consistency-audit.test.ts` | 13 passed |
| `tests/catalog-products-security.test.ts` | Passed |
| `tests/product-listing-separation.test.ts`, `tests/product-marketplace-sync.test.ts` | **Fail**, and failed before this work: the first expects a product's price not to reach its listing, which the sync policy now does on purpose |

## Not verified

- Live gateways, and real WhatsApp, SMS and email delivery.
- The desktop and Ghuba mobile apps. Required changes are listed in `contracts/platform-parity-manifest.json`.
- A production build, and editing inside the website builder.
- These screens were not opened in a browser: menu manager, dish detail page, the cart page and the rider's own view. Their APIs are covered by the tests.
- Group ordering no longer exists, so nothing was tested there.

**Followed in a browser**, on a local demo restaurant: homepage, menu with sizes and extras, table QR link, guest checkout at phone size, order board (accept, assign rider), kitchen screen in dark theme, ordering settings, and the register (open shift, seat a table, two rounds, one cash payment, table freed). The booking page was opened but not submitted there; H1 tests it.

## Before release

1. Run `npx prisma generate` and `npx prisma db push` (optional fields and one index; nothing is removed).
2. Run `scripts/set-dishes-made-to-order.ts`, review the list, then `--apply`. Until then older dishes still sell out after their saved quantity.
3. In the Route Access screen, sync the registry if policies were saved to the database, so guests can reach checkout.
4. Existing Restaurant Manager roles need the products and logistics permissions added. New ones have them.
5. Each restaurant should set opening hours, delivery areas and its ordering rules in Settings, Online Ordering.

## Missing capabilities

| Capability | State | Why it matters | When |
| --- | --- | --- | --- |
| Table management, QR ordering, kitchen display, reservations, coupons, food costing, waste log | Present | | |
| Approved WhatsApp templates | Missing | Updates reach customers who have not written in the last day | Next |
| Refund from the order | Missing | Staff must leave the system to refund | Next |
| Paying a split bill share by share | Partial | Common for groups | Next |
| Kitchen stations set by the restaurant | Partial | Now guessed from words like "drink" | Next |
| Releasing unpaid online orders | Missing | They hold counted portions until cancelled | Next |
| Supplier purchase orders for ingredients | Partial | Suppliers are a name on the ingredient | Later |
| Dish reviews | Missing for restaurants | Services have them; the same code can be used | Later |
| Scheduled and catering orders | Partial | A collection time can be given; there is no diary | Later |
| Branch menus and stock | Partial | Records carry a branch, screens do not use it | Later: needs a data decision |
