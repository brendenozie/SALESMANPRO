# System Architecture

Access rules are in [AUTH_AND_PERMISSIONS](AUTH_AND_PERMISSIONS.md); domain flows are in [BUSINESS_LOGIC_AND_INTEGRATIONS](BUSINESS_LOGIC_AND_INTEGRATIONS.md).

## 1. Overview

```mermaid
flowchart LR
  subgraph Clients
    W[Web browser]
    D[Desktop, offline-first]
    M[Ghuba mobile, online-first]
    P[Payment, WhatsApp and SMS providers]
  end
  W & D & M & P --> N[nginx] --> MW[middleware.ts]
  MW --> PG[Pages and layouts]
  MW --> API[API routes]
  PG & API --> L[lib domain services]
  L --> DB[(MongoDB via Prisma)]
  L --> R[(Redis)]
  L --> S3[S3 and CloudFront]
  R --> WK[PM2 workers] --> DB
  L & WK --> EX[Payments, AI, messaging, social, eTIMS]
```

Server components load data directly through `lib/`. Client components call `/api`, mostly with SWR.

## 2. API request lifecycle

```mermaid
sequenceDiagram
  participant C as Client
  participant M as middleware.ts
  participant H as withApiHandler
  participant R as Route handler
  C->>M: request
  M->>M: set request id and host kind
  alt /api/admin or /api/super-admin
    M->>M: require a JWT and a suitable role
  end
  M->>H: pass through
  H->>H: CORS, session, rate limit, role
  H->>H: authorize tenant, load RBAC, check permissions and store scope
  H->>H: route access policy, idempotency, content type
  H->>R: context with user, company and authorization
  R-->>C: JSON, or timeout, or mapped Prisma error
```

The wrapper is `lib/hooks/withApiHandler.ts`. Its defaults: authentication on, tenant required for `/api/admin` (except setup), 15 second timeout. **Middleware does not protect other API paths**, so an unwrapped handler is public.

## 3. Tenant and domain resolution

```mermaid
flowchart TD
  H[Host header] --> K{classifyHost}
  K -->|hub| HUB[Marketing site and app routes]
  K -->|auth| A[Sign-in host]
  K -->|ghuba| G[Served by app/ghuba, store URLs redirect to /ghuba/store]
  K -->|store_subdomain| S[Rewrite to /site/slug]
  K -->|custom_domain| CD[Rewrite to /site/host]
  S & CD --> F[findCompanyCached] --> CO[Company]
```

- Host rules: `lib/auth/domain.ts`. Tenant helpers: `lib/tenant/`.
- `findCompanyCached` in `lib/company-fetcher.ts` accepts a slug, domain or id, and layers React cache, Redis or memory, and `unstable_cache`. After changing a company call `revalidateCompanyCache`, or storefronts stay stale for up to 10 minutes.
- Custom domain certificates: `workers/domain-ssl-worker.ts`.

**Isolation is by application code only.** All companies share one database, with no row-level enforcement. Three layers provide it: the wrapper authorizes the company, `lib/auth/tenantScope.ts` builds filters, and each query must include `companyId`. Stores and branches are `CompanyLocation` records inside a company; store scope is part of the RBAC context.

## 4. Authentication flow

Sign-in happens on the auth host. A 300-second handover token (`lib/auth/handover.ts`) then creates a session on the storefront or custom domain, because cookies cannot cross domains. Desktop and mobile send the session token as a Bearer header.

## 5. Database access

One client, `server/db/prismadb.ts`, with middleware for query timing and offline change capture. Multi-step writes use `prisma.$transaction`. Contended operations also take a Redis lock (`lib/lock/distributed-lock.ts`, `lib/idempotency.ts`).

## 6. Storefront rendering and themes

```mermaid
flowchart LR
  P[app/site/slug/page.tsx] --> LS[lib/loadStore.ts] --> T[resolveCanonicalTemplate]
  T --> B[BodyComponentMap] --> TH[Theme components]
  WB[Website.publishedConfig] --> TH
  P --> LY[Header and footer layout map]
```

- The registry is `lib/website-builder/template-registry.ts`; components are mapped in `components/site/BodyComponentMap.tsx` and `components/site/layouts/siteLayoutMap.ts`.
- Builder settings are published to `Website.publishedConfig` through `lib/website-builder/website-service.ts` and override theme defaults.
- The layout revalidates every 300 seconds and applies the subscription check with a 7-day grace period.
- The admin theme and navigation are separate: `components/AdminLayout.tsx` with `constant/CATEGORY_MENUS.ts`.

## 7. Background jobs

Producers enqueue to BullMQ; PM2 processes consume. The deployed set comes from the root `ecosystem.config.js`, started by `deploy/deploy-release.sh`.

| Process | Work |
| --- | --- |
| `workers/core-workers.ts` | Email, notifications, outreach, analytics, observability, domain SSL, and the cron loop |
| `workers/whatsapp-worker.ts` | WhatsApp messages |
| `workers/ai-job-worker.ts` | AI generation jobs |
| `workers/ai-workforce-worker.ts` | Autonomous AI agents |
| `workers/mascot-task-worker.ts` | Selly assistant tasks |
| `workers/video-transcode-runner.ts` | Video transcoding |
| `workers/backup-worker.ts` | Tenant backups |

`workers/cron-worker.ts` schedules blog publishing, benefit and event expiry, booking reminders, travel, fitness, finance, rent automation, vertical reminders and package renewals. `app/api/cron/` holds HTTP-triggered equivalents.

**Not deployed**: `workers/dispatch-worker.ts`, `workers/social-worker.ts` and `workers/MediaJob.ts` have producers but no PM2 process.

## 8. Media

`lib/media/centralMediaService.ts` is the central service and `lib/media/unifiedUploadEngine.ts` the upload path to S3, served by CloudFront. Video is queued for transcoding. Cloudinary (`server/cloudinary.ts`) remains for some assets. Details: `docs/architecture/media-entertainment-system-map.md`.

## 9. Desktop, mobile and offline

```mermaid
sequenceDiagram
  participant D as Desktop
  participant S as /api/sync
  participant P as syncCommandProcessor
  participant L as SyncChangeLog
  D->>S: register device, bootstrap
  D->>S: push operations with idempotency keys and a signed offline grant
  S->>P: process each once
  P->>P: createOrder, stock ledger, other handlers
  P->>L: append change with company sequence
  D->>S: pull since sequence, then acknowledge
```

- Web-originated writes reach the change log through the Prisma middleware `lib/sync/prismaSyncMiddleware.ts`. It covers eight models and single-record writes only.
- Conflicts are recorded and resolved through `app/api/sync/conflicts/route.ts`.
- Browser POS has its own offline queue: `contexts/POSOfflineContext.tsx` and `lib/pos/offline/`.
- **Desktop** is a WPF host in a separate repository that serves the `desktop-ui/` bundle against a local database. **Ghuba mobile** is a separate Flutter app and is online-first. Neither is in this repository, so their internals are not verified here. The contract is `contracts/platform-parity-manifest.json`.

## 10. External integrations

Payment providers, AI, WhatsApp, email, SMS, social, maps, KRA eTIMS and access-control hardware are listed in [BUSINESS_LOGIC_AND_INTEGRATIONS](BUSINESS_LOGIC_AND_INTEGRATIONS.md) section 12.
