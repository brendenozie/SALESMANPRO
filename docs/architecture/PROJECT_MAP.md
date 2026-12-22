# Project Map

The first architecture document to read. Verified against code; the commit is recorded in `docs/architecture/.verified.json`. Current counts: `npm run arch:facts`.

## Purpose

SalesmanPro lets a business run its operations, sell online and reach customers from one account. Each business (`Company`) gets an admin dashboard, a themed storefront on a subdomain or custom domain, POS, staff access control, and optional listing on **Ghuba**, the shared marketplace. Industry modules cover schools and online learning, services and bookings, property, restaurants, fitness, healthcare, travel, events, legal and finance, logistics, nonprofit and media.

## Stack

| Concern | Choice |
| --- | --- |
| Web and API | Next.js 15 App Router, React 18, TypeScript |
| Styling | Tailwind 3, class-based dark mode |
| Data | Prisma 5 on MongoDB (a replica set is required for transactions) |
| Auth | NextAuth v4 with JWT sessions |
| Cache and queues | Redis (ioredis), BullMQ |
| Client data | SWR (dominant), React Query (a few files) |
| Media | S3 with CloudFront, some Cloudinary |
| Hosting | PM2 behind nginx on a VPS, deployed by GitHub Actions |

Versions: `package.json`.

## Entry points

| What | Where |
| --- | --- |
| Every web request | `middleware.ts` |
| Root layout, providers | `app/layout.tsx`, `app/providers.tsx` |
| Business dashboard | `app/admin/[slug]/layout.tsx` |
| Customer storefront | `app/site/[slug]/layout.tsx`, `app/site/[slug]/page.tsx` |
| Ghuba marketplace | `app/ghuba/` |
| API routes | `app/api/**/route.ts`, normally wrapped by `lib/hooks/withApiHandler.ts` |
| Background processes | `workers/`, listed in `ecosystem.config.js` |
| Database client | `server/db/prismadb.ts` |
| Desktop UI bundle | `desktop-ui/` |

## Layers

```
Browser / Desktop / Mobile / Webhooks
        |
middleware.ts            host classification, tenant rewrite, admin API gate
        |
app/** pages, app/api/** routes        (withApiHandler: auth, tenant, RBAC, limits)
        |
lib/** domain services                 (orders, payments, rbac, school, ai, ...)
        |
server/db/prismadb.ts -> MongoDB       Redis -> workers/
```

The service layer is a convention, not enforced: many routes query Prisma directly.

## How it starts and runs

- **Development**: `npm run dev` (port 3000). `npm run build:all` generates Prisma, builds Next and compiles workers.
- **Production**: a push to `main` runs `.github/workflows/deploy.yml`, which builds a standalone bundle and releases it with `deploy/deploy-release.sh`. PM2 runs the web cluster and the workers.
- **Scheduled work** runs in the cron loop in `workers/cron-worker.ts`, hosted by `workers/core-workers.ts`.

## Configuration

| File | Controls |
| --- | --- |
| `next.config.js` | Build and headers. **Ignores TypeScript and ESLint errors** |
| `prisma/schema.prisma` | All data models |
| `tsconfig.json`, `tsconfig.worker.json` | App, and workers with tests |
| `ecosystem.config.js` | PM2 processes. `deploy/ecosystem.config.js` is an older, different layout |
| `tailwind.config.js` | Design tokens |
| `contracts/platform-parity-manifest.json` | Web, desktop and mobile contract |
| `docs/architecture/feature-map.json` | Feature definitions used by `lib/features/featureRegistry.ts` |
| `.env.example` | Environment variable names (incomplete, see known issues) |

## Documents

| Document | Answers |
| --- | --- |
| [DIRECTORY_STRUCTURE](DIRECTORY_STRUCTURE.md) | What lives where, what to be careful with |
| [SYSTEM_ARCHITECTURE](SYSTEM_ARCHITECTURE.md) | Request, tenant, worker, media, sync and theme flows |
| [DATABASE_ARCHITECTURE](DATABASE_ARCHITECTURE.md) | Authoritative models, ownership, constraints |
| [ROUTES_AND_MODULES](ROUTES_AND_MODULES.md) | Page and API areas, and what owns them |
| [AUTH_AND_PERMISSIONS](AUTH_AND_PERMISSIONS.md) | Sign-in, sessions, roles, tenant and store access |
| [BUSINESS_LOGIC_AND_INTEGRATIONS](BUSINESS_LOGIC_AND_INTEGRATIONS.md) | Orders, payments, stock, verticals, AI, external services |
| [DEVELOPMENT_STANDARDS](DEVELOPMENT_STANDARDS.md) | Patterns to follow |
| [FEATURE_IMPLEMENTATION_STATUS](FEATURE_IMPLEMENTATION_STATUS.md) | Complete, partial, legacy, unverified |
| [ARCHITECTURE_DECISIONS](ARCHITECTURE_DECISIONS.md) | Why things are the way they are |
| [PROJECT_CHANGELOG](PROJECT_CHANGELOG.md) | Architectural changes and their impact |

Older material: `docs/ARCHITECTURE_MAP.md` keeps useful detail (theme catalogue, change-impact notes) but has stale entries. The root-level `*_AUDIT.md` and `*_REVIEW.md` files are point-in-time reports, not current truth.

## Keeping this current

| Layer | Tool |
| --- | --- |
| Permanent knowledge | These documents |
| Change awareness | `npm run arch:status`: git diff since the verified commit, mapped to affected docs by `docs/architecture/doc-map.json` |
| Task retrieval | `npm run arch:find -- <term>`, then the files it names |
| Validation | `npm run arch:check`, also run on pull requests |
