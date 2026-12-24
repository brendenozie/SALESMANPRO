# Fitness and wellness: audit and certification

2026-12-24. Verified by `npm run test:fitness-business`: 33 checks through the real API routes and a real local database, with invented gyms and people. The website, the admin and the trainer's screens were also used by hand in a browser, on a local copy.

Four words are used below, and they are not the same:

- **Implemented**: the code exists.
- **Connected**: the screen, the API and the database agree on what is sent and stored.
- **Tested**: an automated check runs it through the real API and database.
- **Seen**: it was used by hand in a browser.

**There is one Fitness theme, not two.** The website builder has `fitness@v1`. "Wellness Retreat" belongs to the Consultant & Coach templates (`consultancy@v1`), a different vertical. Everything about a second theme below is therefore "does not exist".

## A. Architecture

```mermaid
flowchart LR
  W[Website: fitness@v1] --> C[components/site/fitness: plans, timetable, trainers, forms, pay]
  C --> PA["/api/site/[slug]/fitness/*, me/fitness"]
  A[Admin: members, plans, classes, check-in, reports] & S[Staff: reception, trainers, finance] --> AA["/api/admin/fitness-*, trainers, /api/fitness/check-in"]
  PA & AA --> F[fitnessService.ts: memberships, classes, sessions, check-in]
  PA & AA --> P[lib/fitness/payments.ts]
  G[M-Pesa and Paystack] --> P
  F & P --> DB[(FitnessMembership, Booking, FitnessClassSchedule, GymCheckIn)]
  F & P --> N[lib/fitness/notifications.ts: member and team]
  K[Cron worker: renewals, reminders, holds, retries] --> F & N
```

One service changes memberships and bookings, whichever screen asks. Payments are kept on the membership or booking they pay for (ADR-037). Nothing here uses the shop's cart, stock or delivery.

| Shared with other verticals | Belongs to Fitness |
| --- | --- |
| Accounts, permissions, M-Pesa and Paystack, store credit, notifications, website builder, enquiries, testimonials, courses | Plans, memberships, class places, check-in, assessments, training plans, workout logs |

## B. Themes

| | Theme 1, `fitness@v1` | Theme 2 |
| --- | --- | --- |
| Exists | Yes, 14 sections, all listed in the website builder | No |
| Own data | Every section shows the gym's records, or is hidden. Tested before and after the builder saves it (I1, I2) | |
| Editable | Titles and texts of every section, by the panel or by clicking. Seen for Membership Plans and Training Programmes | |
| Light and dark | Follows the site's setting; no switch of its own. Seen in both | |
| Phone and laptop | Home seen at 375 pixels and laptop width, no sideways scrolling. Inner pages at laptop width | |
| Problems found | Invented reviews, awards, member counts, trainers, places, address and phone; seven dead links; menu unreadable over the dark picture; menu button cut off on phones; a "Cart" in the phone menu | |

## C. Website

| Journey | State |
| --- | --- |
| Find plans, classes, trainers, programmes, branches | Tested (A1), seen |
| Join: choose, pay, start on confirmation | Tested by M-Pesa and by card (A2, A4). Seen up to the payment, which has no provider in a local copy |
| Payment fails, is short, or is forged | Tested (A3, A4, A5), failure seen |
| Renew, automatic renewal, grace period, pause, cancel | Tested (B1 to B3) |
| Book a class, waiting list, paid class, class pack | Tested (C1 to C6) |
| Personal training: ask, confirm, pay, move, cancel | Tested (D1, D2) |
| Account: entry code, payments, bookings, training, programmes, messages, details | Tested, first page seen |
| Enquiry and feedback | Tested (E1) |
| `cart`, `checkout`, `categories`, `trackorder` | Old shop addresses. They lead to plans, programmes and the account |

## D. Admin

| Screen | State |
| --- | --- |
| Dashboard | Real figures, in the gym's currency. Seen: a KES 3,000 sale appears once |
| Memberships & Plans | Sell, record money and refunds, pause, cancel. Tested, and a payment recorded by hand |
| Bookings & Schedule | Classes, weekly repeat, register, sessions. Tested, seen |
| Members | Add, edit, search. Tested, and a member added by hand |
| Check-in and kiosk | Tested, both seen |
| Trainers, Workouts, Reports, Settings | Tested by API. Reports seen |
| Enquiries, Reviews & Feedback | Shared screens, now in the gym's menu |
| Equipment, Locations, Virtual tours, Notifications & Comms | Open and are guarded. Not audited in depth |

## E. Staff

| Role | Sees and does | Refused |
| --- | --- | --- |
| Manager (`gym_manager`) | Plans, classes, trainers, members, reports | Company settings |
| Reception and membership officer (`gym_front_desk`) | Members, sales, payments, check-in, bookings | Plans, prices, reports, the gym's income |
| Trainer (`gym_trainer`) | The classes and sessions they lead, attendance, assessments and plans for their own members | Everyone else's work, members' contact details, money |
| Finance (`accountant`) | Memberships and bookings, to record and reconcile money | Running classes |

Checked on the server (F1 to F4), and by opening pages as a trainer and as reception.

## F. Integration

| What happens | Who sees it | Verified |
| --- | --- | --- |
| A member joins and pays | Member, gym team, dashboard, door | A2 |
| A member books on the website | The trainer's register | C1, seen |
| Staff record cash | Dashboard, report, member's account | B4, seen |
| The gym changes a price, trainer or phone number | The website | H1 |
| A class moves or is cancelled | Everyone booked, with credits returned | C6 |
| A trainer records attendance | The gym's report | C1 |
| A message fails | Kept, retried, and marked as sent only when it was | E2 |

## G. Problems and corrections

**Critical**

| Problem | Correction | Check |
| --- | --- | --- |
| Nobody could join online: the shop checkout refused plans, and a payment confirmation started nothing | Own payment flow, settled by the gateway's word | A2, A4 |
| Course pages sent trainers' account records, and paid lessons, to every visitor | Public columns only; lessons after an access check | A1, G1 |
| A gym admin route opened any company's properties | Property permissions and the company are checked | G3 |
| Any plan could be opened with a cheap order, or by saying it was paid in cash | The plan must be on the order, and only staff record cash | H3 |
| Gym admin pages checked who was asking too late | The person is checked before anything is loaded | F4 |

**High**

| Problem | Correction | Check |
| --- | --- | --- |
| Trainers were refused everywhere by the API, yet could open pages such as Reports by address | Own permission, own scope, pages follow it | F1, F4 |
| Adding a member was always refused: the form sent the store's address instead of its id. Five other gym forms had the same fault | Corrected in all six | Member form used by hand |
| The programme form crashed when opened | Missing value passed in | Type check |
| A person could not join a second gym | One rule for who is a member | G2 |
| Income missed paid orders and counted unpaid bookings | One list, each payment once | B4 |
| Messages were never delivered: wrong field names | One notification module | E2 |
| Gym settings never reached the website | They do | H1 |
| Class places and credits could go wrong when many booked together | Atomic | C2, D2 |
| The kiosk crashed, and would have shown the admin menu at the door | Repaired, full screen | Seen |

**Medium and minor**: times shifted on editing; freeze dates; deleting a booking kept its place; `$` instead of the gym's currency; dates that differed between server and browser; a school teacher's menu for trainers; daily work at the bottom of the admin menu; a placeholder picture saved as a member's photo; forms that could not be read in light mode.

**Database**: optional fields on `FitnessMembership` and `Booking`, with indexes. Nothing has to be moved.

**New**: `lib/fitness/`, `lib/rbac/adminPageGuard.ts`, eight API routes, pages `classes` and `memberships`, a Membership Plans section, three staff roles, the test suite. No packages were added.

## H. Test evidence

| Suite | Result |
| --- | --- |
| Fitness, end to end (`npm run test:fitness-business`) | 33 of 33 |
| Earlier fitness checks (`tests/fitness-system.test.ts`) | Pass |
| Staff access to gym APIs | 35 routes, 362 calls, 0 failed |
| Travel, which shares payments and messages | 29 of 29 |
| Staff roles; route access; theme gate | 32 of 32; 21 of 21; 53 of 53 |
| API quality gate | Pass |
| Type check of changed files | Clean for this work. Errors remain in older lines |

**Failed, and not from this work**: the theme editing suite, 243 of 248 (one salon layout, four Ghuba sections); the phone menu suite stops at a folder comparison about contracts before it reaches gyms.

**Not tested**: real M-Pesa, Paystack, email, WhatsApp and SMS; a production build; the desktop and mobile apps; page speed with many members; a real phone; screen readers; saving in the website builder by hand.

## I. Scores

These are judgements, not measurements. Marks are lost for whatever was not tested.

| Area | /100 | Why not higher |
| --- | ---: | --- |
| Public website | 86 | Seen with one small sample gym |
| Theme 1 | 85 | No own photographs in the sample; tablet not seen |
| Theme 2 | 0 | It does not exist |
| Admin | 83 | Four screens not audited in depth |
| Staff | 85 | Trainer used by hand, reception by opening its pages, the others by API |
| Backend integration | 89 | Real gateways not used |
| Customer communication | 78 | No real delivery |
| Data integrity | 88 | Prices are plain numbers, like the rest of the platform |
| Security and permissions | 87 | Automated checks, not an outside review |
| Interface | 83 | |
| Mobile | 78 | Home page only, no real phone |
| **Overall, for the one theme** | **84** | |

## J. Classification

**Production ready with minor outstanding issues**, for the one theme that exists. The reasons it is not simply "production ready":

1. One real M-Pesa payment, one card payment and one message should be seen to work first.
2. The second theme the brief asks about does not exist.

Known limits:

- A membership with a start date in the future opens the door at once.
- Cancelling a membership does not cancel classes already booked.
- Refunds are recorded here, not sent to the gateway.
- Memberships from before this work have no payment record.

## After deploying

1. Run `npx prisma generate`, then `npx prisma db push`. It adds optional fields and indexes.
2. Redeploy the workers: renewals, reminders and retries run there.
3. Give people who work at a gym one of the three gym roles. Trainers added on the Trainers page have theirs.
4. Set `CRON_SECRET`. The gym reminder address has no built-in secret any more.
5. Gyms whose website still shows old invented text should edit it in the website builder. Text they already saved is not changed.
