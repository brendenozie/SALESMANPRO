# Directory Structure

Responsibilities, not a file listing. Use `npm run arch:find -- <term>` to locate files.

## Application

| Directory | Responsibility | Depends on |
| --- | --- | --- |
| `app/` | Pages and layouts, one folder per audience. See [ROUTES_AND_MODULES](ROUTES_AND_MODULES.md) | `components/`, `lib/` |
| `app/api/` | HTTP API. About 1,575 route files, more than half under `app/api/admin/` | `lib/`, `server/` |
| `components/` | React UI. `components/site/` holds storefront themes, `components/ghuba/` the marketplace. The root also has many older shared modals | `hooks/`, `contexts/` |
| `lib/` | Domain and infrastructure services, one folder per domain | `server/db/` |
| `server/` | Prisma client, Cloudinary, `server/services/fitnessService.ts`. Most services are in `lib/`, not here | Prisma |
| `hooks/`, `contexts/` | Client hooks and providers (store scope, POS offline, cart) | `lib/` |
| `constant/` | Static configuration. `constant/CATEGORY_MENUS.ts` drives the admin navigation per business category | |
| `types/` | Shared TypeScript types | |
| `prisma/` | The schema, the only definition of data models | |
| `public/` | Static assets and the service worker | |

## Runtime and delivery

| Directory | Responsibility |
| --- | --- |
| `workers/` | BullMQ consumers and the cron loop, separate processes from the web app |
| `dist-worker/` | **Compiled** worker output, tracked in git. Never edit it; edit `workers/` or `lib/` |
| `deploy/`, `docker/` | Release script, nginx, containers |
| `.github/workflows/` | CI gates and deployment |
| `desktop-ui/` | Vite app that packages web admin UI for the desktop runtime. The WPF host is a separate repository |
| `contracts/` | Cross-platform parity manifest |

## Support

| Directory | Responsibility |
| --- | --- |
| `tests/` | Standalone ts-node scripts, no test runner. Many assert on source text rather than behaviour |
| `scripts/` | Operations, migrations, audits. `scripts/architecture/` maintains these docs. Read a script before running it: many write to the database named in the environment |
| `docs/` | Documentation; this set is in `docs/architecture/` |
| `scratch/` | One-off experiments. Not part of the application |
| `storage/` | Runtime files, not source |

## Do not modify without understanding the impact

| Location | Why |
| --- | --- |
| `middleware.ts` | Every host, tenant rewrite and admin API gate |
| `lib/hooks/withApiHandler.ts` | Authentication, tenancy and RBAC for most of the API |
| `lib/auth.ts`, `lib/auth/`, `lib/rbac/`, `lib/route-access/` | All sign-in and access decisions |
| `lib/company-fetcher.ts` | Tenant lookup and its caches, used by every storefront |
| `server/db/prismadb.ts` | Its middleware feeds offline sync |
| `prisma/schema.prisma` | MongoDB has no migrations here; a rename orphans existing data |
| `lib/orders/centralizedCreateOrder.ts`, `lib/pricing/` | Web, POS, WhatsApp and offline orders all use them |
| `lib/payments/` | Settlement, commission and rider ledgers |
| `lib/sync/`, `app/api/sync/` | A versioned protocol used by deployed desktop clients |
| `components/site/BodyComponentMap.tsx`, `components/site/layouts/siteLayoutMap.ts` | Theme registry for every storefront |
| `ecosystem.config.js`, `deploy/deploy-release.sh` | Which workers run in production |

## Naming hazards

- Two versioned payment folders exist: `lib/paymentsv1/` has no importers, `lib/paymentsv2/` is still live. The authority is `lib/payments/`.
- `lib/email/` and `lib/emails/` both exist. `workers/video-transcode-runner.ts` is the live transcode process; `workers/MediaJob.ts` is not deployed.
- Backup files (`routebk.ts`, `* copy.tsx`) sit next to live ones. Next.js serves only `page` and `route` files.
