# SalesmanPro: Agent Guide

Read this first, before any task. SalesmanPro is a multi-tenant business platform (POS, storefronts, the Ghuba marketplace, schools, services, property and more) on Next.js, Prisma and MongoDB. Every business is a `Company`; isolating one company from another is the most important rule in the codebase.

## Workflow

1. Read this file.
2. Read [PROJECT_MAP.md](docs/architecture/PROJECT_MAP.md). It is short and links everything else.
3. Run `npm run arch:status`. It lists what changed since the docs were verified and which docs that affects.
4. Read only the docs for your task (table below). `npm run arch:find -- <term>` locates the models, routes, modules and tests for a term.
5. Open the source files those docs name. **Code wins over docs.** If they disagree, trust the code and fix the doc.
6. Widen the search only when the docs do not cover the task, or the code contradicts them. Do not rescan the repository by default.

| Task | Read | Start in |
| --- | --- | --- |
| Checkout, orders, payments, stock | [BUSINESS_LOGIC](docs/architecture/BUSINESS_LOGIC_AND_INTEGRATIONS.md) sections 1 to 3 | `lib/orders/centralizedCreateOrder.ts`, `lib/payments/syncPayment.ts` |
| Login, roles, access, tenant scope | [AUTH_AND_PERMISSIONS](docs/architecture/AUTH_AND_PERMISSIONS.md) | `middleware.ts`, `lib/hooks/withApiHandler.ts`, `lib/rbac/authorize.ts` |
| Models, relations, queries | [DATABASE_ARCHITECTURE](docs/architecture/DATABASE_ARCHITECTURE.md) | `prisma/schema.prisma`, `server/db/prismadb.ts` |
| Any page or API route | [ROUTES_AND_MODULES](docs/architecture/ROUTES_AND_MODULES.md) | the route's folder under `app/` |
| Ghuba marketplace | [BUSINESS_LOGIC](docs/architecture/BUSINESS_LOGIC_AND_INTEGRATIONS.md) section 4 | `lib/marketplace/`, `app/ghuba/`, `app/api/ghuba/` |
| School and learning | [BUSINESS_LOGIC](docs/architecture/BUSINESS_LOGIC_AND_INTEGRATIONS.md) section 6 | `lib/school/`, `app/school/`, `app/api/school/` |
| Domains, workers, media, sync, themes | [SYSTEM_ARCHITECTURE](docs/architecture/SYSTEM_ARCHITECTURE.md) | see its sections |
| How to write code here | [DEVELOPMENT_STANDARDS](docs/architecture/DEVELOPMENT_STANDARDS.md) | |
| Is this built, partial or legacy? | [FEATURE_IMPLEMENTATION_STATUS](docs/architecture/FEATURE_IMPLEMENTATION_STATUS.md) | |
| Why is it like this? | [ARCHITECTURE_DECISIONS](docs/architecture/ARCHITECTURE_DECISIONS.md) | |
| Before touching risky code | The maintainer's KNOWN_ISSUES file, if it is in `docs/architecture/`. It is git-ignored: never commit it or copy its contents into tracked files | |

## Rules that must not be broken

1. **Tenant scope.** Every query on tenant data filters by a `companyId` that the server authorized (the `withApiHandler` context or `resolveAuthorizedCompany`), never one taken only from the client. When loading by `id`, also match `companyId`.
2. **API routes guard themselves.** Middleware protects only `/api/admin` and `/api/super-admin`. Everything else under `/api` is public unless the handler checks. Use `withApiHandler`.
3. **Create orders through `createOrder`** in `lib/orders/centralizedCreateOrder.ts`. It prices on the server and deducts stock in one transaction. Never trust a client price.
4. **Mark payments complete through `syncAuthoritativePayment`** in `lib/payments/syncPayment.ts`, after the provider has confirmed. Webhooks must verify a signature and fail closed.
5. **One Prisma client**: `server/db/prismadb.ts`. Another instance bypasses offline sync.
6. **Synced models**: `updateMany`, `deleteMany` and `createMany` are not captured for desktop sync. Use single-record writes or call the change log explicitly.
7. **Permissions live in `lib/rbac/`.** Do not add role lists elsewhere.
8. **Cross-platform parity is mandatory**: follow `.agents/rules/cross-platform-parity.md` when changing admin, POS, sync or Ghuba routes or synced models. The desktop and Ghuba mobile apps depend on them.
9. **Never print, log or commit secrets.** Do not open runtime files under `storage/`.
10. **Do not silently reverse a recorded decision.** Add a superseding entry to ARCHITECTURE_DECISIONS first.

## Before you create something new

Search first (`npm run arch:find -- <term>`). This repository has many duplicate, backup and versioned files, so check that the file you are editing is the live one: files named `*bk*`, `*BK*`, `*old*` or `* copy*` are not used.

## Finishing a task

Documentation is part of the task when it changes architecture. Skip it for styling, copy or a contained bug fix.

1. Run `npm run arch:status` and look at "Docs to review".
2. Update only the sections your change made wrong: routes, models, permissions, shared services, integrations or feature status.
3. Add one line to [PROJECT_CHANGELOG](docs/architecture/PROJECT_CHANGELOG.md) for an architectural change, and an entry in ARCHITECTURE_DECISIONS if a decision was made.
4. Fixed something in KNOWN_ISSUES? Remove it there. Found an open problem? Add it there, or tell the maintainer. Never describe an unfixed security problem in a tracked file: this repository is public.
5. Run `npm run arch:check`. It must pass.
6. Run `npm run arch:stamp` only after reviewing **every** doc that `arch:status` lists. Stamping resets change detection for everyone.

Type errors do not fail the build (`next.config.js` ignores them), so check the files you touched yourself. A full `tsc --noEmit` runs out of memory at Node's default heap size; raise it with `--max-old-space-size`.
