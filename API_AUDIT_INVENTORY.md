# API Audit Inventory

- **Git Commit**: `61e937abf`
- **Discovered At**: `2026-12-25T06:11:25.434Z`
- **Total Route Files**: **1609**
- **Total HTTP Method Handlers (Audit Denominator)**: **2671**
- **Total Audit Batches**: **155**

## Denominator Breakdown

### By HTTP Method
| Method | Handler Count |
|---|---:|
| GET | 1095 |
| POST | 820 |
| DELETE | 271 |
| PATCH | 217 |
| PUT | 193 |
| OPTIONS | 74 |
| UNKNOWN | 1 |

### By Priority Tier
| Tier | Handler Count |
|---|---:|
| P0 (Critical Security & Financial) | 1856 |
| P1 (Core Multi-Tenant Operations) | 248 |
| P2 (Platform & Verticals) | 441 |
| P3 (System, Cron & Utilities) | 126 |

### By Access Level (Static Initial Classification)
| Access Level | Handler Count |
|---|---:|
| admin | 1552 |
| authenticated | 538 |
| unclassified_or_public | 406 |
| super-admin | 132 |
| cron | 21 |
| webhook | 14 |
| public | 8 |

### Infrastructure Signals (Route Files)
- **Routes accessing Prisma/MongoDB**: 1218 / 1609
- **Routes with external dependencies**: 308 / 1609
- **Routes with cache signals**: 594 / 1609
- **Routes with rate-limiting signals**: 1543 / 1609

### Static Risk Flags (Initial Automated Triage — Requires Batch Verification)
| Static Flag | Route Files Flagged |
|---|---:|
| `WILDCARD_CORS` | 1190 |
| `NO_AUTH_DETECTED` | 286 |
| `NO_SCHEMA_VALIDATION_DETECTED` | 101 |
| `BODY_COMPANY_ID_TRUST_RISK` | 89 |
| `NO_RATE_LIMIT` | 66 |
| `UNBOUNDED_FINDMANY_RISK` | 29 |
| `NO_TRY_CATCH` | 28 |
| `POTENTIAL_N_PLUS_1_LOOP` | 5 |

## Category Breakdown
| Category | Priority | Route Files | HTTP Handlers |
|---|---|---:|---:|
| admin | P0 | 860 | 1552 |
| site | P2 | 94 | 135 |
| super-admin | P0 | 89 | 132 |
| ai | P2 | 58 | 75 |
| pos | P0 | 26 | 52 |
| shop | P2 | 31 | 49 |
| ghuba | P1 | 30 | 45 |
| teacher | P1 | 26 | 37 |
| lms | P2 | 18 | 34 |
| school | P1 | 20 | 31 |
| agent | P3 | 29 | 29 |
| payments | P0 | 23 | 26 |
| stores | P0 | 12 | 25 |
| benefits | P3 | 15 | 24 |
| services | P1 | 11 | 23 |
| notifications | P2 | 9 | 22 |
| sync | P3 | 10 | 21 |
| social | P2 | 14 | 19 |
| cron | P3 | 10 | 19 |
| auth | P0 | 9 | 17 |
| support | P2 | 10 | 16 |
| clients | P1 | 14 | 14 |
| rider | P1 | 11 | 14 |
| webhooks | P0 | 11 | 13 |
| pdf | P2 | 9 | 13 |
| doctor | P1 | 9 | 12 |
| student | P1 | 7 | 11 |
| media | P1 | 7 | 10 |
| access | P0 | 5 | 9 |
| user | P1 | 6 | 9 |
| devices | P3 | 4 | 9 |
| search | P2 | 4 | 8 |
| pay-links | P0 | 2 | 7 |
| logistics | P1 | 6 | 7 |
| patient | P1 | 6 | 7 |
| ads | P2 | 4 | 7 |
| documents | P2 | 6 | 7 |
| member | P2 | 5 | 7 |
| public | P3 | 5 | 7 |
| learning | P2 | 4 | 6 |
| marketing | P2 | 4 | 6 |
| parent | P1 | 5 | 5 |
| seo | P2 | 4 | 5 |
| integrations | P3 | 5 | 5 |
| mpesa | P0 | 2 | 4 |
| payment-settings | P0 | 2 | 4 |
| custom-domain | P1 | 2 | 4 |
| driver | P1 | 4 | 4 |
| events | P2 | 3 | 4 |
| loyalty | P2 | 2 | 4 |
| pay | P0 | 3 | 3 |
| get-user | P1 | 2 | 3 |
| me | P1 | 1 | 3 |
| stock-transfer | P1 | 1 | 3 |
| content | P2 | 3 | 3 |
| fitness | P2 | 2 | 3 |
| website-builder | P2 | 2 | 3 |
| companies | P0 | 1 | 2 |
| credit | P0 | 1 | 2 |
| orders | P0 | 1 | 2 |
| plans | P0 | 1 | 2 |
| register | P0 | 1 | 2 |
| subscriptions | P0 | 1 | 2 |
| properties | P1 | 2 | 2 |
| upload-url | P1 | 1 | 2 |
| analytics | P2 | 2 | 2 |
| attendance | P2 | 2 | 2 |
| conversations | P2 | 1 | 2 |
| events-attendees | P2 | 1 | 2 |
| training | P2 | 1 | 2 |
| context | P3 | 1 | 2 |
| country | P3 | 1 | 2 |
| listings | P1 | 1 | 1 |
| post-update-user | P1 | 1 | 1 |
| chat | P2 | 1 | 1 |
| post-email | P2 | 1 | 1 |
| post-notification | P2 | 1 | 1 |
| site-categories | P2 | 1 | 1 |
| whatsapp | P2 | 1 | 1 |
| contact | P3 | 1 | 1 |
| delete-favorite | P3 | 1 | 1 |
| download-desktop | P3 | 1 | 1 |
| get-subscriptions | P3 | 1 | 1 |
| health | P3 | 1 | 1 |
| route-access | P3 | 1 | 1 |
| staff | P3 | 1 | 1 |
| usd | P3 | 1 | 1 |

## Complete Handler Inventory

| API ID | Batch | Tier | Endpoint | Method | Access | Auth | DB Models | Static Flags | Status |
|---|---|---|---|---|---|---|---|---|---|
| API-0001-GET | BATCH-001 | P0 | `/api/access/adms` | GET | unclassified_or_public | None | accessDevice | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0001-POST | BATCH-001 | P0 | `/api/access/adms` | POST | unclassified_or_public | None | accessDevice | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0002-POST | BATCH-001 | P0 | `/api/access/events` | POST | authenticated | apiKey | accessDevice, accessEvent | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0002-GET | BATCH-001 | P0 | `/api/access/events` | GET | authenticated | apiKey | accessDevice, accessEvent | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0003-GET | BATCH-001 | P0 | `/api/access/points` | GET | unclassified_or_public | None | accessPoint | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0003-POST | BATCH-001 | P0 | `/api/access/points` | POST | unclassified_or_public | None | accessPoint | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0004-GET | BATCH-001 | P0 | `/api/access/policies` | GET | unclassified_or_public | None | accessPolicy | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0004-POST | BATCH-001 | P0 | `/api/access/policies` | POST | unclassified_or_public | None | accessPolicy | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0005-POST | BATCH-001 | P0 | `/api/access/visitors` | POST | unclassified_or_public | None | visitorPass | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0006-GET | BATCH-001 | P0 | `/api/admin/[slug]/analytics` | GET | admin | getServerSession | listingDailyMetric, marketplaceListings, storeDailyMetric | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0007-GET | BATCH-001 | P0 | `/api/admin/[slug]/blog-analytics` | GET | admin | getServerSession | blog, blogDailyMetric, blogReaction, comment… | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0008-GET | BATCH-001 | P0 | `/api/admin/[slug]/blog-comments` | GET | admin | getServerSession | comment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0008-PATCH | BATCH-001 | P0 | `/api/admin/[slug]/blog-comments` | PATCH | admin | getServerSession | comment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0009-GET | BATCH-001 | P0 | `/api/admin/[slug]/blogs` | GET | admin | getServerSession | blog | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0009-POST | BATCH-001 | P0 | `/api/admin/[slug]/blogs` | POST | admin | getServerSession | blog | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0010-GET | BATCH-001 | P0 | `/api/admin/[slug]/blogs/[id]` | GET | admin | getServerSession | blog, blogAuditLog, blogEditorialComment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0010-PATCH | BATCH-001 | P0 | `/api/admin/[slug]/blogs/[id]` | PATCH | admin | getServerSession | blog, blogAuditLog, blogEditorialComment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0010-DELETE | BATCH-001 | P0 | `/api/admin/[slug]/blogs/[id]` | DELETE | admin | getServerSession | blog, blogAuditLog, blogEditorialComment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0011-POST | BATCH-002 | P0 | `/api/admin/[slug]/blogs/[id]/ai` | POST | admin | getServerSession | blog | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0012-POST | BATCH-002 | P0 | `/api/admin/[slug]/blogs/[id]/distribute` | POST | admin | getServerSession | blog | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0013-GET | BATCH-002 | P0 | `/api/admin/[slug]/comments` | GET | admin | getServerSession | marketplaceListingComment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0013-PATCH | BATCH-002 | P0 | `/api/admin/[slug]/comments` | PATCH | admin | getServerSession | marketplaceListingComment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0014-GET | BATCH-002 | P0 | `/api/admin/[slug]/content-finance` | GET | admin | getServerSession | blog, contentAccess, podcast | NO_RATE_LIMIT | PASS |
| API-0015-GET | BATCH-002 | P0 | `/api/admin/[slug]/newsletter` | GET | admin | getServerSession | newsletterCampaign, newsletterSubscriber | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0015-POST | BATCH-002 | P0 | `/api/admin/[slug]/newsletter` | POST | admin | getServerSession | newsletterCampaign, newsletterSubscriber | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0016-GET | BATCH-002 | P0 | `/api/admin/[slug]/search-analytics` | GET | admin | verifyAuth |  | NO_RATE_LIMIT | PASS |
| API-0017-GET | BATCH-002 | P0 | `/api/admin/academic-levels` | GET | admin | withApiHandler(auth) | academicLevel | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0017-POST | BATCH-002 | P0 | `/api/admin/academic-levels` | POST | admin | withApiHandler(auth) | academicLevel | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0018-PATCH | BATCH-002 | P0 | `/api/admin/academic-levels/[id]` | PATCH | admin | withApiHandler(auth) | academicLevel | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0018-DELETE | BATCH-002 | P0 | `/api/admin/academic-levels/[id]` | DELETE | admin | withApiHandler(auth) | academicLevel | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0019-GET | BATCH-002 | P0 | `/api/admin/academic-terms` | GET | admin | withApiHandler(auth) | academicYear, term | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0019-POST | BATCH-002 | P0 | `/api/admin/academic-terms` | POST | admin | withApiHandler(auth) | academicYear, term | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0020-PATCH | BATCH-002 | P0 | `/api/admin/academic-terms/[id]` | PATCH | admin | withApiHandler(auth) | term | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0020-PUT | BATCH-002 | P0 | `/api/admin/academic-terms/[id]` | PUT | admin | withApiHandler(auth) | term | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0020-DELETE | BATCH-002 | P0 | `/api/admin/academic-terms/[id]` | DELETE | admin | withApiHandler(auth) | term | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0021-PATCH | BATCH-003 | P0 | `/api/admin/academic-terms/[id]/activate` | PATCH | admin | None | term | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0022-GET | BATCH-003 | P0 | `/api/admin/academic-years` | GET | admin | None | academicYear | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0022-POST | BATCH-003 | P0 | `/api/admin/academic-years` | POST | admin | None | academicYear | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0023-PATCH | BATCH-003 | P0 | `/api/admin/academic-years/[id]` | PATCH | admin | None | academicYear | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0023-PUT | BATCH-003 | P0 | `/api/admin/academic-years/[id]` | PUT | admin | None | academicYear | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0023-DELETE | BATCH-003 | P0 | `/api/admin/academic-years/[id]` | DELETE | admin | None | academicYear | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0024-PATCH | BATCH-003 | P0 | `/api/admin/academic-years/[id]/activate` | PATCH | admin | None | academicYear | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0025-GET | BATCH-003 | P0 | `/api/admin/academic-years/[id]/terms` | GET | admin | None | term | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0025-POST | BATCH-003 | P0 | `/api/admin/academic-years/[id]/terms` | POST | admin | None | term | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0026-PATCH | BATCH-003 | P0 | `/api/admin/academic-years/[id]/terms/[termId]` | PATCH | admin | None | term | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0026-PUT | BATCH-003 | P0 | `/api/admin/academic-years/[id]/terms/[termId]` | PUT | admin | None | term | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0026-DELETE | BATCH-003 | P0 | `/api/admin/academic-years/[id]/terms/[termId]` | DELETE | admin | None | term | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0027-PATCH | BATCH-003 | P0 | `/api/admin/academic-years/[id]/terms/[termId]/activate` | PATCH | admin | None | term | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0028-GET | BATCH-003 | P0 | `/api/admin/academic-years/active` | GET | admin | None | academicYear | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0029-GET | BATCH-003 | P0 | `/api/admin/academic-years/session` | GET | admin | None | academicYear | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0030-GET | BATCH-003 | P0 | `/api/admin/activities` | GET | admin | None | activity | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0030-POST | BATCH-003 | P0 | `/api/admin/activities` | POST | admin | None | activity | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0031-GET | BATCH-004 | P0 | `/api/admin/activities/[id]` | GET | admin | withApiHandler(auth) | activity, activityAssignment, activityAttempt | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0031-PATCH | BATCH-004 | P0 | `/api/admin/activities/[id]` | PATCH | admin | withApiHandler(auth) | activity, activityAssignment, activityAttempt | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0031-DELETE | BATCH-004 | P0 | `/api/admin/activities/[id]` | DELETE | admin | withApiHandler(auth) | activity, activityAssignment, activityAttempt | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0032-GET | BATCH-004 | P0 | `/api/admin/activity-assignments` | GET | admin | withApiHandler(auth) | activity, activityAssignment, studentAcademicLevel | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0032-POST | BATCH-004 | P0 | `/api/admin/activity-assignments` | POST | admin | withApiHandler(auth) | activity, activityAssignment, studentAcademicLevel | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0033-GET | BATCH-004 | P0 | `/api/admin/activity-attempts` | GET | admin | None | activity, activityAssignment, activityAttempt, company… | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, WILDCARD_CORS | PASS |
| API-0033-POST | BATCH-004 | P0 | `/api/admin/activity-attempts` | POST | admin | None | activity, activityAssignment, activityAttempt, company… | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, WILDCARD_CORS | PASS |
| API-0034-GET | BATCH-004 | P0 | `/api/admin/activity-types` | GET | admin | None | activityType | NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0034-POST | BATCH-004 | P0 | `/api/admin/activity-types` | POST | admin | None | activityType | NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0035-GET | BATCH-004 | P0 | `/api/admin/agent-product-request` | GET | admin | withApiHandler(auth) | request | WILDCARD_CORS | PASS |
| API-0036-GET | BATCH-004 | P0 | `/api/admin/agents` | GET | admin | withApiHandler(auth) | commission, transaction, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0036-POST | BATCH-004 | P0 | `/api/admin/agents` | POST | admin | withApiHandler(auth) | commission, transaction, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0037-PUT | BATCH-004 | P0 | `/api/admin/agents/[agentId]` | PUT | admin | None | salesAgent, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0037-DELETE | BATCH-004 | P0 | `/api/admin/agents/[agentId]` | DELETE | admin | None | salesAgent, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0038-GET | BATCH-004 | P0 | `/api/admin/announcements` | GET | admin | withApiHandler(auth) | announcement | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0038-POST | BATCH-004 | P0 | `/api/admin/announcements` | POST | admin | withApiHandler(auth) | announcement | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0039-GET | BATCH-004 | P0 | `/api/admin/announcements/[id]` | GET | admin | withApiHandler(auth) | announcement | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0039-PATCH | BATCH-004 | P0 | `/api/admin/announcements/[id]` | PATCH | admin | withApiHandler(auth) | announcement | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0039-DELETE | BATCH-004 | P0 | `/api/admin/announcements/[id]` | DELETE | admin | withApiHandler(auth) | announcement | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0040-GET | BATCH-004 | P0 | `/api/admin/appointments` | GET | admin | withApiHandler(auth) | appointment, consumer, serviceBooking, staffProfile… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0040-POST | BATCH-004 | P0 | `/api/admin/appointments` | POST | admin | withApiHandler(auth) | appointment, consumer, serviceBooking, staffProfile… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0041-GET | BATCH-005 | P0 | `/api/admin/appointments/[id]` | GET | admin | withApiHandler(auth) | appointment, serviceBooking | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0041-PUT | BATCH-005 | P0 | `/api/admin/appointments/[id]` | PUT | admin | withApiHandler(auth) | appointment, serviceBooking | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0041-DELETE | BATCH-005 | P0 | `/api/admin/appointments/[id]` | DELETE | admin | withApiHandler(auth) | appointment, serviceBooking | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0042-GET | BATCH-005 | P0 | `/api/admin/asset-tracking` | GET | admin | withApiHandler(auth) | assetTracking | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0042-POST | BATCH-005 | P0 | `/api/admin/asset-tracking` | POST | admin | withApiHandler(auth) | assetTracking | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0043-GET | BATCH-005 | P0 | `/api/admin/assignment-questions` | GET | admin | withApiHandler(auth) | courseAssignmentQuestion | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0043-POST | BATCH-005 | P0 | `/api/admin/assignment-questions` | POST | admin | withApiHandler(auth) | courseAssignmentQuestion | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0044-GET | BATCH-005 | P0 | `/api/admin/assignment-questions/[id]` | GET | admin | withApiHandler(auth) | examQuestion | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0044-PATCH | BATCH-005 | P0 | `/api/admin/assignment-questions/[id]` | PATCH | admin | withApiHandler(auth) | examQuestion | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0044-DELETE | BATCH-005 | P0 | `/api/admin/assignment-questions/[id]` | DELETE | admin | withApiHandler(auth) | examQuestion | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0045-GET | BATCH-005 | P0 | `/api/admin/assignment-submissions` | GET | admin | withApiHandler(auth) | assignmentSubmission, courseAssignment, student | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0045-POST | BATCH-005 | P0 | `/api/admin/assignment-submissions` | POST | admin | withApiHandler(auth) | assignmentSubmission, courseAssignment, student | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0046-PATCH | BATCH-005 | P0 | `/api/admin/assignment-submissions/[id]` | PATCH | admin | withApiHandler(auth) | assignmentQuestionResponse, assignmentSubmission, grade | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0046-DELETE | BATCH-005 | P0 | `/api/admin/assignment-submissions/[id]` | DELETE | admin | withApiHandler(auth) | assignmentQuestionResponse, assignmentSubmission, grade | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0047-GET | BATCH-005 | P0 | `/api/admin/assignments` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0047-POST | BATCH-005 | P0 | `/api/admin/assignments` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0048-GET | BATCH-005 | P0 | `/api/admin/assignments/[id]` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0048-PATCH | BATCH-005 | P0 | `/api/admin/assignments/[id]` | PATCH | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0048-DELETE | BATCH-005 | P0 | `/api/admin/assignments/[id]` | DELETE | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0049-GET | BATCH-005 | P0 | `/api/admin/attendance` | GET | admin | verifyAuth | attendanceRecord, classroom, educator, staffAttendanceRecord… | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0049-POST | BATCH-005 | P0 | `/api/admin/attendance` | POST | admin | verifyAuth | attendanceRecord, classroom, educator, staffAttendanceRecord… | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0050-PUT | BATCH-005 | P0 | `/api/admin/attendance/[deliveryId]` | PUT | admin | withApiHandler(auth) | delivery | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0050-DELETE | BATCH-005 | P0 | `/api/admin/attendance/[deliveryId]` | DELETE | admin | withApiHandler(auth) | delivery | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0051-POST | BATCH-006 | P0 | `/api/admin/attendance/biometric` | POST | admin | apiKey | device, staffAttendanceRecord, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0052-POST | BATCH-006 | P0 | `/api/admin/attendance/geofence` | POST | admin | None | company, staffAttendanceRecord | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0053-POST | BATCH-006 | P0 | `/api/admin/attendance/manual` | POST | admin | None | staffAttendanceRecord | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0054-GET | BATCH-006 | P0 | `/api/admin/attendance/monthly-register` | GET | admin | None | attendanceRecord, company, student | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0055-PATCH | BATCH-006 | P0 | `/api/admin/attendees` | PATCH | admin | None | eventTicketAttendee | NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0055-PUT | BATCH-006 | P0 | `/api/admin/attendees` | PUT | admin | None | eventTicketAttendee | NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0056-GET | BATCH-006 | P0 | `/api/admin/automotive/margins` | GET | admin | verifyAuth | product | NO_RATE_LIMIT | PASS |
| API-0057-POST | BATCH-006 | P0 | `/api/admin/automotive/status` | POST | admin | verifyAuth | marketplaceListings | NO_RATE_LIMIT | PASS |
| API-0058-GET | BATCH-006 | P0 | `/api/admin/backup/list` | GET | admin | withApiHandler(auth) | databaseBackup | WILDCARD_CORS | PASS |
| API-0059-GET | BATCH-006 | P0 | `/api/admin/billing` | GET | admin | None | delivery, invoice, transportFuelLog, transportMaintenance | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0059-POST | BATCH-006 | P0 | `/api/admin/billing` | POST | admin | None | delivery, invoice, transportFuelLog, transportMaintenance | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0060-GET | BATCH-006 | P0 | `/api/admin/billing/invoices` | GET | admin | withApiHandler(auth) | patientInvoices | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0061-GET | BATCH-007 | P0 | `/api/admin/billing/transactions` | GET | admin | withApiHandler(auth) | billingTransaction | WILDCARD_CORS | PASS |
| API-0062-PATCH | BATCH-007 | P0 | `/api/admin/calendar-services` | PATCH | admin | None | customerOrder, orderItem | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0063-GET | BATCH-007 | P0 | `/api/admin/campaigns` | GET | admin | withApiHandler(auth) | campaign | WILDCARD_CORS | PASS |
| API-0063-POST | BATCH-007 | P0 | `/api/admin/campaigns` | POST | admin | withApiHandler(auth) | campaign | WILDCARD_CORS | PASS |
| API-0064-PUT | BATCH-007 | P0 | `/api/admin/campaigns/[id]` | PUT | admin | withApiHandler(auth) | campaign | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0064-DELETE | BATCH-007 | P0 | `/api/admin/campaigns/[id]` | DELETE | admin | withApiHandler(auth) | campaign | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0065-GET | BATCH-007 | P0 | `/api/admin/cases` | GET | admin | withApiHandler(auth) | auditLog, case, client, expert | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0065-POST | BATCH-007 | P0 | `/api/admin/cases` | POST | admin | withApiHandler(auth) | auditLog, case, client, expert | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0066-GET | BATCH-007 | P0 | `/api/admin/cases/[id]` | GET | admin | withApiHandler(auth) | case | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0066-PUT | BATCH-007 | P0 | `/api/admin/cases/[id]` | PUT | admin | withApiHandler(auth) | case | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0066-DELETE | BATCH-007 | P0 | `/api/admin/cases/[id]` | DELETE | admin | withApiHandler(auth) | case | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0067-GET | BATCH-007 | P0 | `/api/admin/cbc/broadsheet` | GET | admin | getServerSession | company, course, grade, student | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0068-PUT | BATCH-007 | P0 | `/api/admin/check-in` | PUT | admin | withApiHandler(auth) | eventTicketAttendee | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0068-PATCH | BATCH-007 | P0 | `/api/admin/check-in` | PATCH | admin | withApiHandler(auth) | eventTicketAttendee | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0069-PUT | BATCH-007 | P0 | `/api/admin/check-in/[registrationId]` | PUT | admin | withApiHandler(auth) | eventTicketAttendee | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0069-PATCH | BATCH-007 | P0 | `/api/admin/check-in/[registrationId]` | PATCH | admin | withApiHandler(auth) | eventTicketAttendee | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0070-POST | BATCH-007 | P0 | `/api/admin/check-in/scan` | POST | admin | None | eventTicketAttendee | NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0071-GET | BATCH-008 | P0 | `/api/admin/checkout-store-payments` | GET | admin | verifyAuth | company, staffProfile | NO_RATE_LIMIT | PASS |
| API-0072-GET | BATCH-008 | P0 | `/api/admin/checkout-store-payments/[id]` | GET | admin | withApiHandler(auth) | subscriptionCompany | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0072-PUT | BATCH-008 | P0 | `/api/admin/checkout-store-payments/[id]` | PUT | admin | withApiHandler(auth) | subscriptionCompany | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0072-DELETE | BATCH-008 | P0 | `/api/admin/checkout-store-payments/[id]` | DELETE | admin | withApiHandler(auth) | subscriptionCompany | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0073-GET | BATCH-008 | P0 | `/api/admin/class-schedules` | GET | admin | withApiHandler(auth) | academicLevel, classSchedule, classroom, course… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0073-POST | BATCH-008 | P0 | `/api/admin/class-schedules` | POST | admin | withApiHandler(auth) | academicLevel, classSchedule, classroom, course… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0074-GET | BATCH-008 | P0 | `/api/admin/class-schedules/[id]` | GET | admin | withApiHandler(auth) | academicLevel, classSchedule, classroom, course… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0074-PATCH | BATCH-008 | P0 | `/api/admin/class-schedules/[id]` | PATCH | admin | withApiHandler(auth) | academicLevel, classSchedule, classroom, course… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0074-DELETE | BATCH-008 | P0 | `/api/admin/class-schedules/[id]` | DELETE | admin | withApiHandler(auth) | academicLevel, classSchedule, classroom, course… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0075-GET | BATCH-008 | P0 | `/api/admin/classrooms` | GET | admin | withApiHandler(auth) | classroom | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0075-POST | BATCH-008 | P0 | `/api/admin/classrooms` | POST | admin | withApiHandler(auth) | classroom | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0076-GET | BATCH-008 | P0 | `/api/admin/classrooms/[id]` | GET | admin | withApiHandler(auth) | classroom | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0076-PATCH | BATCH-008 | P0 | `/api/admin/classrooms/[id]` | PATCH | admin | withApiHandler(auth) | classroom | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0076-DELETE | BATCH-008 | P0 | `/api/admin/classrooms/[id]` | DELETE | admin | withApiHandler(auth) | classroom | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0077-GET | BATCH-008 | P0 | `/api/admin/client-product-request` | GET | admin | withApiHandler(auth) | request | WILDCARD_CORS | PASS |
| API-0078-GET | BATCH-008 | P0 | `/api/admin/clients` | GET | admin | withApiHandler(auth) | client, customerOrder, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0078-POST | BATCH-008 | P0 | `/api/admin/clients` | POST | admin | withApiHandler(auth) | client, customerOrder, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0078-PUT | BATCH-008 | P0 | `/api/admin/clients` | PUT | admin | withApiHandler(auth) | client, customerOrder, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0078-DELETE | BATCH-008 | P0 | `/api/admin/clients` | DELETE | admin | withApiHandler(auth) | client, customerOrder, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0079-GET | BATCH-008 | P0 | `/api/admin/clients/[clientId]` | GET | admin | withApiHandler(auth) | client, request, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0079-PATCH | BATCH-008 | P0 | `/api/admin/clients/[clientId]` | PATCH | admin | withApiHandler(auth) | client, request, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0079-DELETE | BATCH-008 | P0 | `/api/admin/clients/[clientId]` | DELETE | admin | withApiHandler(auth) | client, request, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0080-POST | BATCH-008 | P0 | `/api/admin/commission-rates` | POST | admin | verifyAuth, withApiHandler(auth) | commissionRate | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0080-GET | BATCH-008 | P0 | `/api/admin/commission-rates` | GET | admin | verifyAuth, withApiHandler(auth) | commissionRate | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0081-GET | BATCH-009 | P0 | `/api/admin/commission-rates/[id]` | GET | admin | verifyAuth, withApiHandler(auth) | task | WILDCARD_CORS | PASS |
| API-0082-GET | BATCH-009 | P0 | `/api/admin/commissions` | GET | admin | withApiHandler(auth) | commission, commissionRate, salesAgent | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0083-GET | BATCH-009 | P0 | `/api/admin/commissions/[id]` | GET | admin | withApiHandler(auth) | classroom | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0083-PATCH | BATCH-009 | P0 | `/api/admin/commissions/[id]` | PATCH | admin | withApiHandler(auth) | classroom | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0083-DELETE | BATCH-009 | P0 | `/api/admin/commissions/[id]` | DELETE | admin | withApiHandler(auth) | classroom | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0084-GET | BATCH-009 | P0 | `/api/admin/communications` | GET | admin | withApiHandler(auth) | communication, company | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0084-POST | BATCH-009 | P0 | `/api/admin/communications` | POST | admin | withApiHandler(auth) | communication, company | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0085-PUT | BATCH-009 | P0 | `/api/admin/communications/[commId]` | PUT | admin | withApiHandler(auth) | communication, company | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0085-DELETE | BATCH-009 | P0 | `/api/admin/communications/[commId]` | DELETE | admin | withApiHandler(auth) | communication, company | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0086-GET | BATCH-009 | P0 | `/api/admin/companies` | GET | admin | withApiHandler(auth) | company | WILDCARD_CORS | PASS |
| API-0087-GET | BATCH-009 | P0 | `/api/admin/companies-full-list` | GET | admin | withApiHandler(auth) | company | WILDCARD_CORS | PASS |
| API-0088-GET | BATCH-009 | P0 | `/api/admin/companies-full-list/[id]` | GET | admin | withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0088-PATCH | BATCH-009 | P0 | `/api/admin/companies-full-list/[id]` | PATCH | admin | withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0088-DELETE | BATCH-009 | P0 | `/api/admin/companies-full-list/[id]` | DELETE | admin | withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0089-POST | BATCH-009 | P0 | `/api/admin/companies-full-list/[id]/subscriptions` | POST | admin | None | subscriptionCompany | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0090-GET | BATCH-009 | P0 | `/api/admin/companies/[id]` | GET | admin | withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0090-PATCH | BATCH-009 | P0 | `/api/admin/companies/[id]` | PATCH | admin | withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0090-DELETE | BATCH-009 | P0 | `/api/admin/companies/[id]` | DELETE | admin | withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0091-POST | BATCH-010 | P0 | `/api/admin/companies/[id]/clone` | POST | admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0092-POST | BATCH-010 | P0 | `/api/admin/companies/[id]/subscriptions` | POST | admin | None | subscriptionCompany | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0093-GET | BATCH-010 | P0 | `/api/admin/company-admin-dashboard-summary` | GET | admin | withApiHandler(auth) | customerOrder, event, orderItem | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0094-GET | BATCH-010 | P0 | `/api/admin/company-admin-dashboard-summary/[id]` | GET | admin | withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0094-PATCH | BATCH-010 | P0 | `/api/admin/company-admin-dashboard-summary/[id]` | PATCH | admin | withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0094-DELETE | BATCH-010 | P0 | `/api/admin/company-admin-dashboard-summary/[id]` | DELETE | admin | withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0095-GET | BATCH-010 | P0 | `/api/admin/company-attendees` | GET | admin | withApiHandler(auth) | company, eventRegistration | WILDCARD_CORS | PASS |
| API-0096-GET | BATCH-010 | P0 | `/api/admin/company-attendees/[registrationId]` | GET | admin | withApiHandler(auth) | eventRegistration | WILDCARD_CORS | PASS |
| API-0097-PUT | BATCH-010 | P0 | `/api/admin/company-attendees/[registrationId]/status` | PUT | admin | withApiHandler(auth) | company, eventRegistration | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0098-PUT | BATCH-010 | P0 | `/api/admin/company-check-in/[registrationId]` | PUT | admin | withApiHandler(auth) | company, eventRegistration | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0099-GET | BATCH-010 | P0 | `/api/admin/company-events` | GET | admin | withApiHandler(auth) | company, event, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0099-POST | BATCH-010 | P0 | `/api/admin/company-events` | POST | admin | withApiHandler(auth) | company, event, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0100-POST | BATCH-010 | P0 | `/api/admin/company-events-pos-sale` | POST | admin | withApiHandler(auth) | consumer, customerOrder, event, eventRegistration… | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0101-GET | BATCH-011 | P0 | `/api/admin/company-events/[eventId]` | GET | admin | withApiHandler(auth) | company, event | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0101-PUT | BATCH-011 | P0 | `/api/admin/company-events/[eventId]` | PUT | admin | withApiHandler(auth) | company, event | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0101-DELETE | BATCH-011 | P0 | `/api/admin/company-events/[eventId]` | DELETE | admin | withApiHandler(auth) | company, event | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0102-GET | BATCH-011 | P0 | `/api/admin/company-events/[eventId]/check-in-attendees` | GET | admin | withApiHandler(auth) | eventRegistration | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0103-POST | BATCH-011 | P0 | `/api/admin/company-locations` | POST | admin | withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0103-GET | BATCH-011 | P0 | `/api/admin/company-locations` | GET | admin | withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0104-GET | BATCH-011 | P0 | `/api/admin/company-locations/[id]` | GET | admin | withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0104-PATCH | BATCH-011 | P0 | `/api/admin/company-locations/[id]` | PATCH | admin | withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0104-DELETE | BATCH-011 | P0 | `/api/admin/company-locations/[id]` | DELETE | admin | withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0105-GET | BATCH-011 | P0 | `/api/admin/company-orders` | GET | admin | withApiHandler(auth) | company, customerOrder | WILDCARD_CORS | PASS |
| API-0106-GET | BATCH-011 | P0 | `/api/admin/company-orders/[orderId]` | GET | admin | withApiHandler(auth) | company, customerOrder, marketplaceListings, orderItem… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0106-PUT | BATCH-011 | P0 | `/api/admin/company-orders/[orderId]` | PUT | admin | withApiHandler(auth) | company, customerOrder, marketplaceListings, orderItem… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0107-GET | BATCH-011 | P0 | `/api/admin/company-orders/company-tickets` | GET | admin | withApiHandler(auth) | company, marketplaceListings, productCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0107-POST | BATCH-011 | P0 | `/api/admin/company-orders/company-tickets` | POST | admin | withApiHandler(auth) | company, marketplaceListings, productCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0108-GET | BATCH-011 | P0 | `/api/admin/company-orders/company-tickets/[ticketProductId]` | GET | admin | withApiHandler(auth) | company, marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0108-PUT | BATCH-011 | P0 | `/api/admin/company-orders/company-tickets/[ticketProductId]` | PUT | admin | withApiHandler(auth) | company, marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0108-DELETE | BATCH-011 | P0 | `/api/admin/company-orders/company-tickets/[ticketProductId]` | DELETE | admin | withApiHandler(auth) | company, marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0109-GET | BATCH-011 | P0 | `/api/admin/consumers` | GET | admin | withApiHandler(auth) | consumer, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0109-POST | BATCH-011 | P0 | `/api/admin/consumers` | POST | admin | withApiHandler(auth) | consumer, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0110-PUT | BATCH-011 | P0 | `/api/admin/consumers/[consumerId]` | PUT | admin | None | consumer, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0110-DELETE | BATCH-011 | P0 | `/api/admin/consumers/[consumerId]` | DELETE | admin | None | consumer, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0111-POST | BATCH-012 | P0 | `/api/admin/contact` | POST | admin | None |  | NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0112-GET | BATCH-012 | P0 | `/api/admin/contacts/search` | GET | admin | getServerSession | client, consumer, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0112-POST | BATCH-012 | P0 | `/api/admin/contacts/search` | POST | admin | getServerSession | client, consumer, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0113-GET | BATCH-012 | P0 | `/api/admin/content` | GET | admin | withApiHandler(auth) | content | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0113-POST | BATCH-012 | P0 | `/api/admin/content` | POST | admin | withApiHandler(auth) | content | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0114-GET | BATCH-012 | P0 | `/api/admin/content/[id]` | GET | admin | withApiHandler(auth) | content | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0114-PUT | BATCH-012 | P0 | `/api/admin/content/[id]` | PUT | admin | withApiHandler(auth) | content | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0114-DELETE | BATCH-012 | P0 | `/api/admin/content/[id]` | DELETE | admin | withApiHandler(auth) | content | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0115-GET | BATCH-012 | P0 | `/api/admin/conversations` | GET | admin | withApiHandler(auth) | consumer, conversation, conversationParticipant, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0115-POST | BATCH-012 | P0 | `/api/admin/conversations` | POST | admin | withApiHandler(auth) | consumer, conversation, conversationParticipant, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0116-GET | BATCH-012 | P0 | `/api/admin/conversations/[conversationId]` | GET | admin | withApiHandler(auth) | conversation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0116-PATCH | BATCH-012 | P0 | `/api/admin/conversations/[conversationId]` | PATCH | admin | withApiHandler(auth) | conversation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0116-DELETE | BATCH-012 | P0 | `/api/admin/conversations/[conversationId]` | DELETE | admin | withApiHandler(auth) | conversation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0117-GET | BATCH-012 | P0 | `/api/admin/conversations/[conversationId]/messages` | GET | admin | verifyAuth, withApiHandler(auth) | conversation, conversationParticipant, message, user… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0117-POST | BATCH-012 | P0 | `/api/admin/conversations/[conversationId]/messages` | POST | admin | verifyAuth, withApiHandler(auth) | conversation, conversationParticipant, message, user… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0118-GET | BATCH-012 | P0 | `/api/admin/conversations/[conversationId]/participants` | GET | admin | withApiHandler(auth) | consumer, conversation, conversationParticipant, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0118-PATCH | BATCH-012 | P0 | `/api/admin/conversations/[conversationId]/participants` | PATCH | admin | withApiHandler(auth) | consumer, conversation, conversationParticipant, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0118-POST | BATCH-012 | P0 | `/api/admin/conversations/[conversationId]/participants` | POST | admin | withApiHandler(auth) | consumer, conversation, conversationParticipant, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0118-DELETE | BATCH-012 | P0 | `/api/admin/conversations/[conversationId]/participants` | DELETE | admin | withApiHandler(auth) | consumer, conversation, conversationParticipant, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0119-GET | BATCH-012 | P0 | `/api/admin/course-assignments` | GET | admin | withApiHandler(auth) | course, courseAssignment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0119-POST | BATCH-012 | P0 | `/api/admin/course-assignments` | POST | admin | withApiHandler(auth) | course, courseAssignment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0120-GET | BATCH-012 | P0 | `/api/admin/course-assignments/[id]` | GET | admin | withApiHandler(auth) | course, courseAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0120-PATCH | BATCH-012 | P0 | `/api/admin/course-assignments/[id]` | PATCH | admin | withApiHandler(auth) | course, courseAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0120-DELETE | BATCH-012 | P0 | `/api/admin/course-assignments/[id]` | DELETE | admin | withApiHandler(auth) | course, courseAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0121-POST | BATCH-013 | P0 | `/api/admin/course-assignments/[id]/questions` | POST | admin | withApiHandler(auth) | course, courseAssignment, courseAssignmentQuestion | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0122-GET | BATCH-013 | P0 | `/api/admin/course-assignments/[id]/submissions` | GET | admin | withApiHandler(auth) | assignmentSubmission | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0122-PATCH | BATCH-013 | P0 | `/api/admin/course-assignments/[id]/submissions` | PATCH | admin | withApiHandler(auth) | assignmentSubmission | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0123-POST | BATCH-013 | P0 | `/api/admin/course-assignments/[id]/submit` | POST | admin | withApiHandler(auth) | assignmentSubmission, course, courseAssignment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0123-GET | BATCH-013 | P0 | `/api/admin/course-assignments/[id]/submit` | GET | admin | withApiHandler(auth) | assignmentSubmission, course, courseAssignment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0123-DELETE | BATCH-013 | P0 | `/api/admin/course-assignments/[id]/submit` | DELETE | admin | withApiHandler(auth) | assignmentSubmission, course, courseAssignment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0124-POST | BATCH-013 | P0 | `/api/admin/course-lessons` | POST | admin | verifyAuth, withApiHandler(auth) | lesson, module | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0125-PATCH | BATCH-013 | P0 | `/api/admin/course-lessons/[id]` | PATCH | admin | verifyAuth, withApiHandler(auth) | lesson | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0125-DELETE | BATCH-013 | P0 | `/api/admin/course-lessons/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | lesson | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0126-GET | BATCH-013 | P0 | `/api/admin/course-materials` | GET | admin | verifyAuth, withApiHandler(auth) | course, courseMaterial, educator | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0126-POST | BATCH-013 | P0 | `/api/admin/course-materials` | POST | admin | verifyAuth, withApiHandler(auth) | course, courseMaterial, educator | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0127-GET | BATCH-013 | P0 | `/api/admin/course-materials/[id]` | GET | admin | withApiHandler(auth) | courseMaterial, educator | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0127-PATCH | BATCH-013 | P0 | `/api/admin/course-materials/[id]` | PATCH | admin | withApiHandler(auth) | courseMaterial, educator | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0127-DELETE | BATCH-013 | P0 | `/api/admin/course-materials/[id]` | DELETE | admin | withApiHandler(auth) | courseMaterial, educator | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0128-GET | BATCH-013 | P0 | `/api/admin/course-modules` | GET | admin | verifyAuth, withApiHandler(auth) | module | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0128-POST | BATCH-013 | P0 | `/api/admin/course-modules` | POST | admin | verifyAuth, withApiHandler(auth) | module | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0129-GET | BATCH-013 | P0 | `/api/admin/course-modules/[id]` | GET | admin | verifyAuth, withApiHandler(auth) | module | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0129-PATCH | BATCH-013 | P0 | `/api/admin/course-modules/[id]` | PATCH | admin | verifyAuth, withApiHandler(auth) | module | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0129-DELETE | BATCH-013 | P0 | `/api/admin/course-modules/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | module | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0130-GET | BATCH-013 | P0 | `/api/admin/courses` | GET | admin | verifyAuth, withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0130-POST | BATCH-013 | P0 | `/api/admin/courses` | POST | admin | verifyAuth, withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0131-GET | BATCH-014 | P0 | `/api/admin/courses/[id]` | GET | admin | withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0131-PATCH | BATCH-014 | P0 | `/api/admin/courses/[id]` | PATCH | admin | withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0131-DELETE | BATCH-014 | P0 | `/api/admin/courses/[id]` | DELETE | admin | withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0132-GET | BATCH-014 | P0 | `/api/admin/courses/[id]/curriculum` | GET | admin | withApiHandler(auth) | course | WILDCARD_CORS | PASS |
| API-0133-POST | BATCH-014 | P0 | `/api/admin/credits/topup` | POST | admin | None | aICreditTransaction | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0134-POST | BATCH-014 | P0 | `/api/admin/custom-domain` | POST | admin | verifyAuth | company | NO_RATE_LIMIT | PASS |
| API-0135-GET | BATCH-014 | P0 | `/api/admin/custom-domain/vercel` | GET | admin | verifyAuth | company | NO_RATE_LIMIT | PASS |
| API-0135-POST | BATCH-014 | P0 | `/api/admin/custom-domain/vercel` | POST | admin | verifyAuth | company | NO_RATE_LIMIT | PASS |
| API-0136-GET | BATCH-014 | P0 | `/api/admin/customer-orders` | GET | admin | withApiHandler(auth) | customerOrder, inventoryItem, inventoryLog, marketplaceListings | WILDCARD_CORS | PASS |
| API-0136-POST | BATCH-014 | P0 | `/api/admin/customer-orders` | POST | admin | withApiHandler(auth) | customerOrder, inventoryItem, inventoryLog, marketplaceListings | WILDCARD_CORS | PASS |
| API-0136-PATCH | BATCH-014 | P0 | `/api/admin/customer-orders` | PATCH | admin | withApiHandler(auth) | customerOrder, inventoryItem, inventoryLog, marketplaceListings | WILDCARD_CORS | PASS |
| API-0137-GET | BATCH-014 | P0 | `/api/admin/customer-orders/[id]` | GET | admin | withApiHandler(auth) | customerOrder | WILDCARD_CORS | PASS |
| API-0137-PUT | BATCH-014 | P0 | `/api/admin/customer-orders/[id]` | PUT | admin | withApiHandler(auth) | customerOrder | WILDCARD_CORS | PASS |
| API-0137-DELETE | BATCH-014 | P0 | `/api/admin/customer-orders/[id]` | DELETE | admin | withApiHandler(auth) | customerOrder | WILDCARD_CORS | PASS |
| API-0138-GET | BATCH-014 | P0 | `/api/admin/dashboard/automotive/[slug]` | GET | admin | withApiHandler(auth) | appointment, customerOrder, marketplaceListings, product… | WILDCARD_CORS | PASS |
| API-0139-GET | BATCH-014 | P0 | `/api/admin/dashboard/blog/[slug]` | GET | admin | withApiHandler(auth) | blog, blogDailyMetric, comment, company… | WILDCARD_CORS | PASS |
| API-0140-GET | BATCH-014 | P0 | `/api/admin/dashboard/booking/[slug]` | GET | admin | withApiHandler(auth) | appointment, booking, client, company… | WILDCARD_CORS | PASS |
| API-0141-GET | BATCH-015 | P0 | `/api/admin/dashboard/coach/[slug]` | GET | admin | withApiHandler(auth) | booking, client, company, customerOrder… | WILDCARD_CORS | PASS |
| API-0142-GET | BATCH-015 | P0 | `/api/admin/dashboard/ecommerce/[slug]` | GET | admin | withApiHandler(auth) | clientInventoryLog, commission, company, consumer… | WILDCARD_CORS | PASS |
| API-0143-GET | BATCH-015 | P0 | `/api/admin/dashboard/educator/[slug]` | GET | admin | None | announcement, assignmentSubmission, classSchedule, courseAssignment… | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0144-GET | BATCH-015 | P0 | `/api/admin/dashboard/events/[slug]` | GET | admin | withApiHandler(auth) | company, event, eventRegistration | WILDCARD_CORS | PASS |
| API-0145-GET | BATCH-015 | P0 | `/api/admin/dashboard/finance-legal/[slug]` | GET | admin | withApiHandler(auth) | billingTransaction, case, client, company… | WILDCARD_CORS | PASS |
| API-0146-GET | BATCH-015 | P0 | `/api/admin/dashboard/fitness/[slug]` | GET | admin | withApiHandler(auth) | booking, consumer, educator, fitnessMembership… | WILDCARD_CORS | PASS |
| API-0147-GET | BATCH-015 | P0 | `/api/admin/dashboard/healthcare/[slug]` | GET | admin | withApiHandler(auth) | appointment, doctor, patient, patientInvoices… | WILDCARD_CORS | PASS |
| API-0148-GET | BATCH-015 | P0 | `/api/admin/dashboard/logistics/[slug]` | GET | admin | withApiHandler(auth) | company | WILDCARD_CORS | PASS |
| API-0149-GET | BATCH-015 | P0 | `/api/admin/dashboard/media/[slug]` | GET | admin | withApiHandler(auth) | billingTransaction, blog, blogDailyMetric, company… | WILDCARD_CORS | PASS |
| API-0150-GET | BATCH-015 | P0 | `/api/admin/dashboard/nonprofit/[slug]` | GET | admin | withApiHandler(auth) | beneficiary, campaign, communityGroup, company… | WILDCARD_CORS | PASS |
| API-0151-GET | BATCH-016 | P0 | `/api/admin/dashboard/overview` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0152-GET | BATCH-016 | P0 | `/api/admin/dashboard/parent` | GET | admin | withApiHandler(auth) | parent | WILDCARD_CORS | PASS |
| API-0153-GET | BATCH-016 | P0 | `/api/admin/dashboard/parent/[slug]` | GET | admin | withApiHandler(auth) | parent | WILDCARD_CORS | PASS |
| API-0154-GET | BATCH-016 | P0 | `/api/admin/dashboard/portfolio/[slug]` | GET | admin | withApiHandler(auth) | appointment, company, expert, inquiry… | WILDCARD_CORS | PASS |
| API-0155-GET | BATCH-016 | P0 | `/api/admin/dashboard/principle/[slug]` | GET | admin | withApiHandler(auth) | announcement, classroom, educator, event… | WILDCARD_CORS | PASS |
| API-0156-GET | BATCH-016 | P0 | `/api/admin/dashboard/real-estate/[slug]` | GET | admin | withApiHandler(auth) | appointment, client, company, inquiry… | WILDCARD_CORS | PASS |
| API-0157-GET | BATCH-016 | P0 | `/api/admin/dashboard/restaurent/[slug]` | GET | admin | withApiHandler(auth) | company, customerOrder, delivery, product… | WILDCARD_CORS | PASS |
| API-0158-GET | BATCH-016 | P0 | `/api/admin/dashboard/saas/[slug]` | GET | admin | withApiHandler(auth) | client, company, customerOrder, marketplaceListings… | WILDCARD_CORS | PASS |
| API-0159-GET | BATCH-016 | P0 | `/api/admin/dashboard/school` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0160-GET | BATCH-016 | P0 | `/api/admin/dashboard/school/[slug]` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0161-GET | BATCH-017 | P0 | `/api/admin/dashboard/serviceprovider/[slug]` | GET | admin | withApiHandler(auth) | booking, client, company, consumer… | WILDCARD_CORS | PASS |
| API-0162-GET | BATCH-017 | P0 | `/api/admin/dashboard/student` | GET | admin | withApiHandler(auth) | student | WILDCARD_CORS | PASS |
| API-0163-GET | BATCH-017 | P0 | `/api/admin/dashboard/student/[slug]` | GET | admin | None | aIAgentMemory, announcement, assignmentSubmission, attendanceRecord… | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0164-GET | BATCH-017 | P0 | `/api/admin/dashboard/teacher` | GET | admin | withApiHandler(auth) | educator | WILDCARD_CORS | PASS |
| API-0165-GET | BATCH-017 | P0 | `/api/admin/dashboard/teacher/[slug]` | GET | admin | withApiHandler(auth) | educator | WILDCARD_CORS | PASS |
| API-0166-GET | BATCH-017 | P0 | `/api/admin/dashboard/travel/[slug]` | GET | admin | withApiHandler(auth) | booking, company, destination, expert | WILDCARD_CORS | PASS |
| API-0167-GET | BATCH-017 | P0 | `/api/admin/db/backup` | GET | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0167-POST | BATCH-017 | P0 | `/api/admin/db/backup` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0168-UNKNOWN | BATCH-017 | P0 | `/api/admin/db/backup/s3up/backu` | UNKNOWN | admin | verifyBackupSecret, withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0169-POST | BATCH-017 | P0 | `/api/admin/db/backup/s3up/restu` | POST | admin | verifyBackupSecret, withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0170-POST | BATCH-017 | P0 | `/api/admin/db/backup/s3up/restuS3` | POST | admin | verifyBackupSecret, withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0171-GET | BATCH-018 | P0 | `/api/admin/db/backups` | GET | admin | withApiHandler(auth) | databaseBackup | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0171-POST | BATCH-018 | P0 | `/api/admin/db/backups` | POST | admin | withApiHandler(auth) | databaseBackup | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0172-GET | BATCH-018 | P0 | `/api/admin/db/backups/[id]` | GET | admin | withApiHandler(auth) | databaseBackup | WILDCARD_CORS | PASS |
| API-0172-DELETE | BATCH-018 | P0 | `/api/admin/db/backups/[id]` | DELETE | admin | withApiHandler(auth) | databaseBackup | WILDCARD_CORS | PASS |
| API-0173-GET | BATCH-018 | P0 | `/api/admin/db/backups/[id]/download` | GET | admin | withApiHandler(auth) | databaseBackup | WILDCARD_CORS | PASS |
| API-0174-POST | BATCH-018 | P0 | `/api/admin/db/backups/[id]/test-restore` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0175-POST | BATCH-018 | P0 | `/api/admin/db/backups/[id]/verify` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0176-GET | BATCH-018 | P0 | `/api/admin/db/backups/cron` | GET | admin | cronSecret | backupSystemConfig | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0176-POST | BATCH-018 | P0 | `/api/admin/db/backups/cron` | POST | admin | cronSecret | backupSystemConfig | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0177-POST | BATCH-018 | P0 | `/api/admin/db/clear` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0178-GET | BATCH-018 | P0 | `/api/admin/db/config` | GET | admin | withApiHandler(auth) | backupSystemConfig | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0178-PATCH | BATCH-018 | P0 | `/api/admin/db/config` | PATCH | admin | withApiHandler(auth) | backupSystemConfig | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0179-GET | BATCH-018 | P0 | `/api/admin/db/health` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0180-POST | BATCH-018 | P0 | `/api/admin/db/restore` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0181-GET | BATCH-019 | P0 | `/api/admin/db/restore/progress` | GET | admin | None | databaseRestoreJob | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | PASS |
| API-0182-POST | BATCH-019 | P0 | `/api/admin/db/restore/stream` | POST | admin | withApiHandler(auth) | databaseBackup | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0183-GET | BATCH-019 | P0 | `/api/admin/db/restores` | GET | admin | withApiHandler(auth) | databaseRestoreJob | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0183-POST | BATCH-019 | P0 | `/api/admin/db/restores` | POST | admin | withApiHandler(auth) | databaseRestoreJob | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0184-GET | BATCH-019 | P0 | `/api/admin/db/restores/[id]` | GET | admin | withApiHandler(auth) | databaseRestoreJob | WILDCARD_CORS | PASS |
| API-0185-GET | BATCH-019 | P0 | `/api/admin/deliveries` | GET | admin | None | customerOrder, delivery, deliveryProof, deliveryStop… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0185-POST | BATCH-019 | P0 | `/api/admin/deliveries` | POST | admin | None | customerOrder, delivery, deliveryProof, deliveryStop… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0186-GET | BATCH-019 | P0 | `/api/admin/deliveries/[deliveryId]` | GET | admin | None | customerOrder, delivery, deliveryProof, deliveryStop… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0186-PATCH | BATCH-019 | P0 | `/api/admin/deliveries/[deliveryId]` | PATCH | admin | None | customerOrder, delivery, deliveryProof, deliveryStop… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0186-PUT | BATCH-019 | P0 | `/api/admin/deliveries/[deliveryId]` | PUT | admin | None | customerOrder, delivery, deliveryProof, deliveryStop… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0186-DELETE | BATCH-019 | P0 | `/api/admin/deliveries/[deliveryId]` | DELETE | admin | None | customerOrder, delivery, deliveryProof, deliveryStop… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0187-POST | BATCH-019 | P0 | `/api/admin/deliveries/[deliveryId]/assign` | POST | admin | None | delivery, transportDriver, transportVehicle, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0188-POST | BATCH-019 | P0 | `/api/admin/deliveries/[deliveryId]/notify-customer` | POST | admin | None | delivery | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0189-POST | BATCH-019 | P0 | `/api/admin/deliveries/[deliveryId]/status` | POST | admin | None | delivery | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0189-PATCH | BATCH-019 | P0 | `/api/admin/deliveries/[deliveryId]/status` | PATCH | admin | None | delivery | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0190-POST | BATCH-019 | P0 | `/api/admin/deliveries/[deliveryId]/verify-handover` | POST | admin | None | delivery, deliveryProof | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0191-GET | BATCH-020 | P0 | `/api/admin/deliveries/nearby-riders` | GET | admin | None | company, riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0192-GET | BATCH-020 | P0 | `/api/admin/deliveries/orders` | GET | admin | None | customerOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0193-POST | BATCH-020 | P0 | `/api/admin/deliveries/route-plan` | POST | admin | None | delivery, transportDriver, transportRoute, transportVehicle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0194-POST | BATCH-020 | P0 | `/api/admin/deliveries/sla-check` | POST | admin | None | delivery, transportIncident | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0195-GET | BATCH-020 | P0 | `/api/admin/deliveries1` | GET | admin | withApiHandler(auth) | customerOrder | WILDCARD_CORS | PASS |
| API-0196-GET | BATCH-020 | P0 | `/api/admin/deliveries1/[offerId]` | GET | admin | withApiHandler(auth) | offerContract | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0196-PATCH | BATCH-020 | P0 | `/api/admin/deliveries1/[offerId]` | PATCH | admin | withApiHandler(auth) | offerContract | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0196-DELETE | BATCH-020 | P0 | `/api/admin/deliveries1/[offerId]` | DELETE | admin | withApiHandler(auth) | offerContract | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0197-GET | BATCH-020 | P0 | `/api/admin/delivery-requests` | GET | admin | None | deliveryRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0197-POST | BATCH-020 | P0 | `/api/admin/delivery-requests` | POST | admin | None | deliveryRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0198-GET | BATCH-020 | P0 | `/api/admin/delivery-requests/[id]` | GET | admin | None | deliveryRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0199-POST | BATCH-020 | P0 | `/api/admin/delivery-requests/[id]/bids/[bidId]/accept` | POST | admin | None | deliveryRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0200-POST | BATCH-020 | P0 | `/api/admin/delivery-requests/[id]/cancel` | POST | admin | None | deliveryRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0201-GET | BATCH-021 | P0 | `/api/admin/delivery-vehicles` | GET | admin | withApiHandler(auth) | product, transportVehicle | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0201-POST | BATCH-021 | P0 | `/api/admin/delivery-vehicles` | POST | admin | withApiHandler(auth) | product, transportVehicle | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0202-PUT | BATCH-021 | P0 | `/api/admin/delivery-vehicles/[vehicleId]` | PUT | admin | withApiHandler(auth) | product | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0202-DELETE | BATCH-021 | P0 | `/api/admin/delivery-vehicles/[vehicleId]` | DELETE | admin | withApiHandler(auth) | product | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0203-GET | BATCH-021 | P0 | `/api/admin/departments` | GET | admin | withApiHandler(auth) | department | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0203-POST | BATCH-021 | P0 | `/api/admin/departments` | POST | admin | withApiHandler(auth) | department | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0204-GET | BATCH-021 | P0 | `/api/admin/departments/[id]` | GET | admin | withApiHandler(auth) | department | WILDCARD_CORS | PASS |
| API-0204-PUT | BATCH-021 | P0 | `/api/admin/departments/[id]` | PUT | admin | withApiHandler(auth) | department | WILDCARD_CORS | PASS |
| API-0204-DELETE | BATCH-021 | P0 | `/api/admin/departments/[id]` | DELETE | admin | withApiHandler(auth) | department | WILDCARD_CORS | PASS |
| API-0205-GET | BATCH-021 | P0 | `/api/admin/departments/roster` | GET | admin | withApiHandler(auth) | staffProfile | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0206-GET | BATCH-021 | P0 | `/api/admin/destinations` | GET | admin | withApiHandler(auth) | destination | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0206-POST | BATCH-021 | P0 | `/api/admin/destinations` | POST | admin | withApiHandler(auth) | destination | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0207-GET | BATCH-021 | P0 | `/api/admin/destinations/[id]` | GET | admin | withApiHandler(auth) | destination | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0207-PATCH | BATCH-021 | P0 | `/api/admin/destinations/[id]` | PATCH | admin | withApiHandler(auth) | destination | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0207-DELETE | BATCH-021 | P0 | `/api/admin/destinations/[id]` | DELETE | admin | withApiHandler(auth) | destination | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0208-GET | BATCH-021 | P0 | `/api/admin/doctors` | GET | admin | withApiHandler(auth) | doctor, staffProfile, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0208-POST | BATCH-021 | P0 | `/api/admin/doctors` | POST | admin | withApiHandler(auth) | doctor, staffProfile, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0209-GET | BATCH-021 | P0 | `/api/admin/doctors/[id]` | GET | admin | withApiHandler(auth) | doctor, staffProfile, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | PASS |
| API-0209-PUT | BATCH-021 | P0 | `/api/admin/doctors/[id]` | PUT | admin | withApiHandler(auth) | doctor, staffProfile, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | PASS |
| API-0209-DELETE | BATCH-021 | P0 | `/api/admin/doctors/[id]` | DELETE | admin | withApiHandler(auth) | doctor, staffProfile, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | PASS |
| API-0210-PATCH | BATCH-021 | P0 | `/api/admin/doctors/[id]/regenerate-code` | PATCH | admin | withApiHandler(auth) | doctor, staffProfile | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | PASS |
| API-0211-GET | BATCH-022 | P0 | `/api/admin/documents` | GET | admin | withApiHandler(auth) | auditLog, document, mediaAsset | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0211-POST | BATCH-022 | P0 | `/api/admin/documents` | POST | admin | withApiHandler(auth) | auditLog, document, mediaAsset | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0212-GET | BATCH-022 | P0 | `/api/admin/documents/[id]` | GET | admin | withApiHandler(auth) | auditLog, document | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0212-PUT | BATCH-022 | P0 | `/api/admin/documents/[id]` | PUT | admin | withApiHandler(auth) | auditLog, document | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0212-DELETE | BATCH-022 | P0 | `/api/admin/documents/[id]` | DELETE | admin | withApiHandler(auth) | auditLog, document | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0213-GET | BATCH-022 | P0 | `/api/admin/donations` | GET | admin | withApiHandler(auth) | campaign, donation, donor, project | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0213-POST | BATCH-022 | P0 | `/api/admin/donations` | POST | admin | withApiHandler(auth) | campaign, donation, donor, project | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0214-PUT | BATCH-022 | P0 | `/api/admin/donations/[id]` | PUT | admin | withApiHandler(auth) | campaign, donation | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0214-DELETE | BATCH-022 | P0 | `/api/admin/donations/[id]` | DELETE | admin | withApiHandler(auth) | campaign, donation | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0215-GET | BATCH-022 | P0 | `/api/admin/donors` | GET | admin | withApiHandler(auth) | donor, user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0215-POST | BATCH-022 | P0 | `/api/admin/donors` | POST | admin | withApiHandler(auth) | donor, user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0216-GET | BATCH-022 | P0 | `/api/admin/donors/[id]` | GET | admin | withApiHandler(auth) | donor | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0216-PUT | BATCH-022 | P0 | `/api/admin/donors/[id]` | PUT | admin | withApiHandler(auth) | donor | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0216-DELETE | BATCH-022 | P0 | `/api/admin/donors/[id]` | DELETE | admin | withApiHandler(auth) | donor | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0217-GET | BATCH-022 | P0 | `/api/admin/drivers` | GET | admin | None | transportDriver, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0218-GET | BATCH-022 | P0 | `/api/admin/educators` | GET | admin | verifyAuth, withApiHandler(auth) | educator, educatorAcademicLevelAssignment, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0218-POST | BATCH-022 | P0 | `/api/admin/educators` | POST | admin | verifyAuth, withApiHandler(auth) | educator, educatorAcademicLevelAssignment, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0219-GET | BATCH-022 | P0 | `/api/admin/educators/[id]` | GET | admin | verifyAuth, withApiHandler(auth) | courseEducatorAssignment, educator, educatorAcademicLevelAssignment, parent… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0219-PATCH | BATCH-022 | P0 | `/api/admin/educators/[id]` | PATCH | admin | verifyAuth, withApiHandler(auth) | courseEducatorAssignment, educator, educatorAcademicLevelAssignment, parent… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0219-DELETE | BATCH-022 | P0 | `/api/admin/educators/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | courseEducatorAssignment, educator, educatorAcademicLevelAssignment, parent… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0220-GET | BATCH-022 | P0 | `/api/admin/email/logs` | GET | admin | None | emailDeliveryLog | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0221-GET | BATCH-023 | P0 | `/api/admin/email/settings` | GET | admin | apiKey | emailConfiguration | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0221-POST | BATCH-023 | P0 | `/api/admin/email/settings` | POST | admin | apiKey | emailConfiguration | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0222-POST | BATCH-023 | P0 | `/api/admin/email/test` | POST | admin | None | emailConfiguration | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0223-GET | BATCH-023 | P0 | `/api/admin/etims/config` | GET | admin | verifyAuth | kraConfiguration | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0223-POST | BATCH-023 | P0 | `/api/admin/etims/config` | POST | admin | verifyAuth | kraConfiguration | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0224-POST | BATCH-023 | P0 | `/api/admin/etims/credit-note` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0225-GET | BATCH-023 | P0 | `/api/admin/etims/invoices` | GET | admin | None | eTIMSInvoice | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0226-POST | BATCH-023 | P0 | `/api/admin/etims/invoices/[id]/retry` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0227-GET | BATCH-023 | P0 | `/api/admin/etims/reconciliation` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0228-GET | BATCH-023 | P0 | `/api/admin/event-attendees` | GET | admin | None | eventTicketAttendee | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0228-PATCH | BATCH-023 | P0 | `/api/admin/event-attendees` | PATCH | admin | None | eventTicketAttendee | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0228-PUT | BATCH-023 | P0 | `/api/admin/event-attendees` | PUT | admin | None | eventTicketAttendee | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0229-GET | BATCH-023 | P0 | `/api/admin/event-orders` | GET | admin | None | eventTicketPurchase | NO_AUTH_DETECTED, WILDCARD_CORS | PASS |
| API-0230-PUT | BATCH-023 | P0 | `/api/admin/event-orders/[id]/status` | PUT | admin | withApiHandler(auth) | eventTicket, eventTicketAttendee, eventTicketPurchase | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0230-PATCH | BATCH-023 | P0 | `/api/admin/event-orders/[id]/status` | PATCH | admin | withApiHandler(auth) | eventTicket, eventTicketAttendee, eventTicketPurchase | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0231-GET | BATCH-024 | P0 | `/api/admin/event-registrations` | GET | admin | verifyAuth, withApiHandler(auth) | event, eventRegistration, student, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0231-POST | BATCH-024 | P0 | `/api/admin/event-registrations` | POST | admin | verifyAuth, withApiHandler(auth) | event, eventRegistration, student, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0232-GET | BATCH-024 | P0 | `/api/admin/event-registrations/[id]` | GET | admin | verifyAuth, withApiHandler(auth) | eventRegistration, student | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0232-PATCH | BATCH-024 | P0 | `/api/admin/event-registrations/[id]` | PATCH | admin | verifyAuth, withApiHandler(auth) | eventRegistration, student | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0232-DELETE | BATCH-024 | P0 | `/api/admin/event-registrations/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | eventRegistration, student | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0233-GET | BATCH-024 | P0 | `/api/admin/events` | GET | admin | withApiHandler(auth) | company, event, salesAgent, staff… | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0233-POST | BATCH-024 | P0 | `/api/admin/events` | POST | admin | withApiHandler(auth) | company, event, salesAgent, staff… | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0234-GET | BATCH-024 | P0 | `/api/admin/events/[id]` | GET | admin | withApiHandler(auth) | event, eventTicketPurchase, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0234-PATCH | BATCH-024 | P0 | `/api/admin/events/[id]` | PATCH | admin | withApiHandler(auth) | event, eventTicketPurchase, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0234-PUT | BATCH-024 | P0 | `/api/admin/events/[id]` | PUT | admin | withApiHandler(auth) | event, eventTicketPurchase, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0234-DELETE | BATCH-024 | P0 | `/api/admin/events/[id]` | DELETE | admin | withApiHandler(auth) | event, eventTicketPurchase, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0235-GET | BATCH-024 | P0 | `/api/admin/events/[id]/check-in-attendees` | GET | admin | None | eventTicketAttendee | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0236-GET | BATCH-024 | P0 | `/api/admin/events/[id]/tickets` | GET | admin | withApiHandler(auth) | event, eventTicket | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0236-POST | BATCH-024 | P0 | `/api/admin/events/[id]/tickets` | POST | admin | withApiHandler(auth) | event, eventTicket | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0237-GET | BATCH-024 | P0 | `/api/admin/events/[id]/tickets/[ticketId]` | GET | admin | withApiHandler(auth) | eventTicket, eventTicketPurchase | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0237-PATCH | BATCH-024 | P0 | `/api/admin/events/[id]/tickets/[ticketId]` | PATCH | admin | withApiHandler(auth) | eventTicket, eventTicketPurchase | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0237-DELETE | BATCH-024 | P0 | `/api/admin/events/[id]/tickets/[ticketId]` | DELETE | admin | withApiHandler(auth) | eventTicket, eventTicketPurchase | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0238-GET | BATCH-024 | P0 | `/api/admin/exam-categories` | GET | admin | withApiHandler(auth) | examCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0238-POST | BATCH-024 | P0 | `/api/admin/exam-categories` | POST | admin | withApiHandler(auth) | examCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0239-PUT | BATCH-024 | P0 | `/api/admin/exam-categories/[id]` | PUT | admin | withApiHandler(auth) | examCategory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0239-DELETE | BATCH-024 | P0 | `/api/admin/exam-categories/[id]` | DELETE | admin | withApiHandler(auth) | examCategory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0240-GET | BATCH-024 | P0 | `/api/admin/exam-questions` | GET | admin | verifyAuth, withApiHandler(auth) | exam, examQuestion | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0240-POST | BATCH-024 | P0 | `/api/admin/exam-questions` | POST | admin | verifyAuth, withApiHandler(auth) | exam, examQuestion | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0241-GET | BATCH-025 | P0 | `/api/admin/exam-questions/[id]` | GET | admin | verifyAuth, withApiHandler(auth) | examQuestion | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0241-PATCH | BATCH-025 | P0 | `/api/admin/exam-questions/[id]` | PATCH | admin | verifyAuth, withApiHandler(auth) | examQuestion | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0241-DELETE | BATCH-025 | P0 | `/api/admin/exam-questions/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | examQuestion | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0242-GET | BATCH-025 | P0 | `/api/admin/exam-submissions` | GET | admin | verifyAuth, withApiHandler(auth) | examSubmission | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0243-PATCH | BATCH-025 | P0 | `/api/admin/exam-submissions/[id]` | PATCH | admin | verifyAuth, withApiHandler(auth) | examSubmission | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0243-DELETE | BATCH-025 | P0 | `/api/admin/exam-submissions/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | examSubmission | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0244-GET | BATCH-025 | P0 | `/api/admin/exams` | GET | admin | verifyAuth, withApiHandler(auth) | course, educator, exam | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0244-POST | BATCH-025 | P0 | `/api/admin/exams` | POST | admin | verifyAuth, withApiHandler(auth) | course, educator, exam | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0245-GET | BATCH-025 | P0 | `/api/admin/exams/[id]` | GET | admin | verifyAuth, withApiHandler(auth) | course, educator, exam | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0245-PATCH | BATCH-025 | P0 | `/api/admin/exams/[id]` | PATCH | admin | verifyAuth, withApiHandler(auth) | course, educator, exam | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0245-DELETE | BATCH-025 | P0 | `/api/admin/exams/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | course, educator, exam | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0246-GET | BATCH-025 | P0 | `/api/admin/exams/[id]/eligible-students` | GET | admin | verifyAuth, withApiHandler(auth) | courseAssignment, student, studentAcademicLevel | WILDCARD_CORS | PASS |
| API-0247-GET | BATCH-025 | P0 | `/api/admin/expenses` | GET | admin | verifyAuth | expense | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0247-POST | BATCH-025 | P0 | `/api/admin/expenses` | POST | admin | verifyAuth | expense | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0248-GET | BATCH-025 | P0 | `/api/admin/expenses/[id]` | GET | admin | verifyAuth | auditLog, expense | NO_RATE_LIMIT | PASS |
| API-0248-PUT | BATCH-025 | P0 | `/api/admin/expenses/[id]` | PUT | admin | verifyAuth | auditLog, expense | NO_RATE_LIMIT | PASS |
| API-0248-PATCH | BATCH-025 | P0 | `/api/admin/expenses/[id]` | PATCH | admin | verifyAuth | auditLog, expense | NO_RATE_LIMIT | PASS |
| API-0248-DELETE | BATCH-025 | P0 | `/api/admin/expenses/[id]` | DELETE | admin | verifyAuth | auditLog, expense | NO_RATE_LIMIT | PASS |
| API-0249-GET | BATCH-025 | P0 | `/api/admin/experts` | GET | admin | verifyAuth, withApiHandler(auth) | company, expert, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0249-POST | BATCH-025 | P0 | `/api/admin/experts` | POST | admin | verifyAuth, withApiHandler(auth) | company, expert, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0250-PUT | BATCH-025 | P0 | `/api/admin/experts/[expertId]` | PUT | admin | withApiHandler(auth) | company, expert, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0250-DELETE | BATCH-025 | P0 | `/api/admin/experts/[expertId]` | DELETE | admin | withApiHandler(auth) | company, expert, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0251-GET | BATCH-026 | P0 | `/api/admin/faqs` | GET | admin | verifyAuth, withApiHandler(auth) | fAQ | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0251-POST | BATCH-026 | P0 | `/api/admin/faqs` | POST | admin | verifyAuth, withApiHandler(auth) | fAQ | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0252-GET | BATCH-026 | P0 | `/api/admin/faqs/[showingId]` | GET | admin | verifyAuth, withApiHandler(auth) | fAQ | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0252-PUT | BATCH-026 | P0 | `/api/admin/faqs/[showingId]` | PUT | admin | verifyAuth, withApiHandler(auth) | fAQ | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0252-DELETE | BATCH-026 | P0 | `/api/admin/faqs/[showingId]` | DELETE | admin | verifyAuth, withApiHandler(auth) | fAQ | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0253-GET | BATCH-026 | P0 | `/api/admin/fee-actions` | GET | admin | verifyAuth, withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0253-POST | BATCH-026 | P0 | `/api/admin/fee-actions` | POST | admin | verifyAuth, withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0254-POST | BATCH-026 | P0 | `/api/admin/fee-actions/apply-batch` | POST | admin | verifyAuth, withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0255-GET | BATCH-026 | P0 | `/api/admin/fee-invoices` | GET | admin | withApiHandler(auth) | feeItem, feeStructure, student, studentFeeRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0255-POST | BATCH-026 | P0 | `/api/admin/fee-invoices` | POST | admin | withApiHandler(auth) | feeItem, feeStructure, student, studentFeeRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0256-GET | BATCH-026 | P0 | `/api/admin/fee-items` | GET | admin | verifyAuth, withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0256-POST | BATCH-026 | P0 | `/api/admin/fee-items` | POST | admin | verifyAuth, withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0257-GET | BATCH-026 | P0 | `/api/admin/fee-items/[id]` | GET | admin | withApiHandler(auth) | feeItem | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0257-PUT | BATCH-026 | P0 | `/api/admin/fee-items/[id]` | PUT | admin | withApiHandler(auth) | feeItem | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0257-DELETE | BATCH-026 | P0 | `/api/admin/fee-items/[id]` | DELETE | admin | withApiHandler(auth) | feeItem | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0258-GET | BATCH-026 | P0 | `/api/admin/fee-structure` | GET | admin | withApiHandler(auth) | feeStructure | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0258-POST | BATCH-026 | P0 | `/api/admin/fee-structure` | POST | admin | withApiHandler(auth) | feeStructure | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0259-GET | BATCH-026 | P0 | `/api/admin/fee-structure/[id]` | GET | admin | withApiHandler(auth) | feeStructure, feeStructureItem | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0259-PUT | BATCH-026 | P0 | `/api/admin/fee-structure/[id]` | PUT | admin | withApiHandler(auth) | feeStructure, feeStructureItem | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0259-DELETE | BATCH-026 | P0 | `/api/admin/fee-structure/[id]` | DELETE | admin | withApiHandler(auth) | feeStructure, feeStructureItem | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0260-GET | BATCH-026 | P0 | `/api/admin/fee-transactions` | GET | admin | withApiHandler(auth) | studentFeeRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0260-POST | BATCH-026 | P0 | `/api/admin/fee-transactions` | POST | admin | withApiHandler(auth) | studentFeeRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0261-GET | BATCH-027 | P0 | `/api/admin/fees` | GET | admin | withApiHandler(auth) | feeItem, studentFeeRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0261-POST | BATCH-027 | P0 | `/api/admin/fees` | POST | admin | withApiHandler(auth) | feeItem, studentFeeRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0262-POST | BATCH-027 | P0 | `/api/admin/fees/[id]` | POST | admin | verifyAuth, withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0263-POST | BATCH-027 | P0 | `/api/admin/fees/[id]/payments` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0264-POST | BATCH-027 | P0 | `/api/admin/fees/batch` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0265-POST | BATCH-027 | P0 | `/api/admin/fees/batch-apply` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0266-GET | BATCH-027 | P0 | `/api/admin/fees/invoice/[recordId]` | GET | admin | None | studentFeeRecord | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0267-GET | BATCH-027 | P0 | `/api/admin/fees/receipt/[paymentId]` | GET | admin | None | studentFeeRecord | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0268-GET | BATCH-027 | P0 | `/api/admin/finance-appointments` | GET | admin | withApiHandler(auth) | client, expert, financeAppointment | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0268-POST | BATCH-027 | P0 | `/api/admin/finance-appointments` | POST | admin | withApiHandler(auth) | client, expert, financeAppointment | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0269-GET | BATCH-027 | P0 | `/api/admin/finance-appointments/[clientId]` | GET | admin | withApiHandler(auth) | financeAppointment | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0269-PUT | BATCH-027 | P0 | `/api/admin/finance-appointments/[clientId]` | PUT | admin | withApiHandler(auth) | financeAppointment | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0269-DELETE | BATCH-027 | P0 | `/api/admin/finance-appointments/[clientId]` | DELETE | admin | withApiHandler(auth) | financeAppointment | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0270-GET | BATCH-027 | P0 | `/api/admin/finance-clients` | GET | admin | withApiHandler(auth) | client, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0270-POST | BATCH-027 | P0 | `/api/admin/finance-clients` | POST | admin | withApiHandler(auth) | client, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0271-GET | BATCH-028 | P0 | `/api/admin/finance-clients/[clientId]` | GET | admin | withApiHandler(auth) | client, user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0271-PUT | BATCH-028 | P0 | `/api/admin/finance-clients/[clientId]` | PUT | admin | withApiHandler(auth) | client, user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0271-DELETE | BATCH-028 | P0 | `/api/admin/finance-clients/[clientId]` | DELETE | admin | withApiHandler(auth) | client, user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0272-GET | BATCH-028 | P0 | `/api/admin/finance-compliance` | GET | admin | None | auditLog, complianceObligation | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0272-POST | BATCH-028 | P0 | `/api/admin/finance-compliance` | POST | admin | None | auditLog, complianceObligation | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0272-PATCH | BATCH-028 | P0 | `/api/admin/finance-compliance` | PATCH | admin | None | auditLog, complianceObligation | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0273-GET | BATCH-028 | P0 | `/api/admin/finance-contracts` | GET | admin | None | auditLog, client, company, invoice… | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0273-POST | BATCH-028 | P0 | `/api/admin/finance-contracts` | POST | admin | None | auditLog, client, company, invoice… | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0273-PATCH | BATCH-028 | P0 | `/api/admin/finance-contracts` | PATCH | admin | None | auditLog, client, company, invoice… | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0274-GET | BATCH-028 | P0 | `/api/admin/finance-invoices` | GET | admin | withApiHandler(auth) | auditLog, client, company, invoice | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0274-POST | BATCH-028 | P0 | `/api/admin/finance-invoices` | POST | admin | withApiHandler(auth) | auditLog, client, company, invoice | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0275-GET | BATCH-028 | P0 | `/api/admin/finance-invoices/[id]` | GET | admin | withApiHandler(auth) | invoice | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0275-PUT | BATCH-028 | P0 | `/api/admin/finance-invoices/[id]` | PUT | admin | withApiHandler(auth) | invoice | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0275-DELETE | BATCH-028 | P0 | `/api/admin/finance-invoices/[id]` | DELETE | admin | withApiHandler(auth) | invoice | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0276-GET | BATCH-028 | P0 | `/api/admin/finance/accounts` | GET | admin | None | auditLog, chartOfAccount | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0276-POST | BATCH-028 | P0 | `/api/admin/finance/accounts` | POST | admin | None | auditLog, chartOfAccount | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0276-PATCH | BATCH-028 | P0 | `/api/admin/finance/accounts` | PATCH | admin | None | auditLog, chartOfAccount | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0277-GET | BATCH-028 | P0 | `/api/admin/finance/budgets` | GET | admin | None | auditLog, budget, expense | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0277-POST | BATCH-028 | P0 | `/api/admin/finance/budgets` | POST | admin | None | auditLog, budget, expense | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0277-PATCH | BATCH-028 | P0 | `/api/admin/finance/budgets` | PATCH | admin | None | auditLog, budget, expense | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0278-GET | BATCH-028 | P0 | `/api/admin/finance/cash-flow` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0279-GET | BATCH-028 | P0 | `/api/admin/finance/journals` | GET | admin | None | auditLog, chartOfAccount, journalEntry | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0279-POST | BATCH-028 | P0 | `/api/admin/finance/journals` | POST | admin | None | auditLog, chartOfAccount, journalEntry | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0279-PATCH | BATCH-028 | P0 | `/api/admin/finance/journals` | PATCH | admin | None | auditLog, chartOfAccount, journalEntry | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0280-GET | BATCH-028 | P0 | `/api/admin/finance/overview` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0281-GET | BATCH-029 | P0 | `/api/admin/finance/payables` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0282-GET | BATCH-029 | P0 | `/api/admin/finance/pnl` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0283-GET | BATCH-029 | P0 | `/api/admin/finance/receivables` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0284-GET | BATCH-029 | P0 | `/api/admin/fitness-assessments` | GET | admin | withApiHandler(auth) | consumer, educator, fitnessAssessment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0284-POST | BATCH-029 | P0 | `/api/admin/fitness-assessments` | POST | admin | withApiHandler(auth) | consumer, educator, fitnessAssessment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0285-GET | BATCH-029 | P0 | `/api/admin/fitness-bookings` | GET | admin | withApiHandler(auth) | booking, client, consumer | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0285-POST | BATCH-029 | P0 | `/api/admin/fitness-bookings` | POST | admin | withApiHandler(auth) | booking, client, consumer | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0286-PUT | BATCH-029 | P0 | `/api/admin/fitness-bookings/[bookingId]` | PUT | admin | withApiHandler(auth) | booking | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0286-DELETE | BATCH-029 | P0 | `/api/admin/fitness-bookings/[bookingId]` | DELETE | admin | withApiHandler(auth) | booking | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0287-GET | BATCH-029 | P0 | `/api/admin/fitness-classes` | GET | admin | withApiHandler(auth) | company, course, educator, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0287-POST | BATCH-029 | P0 | `/api/admin/fitness-classes` | POST | admin | withApiHandler(auth) | company, course, educator, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0288-GET | BATCH-029 | P0 | `/api/admin/fitness-classes/[programId]` | GET | admin | withApiHandler(auth) | course, courseEducatorAssignment, educator | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0288-PUT | BATCH-029 | P0 | `/api/admin/fitness-classes/[programId]` | PUT | admin | withApiHandler(auth) | course, courseEducatorAssignment, educator | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0288-DELETE | BATCH-029 | P0 | `/api/admin/fitness-classes/[programId]` | DELETE | admin | withApiHandler(auth) | course, courseEducatorAssignment, educator | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0289-GET | BATCH-029 | P0 | `/api/admin/fitness-clients` | GET | admin | withApiHandler(auth) | client, consumer, user | NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | PASS |
| API-0289-POST | BATCH-029 | P0 | `/api/admin/fitness-clients` | POST | admin | withApiHandler(auth) | client, consumer, user | NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | PASS |
| API-0290-PUT | BATCH-029 | P0 | `/api/admin/fitness-clients/[clientId]` | PUT | admin | withApiHandler(auth) | client, consumer, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0290-DELETE | BATCH-029 | P0 | `/api/admin/fitness-clients/[clientId]` | DELETE | admin | withApiHandler(auth) | client, consumer, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0291-GET | BATCH-030 | P0 | `/api/admin/fitness-curriculum` | GET | admin | verifyAuth, withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0291-POST | BATCH-030 | P0 | `/api/admin/fitness-curriculum` | POST | admin | verifyAuth, withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0292-GET | BATCH-030 | P0 | `/api/admin/fitness-curriculum/[id]` | GET | admin | withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0292-PATCH | BATCH-030 | P0 | `/api/admin/fitness-curriculum/[id]` | PATCH | admin | withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0292-DELETE | BATCH-030 | P0 | `/api/admin/fitness-curriculum/[id]` | DELETE | admin | withApiHandler(auth) | academicLevel, course, courseAcademicLevel, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0293-GET | BATCH-030 | P0 | `/api/admin/fitness-curriculum/[id]/curriculum` | GET | admin | withApiHandler(auth) | course | WILDCARD_CORS | PASS |
| API-0294-POST | BATCH-030 | P0 | `/api/admin/fitness-curriculum/lesson` | POST | admin | withApiHandler(auth) | lesson | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0295-PUT | BATCH-030 | P0 | `/api/admin/fitness-curriculum/lesson/[id]` | PUT | admin | withApiHandler(auth) | lesson | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0295-DELETE | BATCH-030 | P0 | `/api/admin/fitness-curriculum/lesson/[id]` | DELETE | admin | withApiHandler(auth) | lesson | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0296-POST | BATCH-030 | P0 | `/api/admin/fitness-curriculum/material` | POST | admin | withApiHandler(auth) | courseMaterial | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0297-PUT | BATCH-030 | P0 | `/api/admin/fitness-curriculum/material/[id]` | PUT | admin | withApiHandler(auth) | courseMaterial | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0297-DELETE | BATCH-030 | P0 | `/api/admin/fitness-curriculum/material/[id]` | DELETE | admin | withApiHandler(auth) | courseMaterial | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0298-POST | BATCH-030 | P0 | `/api/admin/fitness-curriculum/module` | POST | admin | withApiHandler(auth) | module | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0299-PUT | BATCH-030 | P0 | `/api/admin/fitness-curriculum/module/[id]` | PUT | admin | withApiHandler(auth) | module | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0299-DELETE | BATCH-030 | P0 | `/api/admin/fitness-curriculum/module/[id]` | DELETE | admin | withApiHandler(auth) | module | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0300-GET | BATCH-030 | P0 | `/api/admin/fitness-equipment` | GET | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0300-POST | BATCH-030 | P0 | `/api/admin/fitness-equipment` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0301-GET | BATCH-031 | P0 | `/api/admin/fitness-equipment/[id]` | GET | admin | withApiHandler(auth) | equipment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0301-PUT | BATCH-031 | P0 | `/api/admin/fitness-equipment/[id]` | PUT | admin | withApiHandler(auth) | equipment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0301-DELETE | BATCH-031 | P0 | `/api/admin/fitness-equipment/[id]` | DELETE | admin | withApiHandler(auth) | equipment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0302-GET | BATCH-031 | P0 | `/api/admin/fitness-equipment/maintenance` | GET | admin | withApiHandler(auth) | equipment, equipmentMaintenance | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0302-POST | BATCH-031 | P0 | `/api/admin/fitness-equipment/maintenance` | POST | admin | withApiHandler(auth) | equipment, equipmentMaintenance | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0303-GET | BATCH-031 | P0 | `/api/admin/fitness-memberships` | GET | admin | withApiHandler(auth) | fitnessMembership | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0303-POST | BATCH-031 | P0 | `/api/admin/fitness-memberships` | POST | admin | withApiHandler(auth) | fitnessMembership | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0304-GET | BATCH-031 | P0 | `/api/admin/fitness-memberships/[id]` | GET | admin | withApiHandler(auth) | fitnessMembership | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0304-PUT | BATCH-031 | P0 | `/api/admin/fitness-memberships/[id]` | PUT | admin | withApiHandler(auth) | fitnessMembership | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0304-DELETE | BATCH-031 | P0 | `/api/admin/fitness-memberships/[id]` | DELETE | admin | withApiHandler(auth) | fitnessMembership | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0305-GET | BATCH-031 | P0 | `/api/admin/fitness-memberships/plans` | GET | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0305-POST | BATCH-031 | P0 | `/api/admin/fitness-memberships/plans` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0306-GET | BATCH-031 | P0 | `/api/admin/fitness-memberships/plans/[id]` | GET | admin | withApiHandler(auth) | membershipPlan | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0306-PUT | BATCH-031 | P0 | `/api/admin/fitness-memberships/plans/[id]` | PUT | admin | withApiHandler(auth) | membershipPlan | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0306-DELETE | BATCH-031 | P0 | `/api/admin/fitness-memberships/plans/[id]` | DELETE | admin | withApiHandler(auth) | membershipPlan | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0307-POST | BATCH-031 | P0 | `/api/admin/fitness-memberships/reminders` | POST | admin | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0308-GET | BATCH-031 | P0 | `/api/admin/fitness-report` | GET | admin | withApiHandler(auth) | booking, customerOrder | WILDCARD_CORS | PASS |
| API-0309-GET | BATCH-031 | P0 | `/api/admin/fitness-report/[id]` | GET | admin | withApiHandler(auth) | property | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0309-PUT | BATCH-031 | P0 | `/api/admin/fitness-report/[id]` | PUT | admin | withApiHandler(auth) | property | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0309-DELETE | BATCH-031 | P0 | `/api/admin/fitness-report/[id]` | DELETE | admin | withApiHandler(auth) | property | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0310-GET | BATCH-031 | P0 | `/api/admin/fitness-settings` | GET | admin | withApiHandler(auth) | company, companySettings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0310-PUT | BATCH-031 | P0 | `/api/admin/fitness-settings` | PUT | admin | withApiHandler(auth) | company, companySettings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0311-GET | BATCH-032 | P0 | `/api/admin/fitness-settings/[showingId]` | GET | admin | withApiHandler(auth) | fAQ | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0311-PUT | BATCH-032 | P0 | `/api/admin/fitness-settings/[showingId]` | PUT | admin | withApiHandler(auth) | fAQ | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0311-DELETE | BATCH-032 | P0 | `/api/admin/fitness-settings/[showingId]` | DELETE | admin | withApiHandler(auth) | fAQ | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0312-GET | BATCH-032 | P0 | `/api/admin/fitness-workouts` | GET | admin | withApiHandler(auth) | fitnessExercise, fitnessTrainingPlan | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0312-POST | BATCH-032 | P0 | `/api/admin/fitness-workouts` | POST | admin | withApiHandler(auth) | fitnessExercise, fitnessTrainingPlan | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0313-GET | BATCH-032 | P0 | `/api/admin/galleries` | GET | admin | withApiHandler(auth) | gallery | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0313-POST | BATCH-032 | P0 | `/api/admin/galleries` | POST | admin | withApiHandler(auth) | gallery | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0314-POST | BATCH-032 | P0 | `/api/admin/galleries-items` | POST | admin | withApiHandler(auth) | gallery, galleryItem | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0314-PATCH | BATCH-032 | P0 | `/api/admin/galleries-items` | PATCH | admin | withApiHandler(auth) | gallery, galleryItem | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0314-DELETE | BATCH-032 | P0 | `/api/admin/galleries-items` | DELETE | admin | withApiHandler(auth) | gallery, galleryItem | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0315-PATCH | BATCH-032 | P0 | `/api/admin/galleries-items/[id]` | PATCH | admin | None | term | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0315-PUT | BATCH-032 | P0 | `/api/admin/galleries-items/[id]` | PUT | admin | None | term | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0315-DELETE | BATCH-032 | P0 | `/api/admin/galleries-items/[id]` | DELETE | admin | None | term | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0316-PATCH | BATCH-032 | P0 | `/api/admin/galleries-items/reorder` | PATCH | admin | withApiHandler(auth) | gallery, galleryItem | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0317-GET | BATCH-032 | P0 | `/api/admin/galleries/[id]` | GET | admin | None | gallery, galleryItem | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0317-PATCH | BATCH-032 | P0 | `/api/admin/galleries/[id]` | PATCH | admin | None | gallery, galleryItem | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0317-PUT | BATCH-032 | P0 | `/api/admin/galleries/[id]` | PUT | admin | None | gallery, galleryItem | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0317-DELETE | BATCH-032 | P0 | `/api/admin/galleries/[id]` | DELETE | admin | None | gallery, galleryItem | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0318-GET | BATCH-032 | P0 | `/api/admin/get-all-agents` | GET | admin | withApiHandler(auth) | salesAgent | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0319-GET | BATCH-032 | P0 | `/api/admin/get-all-blogs` | GET | admin | withApiHandler(auth) | blog | WILDCARD_CORS | PASS |
| API-0320-GET | BATCH-032 | P0 | `/api/admin/get-all-categories` | GET | admin | withApiHandler(auth) | productCategory | WILDCARD_CORS | PASS |
| API-0321-GET | BATCH-033 | P0 | `/api/admin/get-all-inventory` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0322-GET | BATCH-033 | P0 | `/api/admin/get-all-inventory-agents` | GET | admin | withApiHandler(auth) | salesAgent | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0323-GET | BATCH-033 | P0 | `/api/admin/get-all-products` | GET | admin | withApiHandler(auth) | product | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0324-GET | BATCH-033 | P0 | `/api/admin/get-store-categories` | GET | admin | withApiHandler(auth) | storeCategory | WILDCARD_CORS | PASS |
| API-0325-GET | BATCH-033 | P0 | `/api/admin/get-store-locations` | GET | admin | verifyAuth, withApiHandler(auth) | company, companyLocation | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0326-GET | BATCH-033 | P0 | `/api/admin/get-tasks` | GET | admin | verifyAuth, withApiHandler(auth) | user | WILDCARD_CORS | PASS |
| API-0327-GET | BATCH-033 | P0 | `/api/admin/get-tasks/[id]` | GET | admin | verifyAuth, withApiHandler(auth) | task | WILDCARD_CORS | PASS |
| API-0328-GET | BATCH-033 | P0 | `/api/admin/ghuba/analytics` | GET | admin | getServerSession | ghubaDailyMetric, listingDailyMetric, marketplaceListings | NO_RATE_LIMIT | PASS |
| API-0329-POST | BATCH-033 | P0 | `/api/admin/ghuba/capacity/adjust` | POST | admin | getServerSession | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0330-GET | BATCH-033 | P0 | `/api/admin/ghuba/capacity/analytics` | GET | admin | getServerSession | company, marketplaceListings | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0331-GET | BATCH-034 | P0 | `/api/admin/ghuba/capacity/packages` | GET | admin | getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0331-POST | BATCH-034 | P0 | `/api/admin/ghuba/capacity/packages` | POST | admin | getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0331-PATCH | BATCH-034 | P0 | `/api/admin/ghuba/capacity/packages` | PATCH | admin | getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0332-GET | BATCH-034 | P0 | `/api/admin/ghuba/capacity/purchases` | GET | admin | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-0333-GET | BATCH-034 | P0 | `/api/admin/ghuba/search-analytics` | GET | admin | verifyAuth |  | NO_RATE_LIMIT | PASS |
| API-0334-GET | BATCH-034 | P0 | `/api/admin/grades` | GET | admin | withApiHandler(auth) | classroom, course, courseAssignment, exam… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0334-POST | BATCH-034 | P0 | `/api/admin/grades` | POST | admin | withApiHandler(auth) | classroom, course, courseAssignment, exam… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0335-PUT | BATCH-034 | P0 | `/api/admin/grades/[agentId]` | PUT | admin | None | salesAgent, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0335-DELETE | BATCH-034 | P0 | `/api/admin/grades/[agentId]` | DELETE | admin | None | salesAgent, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0336-POST | BATCH-034 | P0 | `/api/admin/grades/bulk` | POST | admin | withApiHandler(auth) | grade | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0337-GET | BATCH-034 | P0 | `/api/admin/grades/eligible` | GET | admin | withApiHandler(auth) | courseAssignment, student, studentAcademicLevel | WILDCARD_CORS | PASS |
| API-0338-GET | BATCH-034 | P0 | `/api/admin/health-appointemnts` | GET | admin | withApiHandler(auth) | appointment, marketplaceListings, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0338-POST | BATCH-034 | P0 | `/api/admin/health-appointemnts` | POST | admin | withApiHandler(auth) | appointment, marketplaceListings, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0339-GET | BATCH-034 | P0 | `/api/admin/health-appointemnts/[id]` | GET | admin | withApiHandler(auth) | appointment, orderItem, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0339-PUT | BATCH-034 | P0 | `/api/admin/health-appointemnts/[id]` | PUT | admin | withApiHandler(auth) | appointment, orderItem, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0339-DELETE | BATCH-034 | P0 | `/api/admin/health-appointemnts/[id]` | DELETE | admin | withApiHandler(auth) | appointment, orderItem, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0340-GET | BATCH-034 | P0 | `/api/admin/health-billing` | GET | admin | withApiHandler(auth) | patientInvoices, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0340-POST | BATCH-034 | P0 | `/api/admin/health-billing` | POST | admin | withApiHandler(auth) | patientInvoices, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0341-GET | BATCH-035 | P0 | `/api/admin/health-billing/[id]` | GET | admin | withApiHandler(auth) | patientInvoices | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0341-PUT | BATCH-035 | P0 | `/api/admin/health-billing/[id]` | PUT | admin | withApiHandler(auth) | patientInvoices | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0341-DELETE | BATCH-035 | P0 | `/api/admin/health-billing/[id]` | DELETE | admin | withApiHandler(auth) | patientInvoices | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0342-GET | BATCH-035 | P0 | `/api/admin/health-dashboard` | GET | admin | withApiHandler(auth) | appointment, company, customerOrder, educator… | WILDCARD_CORS | PASS |
| API-0343-GET | BATCH-035 | P0 | `/api/admin/health-emr` | GET | admin | withApiHandler(auth) | clinicalEncounter, diagnosis, patient, prescription… | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0343-POST | BATCH-035 | P0 | `/api/admin/health-emr` | POST | admin | withApiHandler(auth) | clinicalEncounter, diagnosis, patient, prescription… | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0343-PATCH | BATCH-035 | P0 | `/api/admin/health-emr` | PATCH | admin | withApiHandler(auth) | clinicalEncounter, diagnosis, patient, prescription… | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0344-GET | BATCH-035 | P0 | `/api/admin/health-inventory` | GET | admin | withApiHandler(auth) | inventoryItem, product | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0344-POST | BATCH-035 | P0 | `/api/admin/health-inventory` | POST | admin | withApiHandler(auth) | inventoryItem, product | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0344-PATCH | BATCH-035 | P0 | `/api/admin/health-inventory` | PATCH | admin | withApiHandler(auth) | inventoryItem, product | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0345-GET | BATCH-035 | P0 | `/api/admin/health-inventory/items` | GET | admin | withApiHandler(auth) | company, inventoryItem, inventoryLog, product | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0345-POST | BATCH-035 | P0 | `/api/admin/health-inventory/items` | POST | admin | withApiHandler(auth) | company, inventoryItem, inventoryLog, product | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0346-GET | BATCH-035 | P0 | `/api/admin/health-inventory/items/[id]` | GET | admin | withApiHandler(auth) | company, inventoryItem, inventoryLog | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0346-PUT | BATCH-035 | P0 | `/api/admin/health-inventory/items/[id]` | PUT | admin | withApiHandler(auth) | company, inventoryItem, inventoryLog | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0346-DELETE | BATCH-035 | P0 | `/api/admin/health-inventory/items/[id]` | DELETE | admin | withApiHandler(auth) | company, inventoryItem, inventoryLog | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0347-POST | BATCH-035 | P0 | `/api/admin/health-inventory/items/[id]/restock` | POST | admin | withApiHandler(auth) | company, inventoryItem, inventoryLog | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0348-GET | BATCH-035 | P0 | `/api/admin/health-lab` | GET | admin | withApiHandler(auth) | labOrder, patient, patientInvoices | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0348-POST | BATCH-035 | P0 | `/api/admin/health-lab` | POST | admin | withApiHandler(auth) | labOrder, patient, patientInvoices | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0348-PATCH | BATCH-035 | P0 | `/api/admin/health-lab` | PATCH | admin | withApiHandler(auth) | labOrder, patient, patientInvoices | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0349-GET | BATCH-035 | P0 | `/api/admin/health-products` | GET | admin | withApiHandler(auth) | company, marketplaceListings | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0350-GET | BATCH-035 | P0 | `/api/admin/health-queue` | GET | admin | withApiHandler(auth) | appointment, clinicalEncounter | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0350-PATCH | BATCH-035 | P0 | `/api/admin/health-queue` | PATCH | admin | withApiHandler(auth) | appointment, clinicalEncounter | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0351-GET | BATCH-036 | P0 | `/api/admin/health-referrals` | GET | admin | withApiHandler(auth) | patient, referral | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0351-POST | BATCH-036 | P0 | `/api/admin/health-referrals` | POST | admin | withApiHandler(auth) | patient, referral | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0351-PATCH | BATCH-036 | P0 | `/api/admin/health-referrals` | PATCH | admin | withApiHandler(auth) | patient, referral | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0352-GET | BATCH-036 | P0 | `/api/admin/health-reports` | GET | admin | withApiHandler(auth) | appointment, doctor, patient, patientInvoices… | WILDCARD_CORS | PASS |
| API-0353-GET | BATCH-036 | P0 | `/api/admin/health-reports/appointment-trends` | GET | admin | withApiHandler(auth) | appointment, user | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0354-GET | BATCH-036 | P0 | `/api/admin/health-reports/appointments` | GET | admin | withApiHandler(auth) | appointment | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0355-GET | BATCH-036 | P0 | `/api/admin/health-reports/inventory` | GET | admin | withApiHandler(auth) | inventoryItem | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0356-GET | BATCH-036 | P0 | `/api/admin/health-reports/patient-demographics` | GET | admin | withApiHandler(auth) | user | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0357-GET | BATCH-036 | P0 | `/api/admin/health-reports/sales` | GET | admin | withApiHandler(auth) | orderItem | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0358-GET | BATCH-036 | P0 | `/api/admin/health-reports/staff-performance` | GET | admin | withApiHandler(auth) | doctor, staffProfile | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0359-GET | BATCH-036 | P0 | `/api/admin/health-services` | GET | admin | withApiHandler(auth) | service | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0359-POST | BATCH-036 | P0 | `/api/admin/health-services` | POST | admin | withApiHandler(auth) | service | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0360-GET | BATCH-036 | P0 | `/api/admin/health-services/[id]` | GET | admin | withApiHandler(auth) | service | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0360-PUT | BATCH-036 | P0 | `/api/admin/health-services/[id]` | PUT | admin | withApiHandler(auth) | service | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0360-DELETE | BATCH-036 | P0 | `/api/admin/health-services/[id]` | DELETE | admin | withApiHandler(auth) | service | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0361-GET | BATCH-037 | P0 | `/api/admin/health-settings` | GET | admin | withApiHandler(auth) | analyticsConfig, company, paymentSettings, socialLink | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0361-PUT | BATCH-037 | P0 | `/api/admin/health-settings` | PUT | admin | withApiHandler(auth) | analyticsConfig, company, paymentSettings, socialLink | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0362-POST | BATCH-037 | P0 | `/api/admin/health-transactions` | POST | admin | withApiHandler(auth) | consumer, customerOrder, marketplaceListings, payment | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0363-GET | BATCH-037 | P0 | `/api/admin/hostel/allocate` | GET | admin | None | hostelAllocation, hostelMember, hostelRoom, student | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0363-POST | BATCH-037 | P0 | `/api/admin/hostel/allocate` | POST | admin | None | hostelAllocation, hostelMember, hostelRoom, student | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0363-PATCH | BATCH-037 | P0 | `/api/admin/hostel/allocate` | PATCH | admin | None | hostelAllocation, hostelMember, hostelRoom, student | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0364-GET | BATCH-037 | P0 | `/api/admin/hostel/analytics` | GET | admin | None | hostelAllocation, hostelBlock, hostelMaintenanceRequest, hostelRoom… | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0365-GET | BATCH-037 | P0 | `/api/admin/hostel/blocks` | GET | admin | None | hostelAllocation, hostelBlock, hostelMaintenanceRequest, hostelRoom | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0365-POST | BATCH-037 | P0 | `/api/admin/hostel/blocks` | POST | admin | None | hostelAllocation, hostelBlock, hostelMaintenanceRequest, hostelRoom | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0365-PUT | BATCH-037 | P0 | `/api/admin/hostel/blocks` | PUT | admin | None | hostelAllocation, hostelBlock, hostelMaintenanceRequest, hostelRoom | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0365-DELETE | BATCH-037 | P0 | `/api/admin/hostel/blocks` | DELETE | admin | None | hostelAllocation, hostelBlock, hostelMaintenanceRequest, hostelRoom | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0366-PATCH | BATCH-037 | P0 | `/api/admin/hostel/checkout` | PATCH | admin | None | hostelAllocation | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0367-POST | BATCH-037 | P0 | `/api/admin/hostel/infrastructure` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0367-PUT | BATCH-037 | P0 | `/api/admin/hostel/infrastructure` | PUT | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0368-GET | BATCH-037 | P0 | `/api/admin/hostel/inventory` | GET | admin | None | hostelInventory | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0369-POST | BATCH-037 | P0 | `/api/admin/hostel/inventory/po` | POST | admin | None | company, hostelVendor, purchaseOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0370-POST | BATCH-037 | P0 | `/api/admin/hostel/inventory/restock` | POST | admin | None | hostelInventory | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0371-GET | BATCH-038 | P0 | `/api/admin/hostel/maintenance` | GET | admin | None | hostelMaintenanceRequest, hostelRoom, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0371-POST | BATCH-038 | P0 | `/api/admin/hostel/maintenance` | POST | admin | None | hostelMaintenanceRequest, hostelRoom, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0372-PATCH | BATCH-038 | P0 | `/api/admin/hostel/maintenance/[id]` | PATCH | admin | None | hostelMaintenanceRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0372-DELETE | BATCH-038 | P0 | `/api/admin/hostel/maintenance/[id]` | DELETE | admin | None | hostelMaintenanceRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0373-POST | BATCH-038 | P0 | `/api/admin/hostel/maintenance/new` | POST | admin | None | hostelMaintenanceRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0374-GET | BATCH-038 | P0 | `/api/admin/hostel/residents` | GET | admin | None | hostelAllocation, hostelMember, hostelRoom | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0375-PUT | BATCH-038 | P0 | `/api/admin/hostel/residents/[id]` | PUT | admin | withApiHandler(auth) | hostelAllocation, hostelMember | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0375-DELETE | BATCH-038 | P0 | `/api/admin/hostel/residents/[id]` | DELETE | admin | withApiHandler(auth) | hostelAllocation, hostelMember | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0376-PATCH | BATCH-038 | P0 | `/api/admin/hostel/residents/checkout` | PATCH | admin | None | hostelAllocation, hostelRoom | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0377-GET | BATCH-038 | P0 | `/api/admin/hostel/residents/search-profiles` | GET | admin | withApiHandler(auth) | educator, student | WILDCARD_CORS | PASS |
| API-0378-GET | BATCH-038 | P0 | `/api/admin/hostel/room-assignments` | GET | admin | None | educator, hostelRoom, student | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0379-GET | BATCH-038 | P0 | `/api/admin/hostel/rooms` | GET | admin | withApiHandler(auth) | hostelBlock, hostelRoom | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0379-POST | BATCH-038 | P0 | `/api/admin/hostel/rooms` | POST | admin | withApiHandler(auth) | hostelBlock, hostelRoom | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0380-GET | BATCH-038 | P0 | `/api/admin/hostel/rooms/[id]` | GET | admin | None | hostelAllocation, hostelMaintenanceRequest, hostelRoom | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0380-PUT | BATCH-038 | P0 | `/api/admin/hostel/rooms/[id]` | PUT | admin | None | hostelAllocation, hostelMaintenanceRequest, hostelRoom | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0380-DELETE | BATCH-038 | P0 | `/api/admin/hostel/rooms/[id]` | DELETE | admin | None | hostelAllocation, hostelMaintenanceRequest, hostelRoom | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0381-GET | BATCH-039 | P0 | `/api/admin/hostel/staff` | GET | admin | None | hostelStaff, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0381-POST | BATCH-039 | P0 | `/api/admin/hostel/staff` | POST | admin | None | hostelStaff, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0382-PATCH | BATCH-039 | P0 | `/api/admin/hostel/staff/[id]` | PATCH | admin | None | hostelStaff | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0382-DELETE | BATCH-039 | P0 | `/api/admin/hostel/staff/[id]` | DELETE | admin | None | hostelStaff | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0383-PATCH | BATCH-039 | P0 | `/api/admin/hostel/staff/[id]/status` | PATCH | admin | None | hostelStaff | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0384-POST | BATCH-039 | P0 | `/api/admin/hostel/staff/onboard` | POST | admin | None | hostelStaff | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0385-PATCH | BATCH-039 | P0 | `/api/admin/hostel/transfer` | PATCH | admin | None | hostelAllocation, hostelRoom | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0386-GET | BATCH-039 | P0 | `/api/admin/hostel/vendors` | GET | admin | None | hostelVendor | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0387-GET | BATCH-039 | P0 | `/api/admin/hostel/visitors` | GET | admin | None | hostelVisitor | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0387-POST | BATCH-039 | P0 | `/api/admin/hostel/visitors` | POST | admin | None | hostelVisitor | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0387-PATCH | BATCH-039 | P0 | `/api/admin/hostel/visitors` | PATCH | admin | None | hostelVisitor | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0387-DELETE | BATCH-039 | P0 | `/api/admin/hostel/visitors` | DELETE | admin | None | hostelVisitor | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0388-POST | BATCH-039 | P0 | `/api/admin/hostel/visitors/checkin` | POST | admin | None | hostelVisitor | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0389-POST | BATCH-039 | P0 | `/api/admin/impersonate` | POST | admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0389-GET | BATCH-039 | P0 | `/api/admin/impersonate` | GET | admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0390-POST | BATCH-039 | P0 | `/api/admin/impersonate/exit` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0390-GET | BATCH-039 | P0 | `/api/admin/impersonate/exit` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0391-GET | BATCH-040 | P0 | `/api/admin/inquiries` | GET | admin | None | company, inquiry | NO_AUTH_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0391-POST | BATCH-040 | P0 | `/api/admin/inquiries` | POST | admin | None | company, inquiry | NO_AUTH_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0392-GET | BATCH-040 | P0 | `/api/admin/inquiries/[inquiryId]` | GET | admin | withApiHandler(auth) | inquiry | WILDCARD_CORS | PASS |
| API-0392-PATCH | BATCH-040 | P0 | `/api/admin/inquiries/[inquiryId]` | PATCH | admin | withApiHandler(auth) | inquiry | WILDCARD_CORS | PASS |
| API-0392-PUT | BATCH-040 | P0 | `/api/admin/inquiries/[inquiryId]` | PUT | admin | withApiHandler(auth) | inquiry | WILDCARD_CORS | PASS |
| API-0392-DELETE | BATCH-040 | P0 | `/api/admin/inquiries/[inquiryId]` | DELETE | admin | withApiHandler(auth) | inquiry | WILDCARD_CORS | PASS |
| API-0393-POST | BATCH-040 | P0 | `/api/admin/inquiries/[inquiryId]/reply` | POST | admin | None | communication, inquiry, whatsAppAccount | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0394-PATCH | BATCH-040 | P0 | `/api/admin/inquiries/[inquiryId]/status` | PATCH | admin | withApiHandler(auth) | inquiry | WILDCARD_CORS | PASS |
| API-0394-PUT | BATCH-040 | P0 | `/api/admin/inquiries/[inquiryId]/status` | PUT | admin | withApiHandler(auth) | inquiry | WILDCARD_CORS | PASS |
| API-0395-GET | BATCH-040 | P0 | `/api/admin/inventory-assets` | GET | admin | withApiHandler(auth) | asset | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0395-POST | BATCH-040 | P0 | `/api/admin/inventory-assets` | POST | admin | withApiHandler(auth) | asset | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0396-GET | BATCH-040 | P0 | `/api/admin/inventory-assets/[id]` | GET | admin | withApiHandler(auth) | asset, assetTracking | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0396-PUT | BATCH-040 | P0 | `/api/admin/inventory-assets/[id]` | PUT | admin | withApiHandler(auth) | asset, assetTracking | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0396-DELETE | BATCH-040 | P0 | `/api/admin/inventory-assets/[id]` | DELETE | admin | withApiHandler(auth) | asset, assetTracking | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0397-GET | BATCH-040 | P0 | `/api/admin/inventory-audits` | GET | admin | withApiHandler(auth) | inventoryAudit | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0397-POST | BATCH-040 | P0 | `/api/admin/inventory-audits` | POST | admin | withApiHandler(auth) | inventoryAudit | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0398-GET | BATCH-040 | P0 | `/api/admin/inventory-audits/[id]` | GET | admin | withApiHandler(auth) | inventoryAudit | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0398-PUT | BATCH-040 | P0 | `/api/admin/inventory-audits/[id]` | PUT | admin | withApiHandler(auth) | inventoryAudit | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0398-DELETE | BATCH-040 | P0 | `/api/admin/inventory-audits/[id]` | DELETE | admin | withApiHandler(auth) | inventoryAudit | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0399-GET | BATCH-040 | P0 | `/api/admin/inventory-items` | GET | admin | withApiHandler(auth) | inventoryItem, product | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0399-POST | BATCH-040 | P0 | `/api/admin/inventory-items` | POST | admin | withApiHandler(auth) | inventoryItem, product | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0400-GET | BATCH-040 | P0 | `/api/admin/inventory-items/[id]` | GET | admin | withApiHandler(auth) | inventoryItem, inventoryLog, product | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0400-PUT | BATCH-040 | P0 | `/api/admin/inventory-items/[id]` | PUT | admin | withApiHandler(auth) | inventoryItem, inventoryLog, product | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0400-DELETE | BATCH-040 | P0 | `/api/admin/inventory-items/[id]` | DELETE | admin | withApiHandler(auth) | inventoryItem, inventoryLog, product | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0401-GET | BATCH-041 | P0 | `/api/admin/inventory/adjust` | GET | admin | withApiHandler(auth) | inventoryItem, inventoryLog | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0401-POST | BATCH-041 | P0 | `/api/admin/inventory/adjust` | POST | admin | withApiHandler(auth) | inventoryItem, inventoryLog | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0402-GET | BATCH-041 | P0 | `/api/admin/inventory/audit` | GET | admin | withApiHandler(auth) | company, inventoryAudit, inventoryItem, inventoryLog… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0402-POST | BATCH-041 | P0 | `/api/admin/inventory/audit` | POST | admin | withApiHandler(auth) | company, inventoryAudit, inventoryItem, inventoryLog… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0403-GET | BATCH-041 | P0 | `/api/admin/inventory/label-products` | GET | admin | withApiHandler(auth) | product | WILDCARD_CORS | PASS |
| API-0404-GET | BATCH-041 | P0 | `/api/admin/invoices` | GET | admin | verifyAuth | invoice | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0404-POST | BATCH-041 | P0 | `/api/admin/invoices` | POST | admin | verifyAuth | invoice | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0405-GET | BATCH-041 | P0 | `/api/admin/invoices/[id]` | GET | admin | verifyAuth | invoice, invoiceItem | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0405-PATCH | BATCH-041 | P0 | `/api/admin/invoices/[id]` | PATCH | admin | verifyAuth | invoice, invoiceItem | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0405-DELETE | BATCH-041 | P0 | `/api/admin/invoices/[id]` | DELETE | admin | verifyAuth | invoice, invoiceItem | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0406-GET | BATCH-041 | P0 | `/api/admin/kra-config` | GET | admin | None | kraConfiguration | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0406-POST | BATCH-041 | P0 | `/api/admin/kra-config` | POST | admin | None | kraConfiguration | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0406-PATCH | BATCH-041 | P0 | `/api/admin/kra-config` | PATCH | admin | None | kraConfiguration | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0406-DELETE | BATCH-041 | P0 | `/api/admin/kra-config` | DELETE | admin | None | kraConfiguration | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0407-GET | BATCH-041 | P0 | `/api/admin/kra-config/[id]` | GET | admin | withApiHandler(auth) | company, consumer, customerOrder, payment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0407-PUT | BATCH-041 | P0 | `/api/admin/kra-config/[id]` | PUT | admin | withApiHandler(auth) | company, consumer, customerOrder, payment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0408-POST | BATCH-041 | P0 | `/api/admin/kra-config/initialize` | POST | admin | None | kraConfiguration | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0409-GET | BATCH-041 | P0 | `/api/admin/leads` | GET | admin | withApiHandler(auth) | lead | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0409-POST | BATCH-041 | P0 | `/api/admin/leads` | POST | admin | withApiHandler(auth) | lead | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0410-PUT | BATCH-041 | P0 | `/api/admin/leads/[id]` | PUT | admin | withApiHandler(auth) | lead | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0411-POST | BATCH-042 | P0 | `/api/admin/leads/convert` | POST | admin | withApiHandler(auth) | consumer, lead, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0412-POST | BATCH-042 | P0 | `/api/admin/leads/import` | POST | admin | None | lead | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0413-POST | BATCH-042 | P0 | `/api/admin/leads/send-whatsapp` | POST | admin | None | lead | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0414-POST | BATCH-042 | P0 | `/api/admin/leads/update-status` | POST | admin | None | lead | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0415-GET | BATCH-042 | P0 | `/api/admin/leave` | GET | admin | None | leaveRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0415-PATCH | BATCH-042 | P0 | `/api/admin/leave` | PATCH | admin | None | leaveRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0416-PUT | BATCH-042 | P0 | `/api/admin/leave/[id]` | PUT | admin | withApiHandler(auth) | leaveRequest | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0416-PATCH | BATCH-042 | P0 | `/api/admin/leave/[id]` | PATCH | admin | withApiHandler(auth) | leaveRequest | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0416-DELETE | BATCH-042 | P0 | `/api/admin/leave/[id]` | DELETE | admin | withApiHandler(auth) | leaveRequest | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0417-GET | BATCH-042 | P0 | `/api/admin/leave/calendar` | GET | admin | None | leaveRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0418-GET | BATCH-042 | P0 | `/api/admin/leave/conflicts` | GET | admin | None | leaveRequest, staffProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0419-POST | BATCH-042 | P0 | `/api/admin/leave/create` | POST | admin | None | leaveFreeze, leaveRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0420-POST | BATCH-042 | P0 | `/api/admin/leave/freeze` | POST | admin | None | leaveFreeze | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0421-POST | BATCH-043 | P0 | `/api/admin/leave/policy` | POST | admin | None | leavePolicy | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0422-GET | BATCH-043 | P0 | `/api/admin/library/acquisitions` | GET | admin | withApiHandler(auth) | libraryAcquisition, libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0422-PATCH | BATCH-043 | P0 | `/api/admin/library/acquisitions` | PATCH | admin | withApiHandler(auth) | libraryAcquisition, libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0423-PUT | BATCH-043 | P0 | `/api/admin/library/acquisitions/[id]` | PUT | admin | withApiHandler(auth) | libraryAcquisition | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0423-DELETE | BATCH-043 | P0 | `/api/admin/library/acquisitions/[id]` | DELETE | admin | withApiHandler(auth) | libraryAcquisition | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0424-GET | BATCH-043 | P0 | `/api/admin/library/books` | GET | admin | withApiHandler(auth) | libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0424-POST | BATCH-043 | P0 | `/api/admin/library/books` | POST | admin | withApiHandler(auth) | libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0425-PUT | BATCH-043 | P0 | `/api/admin/library/books/[id]` | PUT | admin | withApiHandler(auth) | libraryBook, libraryIssuance, libraryReservation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0425-DELETE | BATCH-043 | P0 | `/api/admin/library/books/[id]` | DELETE | admin | withApiHandler(auth) | libraryBook, libraryIssuance, libraryReservation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0426-GET | BATCH-043 | P0 | `/api/admin/library/categories` | GET | admin | withApiHandler(auth) | libraryCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0426-POST | BATCH-043 | P0 | `/api/admin/library/categories` | POST | admin | withApiHandler(auth) | libraryCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0427-PUT | BATCH-043 | P0 | `/api/admin/library/categories/[id]` | PUT | admin | withApiHandler(auth) | libraryCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0427-DELETE | BATCH-043 | P0 | `/api/admin/library/categories/[id]` | DELETE | admin | withApiHandler(auth) | libraryCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0428-GET | BATCH-043 | P0 | `/api/admin/library/fines` | GET | admin | withApiHandler(auth) | libraryFine | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0428-PATCH | BATCH-043 | P0 | `/api/admin/library/fines` | PATCH | admin | withApiHandler(auth) | libraryFine | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0429-PUT | BATCH-043 | P0 | `/api/admin/library/fines/[id]` | PUT | admin | withApiHandler(auth) | libraryFine | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0429-DELETE | BATCH-043 | P0 | `/api/admin/library/fines/[id]` | DELETE | admin | withApiHandler(auth) | libraryFine | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0430-PATCH | BATCH-043 | P0 | `/api/admin/library/fines/bulk-waiver` | PATCH | admin | withApiHandler(auth) | libraryFine | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0431-PATCH | BATCH-044 | P0 | `/api/admin/library/inventory` | PATCH | admin | withApiHandler(auth) | libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0431-GET | BATCH-044 | P0 | `/api/admin/library/inventory` | GET | admin | withApiHandler(auth) | libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0432-PUT | BATCH-044 | P0 | `/api/admin/library/inventory/[id]` | PUT | admin | withApiHandler(auth) | libraryCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0432-DELETE | BATCH-044 | P0 | `/api/admin/library/inventory/[id]` | DELETE | admin | withApiHandler(auth) | libraryCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0433-GET | BATCH-044 | P0 | `/api/admin/library/issuance` | GET | admin | None | libraryBook, libraryIssuance | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0433-POST | BATCH-044 | P0 | `/api/admin/library/issuance` | POST | admin | None | libraryBook, libraryIssuance | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0434-PUT | BATCH-044 | P0 | `/api/admin/library/issuance/[id]` | PUT | admin | withApiHandler(auth) | libraryFine, libraryIssuance | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0434-DELETE | BATCH-044 | P0 | `/api/admin/library/issuance/[id]` | DELETE | admin | withApiHandler(auth) | libraryFine, libraryIssuance | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0435-PATCH | BATCH-044 | P0 | `/api/admin/library/issuance/[id]/return` | PATCH | admin | None | libraryBook, libraryFine, libraryIssuance | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0436-GET | BATCH-044 | P0 | `/api/admin/library/issuance/return-scan` | GET | admin | withApiHandler(auth) | libraryBook, libraryFine, libraryIssuance | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0436-POST | BATCH-044 | P0 | `/api/admin/library/issuance/return-scan` | POST | admin | withApiHandler(auth) | libraryBook, libraryFine, libraryIssuance | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0437-GET | BATCH-044 | P0 | `/api/admin/library/maintenance` | GET | admin | withApiHandler(auth) | libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0437-PATCH | BATCH-044 | P0 | `/api/admin/library/maintenance` | PATCH | admin | withApiHandler(auth) | libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0438-PUT | BATCH-044 | P0 | `/api/admin/library/maintenance/[id]` | PUT | admin | withApiHandler(auth) | libraryCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0438-DELETE | BATCH-044 | P0 | `/api/admin/library/maintenance/[id]` | DELETE | admin | withApiHandler(auth) | libraryCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0439-GET | BATCH-044 | P0 | `/api/admin/library/members` | GET | admin | withApiHandler(auth) | libraryMember | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0439-POST | BATCH-044 | P0 | `/api/admin/library/members` | POST | admin | withApiHandler(auth) | libraryMember | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0440-PUT | BATCH-044 | P0 | `/api/admin/library/members/[id]` | PUT | admin | withApiHandler(auth) | libraryMember | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0440-DELETE | BATCH-044 | P0 | `/api/admin/library/members/[id]` | DELETE | admin | withApiHandler(auth) | libraryMember | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0441-GET | BATCH-045 | P0 | `/api/admin/library/members/search-profiles` | GET | admin | withApiHandler(auth) | educator, student | WILDCARD_CORS | PASS |
| API-0442-GET | BATCH-045 | P0 | `/api/admin/library/reports` | GET | admin | withApiHandler(auth) | libraryBook, libraryFine, libraryLoan, libraryMember | WILDCARD_CORS | PASS |
| API-0443-PUT | BATCH-045 | P0 | `/api/admin/library/reports/[id]` | PUT | admin | withApiHandler(auth) | libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0443-DELETE | BATCH-045 | P0 | `/api/admin/library/reports/[id]` | DELETE | admin | withApiHandler(auth) | libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0444-GET | BATCH-045 | P0 | `/api/admin/library/reservations` | GET | admin | withApiHandler(auth) | libraryBook, libraryReservation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0444-POST | BATCH-045 | P0 | `/api/admin/library/reservations` | POST | admin | withApiHandler(auth) | libraryBook, libraryReservation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0445-PUT | BATCH-045 | P0 | `/api/admin/library/reservations/[id]` | PUT | admin | withApiHandler(auth) | libraryReservation | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0445-DELETE | BATCH-045 | P0 | `/api/admin/library/reservations/[id]` | DELETE | admin | withApiHandler(auth) | libraryReservation | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0446-GET | BATCH-045 | P0 | `/api/admin/library/returns` | GET | admin | withApiHandler(auth) | libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0446-POST | BATCH-045 | P0 | `/api/admin/library/returns` | POST | admin | withApiHandler(auth) | libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0447-PUT | BATCH-045 | P0 | `/api/admin/library/returns/[id]` | PUT | admin | withApiHandler(auth) | libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0447-DELETE | BATCH-045 | P0 | `/api/admin/library/returns/[id]` | DELETE | admin | withApiHandler(auth) | libraryBook | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0448-GET | BATCH-045 | P0 | `/api/admin/library/suppliers` | GET | admin | withApiHandler(auth) | librarySupplier, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0448-POST | BATCH-045 | P0 | `/api/admin/library/suppliers` | POST | admin | withApiHandler(auth) | librarySupplier, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0449-GET | BATCH-045 | P0 | `/api/admin/library/suppliers-categories` | GET | admin | None | librarySupplierCategory | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0449-POST | BATCH-045 | P0 | `/api/admin/library/suppliers-categories` | POST | admin | None | librarySupplierCategory | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0449-PATCH | BATCH-045 | P0 | `/api/admin/library/suppliers-categories` | PATCH | admin | None | librarySupplierCategory | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0449-DELETE | BATCH-045 | P0 | `/api/admin/library/suppliers-categories` | DELETE | admin | None | librarySupplierCategory | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0450-PUT | BATCH-045 | P0 | `/api/admin/library/suppliers-categories/[id]` | PUT | admin | withApiHandler(auth) | librarySupplierCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0450-DELETE | BATCH-045 | P0 | `/api/admin/library/suppliers-categories/[id]` | DELETE | admin | withApiHandler(auth) | librarySupplierCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0451-PUT | BATCH-046 | P0 | `/api/admin/library/suppliers/[id]` | PUT | admin | withApiHandler(auth) | librarySupplier | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0451-DELETE | BATCH-046 | P0 | `/api/admin/library/suppliers/[id]` | DELETE | admin | withApiHandler(auth) | librarySupplier | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0452-GET | BATCH-046 | P0 | `/api/admin/locations` | GET | admin | withApiHandler(auth) | location | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0452-POST | BATCH-046 | P0 | `/api/admin/locations` | POST | admin | withApiHandler(auth) | location | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0453-GET | BATCH-046 | P0 | `/api/admin/locations/[id]` | GET | admin | withApiHandler(auth) | companyLocation, location | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0453-PATCH | BATCH-046 | P0 | `/api/admin/locations/[id]` | PATCH | admin | withApiHandler(auth) | companyLocation, location | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0453-PUT | BATCH-046 | P0 | `/api/admin/locations/[id]` | PUT | admin | withApiHandler(auth) | companyLocation, location | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0453-DELETE | BATCH-046 | P0 | `/api/admin/locations/[id]` | DELETE | admin | withApiHandler(auth) | companyLocation, location | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0454-GET | BATCH-046 | P0 | `/api/admin/locationsv2` | GET | admin | withApiHandler(auth) | companyLocation, location | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0454-POST | BATCH-046 | P0 | `/api/admin/locationsv2` | POST | admin | withApiHandler(auth) | companyLocation, location | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0455-PUT | BATCH-046 | P0 | `/api/admin/locationsv2/[id]` | PUT | admin | withApiHandler(auth) | company, location | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0455-DELETE | BATCH-046 | P0 | `/api/admin/locationsv2/[id]` | DELETE | admin | withApiHandler(auth) | company, location | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0456-GET | BATCH-046 | P0 | `/api/admin/marketing/email/audience` | GET | admin | getServerSession | company, consumer, customerOrder, user | NO_RATE_LIMIT | PASS |
| API-0457-POST | BATCH-046 | P0 | `/api/admin/marketing/email/broadcast` | POST | admin | getServerSession | company, consumer, customerOrder, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0458-GET | BATCH-046 | P0 | `/api/admin/marketplace-gh` | GET | admin | withApiHandler(auth) | marketplaceListings | NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-0459-PATCH | BATCH-046 | P0 | `/api/admin/marketplace-gh/[id]` | PATCH | admin | withApiHandler(auth) | marketplaceListings | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0460-GET | BATCH-046 | P0 | `/api/admin/marketplace-gh/payments` | GET | admin | verifyAuth |  | NO_RATE_LIMIT | PASS |
| API-0461-GET | BATCH-047 | P0 | `/api/admin/marketplace/bulk-import` | GET | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0461-POST | BATCH-047 | P0 | `/api/admin/marketplace/bulk-import` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0462-GET | BATCH-047 | P0 | `/api/admin/marketplace/link` | GET | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0462-POST | BATCH-047 | P0 | `/api/admin/marketplace/link` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0463-GET | BATCH-047 | P0 | `/api/admin/marketplace/reconcile` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0464-GET | BATCH-047 | P0 | `/api/admin/media` | GET | admin | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-0464-DELETE | BATCH-047 | P0 | `/api/admin/media` | DELETE | admin | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-0465-GET | BATCH-047 | P0 | `/api/admin/media-analytics` | GET | admin | withApiHandler(auth) | blog, blogDailyMetric, consumer, contentAccess… | WILDCARD_CORS | PASS |
| API-0466-GET | BATCH-047 | P0 | `/api/admin/media-featured-picks` | GET | admin | withApiHandler(auth) | blog, content, video | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0466-POST | BATCH-047 | P0 | `/api/admin/media-featured-picks` | POST | admin | withApiHandler(auth) | blog, content, video | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0467-GET | BATCH-047 | P0 | `/api/admin/media-profile` | GET | admin | withApiHandler(auth) | company | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0467-PUT | BATCH-047 | P0 | `/api/admin/media-profile` | PUT | admin | withApiHandler(auth) | company | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0468-GET | BATCH-047 | P0 | `/api/admin/media-subscriptions` | GET | admin | withApiHandler(auth) | contentAccess, membershipPlan | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0468-POST | BATCH-047 | P0 | `/api/admin/media-subscriptions` | POST | admin | withApiHandler(auth) | contentAccess, membershipPlan | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0468-PATCH | BATCH-047 | P0 | `/api/admin/media-subscriptions` | PATCH | admin | withApiHandler(auth) | contentAccess, membershipPlan | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0469-POST | BATCH-047 | P0 | `/api/admin/media/ai` | POST | admin | None | mediaAsset | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0470-POST | BATCH-047 | P0 | `/api/admin/media/jobs` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0471-GET | BATCH-048 | P0 | `/api/admin/media/jobs/[jobId]` | GET | admin | withApiHandler(auth) | mediaJob | WILDCARD_CORS | PASS |
| API-0472-GET | BATCH-048 | P0 | `/api/admin/media/rights` | GET | admin | withApiHandler(auth) | mediaAsset | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0472-PUT | BATCH-048 | P0 | `/api/admin/media/rights` | PUT | admin | withApiHandler(auth) | mediaAsset | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0473-GET | BATCH-048 | P0 | `/api/admin/menu-categories` | GET | admin | withApiHandler(auth) | productCategory | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0473-POST | BATCH-048 | P0 | `/api/admin/menu-categories` | POST | admin | withApiHandler(auth) | productCategory | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0474-PUT | BATCH-048 | P0 | `/api/admin/menu-categories/[id]` | PUT | admin | withApiHandler(auth) | productCategory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0474-DELETE | BATCH-048 | P0 | `/api/admin/menu-categories/[id]` | DELETE | admin | withApiHandler(auth) | productCategory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0475-GET | BATCH-048 | P0 | `/api/admin/messages-users` | GET | admin | verifyAuth, withApiHandler(auth) | consumer, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0475-POST | BATCH-048 | P0 | `/api/admin/messages-users` | POST | admin | verifyAuth, withApiHandler(auth) | consumer, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0476-PUT | BATCH-048 | P0 | `/api/admin/messages-users/[id]` | PUT | admin | withApiHandler(auth) | user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0476-DELETE | BATCH-048 | P0 | `/api/admin/messages-users/[id]` | DELETE | admin | withApiHandler(auth) | user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0477-GET | BATCH-048 | P0 | `/api/admin/messages-users/search` | GET | admin | None | user | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0478-GET | BATCH-048 | P0 | `/api/admin/my-market-place` | GET | admin | withApiHandler(auth) | marketplaceListings | WILDCARD_CORS | PASS |
| API-0479-GET | BATCH-048 | P0 | `/api/admin/my-market-place/[id]` | GET | admin | withApiHandler(auth) | booking, hostelAllocation, marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0479-PATCH | BATCH-048 | P0 | `/api/admin/my-market-place/[id]` | PATCH | admin | withApiHandler(auth) | booking, hostelAllocation, marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0479-PUT | BATCH-048 | P0 | `/api/admin/my-market-place/[id]` | PUT | admin | withApiHandler(auth) | booking, hostelAllocation, marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0479-DELETE | BATCH-048 | P0 | `/api/admin/my-market-place/[id]` | DELETE | admin | withApiHandler(auth) | booking, hostelAllocation, marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0480-GET | BATCH-048 | P0 | `/api/admin/my-market-place/bulk-create` | GET | admin | withApiHandler(auth) | marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0480-POST | BATCH-048 | P0 | `/api/admin/my-market-place/bulk-create` | POST | admin | withApiHandler(auth) | marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0481-DELETE | BATCH-049 | P0 | `/api/admin/my-market-place/delete/[id]` | DELETE | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | PASS |
| API-0482-PATCH | BATCH-049 | P0 | `/api/admin/my-market-place/update/[id]` | PATCH | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0482-PUT | BATCH-049 | P0 | `/api/admin/my-market-place/update/[id]` | PUT | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0482-POST | BATCH-049 | P0 | `/api/admin/my-market-place/update/[id]` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0483-GET | BATCH-049 | P0 | `/api/admin/nonprofit/beneficiaries` | GET | admin | withApiHandler(auth) | assistanceRecord, beneficiary | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0483-POST | BATCH-049 | P0 | `/api/admin/nonprofit/beneficiaries` | POST | admin | withApiHandler(auth) | assistanceRecord, beneficiary | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0484-GET | BATCH-049 | P0 | `/api/admin/nonprofit/governance` | GET | admin | withApiHandler(auth) | governanceMeeting | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0484-POST | BATCH-049 | P0 | `/api/admin/nonprofit/governance` | POST | admin | withApiHandler(auth) | governanceMeeting | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0485-GET | BATCH-049 | P0 | `/api/admin/nonprofit/grants` | GET | admin | withApiHandler(auth) | grant, sponsor | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0485-POST | BATCH-049 | P0 | `/api/admin/nonprofit/grants` | POST | admin | withApiHandler(auth) | grant, sponsor | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0486-GET | BATCH-049 | P0 | `/api/admin/nonprofit/groups` | GET | admin | withApiHandler(auth) | communityGroup, communityGroupMember, communityPost | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0486-POST | BATCH-049 | P0 | `/api/admin/nonprofit/groups` | POST | admin | withApiHandler(auth) | communityGroup, communityGroupMember, communityPost | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0487-GET | BATCH-049 | P0 | `/api/admin/nonprofit/impact` | GET | admin | withApiHandler(auth) | impactIndicator | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0487-POST | BATCH-049 | P0 | `/api/admin/nonprofit/impact` | POST | admin | withApiHandler(auth) | impactIndicator | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0488-GET | BATCH-049 | P0 | `/api/admin/nonprofit/members` | GET | admin | withApiHandler(auth) | nonprofitMember | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0488-POST | BATCH-049 | P0 | `/api/admin/nonprofit/members` | POST | admin | withApiHandler(auth) | nonprofitMember | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0488-PATCH | BATCH-049 | P0 | `/api/admin/nonprofit/members` | PATCH | admin | withApiHandler(auth) | nonprofitMember | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0489-GET | BATCH-049 | P0 | `/api/admin/nonprofit/profile` | GET | admin | withApiHandler(auth) | company, nonprofitOrgProfile | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0489-PUT | BATCH-049 | P0 | `/api/admin/nonprofit/profile` | PUT | admin | withApiHandler(auth) | company, nonprofitOrgProfile | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0490-GET | BATCH-049 | P0 | `/api/admin/nonprofit/reports` | GET | admin | withApiHandler(auth) | assistanceRecord, beneficiary, donation, expense… | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0491-GET | BATCH-050 | P0 | `/api/admin/nonprofit/volunteers` | GET | admin | withApiHandler(auth) | volunteerAssignment, volunteerOpportunity, volunteerProfile | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0491-POST | BATCH-050 | P0 | `/api/admin/nonprofit/volunteers` | POST | admin | withApiHandler(auth) | volunteerAssignment, volunteerOpportunity, volunteerProfile | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0492-GET | BATCH-050 | P0 | `/api/admin/offers` | GET | admin | None | company, marketplaceListings, offerContract, user | NO_AUTH_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0492-POST | BATCH-050 | P0 | `/api/admin/offers` | POST | admin | None | company, marketplaceListings, offerContract, user | NO_AUTH_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0493-GET | BATCH-050 | P0 | `/api/admin/offers/[offerId]` | GET | admin | withApiHandler(auth) | offerContract | WILDCARD_CORS | PASS |
| API-0493-PATCH | BATCH-050 | P0 | `/api/admin/offers/[offerId]` | PATCH | admin | withApiHandler(auth) | offerContract | WILDCARD_CORS | PASS |
| API-0493-PUT | BATCH-050 | P0 | `/api/admin/offers/[offerId]` | PUT | admin | withApiHandler(auth) | offerContract | WILDCARD_CORS | PASS |
| API-0493-DELETE | BATCH-050 | P0 | `/api/admin/offers/[offerId]` | DELETE | admin | withApiHandler(auth) | offerContract | WILDCARD_CORS | PASS |
| API-0494-GET | BATCH-050 | P0 | `/api/admin/orders` | GET | admin | withApiHandler(auth) | customerOrder, orderItem | WILDCARD_CORS | PASS |
| API-0495-PUT | BATCH-050 | P0 | `/api/admin/orders/[id]` | PUT | admin | withApiHandler(auth) | customerOrder, orderItem | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0496-PUT | BATCH-050 | P0 | `/api/admin/orders/[id]/order-items/[itemId]` | PUT | admin | withApiHandler(auth) | orderItem | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0497-POST | BATCH-050 | P0 | `/api/admin/outreach/ai-generate` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0498-GET | BATCH-050 | P0 | `/api/admin/outreach/analytics` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0499-GET | BATCH-050 | P0 | `/api/admin/outreach/campaigns` | GET | admin | None | outreachCampaign | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0499-POST | BATCH-050 | P0 | `/api/admin/outreach/campaigns` | POST | admin | None | outreachCampaign | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0500-GET | BATCH-050 | P0 | `/api/admin/outreach/campaigns/[id]` | GET | admin | None | outreachCampaign | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0500-POST | BATCH-050 | P0 | `/api/admin/outreach/campaigns/[id]` | POST | admin | None | outreachCampaign | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0501-GET | BATCH-051 | P0 | `/api/admin/outreach/inbox` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0502-POST | BATCH-051 | P0 | `/api/admin/outreach/send-direct` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0503-GET | BATCH-051 | P0 | `/api/admin/outreach/settings` | GET | admin | apiKey | emailConfiguration, smsConfiguration, whatsAppAccount | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0503-POST | BATCH-051 | P0 | `/api/admin/outreach/settings` | POST | admin | apiKey | emailConfiguration, smsConfiguration, whatsAppAccount | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0504-GET | BATCH-051 | P0 | `/api/admin/packages` | GET | admin | withApiHandler(auth) | package | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0504-POST | BATCH-051 | P0 | `/api/admin/packages` | POST | admin | withApiHandler(auth) | package | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0505-GET | BATCH-051 | P0 | `/api/admin/packages/[id]` | GET | admin | withApiHandler(auth) | package | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0505-PUT | BATCH-051 | P0 | `/api/admin/packages/[id]` | PUT | admin | withApiHandler(auth) | package | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0505-DELETE | BATCH-051 | P0 | `/api/admin/packages/[id]` | DELETE | admin | withApiHandler(auth) | package | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0506-GET | BATCH-051 | P0 | `/api/admin/parents` | GET | admin | withApiHandler(auth) | parent, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0506-POST | BATCH-051 | P0 | `/api/admin/parents` | POST | admin | withApiHandler(auth) | parent, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0507-PATCH | BATCH-051 | P0 | `/api/admin/parents/[id]` | PATCH | admin | withApiHandler(auth) | parent, student, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0507-DELETE | BATCH-051 | P0 | `/api/admin/parents/[id]` | DELETE | admin | withApiHandler(auth) | parent, student, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0508-GET | BATCH-051 | P0 | `/api/admin/patients` | GET | admin | withApiHandler(auth) | appointment, patient, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0508-POST | BATCH-051 | P0 | `/api/admin/patients` | POST | admin | withApiHandler(auth) | appointment, patient, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0509-GET | BATCH-051 | P0 | `/api/admin/patients/[id]` | GET | admin | withApiHandler(auth) | appointment, patient, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0509-PUT | BATCH-051 | P0 | `/api/admin/patients/[id]` | PUT | admin | withApiHandler(auth) | appointment, patient, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0509-DELETE | BATCH-051 | P0 | `/api/admin/patients/[id]` | DELETE | admin | withApiHandler(auth) | appointment, patient, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0510-GET | BATCH-051 | P0 | `/api/admin/payments` | GET | admin | verifyAuth | company, staffProfile | NO_RATE_LIMIT | PASS |
| API-0511-GET | BATCH-052 | P0 | `/api/admin/payments-companies` | GET | admin | withApiHandler(auth) | subscriptionPayment | WILDCARD_CORS | PASS |
| API-0512-GET | BATCH-052 | P0 | `/api/admin/payments-companies/[id]` | GET | admin | withApiHandler(auth) | subscriptionCompany | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0512-PUT | BATCH-052 | P0 | `/api/admin/payments-companies/[id]` | PUT | admin | withApiHandler(auth) | subscriptionCompany | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0512-DELETE | BATCH-052 | P0 | `/api/admin/payments-companies/[id]` | DELETE | admin | withApiHandler(auth) | subscriptionCompany | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0513-GET | BATCH-052 | P0 | `/api/admin/payments/[id]` | GET | admin | verifyAuth |  | NO_RATE_LIMIT | PASS |
| API-0514-GET | BATCH-052 | P0 | `/api/admin/payments/export` | GET | admin | verifyAuth | company, staffProfile | NO_RATE_LIMIT | PASS |
| API-0515-GET | BATCH-052 | P0 | `/api/admin/payroll` | GET | admin | withApiHandler(auth) | staffProfile | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0516-PATCH | BATCH-052 | P0 | `/api/admin/payroll/[id]` | PATCH | admin | withApiHandler(auth) | assignmentQuestionResponse, assignmentSubmission | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0516-DELETE | BATCH-052 | P0 | `/api/admin/payroll/[id]` | DELETE | admin | withApiHandler(auth) | assignmentQuestionResponse, assignmentSubmission | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0517-POST | BATCH-052 | P0 | `/api/admin/payroll/approve` | POST | admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0518-GET | BATCH-052 | P0 | `/api/admin/payroll/export` | GET | admin | None | staffProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0519-POST | BATCH-052 | P0 | `/api/admin/payroll/update-salary` | POST | admin | getServerSession | payrollRecord, salaryHistory, staffProfile | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0520-GET | BATCH-052 | P0 | `/api/admin/performance` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0520-POST | BATCH-052 | P0 | `/api/admin/performance` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0521-GET | BATCH-053 | P0 | `/api/admin/photo-albums` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0521-POST | BATCH-053 | P0 | `/api/admin/photo-albums` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0522-GET | BATCH-053 | P0 | `/api/admin/photo-albums/[id]` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0522-PUT | BATCH-053 | P0 | `/api/admin/photo-albums/[id]` | PUT | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0522-DELETE | BATCH-053 | P0 | `/api/admin/photo-albums/[id]` | DELETE | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0523-GET | BATCH-053 | P0 | `/api/admin/photos` | GET | admin | withApiHandler(auth) | photo, photoAlbum | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0523-POST | BATCH-053 | P0 | `/api/admin/photos` | POST | admin | withApiHandler(auth) | photo, photoAlbum | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0524-GET | BATCH-053 | P0 | `/api/admin/photos-albums` | GET | admin | withApiHandler(auth) | mediaAsset, photo, photoAlbum | NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0524-POST | BATCH-053 | P0 | `/api/admin/photos-albums` | POST | admin | withApiHandler(auth) | mediaAsset, photo, photoAlbum | NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0525-GET | BATCH-053 | P0 | `/api/admin/photos-albums/[id]` | GET | admin | withApiHandler(auth) | mediaAsset, photo, photoAlbum | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0525-PUT | BATCH-053 | P0 | `/api/admin/photos-albums/[id]` | PUT | admin | withApiHandler(auth) | mediaAsset, photo, photoAlbum | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0525-DELETE | BATCH-053 | P0 | `/api/admin/photos-albums/[id]` | DELETE | admin | withApiHandler(auth) | mediaAsset, photo, photoAlbum | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0526-GET | BATCH-053 | P0 | `/api/admin/photos/[id]` | GET | admin | withApiHandler(auth) | mediaAsset, photo | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0526-PUT | BATCH-053 | P0 | `/api/admin/photos/[id]` | PUT | admin | withApiHandler(auth) | mediaAsset, photo | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0526-DELETE | BATCH-053 | P0 | `/api/admin/photos/[id]` | DELETE | admin | withApiHandler(auth) | mediaAsset, photo | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0527-GET | BATCH-053 | P0 | `/api/admin/plan` | GET | admin | None | plan | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0527-POST | BATCH-053 | P0 | `/api/admin/plan` | POST | admin | None | plan | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0528-PUT | BATCH-053 | P0 | `/api/admin/plan/[id]` | PUT | admin | verifyAuth, withApiHandler(auth) | plan, subscription | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0528-DELETE | BATCH-053 | P0 | `/api/admin/plan/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | plan, subscription | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0529-GET | BATCH-053 | P0 | `/api/admin/podcasts` | GET | admin | verifyAuth, withApiHandler(auth) | podcast | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0529-POST | BATCH-053 | P0 | `/api/admin/podcasts` | POST | admin | verifyAuth, withApiHandler(auth) | podcast | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0530-PUT | BATCH-053 | P0 | `/api/admin/podcasts/[id]` | PUT | admin | withApiHandler(auth) | podcast | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0530-DELETE | BATCH-053 | P0 | `/api/admin/podcasts/[id]` | DELETE | admin | withApiHandler(auth) | podcast | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0531-GET | BATCH-054 | P0 | `/api/admin/pos-categories` | GET | admin | withApiHandler(auth) | storeCategory | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0532-GET | BATCH-054 | P0 | `/api/admin/pos-marketplace-listings` | GET | admin | withApiHandler(auth) | marketplaceListings | WILDCARD_CORS | PASS |
| API-0533-POST | BATCH-054 | P0 | `/api/admin/post-blog` | POST | admin | withApiHandler(auth) | blog | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0533-PUT | BATCH-054 | P0 | `/api/admin/post-blog` | PUT | admin | withApiHandler(auth) | blog | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0534-GET | BATCH-054 | P0 | `/api/admin/post-inventory` | GET | admin | withApiHandler(auth) | inventoryItem | WILDCARD_CORS | PASS |
| API-0535-POST | BATCH-054 | P0 | `/api/admin/post-market-list` | POST | admin | verifyAuth, withApiHandler(auth) | marketplaceListings, product | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0535-PUT | BATCH-054 | P0 | `/api/admin/post-market-list` | PUT | admin | verifyAuth, withApiHandler(auth) | marketplaceListings, product | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0535-DELETE | BATCH-054 | P0 | `/api/admin/post-market-list` | DELETE | admin | verifyAuth, withApiHandler(auth) | marketplaceListings, product | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0536-GET | BATCH-054 | P0 | `/api/admin/post-notification` | GET | admin | withApiHandler(auth) | notification | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0537-POST | BATCH-054 | P0 | `/api/admin/post-product` | POST | admin | withApiHandler(auth) | inventoryItem, inventoryLog, marketplaceListings, product | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0538-POST | BATCH-054 | P0 | `/api/admin/post-restock` | POST | admin | withApiHandler(auth) | agentInventory, agentInventoryLog, commission, inventoryItem… | WILDCARD_CORS | PASS |
| API-0539-POST | BATCH-054 | P0 | `/api/admin/post-transactions` | POST | admin | withApiHandler(auth) | transaction, user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0540-PUT | BATCH-054 | P0 | `/api/admin/post-update-user` | PUT | admin | withApiHandler(auth) | user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0541-GET | BATCH-055 | P0 | `/api/admin/prescriptions` | GET | admin | withApiHandler(auth) | doctor, patient, prescription | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0541-POST | BATCH-055 | P0 | `/api/admin/prescriptions` | POST | admin | withApiHandler(auth) | doctor, patient, prescription | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0542-GET | BATCH-055 | P0 | `/api/admin/prescriptions/[id]` | GET | admin | withApiHandler(auth) | prescription | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0542-PUT | BATCH-055 | P0 | `/api/admin/prescriptions/[id]` | PUT | admin | withApiHandler(auth) | prescription | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0543-POST | BATCH-055 | P0 | `/api/admin/prescriptions/[id]/dispense` | POST | admin | withApiHandler(auth) | inventoryItem, patientInvoices, prescription | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0544-GET | BATCH-055 | P0 | `/api/admin/procurement/bills` | GET | admin | None | company, supplier, supplierBill, supplierPayment | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0544-POST | BATCH-055 | P0 | `/api/admin/procurement/bills` | POST | admin | None | company, supplier, supplierBill, supplierPayment | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0545-GET | BATCH-055 | P0 | `/api/admin/procurement/purchase-orders` | GET | admin | None | company, product, purchaseOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0545-POST | BATCH-055 | P0 | `/api/admin/procurement/purchase-orders` | POST | admin | None | company, product, purchaseOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0546-GET | BATCH-055 | P0 | `/api/admin/procurement/purchase-orders/[id]` | GET | admin | None | inventoryItem, inventoryLog, marketplaceListings, product… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0546-PATCH | BATCH-055 | P0 | `/api/admin/procurement/purchase-orders/[id]` | PATCH | admin | None | inventoryItem, inventoryLog, marketplaceListings, product… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0546-DELETE | BATCH-055 | P0 | `/api/admin/procurement/purchase-orders/[id]` | DELETE | admin | None | inventoryItem, inventoryLog, marketplaceListings, product… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0547-GET | BATCH-055 | P0 | `/api/admin/procurement/suppliers` | GET | admin | None | company, supplier | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0547-POST | BATCH-055 | P0 | `/api/admin/procurement/suppliers` | POST | admin | None | company, supplier | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0548-GET | BATCH-055 | P0 | `/api/admin/procurement/suppliers/[id]` | GET | admin | None | supplier | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0548-PATCH | BATCH-055 | P0 | `/api/admin/procurement/suppliers/[id]` | PATCH | admin | None | supplier | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0548-DELETE | BATCH-055 | P0 | `/api/admin/procurement/suppliers/[id]` | DELETE | admin | None | supplier | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0549-GET | BATCH-055 | P0 | `/api/admin/product-categories` | GET | admin | withApiHandler(auth) | productCategory | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0549-POST | BATCH-055 | P0 | `/api/admin/product-categories` | POST | admin | withApiHandler(auth) | productCategory | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0550-GET | BATCH-055 | P0 | `/api/admin/product-categories/[id]` | GET | admin | withApiHandler(auth) | productCategory | WILDCARD_CORS | PASS |
| API-0550-PUT | BATCH-055 | P0 | `/api/admin/product-categories/[id]` | PUT | admin | withApiHandler(auth) | productCategory | WILDCARD_CORS | PASS |
| API-0550-DELETE | BATCH-055 | P0 | `/api/admin/product-categories/[id]` | DELETE | admin | withApiHandler(auth) | productCategory | WILDCARD_CORS | PASS |
| API-0551-GET | BATCH-056 | P0 | `/api/admin/products` | GET | admin | withApiHandler(auth) | product, productCategory | WILDCARD_CORS | PASS |
| API-0551-POST | BATCH-056 | P0 | `/api/admin/products` | POST | admin | withApiHandler(auth) | product, productCategory | WILDCARD_CORS | PASS |
| API-0552-GET | BATCH-056 | P0 | `/api/admin/products/[id]` | GET | admin | withApiHandler(auth) | marketplaceListings, product, productCategory | WILDCARD_CORS | PASS |
| API-0552-PUT | BATCH-056 | P0 | `/api/admin/products/[id]` | PUT | admin | withApiHandler(auth) | marketplaceListings, product, productCategory | WILDCARD_CORS | PASS |
| API-0552-DELETE | BATCH-056 | P0 | `/api/admin/products/[id]` | DELETE | admin | withApiHandler(auth) | marketplaceListings, product, productCategory | WILDCARD_CORS | PASS |
| API-0553-GET | BATCH-056 | P0 | `/api/admin/project-members` | GET | admin | withApiHandler(auth) | project, projectMember | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0553-POST | BATCH-056 | P0 | `/api/admin/project-members` | POST | admin | withApiHandler(auth) | project, projectMember | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0554-GET | BATCH-056 | P0 | `/api/admin/project-members/[id]` | GET | admin | verifyAuth, withApiHandler(auth) | projectMember | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0554-PUT | BATCH-056 | P0 | `/api/admin/project-members/[id]` | PUT | admin | verifyAuth, withApiHandler(auth) | projectMember | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0554-DELETE | BATCH-056 | P0 | `/api/admin/project-members/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | projectMember | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0555-GET | BATCH-056 | P0 | `/api/admin/projects` | GET | admin | withApiHandler(auth) | nonprofitProgram, project | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0555-POST | BATCH-056 | P0 | `/api/admin/projects` | POST | admin | withApiHandler(auth) | nonprofitProgram, project | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0556-GET | BATCH-056 | P0 | `/api/admin/projects/[id]` | GET | admin | verifyAuth, withApiHandler(auth) | project | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0556-PUT | BATCH-056 | P0 | `/api/admin/projects/[id]` | PUT | admin | verifyAuth, withApiHandler(auth) | project | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0556-DELETE | BATCH-056 | P0 | `/api/admin/projects/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | project | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0557-GET | BATCH-056 | P0 | `/api/admin/promotion-discount` | GET | admin | withApiHandler(auth) | company, promotionDiscount | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0557-POST | BATCH-056 | P0 | `/api/admin/promotion-discount` | POST | admin | withApiHandler(auth) | company, promotionDiscount | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0558-PUT | BATCH-056 | P0 | `/api/admin/promotion-discount/[promotionId]` | PUT | admin | withApiHandler(auth) | company, promotion, promotionDiscount | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0558-DELETE | BATCH-056 | P0 | `/api/admin/promotion-discount/[promotionId]` | DELETE | admin | withApiHandler(auth) | company, promotion, promotionDiscount | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0559-GET | BATCH-056 | P0 | `/api/admin/properties` | GET | admin | withApiHandler(auth) | property | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0559-POST | BATCH-056 | P0 | `/api/admin/properties` | POST | admin | withApiHandler(auth) | property | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0560-GET | BATCH-056 | P0 | `/api/admin/properties-agents` | GET | admin | withApiHandler(auth) | salesAgent, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0560-POST | BATCH-056 | P0 | `/api/admin/properties-agents` | POST | admin | withApiHandler(auth) | salesAgent, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0561-PUT | BATCH-057 | P0 | `/api/admin/properties-agents/[id]` | PUT | admin | withApiHandler(auth) | salesAgent, user | WILDCARD_CORS | PASS |
| API-0561-PATCH | BATCH-057 | P0 | `/api/admin/properties-agents/[id]` | PATCH | admin | withApiHandler(auth) | salesAgent, user | WILDCARD_CORS | PASS |
| API-0561-DELETE | BATCH-057 | P0 | `/api/admin/properties-agents/[id]` | DELETE | admin | withApiHandler(auth) | salesAgent, user | WILDCARD_CORS | PASS |
| API-0562-GET | BATCH-057 | P0 | `/api/admin/properties-categories` | GET | admin | withApiHandler(auth) | propertyCategory | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0562-POST | BATCH-057 | P0 | `/api/admin/properties-categories` | POST | admin | withApiHandler(auth) | propertyCategory | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0563-GET | BATCH-057 | P0 | `/api/admin/properties-categories/[id]` | GET | admin | withApiHandler(auth) | category, property | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0563-PUT | BATCH-057 | P0 | `/api/admin/properties-categories/[id]` | PUT | admin | withApiHandler(auth) | category, property | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0563-DELETE | BATCH-057 | P0 | `/api/admin/properties-categories/[id]` | DELETE | admin | withApiHandler(auth) | category, property | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0564-GET | BATCH-057 | P0 | `/api/admin/properties-clients` | GET | admin | withApiHandler(auth) | client, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0564-POST | BATCH-057 | P0 | `/api/admin/properties-clients` | POST | admin | withApiHandler(auth) | client, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0565-PUT | BATCH-057 | P0 | `/api/admin/properties-clients/[id]` | PUT | admin | withApiHandler(auth) | client, user | WILDCARD_CORS | PASS |
| API-0565-PATCH | BATCH-057 | P0 | `/api/admin/properties-clients/[id]` | PATCH | admin | withApiHandler(auth) | client, user | WILDCARD_CORS | PASS |
| API-0565-DELETE | BATCH-057 | P0 | `/api/admin/properties-clients/[id]` | DELETE | admin | withApiHandler(auth) | client, user | WILDCARD_CORS | PASS |
| API-0566-GET | BATCH-057 | P0 | `/api/admin/properties-locations` | GET | admin | verifyAuth, withApiHandler(auth) | location | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0566-POST | BATCH-057 | P0 | `/api/admin/properties-locations` | POST | admin | verifyAuth, withApiHandler(auth) | location | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0567-GET | BATCH-057 | P0 | `/api/admin/properties-locations/[id]` | GET | admin | verifyAuth, withApiHandler(auth) | location, property | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0567-PUT | BATCH-057 | P0 | `/api/admin/properties-locations/[id]` | PUT | admin | verifyAuth, withApiHandler(auth) | location, property | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0567-DELETE | BATCH-057 | P0 | `/api/admin/properties-locations/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | location, property | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0568-GET | BATCH-057 | P0 | `/api/admin/properties-settings` | GET | admin | withApiHandler(auth) | company | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0568-PUT | BATCH-057 | P0 | `/api/admin/properties-settings` | PUT | admin | withApiHandler(auth) | company | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0569-GET | BATCH-057 | P0 | `/api/admin/properties/[id]` | GET | admin | withApiHandler(auth) | property | WILDCARD_CORS | PASS |
| API-0569-PUT | BATCH-057 | P0 | `/api/admin/properties/[id]` | PUT | admin | withApiHandler(auth) | property | WILDCARD_CORS | PASS |
| API-0569-DELETE | BATCH-057 | P0 | `/api/admin/properties/[id]` | DELETE | admin | withApiHandler(auth) | property | WILDCARD_CORS | PASS |
| API-0570-GET | BATCH-057 | P0 | `/api/admin/property/allocate` | GET | admin | withApiHandler(auth) | consumer, hostelAllocation, hostelMember, hostelRoom… | WILDCARD_CORS | PASS |
| API-0570-POST | BATCH-057 | P0 | `/api/admin/property/allocate` | POST | admin | withApiHandler(auth) | consumer, hostelAllocation, hostelMember, hostelRoom… | WILDCARD_CORS | PASS |
| API-0570-PATCH | BATCH-057 | P0 | `/api/admin/property/allocate` | PATCH | admin | withApiHandler(auth) | consumer, hostelAllocation, hostelMember, hostelRoom… | WILDCARD_CORS | PASS |
| API-0571-GET | BATCH-058 | P0 | `/api/admin/property/analytics` | GET | admin | withApiHandler(auth) | company, hostelAllocation, hostelBlock, hostelFee… | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0572-GET | BATCH-058 | P0 | `/api/admin/property/blocks` | GET | admin | withApiHandler(auth) | hostelBlock | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0572-POST | BATCH-058 | P0 | `/api/admin/property/blocks` | POST | admin | withApiHandler(auth) | hostelBlock | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0572-DELETE | BATCH-058 | P0 | `/api/admin/property/blocks` | DELETE | admin | withApiHandler(auth) | hostelBlock | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0573-PATCH | BATCH-058 | P0 | `/api/admin/property/checkout` | PATCH | admin | withApiHandler(auth) | hostelAllocation | WILDCARD_CORS | PASS |
| API-0574-GET | BATCH-058 | P0 | `/api/admin/property/deposits` | GET | admin | withApiHandler(auth) | propertyDeposit | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0574-PATCH | BATCH-058 | P0 | `/api/admin/property/deposits` | PATCH | admin | withApiHandler(auth) | propertyDeposit | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0575-GET | BATCH-058 | P0 | `/api/admin/property/expenses` | GET | admin | withApiHandler(auth) | propertyExpense | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0575-POST | BATCH-058 | P0 | `/api/admin/property/expenses` | POST | admin | withApiHandler(auth) | propertyExpense | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0575-PATCH | BATCH-058 | P0 | `/api/admin/property/expenses` | PATCH | admin | withApiHandler(auth) | propertyExpense | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0576-GET | BATCH-058 | P0 | `/api/admin/property/fees` | GET | admin | withApiHandler(auth) | hostelFee, hostelMember, hostelRoom | WILDCARD_CORS | PASS |
| API-0576-POST | BATCH-058 | P0 | `/api/admin/property/fees` | POST | admin | withApiHandler(auth) | hostelFee, hostelMember, hostelRoom | WILDCARD_CORS | PASS |
| API-0577-GET | BATCH-058 | P0 | `/api/admin/property/fees/[id]` | GET | admin | withApiHandler(auth) | hostelFee | WILDCARD_CORS | PASS |
| API-0577-PUT | BATCH-058 | P0 | `/api/admin/property/fees/[id]` | PUT | admin | withApiHandler(auth) | hostelFee | WILDCARD_CORS | PASS |
| API-0577-PATCH | BATCH-058 | P0 | `/api/admin/property/fees/[id]` | PATCH | admin | withApiHandler(auth) | hostelFee | WILDCARD_CORS | PASS |
| API-0577-DELETE | BATCH-058 | P0 | `/api/admin/property/fees/[id]` | DELETE | admin | withApiHandler(auth) | hostelFee | WILDCARD_CORS | PASS |
| API-0578-POST | BATCH-058 | P0 | `/api/admin/property/fees/[id]/pay` | POST | admin | withApiHandler(auth) | hostelFee, hostelMember | WILDCARD_CORS | PASS |
| API-0579-POST | BATCH-058 | P0 | `/api/admin/property/infrastructure` | POST | admin | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0579-PUT | BATCH-058 | P0 | `/api/admin/property/infrastructure` | PUT | admin | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0580-GET | BATCH-058 | P0 | `/api/admin/property/inspections` | GET | admin | withApiHandler(auth) | hostelRoom, propertyInspection | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0580-POST | BATCH-058 | P0 | `/api/admin/property/inspections` | POST | admin | withApiHandler(auth) | hostelRoom, propertyInspection | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0580-PATCH | BATCH-058 | P0 | `/api/admin/property/inspections` | PATCH | admin | withApiHandler(auth) | hostelRoom, propertyInspection | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0581-GET | BATCH-059 | P0 | `/api/admin/property/inventory` | GET | admin | withApiHandler(auth) | hostelInventory | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0582-POST | BATCH-059 | P0 | `/api/admin/property/inventory/po` | POST | admin | withApiHandler(auth) | company, hostelVendor, purchaseOrder | WILDCARD_CORS | PASS |
| API-0583-POST | BATCH-059 | P0 | `/api/admin/property/inventory/restock` | POST | admin | withApiHandler(auth) | hostelInventory | WILDCARD_CORS | PASS |
| API-0584-GET | BATCH-059 | P0 | `/api/admin/property/leases` | GET | admin | withApiHandler(auth) | hostelMember, hostelRoom, propertyDeposit, propertyLease | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0584-POST | BATCH-059 | P0 | `/api/admin/property/leases` | POST | admin | withApiHandler(auth) | hostelMember, hostelRoom, propertyDeposit, propertyLease | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0585-GET | BATCH-059 | P0 | `/api/admin/property/leases/[id]` | GET | admin | withApiHandler(auth) | propertyLease | WILDCARD_CORS | PASS |
| API-0585-PATCH | BATCH-059 | P0 | `/api/admin/property/leases/[id]` | PATCH | admin | withApiHandler(auth) | propertyLease | WILDCARD_CORS | PASS |
| API-0585-POST | BATCH-059 | P0 | `/api/admin/property/leases/[id]` | POST | admin | withApiHandler(auth) | propertyLease | WILDCARD_CORS | PASS |
| API-0586-POST | BATCH-059 | P0 | `/api/admin/property/leases/[id]/generate-invoice` | POST | admin | withApiHandler(auth) | hostelFee, propertyLease | WILDCARD_CORS | PASS |
| API-0587-GET | BATCH-059 | P0 | `/api/admin/property/maintenance` | GET | admin | withApiHandler(auth) | hostelMaintenanceRequest | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0588-GET | BATCH-059 | P0 | `/api/admin/property/maintenance/[id]` | GET | admin | withApiHandler(auth) | hostelMaintenanceRequest | WILDCARD_CORS | PASS |
| API-0588-PATCH | BATCH-059 | P0 | `/api/admin/property/maintenance/[id]` | PATCH | admin | withApiHandler(auth) | hostelMaintenanceRequest | WILDCARD_CORS | PASS |
| API-0588-PUT | BATCH-059 | P0 | `/api/admin/property/maintenance/[id]` | PUT | admin | withApiHandler(auth) | hostelMaintenanceRequest | WILDCARD_CORS | PASS |
| API-0588-DELETE | BATCH-059 | P0 | `/api/admin/property/maintenance/[id]` | DELETE | admin | withApiHandler(auth) | hostelMaintenanceRequest | WILDCARD_CORS | PASS |
| API-0589-POST | BATCH-059 | P0 | `/api/admin/property/maintenance/new` | POST | admin | withApiHandler(auth) | hostelMaintenanceRequest, hostelRoom | WILDCARD_CORS | PASS |
| API-0590-POST | BATCH-059 | P0 | `/api/admin/property/notifications/dispatch` | POST | admin | withApiHandler(auth) | hostelFee, hostelMember, propertyLease | NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | PASS |
| API-0591-GET | BATCH-060 | P0 | `/api/admin/property/owners` | GET | admin | withApiHandler(auth) | propertyOwner | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0591-POST | BATCH-060 | P0 | `/api/admin/property/owners` | POST | admin | withApiHandler(auth) | propertyOwner | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0591-PATCH | BATCH-060 | P0 | `/api/admin/property/owners` | PATCH | admin | withApiHandler(auth) | propertyOwner | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0591-DELETE | BATCH-060 | P0 | `/api/admin/property/owners` | DELETE | admin | withApiHandler(auth) | propertyOwner | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0592-GET | BATCH-060 | P0 | `/api/admin/property/residents` | GET | admin | withApiHandler(auth) | hostelAllocation | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0593-PUT | BATCH-060 | P0 | `/api/admin/property/residents/[id]` | PUT | admin | withApiHandler(auth) | hostelMember | WILDCARD_CORS | PASS |
| API-0593-PATCH | BATCH-060 | P0 | `/api/admin/property/residents/[id]` | PATCH | admin | withApiHandler(auth) | hostelMember | WILDCARD_CORS | PASS |
| API-0593-DELETE | BATCH-060 | P0 | `/api/admin/property/residents/[id]` | DELETE | admin | withApiHandler(auth) | hostelMember | WILDCARD_CORS | PASS |
| API-0594-PATCH | BATCH-060 | P0 | `/api/admin/property/residents/checkout` | PATCH | admin | withApiHandler(auth) | hostelAllocation | WILDCARD_CORS | PASS |
| API-0594-POST | BATCH-060 | P0 | `/api/admin/property/residents/checkout` | POST | admin | withApiHandler(auth) | hostelAllocation | WILDCARD_CORS | PASS |
| API-0595-GET | BATCH-060 | P0 | `/api/admin/property/residents/search-profiles` | GET | admin | withApiHandler(auth) | consumer, educator, student | WILDCARD_CORS | PASS |
| API-0596-GET | BATCH-060 | P0 | `/api/admin/property/room-assignments` | GET | admin | withApiHandler(auth) | consumer, educator, hostelRoom, student | WILDCARD_CORS | PASS |
| API-0597-GET | BATCH-060 | P0 | `/api/admin/property/rooms` | GET | admin | withApiHandler(auth) | hostelBlock, hostelRoom | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0597-POST | BATCH-060 | P0 | `/api/admin/property/rooms` | POST | admin | withApiHandler(auth) | hostelBlock, hostelRoom | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0598-GET | BATCH-060 | P0 | `/api/admin/property/rooms/[id]` | GET | admin | withApiHandler(auth) | hostelRoom | WILDCARD_CORS | PASS |
| API-0598-PATCH | BATCH-060 | P0 | `/api/admin/property/rooms/[id]` | PATCH | admin | withApiHandler(auth) | hostelRoom | WILDCARD_CORS | PASS |
| API-0598-PUT | BATCH-060 | P0 | `/api/admin/property/rooms/[id]` | PUT | admin | withApiHandler(auth) | hostelRoom | WILDCARD_CORS | PASS |
| API-0598-DELETE | BATCH-060 | P0 | `/api/admin/property/rooms/[id]` | DELETE | admin | withApiHandler(auth) | hostelRoom | WILDCARD_CORS | PASS |
| API-0599-GET | BATCH-060 | P0 | `/api/admin/property/staff` | GET | admin | withApiHandler(auth) | hostelStaff, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0599-POST | BATCH-060 | P0 | `/api/admin/property/staff` | POST | admin | withApiHandler(auth) | hostelStaff, user | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0600-PATCH | BATCH-060 | P0 | `/api/admin/property/staff/[id]` | PATCH | admin | withApiHandler(auth) | hostelStaff | WILDCARD_CORS | PASS |
| API-0600-PUT | BATCH-060 | P0 | `/api/admin/property/staff/[id]` | PUT | admin | withApiHandler(auth) | hostelStaff | WILDCARD_CORS | PASS |
| API-0600-DELETE | BATCH-060 | P0 | `/api/admin/property/staff/[id]` | DELETE | admin | withApiHandler(auth) | hostelStaff | WILDCARD_CORS | PASS |
| API-0601-PATCH | BATCH-061 | P0 | `/api/admin/property/staff/[id]/status` | PATCH | admin | withApiHandler(auth) | hostelStaff | WILDCARD_CORS | PASS |
| API-0602-POST | BATCH-061 | P0 | `/api/admin/property/staff/onboard` | POST | admin | withApiHandler(auth) | hostelStaff | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0603-PATCH | BATCH-061 | P0 | `/api/admin/property/transfer` | PATCH | admin | withApiHandler(auth) | hostelAllocation, hostelRoom | WILDCARD_CORS | PASS |
| API-0604-GET | BATCH-061 | P0 | `/api/admin/property/vendors` | GET | admin | withApiHandler(auth) | hostelVendor | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0605-GET | BATCH-061 | P0 | `/api/admin/property/visitors` | GET | admin | withApiHandler(auth) | hostelVisitor | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0605-PATCH | BATCH-061 | P0 | `/api/admin/property/visitors` | PATCH | admin | withApiHandler(auth) | hostelVisitor | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0606-POST | BATCH-061 | P0 | `/api/admin/property/visitors/checkin` | POST | admin | withApiHandler(auth) | hostelVisitor | WILDCARD_CORS | PASS |
| API-0607-GET | BATCH-061 | P0 | `/api/admin/quotations` | GET | admin | verifyAuth | quotation | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0607-POST | BATCH-061 | P0 | `/api/admin/quotations` | POST | admin | verifyAuth | quotation | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0608-GET | BATCH-061 | P0 | `/api/admin/quotations/[id]` | GET | admin | verifyAuth | invoice, quotation, quotationItem | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0608-PATCH | BATCH-061 | P0 | `/api/admin/quotations/[id]` | PATCH | admin | verifyAuth | invoice, quotation, quotationItem | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0608-DELETE | BATCH-061 | P0 | `/api/admin/quotations/[id]` | DELETE | admin | verifyAuth | invoice, quotation, quotationItem | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0609-GET | BATCH-061 | P0 | `/api/admin/recruitment` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0609-POST | BATCH-061 | P0 | `/api/admin/recruitment` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0609-PATCH | BATCH-061 | P0 | `/api/admin/recruitment` | PATCH | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0609-DELETE | BATCH-061 | P0 | `/api/admin/recruitment` | DELETE | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0610-POST | BATCH-061 | P0 | `/api/admin/recruitment/create` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0611-POST | BATCH-062 | P0 | `/api/admin/reorder-store-categories` | POST | admin | withApiHandler(auth) | storeCategory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0612-GET | BATCH-062 | P0 | `/api/admin/report-card` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0613-GET | BATCH-062 | P0 | `/api/admin/report-card/[studentId]` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0614-GET | BATCH-062 | P0 | `/api/admin/report-card/bulk` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0615-GET | BATCH-062 | P0 | `/api/admin/reports` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | PASS |
| API-0616-GET | BATCH-062 | P0 | `/api/admin/reports/best-selling-products` | GET | admin | verifyAuth, withApiHandler(auth) | marketplaceListings, orderItem | WILDCARD_CORS | PASS |
| API-0617-GET | BATCH-062 | P0 | `/api/admin/reports/order-by-status` | GET | admin | verifyAuth, withApiHandler(auth) | customerOrder | WILDCARD_CORS | PASS |
| API-0618-GET | BATCH-062 | P0 | `/api/admin/reports/profit-loss` | GET | admin | None | expense, studentFeeRecord | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0619-GET | BATCH-062 | P0 | `/api/admin/reports/profit-loss/trend` | GET | admin | None | expense, studentFeeRecord | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0620-GET | BATCH-062 | P0 | `/api/admin/reports/sales-agent-revenue` | GET | admin | verifyAuth, withApiHandler(auth) | commission, salesAgent | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0621-GET | BATCH-063 | P0 | `/api/admin/reports/top-customers` | GET | admin | verifyAuth, withApiHandler(auth) | customerOrder, user | WILDCARD_CORS | PASS |
| API-0622-GET | BATCH-063 | P0 | `/api/admin/reports/total-revenue` | GET | admin | verifyAuth, withApiHandler(auth) | customerOrder | WILDCARD_CORS | PASS |
| API-0623-GET | BATCH-063 | P0 | `/api/admin/restore/progress` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | PASS |
| API-0624-GET | BATCH-063 | P0 | `/api/admin/rider-payouts` | GET | admin | None | customerOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0624-POST | BATCH-063 | P0 | `/api/admin/rider-payouts` | POST | admin | None | customerOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0625-GET | BATCH-063 | P0 | `/api/admin/riders` | GET | admin | withApiHandler(auth) | salesAgent, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0625-POST | BATCH-063 | P0 | `/api/admin/riders` | POST | admin | withApiHandler(auth) | salesAgent, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0626-PUT | BATCH-063 | P0 | `/api/admin/riders/[agentId]` | PUT | admin | None | salesAgent, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0626-DELETE | BATCH-063 | P0 | `/api/admin/riders/[agentId]` | DELETE | admin | None | salesAgent, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0627-GET | BATCH-063 | P0 | `/api/admin/roles` | GET | admin | None | role | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0627-POST | BATCH-063 | P0 | `/api/admin/roles` | POST | admin | None | role | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0628-PATCH | BATCH-063 | P0 | `/api/admin/roles/[id]` | PATCH | admin | None | role | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0628-DELETE | BATCH-063 | P0 | `/api/admin/roles/[id]` | DELETE | admin | None | role | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0629-GET | BATCH-063 | P0 | `/api/admin/routes` | GET | admin | None | transportRoute | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0630-GET | BATCH-063 | P0 | `/api/admin/sales` | GET | admin | verifyAuth, withApiHandler(auth) | customerOrder | WILDCARD_CORS | PASS |
| API-0631-GET | BATCH-064 | P0 | `/api/admin/sales-agents` | GET | admin | verifyAuth, withApiHandler(auth) | salesAgent, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0631-POST | BATCH-064 | P0 | `/api/admin/sales-agents` | POST | admin | verifyAuth, withApiHandler(auth) | salesAgent, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0632-PUT | BATCH-064 | P0 | `/api/admin/sales-agents/[id]` | PUT | admin | verifyAuth, withApiHandler(auth) | salesAgent, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0632-DELETE | BATCH-064 | P0 | `/api/admin/sales-agents/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | salesAgent, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0633-GET | BATCH-064 | P0 | `/api/admin/schedule` | GET | admin | verifyAuth, withApiHandler(auth) | company, content, video | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0633-PATCH | BATCH-064 | P0 | `/api/admin/schedule` | PATCH | admin | verifyAuth, withApiHandler(auth) | company, content, video | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0634-PUT | BATCH-064 | P0 | `/api/admin/schedule/[id]` | PUT | admin | verifyAuth, withApiHandler(auth) | subject | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0634-DELETE | BATCH-064 | P0 | `/api/admin/schedule/[id]` | DELETE | admin | verifyAuth, withApiHandler(auth) | subject | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0635-POST | BATCH-064 | P0 | `/api/admin/school-ai/generate-assessment` | POST | admin | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0636-POST | BATCH-064 | P0 | `/api/admin/school-ai/generate-assignment` | POST | admin | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0637-POST | BATCH-064 | P0 | `/api/admin/school-ai/generate-story` | POST | admin | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0638-POST | BATCH-064 | P0 | `/api/admin/school-ai/grade-assist` | POST | admin | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0639-POST | BATCH-064 | P0 | `/api/admin/school-ai/lesson-plan` | POST | admin | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0640-POST | BATCH-064 | P0 | `/api/admin/school-ai/report-comment` | POST | admin | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0641-GET | BATCH-065 | P0 | `/api/admin/school-fee-pay-links` | GET | admin | withApiHandler(auth) | schoolFeePaymentLink, student, studentFeeRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0641-POST | BATCH-065 | P0 | `/api/admin/school-fee-pay-links` | POST | admin | withApiHandler(auth) | schoolFeePaymentLink, student, studentFeeRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0642-POST | BATCH-065 | P0 | `/api/admin/school-finance/carry-forward-arrears` | POST | admin | getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0643-POST | BATCH-065 | P0 | `/api/admin/school-finance/send-reminder` | POST | admin | getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0644-GET | BATCH-065 | P0 | `/api/admin/school-finance/summary` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0645-POST | BATCH-065 | P0 | `/api/admin/school-finance/sync-ancillary` | POST | admin | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0646-POST | BATCH-065 | P0 | `/api/admin/school-notifications/whatsapp` | POST | admin | withApiHandler(auth) | classroom, student | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0647-GET | BATCH-065 | P0 | `/api/admin/school-reports` | GET | admin | withApiHandler(auth) | attendanceRecord, course, courseAssignment, educator… | WILDCARD_CORS | PASS |
| API-0648-GET | BATCH-065 | P0 | `/api/admin/school-reports/[id]` | GET | admin | verifyAuth, withApiHandler(auth) | storeCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0648-POST | BATCH-065 | P0 | `/api/admin/school-reports/[id]` | POST | admin | verifyAuth, withApiHandler(auth) | storeCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0649-POST | BATCH-065 | P0 | `/api/admin/school-reports/[id]/subcategories` | POST | admin | verifyAuth, withApiHandler(auth) | storeCategory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0650-PATCH | BATCH-065 | P0 | `/api/admin/school-reports/[id]/subcategories/[subId]` | PATCH | admin | verifyAuth, withApiHandler(auth) | storeCategory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0650-DELETE | BATCH-065 | P0 | `/api/admin/school-reports/[id]/subcategories/[subId]` | DELETE | admin | verifyAuth, withApiHandler(auth) | storeCategory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0651-GET | BATCH-066 | P0 | `/api/admin/school-staff` | GET | admin | None | user | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0652-GET | BATCH-066 | P0 | `/api/admin/school-staff/[id]` | GET | admin | withApiHandler(auth) | staffProfile, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0652-PUT | BATCH-066 | P0 | `/api/admin/school-staff/[id]` | PUT | admin | withApiHandler(auth) | staffProfile, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0652-DELETE | BATCH-066 | P0 | `/api/admin/school-staff/[id]` | DELETE | admin | withApiHandler(auth) | staffProfile, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0653-GET | BATCH-066 | P0 | `/api/admin/school-staff/reports` | GET | admin | withApiHandler(auth) | staffProfile, user | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0654-POST | BATCH-066 | P0 | `/api/admin/school/send-report-card` | POST | admin | getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0655-GET | BATCH-066 | P0 | `/api/admin/settings/company` | GET | admin | withApiHandler(auth) | company | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0655-PUT | BATCH-066 | P0 | `/api/admin/settings/company` | PUT | admin | withApiHandler(auth) | company | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0656-GET | BATCH-066 | P0 | `/api/admin/settings/notifications/[userId]` | GET | admin | withApiHandler(auth) | settings | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0656-PUT | BATCH-066 | P0 | `/api/admin/settings/notifications/[userId]` | PUT | admin | withApiHandler(auth) | settings | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0657-PUT | BATCH-066 | P0 | `/api/admin/settings/users/[id]` | PUT | admin | withApiHandler(auth) | user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0657-DELETE | BATCH-066 | P0 | `/api/admin/settings/users/[id]` | DELETE | admin | withApiHandler(auth) | user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0658-POST | BATCH-066 | P0 | `/api/admin/share-login-code` | POST | admin | None | company, educator, staffProfile, student | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0659-GET | BATCH-066 | P0 | `/api/admin/shipments` | GET | admin | None | delivery, deliveryTracking | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0659-POST | BATCH-066 | P0 | `/api/admin/shipments` | POST | admin | None | delivery, deliveryTracking | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0660-GET | BATCH-066 | P0 | `/api/admin/showings` | GET | admin | None | company, showing | NO_AUTH_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0660-POST | BATCH-066 | P0 | `/api/admin/showings` | POST | admin | None | company, showing | NO_AUTH_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0661-GET | BATCH-067 | P0 | `/api/admin/showings/[showingId]` | GET | admin | withApiHandler(auth) | showing | WILDCARD_CORS | PASS |
| API-0661-PATCH | BATCH-067 | P0 | `/api/admin/showings/[showingId]` | PATCH | admin | withApiHandler(auth) | showing | WILDCARD_CORS | PASS |
| API-0661-PUT | BATCH-067 | P0 | `/api/admin/showings/[showingId]` | PUT | admin | withApiHandler(auth) | showing | WILDCARD_CORS | PASS |
| API-0661-DELETE | BATCH-067 | P0 | `/api/admin/showings/[showingId]` | DELETE | admin | withApiHandler(auth) | showing | WILDCARD_CORS | PASS |
| API-0662-GET | BATCH-067 | P0 | `/api/admin/site-categories` | GET | admin | withApiHandler(auth) | companyCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0662-POST | BATCH-067 | P0 | `/api/admin/site-categories` | POST | admin | withApiHandler(auth) | companyCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0663-PATCH | BATCH-067 | P0 | `/api/admin/site-categories/[id]` | PATCH | admin | withApiHandler(auth) | companyCategory, variant | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0663-DELETE | BATCH-067 | P0 | `/api/admin/site-categories/[id]` | DELETE | admin | withApiHandler(auth) | companyCategory, variant | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0664-PATCH | BATCH-067 | P0 | `/api/admin/site-categories/[id]/status` | PATCH | admin | withApiHandler(auth) | companyCategory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0665-GET | BATCH-067 | P0 | `/api/admin/sponsors` | GET | admin | withApiHandler(auth) | sponsor | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0665-POST | BATCH-067 | P0 | `/api/admin/sponsors` | POST | admin | withApiHandler(auth) | sponsor | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0666-GET | BATCH-067 | P0 | `/api/admin/sponsors/[id]` | GET | admin | withApiHandler(auth) | sponsor | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0666-PUT | BATCH-067 | P0 | `/api/admin/sponsors/[id]` | PUT | admin | withApiHandler(auth) | sponsor | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0666-DELETE | BATCH-067 | P0 | `/api/admin/sponsors/[id]` | DELETE | admin | withApiHandler(auth) | sponsor | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0667-GET | BATCH-067 | P0 | `/api/admin/staff` | GET | admin | withApiHandler(auth) | staffProfile, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0667-POST | BATCH-067 | P0 | `/api/admin/staff` | POST | admin | withApiHandler(auth) | staffProfile, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0668-GET | BATCH-067 | P0 | `/api/admin/staff/[id]` | GET | admin | withApiHandler(auth) | staffAttendanceRecord, staffLeave, staffPayroll, staffPerformanceReview… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0668-PUT | BATCH-067 | P0 | `/api/admin/staff/[id]` | PUT | admin | withApiHandler(auth) | staffAttendanceRecord, staffLeave, staffPayroll, staffPerformanceReview… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0668-DELETE | BATCH-067 | P0 | `/api/admin/staff/[id]` | DELETE | admin | withApiHandler(auth) | staffAttendanceRecord, staffLeave, staffPayroll, staffPerformanceReview… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0669-POST | BATCH-067 | P0 | `/api/admin/staff/bank-details` | POST | admin | None | staffProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0670-GET | BATCH-067 | P0 | `/api/admin/staff/performance` | GET | admin | None | staffPerformanceReview, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0670-POST | BATCH-067 | P0 | `/api/admin/staff/performance` | POST | admin | None | staffPerformanceReview, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0671-GET | BATCH-068 | P0 | `/api/admin/staff/recruitment` | GET | admin | None | candidate | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0671-POST | BATCH-068 | P0 | `/api/admin/staff/recruitment` | POST | admin | None | candidate | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0671-PATCH | BATCH-068 | P0 | `/api/admin/staff/recruitment` | PATCH | admin | None | candidate | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0671-DELETE | BATCH-068 | P0 | `/api/admin/staff/recruitment` | DELETE | admin | None | candidate | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0672-POST | BATCH-068 | P0 | `/api/admin/staff/recruitment/create` | POST | admin | None | candidate | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0673-GET | BATCH-068 | P0 | `/api/admin/staff/vacancies` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0673-POST | BATCH-068 | P0 | `/api/admin/staff/vacancies` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0673-PATCH | BATCH-068 | P0 | `/api/admin/staff/vacancies` | PATCH | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0673-DELETE | BATCH-068 | P0 | `/api/admin/staff/vacancies` | DELETE | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0674-GET | BATCH-068 | P0 | `/api/admin/store-categories` | GET | admin | withApiHandler(auth) | storeCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0674-POST | BATCH-068 | P0 | `/api/admin/store-categories` | POST | admin | withApiHandler(auth) | storeCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0674-DELETE | BATCH-068 | P0 | `/api/admin/store-categories` | DELETE | admin | withApiHandler(auth) | storeCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0675-GET | BATCH-068 | P0 | `/api/admin/store-categories/[id]` | GET | admin | withApiHandler(auth) | storeCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0675-POST | BATCH-068 | P0 | `/api/admin/store-categories/[id]` | POST | admin | withApiHandler(auth) | storeCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0675-DELETE | BATCH-068 | P0 | `/api/admin/store-categories/[id]` | DELETE | admin | withApiHandler(auth) | storeCategory | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0676-POST | BATCH-068 | P0 | `/api/admin/store-categories/[id]/subcategories` | POST | admin | withApiHandler(auth) | storeCategory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0677-PATCH | BATCH-068 | P0 | `/api/admin/store-categories/[id]/subcategories/[subId]` | PATCH | admin | withApiHandler(auth) | storeCategory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0677-DELETE | BATCH-068 | P0 | `/api/admin/store-categories/[id]/subcategories/[subId]` | DELETE | admin | withApiHandler(auth) | storeCategory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0678-GET | BATCH-068 | P0 | `/api/admin/store-delivery-config` | GET | admin | None | storeDeliveryConfig | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0678-POST | BATCH-068 | P0 | `/api/admin/store-delivery-config` | POST | admin | None | storeDeliveryConfig | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0679-GET | BATCH-068 | P0 | `/api/admin/stores` | GET | admin | withApiHandler(auth) | staffProfile, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0679-POST | BATCH-068 | P0 | `/api/admin/stores` | POST | admin | withApiHandler(auth) | staffProfile, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0680-GET | BATCH-068 | P0 | `/api/admin/stores/[id]` | GET | admin | withApiHandler(auth) | company | WILDCARD_CORS | PASS |
| API-0681-GET | BATCH-069 | P0 | `/api/admin/student-fee-records` | GET | admin | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0681-POST | BATCH-069 | P0 | `/api/admin/student-fee-records` | POST | admin | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0682-GET | BATCH-069 | P0 | `/api/admin/student-fee-records/[id]` | GET | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0682-PUT | BATCH-069 | P0 | `/api/admin/student-fee-records/[id]` | PUT | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0682-DELETE | BATCH-069 | P0 | `/api/admin/student-fee-records/[id]` | DELETE | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0683-POST | BATCH-069 | P0 | `/api/admin/student-fee-records/[id]/payments` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0684-GET | BATCH-069 | P0 | `/api/admin/students` | GET | admin | withApiHandler(auth) | academicLevel, classroom, parent, student… | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0684-POST | BATCH-069 | P0 | `/api/admin/students` | POST | admin | withApiHandler(auth) | academicLevel, classroom, parent, student… | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0685-GET | BATCH-069 | P0 | `/api/admin/students/[id]` | GET | admin | withApiHandler(auth) | courseEnrollment, parent, student, studentAcademicLevel… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0685-PATCH | BATCH-069 | P0 | `/api/admin/students/[id]` | PATCH | admin | withApiHandler(auth) | courseEnrollment, parent, student, studentAcademicLevel… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0685-DELETE | BATCH-069 | P0 | `/api/admin/students/[id]` | DELETE | admin | withApiHandler(auth) | courseEnrollment, parent, student, studentAcademicLevel… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0686-POST | BATCH-069 | P0 | `/api/admin/students/[id]/promote` | POST | admin | withApiHandler(auth) | academicLevel, classroom, student, studentAcademicLevel | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0687-POST | BATCH-069 | P0 | `/api/admin/students/[id]/repeat` | POST | admin | withApiHandler(auth) | studentAcademicLevel | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0688-GET | BATCH-069 | P0 | `/api/admin/students/[id]/report-card` | GET | admin | withApiHandler(auth) | grade | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0689-GET | BATCH-069 | P0 | `/api/admin/students/bulk-import` | GET | admin | None | company, parent, student | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0689-POST | BATCH-069 | P0 | `/api/admin/students/bulk-import` | POST | admin | None | company, parent, student | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0690-GET | BATCH-069 | P0 | `/api/admin/students/nemis-export` | GET | admin | getServerSession | student | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0691-POST | BATCH-070 | P0 | `/api/admin/students/promote-bulk` | POST | admin | withApiHandler(auth) | studentAcademicLevel | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0692-POST | BATCH-070 | P0 | `/api/admin/subjects` | POST | admin | withApiHandler(auth) | subject | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0693-PUT | BATCH-070 | P0 | `/api/admin/subjects/[id]` | PUT | admin | withApiHandler(auth) | subject | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0693-DELETE | BATCH-070 | P0 | `/api/admin/subjects/[id]` | DELETE | admin | withApiHandler(auth) | subject | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0694-GET | BATCH-070 | P0 | `/api/admin/subscriptions` | GET | admin | withApiHandler(auth) | subscriptionCompany | WILDCARD_CORS | PASS |
| API-0695-GET | BATCH-070 | P0 | `/api/admin/subscriptions-companies` | GET | admin | withApiHandler(auth) | subscriptionCompany, subscriptionPayment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0695-POST | BATCH-070 | P0 | `/api/admin/subscriptions-companies` | POST | admin | withApiHandler(auth) | subscriptionCompany, subscriptionPayment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0696-GET | BATCH-070 | P0 | `/api/admin/subscriptions-companies/[id]` | GET | admin | withApiHandler(auth) | subscriptionCompany | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0696-PUT | BATCH-070 | P0 | `/api/admin/subscriptions-companies/[id]` | PUT | admin | withApiHandler(auth) | subscriptionCompany | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0696-DELETE | BATCH-070 | P0 | `/api/admin/subscriptions-companies/[id]` | DELETE | admin | withApiHandler(auth) | subscriptionCompany | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0697-GET | BATCH-070 | P0 | `/api/admin/subscriptions-payments` | GET | admin | None | subscriptionCompany | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0698-POST | BATCH-070 | P0 | `/api/admin/subscriptions-payments/[id]/approve` | POST | admin | None | subscriptionCompany, subscriptionPayment | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0699-POST | BATCH-070 | P0 | `/api/admin/subscriptions-payments/[id]/reject` | POST | admin | None | subscriptionCompany, subscriptionPayment | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0700-POST | BATCH-070 | P0 | `/api/admin/subscriptions-payments/[id]/whatsapp-reminder` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0701-PUT | BATCH-071 | P0 | `/api/admin/subscriptions/[id]` | PUT | admin | withApiHandler(auth) | subscription | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0701-DELETE | BATCH-071 | P0 | `/api/admin/subscriptions/[id]` | DELETE | admin | withApiHandler(auth) | subscription | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0702-GET | BATCH-071 | P0 | `/api/admin/suppliers` | GET | admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0702-POST | BATCH-071 | P0 | `/api/admin/suppliers` | POST | admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0702-DELETE | BATCH-071 | P0 | `/api/admin/suppliers` | DELETE | admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0703-GET | BATCH-071 | P0 | `/api/admin/target` | GET | admin | withApiHandler(auth) | target | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0703-POST | BATCH-071 | P0 | `/api/admin/target` | POST | admin | withApiHandler(auth) | target | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0704-GET | BATCH-071 | P0 | `/api/admin/targets` | GET | admin | verifyAuth, withApiHandler(auth) | target | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0705-GET | BATCH-071 | P0 | `/api/admin/terms` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0705-POST | BATCH-071 | P0 | `/api/admin/terms` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0706-PATCH | BATCH-071 | P0 | `/api/admin/terms/[id]` | PATCH | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0706-PUT | BATCH-071 | P0 | `/api/admin/terms/[id]` | PUT | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0706-DELETE | BATCH-071 | P0 | `/api/admin/terms/[id]` | DELETE | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0707-GET | BATCH-071 | P0 | `/api/admin/testimonials` | GET | admin | withApiHandler(auth) | testimonial | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0707-POST | BATCH-071 | P0 | `/api/admin/testimonials` | POST | admin | withApiHandler(auth) | testimonial | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0708-GET | BATCH-071 | P0 | `/api/admin/testimonials/[id]` | GET | admin | withApiHandler(auth) | testimonial | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0708-PUT | BATCH-071 | P0 | `/api/admin/testimonials/[id]` | PUT | admin | withApiHandler(auth) | testimonial | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0708-DELETE | BATCH-071 | P0 | `/api/admin/testimonials/[id]` | DELETE | admin | withApiHandler(auth) | testimonial | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0709-GET | BATCH-071 | P0 | `/api/admin/tickets/[id]` | GET | admin | withApiHandler(auth) | eventTicket, eventTicketPurchase | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0709-PATCH | BATCH-071 | P0 | `/api/admin/tickets/[id]` | PATCH | admin | withApiHandler(auth) | eventTicket, eventTicketPurchase | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0709-PUT | BATCH-071 | P0 | `/api/admin/tickets/[id]` | PUT | admin | withApiHandler(auth) | eventTicket, eventTicketPurchase | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0709-DELETE | BATCH-071 | P0 | `/api/admin/tickets/[id]` | DELETE | admin | withApiHandler(auth) | eventTicket, eventTicketPurchase | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0710-GET | BATCH-071 | P0 | `/api/admin/tracking` | GET | admin | None | delivery, transportVehicle | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0711-GET | BATCH-072 | P0 | `/api/admin/trainers` | GET | admin | withApiHandler(auth) | company, educator, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0711-POST | BATCH-072 | P0 | `/api/admin/trainers` | POST | admin | withApiHandler(auth) | company, educator, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0712-PUT | BATCH-072 | P0 | `/api/admin/trainers/[trainerId]` | PUT | admin | withApiHandler(auth) | company, educator, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0712-DELETE | BATCH-072 | P0 | `/api/admin/trainers/[trainerId]` | DELETE | admin | withApiHandler(auth) | company, educator, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0713-GET | BATCH-072 | P0 | `/api/admin/transport/assignments` | GET | admin | withApiHandler(auth) | transportAssignment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0713-POST | BATCH-072 | P0 | `/api/admin/transport/assignments` | POST | admin | withApiHandler(auth) | transportAssignment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0714-PATCH | BATCH-072 | P0 | `/api/admin/transport/assignments/[id]` | PATCH | admin | withApiHandler(auth) | transportAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0714-DELETE | BATCH-072 | P0 | `/api/admin/transport/assignments/[id]` | DELETE | admin | withApiHandler(auth) | transportAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0715-GET | BATCH-072 | P0 | `/api/admin/transport/dashboard` | GET | admin | None | delivery, transportFuelLog, transportIncident, transportMaintenance… | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0716-GET | BATCH-072 | P0 | `/api/admin/transport/drivers` | GET | admin | None | transportDriver, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0716-POST | BATCH-072 | P0 | `/api/admin/transport/drivers` | POST | admin | None | transportDriver, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0717-PATCH | BATCH-072 | P0 | `/api/admin/transport/drivers/[id]` | PATCH | admin | withApiHandler(auth) | transportAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0717-DELETE | BATCH-072 | P0 | `/api/admin/transport/drivers/[id]` | DELETE | admin | withApiHandler(auth) | transportAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0718-GET | BATCH-072 | P0 | `/api/admin/transport/fuel` | GET | admin | None | transportFuelLog | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0718-POST | BATCH-072 | P0 | `/api/admin/transport/fuel` | POST | admin | None | transportFuelLog | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0719-PATCH | BATCH-072 | P0 | `/api/admin/transport/fuel/[id]` | PATCH | admin | withApiHandler(auth) | transportAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0719-DELETE | BATCH-072 | P0 | `/api/admin/transport/fuel/[id]` | DELETE | admin | withApiHandler(auth) | transportAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0720-GET | BATCH-072 | P0 | `/api/admin/transport/incidents` | GET | admin | None | transportMaintenance, transportVehicle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0720-POST | BATCH-072 | P0 | `/api/admin/transport/incidents` | POST | admin | None | transportMaintenance, transportVehicle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0720-PATCH | BATCH-072 | P0 | `/api/admin/transport/incidents` | PATCH | admin | None | transportMaintenance, transportVehicle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0721-GET | BATCH-073 | P0 | `/api/admin/transport/maintenance` | GET | admin | None | transportMaintenance, transportVehicle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0721-POST | BATCH-073 | P0 | `/api/admin/transport/maintenance` | POST | admin | None | transportMaintenance, transportVehicle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0722-PATCH | BATCH-073 | P0 | `/api/admin/transport/maintenance/[id]` | PATCH | admin | withApiHandler(auth) | transportAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0722-DELETE | BATCH-073 | P0 | `/api/admin/transport/maintenance/[id]` | DELETE | admin | withApiHandler(auth) | transportAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0723-GET | BATCH-073 | P0 | `/api/admin/transport/reports` | GET | admin | None | transportFuelLog, transportMaintenance, transportShift, transportVehicle | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0724-PATCH | BATCH-073 | P0 | `/api/admin/transport/reports/[id]` | PATCH | admin | withApiHandler(auth) | transportVehicle | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0724-DELETE | BATCH-073 | P0 | `/api/admin/transport/reports/[id]` | DELETE | admin | withApiHandler(auth) | transportVehicle | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0725-GET | BATCH-073 | P0 | `/api/admin/transport/routes` | GET | admin | withApiHandler(auth) | transportRoute | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0725-POST | BATCH-073 | P0 | `/api/admin/transport/routes` | POST | admin | withApiHandler(auth) | transportRoute | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0726-PATCH | BATCH-073 | P0 | `/api/admin/transport/routes/[id]` | PATCH | admin | withApiHandler(auth) | transportRoute | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0726-DELETE | BATCH-073 | P0 | `/api/admin/transport/routes/[id]` | DELETE | admin | withApiHandler(auth) | transportRoute | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0727-GET | BATCH-073 | P0 | `/api/admin/transport/shifts` | GET | admin | None | transportShift | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0727-POST | BATCH-073 | P0 | `/api/admin/transport/shifts` | POST | admin | None | transportShift | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0728-PATCH | BATCH-073 | P0 | `/api/admin/transport/shifts/[id]` | PATCH | admin | None | transportShift, transportVehicle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0729-GET | BATCH-073 | P0 | `/api/admin/transport/shifts/[id]/manifest` | GET | admin | None | transportAssignment, transportShift | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0730-POST | BATCH-073 | P0 | `/api/admin/transport/shifts/check-availability` | POST | admin | None | transportShift | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0731-GET | BATCH-074 | P0 | `/api/admin/transport/store-drivers` | GET | admin | None | transportDriver, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0731-POST | BATCH-074 | P0 | `/api/admin/transport/store-drivers` | POST | admin | None | transportDriver, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0732-PATCH | BATCH-074 | P0 | `/api/admin/transport/store-drivers/[id]` | PATCH | admin | withApiHandler(auth) | transportAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0732-DELETE | BATCH-074 | P0 | `/api/admin/transport/store-drivers/[id]` | DELETE | admin | withApiHandler(auth) | transportAssignment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0733-GET | BATCH-074 | P0 | `/api/admin/transport/vehicles` | GET | admin | withApiHandler(auth) | transportVehicle | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0733-POST | BATCH-074 | P0 | `/api/admin/transport/vehicles` | POST | admin | withApiHandler(auth) | transportVehicle | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0734-PATCH | BATCH-074 | P0 | `/api/admin/transport/vehicles/[id]` | PATCH | admin | withApiHandler(auth) | transportVehicle | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0734-DELETE | BATCH-074 | P0 | `/api/admin/transport/vehicles/[id]` | DELETE | admin | withApiHandler(auth) | transportVehicle | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0735-GET | BATCH-074 | P0 | `/api/admin/travel-bookings` | GET | admin | withApiHandler(auth) | booking | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0735-POST | BATCH-074 | P0 | `/api/admin/travel-bookings` | POST | admin | withApiHandler(auth) | booking | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0736-PUT | BATCH-074 | P0 | `/api/admin/travel-bookings/[bookingId]` | PUT | admin | withApiHandler(auth) | booking, tourDeparture | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0736-DELETE | BATCH-074 | P0 | `/api/admin/travel-bookings/[bookingId]` | DELETE | admin | withApiHandler(auth) | booking, tourDeparture | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0737-GET | BATCH-074 | P0 | `/api/admin/travel-departures` | GET | admin | withApiHandler(auth) | tourDeparture, tourPackage | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0737-POST | BATCH-074 | P0 | `/api/admin/travel-departures` | POST | admin | withApiHandler(auth) | tourDeparture, tourPackage | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0738-PUT | BATCH-074 | P0 | `/api/admin/travel-departures/[departureId]` | PUT | admin | withApiHandler(auth) | tourDeparture | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0738-DELETE | BATCH-074 | P0 | `/api/admin/travel-departures/[departureId]` | DELETE | admin | withApiHandler(auth) | tourDeparture | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0739-GET | BATCH-074 | P0 | `/api/admin/travel-packages` | GET | admin | withApiHandler(auth) | destination, tourPackage | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0739-POST | BATCH-074 | P0 | `/api/admin/travel-packages` | POST | admin | withApiHandler(auth) | destination, tourPackage | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0740-GET | BATCH-074 | P0 | `/api/admin/travel-packages/[id]` | GET | admin | withApiHandler(auth) | destination, tourPackage | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0740-PUT | BATCH-074 | P0 | `/api/admin/travel-packages/[id]` | PUT | admin | withApiHandler(auth) | destination, tourPackage | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0740-DELETE | BATCH-074 | P0 | `/api/admin/travel-packages/[id]` | DELETE | admin | withApiHandler(auth) | destination, tourPackage | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0741-GET | BATCH-075 | P0 | `/api/admin/travel-users` | GET | admin | withApiHandler(auth) | client, company, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0741-POST | BATCH-075 | P0 | `/api/admin/travel-users` | POST | admin | withApiHandler(auth) | client, company, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0742-DELETE | BATCH-075 | P0 | `/api/admin/travel-users/[userId]` | DELETE | admin | withApiHandler(auth) | user | WILDCARD_CORS | PASS |
| API-0743-GET | BATCH-075 | P0 | `/api/admin/users` | GET | admin | verifyAuth, withApiHandler(auth) | user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0743-POST | BATCH-075 | P0 | `/api/admin/users` | POST | admin | verifyAuth, withApiHandler(auth) | user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0744-PUT | BATCH-075 | P0 | `/api/admin/users/[id]` | PUT | admin | withApiHandler(auth) | user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0744-DELETE | BATCH-075 | P0 | `/api/admin/users/[id]` | DELETE | admin | withApiHandler(auth) | user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0745-GET | BATCH-075 | P0 | `/api/admin/users/search` | GET | admin | None | user | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0746-GET | BATCH-075 | P0 | `/api/admin/vacancies` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0746-POST | BATCH-075 | P0 | `/api/admin/vacancies` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0746-PATCH | BATCH-075 | P0 | `/api/admin/vacancies` | PATCH | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0746-DELETE | BATCH-075 | P0 | `/api/admin/vacancies` | DELETE | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0747-GET | BATCH-075 | P0 | `/api/admin/vehicles` | GET | admin | verifyAuth | transportVehicle | NO_RATE_LIMIT | PASS |
| API-0748-GET | BATCH-075 | P0 | `/api/admin/video-albums` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0748-POST | BATCH-075 | P0 | `/api/admin/video-albums` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0749-GET | BATCH-075 | P0 | `/api/admin/video-albums/[id]` | GET | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0749-PUT | BATCH-075 | P0 | `/api/admin/video-albums/[id]` | PUT | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0749-DELETE | BATCH-075 | P0 | `/api/admin/video-albums/[id]` | DELETE | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0750-GET | BATCH-075 | P0 | `/api/admin/videos` | GET | admin | withApiHandler(auth) | mediaAsset, video, videoAlbum | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0750-POST | BATCH-075 | P0 | `/api/admin/videos` | POST | admin | withApiHandler(auth) | mediaAsset, video, videoAlbum | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0751-GET | BATCH-076 | P0 | `/api/admin/videos-albums` | GET | admin | withApiHandler(auth) | mediaAsset, video, videoAlbum | NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0751-POST | BATCH-076 | P0 | `/api/admin/videos-albums` | POST | admin | withApiHandler(auth) | mediaAsset, video, videoAlbum | NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0752-GET | BATCH-076 | P0 | `/api/admin/videos-albums/[id]` | GET | admin | withApiHandler(auth) | mediaAsset, video, videoAlbum | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0752-PUT | BATCH-076 | P0 | `/api/admin/videos-albums/[id]` | PUT | admin | withApiHandler(auth) | mediaAsset, video, videoAlbum | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0752-DELETE | BATCH-076 | P0 | `/api/admin/videos-albums/[id]` | DELETE | admin | withApiHandler(auth) | mediaAsset, video, videoAlbum | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0753-GET | BATCH-076 | P0 | `/api/admin/videos/[id]` | GET | admin | withApiHandler(auth) | mediaAsset, video | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0753-PUT | BATCH-076 | P0 | `/api/admin/videos/[id]` | PUT | admin | withApiHandler(auth) | mediaAsset, video | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0753-DELETE | BATCH-076 | P0 | `/api/admin/videos/[id]` | DELETE | admin | withApiHandler(auth) | mediaAsset, video | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0754-GET | BATCH-076 | P0 | `/api/admin/virtual-tours` | GET | admin | withApiHandler(auth) | company, content | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0754-POST | BATCH-076 | P0 | `/api/admin/virtual-tours` | POST | admin | withApiHandler(auth) | company, content | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0755-PUT | BATCH-076 | P0 | `/api/admin/virtual-tours/[tourId]` | PUT | admin | withApiHandler(auth) | company, content | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0755-DELETE | BATCH-076 | P0 | `/api/admin/virtual-tours/[tourId]` | DELETE | admin | withApiHandler(auth) | company, content | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0756-POST | BATCH-076 | P0 | `/api/admin/whatsapp/broadcasts` | POST | admin | None | parent, studentFeeRecord, user, whatsAppCampaign… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0757-DELETE | BATCH-076 | P0 | `/api/admin/whatsapp/broadcasts/[id]` | DELETE | admin | None | whatsAppTemplate | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0758-GET | BATCH-076 | P0 | `/api/admin/whatsapp/contacts` | GET | admin | None | whatsAppAccount, whatsAppContact | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0758-POST | BATCH-076 | P0 | `/api/admin/whatsapp/contacts` | POST | admin | None | whatsAppAccount, whatsAppContact | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0759-GET | BATCH-076 | P0 | `/api/admin/whatsapp/contacts/[id]` | GET | admin | None | whatsAppContact | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0759-DELETE | BATCH-076 | P0 | `/api/admin/whatsapp/contacts/[id]` | DELETE | admin | None | whatsAppContact | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0760-GET | BATCH-076 | P0 | `/api/admin/whatsapp/conversations` | GET | admin | None | whatsAppConversation | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0761-GET | BATCH-077 | P0 | `/api/admin/whatsapp/conversations/[id]` | GET | admin | None | whatsAppConversation | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0761-PATCH | BATCH-077 | P0 | `/api/admin/whatsapp/conversations/[id]` | PATCH | admin | None | whatsAppConversation | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0761-DELETE | BATCH-077 | P0 | `/api/admin/whatsapp/conversations/[id]` | DELETE | admin | None | whatsAppConversation | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0762-PATCH | BATCH-077 | P0 | `/api/admin/whatsapp/conversations/[id]/handoff` | PATCH | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0763-PATCH | BATCH-077 | P0 | `/api/admin/whatsapp/conversations/[id]/status` | PATCH | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0764-GET | BATCH-077 | P0 | `/api/admin/whatsapp/conversations/logs` | GET | admin | None | whatsAppConversation | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0765-GET | BATCH-077 | P0 | `/api/admin/whatsapp/messages` | GET | admin | None | whatsAppConversation, whatsAppMessage | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0765-POST | BATCH-077 | P0 | `/api/admin/whatsapp/messages` | POST | admin | None | whatsAppConversation, whatsAppMessage | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0766-DELETE | BATCH-077 | P0 | `/api/admin/whatsapp/messages/[id]` | DELETE | admin | None | whatsAppMessage | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0767-POST | BATCH-077 | P0 | `/api/admin/whatsapp/messages/send` | POST | admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0768-GET | BATCH-077 | P0 | `/api/admin/whatsapp/overview` | GET | admin | None | aIUsage, whatsAppAIConfig, whatsAppAccount, whatsAppContact… | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0769-GET | BATCH-077 | P0 | `/api/admin/whatsapp/settings` | GET | admin | None | company, whatsAppAIConfig, whatsAppAccount | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0769-POST | BATCH-077 | P0 | `/api/admin/whatsapp/settings` | POST | admin | None | company, whatsAppAIConfig, whatsAppAccount | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0770-POST | BATCH-077 | P0 | `/api/admin/whatsapp/settings/topup` | POST | admin | None | aICreditTransaction | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0771-GET | BATCH-078 | P0 | `/api/admin/whatsapp/templates` | GET | admin | None | whatsAppTemplate | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0771-POST | BATCH-078 | P0 | `/api/admin/whatsapp/templates` | POST | admin | None | whatsAppTemplate | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0772-DELETE | BATCH-078 | P0 | `/api/admin/whatsapp/templates/[id]` | DELETE | admin | None | whatsAppTemplate | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0773-GET | BATCH-078 | P0 | `/api/admin/withdrawals` | GET | admin | verifyAuth | company, staffProfile, transactionLedger, withdrawalRequest | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0773-POST | BATCH-078 | P0 | `/api/admin/withdrawals` | POST | admin | verifyAuth | company, staffProfile, transactionLedger, withdrawalRequest | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0774-GET | BATCH-078 | P0 | `/api/admin/writers` | GET | admin | withApiHandler(auth) | user, writer | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0774-POST | BATCH-078 | P0 | `/api/admin/writers` | POST | admin | withApiHandler(auth) | user, writer | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0775-GET | BATCH-078 | P0 | `/api/admin/writers/[id]` | GET | admin | withApiHandler(auth) | user, writer | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0775-PUT | BATCH-078 | P0 | `/api/admin/writers/[id]` | PUT | admin | withApiHandler(auth) | user, writer | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0775-DELETE | BATCH-078 | P0 | `/api/admin/writers/[id]` | DELETE | admin | withApiHandler(auth) | user, writer | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0776-GET | BATCH-078 | P0 | `/api/auth/[...nextauth]` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0776-POST | BATCH-078 | P0 | `/api/auth/[...nextauth]` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0777-OPTIONS | BATCH-078 | P0 | `/api/auth/app-login` | OPTIONS | unclassified_or_public | None | company, companyLocation, educator, headTeacher… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0777-GET | BATCH-078 | P0 | `/api/auth/app-login` | GET | unclassified_or_public | None | company, companyLocation, educator, headTeacher… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0777-POST | BATCH-078 | P0 | `/api/auth/app-login` | POST | unclassified_or_public | None | company, companyLocation, educator, headTeacher… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0778-GET | BATCH-078 | P0 | `/api/auth/handover` | GET | authenticated | getToken | company, companyLocation, salesAgent, staffProfile | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0778-POST | BATCH-078 | P0 | `/api/auth/handover` | POST | authenticated | getToken | company, companyLocation, salesAgent, staffProfile | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0779-POST | BATCH-078 | P0 | `/api/auth/resend-verification` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0780-GET | BATCH-078 | P0 | `/api/auth/vcallbackv` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0781-GET | BATCH-079 | P0 | `/api/auth/verify-email` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0781-POST | BATCH-079 | P0 | `/api/auth/verify-email` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-0782-OPTIONS | BATCH-079 | P0 | `/api/companies/check-unique` | OPTIONS | authenticated | apiKey | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0782-GET | BATCH-079 | P0 | `/api/companies/check-unique` | GET | authenticated | apiKey | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0783-GET | BATCH-079 | P0 | `/api/credit` | GET | unclassified_or_public | None | consumer, creditTransaction, customerCreditAccount | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0783-POST | BATCH-079 | P0 | `/api/credit` | POST | unclassified_or_public | None | consumer, creditTransaction, customerCreditAccount | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0784-OPTIONS | BATCH-079 | P0 | `/api/mpesa/callback` | OPTIONS | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0784-POST | BATCH-079 | P0 | `/api/mpesa/callback` | POST | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0785-OPTIONS | BATCH-079 | P0 | `/api/mpesa/initiate` | OPTIONS | authenticated | apiKey | customerOrder | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0785-POST | BATCH-079 | P0 | `/api/mpesa/initiate` | POST | authenticated | apiKey | customerOrder | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0786-OPTIONS | BATCH-079 | P0 | `/api/orders/track` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-0786-GET | BATCH-079 | P0 | `/api/orders/track` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-0787-GET | BATCH-079 | P0 | `/api/pay/fee/[code]` | GET | unclassified_or_public | None | company, paymentSettings, schoolFeePaymentLink, student… | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0788-GET | BATCH-079 | P0 | `/api/pay/fee/status` | GET | unclassified_or_public | None | schoolFeePaymentLink, studentFeeRecord | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0789-POST | BATCH-079 | P0 | `/api/pay/fee/stk-push` | POST | unclassified_or_public | None | company, schoolFeePaymentLink, student, studentFeeRecord | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0790-OPTIONS | BATCH-079 | P0 | `/api/pay-links` | OPTIONS | authenticated | apiKey | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0790-GET | BATCH-079 | P0 | `/api/pay-links` | GET | authenticated | apiKey | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0790-POST | BATCH-079 | P0 | `/api/pay-links` | POST | authenticated | apiKey | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0791-OPTIONS | BATCH-080 | P0 | `/api/pay-links/[code]` | OPTIONS | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0791-GET | BATCH-080 | P0 | `/api/pay-links/[code]` | GET | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0791-POST | BATCH-080 | P0 | `/api/pay-links/[code]` | POST | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0791-PATCH | BATCH-080 | P0 | `/api/pay-links/[code]` | PATCH | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0792-OPTIONS | BATCH-080 | P0 | `/api/payment-settings` | OPTIONS | authenticated | apiKey | company | NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-0792-GET | BATCH-080 | P0 | `/api/payment-settings` | GET | authenticated | apiKey | company | NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-0793-OPTIONS | BATCH-080 | P0 | `/api/payment-settings/update` | OPTIONS | authenticated | apiKey | paymentSettings, shippingSettings | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0793-POST | BATCH-080 | P0 | `/api/payment-settings/update` | POST | authenticated | apiKey | paymentSettings, shippingSettings | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0794-GET | BATCH-080 | P0 | `/api/payments/[gateway]` | GET | unclassified_or_public | None | customerOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0795-POST | BATCH-080 | P0 | `/api/payments/[gateway]/initiate` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0796-POST | BATCH-080 | P0 | `/api/payments/[gateway]/test` | POST | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0797-POST | BATCH-080 | P0 | `/api/payments/[gateway]/webhook` | POST | webhook | webhookSignature | customerOrder | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0799-POST | BATCH-080 | P0 | `/api/payments/ghuba/test` | POST | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0801-POST | BATCH-081 | P0 | `/api/payments/mpesa/stkpush` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0802-POST | BATCH-081 | P0 | `/api/payments/mpesa/test` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0803-POST | BATCH-081 | P0 | `/api/payments/mpesatill` | POST | unclassified_or_public | None | company, plan, subscriptionCompany | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0804-POST | BATCH-081 | P0 | `/api/payments/mpesatill/admin` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0805-POST | BATCH-081 | P0 | `/api/payments/mpesatill/stkpush` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0806-POST | BATCH-081 | P0 | `/api/payments/mpesatill/test` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0808-POST | BATCH-081 | P0 | `/api/payments/paypal/test` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0810-POST | BATCH-081 | P0 | `/api/payments/paystack/test` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0812-POST | BATCH-082 | P0 | `/api/payments/stripe/test` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0813-OPTIONS | BATCH-082 | P0 | `/api/payments/subscribe` | OPTIONS | authenticated | apiKey | company, plan | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0813-POST | BATCH-082 | P0 | `/api/payments/subscribe` | POST | authenticated | apiKey | company, plan | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0814-POST | BATCH-082 | P0 | `/api/payments/subscription/mpesa` | POST | unclassified_or_public | None | company, plan, subscriptionCompany, subscriptionPayment | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0814-GET | BATCH-082 | P0 | `/api/payments/subscription/mpesa` | GET | unclassified_or_public | None | company, plan, subscriptionCompany, subscriptionPayment | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0815-POST | BATCH-082 | P0 | `/api/payments/till/admin-confirm` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0816-GET | BATCH-082 | P0 | `/api/payments/till/pending` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0817-POST | BATCH-082 | P0 | `/api/payments/till/reject` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0818-POST | BATCH-082 | P0 | `/api/payments/till/submit` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0819-POST | BATCH-082 | P0 | `/api/payments/till/super-verify` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0820-OPTIONS | BATCH-082 | P0 | `/api/payments/verify` | OPTIONS | authenticated | apiKey | aICreditTransaction, customerOrder, payment, subscriptionPayment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0820-GET | BATCH-082 | P0 | `/api/payments/verify` | GET | authenticated | apiKey | aICreditTransaction, customerOrder, payment, subscriptionPayment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0821-GET | BATCH-083 | P0 | `/api/payments/verify-subscription` | GET | unclassified_or_public | None | billingTransaction, company, plan, subscriptionCompany | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0822-GET | BATCH-083 | P0 | `/api/plans` | GET | unclassified_or_public | None | plan | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0822-POST | BATCH-083 | P0 | `/api/plans` | POST | unclassified_or_public | None | plan | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0823-POST | BATCH-083 | P0 | `/api/pos/auth/login-code` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0824-GET | BATCH-083 | P0 | `/api/pos/customers` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0824-POST | BATCH-083 | P0 | `/api/pos/customers` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0825-GET | BATCH-083 | P0 | `/api/pos/health` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH, WILDCARD_CORS | PASS |
| API-0825-OPTIONS | BATCH-083 | P0 | `/api/pos/health` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH, WILDCARD_CORS | PASS |
| API-0826-GET | BATCH-083 | P0 | `/api/pos/kds` | GET | authenticated | withApiHandler(auth) | customerOrder, orderItem | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0826-PATCH | BATCH-083 | P0 | `/api/pos/kds` | PATCH | authenticated | withApiHandler(auth) | customerOrder, orderItem | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0826-POST | BATCH-083 | P0 | `/api/pos/kds` | POST | authenticated | withApiHandler(auth) | customerOrder, orderItem | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0827-POST | BATCH-083 | P0 | `/api/pos/mpesa/callback` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0828-GET | BATCH-083 | P0 | `/api/pos/mpesa/status` | GET | authenticated | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-0829-POST | BATCH-083 | P0 | `/api/pos/mpesa/stkpush` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0830-POST | BATCH-083 | P0 | `/api/pos/receipt/whatsapp` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0831-GET | BATCH-084 | P0 | `/api/pos/restaurant/areas` | GET | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0831-POST | BATCH-084 | P0 | `/api/pos/restaurant/areas` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0831-PUT | BATCH-084 | P0 | `/api/pos/restaurant/areas` | PUT | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0831-DELETE | BATCH-084 | P0 | `/api/pos/restaurant/areas` | DELETE | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0832-GET | BATCH-084 | P0 | `/api/pos/restaurant/ingredients` | GET | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0832-POST | BATCH-084 | P0 | `/api/pos/restaurant/ingredients` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0832-PATCH | BATCH-084 | P0 | `/api/pos/restaurant/ingredients` | PATCH | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0833-POST | BATCH-084 | P0 | `/api/pos/restaurant/kitchen` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0834-POST | BATCH-084 | P0 | `/api/pos/restaurant/merge` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0835-GET | BATCH-084 | P0 | `/api/pos/restaurant/recipes` | GET | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0835-POST | BATCH-084 | P0 | `/api/pos/restaurant/recipes` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0835-DELETE | BATCH-084 | P0 | `/api/pos/restaurant/recipes` | DELETE | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0836-GET | BATCH-084 | P0 | `/api/pos/restaurant/reservations` | GET | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0836-POST | BATCH-084 | P0 | `/api/pos/restaurant/reservations` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0836-PATCH | BATCH-084 | P0 | `/api/pos/restaurant/reservations` | PATCH | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0837-POST | BATCH-084 | P0 | `/api/pos/restaurant/sessions` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0837-PUT | BATCH-084 | P0 | `/api/pos/restaurant/sessions` | PUT | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0837-DELETE | BATCH-084 | P0 | `/api/pos/restaurant/sessions` | DELETE | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0838-POST | BATCH-084 | P0 | `/api/pos/restaurant/split` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0839-GET | BATCH-084 | P0 | `/api/pos/restaurant/tables` | GET | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0839-POST | BATCH-084 | P0 | `/api/pos/restaurant/tables` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0839-PUT | BATCH-084 | P0 | `/api/pos/restaurant/tables` | PUT | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0839-DELETE | BATCH-084 | P0 | `/api/pos/restaurant/tables` | DELETE | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0840-POST | BATCH-084 | P0 | `/api/pos/restaurant/transfer` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0841-GET | BATCH-085 | P0 | `/api/pos/session` | GET | unclassified_or_public | None | company, customerOrder, posSession, staffProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0841-POST | BATCH-085 | P0 | `/api/pos/session` | POST | unclassified_or_public | None | company, customerOrder, posSession, staffProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0842-POST | BATCH-085 | P0 | `/api/pos/session/end` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0843-GET | BATCH-085 | P0 | `/api/pos/session/report` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0843-POST | BATCH-085 | P0 | `/api/pos/session/report` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0844-GET | BATCH-085 | P0 | `/api/pos/staff` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0844-POST | BATCH-085 | P0 | `/api/pos/staff` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0845-OPTIONS | BATCH-085 | P0 | `/api/pos/sync` | OPTIONS | authenticated | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0845-POST | BATCH-085 | P0 | `/api/pos/sync` | POST | authenticated | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0846-GET | BATCH-085 | P0 | `/api/pos/tables` | GET | unclassified_or_public | None | restaurantArea, restaurantTable, tableTransferAudit | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0846-POST | BATCH-085 | P0 | `/api/pos/tables` | POST | unclassified_or_public | None | restaurantArea, restaurantTable, tableTransferAudit | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0847-OPTIONS | BATCH-085 | P0 | `/api/register` | OPTIONS | authenticated | apiKey | company, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0847-POST | BATCH-085 | P0 | `/api/register` | POST | authenticated | apiKey | company, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0848-GET | BATCH-085 | P0 | `/api/stores` | GET | authenticated | apiKey, verifyAuth, withApiHandler(auth) | company, educator, headTeacher, plan… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0848-POST | BATCH-085 | P0 | `/api/stores` | POST | authenticated | apiKey, verifyAuth, withApiHandler(auth) | company, educator, headTeacher, plan… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0849-GET | BATCH-085 | P0 | `/api/stores/[id]` | GET | authenticated | apiKey, withApiHandler(auth) | analyticsConfig, company, paymentSettings, sEO… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0849-PUT | BATCH-085 | P0 | `/api/stores/[id]` | PUT | authenticated | apiKey, withApiHandler(auth) | analyticsConfig, company, paymentSettings, sEO… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0849-DELETE | BATCH-085 | P0 | `/api/stores/[id]` | DELETE | authenticated | apiKey, withApiHandler(auth) | analyticsConfig, company, paymentSettings, sEO… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0850-GET | BATCH-085 | P0 | `/api/stores/[id]/company-locations` | GET | authenticated | verifyAuth, withApiHandler(auth) | company, companyLocation, location | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0850-POST | BATCH-085 | P0 | `/api/stores/[id]/company-locations` | POST | authenticated | verifyAuth, withApiHandler(auth) | company, companyLocation, location | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0851-PUT | BATCH-086 | P0 | `/api/stores/[id]/company-locations/[companyLocationId]` | PUT | authenticated | verifyAuth, withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0851-DELETE | BATCH-086 | P0 | `/api/stores/[id]/company-locations/[companyLocationId]` | DELETE | authenticated | verifyAuth, withApiHandler(auth) | companyLocation | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0852-GET | BATCH-086 | P0 | `/api/stores/[id]/recommendations` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-0853-GET | BATCH-086 | P0 | `/api/stores/[id]/search` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-0853-OPTIONS | BATCH-086 | P0 | `/api/stores/[id]/search` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-0854-OPTIONS | BATCH-086 | P0 | `/api/subscriptions/mpesa/callback` | OPTIONS | unclassified_or_public | None | company, subscriptionCompany, subscriptionPayment | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0854-POST | BATCH-086 | P0 | `/api/subscriptions/mpesa/callback` | POST | unclassified_or_public | None | company, subscriptionCompany, subscriptionPayment | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0855-GET | BATCH-086 | P0 | `/api/super-admin/ai/analytics` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0856-GET | BATCH-086 | P0 | `/api/super-admin/ai/config` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0856-POST | BATCH-086 | P0 | `/api/super-admin/ai/config` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0857-GET | BATCH-086 | P0 | `/api/super-admin/ai/growth-settings` | GET | super-admin | apiKey | platformAIProvider | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0857-POST | BATCH-086 | P0 | `/api/super-admin/ai/growth-settings` | POST | super-admin | apiKey | platformAIProvider | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0858-POST | BATCH-086 | P0 | `/api/super-admin/ai/growth-settings/register-meta-template` | POST | super-admin | apiKey | platformAIProvider | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0859-POST | BATCH-086 | P0 | `/api/super-admin/ai/growth-settings/test-search` | POST | super-admin | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0860-GET | BATCH-086 | P0 | `/api/super-admin/ai/models` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0860-POST | BATCH-086 | P0 | `/api/super-admin/ai/models` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0860-PATCH | BATCH-086 | P0 | `/api/super-admin/ai/models` | PATCH | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0861-GET | BATCH-087 | P0 | `/api/super-admin/ai/packages` | GET | super-admin | None | aIPackage | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0861-POST | BATCH-087 | P0 | `/api/super-admin/ai/packages` | POST | super-admin | None | aIPackage | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0861-PUT | BATCH-087 | P0 | `/api/super-admin/ai/packages` | PUT | super-admin | None | aIPackage | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0861-DELETE | BATCH-087 | P0 | `/api/super-admin/ai/packages` | DELETE | super-admin | None | aIPackage | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0862-GET | BATCH-087 | P0 | `/api/super-admin/ai/providers` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0862-POST | BATCH-087 | P0 | `/api/super-admin/ai/providers` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0863-PATCH | BATCH-087 | P0 | `/api/super-admin/ai/providers/[id]` | PATCH | super-admin | None | platformAIProvider | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0863-DELETE | BATCH-087 | P0 | `/api/super-admin/ai/providers/[id]` | DELETE | super-admin | None | platformAIProvider | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0864-POST | BATCH-087 | P0 | `/api/super-admin/ai/providers/[id]/test` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0865-GET | BATCH-087 | P0 | `/api/super-admin/ai/quality` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0866-GET | BATCH-087 | P0 | `/api/super-admin/cloud-storage` | GET | super-admin | None | mediaAsset | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0866-POST | BATCH-087 | P0 | `/api/super-admin/cloud-storage` | POST | super-admin | None | mediaAsset | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0867-GET | BATCH-087 | P0 | `/api/super-admin/cloud-storage/analytics` | GET | super-admin | None | cloudStoragePolicy | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0867-PATCH | BATCH-087 | P0 | `/api/super-admin/cloud-storage/analytics` | PATCH | super-admin | None | cloudStoragePolicy | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0868-GET | BATCH-087 | P0 | `/api/super-admin/cloud-storage/audit` | GET | super-admin | None | cloudAssetAuditLog | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0869-POST | BATCH-087 | P0 | `/api/super-admin/cloud-storage/operations` | POST | super-admin | None | mediaAsset | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0870-GET | BATCH-087 | P0 | `/api/super-admin/creative-studio` | GET | super-admin | None | user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0870-PATCH | BATCH-087 | P0 | `/api/super-admin/creative-studio` | PATCH | super-admin | None | user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0871-GET | BATCH-088 | P0 | `/api/super-admin/deliveries/config` | GET | super-admin | None | deliveryRequest, platformDeliveryConfig, riderEarning | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0871-PATCH | BATCH-088 | P0 | `/api/super-admin/deliveries/config` | PATCH | super-admin | None | deliveryRequest, platformDeliveryConfig, riderEarning | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0872-GET | BATCH-088 | P0 | `/api/super-admin/deliveries/disputes` | GET | super-admin | None | deliveryDispute | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0872-POST | BATCH-088 | P0 | `/api/super-admin/deliveries/disputes` | POST | super-admin | None | deliveryDispute | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0873-GET | BATCH-088 | P0 | `/api/super-admin/deliveries/operations` | GET | super-admin | None | deliveryDispute, deliveryRequest, riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0874-GET | BATCH-088 | P0 | `/api/super-admin/email/audience` | GET | super-admin | None | user | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0875-POST | BATCH-088 | P0 | `/api/super-admin/email/broadcast` | POST | super-admin | None | user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0876-GET | BATCH-088 | P0 | `/api/super-admin/email/overview` | GET | super-admin | None | emailDeliveryLog | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0877-POST | BATCH-088 | P0 | `/api/super-admin/email/test` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0878-GET | BATCH-088 | P0 | `/api/super-admin/etims` | GET | super-admin | None | company, eTIMSInvoice, eTIMSSyncEvent, kraConfiguration | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0878-POST | BATCH-088 | P0 | `/api/super-admin/etims` | POST | super-admin | None | company, eTIMSInvoice, eTIMSSyncEvent, kraConfiguration | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0879-GET | BATCH-088 | P0 | `/api/super-admin/integrations` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0879-POST | BATCH-088 | P0 | `/api/super-admin/integrations` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0880-GET | BATCH-088 | P0 | `/api/super-admin/mascot` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0881-GET | BATCH-089 | P0 | `/api/super-admin/notifications` | GET | super-admin | None | user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0881-POST | BATCH-089 | P0 | `/api/super-admin/notifications` | POST | super-admin | None | user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0882-POST | BATCH-089 | P0 | `/api/super-admin/notifications/retry` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0883-GET | BATCH-089 | P0 | `/api/super-admin/observability/alerts` | GET | super-admin | None | monitoringAlert | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0883-POST | BATCH-089 | P0 | `/api/super-admin/observability/alerts` | POST | super-admin | None | monitoringAlert | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0884-GET | BATCH-089 | P0 | `/api/super-admin/observability/auth` | GET | super-admin | None | monitoringRequest, session, user | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0885-GET | BATCH-089 | P0 | `/api/super-admin/observability/database` | GET | super-admin | None | databaseBackup | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0886-GET | BATCH-089 | P0 | `/api/super-admin/observability/dependencies` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0887-GET | BATCH-089 | P0 | `/api/super-admin/observability/errors` | GET | super-admin | None | monitoringError | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0887-PATCH | BATCH-089 | P0 | `/api/super-admin/observability/errors` | PATCH | super-admin | None | monitoringError | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0888-GET | BATCH-089 | P0 | `/api/super-admin/observability/incidents` | GET | super-admin | None | monitoringIncident | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0888-POST | BATCH-089 | P0 | `/api/super-admin/observability/incidents` | POST | super-admin | None | monitoringIncident | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0889-GET | BATCH-089 | P0 | `/api/super-admin/observability/overview` | GET | super-admin | None | monitoringAlert, monitoringError, monitoringIncident | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0890-GET | BATCH-089 | P0 | `/api/super-admin/observability/payments` | GET | super-admin | None | monitoringRequest, payment | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0891-GET | BATCH-090 | P0 | `/api/super-admin/observability/performance` | GET | super-admin | None | monitoringRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0892-GET | BATCH-090 | P0 | `/api/super-admin/observability/redis` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0893-GET | BATCH-090 | P0 | `/api/super-admin/observability/servers` | GET | super-admin | None | monitoringServer | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0894-GET | BATCH-090 | P0 | `/api/super-admin/observability/storage` | GET | super-admin | None | databaseBackup, mediaAsset, mediaJob | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0895-POST | BATCH-090 | P0 | `/api/super-admin/observability/system-check` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0896-GET | BATCH-090 | P0 | `/api/super-admin/observability/traffic` | GET | super-admin | None | monitoringRequest | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0897-GET | BATCH-090 | P0 | `/api/super-admin/observability/workers` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0897-POST | BATCH-090 | P0 | `/api/super-admin/observability/workers` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0898-GET | BATCH-090 | P0 | `/api/super-admin/payments` | GET | super-admin | verifyAuth |  | NO_RATE_LIMIT | PASS |
| API-0899-GET | BATCH-090 | P0 | `/api/super-admin/payments/operations` | GET | super-admin | None | aICreditTransaction, payment, riderPayout, storeSettlementBalance | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0900-GET | BATCH-090 | P0 | `/api/super-admin/riders` | GET | super-admin | None | riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0901-POST | BATCH-091 | P0 | `/api/super-admin/riders/[id]/review` | POST | super-admin | None | riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0902-GET | BATCH-091 | P0 | `/api/super-admin/social/config` | GET | super-admin | None | aIAuditLog, platformSocialAppConfig | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0902-POST | BATCH-091 | P0 | `/api/super-admin/social/config` | POST | super-admin | None | aIAuditLog, platformSocialAppConfig | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0903-GET | BATCH-091 | P0 | `/api/super-admin/stores/showcase` | GET | super-admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0903-POST | BATCH-091 | P0 | `/api/super-admin/stores/showcase` | POST | super-admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0904-GET | BATCH-091 | P0 | `/api/super-admin/transactions` | GET | super-admin | verifyAuth | company, payment | NO_RATE_LIMIT | PASS |
| API-0905-GET | BATCH-091 | P0 | `/api/super-admin/withdrawals` | GET | super-admin | verifyAuth | withdrawalRequest | NO_RATE_LIMIT | PASS |
| API-0906-POST | BATCH-091 | P0 | `/api/super-admin/withdrawals/[id]/approve` | POST | super-admin | verifyAuth |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0907-POST | BATCH-091 | P0 | `/api/super-admin/withdrawals/[id]/execute` | POST | super-admin | verifyAuth |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0908-POST | BATCH-091 | P0 | `/api/super-admin/withdrawals/[id]/reject` | POST | super-admin | verifyAuth |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0909-POST | BATCH-091 | P0 | `/api/webhooks/ghuba` | POST | webhook | apiKey, webhookSignature | customerOrder | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0910-POST | BATCH-091 | P0 | `/api/webhooks/mpesa` | POST | webhook | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0911-POST | BATCH-092 | P0 | `/api/webhooks/mpesav1` | POST | webhook | webhookSignature | customerOrder | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0912-POST | BATCH-092 | P0 | `/api/webhooks/paypal` | POST | webhook | None | customerOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0913-POST | BATCH-092 | P0 | `/api/webhooks/paystack` | POST | webhook | webhookSignature | aICreditTransaction, company, customerOrder, subscriptionCompany… | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0914-POST | BATCH-092 | P0 | `/api/webhooks/paystack/order` | POST | webhook | webhookSignature | customerOrder, payment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0915-GET | BATCH-092 | P0 | `/api/webhooks/sms` | GET | webhook | None | lead, outreachCampaign, outreachMessageLog | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0915-POST | BATCH-092 | P0 | `/api/webhooks/sms` | POST | webhook | None | lead, outreachCampaign, outreachMessageLog | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0916-POST | BATCH-092 | P0 | `/api/webhooks/stripe` | POST | webhook | webhookSignature | customerOrder | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0917-GET | BATCH-092 | P0 | `/api/webhooks/whatsapp` | GET | webhook | None | outreachCampaign, outreachMessageLog | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0917-POST | BATCH-092 | P0 | `/api/webhooks/whatsapp` | POST | webhook | None | outreachCampaign, outreachMessageLog | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0918-GET | BATCH-093 | P1 | `/api/clients/agent-data` | GET | authenticated | verifyAuth, withApiHandler(auth) | salesAgent | WILDCARD_CORS | PASS |
| API-0919-GET | BATCH-093 | P1 | `/api/clients/client-data` | GET | authenticated | verifyAuth, withApiHandler(auth) | client | WILDCARD_CORS | PASS |
| API-0920-GET | BATCH-093 | P1 | `/api/clients/communication-data` | GET | authenticated | verifyAuth, withApiHandler(auth) | communication | WILDCARD_CORS | PASS |
| API-0921-GET | BATCH-093 | P1 | `/api/clients/customer-inventory` | GET | authenticated | verifyAuth, withApiHandler(auth) | agentInventory, product | WILDCARD_CORS | PASS |
| API-0922-POST | BATCH-093 | P1 | `/api/clients/customer-request-product` | POST | authenticated | verifyAuth, withApiHandler(auth) | request | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0923-GET | BATCH-093 | P1 | `/api/clients/customer-requests` | GET | authenticated | verifyAuth, withApiHandler(auth) | request | WILDCARD_CORS | PASS |
| API-0924-POST | BATCH-093 | P1 | `/api/clients/get-all-products` | POST | authenticated | verifyAuth, withApiHandler(auth) | agentInventory, clientInventory, commission | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0925-GET | BATCH-093 | P1 | `/api/clients/inventory` | GET | authenticated | verifyAuth, withApiHandler(auth) | clientInventory | WILDCARD_CORS | PASS |
| API-0926-GET | BATCH-093 | P1 | `/api/clients/my-market-place` | GET | authenticated | verifyAuth, withApiHandler(auth) | marketplaceListings | WILDCARD_CORS | PASS |
| API-0927-GET | BATCH-093 | P1 | `/api/clients/orders` | GET | authenticated | verifyAuth, withApiHandler(auth) | orderItem | WILDCARD_CORS | PASS |
| API-0928-POST | BATCH-093 | P1 | `/api/clients/post-market-list` | POST | authenticated | verifyAuth, withApiHandler(auth) | marketplaceListings | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0929-GET | BATCH-093 | P1 | `/api/clients/product-requests` | GET | authenticated | verifyAuth, withApiHandler(auth) | request | WILDCARD_CORS | PASS |
| API-0930-POST | BATCH-093 | P1 | `/api/clients/request-product` | POST | authenticated | verifyAuth, withApiHandler(auth) | request | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0931-GET | BATCH-093 | P1 | `/api/clients/revenue-report` | GET | authenticated | verifyAuth, withApiHandler(auth) | commission, customerOrder, target | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0932-POST | BATCH-093 | P1 | `/api/custom-domain` | POST | authenticated | withApiHandler(auth) | company | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0932-GET | BATCH-093 | P1 | `/api/custom-domain` | GET | authenticated | withApiHandler(auth) | company | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0932-DELETE | BATCH-093 | P1 | `/api/custom-domain` | DELETE | authenticated | withApiHandler(auth) | company | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-0933-GET | BATCH-094 | P1 | `/api/custom-domain/status` | GET | authenticated | withApiHandler(auth) | company | WILDCARD_CORS | PASS |
| API-0934-GET | BATCH-094 | P1 | `/api/doctor/profile` | GET | authenticated | withApiHandler(auth) | doctor, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0934-PUT | BATCH-094 | P1 | `/api/doctor/profile` | PUT | authenticated | withApiHandler(auth) | doctor, user | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0935-GET | BATCH-094 | P1 | `/api/doctor/profile/appointments` | GET | authenticated | withApiHandler(auth) | appointment | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0936-PUT | BATCH-094 | P1 | `/api/doctor/profile/appointments/[id]` | PUT | authenticated | withApiHandler(auth) | appointment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0937-GET | BATCH-094 | P1 | `/api/doctor/profile/diagnoses` | GET | authenticated | withApiHandler(auth) | diagnosis, patient | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0937-POST | BATCH-094 | P1 | `/api/doctor/profile/diagnoses` | POST | authenticated | withApiHandler(auth) | diagnosis, patient | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0938-GET | BATCH-094 | P1 | `/api/doctor/profile/patients` | GET | authenticated | withApiHandler(auth) | appointment | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0939-GET | BATCH-094 | P1 | `/api/doctor/profile/prescriptions` | GET | authenticated | withApiHandler(auth) | patient, prescription | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0939-POST | BATCH-094 | P1 | `/api/doctor/profile/prescriptions` | POST | authenticated | withApiHandler(auth) | patient, prescription | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0940-PUT | BATCH-094 | P1 | `/api/doctor/profile/prescriptions/[id]` | PUT | authenticated | withApiHandler(auth) | prescription | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0941-GET | BATCH-094 | P1 | `/api/doctor/profile/products-used` | GET | authenticated | withApiHandler(auth) | orderItem | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0942-PUT | BATCH-094 | P1 | `/api/doctor/profile/products-used/[id]` | PUT | authenticated | verifyAuth, withApiHandler(auth) | appointment | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0943-GET | BATCH-094 | P1 | `/api/driver` | GET | unclassified_or_public | None | plan | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-0944-GET | BATCH-094 | P1 | `/api/driver/deliveries` | GET | unclassified_or_public | None | delivery, transportDriver, transportVehicle | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0945-POST | BATCH-094 | P1 | `/api/driver/deliveries/[deliveryId]` | POST | unclassified_or_public | None | delivery | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0946-PATCH | BATCH-094 | P1 | `/api/driver/shift/[shiftId]` | PATCH | unclassified_or_public | None | transportShift, transportVehicle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0947-GET | BATCH-094 | P1 | `/api/get-user` | GET | authenticated | withApiHandler(auth) | user | WILDCARD_CORS | PASS |
| API-0948-DELETE | BATCH-095 | P1 | `/api/get-user/[id]` | DELETE | authenticated | verifyAuth, withApiHandler(auth) | booking, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0948-PUT | BATCH-095 | P1 | `/api/get-user/[id]` | PUT | authenticated | verifyAuth, withApiHandler(auth) | booking, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0949-DELETE | BATCH-095 | P1 | `/api/ghuba/comments/[id]` | DELETE | authenticated | getServerSession | marketplaceListingComment | NO_RATE_LIMIT | PASS |
| API-0950-POST | BATCH-095 | P1 | `/api/ghuba/comments/[id]/report` | POST | authenticated | getServerSession | marketplaceListingComment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0951-GET | BATCH-095 | P1 | `/api/ghuba/feed` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0952-POST | BATCH-095 | P1 | `/api/ghuba/feed/analytics` | POST | authenticated | getServerSession | userActivity | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0953-GET | BATCH-095 | P1 | `/api/ghuba/listings/[id]/comments` | GET | authenticated | getServerSession | marketplaceListingComment, marketplaceListings | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0953-POST | BATCH-095 | P1 | `/api/ghuba/listings/[id]/comments` | POST | authenticated | getServerSession | marketplaceListingComment, marketplaceListings | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0954-POST | BATCH-095 | P1 | `/api/ghuba/listings/[id]/like` | POST | authenticated | getServerSession | marketplaceListingLike, marketplaceListings | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0954-DELETE | BATCH-095 | P1 | `/api/ghuba/listings/[id]/like` | DELETE | authenticated | getServerSession | marketplaceListingLike, marketplaceListings | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0955-POST | BATCH-095 | P1 | `/api/ghuba/listings/[id]/save` | POST | authenticated | getServerSession | marketplaceListings, wishlist, wishlistItem | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0955-DELETE | BATCH-095 | P1 | `/api/ghuba/listings/[id]/save` | DELETE | authenticated | getServerSession | marketplaceListings, wishlist, wishlistItem | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0956-GET | BATCH-095 | P1 | `/api/ghuba/listings/similar` | GET | unclassified_or_public | None | marketplaceListings | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0957-GET | BATCH-095 | P1 | `/api/ghuba/orders/coordination` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0957-POST | BATCH-095 | P1 | `/api/ghuba/orders/coordination` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0958-GET | BATCH-095 | P1 | `/api/ghuba/orders/messages` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0958-POST | BATCH-095 | P1 | `/api/ghuba/orders/messages` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0959-GET | BATCH-095 | P1 | `/api/ghuba/orders/track` | GET | unclassified_or_public | None | customerOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0959-POST | BATCH-095 | P1 | `/api/ghuba/orders/track` | POST | unclassified_or_public | None | customerOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0960-GET | BATCH-095 | P1 | `/api/ghuba/recommendations` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-0961-GET | BATCH-095 | P1 | `/api/ghuba/search` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-0961-OPTIONS | BATCH-095 | P1 | `/api/ghuba/search` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-0962-GET | BATCH-095 | P1 | `/api/ghuba/seller/capacity/packages` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0963-POST | BATCH-096 | P1 | `/api/ghuba/seller/capacity/purchase` | POST | authenticated | verifyAuth | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0964-GET | BATCH-096 | P1 | `/api/ghuba/seller/capacity/verify` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0965-GET | BATCH-096 | P1 | `/api/ghuba/seller/categories` | GET | unclassified_or_public | None | companyCategory, productCategory | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0966-GET | BATCH-096 | P1 | `/api/ghuba/seller/listings` | GET | authenticated | verifyAuth | company, marketplaceListings, product, productCategory | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0966-POST | BATCH-096 | P1 | `/api/ghuba/seller/listings` | POST | authenticated | verifyAuth | company, marketplaceListings, product, productCategory | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0967-PATCH | BATCH-096 | P1 | `/api/ghuba/seller/listings/[id]` | PATCH | authenticated | verifyAuth | marketplaceListings, product | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0967-DELETE | BATCH-096 | P1 | `/api/ghuba/seller/listings/[id]` | DELETE | authenticated | verifyAuth | marketplaceListings, product | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0968-POST | BATCH-096 | P1 | `/api/ghuba/seller/onboard` | POST | authenticated | verifyAuth | company, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0969-GET | BATCH-096 | P1 | `/api/ghuba/seller/status` | GET | authenticated | verifyAuth | company | NO_RATE_LIMIT | PASS |
| API-0970-GET | BATCH-096 | P1 | `/api/listings/[id]/similar` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0971-POST | BATCH-096 | P1 | `/api/logistics/book` | POST | unclassified_or_public | None | company, consumer, customerOrder, delivery… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0972-POST | BATCH-096 | P1 | `/api/logistics/pay` | POST | unclassified_or_public | None | customerOrder, delivery | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0973-GET | BATCH-096 | P1 | `/api/logistics/pay/verify` | GET | unclassified_or_public | None | customerOrder, delivery, invoice | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0974-POST | BATCH-096 | P1 | `/api/logistics/quote` | POST | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0975-GET | BATCH-096 | P1 | `/api/logistics/track/[trackingNumber]` | GET | unclassified_or_public | None | company, delivery | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-0976-GET | BATCH-096 | P1 | `/api/me/wishlist` | GET | authenticated | getServerSession | wishlist, wishlistItem | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0976-POST | BATCH-096 | P1 | `/api/me/wishlist` | POST | authenticated | getServerSession | wishlist, wishlistItem | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0976-DELETE | BATCH-096 | P1 | `/api/me/wishlist` | DELETE | authenticated | getServerSession | wishlist, wishlistItem | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0977-POST | BATCH-096 | P1 | `/api/media/ai` | POST | unclassified_or_public | None | mediaAsset | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0978-GET | BATCH-097 | P1 | `/api/media/assets` | GET | authenticated | verifyAuth |  | NO_RATE_LIMIT | PASS |
| API-0978-DELETE | BATCH-097 | P1 | `/api/media/assets` | DELETE | authenticated | verifyAuth |  | NO_RATE_LIMIT | PASS |
| API-0979-POST | BATCH-097 | P1 | `/api/media/multipart` | POST | authenticated | verifyAuth |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0980-GET | BATCH-097 | P1 | `/api/media/preview/[filename]` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | PASS |
| API-0981-POST | BATCH-097 | P1 | `/api/media/process` | POST | authenticated | verifyAuth |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0982-POST | BATCH-097 | P1 | `/api/media/upload-session` | POST | authenticated | verifyAuth |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0982-GET | BATCH-097 | P1 | `/api/media/upload-session` | GET | authenticated | verifyAuth |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0983-POST | BATCH-097 | P1 | `/api/media/verify-upload` | POST | authenticated | verifyAuth |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0984-GET | BATCH-097 | P1 | `/api/parent/assignment-details` | GET | authenticated | withApiHandler(auth) | courseAssignment, parent, student | WILDCARD_CORS | PASS |
| API-0985-GET | BATCH-097 | P1 | `/api/parent/children` | GET | authenticated | withApiHandler(auth) | parent | WILDCARD_CORS | PASS |
| API-0986-POST | BATCH-097 | P1 | `/api/parent/contact-teacher` | POST | authenticated | withApiHandler(auth) | notification | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0987-GET | BATCH-097 | P1 | `/api/parent/student-attendance` | GET | authenticated | withApiHandler(auth) | attendanceRecord, parent, student | WILDCARD_CORS | PASS |
| API-0988-GET | BATCH-097 | P1 | `/api/parent/student-classes` | GET | authenticated | withApiHandler(auth) | course, parent, student | WILDCARD_CORS | PASS |
| API-0989-GET | BATCH-097 | P1 | `/api/patient/appointments` | GET | authenticated | withApiHandler(auth) | appointment | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0990-PUT | BATCH-097 | P1 | `/api/patient/appointments/[id]` | PUT | authenticated | withApiHandler(auth) | appointment, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0991-GET | BATCH-097 | P1 | `/api/patient/invoices` | GET | authenticated | withApiHandler(auth) | patientInvoices | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0992-GET | BATCH-097 | P1 | `/api/patient/lab-results` | GET | authenticated | withApiHandler(auth) | labOrder | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0993-GET | BATCH-098 | P1 | `/api/patient/prescriptions` | GET | authenticated | withApiHandler(auth) | prescription | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-0994-GET | BATCH-098 | P1 | `/api/patient/profile` | GET | authenticated | withApiHandler(auth) | user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0994-PUT | BATCH-098 | P1 | `/api/patient/profile` | PUT | authenticated | withApiHandler(auth) | user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0995-PUT | BATCH-098 | P1 | `/api/post-update-user` | PUT | authenticated | withApiHandler(auth) | user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-0996-GET | BATCH-098 | P1 | `/api/properties/[id]/availability` | GET | unclassified_or_public | None | booking, marketplaceListings | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0997-POST | BATCH-098 | P1 | `/api/properties/[id]/book` | POST | authenticated | getServerSession | booking, client, consumer, marketplaceListings… | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-0998-POST | BATCH-098 | P1 | `/api/rider/availability` | POST | unclassified_or_public | None | riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-0999-POST | BATCH-098 | P1 | `/api/rider/deliveries/[id]/accept` | POST | unclassified_or_public | None | riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1000-POST | BATCH-098 | P1 | `/api/rider/deliveries/[id]/bid` | POST | unclassified_or_public | None | deliveryRequest, riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1001-POST | BATCH-098 | P1 | `/api/rider/deliveries/[id]/step` | POST | unclassified_or_public | None | deliveryRequest, riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1002-GET | BATCH-098 | P1 | `/api/rider/deliveries/active` | GET | unclassified_or_public | None | deliveryRequest, riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1003-GET | BATCH-098 | P1 | `/api/rider/deliveries/available` | GET | unclassified_or_public | None | deliveryRequest, riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1004-GET | BATCH-098 | P1 | `/api/rider/earnings` | GET | unclassified_or_public | None | riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1005-POST | BATCH-098 | P1 | `/api/rider/location` | POST | unclassified_or_public | None | deliveryRequest, deliveryTracking, riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1006-GET | BATCH-098 | P1 | `/api/rider/onboarding` | GET | unclassified_or_public | None | riderProfile, riderVehicle, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP | PASS |
| API-1006-POST | BATCH-098 | P1 | `/api/rider/onboarding` | POST | unclassified_or_public | None | riderProfile, riderVehicle, user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP | PASS |
| API-1007-GET | BATCH-098 | P1 | `/api/rider/payouts` | GET | unclassified_or_public | None | riderPayout, riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1007-POST | BATCH-098 | P1 | `/api/rider/payouts` | POST | unclassified_or_public | None | riderPayout, riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1008-GET | BATCH-099 | P1 | `/api/rider/profile` | GET | unclassified_or_public | None | riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1008-PATCH | BATCH-099 | P1 | `/api/rider/profile` | PATCH | unclassified_or_public | None | riderProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1009-POST | BATCH-099 | P1 | `/api/school/[slug]/parent-ai` | POST | unclassified_or_public | None | announcement, attendanceRecord, grade, student… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1010-GET | BATCH-099 | P1 | `/api/school/[slug]/parent-portal` | GET | authenticated | getServerSession | company, parent, schoolFeePaymentLink, student | NO_RATE_LIMIT | PASS |
| API-1011-GET | BATCH-099 | P1 | `/api/school/[slug]/student-ai` | GET | unclassified_or_public | None | student | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1011-POST | BATCH-099 | P1 | `/api/school/[slug]/student-ai` | POST | unclassified_or_public | None | student | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1012-GET | BATCH-099 | P1 | `/api/school/[slug]/student-portal` | GET | authenticated | getServerSession | attendanceRecord, company, courseEnrollment, grade… | NO_RATE_LIMIT | PASS |
| API-1013-GET | BATCH-099 | P1 | `/api/school/ai/command` | GET | unclassified_or_public | None | aIAgentApproval, aIAgentTask, academicLevel, activity… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1013-POST | BATCH-099 | P1 | `/api/school/ai/command` | POST | unclassified_or_public | None | aIAgentApproval, aIAgentTask, academicLevel, activity… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1014-POST | BATCH-099 | P1 | `/api/school/assignments/submit` | POST | authenticated | verifyAuth | assignmentSubmission, student | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1015-GET | BATCH-099 | P1 | `/api/school/lesson-plans` | GET | unclassified_or_public | None | aIAgentTask | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1015-POST | BATCH-099 | P1 | `/api/school/lesson-plans` | POST | unclassified_or_public | None | aIAgentTask | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1016-GET | BATCH-099 | P1 | `/api/school/parent-messages` | GET | unclassified_or_public | None | aIAgentTask | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1016-POST | BATCH-099 | P1 | `/api/school/parent-messages` | POST | unclassified_or_public | None | aIAgentTask | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1017-GET | BATCH-099 | P1 | `/api/school/reports/bulk-zip` | GET | authenticated | getServerSession | classroom, term | NO_RATE_LIMIT | PASS |
| API-1018-GET | BATCH-099 | P1 | `/api/school/timetable` | GET | authenticated | verifyAuth | classSchedule, classroom | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1019-GET | BATCH-099 | P1 | `/api/school/welfare` | GET | unclassified_or_public | None | aIAgentTask | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1019-POST | BATCH-099 | P1 | `/api/school/welfare` | POST | unclassified_or_public | None | aIAgentTask | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1020-GET | BATCH-099 | P1 | `/api/services/availability` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, WILDCARD_CORS | PASS |
| API-1021-GET | BATCH-099 | P1 | `/api/services/bookings` | GET | unclassified_or_public | None | serviceBooking | NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1021-POST | BATCH-099 | P1 | `/api/services/bookings` | POST | unclassified_or_public | None | serviceBooking | NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1021-PATCH | BATCH-099 | P1 | `/api/services/bookings` | PATCH | unclassified_or_public | None | serviceBooking | NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1022-GET | BATCH-099 | P1 | `/api/services/bookings/public` | GET | unclassified_or_public | None | company, quotation, serviceBooking, serviceJobCard | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1022-PATCH | BATCH-099 | P1 | `/api/services/bookings/public` | PATCH | unclassified_or_public | None | company, quotation, serviceBooking, serviceJobCard | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1023-GET | BATCH-100 | P1 | `/api/services/jobcards` | GET | authenticated | withApiHandler(auth) | consumer, customerOrder, inventoryLog, marketplaceListings… | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1023-POST | BATCH-100 | P1 | `/api/services/jobcards` | POST | authenticated | withApiHandler(auth) | consumer, customerOrder, inventoryLog, marketplaceListings… | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1023-PATCH | BATCH-100 | P1 | `/api/services/jobcards` | PATCH | authenticated | withApiHandler(auth) | consumer, customerOrder, inventoryLog, marketplaceListings… | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1024-GET | BATCH-100 | P1 | `/api/services/policies` | GET | authenticated | withApiHandler(auth) | company | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1024-PATCH | BATCH-100 | P1 | `/api/services/policies` | PATCH | authenticated | withApiHandler(auth) | company | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1025-GET | BATCH-100 | P1 | `/api/services/queue` | GET | authenticated | withApiHandler(auth) | whatsAppAccount | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1025-POST | BATCH-100 | P1 | `/api/services/queue` | POST | authenticated | withApiHandler(auth) | whatsAppAccount | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1025-PATCH | BATCH-100 | P1 | `/api/services/queue` | PATCH | authenticated | withApiHandler(auth) | whatsAppAccount | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1026-GET | BATCH-100 | P1 | `/api/services/queue/public` | GET | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1027-GET | BATCH-100 | P1 | `/api/services/recurring` | GET | authenticated | withApiHandler(auth) | serviceBooking | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1027-POST | BATCH-100 | P1 | `/api/services/recurring` | POST | authenticated | withApiHandler(auth) | serviceBooking | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1027-PATCH | BATCH-100 | P1 | `/api/services/recurring` | PATCH | authenticated | withApiHandler(auth) | serviceBooking | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1028-GET | BATCH-100 | P1 | `/api/services/resources` | GET | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1028-POST | BATCH-100 | P1 | `/api/services/resources` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1029-GET | BATCH-100 | P1 | `/api/services/schedules` | GET | authenticated | withApiHandler(auth) | staffProfile, staffSchedule | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1029-POST | BATCH-100 | P1 | `/api/services/schedules` | POST | authenticated | withApiHandler(auth) | staffProfile, staffSchedule | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1030-GET | BATCH-100 | P1 | `/api/stock-transfer` | GET | unclassified_or_public | None | agentInventory, company, inventoryItem, inventoryLog… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1030-POST | BATCH-100 | P1 | `/api/stock-transfer` | POST | unclassified_or_public | None | agentInventory, company, inventoryItem, inventoryLog… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1030-PATCH | BATCH-100 | P1 | `/api/stock-transfer` | PATCH | unclassified_or_public | None | agentInventory, company, inventoryItem, inventoryLog… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1031-GET | BATCH-100 | P1 | `/api/student/assignments` | GET | authenticated | withApiHandler(auth) | assignmentSubmission, course, courseAssignment, student | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1031-POST | BATCH-100 | P1 | `/api/student/assignments` | POST | authenticated | withApiHandler(auth) | assignmentSubmission, course, courseAssignment, student | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1032-GET | BATCH-100 | P1 | `/api/student/classes` | GET | authenticated | withApiHandler(auth) | course, student | WILDCARD_CORS | PASS |
| API-1033-GET | BATCH-100 | P1 | `/api/student/courses` | GET | authenticated | withApiHandler(auth) | course, courseAcademicLevel, student | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1033-POST | BATCH-100 | P1 | `/api/student/courses` | POST | authenticated | withApiHandler(auth) | course, courseAcademicLevel, student | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1034-GET | BATCH-100 | P1 | `/api/student/courses/[id]` | GET | authenticated | withApiHandler(auth) | course, courseAcademicLevel, courseMaterial | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1034-PUT | BATCH-100 | P1 | `/api/student/courses/[id]` | PUT | authenticated | withApiHandler(auth) | course, courseAcademicLevel, courseMaterial | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1034-DELETE | BATCH-100 | P1 | `/api/student/courses/[id]` | DELETE | authenticated | withApiHandler(auth) | course, courseAcademicLevel, courseMaterial | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1035-GET | BATCH-100 | P1 | `/api/student/grades` | GET | authenticated | withApiHandler(auth) | assignmentSubmission, courseEducatorAssignment, courseEnrollment, grade… | WILDCARD_CORS | PASS |
| API-1036-GET | BATCH-100 | P1 | `/api/student/schedule` | GET | authenticated | withApiHandler(auth) | classSchedule, eventRegistration, student | WILDCARD_CORS | PASS |
| API-1037-POST | BATCH-100 | P1 | `/api/student/submit-assignment` | POST | authenticated | withApiHandler(auth) | assignmentSubmission, courseAssignment, student | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1038-GET | BATCH-101 | P1 | `/api/teacher/academic-levels` | GET | authenticated | withApiHandler(auth) | educator, educatorAcademicLevelAssignment, student, studentAcademicLevel | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1039-GET | BATCH-101 | P1 | `/api/teacher/academic-levels/[academicLevelId]/attendance` | GET | authenticated | withApiHandler(auth) | academicLevel, attendanceRecord, educator, educatorAcademicLevelAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1039-POST | BATCH-101 | P1 | `/api/teacher/academic-levels/[academicLevelId]/attendance` | POST | authenticated | withApiHandler(auth) | academicLevel, attendanceRecord, educator, educatorAcademicLevelAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1040-GET | BATCH-101 | P1 | `/api/teacher/academic-levels/[academicLevelId]/courses` | GET | authenticated | withApiHandler(auth) | course, educator | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1041-GET | BATCH-101 | P1 | `/api/teacher/academic-levels/[academicLevelId]/exams` | GET | authenticated | withApiHandler(auth) | educator, exam | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1042-GET | BATCH-101 | P1 | `/api/teacher/academic-levels/[academicLevelId]/grades` | GET | authenticated | withApiHandler(auth) | educator, grade | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1043-GET | BATCH-101 | P1 | `/api/teacher/academic-levels/[academicLevelId]/students` | GET | authenticated | withApiHandler(auth) | educator, student, studentAcademicLevel | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1044-GET | BATCH-101 | P1 | `/api/teacher/class-departments` | GET | authenticated | withApiHandler(auth) | department, educator | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1045-GET | BATCH-101 | P1 | `/api/teacher/class-educators` | GET | authenticated | withApiHandler(auth) | educator | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1046-GET | BATCH-101 | P1 | `/api/teacher/class-events` | GET | authenticated | withApiHandler(auth) | educator, event | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1046-POST | BATCH-101 | P1 | `/api/teacher/class-events` | POST | authenticated | withApiHandler(auth) | educator, event | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1047-GET | BATCH-101 | P1 | `/api/teacher/class-events/[id]` | GET | authenticated | withApiHandler(auth) | event | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1047-PATCH | BATCH-101 | P1 | `/api/teacher/class-events/[id]` | PATCH | authenticated | withApiHandler(auth) | event | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1047-DELETE | BATCH-101 | P1 | `/api/teacher/class-events/[id]` | DELETE | authenticated | withApiHandler(auth) | event | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1048-GET | BATCH-101 | P1 | `/api/teacher/class-parents` | GET | authenticated | withApiHandler(auth) | educator, parent | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1049-GET | BATCH-101 | P1 | `/api/teacher/class-subjects` | GET | authenticated | withApiHandler(auth) | course, educator | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1050-GET | BATCH-101 | P1 | `/api/teacher/courses` | GET | authenticated | verifyAuth, withApiHandler(auth) | course, educator | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1051-GET | BATCH-101 | P1 | `/api/teacher/courses-for-reports` | GET | authenticated | verifyAuth, withApiHandler(auth) | course, educator | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1052-GET | BATCH-101 | P1 | `/api/teacher/courses/[courseId]` | GET | authenticated | verifyAuth, withApiHandler(auth) | course, educator | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1053-GET | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/assignments` | GET | authenticated | withApiHandler(auth) | course, courseAssignment, educator | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1053-POST | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/assignments` | POST | authenticated | withApiHandler(auth) | course, courseAssignment, educator | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1053-DELETE | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/assignments` | DELETE | authenticated | withApiHandler(auth) | course, courseAssignment, educator | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1054-GET | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/attendance-data` | GET | authenticated | withApiHandler(auth) | attendanceRecord, classSchedule, course, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1054-POST | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/attendance-data` | POST | authenticated | withApiHandler(auth) | attendanceRecord, classSchedule, course, courseEducatorAssignment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1055-GET | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/enrolled-students` | GET | authenticated | verifyAuth, withApiHandler(auth) | attendanceRecord, classSchedule, courseEnrollment, educator… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1055-POST | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/enrolled-students` | POST | authenticated | verifyAuth, withApiHandler(auth) | attendanceRecord, classSchedule, courseEnrollment, educator… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1056-GET | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/events` | GET | authenticated | verifyAuth, withApiHandler(auth) | course, event | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1056-POST | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/events` | POST | authenticated | verifyAuth, withApiHandler(auth) | course, event | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1057-DELETE | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/events/[eventId]` | DELETE | authenticated | verifyAuth, withApiHandler(auth) | event | WILDCARD_CORS | PASS |
| API-1058-GET | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/exams` | GET | authenticated | withApiHandler(auth) | course, educator, exam | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1058-POST | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/exams` | POST | authenticated | withApiHandler(auth) | course, educator, exam | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1058-DELETE | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/exams` | DELETE | authenticated | withApiHandler(auth) | course, educator, exam | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1059-GET | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/grades-data` | GET | authenticated | verifyAuth, withApiHandler(auth) | course, courseAssignment, courseEducatorAssignment, courseEnrollment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1060-GET | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/reports` | GET | authenticated | verifyAuth, withApiHandler(auth) | assignmentSubmission, attendanceRecord, classSchedule, course… | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1061-GET | BATCH-102 | P1 | `/api/teacher/courses/[courseId]/schedule` | GET | authenticated | verifyAuth, withApiHandler(auth) | classSchedule, course, event | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1062-GET | BATCH-102 | P1 | `/api/teacher/schedule` | GET | authenticated | verifyAuth, withApiHandler(auth) | classSchedule, educator, event | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1063-GET | BATCH-102 | P1 | `/api/teacher/teacher-assigned-subjects` | GET | authenticated | verifyAuth, withApiHandler(auth) | course, educator | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1064-POST | BATCH-102 | P1 | `/api/upload-url` | POST | authenticated | verifyAuth |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1064-GET | BATCH-102 | P1 | `/api/upload-url` | GET | authenticated | verifyAuth |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1065-DELETE | BATCH-102 | P1 | `/api/user/deleteAdminDEl` | DELETE | authenticated | getServerSession | account, client, consumer, educator… | NO_RATE_LIMIT, NO_TRY_CATCH | PASS |
| API-1066-PUT | BATCH-102 | P1 | `/api/user/password` | PUT | authenticated | getServerSession | user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-1067-GET | BATCH-102 | P1 | `/api/user/profile` | GET | authenticated | getServerSession | user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-1067-PUT | BATCH-102 | P1 | `/api/user/profile` | PUT | authenticated | getServerSession | user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-1068-GET | BATCH-103 | P1 | `/api/user/recently-viewed` | GET | unclassified_or_public | None | userActivity | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1068-POST | BATCH-103 | P1 | `/api/user/recently-viewed` | POST | unclassified_or_public | None | userActivity | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1068-DELETE | BATCH-103 | P1 | `/api/user/recently-viewed` | DELETE | unclassified_or_public | None | userActivity | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1069-POST | BATCH-103 | P1 | `/api/user/restore` | POST | unclassified_or_public | None | user | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-1070-PUT | BATCH-103 | P1 | `/api/user/soft-delete` | PUT | authenticated | getServerSession | user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-1071-GET | BATCH-104 | P2 | `/api/ads/campaigns` | GET | unclassified_or_public | None | adCampaign | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1071-POST | BATCH-104 | P2 | `/api/ads/campaigns` | POST | unclassified_or_public | None | adCampaign | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1072-GET | BATCH-104 | P2 | `/api/ads/serve` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1072-POST | BATCH-104 | P2 | `/api/ads/serve` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1073-POST | BATCH-104 | P2 | `/api/ads/track` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1074-GET | BATCH-104 | P2 | `/api/ads/wallet` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1074-POST | BATCH-104 | P2 | `/api/ads/wallet` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1075-GET | BATCH-104 | P2 | `/api/ai/admin/tasks` | GET | unclassified_or_public | None | aIAgentTask | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1075-POST | BATCH-104 | P2 | `/api/ai/admin/tasks` | POST | unclassified_or_public | None | aIAgentTask | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1076-GET | BATCH-104 | P2 | `/api/ai/admin/tasks/[id]` | GET | unclassified_or_public | None | aIAgentExecution, aIAgentTask | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1076-POST | BATCH-104 | P2 | `/api/ai/admin/tasks/[id]` | POST | unclassified_or_public | None | aIAgentExecution, aIAgentTask | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1077-POST | BATCH-104 | P2 | `/api/ai/admin/tasks/reconcile` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1077-GET | BATCH-104 | P2 | `/api/ai/admin/tasks/reconcile` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1078-POST | BATCH-104 | P2 | `/api/ai/agent` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1079-GET | BATCH-104 | P2 | `/api/ai/brand-memory` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1079-POST | BATCH-104 | P2 | `/api/ai/brand-memory` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1080-GET | BATCH-104 | P2 | `/api/ai/credits` | GET | unclassified_or_public | None | aICreditTransaction, aIPackage, aIUsage | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1080-POST | BATCH-104 | P2 | `/api/ai/credits` | POST | unclassified_or_public | None | aICreditTransaction, aIPackage, aIUsage | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1081-GET | BATCH-104 | P2 | `/api/ai/credits/transactions` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1082-POST | BATCH-104 | P2 | `/api/ai/generate` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1083-GET | BATCH-104 | P2 | `/api/ai/generations` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1084-GET | BATCH-104 | P2 | `/api/ai/generations/[id]` | GET | unclassified_or_public | None | aIGenerationJob | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1084-POST | BATCH-104 | P2 | `/api/ai/generations/[id]` | POST | unclassified_or_public | None | aIGenerationJob | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1085-POST | BATCH-104 | P2 | `/api/ai/image` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1086-POST | BATCH-105 | P2 | `/api/ai/live/token` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1087-POST | BATCH-105 | P2 | `/api/ai/marketplace` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1088-POST | BATCH-105 | P2 | `/api/ai/marketplace/apply` | POST | unclassified_or_public | None | aIAction, marketplaceListings, product | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1089-POST | BATCH-105 | P2 | `/api/ai/mascot/actions` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1090-GET | BATCH-105 | P2 | `/api/ai/mascot/approvals` | GET | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1091-POST | BATCH-105 | P2 | `/api/ai/mascot/approve` | POST | unclassified_or_public | None | aIAgentApproval | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1092-POST | BATCH-105 | P2 | `/api/ai/mascot/chat` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1093-GET | BATCH-105 | P2 | `/api/ai/mascot/context` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1094-GET | BATCH-105 | P2 | `/api/ai/mascot/conversations` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1094-POST | BATCH-105 | P2 | `/api/ai/mascot/conversations` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1095-POST | BATCH-105 | P2 | `/api/ai/mascot/documents` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1096-POST | BATCH-105 | P2 | `/api/ai/mascot/documents/execute` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1097-GET | BATCH-105 | P2 | `/api/ai/mascot/settings` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1097-PUT | BATCH-105 | P2 | `/api/ai/mascot/settings` | PUT | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1098-GET | BATCH-105 | P2 | `/api/ai/mascot/tasks` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1098-POST | BATCH-105 | P2 | `/api/ai/mascot/tasks` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1099-GET | BATCH-105 | P2 | `/api/ai/mascot/tasks/[id]` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1100-POST | BATCH-105 | P2 | `/api/ai/mascot/tasks/[id]/abort` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1101-POST | BATCH-106 | P2 | `/api/ai/mascot/tasks/[id]/approve` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1102-POST | BATCH-106 | P2 | `/api/ai/mascot/tasks/[id]/cancel` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1103-POST | BATCH-106 | P2 | `/api/ai/mascot/tasks/[id]/pause` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1104-POST | BATCH-106 | P2 | `/api/ai/mascot/tasks/[id]/reject` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1105-POST | BATCH-106 | P2 | `/api/ai/mascot/tasks/[id]/resume` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1106-POST | BATCH-106 | P2 | `/api/ai/mascot/tasks/[id]/retry` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1107-GET | BATCH-106 | P2 | `/api/ai/models` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1108-POST | BATCH-106 | P2 | `/api/ai/product` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1109-POST | BATCH-106 | P2 | `/api/ai/production/concepts` | POST | unclassified_or_public | None | product | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1110-POST | BATCH-106 | P2 | `/api/ai/production/package` | POST | unclassified_or_public | None | product | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1111-POST | BATCH-106 | P2 | `/api/ai/production/publish-product` | POST | unclassified_or_public | None | product, productCategory | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1112-POST | BATCH-106 | P2 | `/api/ai/production/qa-audit` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1113-POST | BATCH-106 | P2 | `/api/ai/store-setup` | POST | unclassified_or_public | None | aIAuditLog, productCategory | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1114-POST | BATCH-106 | P2 | `/api/ai/text` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1115-GET | BATCH-106 | P2 | `/api/ai/usage` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1116-POST | BATCH-107 | P2 | `/api/ai/video` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1117-GET | BATCH-107 | P2 | `/api/ai/workforce/agents` | GET | unclassified_or_public | None | aIAgent | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1117-PATCH | BATCH-107 | P2 | `/api/ai/workforce/agents` | PATCH | unclassified_or_public | None | aIAgent | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1118-GET | BATCH-107 | P2 | `/api/ai/workforce/approvals` | GET | unclassified_or_public | None | aIAgentApproval | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1119-POST | BATCH-107 | P2 | `/api/ai/workforce/approvals/[id]` | POST | unclassified_or_public | None | aIAgentApproval, aIAgentTask, adCampaign, growthProspect | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1120-GET | BATCH-107 | P2 | `/api/ai/workforce/cron/briefing` | GET | cron | cronSecret |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1120-POST | BATCH-107 | P2 | `/api/ai/workforce/cron/briefing` | POST | cron | cronSecret |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1121-GET | BATCH-107 | P2 | `/api/ai/workforce/escalations` | GET | unclassified_or_public | None | aIAgentEscalation | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1122-PATCH | BATCH-107 | P2 | `/api/ai/workforce/escalations/[id]` | PATCH | unclassified_or_public | None | aIAgentEscalation | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1123-GET | BATCH-107 | P2 | `/api/ai/workforce/growth/prospects` | GET | unclassified_or_public | None | growthProspect | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1123-POST | BATCH-107 | P2 | `/api/ai/workforce/growth/prospects` | POST | unclassified_or_public | None | growthProspect | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1123-PATCH | BATCH-107 | P2 | `/api/ai/workforce/growth/prospects` | PATCH | unclassified_or_public | None | growthProspect | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1124-GET | BATCH-107 | P2 | `/api/ai/workforce/marketplace/gaps` | GET | unclassified_or_public | None | marketplaceListings, marketplaceSupplyGap | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1124-POST | BATCH-107 | P2 | `/api/ai/workforce/marketplace/gaps` | POST | unclassified_or_public | None | marketplaceListings, marketplaceSupplyGap | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1125-GET | BATCH-107 | P2 | `/api/ai/workforce/metrics` | GET | unclassified_or_public | None | aIAgent, aIAgentApproval, aIAgentEscalation, aIAgentTask | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1126-POST | BATCH-107 | P2 | `/api/ai/workforce/run` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1127-POST | BATCH-107 | P2 | `/api/ai/workforce/simulate` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1128-GET | BATCH-107 | P2 | `/api/ai/workforce/tasks` | GET | unclassified_or_public | None | aIAgentTask | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1129-GET | BATCH-107 | P2 | `/api/ai/workforce/tasks/[id]` | GET | unclassified_or_public | None | aIAgentExecution | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1129-DELETE | BATCH-107 | P2 | `/api/ai/workforce/tasks/[id]` | DELETE | unclassified_or_public | None | aIAgentExecution | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1129-PATCH | BATCH-107 | P2 | `/api/ai/workforce/tasks/[id]` | PATCH | unclassified_or_public | None | aIAgentExecution | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1130-POST | BATCH-107 | P2 | `/api/analytics/events` | POST | authenticated | getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1131-GET | BATCH-108 | P2 | `/api/analytics/revenue` | GET | unclassified_or_public | None | customerOrder, orderItem | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1132-POST | BATCH-108 | P2 | `/api/attendance/clock-in` | POST | unclassified_or_public | None | staffAttendanceAuditLog, staffAttendanceRecord | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1133-GET | BATCH-108 | P2 | `/api/attendance/status` | GET | unclassified_or_public | None | staffAttendanceRecord | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1134-POST | BATCH-108 | P2 | `/api/chat` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1135-GET | BATCH-108 | P2 | `/api/content/access` | GET | authenticated | getServerSession | blog, content, contentAccess, marketplaceListings… | NO_RATE_LIMIT | PASS |
| API-1136-POST | BATCH-108 | P2 | `/api/content/checkout` | POST | authenticated | getServerSession | blog, consumer, content, contentAccess… | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1137-GET | BATCH-108 | P2 | `/api/content/stream` | GET | authenticated | getServerSession | blog, content, contentAccess, podcast… | NO_RATE_LIMIT | PASS |
| API-1138-OPTIONS | BATCH-108 | P2 | `/api/conversations/send-to-admin` | OPTIONS | authenticated | apiKey, getServerSession | consumer, conversation, message, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1138-POST | BATCH-108 | P2 | `/api/conversations/send-to-admin` | POST | authenticated | apiKey, getServerSession | consumer, conversation, message, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1139-GET | BATCH-108 | P2 | `/api/documents/[type]/[id]/pdf` | GET | authenticated | getServerSession | academicLevel, classroom, client, customerOrder… | NO_RATE_LIMIT | PASS |
| API-1140-POST | BATCH-108 | P2 | `/api/documents/ai-populate` | POST | authenticated | getServerSession | company, salesAgent, staffProfile | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1141-POST | BATCH-108 | P2 | `/api/documents/preview` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1142-GET | BATCH-108 | P2 | `/api/documents/settings` | GET | authenticated | getServerSession | company, documentTemplateSetting | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1142-POST | BATCH-108 | P2 | `/api/documents/settings` | POST | authenticated | getServerSession | company, documentTemplateSetting | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1143-POST | BATCH-108 | P2 | `/api/documents/share` | POST | authenticated | getServerSession | user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1144-GET | BATCH-108 | P2 | `/api/documents/templates` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1145-POST | BATCH-108 | P2 | `/api/events/checkout` | POST | unclassified_or_public | None | eventTicket, eventTicketAttendee, eventTicketPurchase, posSession | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1146-GET | BATCH-109 | P2 | `/api/events-attendees` | GET | unclassified_or_public | None | eventTicketAttendee | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1146-PATCH | BATCH-109 | P2 | `/api/events-attendees` | PATCH | unclassified_or_public | None | eventTicketAttendee | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1147-GET | BATCH-109 | P2 | `/api/fitness/check-in` | GET | authenticated | withApiHandler(auth) | consumer, gymCheckIn | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1147-POST | BATCH-109 | P2 | `/api/fitness/check-in` | POST | authenticated | withApiHandler(auth) | consumer, gymCheckIn | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1148-POST | BATCH-109 | P2 | `/api/fitness/entitlements/verify` | POST | authenticated | withApiHandler(auth) | consumer | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1149-GET | BATCH-109 | P2 | `/api/learning/activity/submit` | GET | authenticated | verifyAuth, withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1149-POST | BATCH-109 | P2 | `/api/learning/activity/submit` | POST | authenticated | verifyAuth, withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1150-GET | BATCH-109 | P2 | `/api/learning/collaboration` | GET | authenticated | verifyAuth, withApiHandler(auth) | aIAgentMemory, discussionPost, discussionTopic | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1150-POST | BATCH-109 | P2 | `/api/learning/collaboration` | POST | authenticated | verifyAuth, withApiHandler(auth) | aIAgentMemory, discussionPost, discussionTopic | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1151-GET | BATCH-109 | P2 | `/api/learning/impact-report` | GET | authenticated | verifyAuth, withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-1152-POST | BATCH-109 | P2 | `/api/lms/ai` | POST | authenticated | verifyAuth, withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1153-GET | BATCH-109 | P2 | `/api/lms/certificates` | GET | authenticated | verifyAuth, withApiHandler(auth) | assignmentSubmission, courseAssignment, courseCertificate, courseEnrollment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1153-POST | BATCH-109 | P2 | `/api/lms/certificates` | POST | authenticated | verifyAuth, withApiHandler(auth) | assignmentSubmission, courseAssignment, courseCertificate, courseEnrollment… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1154-GET | BATCH-109 | P2 | `/api/lms/courses/[courseId]/analytics` | GET | authenticated | verifyAuth, withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-1155-POST | BATCH-109 | P2 | `/api/lms/courses/[courseId]/review` | POST | authenticated | verifyAuth, withApiHandler(auth) | aIAgentApproval, course | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1156-GET | BATCH-109 | P2 | `/api/lms/discussions` | GET | authenticated | verifyAuth, withApiHandler(auth) | discussionPost, discussionTopic, educator | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1156-POST | BATCH-109 | P2 | `/api/lms/discussions` | POST | authenticated | verifyAuth, withApiHandler(auth) | discussionPost, discussionTopic, educator | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1157-POST | BATCH-109 | P2 | `/api/lms/enroll` | POST | authenticated | verifyAuth, withApiHandler(auth) | course, courseEnrollment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1158-POST | BATCH-109 | P2 | `/api/lms/progress` | POST | authenticated | verifyAuth, withApiHandler(auth) | courseEnrollment, lesson, userProgress | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1159-POST | BATCH-109 | P2 | `/api/lms/quizzes/submit` | POST | authenticated | verifyAuth, withApiHandler(auth) | assignmentSubmission, courseAssignment, student | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1160-GET | BATCH-109 | P2 | `/api/lms/reviews` | GET | authenticated | verifyAuth, withApiHandler(auth) | aIAgentTask, course, courseEnrollment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1160-POST | BATCH-109 | P2 | `/api/lms/reviews` | POST | authenticated | verifyAuth, withApiHandler(auth) | aIAgentTask, course, courseEnrollment | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1161-GET | BATCH-110 | P2 | `/api/lms/sessions-paths` | GET | authenticated | verifyAuth, withApiHandler(auth) | aIAgentTask | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1161-POST | BATCH-110 | P2 | `/api/lms/sessions-paths` | POST | authenticated | verifyAuth, withApiHandler(auth) | aIAgentTask | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1162-GET | BATCH-110 | P2 | `/api/loyalty` | GET | unclassified_or_public | None | consumer, loyaltyProgram, loyaltyTransaction | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1162-PUT | BATCH-110 | P2 | `/api/loyalty` | PUT | unclassified_or_public | None | consumer, loyaltyProgram, loyaltyTransaction | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1162-POST | BATCH-110 | P2 | `/api/loyalty` | POST | unclassified_or_public | None | consumer, loyaltyProgram, loyaltyTransaction | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1163-GET | BATCH-110 | P2 | `/api/loyalty/consumer` | GET | unclassified_or_public | None | consumer, loyaltyProgram, loyaltyTransaction | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1164-POST | BATCH-110 | P2 | `/api/marketing/ai-generate-email` | POST | authenticated | getServerSession | company, staffProfile, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1165-GET | BATCH-110 | P2 | `/api/marketing/connections` | GET | unclassified_or_public | None | marketingConnection | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1165-POST | BATCH-110 | P2 | `/api/marketing/connections` | POST | unclassified_or_public | None | marketingConnection | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1165-DELETE | BATCH-110 | P2 | `/api/marketing/connections` | DELETE | unclassified_or_public | None | marketingConnection | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1166-GET | BATCH-110 | P2 | `/api/marketing/overview` | GET | unclassified_or_public | None | marketingConnection | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1167-POST | BATCH-110 | P2 | `/api/marketing/sync` | POST | unclassified_or_public | None | marketingConnection | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1168-GET | BATCH-110 | P2 | `/api/member/appointments` | GET | authenticated | getServerSession | booking, consumer | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1169-GET | BATCH-110 | P2 | `/api/member/invoices` | GET | authenticated | getServerSession | customerOrder | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1170-GET | BATCH-110 | P2 | `/api/member/my-courses` | GET | authenticated | getServerSession | consumer, course, courseEnrollment, fitnessEntitlement | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1171-OPTIONS | BATCH-110 | P2 | `/api/member/my-programs` | OPTIONS | unclassified_or_public | None | customerOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1171-GET | BATCH-110 | P2 | `/api/member/my-programs` | GET | unclassified_or_public | None | customerOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1172-GET | BATCH-110 | P2 | `/api/member/profile` | GET | authenticated | getServerSession | consumer, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1172-PUT | BATCH-110 | P2 | `/api/member/profile` | PUT | authenticated | getServerSession | consumer, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1173-OPTIONS | BATCH-110 | P2 | `/api/notifications` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1173-GET | BATCH-110 | P2 | `/api/notifications` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1173-POST | BATCH-110 | P2 | `/api/notifications` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1174-OPTIONS | BATCH-110 | P2 | `/api/notifications/[id]/acknowledge` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1174-POST | BATCH-110 | P2 | `/api/notifications/[id]/acknowledge` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1175-OPTIONS | BATCH-110 | P2 | `/api/notifications/[id]/read` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1175-POST | BATCH-110 | P2 | `/api/notifications/[id]/read` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1175-PATCH | BATCH-110 | P2 | `/api/notifications/[id]/read` | PATCH | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1176-OPTIONS | BATCH-111 | P2 | `/api/notifications/devices` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1176-GET | BATCH-111 | P2 | `/api/notifications/devices` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1176-POST | BATCH-111 | P2 | `/api/notifications/devices` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1176-DELETE | BATCH-111 | P2 | `/api/notifications/devices` | DELETE | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1177-OPTIONS | BATCH-111 | P2 | `/api/notifications/mark-all-read` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1177-POST | BATCH-111 | P2 | `/api/notifications/mark-all-read` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1178-OPTIONS | BATCH-111 | P2 | `/api/notifications/preferences` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1178-GET | BATCH-111 | P2 | `/api/notifications/preferences` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1178-PUT | BATCH-111 | P2 | `/api/notifications/preferences` | PUT | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1179-OPTIONS | BATCH-111 | P2 | `/api/notifications/stream` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1179-GET | BATCH-111 | P2 | `/api/notifications/stream` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1180-OPTIONS | BATCH-111 | P2 | `/api/notifications/unread-count` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1180-GET | BATCH-111 | P2 | `/api/notifications/unread-count` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1181-GET | BATCH-111 | P2 | `/api/notifications/vapid-key` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | PASS |
| API-1182-GET | BATCH-111 | P2 | `/api/pdf/projects` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1183-GET | BATCH-111 | P2 | `/api/pdf/projects/[id]` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1183-POST | BATCH-111 | P2 | `/api/pdf/projects/[id]` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1183-DELETE | BATCH-111 | P2 | `/api/pdf/projects/[id]` | DELETE | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1184-POST | BATCH-111 | P2 | `/api/pdf/projects/[id]/ai` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1185-POST | BATCH-111 | P2 | `/api/pdf/projects/[id]/export` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1186-POST | BATCH-111 | P2 | `/api/pdf/projects/[id]/ocr` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1187-POST | BATCH-111 | P2 | `/api/pdf/projects/[id]/pages` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1188-GET | BATCH-111 | P2 | `/api/pdf/projects/[id]/versions` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1188-POST | BATCH-111 | P2 | `/api/pdf/projects/[id]/versions` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1189-GET | BATCH-111 | P2 | `/api/pdf/source` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1189-POST | BATCH-111 | P2 | `/api/pdf/source` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1190-POST | BATCH-111 | P2 | `/api/pdf/upload` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1191-POST | BATCH-112 | P2 | `/api/post-email` | POST | authenticated | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1192-POST | BATCH-112 | P2 | `/api/post-notification` | POST | authenticated | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1193-GET | BATCH-112 | P2 | `/api/search` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1193-OPTIONS | BATCH-112 | P2 | `/api/search` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1194-GET | BATCH-112 | P2 | `/api/search/categories` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1194-OPTIONS | BATCH-112 | P2 | `/api/search/categories` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1195-GET | BATCH-112 | P2 | `/api/search/filters` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1195-OPTIONS | BATCH-112 | P2 | `/api/search/filters` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1196-GET | BATCH-112 | P2 | `/api/search/suggestions` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1196-OPTIONS | BATCH-112 | P2 | `/api/search/suggestions` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1197-POST | BATCH-112 | P2 | `/api/seo/ai-optimize` | POST | authenticated | getServerSession | company, sEO, staffProfile, user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1198-GET | BATCH-112 | P2 | `/api/seo/health` | GET | authenticated | getServerSession | company, marketplaceListings | NO_RATE_LIMIT | PASS |
| API-1199-POST | BATCH-112 | P2 | `/api/seo/ping` | POST | authenticated | getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1200-GET | BATCH-112 | P2 | `/api/seo/settings` | GET | authenticated | getServerSession | company, sEO | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1200-POST | BATCH-112 | P2 | `/api/seo/settings` | POST | authenticated | getServerSession | company, sEO | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1201-GET | BATCH-112 | P2 | `/api/shop/activity` | GET | authenticated | getServerSession | customerOrder, marketplaceListingLike, recentlyViewed, user… | NO_RATE_LIMIT | PASS |
| API-1202-GET | BATCH-112 | P2 | `/api/shop/categories` | GET | unclassified_or_public | None | productCategory | NO_AUTH_DETECTED, WILDCARD_CORS | PASS |
| API-1203-GET | BATCH-112 | P2 | `/api/shop/consumer` | GET | authenticated | verifyAuth, withApiHandler(auth) | customerOrder | WILDCARD_CORS | PASS |
| API-1204-DELETE | BATCH-112 | P2 | `/api/shop/deleteLocation` | DELETE | authenticated | getServerSession | address, user | NO_RATE_LIMIT | PASS |
| API-1205-POST | BATCH-112 | P2 | `/api/shop/events` | POST | authenticated | apiKey | customerOrder | NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1206-OPTIONS | BATCH-113 | P2 | `/api/shop/events/pay` | OPTIONS | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH, WILDCARD_CORS | PASS |
| API-1206-POST | BATCH-113 | P2 | `/api/shop/events/pay` | POST | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH, WILDCARD_CORS | PASS |
| API-1207-GET | BATCH-113 | P2 | `/api/shop/getLocation` | GET | authenticated | verifyAuth, withApiHandler(auth) | address | WILDCARD_CORS | PASS |
| API-1208-GET | BATCH-113 | P2 | `/api/shop/homepage` | GET | unclassified_or_public | None | marketplaceListings, productCategory | NO_AUTH_DETECTED, WILDCARD_CORS | PASS |
| API-1209-OPTIONS | BATCH-113 | P2 | `/api/shop/login` | OPTIONS | authenticated | apiKey | loginAttempt | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1209-POST | BATCH-113 | P2 | `/api/shop/login` | POST | authenticated | apiKey | loginAttempt | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1210-OPTIONS | BATCH-113 | P2 | `/api/shop/orders` | OPTIONS | authenticated | apiKey | company | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-1210-POST | BATCH-113 | P2 | `/api/shop/orders` | POST | authenticated | apiKey | company | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | PASS |
| API-1211-OPTIONS | BATCH-113 | P2 | `/api/shop/orders/[id]/status` | OPTIONS | authenticated | apiKey | customerOrder | NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1211-GET | BATCH-113 | P2 | `/api/shop/orders/[id]/status` | GET | authenticated | apiKey | customerOrder | NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1212-OPTIONS | BATCH-113 | P2 | `/api/shop/orders/pay` | OPTIONS | authenticated | apiKey | customerOrder | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1212-POST | BATCH-113 | P2 | `/api/shop/orders/pay` | POST | authenticated | apiKey | customerOrder | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1213-OPTIONS | BATCH-113 | P2 | `/api/shop/orders/status` | OPTIONS | unclassified_or_public | None | customerOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1213-GET | BATCH-113 | P2 | `/api/shop/orders/status` | GET | unclassified_or_public | None | customerOrder | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1214-OPTIONS | BATCH-113 | P2 | `/api/shop/orders/track` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1214-GET | BATCH-113 | P2 | `/api/shop/orders/track` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1215-OPTIONS | BATCH-113 | P2 | `/api/shop/payment-methods` | OPTIONS | authenticated | apiKey | company | NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1215-GET | BATCH-113 | P2 | `/api/shop/payment-methods` | GET | authenticated | apiKey | company | NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1216-OPTIONS | BATCH-113 | P2 | `/api/shop/pricing` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1216-POST | BATCH-113 | P2 | `/api/shop/pricing` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1217-POST | BATCH-113 | P2 | `/api/shop/productLogMetrics` | POST | authenticated | verifyAuth, withApiHandler(auth) | productMetrics | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1218-GET | BATCH-113 | P2 | `/api/shop/products` | GET | unclassified_or_public | None | marketplaceListings | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1218-OPTIONS | BATCH-113 | P2 | `/api/shop/products` | OPTIONS | unclassified_or_public | None | marketplaceListings | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1219-GET | BATCH-113 | P2 | `/api/shop/productsByCategory` | GET | unclassified_or_public | None | marketplaceListings | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1219-OPTIONS | BATCH-113 | P2 | `/api/shop/productsByCategory` | OPTIONS | unclassified_or_public | None | marketplaceListings | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1220-GET | BATCH-113 | P2 | `/api/shop/productsByFlag` | GET | unclassified_or_public | None | marketplaceListings | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1220-OPTIONS | BATCH-113 | P2 | `/api/shop/productsByFlag` | OPTIONS | unclassified_or_public | None | marketplaceListings | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1221-GET | BATCH-114 | P2 | `/api/shop/productsRecommended` | GET | unclassified_or_public | None | marketplaceListings, userActivity | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1221-OPTIONS | BATCH-114 | P2 | `/api/shop/productsRecommended` | OPTIONS | unclassified_or_public | None | marketplaceListings, userActivity | NO_AUTH_DETECTED, NO_RATE_LIMIT, WILDCARD_CORS | PASS |
| API-1222-GET | BATCH-114 | P2 | `/api/shop/productsTrending` | GET | authenticated | apiKey | productMetrics | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1222-OPTIONS | BATCH-114 | P2 | `/api/shop/productsTrending` | OPTIONS | authenticated | apiKey | productMetrics | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1223-POST | BATCH-114 | P2 | `/api/shop/restaurant/reservations` | POST | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1224-POST | BATCH-114 | P2 | `/api/shop/serviceFitnessOrders` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-1224-OPTIONS | BATCH-114 | P2 | `/api/shop/serviceFitnessOrders` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH | PASS |
| API-1225-POST | BATCH-114 | P2 | `/api/shop/serviceFitnessOrders/pay` | POST | authenticated | withApiHandler(auth) | customerOrder, fitnessMembership | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1226-OPTIONS | BATCH-114 | P2 | `/api/shop/serviceOrders` | OPTIONS | authenticated | apiKey | consumer, customerOrder, invoice, membershipPlan… | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1226-POST | BATCH-114 | P2 | `/api/shop/serviceOrders` | POST | authenticated | apiKey | consumer, customerOrder, invoice, membershipPlan… | BODY_COMPANY_ID_TRUST_RISK, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1227-OPTIONS | BATCH-114 | P2 | `/api/shop/serviceOrders/pay` | OPTIONS | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH, WILDCARD_CORS | PASS |
| API-1227-POST | BATCH-114 | P2 | `/api/shop/serviceOrders/pay` | POST | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH, WILDCARD_CORS | PASS |
| API-1228-POST | BATCH-114 | P2 | `/api/shop/setLocation` | POST | authenticated | withApiHandler(auth) | address, user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1229-GET | BATCH-114 | P2 | `/api/shop/user/stats` | GET | authenticated | getServerSession | customerOrder, user | NO_RATE_LIMIT | PASS |
| API-1230-POST | BATCH-114 | P2 | `/api/shop/userLogActivity` | POST | authenticated | verifyAuth, withApiHandler(auth) | userActivity | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1230-GET | BATCH-114 | P2 | `/api/shop/userLogActivity` | GET | authenticated | verifyAuth, withApiHandler(auth) | userActivity | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1231-POST | BATCH-114 | P2 | `/api/site/[slug]/automotive/rental-booking` | POST | unclassified_or_public | None | marketplaceListings, serviceBooking | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1232-POST | BATCH-114 | P2 | `/api/site/[slug]/automotive/reserve` | POST | unclassified_or_public | None | inquiry, marketplaceListings | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1233-POST | BATCH-114 | P2 | `/api/site/[slug]/automotive/service-booking` | POST | unclassified_or_public | None | serviceBooking, serviceJobCard | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1234-GET | BATCH-114 | P2 | `/api/site/[slug]/blog/[id]/comments` | GET | authenticated | getServerSession | blog, comment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1234-POST | BATCH-114 | P2 | `/api/site/[slug]/blog/[id]/comments` | POST | authenticated | getServerSession | blog, comment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1234-PATCH | BATCH-114 | P2 | `/api/site/[slug]/blog/[id]/comments` | PATCH | authenticated | getServerSession | blog, comment | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1235-GET | BATCH-114 | P2 | `/api/site/[slug]/blog/[id]/engage` | GET | authenticated | getServerSession | blog, blogBookmark, blogPollVote, blogReaction | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1235-POST | BATCH-114 | P2 | `/api/site/[slug]/blog/[id]/engage` | POST | authenticated | getServerSession | blog, blogBookmark, blogPollVote, blogReaction | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1236-GET | BATCH-115 | P2 | `/api/site/[slug]/fitness/bookings` | GET | authenticated | getServerSession | booking, consumer, educator, location | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1236-POST | BATCH-115 | P2 | `/api/site/[slug]/fitness/bookings` | POST | authenticated | getServerSession | booking, consumer, educator, location | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1236-DELETE | BATCH-115 | P2 | `/api/site/[slug]/fitness/bookings` | DELETE | authenticated | getServerSession | booking, consumer, educator, location | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1237-POST | BATCH-115 | P2 | `/api/site/[slug]/fitness/leads` | POST | unclassified_or_public | None | lead | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1238-GET | BATCH-115 | P2 | `/api/site/[slug]/fitness/memberships` | GET | authenticated | getServerSession | consumer, customerOrder, membershipPlan | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1238-POST | BATCH-115 | P2 | `/api/site/[slug]/fitness/memberships` | POST | authenticated | getServerSession | consumer, customerOrder, membershipPlan | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1239-GET | BATCH-115 | P2 | `/api/site/[slug]/fitness/progress` | GET | authenticated | getServerSession | consumer, fitnessAssessment, fitnessWorkoutLog | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1239-POST | BATCH-115 | P2 | `/api/site/[slug]/fitness/progress` | POST | authenticated | getServerSession | consumer, fitnessAssessment, fitnessWorkoutLog | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1240-GET | BATCH-115 | P2 | `/api/site/[slug]/healthcare/booking` | GET | unclassified_or_public | None | appointment, doctor, patient, service… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1240-POST | BATCH-115 | P2 | `/api/site/[slug]/healthcare/booking` | POST | unclassified_or_public | None | appointment, doctor, patient, service… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1241-GET | BATCH-115 | P2 | `/api/site/[slug]/me/addresses` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-1242-GET | BATCH-115 | P2 | `/api/site/[slug]/me/automotive` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-1243-GET | BATCH-115 | P2 | `/api/site/[slug]/me/blog` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-1244-GET | BATCH-115 | P2 | `/api/site/[slug]/me/content` | GET | authenticated | getServerSession | blog, company, content, contentAccess… | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1244-POST | BATCH-115 | P2 | `/api/site/[slug]/me/content` | POST | authenticated | getServerSession | blog, company, content, contentAccess… | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1245-GET | BATCH-115 | P2 | `/api/site/[slug]/me/engagements` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-1246-GET | BATCH-115 | P2 | `/api/site/[slug]/me/events` | GET | authenticated | getServerSession | event, eventTicketAttendee | NO_RATE_LIMIT | PASS |
| API-1247-GET | BATCH-115 | P2 | `/api/site/[slug]/me/finance` | GET | authenticated | getServerSession | case, client, company, consumer… | NO_RATE_LIMIT | PASS |
| API-1248-GET | BATCH-115 | P2 | `/api/site/[slug]/me/fitness` | GET | authenticated | getServerSession | booking, company, consumer, fitnessMembership… | NO_RATE_LIMIT | PASS |
| API-1249-GET | BATCH-115 | P2 | `/api/site/[slug]/me/logistics` | GET | unclassified_or_public | None | company, consumer, delivery | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1250-PATCH | BATCH-115 | P2 | `/api/site/[slug]/me/logistics/[deliveryId]` | PATCH | unclassified_or_public | None | company, consumer, delivery, deliveryTracking | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1251-GET | BATCH-116 | P2 | `/api/site/[slug]/me/media` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-1252-GET | BATCH-116 | P2 | `/api/site/[slug]/me/nonprofit` | GET | authenticated | getServerSession | communityGroupMember, company, donation, nonprofitMember… | NO_RATE_LIMIT | PASS |
| API-1253-GET | BATCH-116 | P2 | `/api/site/[slug]/me/orders` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-1254-GET | BATCH-116 | P2 | `/api/site/[slug]/me/owner-portfolio` | GET | authenticated | getServerSession | company, propertyOwner | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1255-GET | BATCH-116 | P2 | `/api/site/[slug]/me/profile` | GET | authenticated | getServerSession | user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1255-PUT | BATCH-116 | P2 | `/api/site/[slug]/me/profile` | PUT | authenticated | getServerSession | user | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1256-GET | BATCH-116 | P2 | `/api/site/[slug]/me/properties-dashboard` | GET | authenticated | getServerSession | booking, company, hostelAllocation, hostelFee… | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1257-GET | BATCH-116 | P2 | `/api/site/[slug]/me/property-checkout` | GET | authenticated | getServerSession | booking, company, hostelFee, hostelMember… | NO_RATE_LIMIT | PASS |
| API-1257-POST | BATCH-116 | P2 | `/api/site/[slug]/me/property-checkout` | POST | authenticated | getServerSession | booking, company, hostelFee, hostelMember… | NO_RATE_LIMIT | PASS |
| API-1257-PATCH | BATCH-116 | P2 | `/api/site/[slug]/me/property-checkout` | PATCH | authenticated | getServerSession | booking, company, hostelFee, hostelMember… | NO_RATE_LIMIT | PASS |
| API-1258-GET | BATCH-116 | P2 | `/api/site/[slug]/me/purchases` | GET | authenticated | getServerSession | company, contentAccess, customerOrder | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1259-GET | BATCH-116 | P2 | `/api/site/[slug]/me/realestate` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-1260-GET | BATCH-116 | P2 | `/api/site/[slug]/me/resources` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-1261-GET | BATCH-116 | P2 | `/api/site/[slug]/me/security` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-1262-GET | BATCH-116 | P2 | `/api/site/[slug]/me/services` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-1263-POST | BATCH-116 | P2 | `/api/site/[slug]/me/tenancy-actions` | POST | authenticated | getServerSession | company, consumer, propertyLease | NO_RATE_LIMIT | PASS |
| API-1264-GET | BATCH-116 | P2 | `/api/site/[slug]/me/travel` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-1265-GET | BATCH-116 | P2 | `/api/site/[slug]/me/wishlist` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT | PASS |
| API-1266-GET | BATCH-117 | P2 | `/api/site/[slug]/media` | GET | unclassified_or_public | None | blog, company, content, photoAlbum… | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1267-GET | BATCH-117 | P2 | `/api/site/[slug]/media/subscriptions` | GET | authenticated | getServerSession | company, contentAccess, membershipPlan | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1267-POST | BATCH-117 | P2 | `/api/site/[slug]/media/subscriptions` | POST | authenticated | getServerSession | company, contentAccess, membershipPlan | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1268-POST | BATCH-117 | P2 | `/api/site/[slug]/newsletter/subscribe` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1269-GET | BATCH-117 | P2 | `/api/site/[slug]/newsletter/unsubscribe` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1269-POST | BATCH-117 | P2 | `/api/site/[slug]/newsletter/unsubscribe` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1270-GET | BATCH-117 | P2 | `/api/site/[slug]/nonprofit/donate` | GET | authenticated | getServerSession | campaign, company, donation, donor… | NO_RATE_LIMIT | PASS |
| API-1270-POST | BATCH-117 | P2 | `/api/site/[slug]/nonprofit/donate` | POST | authenticated | getServerSession | campaign, company, donation, donor… | NO_RATE_LIMIT | PASS |
| API-1271-GET | BATCH-117 | P2 | `/api/site/[slug]/nonprofit/groups` | GET | authenticated | getServerSession | communityGroup, communityGroupMember, communityPost, company | NO_RATE_LIMIT | PASS |
| API-1271-POST | BATCH-117 | P2 | `/api/site/[slug]/nonprofit/groups` | POST | authenticated | getServerSession | communityGroup, communityGroupMember, communityPost, company | NO_RATE_LIMIT | PASS |
| API-1271-PATCH | BATCH-117 | P2 | `/api/site/[slug]/nonprofit/groups` | PATCH | authenticated | getServerSession | communityGroup, communityGroupMember, communityPost, company | NO_RATE_LIMIT | PASS |
| API-1272-POST | BATCH-117 | P2 | `/api/site/[slug]/nonprofit/membership` | POST | authenticated | getServerSession | company, nonprofitMember | NO_RATE_LIMIT | PASS |
| API-1273-GET | BATCH-117 | P2 | `/api/site/[slug]/nonprofit/public` | GET | unclassified_or_public | None | campaign, communityGroup, company, event… | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1274-POST | BATCH-117 | P2 | `/api/site/[slug]/nonprofit/volunteer` | POST | authenticated | getServerSession | company, volunteerProfile | NO_RATE_LIMIT | PASS |
| API-1275-POST | BATCH-117 | P2 | `/api/site/[slug]/travel/bookings` | POST | authenticated | getServerSession | booking, company, tourDeparture, tourPackage | NO_RATE_LIMIT | PASS |
| API-1276-POST | BATCH-117 | P2 | `/api/site/[slug]/travel/bookings/[bookingId]/cancel` | POST | authenticated | getServerSession | booking, company, tourDeparture | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1277-POST | BATCH-117 | P2 | `/api/site/[slug]/travel/bookings/verify` | POST | unclassified_or_public | None | booking, company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1278-GET | BATCH-117 | P2 | `/api/site/[slug]/travel/packages` | GET | unclassified_or_public | None | company, tourPackage | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1279-GET | BATCH-117 | P2 | `/api/site/[slug]/travel/reviews` | GET | authenticated | getServerSession | booking, company, tourReview | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1279-POST | BATCH-117 | P2 | `/api/site/[slug]/travel/reviews` | POST | authenticated | getServerSession | booking, company, tourReview | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1280-GET | BATCH-117 | P2 | `/api/site/addresses` | GET | authenticated | getServerSession, withApiHandler(auth) | address | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1280-POST | BATCH-117 | P2 | `/api/site/addresses` | POST | authenticated | getServerSession, withApiHandler(auth) | address | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1280-PUT | BATCH-117 | P2 | `/api/site/addresses` | PUT | authenticated | getServerSession, withApiHandler(auth) | address | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1280-DELETE | BATCH-117 | P2 | `/api/site/addresses` | DELETE | authenticated | getServerSession, withApiHandler(auth) | address | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1281-OPTIONS | BATCH-118 | P2 | `/api/site/blogs` | OPTIONS | authenticated | apiKey | blog | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1281-GET | BATCH-118 | P2 | `/api/site/blogs` | GET | authenticated | apiKey | blog | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1282-OPTIONS | BATCH-118 | P2 | `/api/site/categories` | OPTIONS | authenticated | apiKey | storeCategory | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1282-GET | BATCH-118 | P2 | `/api/site/categories` | GET | authenticated | apiKey | storeCategory | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1283-OPTIONS | BATCH-118 | P2 | `/api/site/events` | OPTIONS | authenticated | apiKey | event | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1283-GET | BATCH-118 | P2 | `/api/site/events` | GET | authenticated | apiKey | event | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1284-OPTIONS | BATCH-118 | P2 | `/api/site/faqs` | OPTIONS | authenticated | apiKey | fAQ | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1284-GET | BATCH-118 | P2 | `/api/site/faqs` | GET | authenticated | apiKey | fAQ | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1285-GET | BATCH-118 | P2 | `/api/site/orders` | GET | authenticated | getServerSession, withApiHandler(auth) | customerOrder | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1286-GET | BATCH-118 | P2 | `/api/site/orders/[id]` | GET | authenticated | getServerSession, withApiHandler(auth) | customerOrder | WILDCARD_CORS | PASS |
| API-1287-GET | BATCH-118 | P2 | `/api/site/orders/active` | GET | authenticated | getServerSession, withApiHandler(auth) | customerOrder | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1288-GET | BATCH-118 | P2 | `/api/site/orders/history` | GET | authenticated | getServerSession, withApiHandler(auth) | customerOrder | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1289-GET | BATCH-118 | P2 | `/api/site/orders/stats` | GET | authenticated | getServerSession, withApiHandler(auth) | customerOrder | WILDCARD_CORS | PASS |
| API-1290-OPTIONS | BATCH-118 | P2 | `/api/site/productsByCategory` | OPTIONS | authenticated | apiKey | marketplaceListings | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1290-GET | BATCH-118 | P2 | `/api/site/productsByCategory` | GET | authenticated | apiKey | marketplaceListings | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1291-OPTIONS | BATCH-118 | P2 | `/api/site/productsByFlag` | OPTIONS | authenticated | apiKey | marketplaceListings | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1291-GET | BATCH-118 | P2 | `/api/site/productsByFlag` | GET | authenticated | apiKey | marketplaceListings | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1292-GET | BATCH-118 | P2 | `/api/site/profile` | GET | authenticated | getServerSession, withApiHandler(auth) | user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1292-POST | BATCH-118 | P2 | `/api/site/profile` | POST | authenticated | getServerSession, withApiHandler(auth) | user | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1293-OPTIONS | BATCH-118 | P2 | `/api/site/testimonials` | OPTIONS | authenticated | apiKey | testimonial | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1293-GET | BATCH-118 | P2 | `/api/site/testimonials` | GET | authenticated | apiKey | testimonial | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1294-POST | BATCH-118 | P2 | `/api/site/wishlist/move-to-cart` | POST | authenticated | getServerSession, withApiHandler(auth) | wishlistItem | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1295-GET | BATCH-118 | P2 | `/site/[slug]/blog/rss.xml` | GET | unclassified_or_public | None | blog | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | PASS |
| API-1296-GET | BATCH-119 | P2 | `/api/site-categories` | GET | authenticated | withApiHandler(auth) | companyCategory | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1297-GET | BATCH-119 | P2 | `/api/social/accounts` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1298-DELETE | BATCH-119 | P2 | `/api/social/accounts/[id]` | DELETE | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1299-POST | BATCH-119 | P2 | `/api/social/advisor` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1300-GET | BATCH-119 | P2 | `/api/social/analytics` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1301-GET | BATCH-119 | P2 | `/api/social/brand-profile` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1301-PUT | BATCH-119 | P2 | `/api/social/brand-profile` | PUT | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1302-GET | BATCH-119 | P2 | `/api/social/callback/[platform]` | GET | unclassified_or_public | None | platformSocialAppConfig | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1303-GET | BATCH-119 | P2 | `/api/social/campaigns` | GET | unclassified_or_public | None | socialCampaign | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1303-POST | BATCH-119 | P2 | `/api/social/campaigns` | POST | unclassified_or_public | None | socialCampaign | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1305-GET | BATCH-119 | P2 | `/api/social/content` | GET | unclassified_or_public | None | socialAccount, socialMediaPost, socialPublication | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1305-POST | BATCH-119 | P2 | `/api/social/content` | POST | unclassified_or_public | None | socialAccount, socialMediaPost, socialPublication | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1306-GET | BATCH-119 | P2 | `/api/social/content/[id]` | GET | unclassified_or_public | None | socialMediaPost | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1306-PATCH | BATCH-119 | P2 | `/api/social/content/[id]` | PATCH | unclassified_or_public | None | socialMediaPost | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1306-DELETE | BATCH-119 | P2 | `/api/social/content/[id]` | DELETE | unclassified_or_public | None | socialMediaPost | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1307-POST | BATCH-119 | P2 | `/api/social/content/generate` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1308-GET | BATCH-119 | P2 | `/api/social/products` | GET | unclassified_or_public | None | product | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1309-POST | BATCH-119 | P2 | `/api/social/publish` | POST | unclassified_or_public | None | socialMediaPost, socialPublication | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1310-POST | BATCH-119 | P2 | `/api/social/publish/[id]/retry` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1311-POST | BATCH-120 | P2 | `/api/support/ai-chat` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1312-GET | BATCH-120 | P2 | `/api/support/analytics` | GET | unclassified_or_public | None | supportTicket | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1313-GET | BATCH-120 | P2 | `/api/support/articles` | GET | unclassified_or_public | None | helpArticle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1313-POST | BATCH-120 | P2 | `/api/support/articles` | POST | unclassified_or_public | None | helpArticle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1314-GET | BATCH-120 | P2 | `/api/support/articles/[slug]` | GET | unclassified_or_public | None | helpArticle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1314-POST | BATCH-120 | P2 | `/api/support/articles/[slug]` | POST | unclassified_or_public | None | helpArticle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1314-PATCH | BATCH-120 | P2 | `/api/support/articles/[slug]` | PATCH | unclassified_or_public | None | helpArticle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1314-DELETE | BATCH-120 | P2 | `/api/support/articles/[slug]` | DELETE | unclassified_or_public | None | helpArticle | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1315-POST | BATCH-120 | P2 | `/api/support/automation/run` | POST | authenticated | cronSecret |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1316-GET | BATCH-120 | P2 | `/api/support/categories` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1317-GET | BATCH-120 | P2 | `/api/support/tickets` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1317-POST | BATCH-120 | P2 | `/api/support/tickets` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1318-GET | BATCH-120 | P2 | `/api/support/tickets/[id]` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1318-PATCH | BATCH-120 | P2 | `/api/support/tickets/[id]` | PATCH | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1319-POST | BATCH-120 | P2 | `/api/support/tickets/[id]/assist` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1320-POST | BATCH-120 | P2 | `/api/support/tickets/[id]/messages` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1321-GET | BATCH-120 | P2 | `/api/training/cohorts` | GET | authenticated | verifyAuth, withApiHandler(auth) | aIAgentTask | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1321-POST | BATCH-120 | P2 | `/api/training/cohorts` | POST | authenticated | verifyAuth, withApiHandler(auth) | aIAgentTask | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1322-GET | BATCH-120 | P2 | `/api/website-builder/[slug]` | GET | authenticated | getServerSession | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1322-POST | BATCH-120 | P2 | `/api/website-builder/[slug]` | POST | authenticated | getServerSession | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1323-POST | BATCH-120 | P2 | `/api/website-builder/[slug]/ai` | POST | authenticated | getServerSession | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1324-GET | BATCH-120 | P2 | `/api/whatsapp/health` | GET | unclassified_or_public | None | company, whatsAppAccount | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1325-GET | BATCH-121 | P3 | `/api/agent/agents` | GET | authenticated | withApiHandler(auth) | salesAgent | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1326-POST | BATCH-121 | P3 | `/api/agent/assign-products` | POST | authenticated | verifyAuth, withApiHandler(auth) | agentInventory, clientInventory, commission | NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1327-POST | BATCH-121 | P3 | `/api/agent/auth/login-code` | POST | unclassified_or_public | None | company, salesAgent, staffProfile | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1328-GET | BATCH-121 | P3 | `/api/agent/client-product-requests` | GET | authenticated | withApiHandler(auth) | request | WILDCARD_CORS | PASS |
| API-1329-GET | BATCH-121 | P3 | `/api/agent/clients` | GET | authenticated | withApiHandler(auth) | client | WILDCARD_CORS | PASS |
| API-1330-GET | BATCH-121 | P3 | `/api/agent/dashboard` | GET | authenticated | withApiHandler(auth) | agentInventory, agentInventoryLog, client, commission… | WILDCARD_CORS | PASS |
| API-1331-GET | BATCH-121 | P3 | `/api/agent/get-all-agents` | GET | authenticated | verifyAuth, withApiHandler(auth) | salesAgent | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1332-GET | BATCH-121 | P3 | `/api/agent/get-all-categories` | GET | authenticated | verifyAuth, withApiHandler(auth) | productCategory | WILDCARD_CORS | PASS |
| API-1333-GET | BATCH-121 | P3 | `/api/agent/get-all-customers` | GET | authenticated | verifyAuth, withApiHandler(auth) | client | WILDCARD_CORS | PASS |
| API-1334-GET | BATCH-121 | P3 | `/api/agent/get-all-products` | GET | authenticated | verifyAuth, withApiHandler(auth) | product | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1335-GET | BATCH-121 | P3 | `/api/agent/get-tasks` | GET | authenticated | verifyAuth, withApiHandler(auth) | user | WILDCARD_CORS | PASS |
| API-1336-GET | BATCH-121 | P3 | `/api/agent/get-tasks/[id]` | GET | authenticated | verifyAuth, withApiHandler(auth) | task | WILDCARD_CORS | PASS |
| API-1337-GET | BATCH-121 | P3 | `/api/agent/get-top-agents` | GET | authenticated | verifyAuth, withApiHandler(auth) | salesAgent | WILDCARD_CORS | PASS |
| API-1338-GET | BATCH-121 | P3 | `/api/agent/inventory` | GET | authenticated | verifyAuth, withApiHandler(auth) | agentInventory, clientInventory | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1339-GET | BATCH-121 | P3 | `/api/agent/orders` | GET | authenticated | verifyAuth, withApiHandler(auth) | agentInventoryLog, clientInventoryLog, request | WILDCARD_CORS | PASS |
| API-1340-POST | BATCH-122 | P3 | `/api/agent/post-inventory` | POST | authenticated | withApiHandler(auth) | agentInventory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1341-POST | BATCH-122 | P3 | `/api/agent/post-product` | POST | authenticated | withApiHandler(auth) | product | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1342-POST | BATCH-122 | P3 | `/api/agent/post-restock` | POST | authenticated | withApiHandler(auth) | agentInventory, agentInventoryLog, commission, inventoryItem… | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1343-POST | BATCH-122 | P3 | `/api/agent/post-transactions` | POST | authenticated | withApiHandler(auth) | transaction | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1344-GET | BATCH-122 | P3 | `/api/agent/product-requests` | GET | authenticated | withApiHandler(auth) | request | WILDCARD_CORS | PASS |
| API-1345-GET | BATCH-122 | P3 | `/api/agent/products` | GET | authenticated | verifyAuth, withApiHandler(auth) | product | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1346-POST | BATCH-122 | P3 | `/api/agent/request-product` | POST | authenticated | verifyAuth, withApiHandler(auth) | request | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1347-POST | BATCH-122 | P3 | `/api/agent/return-products` | POST | authenticated | withApiHandler(auth) | agentInventory, clientInventory | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1348-POST | BATCH-122 | P3 | `/api/agent/return-stock` | POST | authenticated | withApiHandler(auth) | agentInventory, inventoryItem | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1349-GET | BATCH-122 | P3 | `/api/agent/revenue` | GET | authenticated | withApiHandler(auth) | customerOrder | WILDCARD_CORS | PASS |
| API-1350-GET | BATCH-122 | P3 | `/api/agent/sales` | GET | authenticated | verifyAuth, withApiHandler(auth) | order | WILDCARD_CORS | PASS |
| API-1351-GET | BATCH-122 | P3 | `/api/agent/targets` | GET | authenticated | withApiHandler(auth) | target | WILDCARD_CORS | PASS |
| API-1352-GET | BATCH-122 | P3 | `/api/agent/tasks` | GET | authenticated | withApiHandler(auth) | task | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1353-GET | BATCH-122 | P3 | `/api/agent/today-tasks` | GET | authenticated | verifyAuth, withApiHandler(auth) | task | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1354-POST | BATCH-122 | P3 | `/api/contact` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1355-OPTIONS | BATCH-123 | P3 | `/api/context` | OPTIONS | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH, WILDCARD_CORS | PASS |
| API-1355-GET | BATCH-123 | P3 | `/api/context` | GET | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, NO_TRY_CATCH, WILDCARD_CORS | PASS |
| API-1356-OPTIONS | BATCH-123 | P3 | `/api/country` | OPTIONS | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1356-GET | BATCH-123 | P3 | `/api/country` | GET | authenticated | apiKey |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1357-GET | BATCH-123 | P3 | `/api/cron/blogs/publish` | GET | cron | cronSecret |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1357-POST | BATCH-123 | P3 | `/api/cron/blogs/publish` | POST | cron | cronSecret |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1358-GET | BATCH-123 | P3 | `/api/cron/fitness-expiry-reminders` | GET | cron | cronSecret | fitnessMembership | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1358-POST | BATCH-123 | P3 | `/api/cron/fitness-expiry-reminders` | POST | cron | cronSecret | fitnessMembership | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1359-GET | BATCH-123 | P3 | `/api/cron/learning-impact-digest` | GET | cron | cronSecret |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1359-POST | BATCH-123 | P3 | `/api/cron/learning-impact-digest` | POST | cron | cronSecret |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1360-GET | BATCH-123 | P3 | `/api/cron/services/reminders` | GET | cron | cronSecret |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1360-POST | BATCH-123 | P3 | `/api/cron/services/reminders` | POST | cron | cronSecret |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1361-GET | BATCH-123 | P3 | `/api/cron/subscriptions/reminders` | GET | cron | cronSecret |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1361-POST | BATCH-123 | P3 | `/api/cron/subscriptions/reminders` | POST | cron | cronSecret |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1362-DELETE | BATCH-123 | P3 | `/api/delete-favorite` | DELETE | authenticated | verifyAuth, withApiHandler(auth) | hotel | WILDCARD_CORS | PASS |
| API-1363-GET | BATCH-123 | P3 | `/api/devices/assignments` | GET | authenticated | getServerSession | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1363-POST | BATCH-123 | P3 | `/api/devices/assignments` | POST | authenticated | getServerSession | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1364-GET | BATCH-123 | P3 | `/api/devices/discover` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1364-POST | BATCH-123 | P3 | `/api/devices/discover` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1365-GET | BATCH-123 | P3 | `/api/devices/hardware-settings` | GET | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1365-POST | BATCH-123 | P3 | `/api/devices/hardware-settings` | POST | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1366-GET | BATCH-123 | P3 | `/api/devices/printers` | GET | authenticated | getServerSession | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1366-POST | BATCH-123 | P3 | `/api/devices/printers` | POST | authenticated | getServerSession | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1366-DELETE | BATCH-123 | P3 | `/api/devices/printers` | DELETE | authenticated | getServerSession | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | PASS |
| API-1367-GET | BATCH-123 | P3 | `/api/get-subscriptions` | GET | authenticated | withApiHandler(auth) | subscriptionPlan | WILDCARD_CORS | PASS |
| API-1368-GET | BATCH-123 | P3 | `/api/health` | GET | public | None |  | NO_RATE_LIMIT, NO_TRY_CATCH | PASS |
| API-1369-POST | BATCH-123 | P3 | `/api/integrations/disconnect` | POST | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1370-GET | BATCH-124 | P3 | `/api/integrations/oauth/[provider]/callback` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1371-GET | BATCH-124 | P3 | `/api/integrations/oauth/[provider]/connect` | GET | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1372-GET | BATCH-124 | P3 | `/api/integrations/overview` | GET | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1373-POST | BATCH-124 | P3 | `/api/integrations/verify` | POST | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1374-POST | BATCH-124 | P3 | `/api/public/concierge` | POST | public | None |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | PASS |
| API-1375-OPTIONS | BATCH-124 | P3 | `/api/sync/acknowledge` | OPTIONS | authenticated | withApiHandler(auth) | registeredDevice | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1375-POST | BATCH-124 | P3 | `/api/sync/acknowledge` | POST | authenticated | withApiHandler(auth) | registeredDevice | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1376-OPTIONS | BATCH-124 | P3 | `/api/sync/bootstrap` | OPTIONS | authenticated | withApiHandler(auth) | company, consumer, inventoryItem, marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1376-POST | BATCH-124 | P3 | `/api/sync/bootstrap` | POST | authenticated | withApiHandler(auth) | company, consumer, inventoryItem, marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1377-OPTIONS | BATCH-124 | P3 | `/api/sync/conflicts` | OPTIONS | authenticated | withApiHandler(auth) | syncConflictRecord | WILDCARD_CORS | PASS |
| API-1377-GET | BATCH-124 | P3 | `/api/sync/conflicts` | GET | authenticated | withApiHandler(auth) | syncConflictRecord | WILDCARD_CORS | PASS |
| API-1378-OPTIONS | BATCH-124 | P3 | `/api/sync/pull` | OPTIONS | authenticated | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-1378-GET | BATCH-124 | P3 | `/api/sync/pull` | GET | authenticated | withApiHandler(auth) |  | WILDCARD_CORS | PASS |
| API-1379-OPTIONS | BATCH-124 | P3 | `/api/sync/push` | OPTIONS | authenticated | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | PASS |
| API-1379-POST | BATCH-124 | P3 | `/api/sync/push` | POST | authenticated | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | PASS |
| API-1380-OPTIONS | BATCH-124 | P3 | `/api/sync/register-device` | OPTIONS | authenticated | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1380-POST | BATCH-124 | P3 | `/api/sync/register-device` | POST | authenticated | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1381-OPTIONS | BATCH-124 | P3 | `/api/sync/resolve-conflict` | OPTIONS | authenticated | withApiHandler(auth) | syncConflictRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1381-POST | BATCH-124 | P3 | `/api/sync/resolve-conflict` | POST | authenticated | withApiHandler(auth) | syncConflictRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | PASS |
| API-1382-OPTIONS | BATCH-124 | P3 | `/api/sync/status` | OPTIONS | authenticated | withApiHandler(auth) | registeredDevice, syncConflictRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1382-GET | BATCH-124 | P3 | `/api/sync/status` | GET | authenticated | withApiHandler(auth) | registeredDevice, syncConflictRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1382-PATCH | BATCH-124 | P3 | `/api/sync/status` | PATCH | authenticated | withApiHandler(auth) | registeredDevice, syncConflictRecord | BODY_COMPANY_ID_TRUST_RISK, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | PASS |
| API-1383-GET | BATCH-124 | P3 | `/api/usd` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | PASS |
| API-1384-GET | BATCH-125 | P0 | `/api/admin/[slug]/blog-categories` | GET | admin | withApiHandler(auth) | blog, blogCategory | BODY_COMPANY_ID_TRUST_RISK, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | NOT VERIFIED |
| API-1384-POST | BATCH-125 | P0 | `/api/admin/[slug]/blog-categories` | POST | admin | withApiHandler(auth) | blog, blogCategory | BODY_COMPANY_ID_TRUST_RISK, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | NOT VERIFIED |
| API-1384-PATCH | BATCH-125 | P0 | `/api/admin/[slug]/blog-categories` | PATCH | admin | withApiHandler(auth) | blog, blogCategory | BODY_COMPANY_ID_TRUST_RISK, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | NOT VERIFIED |
| API-1384-DELETE | BATCH-125 | P0 | `/api/admin/[slug]/blog-categories` | DELETE | admin | withApiHandler(auth) | blog, blogCategory | BODY_COMPANY_ID_TRUST_RISK, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | NOT VERIFIED |
| API-0008-POST | BATCH-001 | P0 | `/api/admin/[slug]/blog-comments` | POST | admin | withApiHandler(auth) | comment | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1385-GET | BATCH-125 | P0 | `/api/admin/[slug]/blog-embeddables` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1386-GET | BATCH-125 | P0 | `/api/admin/automotive/consumer-history` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1387-GET | BATCH-125 | P0 | `/api/admin/automotive/financing` | GET | admin | withApiHandler(auth) | financingApplication | WILDCARD_CORS | NOT VERIFIED |
| API-1387-POST | BATCH-125 | P0 | `/api/admin/automotive/financing` | POST | admin | withApiHandler(auth) | financingApplication | WILDCARD_CORS | NOT VERIFIED |
| API-1387-PATCH | BATCH-125 | P0 | `/api/admin/automotive/financing` | PATCH | admin | withApiHandler(auth) | financingApplication | WILDCARD_CORS | NOT VERIFIED |
| API-1388-GET | BATCH-125 | P0 | `/api/admin/automotive/leaderboard` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1389-POST | BATCH-125 | P0 | `/api/admin/automotive/recon` | POST | admin | withApiHandler(auth) | marketplaceListings | WILDCARD_CORS | NOT VERIFIED |
| API-1390-POST | BATCH-125 | P0 | `/api/admin/automotive/service-reminder` | POST | admin | withApiHandler(auth) | marketplaceListings | WILDCARD_CORS | NOT VERIFIED |
| API-1391-GET | BATCH-125 | P0 | `/api/admin/automotive/trade-ins` | GET | admin | withApiHandler(auth) | tradeInAppraisal | WILDCARD_CORS | NOT VERIFIED |
| API-1391-POST | BATCH-125 | P0 | `/api/admin/automotive/trade-ins` | POST | admin | withApiHandler(auth) | tradeInAppraisal | WILDCARD_CORS | NOT VERIFIED |
| API-1391-PATCH | BATCH-125 | P0 | `/api/admin/automotive/trade-ins` | PATCH | admin | withApiHandler(auth) | tradeInAppraisal | WILDCARD_CORS | NOT VERIFIED |
| API-1392-GET | BATCH-125 | P0 | `/api/admin/automotive/vin-decode` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1393-GET | BATCH-125 | P0 | `/api/admin/company-portfolio/profile` | GET | admin | withApiHandler(auth) | company, sEO | WILDCARD_CORS | NOT VERIFIED |
| API-1393-PATCH | BATCH-125 | P0 | `/api/admin/company-portfolio/profile` | PATCH | admin | withApiHandler(auth) | company, sEO | WILDCARD_CORS | NOT VERIFIED |
| API-1394-GET | BATCH-126 | P0 | `/api/admin/consumers/[consumerId]/timeline` | GET | admin | withApiHandler(auth) | consumer | WILDCARD_CORS | NOT VERIFIED |
| API-1395-GET | BATCH-126 | P0 | `/api/admin/dashboard/barbershop/[slug]` | GET | admin | withApiHandler(auth) | company | WILDCARD_CORS | NOT VERIFIED |
| API-1396-GET | BATCH-126 | P0 | `/api/admin/digital-assets` | GET | admin | None | company, marketplaceListings, product | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1396-POST | BATCH-126 | P0 | `/api/admin/digital-assets` | POST | admin | None | company, marketplaceListings, product | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1396-DELETE | BATCH-126 | P0 | `/api/admin/digital-assets` | DELETE | admin | None | company, marketplaceListings, product | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1397-GET | BATCH-126 | P0 | `/api/admin/documents/[id]/download` | GET | admin | withApiHandler(auth) | auditLog, document | WILDCARD_CORS | NOT VERIFIED |
| API-1398-GET | BATCH-126 | P0 | `/api/admin/email/accounts` | GET | admin | withApiHandler(auth) | emailAccount | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1398-POST | BATCH-126 | P0 | `/api/admin/email/accounts` | POST | admin | withApiHandler(auth) | emailAccount | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1399-DELETE | BATCH-126 | P0 | `/api/admin/email/accounts/[id]` | DELETE | admin | withApiHandler(auth) | emailAccount | WILDCARD_CORS | NOT VERIFIED |
| API-1400-POST | BATCH-126 | P0 | `/api/admin/email/accounts/[id]/sync` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1401-GET | BATCH-126 | P0 | `/api/admin/email/analytics` | GET | admin | withApiHandler(auth) | emailAccount, emailConfiguration, emailDeliveryLog, emailDomain… | WILDCARD_CORS | NOT VERIFIED |
| API-1402-GET | BATCH-126 | P0 | `/api/admin/email/automations` | GET | admin | withApiHandler(auth) | emailAutomationRule, emailAutomationRun | WILDCARD_CORS | NOT VERIFIED |
| API-1402-POST | BATCH-126 | P0 | `/api/admin/email/automations` | POST | admin | withApiHandler(auth) | emailAutomationRule, emailAutomationRun | WILDCARD_CORS | NOT VERIFIED |
| API-1403-PATCH | BATCH-126 | P0 | `/api/admin/email/automations/[id]` | PATCH | admin | withApiHandler(auth) | emailAutomationRule | WILDCARD_CORS | NOT VERIFIED |
| API-1403-DELETE | BATCH-126 | P0 | `/api/admin/email/automations/[id]` | DELETE | admin | withApiHandler(auth) | emailAutomationRule | WILDCARD_CORS | NOT VERIFIED |
| API-1404-GET | BATCH-127 | P0 | `/api/admin/email/billing` | GET | admin | withApiHandler(auth) | company, emailCreditPackage, emailCreditTransaction, emailHeldJob… | WILDCARD_CORS | NOT VERIFIED |
| API-1404-POST | BATCH-127 | P0 | `/api/admin/email/billing` | POST | admin | withApiHandler(auth) | company, emailCreditPackage, emailCreditTransaction, emailHeldJob… | WILDCARD_CORS | NOT VERIFIED |
| API-1405-GET | BATCH-127 | P0 | `/api/admin/email/billing/export` | GET | admin | withApiHandler(auth) | emailUsageTransaction | WILDCARD_CORS | NOT VERIFIED |
| API-1406-POST | BATCH-127 | P0 | `/api/admin/email/billing/held-jobs` | POST | admin | withApiHandler(auth) | emailHeldJob | WILDCARD_CORS | NOT VERIFIED |
| API-1407-GET | BATCH-127 | P0 | `/api/admin/email/domains` | GET | admin | withApiHandler(auth) | emailDomain | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1407-POST | BATCH-127 | P0 | `/api/admin/email/domains` | POST | admin | withApiHandler(auth) | emailDomain | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1408-DELETE | BATCH-127 | P0 | `/api/admin/email/domains/[id]` | DELETE | admin | withApiHandler(auth) | emailDomain | WILDCARD_CORS | NOT VERIFIED |
| API-1409-POST | BATCH-127 | P0 | `/api/admin/email/domains/[id]/verify` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1410-POST | BATCH-127 | P0 | `/api/admin/email/erp-dispatch` | POST | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1411-GET | BATCH-127 | P0 | `/api/admin/email/identities` | GET | admin | withApiHandler(auth) | emailDomain, emailIdentity, emailTenantQuota | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1411-POST | BATCH-127 | P0 | `/api/admin/email/identities` | POST | admin | withApiHandler(auth) | emailDomain, emailIdentity, emailTenantQuota | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1412-PATCH | BATCH-127 | P0 | `/api/admin/email/identities/[id]` | PATCH | admin | withApiHandler(auth) | emailIdentity | WILDCARD_CORS | NOT VERIFIED |
| API-1412-DELETE | BATCH-127 | P0 | `/api/admin/email/identities/[id]` | DELETE | admin | withApiHandler(auth) | emailIdentity | WILDCARD_CORS | NOT VERIFIED |
| API-1413-POST | BATCH-127 | P0 | `/api/admin/email/messages/bulk` | POST | admin | withApiHandler(auth) | emailThread | WILDCARD_CORS | NOT VERIFIED |
| API-1414-POST | BATCH-128 | P0 | `/api/admin/email/messages/send` | POST | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1415-GET | BATCH-128 | P0 | `/api/admin/email/oauth/[provider]/callback` | GET | admin | withApiHandler(auth) | emailAccount | WILDCARD_CORS | NOT VERIFIED |
| API-1416-GET | BATCH-128 | P0 | `/api/admin/email/oauth/[provider]/start` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-0221-DELETE | BATCH-023 | P0 | `/api/admin/email/settings` | DELETE | admin | apiKey, withApiHandler(auth) | company, emailConfiguration | WILDCARD_CORS | NOT VERIFIED |
| API-1417-GET | BATCH-128 | P0 | `/api/admin/email/signatures` | GET | admin | withApiHandler(auth) | emailSignature | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1417-POST | BATCH-128 | P0 | `/api/admin/email/signatures` | POST | admin | withApiHandler(auth) | emailSignature | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1418-DELETE | BATCH-128 | P0 | `/api/admin/email/signatures/[id]` | DELETE | admin | withApiHandler(auth) | emailSignature | WILDCARD_CORS | NOT VERIFIED |
| API-1419-GET | BATCH-128 | P0 | `/api/admin/email/team` | GET | admin | withApiHandler(auth) | user | WILDCARD_CORS | NOT VERIFIED |
| API-1420-GET | BATCH-128 | P0 | `/api/admin/email/templates` | GET | admin | withApiHandler(auth) | emailTemplate | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1420-POST | BATCH-128 | P0 | `/api/admin/email/templates` | POST | admin | withApiHandler(auth) | emailTemplate | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1421-PATCH | BATCH-128 | P0 | `/api/admin/email/templates/[id]` | PATCH | admin | withApiHandler(auth) | emailTemplate | WILDCARD_CORS | NOT VERIFIED |
| API-1421-DELETE | BATCH-128 | P0 | `/api/admin/email/templates/[id]` | DELETE | admin | withApiHandler(auth) | emailTemplate | WILDCARD_CORS | NOT VERIFIED |
| API-1422-GET | BATCH-128 | P0 | `/api/admin/email/threads` | GET | admin | withApiHandler(auth) | emailThread | WILDCARD_CORS | NOT VERIFIED |
| API-1423-GET | BATCH-128 | P0 | `/api/admin/email/threads/[id]` | GET | admin | withApiHandler(auth) | emailMessage, emailThread | WILDCARD_CORS | NOT VERIFIED |
| API-1423-PATCH | BATCH-128 | P0 | `/api/admin/email/threads/[id]` | PATCH | admin | withApiHandler(auth) | emailMessage, emailThread | WILDCARD_CORS | NOT VERIFIED |
| API-1423-DELETE | BATCH-128 | P0 | `/api/admin/email/threads/[id]` | DELETE | admin | withApiHandler(auth) | emailMessage, emailThread | WILDCARD_CORS | NOT VERIFIED |
| API-1424-POST | BATCH-129 | P0 | `/api/admin/email/threads/[id]/assign` | POST | admin | withApiHandler(auth) | emailThread, emailThreadNote, user | WILDCARD_CORS | NOT VERIFIED |
| API-1425-POST | BATCH-129 | P0 | `/api/admin/email/threads/[id]/notes` | POST | admin | withApiHandler(auth) | emailThread, emailThreadNote | WILDCARD_CORS | NOT VERIFIED |
| API-1426-GET | BATCH-129 | P0 | `/api/admin/entitlements/grant` | GET | admin | None | course, courseEnrollment, fitnessEntitlement, fitnessMembership… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1426-POST | BATCH-129 | P0 | `/api/admin/entitlements/grant` | POST | admin | None | course, courseEnrollment, fitnessEntitlement, fitnessMembership… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1426-DELETE | BATCH-129 | P0 | `/api/admin/entitlements/grant` | DELETE | admin | None | course, courseEnrollment, fitnessEntitlement, fitnessMembership… | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1427-POST | BATCH-129 | P0 | `/api/admin/event-orders/reconcile-expired` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1428-GET | BATCH-129 | P0 | `/api/admin/events/[id]/staff` | GET | admin | withApiHandler(auth) | event, staffProfile | WILDCARD_CORS | NOT VERIFIED |
| API-1428-POST | BATCH-129 | P0 | `/api/admin/events/[id]/staff` | POST | admin | withApiHandler(auth) | event, staffProfile | WILDCARD_CORS | NOT VERIFIED |
| API-1428-PATCH | BATCH-129 | P0 | `/api/admin/events/[id]/staff` | PATCH | admin | withApiHandler(auth) | event, staffProfile | WILDCARD_CORS | NOT VERIFIED |
| API-1429-GET | BATCH-129 | P0 | `/api/admin/finance/governance` | GET | admin | withApiHandler(auth) | auditLog, financeGovernanceConfig | WILDCARD_CORS | NOT VERIFIED |
| API-1429-PUT | BATCH-129 | P0 | `/api/admin/finance/governance` | PUT | admin | withApiHandler(auth) | auditLog, financeGovernanceConfig | WILDCARD_CORS | NOT VERIFIED |
| API-1430-GET | BATCH-129 | P0 | `/api/admin/finance/reconciliation` | GET | admin | withApiHandler(auth) | bankStatementLine, billingTransaction, expense, invoice… | WILDCARD_CORS | NOT VERIFIED |
| API-1430-POST | BATCH-129 | P0 | `/api/admin/finance/reconciliation` | POST | admin | withApiHandler(auth) | bankStatementLine, billingTransaction, expense, invoice… | WILDCARD_CORS | NOT VERIFIED |
| API-1431-GET | BATCH-129 | P0 | `/api/admin/finance/retainers` | GET | admin | withApiHandler(auth) | auditLog, client, clientRetainer, company… | WILDCARD_CORS | NOT VERIFIED |
| API-1431-POST | BATCH-129 | P0 | `/api/admin/finance/retainers` | POST | admin | withApiHandler(auth) | auditLog, client, clientRetainer, company… | WILDCARD_CORS | NOT VERIFIED |
| API-1432-GET | BATCH-129 | P0 | `/api/admin/fitness-class-schedules` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1432-POST | BATCH-129 | P0 | `/api/admin/fitness-class-schedules` | POST | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1433-GET | BATCH-129 | P0 | `/api/admin/fitness-retention` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1433-POST | BATCH-129 | P0 | `/api/admin/fitness-retention` | POST | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-0410-GET | BATCH-041 | P0 | `/api/admin/leads/[id]` | GET | admin | withApiHandler(auth) | lead | WILDCARD_CORS | NOT VERIFIED |
| API-0410-DELETE | BATCH-041 | P0 | `/api/admin/leads/[id]` | DELETE | admin | withApiHandler(auth) | lead | WILDCARD_CORS | NOT VERIFIED |
| API-1434-POST | BATCH-130 | P0 | `/api/admin/leads/[id]/activities` | POST | admin | withApiHandler(auth) | lead | WILDCARD_CORS | NOT VERIFIED |
| API-1435-POST | BATCH-130 | P0 | `/api/admin/leads/[id]/ai` | POST | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1436-GET | BATCH-130 | P0 | `/api/admin/leads/[id]/tasks` | GET | admin | withApiHandler(auth) | lead, leadTask | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1436-POST | BATCH-130 | P0 | `/api/admin/leads/[id]/tasks` | POST | admin | withApiHandler(auth) | lead, leadTask | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1436-PATCH | BATCH-130 | P0 | `/api/admin/leads/[id]/tasks` | PATCH | admin | withApiHandler(auth) | lead, leadTask | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1437-GET | BATCH-130 | P0 | `/api/admin/leads/analytics` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1438-POST | BATCH-130 | P0 | `/api/admin/leads/bulk` | POST | admin | withApiHandler(auth) | campaignEnrollment, lead | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-0411-GET | BATCH-042 | P0 | `/api/admin/leads/convert` | GET | admin | withApiHandler(auth) | company | WILDCARD_CORS | NOT VERIFIED |
| API-1439-GET | BATCH-130 | P0 | `/api/admin/leads/sent` | GET | admin | withApiHandler(auth) | lead, outreachMessageLog | WILDCARD_CORS | NOT VERIFIED |
| API-0470-GET | BATCH-047 | P0 | `/api/admin/media/jobs` | GET | admin | withApiHandler(auth) | mediaAsset, mediaJob | WILDCARD_CORS | NOT VERIFIED |
| API-0471-PATCH | BATCH-048 | P0 | `/api/admin/media/jobs/[jobId]` | PATCH | admin | withApiHandler(auth) | mediaJob | WILDCARD_CORS | NOT VERIFIED |
| API-1440-GET | BATCH-130 | P0 | `/api/admin/outreach/campaigns/[id]/preflight` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1441-POST | BATCH-130 | P0 | `/api/admin/outreach/campaigns/[id]/test-send` | POST | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1442-POST | BATCH-130 | P0 | `/api/admin/outreach/campaigns/seed-acquisition` | POST | admin | withApiHandler(auth) |  | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1443-POST | BATCH-130 | P0 | `/api/admin/project-milestones` | POST | admin | withApiHandler(auth) | project, projectMilestone | WILDCARD_CORS | NOT VERIFIED |
| API-1444-PATCH | BATCH-131 | P0 | `/api/admin/project-milestones/[id]` | PATCH | admin | withApiHandler(auth) | projectMilestone | WILDCARD_CORS | NOT VERIFIED |
| API-1444-DELETE | BATCH-131 | P0 | `/api/admin/project-milestones/[id]` | DELETE | admin | withApiHandler(auth) | projectMilestone | WILDCARD_CORS | NOT VERIFIED |
| API-1445-POST | BATCH-131 | P0 | `/api/admin/projects/bulk` | POST | admin | withApiHandler(auth) | project | WILDCARD_CORS | NOT VERIFIED |
| API-1446-POST | BATCH-131 | P0 | `/api/admin/properties/sync-vacant-unit` | POST | admin | withApiHandler(auth) | hostelBlock, hostelRoom, marketplaceListings | WILDCARD_CORS | NOT VERIFIED |
| API-1447-POST | BATCH-131 | P0 | `/api/admin/property/fees/[id]/send-payment-link` | POST | admin | withApiHandler(auth) | company, hostelFee | WILDCARD_CORS | NOT VERIFIED |
| API-1448-GET | BATCH-131 | P0 | `/api/admin/property/owners/[id]/statement` | GET | admin | withApiHandler(auth) | company, hostelFee, hostelRoom, propertyExpense… | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1449-GET | BATCH-131 | P0 | `/api/admin/rbac/audit` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1450-GET | BATCH-131 | P0 | `/api/admin/rbac/simulate` | GET | admin | withApiHandler(auth) | company | WILDCARD_CORS | NOT VERIFIED |
| API-1451-GET | BATCH-131 | P0 | `/api/admin/reviews` | GET | admin | withApiHandler(auth) | testimonial | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1451-POST | BATCH-131 | P0 | `/api/admin/reviews` | POST | admin | withApiHandler(auth) | testimonial | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1451-PATCH | BATCH-131 | P0 | `/api/admin/reviews` | PATCH | admin | withApiHandler(auth) | testimonial | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1451-DELETE | BATCH-131 | P0 | `/api/admin/reviews` | DELETE | admin | withApiHandler(auth) | testimonial | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1452-GET | BATCH-131 | P0 | `/api/admin/saas-licenses` | GET | admin | withApiHandler(auth) | subscriptionCompany | WILDCARD_CORS | NOT VERIFIED |
| API-1452-POST | BATCH-131 | P0 | `/api/admin/saas-licenses` | POST | admin | withApiHandler(auth) | subscriptionCompany | WILDCARD_CORS | NOT VERIFIED |
| API-1452-PATCH | BATCH-131 | P0 | `/api/admin/saas-licenses` | PATCH | admin | withApiHandler(auth) | subscriptionCompany | WILDCARD_CORS | NOT VERIFIED |
| API-1453-GET | BATCH-131 | P0 | `/api/admin/staff/invite` | GET | admin | withApiHandler(auth) | company, companyLocation, role | WILDCARD_CORS | NOT VERIFIED |
| API-1453-POST | BATCH-131 | P0 | `/api/admin/staff/invite` | POST | admin | withApiHandler(auth) | company, companyLocation, role | WILDCARD_CORS | NOT VERIFIED |
| API-1453-DELETE | BATCH-131 | P0 | `/api/admin/staff/invite` | DELETE | admin | withApiHandler(auth) | company, companyLocation, role | WILDCARD_CORS | NOT VERIFIED |
| API-1454-GET | BATCH-132 | P0 | `/api/admin/store-packages` | GET | admin | withApiHandler(auth) | company, marketplaceListings, product, service… | WILDCARD_CORS | NOT VERIFIED |
| API-1454-POST | BATCH-132 | P0 | `/api/admin/store-packages` | POST | admin | withApiHandler(auth) | company, marketplaceListings, product, service… | WILDCARD_CORS | NOT VERIFIED |
| API-1455-GET | BATCH-132 | P0 | `/api/admin/store-packages/[id]` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1455-PUT | BATCH-132 | P0 | `/api/admin/store-packages/[id]` | PUT | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1455-DELETE | BATCH-132 | P0 | `/api/admin/store-packages/[id]` | DELETE | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1456-GET | BATCH-132 | P0 | `/api/admin/store-packages/entitlements` | GET | admin | withApiHandler(auth) | customerPackage | WILDCARD_CORS | NOT VERIFIED |
| API-1456-POST | BATCH-132 | P0 | `/api/admin/store-packages/entitlements` | POST | admin | withApiHandler(auth) | customerPackage | WILDCARD_CORS | NOT VERIFIED |
| API-1456-PATCH | BATCH-132 | P0 | `/api/admin/store-packages/entitlements` | PATCH | admin | withApiHandler(auth) | customerPackage | WILDCARD_CORS | NOT VERIFIED |
| API-1457-GET | BATCH-132 | P0 | `/api/admin/store-packages/renewals` | GET | admin | withApiHandler(auth) | customerOrder, customerPackage, packageAuditLog | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1457-POST | BATCH-132 | P0 | `/api/admin/store-packages/renewals` | POST | admin | withApiHandler(auth) | customerOrder, customerPackage, packageAuditLog | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1458-GET | BATCH-132 | P0 | `/api/admin/subscriptions-companies/[id]/360` | GET | admin | withApiHandler(auth) | subscriptionCompany | WILDCARD_CORS | NOT VERIFIED |
| API-1459-POST | BATCH-132 | P0 | `/api/admin/subscriptions-companies/[id]/actions` | POST | admin | withApiHandler(auth) | plan, subscriptionCompany, subscriptionPayment | WILDCARD_CORS | NOT VERIFIED |
| API-1460-GET | BATCH-132 | P0 | `/api/admin/tasks` | GET | admin | withApiHandler(auth) | task | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1460-POST | BATCH-132 | P0 | `/api/admin/tasks` | POST | admin | withApiHandler(auth) | task | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1460-PATCH | BATCH-132 | P0 | `/api/admin/tasks` | PATCH | admin | withApiHandler(auth) | task | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1460-DELETE | BATCH-132 | P0 | `/api/admin/tasks` | DELETE | admin | withApiHandler(auth) | task | NO_SCHEMA_VALIDATION_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1461-GET | BATCH-132 | P0 | `/api/admin/trainers/payouts` | GET | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1462-GET | BATCH-132 | P0 | `/api/admin/travel-departures/[departureId]/manifest` | GET | admin | withApiHandler(auth) | tourDeparture | WILDCARD_CORS | NOT VERIFIED |
| API-1463-GET | BATCH-132 | P0 | `/api/auth/accept-invite` | GET | unclassified_or_public | None | company, role, staffProfile, user | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1463-POST | BATCH-132 | P0 | `/api/auth/accept-invite` | POST | unclassified_or_public | None | company, role, staffProfile, user | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1464-OPTIONS | BATCH-133 | P0 | `/api/auth/mobile-login` | OPTIONS | unclassified_or_public | None | company, user | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1464-POST | BATCH-133 | P0 | `/api/auth/mobile-login` | POST | unclassified_or_public | None | company, user | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1465-GET | BATCH-133 | P0 | `/api/auth/switch-context` | GET | authenticated | verifyAuth, withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1465-POST | BATCH-133 | P0 | `/api/auth/switch-context` | POST | authenticated | verifyAuth, withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-0832-PUT | BATCH-084 | P0 | `/api/pos/restaurant/ingredients` | PUT | authenticated | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1466-GET | BATCH-133 | P0 | `/api/pos/restaurant/orders` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | NOT VERIFIED |
| API-1466-PATCH | BATCH-133 | P0 | `/api/pos/restaurant/orders` | PATCH | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | NOT VERIFIED |
| API-1467-GET | BATCH-133 | P0 | `/api/pos/restaurant/policies` | GET | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | NOT VERIFIED |
| API-1467-PATCH | BATCH-133 | P0 | `/api/pos/restaurant/policies` | PATCH | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | NOT VERIFIED |
| API-1468-GET | BATCH-133 | P0 | `/api/stores/[id]/destinations` | GET | authenticated | withApiHandler(auth) | blog, collection, company, marketplaceListings… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1468-POST | BATCH-133 | P0 | `/api/stores/[id]/destinations` | POST | authenticated | withApiHandler(auth) | blog, collection, company, marketplaceListings… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1469-POST | BATCH-133 | P0 | `/api/stores/[id]/duplicate` | POST | authenticated | withApiHandler(auth) | company, website | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1470-GET | BATCH-133 | P0 | `/api/stores/[id]/hero-promos` | GET | authenticated | withApiHandler(auth) | banner, company, marketplaceListings, promotion… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1470-POST | BATCH-133 | P0 | `/api/stores/[id]/hero-promos` | POST | authenticated | withApiHandler(auth) | banner, company, marketplaceListings, promotion… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1470-PATCH | BATCH-133 | P0 | `/api/stores/[id]/hero-promos` | PATCH | authenticated | withApiHandler(auth) | banner, company, marketplaceListings, promotion… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1470-PUT | BATCH-133 | P0 | `/api/stores/[id]/hero-promos` | PUT | authenticated | withApiHandler(auth) | banner, company, marketplaceListings, promotion… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1470-DELETE | BATCH-133 | P0 | `/api/stores/[id]/hero-promos` | DELETE | authenticated | withApiHandler(auth) | banner, company, marketplaceListings, promotion… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1471-GET | BATCH-133 | P0 | `/api/stores/drafts` | GET | authenticated | apiKey, withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1471-PUT | BATCH-133 | P0 | `/api/stores/drafts` | PUT | authenticated | apiKey, withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1471-DELETE | BATCH-133 | P0 | `/api/stores/drafts` | DELETE | authenticated | apiKey, withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1472-POST | BATCH-133 | P0 | `/api/stores/import-profile` | POST | authenticated | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1473-POST | BATCH-133 | P0 | `/api/stores/telemetry` | POST | authenticated | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1474-GET | BATCH-134 | P0 | `/api/super-admin/benefits/audit` | GET | super-admin | withApiHandler(auth) | benefitAuditLog | WILDCARD_CORS | NOT VERIFIED |
| API-1475-GET | BATCH-134 | P0 | `/api/super-admin/benefits/overview` | GET | super-admin | withApiHandler(auth) | benefitApplication, benefitAuditLog, benefitAward, benefitCoupon… | WILDCARD_CORS | NOT VERIFIED |
| API-1476-GET | BATCH-134 | P0 | `/api/super-admin/email-management/adjust` | GET | super-admin | withApiHandler(auth) | emailCreditTransaction, emailUsageTransaction | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1476-POST | BATCH-134 | P0 | `/api/super-admin/email-management/adjust` | POST | super-admin | withApiHandler(auth) | emailCreditTransaction, emailUsageTransaction | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1477-GET | BATCH-134 | P0 | `/api/super-admin/email-management/analytics` | GET | super-admin | withApiHandler(auth) | emailCreditTransaction, emailDeliveryLog, emailUsageAccount | WILDCARD_CORS | NOT VERIFIED |
| API-1478-GET | BATCH-134 | P0 | `/api/super-admin/email-management/packages` | GET | super-admin | withApiHandler(auth) | emailCreditPackage | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1478-POST | BATCH-134 | P0 | `/api/super-admin/email-management/packages` | POST | super-admin | withApiHandler(auth) | emailCreditPackage | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1478-PUT | BATCH-134 | P0 | `/api/super-admin/email-management/packages` | PUT | super-admin | withApiHandler(auth) | emailCreditPackage | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1478-DELETE | BATCH-134 | P0 | `/api/super-admin/email-management/packages` | DELETE | super-admin | withApiHandler(auth) | emailCreditPackage | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1479-GET | BATCH-134 | P0 | `/api/super-admin/email-management/policy` | GET | super-admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1479-PUT | BATCH-134 | P0 | `/api/super-admin/email-management/policy` | PUT | super-admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1480-GET | BATCH-134 | P0 | `/api/super-admin/email/queues` | GET | super-admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1480-POST | BATCH-134 | P0 | `/api/super-admin/email/queues` | POST | super-admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1481-GET | BATCH-134 | P0 | `/api/super-admin/email/suppressions` | GET | super-admin | withApiHandler(auth) | emailSuppression | WILDCARD_CORS | NOT VERIFIED |
| API-1481-POST | BATCH-134 | P0 | `/api/super-admin/email/suppressions` | POST | super-admin | withApiHandler(auth) | emailSuppression | WILDCARD_CORS | NOT VERIFIED |
| API-1481-DELETE | BATCH-134 | P0 | `/api/super-admin/email/suppressions` | DELETE | super-admin | withApiHandler(auth) | emailSuppression | WILDCARD_CORS | NOT VERIFIED |
| API-1482-GET | BATCH-134 | P0 | `/api/super-admin/email/tenants` | GET | super-admin | withApiHandler(auth) | company, emailDeliveryLog, emailTenantQuota | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1482-PATCH | BATCH-134 | P0 | `/api/super-admin/email/tenants` | PATCH | super-admin | withApiHandler(auth) | company, emailDeliveryLog, emailTenantQuota | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1483-GET | BATCH-134 | P0 | `/api/super-admin/packages` | GET | super-admin | withApiHandler(auth) | customerPackage, packageRedemption, storePackage | WILDCARD_CORS | NOT VERIFIED |
| API-1484-GET | BATCH-135 | P0 | `/api/super-admin/rbac/overview` | GET | super-admin | withApiHandler(auth) | role, staffProfile, user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1484-POST | BATCH-135 | P0 | `/api/super-admin/rbac/overview` | POST | super-admin | withApiHandler(auth) | role, staffProfile, user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1485-GET | BATCH-135 | P0 | `/api/super-admin/route-access/audit` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1486-GET | BATCH-135 | P0 | `/api/super-admin/route-access/config` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1486-PATCH | BATCH-135 | P0 | `/api/super-admin/route-access/config` | PATCH | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1487-POST | BATCH-135 | P0 | `/api/super-admin/route-access/emergency-rollback` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1488-GET | BATCH-135 | P0 | `/api/super-admin/route-access/flags` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1488-POST | BATCH-135 | P0 | `/api/super-admin/route-access/flags` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1489-GET | BATCH-135 | P0 | `/api/super-admin/route-access/flags/[flagKey]` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1489-PATCH | BATCH-135 | P0 | `/api/super-admin/route-access/flags/[flagKey]` | PATCH | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1489-DELETE | BATCH-135 | P0 | `/api/super-admin/route-access/flags/[flagKey]` | DELETE | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1490-GET | BATCH-135 | P0 | `/api/super-admin/route-access/overview` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1491-GET | BATCH-135 | P0 | `/api/super-admin/route-access/reconcile` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1491-POST | BATCH-135 | P0 | `/api/super-admin/route-access/reconcile` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1492-GET | BATCH-135 | P0 | `/api/super-admin/route-access/routes` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1493-GET | BATCH-135 | P0 | `/api/super-admin/route-access/routes/[routeId]` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1493-PATCH | BATCH-135 | P0 | `/api/super-admin/route-access/routes/[routeId]` | PATCH | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1494-POST | BATCH-136 | P0 | `/api/super-admin/route-access/routes/bulk` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1495-POST | BATCH-136 | P0 | `/api/super-admin/route-access/simulate` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1496-GET | BATCH-136 | P0 | `/api/super-admin/route-access/snapshots` | GET | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1496-POST | BATCH-136 | P0 | `/api/super-admin/route-access/snapshots` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1497-GET | BATCH-136 | P0 | `/api/super-admin/route-access/stores` | GET | super-admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1498-GET | BATCH-136 | P0 | `/api/super-admin/route-access/whitelists` | GET | super-admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1498-POST | BATCH-136 | P0 | `/api/super-admin/route-access/whitelists` | POST | super-admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1499-PATCH | BATCH-136 | P0 | `/api/super-admin/route-access/whitelists/[id]` | PATCH | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1499-DELETE | BATCH-136 | P0 | `/api/super-admin/route-access/whitelists/[id]` | DELETE | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1500-GET | BATCH-136 | P0 | `/api/super-admin/store-quality` | GET | super-admin | None | company, storeQualityAudit, storeQualityIssue | NO_AUTH_DETECTED, NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1501-GET | BATCH-136 | P0 | `/api/super-admin/store-quality/[companyId]` | GET | super-admin | None | company, staffProfile, storeQualityAudit, storeQualityIssue… | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1502-GET | BATCH-136 | P0 | `/api/super-admin/store-quality/[companyId]/export` | GET | super-admin | None | company, storeQualityAudit, storeQualityIssue | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1503-POST | BATCH-136 | P0 | `/api/super-admin/store-quality/[companyId]/test` | POST | super-admin | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1504-POST | BATCH-137 | P0 | `/api/super-admin/store-quality/audit` | POST | super-admin | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1505-PATCH | BATCH-137 | P0 | `/api/super-admin/store-quality/issues/[issueId]` | PATCH | super-admin | None | storeQualityIssue | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1506-GET | BATCH-137 | P0 | `/api/super-admin/trials/policy` | GET | super-admin | withApiHandler(auth) | plan | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1506-PUT | BATCH-137 | P0 | `/api/super-admin/trials/policy` | PUT | super-admin | withApiHandler(auth) | plan | UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1507-GET | BATCH-137 | P0 | `/api/super-admin/trials/stores` | GET | super-admin | withApiHandler(auth) | company | WILDCARD_CORS | NOT VERIFIED |
| API-1508-POST | BATCH-137 | P0 | `/api/super-admin/trials/stores/[companyId]` | POST | super-admin | withApiHandler(auth) | company, subscriptionCompany | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1509-POST | BATCH-137 | P0 | `/api/webhooks/email/[provider]` | POST | webhook | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1510-POST | BATCH-137 | P0 | `/api/webhooks/email/inbound` | POST | webhook | None | emailDomain, emailIdentity | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1511-OPTIONS | BATCH-138 | P1 | `/api/ghuba/download/latest` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1511-GET | BATCH-138 | P1 | `/api/ghuba/download/latest` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1512-OPTIONS | BATCH-138 | P1 | `/api/ghuba/listings/[id]` | OPTIONS | unclassified_or_public | None | marketplaceListingComment, marketplaceListingLike, marketplaceListings, wishlistItem | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1512-GET | BATCH-138 | P1 | `/api/ghuba/listings/[id]` | GET | unclassified_or_public | None | marketplaceListingComment, marketplaceListingLike, marketplaceListings, wishlistItem | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1513-GET | BATCH-138 | P1 | `/api/ghuba/orders/[orderId]/download` | GET | authenticated | verifyAuth | customerOrder, marketplaceListings | — | NOT VERIFIED |
| API-1514-OPTIONS | BATCH-138 | P1 | `/api/ghuba/saved` | OPTIONS | unclassified_or_public | None | wishlist | NO_AUTH_DETECTED, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1514-GET | BATCH-138 | P1 | `/api/ghuba/saved` | GET | unclassified_or_public | None | wishlist | NO_AUTH_DETECTED, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1515-GET | BATCH-138 | P1 | `/api/ghuba/seller/attributes` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1516-GET | BATCH-138 | P1 | `/api/ghuba/seller/payments` | GET | authenticated | verifyAuth | company, payment, transactionLedger, withdrawalRequest | — | NOT VERIFIED |
| API-1517-GET | BATCH-138 | P1 | `/api/ghuba/seller/withdrawals` | GET | authenticated | verifyAuth | company, transactionLedger, withdrawalRequest | NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1517-POST | BATCH-138 | P1 | `/api/ghuba/seller/withdrawals` | POST | authenticated | verifyAuth | company, transactionLedger, withdrawalRequest | NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1518-OPTIONS | BATCH-138 | P1 | `/api/ghuba/stores` | OPTIONS | unclassified_or_public | None | company | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1518-GET | BATCH-138 | P1 | `/api/ghuba/stores` | GET | unclassified_or_public | None | company | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1519-OPTIONS | BATCH-138 | P1 | `/api/ghuba/stores/[slug]` | OPTIONS | unclassified_or_public | None | company, marketplaceListings | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1519-GET | BATCH-138 | P1 | `/api/ghuba/stores/[slug]` | GET | unclassified_or_public | None | company, marketplaceListings | NO_AUTH_DETECTED | NOT VERIFIED |
| API-0978-PATCH | BATCH-097 | P1 | `/api/media/assets` | PATCH | authenticated | verifyAuth | mediaAsset | NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1520-GET | BATCH-138 | P1 | `/api/school/[slug]/parent-mastery` | GET | authenticated | withApiHandler(auth) | student | WILDCARD_CORS | NOT VERIFIED |
| API-1521-GET | BATCH-138 | P1 | `/api/school/academic-progression` | GET | authenticated | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1521-POST | BATCH-138 | P1 | `/api/school/academic-progression` | POST | authenticated | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1522-GET | BATCH-138 | P1 | `/api/school/academic-resources` | GET | authenticated | withApiHandler(auth) | courseAssignment, courseAssignmentQuestion, exam, examQuestion | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1522-PATCH | BATCH-138 | P1 | `/api/school/academic-resources` | PATCH | authenticated | withApiHandler(auth) | courseAssignment, courseAssignmentQuestion, exam, examQuestion | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1523-GET | BATCH-138 | P1 | `/api/school/competencies` | GET | authenticated | withApiHandler(auth) | studentCompetencyRecord | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1523-POST | BATCH-138 | P1 | `/api/school/competencies` | POST | authenticated | withApiHandler(auth) | studentCompetencyRecord | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1524-POST | BATCH-138 | P1 | `/api/school/grades/amend` | POST | authenticated | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1525-GET | BATCH-138 | P1 | `/api/school/grades/bulk` | GET | authenticated | withApiHandler(auth) | course, grade, student, term | BODY_COMPANY_ID_TRUST_RISK, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | NOT VERIFIED |
| API-1525-POST | BATCH-138 | P1 | `/api/school/grades/bulk` | POST | authenticated | withApiHandler(auth) | course, grade, student, term | BODY_COMPANY_ID_TRUST_RISK, POTENTIAL_N_PLUS_1_LOOP, WILDCARD_CORS | NOT VERIFIED |
| API-1526-GET | BATCH-139 | P1 | `/api/school/grading-policy` | GET | authenticated | withApiHandler(auth) | gradingPolicy | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1526-PUT | BATCH-139 | P1 | `/api/school/grading-policy` | PUT | authenticated | withApiHandler(auth) | gradingPolicy | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1527-GET | BATCH-139 | P1 | `/api/school/mastery-heatmap` | GET | authenticated | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1528-GET | BATCH-139 | P1 | `/api/school/term-closing` | GET | authenticated | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1528-POST | BATCH-139 | P1 | `/api/school/term-closing` | POST | authenticated | withApiHandler(auth) |  | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1529-GET | BATCH-139 | P1 | `/api/services/quote` | GET | unclassified_or_public | None | company, marketplaceListings, serviceAddon | NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1530-POST | BATCH-140 | P2 | `/api/ai/mascot/documents/manipulate` | POST | authenticated | apiKey |  | — | NOT VERIFIED |
| API-1531-GET | BATCH-140 | P2 | `/api/ai/mascot/preferences` | GET | authenticated | getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1531-PATCH | BATCH-140 | P2 | `/api/ai/mascot/preferences` | PATCH | authenticated | getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1532-POST | BATCH-140 | P2 | `/api/ai/mascot/tts` | POST | authenticated | apiKey, getServerSession |  | NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1533-GET | BATCH-140 | P2 | `/api/events/orders` | GET | unclassified_or_public | None |  | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1533-POST | BATCH-140 | P2 | `/api/events/orders` | POST | unclassified_or_public | None |  | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1534-POST | BATCH-140 | P2 | `/api/events/validate-promo` | POST | unclassified_or_public | None | event | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1535-POST | BATCH-140 | P2 | `/api/learning/activity/generate` | POST | authenticated | verifyAuth, withApiHandler(auth) | activity, activityType | WILDCARD_CORS | NOT VERIFIED |
| API-1153-DELETE | BATCH-109 | P2 | `/api/lms/certificates` | DELETE | authenticated | verifyAuth, withApiHandler(auth) | assignmentSubmission, courseAssignment, courseCertificate, courseEnrollment… | WILDCARD_CORS | NOT VERIFIED |
| API-1536-GET | BATCH-140 | P2 | `/api/lms/checkout` | GET | unclassified_or_public | None | course, courseEnrollment, customerOrder | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1536-POST | BATCH-140 | P2 | `/api/lms/checkout` | POST | unclassified_or_public | None | course, courseEnrollment, customerOrder | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1156-DELETE | BATCH-109 | P2 | `/api/lms/discussions` | DELETE | authenticated | verifyAuth, withApiHandler(auth) | discussionPost, discussionTopic, educator | WILDCARD_CORS | NOT VERIFIED |
| API-1537-GET | BATCH-140 | P2 | `/api/lms/enrollments` | GET | authenticated | verifyAuth, withApiHandler(auth) | course, courseEnrollment, customerOrder, user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1537-POST | BATCH-140 | P2 | `/api/lms/enrollments` | POST | authenticated | verifyAuth, withApiHandler(auth) | course, courseEnrollment, customerOrder, user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1537-PATCH | BATCH-140 | P2 | `/api/lms/enrollments` | PATCH | authenticated | verifyAuth, withApiHandler(auth) | course, courseEnrollment, customerOrder, user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1537-DELETE | BATCH-140 | P2 | `/api/lms/enrollments` | DELETE | authenticated | verifyAuth, withApiHandler(auth) | course, courseEnrollment, customerOrder, user | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1538-GET | BATCH-140 | P2 | `/api/lms/payouts` | GET | authenticated | verifyAuth, withApiHandler(auth) | aIAgent, aIAgentTask, courseEnrollment, customerOrder… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1538-POST | BATCH-140 | P2 | `/api/lms/payouts` | POST | authenticated | verifyAuth, withApiHandler(auth) | aIAgent, aIAgentTask, courseEnrollment, customerOrder… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1161-DELETE | BATCH-110 | P2 | `/api/lms/sessions-paths` | DELETE | authenticated | verifyAuth, withApiHandler(auth) | aIAgent, aIAgentTask | WILDCARD_CORS | NOT VERIFIED |
| API-1539-GET | BATCH-140 | P2 | `/api/shop/restaurant/info` | GET | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_TRY_CATCH | NOT VERIFIED |
| API-1540-POST | BATCH-140 | P2 | `/api/site/[slug]/access/claim` | POST | authenticated | getServerSession | course, marketplaceListings, membershipPlan, product | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1541-GET | BATCH-140 | P2 | `/api/site/[slug]/contracts/sign/[token]` | GET | unclassified_or_public | None | auditLog, legalContract | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1541-POST | BATCH-140 | P2 | `/api/site/[slug]/contracts/sign/[token]` | POST | unclassified_or_public | None | auditLog, legalContract | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1542-GET | BATCH-140 | P2 | `/api/site/[slug]/downloads` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | NOT VERIFIED |
| API-1543-GET | BATCH-140 | P2 | `/api/site/[slug]/downloads/[entitlementId]` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | NOT VERIFIED |
| API-1544-GET | BATCH-140 | P2 | `/api/site/[slug]/fitness/schedules` | GET | unclassified_or_public | None | consumer | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1544-POST | BATCH-140 | P2 | `/api/site/[slug]/fitness/schedules` | POST | unclassified_or_public | None | consumer | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1545-GET | BATCH-141 | P2 | `/api/site/[slug]/me/bookings` | GET | authenticated | withApiHandler(auth) | consumer, serviceBooking, user | WILDCARD_CORS | NOT VERIFIED |
| API-1546-GET | BATCH-141 | P2 | `/api/site/[slug]/me/packages` | GET | authenticated | getServerSession | company, consumer, customerOrder, customerPackage… | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1546-POST | BATCH-141 | P2 | `/api/site/[slug]/me/packages` | POST | authenticated | getServerSession | company, consumer, customerOrder, customerPackage… | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1547-GET | BATCH-141 | P2 | `/api/site/[slug]/me/packages/check` | GET | authenticated | getServerSession | company, consumer, customerPackage | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1547-POST | BATCH-141 | P2 | `/api/site/[slug]/me/packages/check` | POST | authenticated | getServerSession | company, consumer, customerPackage | NO_RATE_LIMIT, UNBOUNDED_FINDMANY_RISK | NOT VERIFIED |
| API-1548-POST | BATCH-141 | P2 | `/api/site/[slug]/offers/validate` | POST | authenticated | getServerSession | company | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1549-GET | BATCH-141 | P2 | `/api/site/[slug]/packages` | GET | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1550-GET | BATCH-141 | P2 | `/api/site/[slug]/packages/[id]` | GET | unclassified_or_public | None | company, storePackage | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1551-POST | BATCH-141 | P2 | `/api/site/[slug]/packages/price` | POST | unclassified_or_public | None | company | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1552-POST | BATCH-141 | P2 | `/api/site/[slug]/saas/checkout` | POST | unclassified_or_public | None | plan, subscriptionCompany, subscriptionPayment | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1553-GET | BATCH-141 | P2 | `/api/site/[slug]/saas/my-subscription` | GET | unclassified_or_public | None | invoice, plan, subscriptionCompany, subscriptionPayment | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | NOT VERIFIED |
| API-1553-POST | BATCH-141 | P2 | `/api/site/[slug]/saas/my-subscription` | POST | unclassified_or_public | None | invoice, plan, subscriptionCompany, subscriptionPayment | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | NOT VERIFIED |
| API-1292-PUT | BATCH-118 | P2 | `/api/site/profile` | PUT | authenticated | getServerSession, withApiHandler(auth) | user | WILDCARD_CORS | NOT VERIFIED |
| API-1554-GET | BATCH-141 | P2 | `/api/social/connect/[platform]` | GET | authenticated | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1555-GET | BATCH-142 | P3 | `/api/benefits/applications` | GET | authenticated | withApiHandler(auth) | benefitApplication, benefitSponsor | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1555-POST | BATCH-142 | P3 | `/api/benefits/applications` | POST | authenticated | withApiHandler(auth) | benefitApplication, benefitSponsor | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1556-POST | BATCH-142 | P3 | `/api/benefits/applications/[id]/review` | POST | authenticated | withApiHandler(auth) | benefitApplication | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1557-POST | BATCH-142 | P3 | `/api/benefits/awards/bulk` | POST | authenticated | withApiHandler(auth) | benefitAward, benefitProgramme, user | BODY_COMPANY_ID_TRUST_RISK, POTENTIAL_N_PLUS_1_LOOP, UNBOUNDED_FINDMANY_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1558-GET | BATCH-142 | P3 | `/api/benefits/coupons` | GET | authenticated | withApiHandler(auth) | benefitCoupon | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1558-POST | BATCH-142 | P3 | `/api/benefits/coupons` | POST | authenticated | withApiHandler(auth) | benefitCoupon | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1559-PATCH | BATCH-142 | P3 | `/api/benefits/coupons/[id]` | PATCH | authenticated | withApiHandler(auth) | benefitCoupon | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1559-DELETE | BATCH-142 | P3 | `/api/benefits/coupons/[id]` | DELETE | authenticated | withApiHandler(auth) | benefitCoupon | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1560-POST | BATCH-142 | P3 | `/api/benefits/evaluate` | POST | unclassified_or_public | None | course, marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1561-GET | BATCH-142 | P3 | `/api/benefits/my-benefits` | GET | authenticated | withApiHandler(auth) | benefitApplication, benefitAward, benefitEntitlement, benefitProgramme… | WILDCARD_CORS | NOT VERIFIED |
| API-1562-GET | BATCH-142 | P3 | `/api/benefits/opportunities` | GET | unclassified_or_public | None | benefitProgramme | NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1563-GET | BATCH-142 | P3 | `/api/benefits/programmes` | GET | authenticated | withApiHandler(auth) | benefitProgramme, benefitSponsor | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1563-POST | BATCH-142 | P3 | `/api/benefits/programmes` | POST | authenticated | withApiHandler(auth) | benefitProgramme, benefitSponsor | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1564-GET | BATCH-142 | P3 | `/api/benefits/programmes/[id]` | GET | authenticated | withApiHandler(auth) | benefitProgramme | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1564-PATCH | BATCH-142 | P3 | `/api/benefits/programmes/[id]` | PATCH | authenticated | withApiHandler(auth) | benefitProgramme | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1564-DELETE | BATCH-142 | P3 | `/api/benefits/programmes/[id]` | DELETE | authenticated | withApiHandler(auth) | benefitProgramme | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1565-POST | BATCH-142 | P3 | `/api/benefits/redeem` | POST | authenticated | withApiHandler(auth) | course, marketplaceListings | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1566-GET | BATCH-142 | P3 | `/api/benefits/sponsors` | GET | authenticated | withApiHandler(auth) | benefitSponsor | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1566-POST | BATCH-142 | P3 | `/api/benefits/sponsors` | POST | authenticated | withApiHandler(auth) | benefitSponsor | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1567-GET | BATCH-142 | P3 | `/api/benefits/sponsors/[id]/funding` | GET | authenticated | withApiHandler(auth) | benefitSponsor, benefitSponsorFunding | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1567-POST | BATCH-142 | P3 | `/api/benefits/sponsors/[id]/funding` | POST | authenticated | withApiHandler(auth) | benefitSponsor, benefitSponsorFunding | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1567-PATCH | BATCH-142 | P3 | `/api/benefits/sponsors/[id]/funding` | PATCH | authenticated | withApiHandler(auth) | benefitSponsor, benefitSponsorFunding | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1568-POST | BATCH-142 | P3 | `/api/benefits/sponsors/[id]/funding/initiate` | POST | authenticated | withApiHandler(auth) | benefitSponsor, benefitSponsorFunding | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1569-GET | BATCH-142 | P3 | `/api/benefits/sponsors/[id]/report` | GET | authenticated | withApiHandler(auth) | benefitApplication, benefitAward, benefitEntitlement, benefitProgramme… | WILDCARD_CORS | NOT VERIFIED |
| API-1570-GET | BATCH-143 | P3 | `/api/cron/automotive/service-reminders` | GET | cron | cronSecret |  | NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1570-POST | BATCH-143 | P3 | `/api/cron/automotive/service-reminders` | POST | cron | cronSecret |  | NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1571-POST | BATCH-143 | P3 | `/api/cron/events/reconcile-expired` | POST | cron | cronSecret, getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1571-GET | BATCH-143 | P3 | `/api/cron/events/reconcile-expired` | GET | cron | cronSecret, getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1572-GET | BATCH-143 | P3 | `/api/cron/lms-inactivity-nudge` | GET | cron | cronSecret |  | NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1572-POST | BATCH-143 | P3 | `/api/cron/lms-inactivity-nudge` | POST | cron | cronSecret |  | NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1573-POST | BATCH-143 | P3 | `/api/cron/package-renewals` | POST | cron | cronSecret, getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1573-GET | BATCH-143 | P3 | `/api/cron/package-renewals` | GET | cron | cronSecret, getServerSession |  | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1574-POST | BATCH-143 | P3 | `/api/cron/subscriptions/dunning` | POST | cron | cronSecret | subscriptionCompany | NO_RATE_LIMIT, NO_SCHEMA_VALIDATION_DETECTED, POTENTIAL_N_PLUS_1_LOOP | NOT VERIFIED |
| API-1575-GET | BATCH-143 | P3 | `/api/download-desktop` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT, NO_TRY_CATCH | NOT VERIFIED |
| API-1576-POST | BATCH-143 | P3 | `/api/public/concierge/pay` | POST | public | None |  | — | NOT VERIFIED |
| API-1577-GET | BATCH-143 | P3 | `/api/public/crm/track/click` | GET | public | None |  | NO_RATE_LIMIT | NOT VERIFIED |
| API-1578-GET | BATCH-143 | P3 | `/api/public/crm/unsubscribe` | GET | public | None |  | NO_RATE_LIMIT | NOT VERIFIED |
| API-1578-POST | BATCH-143 | P3 | `/api/public/crm/unsubscribe` | POST | public | None |  | NO_RATE_LIMIT | NOT VERIFIED |
| API-1579-OPTIONS | BATCH-143 | P3 | `/api/public/licenses/verify` | OPTIONS | public | None | subscriptionCompany | — | NOT VERIFIED |
| API-1579-POST | BATCH-143 | P3 | `/api/public/licenses/verify` | POST | public | None | subscriptionCompany | — | NOT VERIFIED |
| API-1580-GET | BATCH-143 | P3 | `/api/route-access/features` | GET | authenticated | verifyAuth |  | NO_RATE_LIMIT | NOT VERIFIED |
| API-1581-GET | BATCH-143 | P3 | `/api/staff/me/access` | GET | authenticated | withApiHandler(auth) | company | WILDCARD_CORS | NOT VERIFIED |
| API-1582-OPTIONS | BATCH-143 | P3 | `/api/sync/public-key` | OPTIONS | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1582-GET | BATCH-143 | P3 | `/api/sync/public-key` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1583-OPTIONS | BATCH-143 | P3 | `/api/sync/snapshots` | OPTIONS | authenticated | withApiHandler(auth) | company | WILDCARD_CORS | NOT VERIFIED |
| API-1583-GET | BATCH-143 | P3 | `/api/sync/snapshots` | GET | authenticated | withApiHandler(auth) | company | WILDCARD_CORS | NOT VERIFIED |
| API-1584-POST | BATCH-144 | P0 | `/api/admin/health-billing/[id]/payments` | POST | admin | withApiHandler(auth) | patientInvoices | WILDCARD_CORS | NOT VERIFIED |
| API-1585-POST | BATCH-144 | P0 | `/api/admin/media-subscriptions/refund` | POST | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-0542-DELETE | BATCH-055 | P0 | `/api/admin/prescriptions/[id]` | DELETE | admin | withApiHandler(auth) | prescription | WILDCARD_CORS | NOT VERIFIED |
| API-0736-GET | BATCH-074 | P0 | `/api/admin/travel-bookings/[bookingId]` | GET | admin | withApiHandler(auth) | booking | WILDCARD_CORS | NOT VERIFIED |
| API-0742-PUT | BATCH-075 | P0 | `/api/admin/travel-users/[userId]` | PUT | admin | withApiHandler(auth) | client, user | WILDCARD_CORS | NOT VERIFIED |
| API-1586-GET | BATCH-145 | P2 | `/api/site/[slug]/me/healthcare` | GET | authenticated | withApiHandler(auth) | appointment, company, labOrder, patient… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1586-PATCH | BATCH-145 | P2 | `/api/site/[slug]/me/healthcare` | PATCH | authenticated | withApiHandler(auth) | appointment, company, labOrder, patient… | BODY_COMPANY_ID_TRUST_RISK, WILDCARD_CORS | NOT VERIFIED |
| API-1587-GET | BATCH-145 | P2 | `/api/site/[slug]/property-insights` | GET | unclassified_or_public | None | company | NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1588-GET | BATCH-145 | P2 | `/api/site/[slug]/travel/bookings/manage` | GET | unclassified_or_public | None | booking | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1588-POST | BATCH-145 | P2 | `/api/site/[slug]/travel/bookings/manage` | POST | unclassified_or_public | None | booking | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1589-POST | BATCH-146 | P0 | `/api/admin/automotive/deals/[offerId]/payments` | POST | admin | withApiHandler(auth) | offerContract | WILDCARD_CORS | NOT VERIFIED |
| API-1590-POST | BATCH-147 | P2 | `/api/site/[slug]/automotive/requests` | POST | authenticated | getServerSession |  | NO_SCHEMA_VALIDATION_DETECTED | NOT VERIFIED |
| API-1591-GET | BATCH-147 | P2 | `/api/site/[slug]/automotive/vehicles` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1592-GET | BATCH-147 | P2 | `/api/site/[slug]/me/automotive/saved` | GET | authenticated | getServerSession | wishlist, wishlistItem | NO_TRY_CATCH | NOT VERIFIED |
| API-1592-POST | BATCH-147 | P2 | `/api/site/[slug]/me/automotive/saved` | POST | authenticated | getServerSession | wishlist, wishlistItem | NO_TRY_CATCH | NOT VERIFIED |
| API-1592-DELETE | BATCH-147 | P2 | `/api/site/[slug]/me/automotive/saved` | DELETE | authenticated | getServerSession | wishlist, wishlistItem | NO_TRY_CATCH | NOT VERIFIED |
| API-0286-GET | BATCH-029 | P0 | `/api/admin/fitness-bookings/[bookingId]` | GET | admin | withApiHandler(auth) | booking | WILDCARD_CORS | NOT VERIFIED |
| API-1593-POST | BATCH-148 | P0 | `/api/admin/fitness-bookings/[bookingId]/payments` | POST | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1594-GET | BATCH-148 | P0 | `/api/admin/fitness-class-schedules/[scheduleId]` | GET | admin | withApiHandler(auth) | booking, fitnessClassSchedule, fitnessMembership | WILDCARD_CORS | NOT VERIFIED |
| API-1594-PUT | BATCH-148 | P0 | `/api/admin/fitness-class-schedules/[scheduleId]` | PUT | admin | withApiHandler(auth) | booking, fitnessClassSchedule, fitnessMembership | WILDCARD_CORS | NOT VERIFIED |
| API-1594-DELETE | BATCH-148 | P0 | `/api/admin/fitness-class-schedules/[scheduleId]` | DELETE | admin | withApiHandler(auth) | booking, fitnessClassSchedule, fitnessMembership | WILDCARD_CORS | NOT VERIFIED |
| API-1595-POST | BATCH-148 | P0 | `/api/admin/fitness-memberships/[id]/payments` | POST | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1236-PATCH | BATCH-115 | P2 | `/api/site/[slug]/fitness/bookings` | PATCH | unclassified_or_public | None | booking, educator | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1596-GET | BATCH-149 | P2 | `/api/site/[slug]/fitness/home` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1597-POST | BATCH-149 | P2 | `/api/site/[slug]/fitness/payments/verify` | POST | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1598-GET | BATCH-149 | P2 | `/api/site/[slug]/fitness/programs/[id]` | GET | authenticated | getServerSession | consumer, courseEnrollment | NO_RATE_LIMIT | NOT VERIFIED |
| API-1599-POST | BATCH-149 | P2 | `/api/site/[slug]/fitness/reviews` | POST | unclassified_or_public | None | booking, gymCheckIn, testimonial | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1600-POST | BATCH-149 | P2 | `/api/site/[slug]/me/fitness/membership` | POST | unclassified_or_public | None | fitnessMembership | NO_AUTH_DETECTED, NO_RATE_LIMIT | NOT VERIFIED |
| API-1601-POST | BATCH-150 | P0 | `/api/admin/deliveries/[deliveryId]/shipment` | POST | admin | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1602-GET | BATCH-150 | P0 | `/api/admin/logistics-settings` | GET | admin | withApiHandler(auth) | company, storeDeliveryConfig | WILDCARD_CORS | NOT VERIFIED |
| API-1602-PUT | BATCH-150 | P0 | `/api/admin/logistics-settings` | PUT | admin | withApiHandler(auth) | company, storeDeliveryConfig | WILDCARD_CORS | NOT VERIFIED |
| API-1603-GET | BATCH-151 | P1 | `/api/logistics/places` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, NO_TRY_CATCH | NOT VERIFIED |
| API-0975-POST | BATCH-096 | P1 | `/api/logistics/track/[trackingNumber]` | POST | unclassified_or_public | None | delivery | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1604-GET | BATCH-152 | P2 | `/api/site/[slug]/booking-info` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1605-GET | BATCH-152 | P2 | `/api/site/[slug]/logistics-info` | GET | unclassified_or_public | None |  | NO_AUTH_DETECTED | NOT VERIFIED |
| API-1606-GET | BATCH-153 | P0 | `/api/admin/offers/[offerId]/documents/[documentId]` | GET | admin | withApiHandler(auth) | auditLog, offerContract | WILDCARD_CORS | NOT VERIFIED |
| API-1607-POST | BATCH-153 | P0 | `/api/admin/offers/[offerId]/request-info` | POST | admin | withApiHandler(auth) | offerContract | WILDCARD_CORS | NOT VERIFIED |
| API-1608-GET | BATCH-153 | P0 | `/api/admin/offers/[offerId]/tenancy` | GET | admin | withApiHandler(auth) | hostelRoom, offerContract | WILDCARD_CORS | NOT VERIFIED |
| API-1608-POST | BATCH-153 | P0 | `/api/admin/offers/[offerId]/tenancy` | POST | admin | withApiHandler(auth) | hostelRoom, offerContract | WILDCARD_CORS | NOT VERIFIED |
| API-0572-PUT | BATCH-058 | P0 | `/api/admin/property/blocks` | PUT | admin | withApiHandler(auth) | hostelBlock, hostelRoom, propertyLease | WILDCARD_CORS | NOT VERIFIED |
| API-0574-POST | BATCH-058 | P0 | `/api/admin/property/deposits` | POST | admin | withApiHandler(auth) | propertyDeposit, propertyLease | WILDCARD_CORS | NOT VERIFIED |
| API-1609-POST | BATCH-154 | P2 | `/api/site/[slug]/me/applications/[offerId]/documents` | POST | authenticated | getServerSession |  | — | NOT VERIFIED |
| API-1610-POST | BATCH-155 | P2 | `/api/lms/announcements` | POST | authenticated | withApiHandler(auth) | courseEnrollment | WILDCARD_CORS | NOT VERIFIED |
| API-1611-GET | BATCH-155 | P2 | `/api/lms/assessments` | GET | authenticated | withApiHandler(auth) | assignmentSubmission, courseAssignment, courseAssignmentQuestion, courseEnrollment | WILDCARD_CORS | NOT VERIFIED |
| API-1611-POST | BATCH-155 | P2 | `/api/lms/assessments` | POST | authenticated | withApiHandler(auth) | assignmentSubmission, courseAssignment, courseAssignmentQuestion, courseEnrollment | WILDCARD_CORS | NOT VERIFIED |
| API-1611-DELETE | BATCH-155 | P2 | `/api/lms/assessments` | DELETE | authenticated | withApiHandler(auth) | assignmentSubmission, courseAssignment, courseAssignmentQuestion, courseEnrollment | WILDCARD_CORS | NOT VERIFIED |
| API-1612-GET | BATCH-155 | P2 | `/api/lms/checkout/status` | GET | authenticated | withApiHandler(auth) | courseEnrollment, customerOrder | WILDCARD_CORS | NOT VERIFIED |
| API-1613-GET | BATCH-155 | P2 | `/api/lms/my-access` | GET | authenticated | withApiHandler(auth) |  | WILDCARD_CORS | NOT VERIFIED |
| API-1160-DELETE | BATCH-109 | P2 | `/api/lms/reviews` | DELETE | unclassified_or_public | None | aIAgent, aIAgentTask, course, user | NO_AUTH_DETECTED, WILDCARD_CORS | NOT VERIFIED |
| API-1614-GET | BATCH-155 | P2 | `/api/lms/submissions` | GET | authenticated | withApiHandler(auth) | assignmentSubmission, courseAssignment, educator | WILDCARD_CORS | NOT VERIFIED |
| API-1614-PATCH | BATCH-155 | P2 | `/api/lms/submissions` | PATCH | authenticated | withApiHandler(auth) | assignmentSubmission, courseAssignment, educator | WILDCARD_CORS | NOT VERIFIED |
| API-1615-GET | BATCH-155 | P2 | `/api/site/[slug]/me/courses` | GET | authenticated | withApiHandler(auth) | company, user | WILDCARD_CORS | NOT VERIFIED |
| API-1615-PATCH | BATCH-155 | P2 | `/api/site/[slug]/me/courses` | PATCH | authenticated | withApiHandler(auth) | company, user | WILDCARD_CORS | NOT VERIFIED |
