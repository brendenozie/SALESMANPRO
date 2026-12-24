# Healthcare and clinics: audit and certification

2026-12-24. Verified by `npm run test:healthcare` (31 checks through the real API routes and a real local database, synthetic patients only) and by booking a visit on the website in a browser against that database.

## What was wrong, and is fixed

### P0: security, data loss, false claims

| Problem | Fix |
| --- | --- |
| Editing a prescription **deleted** it: `PUT /api/admin/prescriptions/[id]` contained the delete code, and there was no `DELETE` | Real update and delete. Dispensed prescriptions are kept |
| A website booking joined whatever account used the typed email, in any store | Joins only a signed-in person, or a patient the clinic already holds (ADR-032) |
| The prescriptions, lab, referral and billing pages opened for anyone with `healthcare.view`, including reception | Each page asks for the permission of its work |
| Staff of any role could read a patient's prescriptions and lab results through the patient portal APIs, across clinics when their session held no company | The portal answers for the signed-in person only |
| Staff could change the sign-in email of an owner or colleague who was also a patient or doctor | `mayEditLogin` guards both forms |
| Two people could dispense the same prescription, or book the same doctor, at once | Checked inside the transaction, with the shared day guard |
| Every clinic's website claimed "ISO 9001 Certified", "98% Patient Satisfaction", "24/7 Emergency Response", "NHIF accepted", invented doctors, reviews and a 4.9 rating, a "10k+ strong" patient network, and sent WhatsApp enquiries to a placeholder number | Removed from the theme and the starter data. The site shows the clinic's own records or leaves the section out |
| Patient lists were sent with a shared-cache header | `private, no-store` |

### P1: broken workflows

| Problem | Fix |
| --- | --- |
| Patient sign-in, registration and profile pages posted to APIs that do not exist | They use the platform's sign-in and return to a new "My care" page |
| Contact and enquiry forms always failed: wrong field names | Fixed. Messages reach the dashboard inbox |
| `/patient` and `/doctor`, where sign-in sends people, did not exist | Added |
| **Every doctor added in the dashboard was treated as a cashier** and refused by all clinical screens | Doctors get clinical access (`lib/rbac/roleTemplates.ts`) |
| Nurses, lab technicians and pharmacists could not open the screens their role lands on | `healthcare.triage`, `healthcare.lab`, `healthcare.pharmacy` and role templates (ADR-031) |
| Doctors saw no appointments in the admin list | Filter used the account id instead of the doctor id |
| Patients and doctors could not cancel or add notes: the API wrote a column that did not exist | Columns added |
| Times were a fixed list, whatever the opening hours, leave, shifts or service length | Real availability |
| Past dates, inactive services and unknown doctors were accepted | Refused |
| No message was sent for any appointment event | Received, confirmed, moved, cancelled, 24-hour reminder and follow-up reminder, retried on failure |
| Invoices could not be created, and the list refreshed with the platform's own subscription invoices | Fixed, with part payments and balances |
| No screen could dispense a prescription | Dispense button: takes stock, logs it, can add an invoice |
| The sales report was always zero | Counts money received on patient bills |
| Saving clinic settings with notifications off switched off website analytics | The two are separate. Settings now cover hours, closed dates and booking rules |
| Reception could not register anyone who had an account at another store | They get a file at the clinic, and the other account is neither changed nor shown |
| Changes to services and doctors took up to 10 minutes to reach the website | Refreshed on save; the booking page is always live |
| Failed saves showed "[object Object]" | Shows the reason |

### P2

Prices showed `$` for every clinic. Appointment times shifted with the server's time zone. Editing a doctor saved "N/A" and a placeholder picture as real data. Any appointment status could follow any other. Deleting an appointment erased history; it now cancels. Patients with a medical history can no longer be deleted. Opening a clinical record, recording, amending, verifying and dispensing are written to the audit log.

## Routes

| Area | Routes |
| --- | --- |
| Website | `/site/[slug]`, and under `/healthcare`: `services`, `doctors`, `booking`, `about`, `contact`, `helpcenter`, `profile` (My care), `login`, `signup`, `products`, `cart`, `checkout`, policies. `book`, `categories` and `trackorder` redirect |
| Admin | `/admin/[slug]/health-appointments`, `-queue`, `-patients`, `-doctors`, `-staff`, `-services`, `-prescriptions`, `-lab`, `-referrals`, `-billing`, `-inventory`, `-pos`, `-reports`, `-settings` |
| Portals | `/doctor/[slug]`, `/patient/[slug]` |
| Public API | `GET, POST /api/site/[slug]/healthcare/booking` |
| Patient API | `/api/site/[slug]/me/healthcare`, `/api/patient/*` |
| Doctor API | `/api/doctor/profile/*` |
| Admin API | `/api/admin/appointments`, `health-queue`, `patients`, `doctors`, `health-emr`, `health-lab`, `health-referrals`, `prescriptions`, `health-billing`, `health-services`, `health-settings`, `health-inventory`, `health-reports/*` |

Models: `Appointment`, `Patient`, `Doctor`, `Service`, `ClinicalEncounter`, `Diagnosis`, `Prescription`, `LabOrder`, `Referral`, `PatientInvoices`, with `StaffProfile`, `StaffSchedule`, `StaffLeave`, `InventoryItem` and `ServiceDayGuard` shared with the rest of the platform.

## How information travels

| Action | Stored in | Seen by | Message |
| --- | --- | --- | --- |
| Website booking | `Appointment` | Queue, appointments, doctor portal, My care | Patient, clinic admins, chosen doctor |
| Confirm, move, cancel | `Appointment` | The same | Patient and doctor |
| Check-in | `Appointment.status` | Queue, doctor portal | Doctor |
| Vitals and consultation | `ClinicalEncounter` | Vitals: nurses. Notes: `healthcare.manage` | None |
| Prescription | `Prescription` | Doctor, pharmacy, My care | None |
| Lab order and result | `LabOrder` | Lab, doctor. Patient once verified | None |
| Invoice and payment | `PatientInvoices` | Billing, reports, My care | None |
| Service, doctor, hours | `Service`, `Doctor`, `Company` | Website and booking page at once | None |
| Enquiry | `Conversation` | Dashboard messages | Clinic admins |

Patients are reached by WhatsApp, then email, then SMS. Messages never name the service.

## Website builder

The home page has nine sections that can be moved, hidden and edited: hero, services, doctors, about, reviews, articles, questions, contact, enquiry. Headings, descriptions, button text and pictures are edited on the page. Names, prices, hours and contact details are not: they come from the dashboard, so the site and the booking page cannot disagree. A section with nothing to show is hidden from visitors, and the builder says where to add its content.

## What was tested, and how

| Workflow | Result |
| --- | --- |
| 1. Website, service, doctor, booking, admin sees it | Passed, by test and in the browser |
| 2. Request, confirm, assign, patient and doctor told | Passed (A2, B1, C1) |
| 3. Check-in, vitals, consultation, prescription, lab, dispensing | Passed (C1, E1, E2) |
| 4. Invoice, part payment, payment, reports | Passed (F1). Payments are recorded by staff, not taken online |
| 5. Service created, shown, booked, switched off | Passed (F3) |
| 6. Staff member added, role, permitted and refused work | Passed (E2, F5) |
| 7. Cancel and move, by patient and by clinic | Passed (B1, C4, D1, D4) |
| Ten people racing for one slot, two for one payment, two for one prescription | One wins each time (A3, F1, E1) |
| Another clinic trying to read or change records | Refused in eleven ways (E3) |

`npm run test:staff-api` on the 25 clinic admin routes: 279 calls, none failed.

Not tested: real WhatsApp, email and SMS delivery (sending was replaced in the tests), a production build, page speed, and screen readers. Admin, doctor and patient screens were checked by rendering them and through their APIs, not by clicking. The dark theme was checked in code only.

## Scorecard

Scores reflect what the tests above show, and lose marks for what was not tested.

| Area | Score | Why not higher |
| --- | ---: | --- |
| Public website | 88 | Booking page seen in a browser at phone width; other pages rendered in tests |
| Patient registration and experience | 82 | Sign-in is the platform's and was not exercised end to end |
| Appointment booking | 95 | No waiting list |
| Admin dashboard | 80 | Not clicked through |
| Patient management | 88 | No merging of duplicate files |
| Staff dashboard and permissions | 88 | Reception gets no alert for new requests |
| Practitioner workflows | 84 | The doctor portal has no consultation form; doctors use the queue |
| Clinical operations | 88 | |
| Backend and API | 92 | |
| Database integrity | 88 | Patients share the platform account model |
| Frontend and backend communication | 90 | |
| Admin and staff communication | 85 | |
| Notifications | 82 | Delivery through real gateways not tested |
| Security and tenant isolation | 92 | |
| Global theme | 85 | Inherited everywhere, no local switch. Dark mode not viewed |
| Mobile | 78 | One page viewed |
| Performance | N/A | Not measured on a production build |

## Left for later

| Item | Priority | Note |
| --- | --- | --- |
| Paying a patient bill online | P2 | Must go through `syncAuthoritativePayment` |
| Notifying reception staff, not only admins, of new requests | P2 | They see them in the queue |
| Departments as records | P3 | A text field on staff today. The doctors page filters by specialty |
| Family members under one account | P3 | The name typed when booking is kept on each visit |
| Desktop sync for nurse, lab and pharmacy roles | P3 | Sync still asks for `healthcare.manage` for clinical records |
| Telemedicine, insurance claims | N/A | Not supported. The site no longer advertises them |

## After deploying

1. Run `npx prisma db push`. It adds optional fields and three indexes; no data changes.
2. Give existing nurses, lab technicians and pharmacists the new role templates.
3. Ask each clinic to open Clinic settings and check its opening hours. Until it saves them, bookings are offered from 09:00 to 18:00.
