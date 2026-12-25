# Development Standards

The patterns to follow for new code. Older code does not always match; do not refactor working code just to conform.

## Naming and placement

- Components in PascalCase; hooks start with `use`; services in camelCase inside `lib/<domain>/`; API folders kebab-case.
- Business logic belongs in `lib/<domain>/`, not in route files or components.
- Edit the live file. Never create a renamed or backup copy (`*bk*`, `* copy*`, a second route file); git keeps history.

## API routes

```ts
export const POST = withApiHandler(
  async (req, context) => {
    const parsed = await parseJsonBody(req, schema);
    if (!parsed.success) return parsed.response;
    // Use the authorized company from the context, never one from the body.
    // Call a lib service.
    return formatResponse(true, data, "Created", 201);
  },
  { requiredPermissions: ["..."], requireIdempotency: true },
);
```

| Need | Use |
| --- | --- |
| Wrapper | `lib/hooks/withApiHandler.ts` |
| Validation | Zod through `lib/api/parseBody.ts` |
| Look at a body before the handler reads it | `peekJsonBody` in the same file. Never `request.clone()`: on Node 22 the original can become unreadable |
| Response | `lib/formatResponse.ts`: `success`, `data`, `message`, `error`, `meta`, `requestId` |
| Cache | `lib/cache.ts` |
| Locks and idempotency | `lib/idempotency.ts`, `lib/lock/distributed-lock.ts` |
| Rate limits | `lib/rate-limit.ts` tiers |

- Write real schemas. `z.object({}).passthrough()` appears in many routes and validates nothing.
- In Next.js 15 `params` is a promise. The wrapper awaits it; unwrapped handlers must do so.
- Keep response shapes backward compatible. Desktop and mobile clients in the field depend on them.
- Return safe messages; log details on the server without personal data or secrets.

## Database

- Import `server/db/prismadb.ts`. Do not call `new PrismaClient()`.
- Scope by `companyId`, including when finding by `id`.
- Use `select`, especially on `Company` and `marketplaceListings`, and paginate lists.
- Use transactions for multi-record invariants and guarded updates (`updateMany` with a condition) for counters.
- Mind sync on bulk writes: [DATABASE_ARCHITECTURE](DATABASE_ARCHITECTURE.md).

## Security

- Server-side checks decide access; hidden UI is not protection.
- No fallback values for secrets. Fail when one is missing.
- Never put a secret in a `NEXT_PUBLIC_` variable: it ships to browsers.
- Compare signatures with a timing-safe function.
- New environment variables go in `.env.example` with a placeholder.

## UI

- Tailwind only, mobile first, with `dark:` variants. Tokens: `tailwind.config.js`.
- Fetch client data with SWR. Do not add React Query to new areas.
- Handle loading, empty and error states. Give interactive elements labels and keyboard support.
- Storefront work must respect the active theme. Shared changes affect every theme, so run `npm run test:theme-ecosystem`.
- Admin navigation entries belong in `constant/CATEGORY_MENUS.ts`, with a matching policy in `lib/rbac/routePolicies.ts`.

## Testing

Tests are ts-node scripts run one at a time by `npm run test:<name>`; there is no single command for all of them. `npm test` runs only the WhatsApp integration test.

| Changed | Run |
| --- | --- |
| Roles, permissions | `npm run test:staff-rbac` |
| Route access | `npm run test:route-access` |
| Admin pages | `npm run check:admin-pages`; `npm run test:admin-pages` needs a disposable local MongoDB |
| API routes | `npm run audit:api` |
| Payment confirmation, escrow | `npm run test:payment-bypass` |
| Seller payouts | `npm run test:payout-eligibility` |
| Store balances and withdrawals | `npm run test:double-payout` (needs a local MongoDB replica set in `TEST_DATABASE_URL`) |
| Articles, comments, newsletter, writers | `npm run test:blog` (same database setting) |
| Videos, galleries, podcasts, paid content, memberships, tasks | `npm run test:media-business` (same database setting) |
| Online courses: buying, learning, marking, certificates, instructors | `npm run test:online-courses` (same database setting; takes a pattern such as `"^C"`) |
| Gyms: memberships, classes, sessions, payments, roles | `npm run test:fitness-business` (same database setting; takes a pattern such as `"^C"`) |
| Dealerships: vehicles, leads, deals | `npm run test:automotive-business` (same database setting) |
| POS M-Pesa, cash and paybill payments | `npm run test:pos-till` (same database setting) |
| Sync, POS offline | `npm run test:offline-first` |
| Hosts and domains | `npm run test:domain` |
| Ghuba orders | `npm run test:ghuba-fulfillment` |
| Themes | `npm run test:theme-ecosystem` |
| Docs | `npm run arch:check` |

Some tests read source text, so they can pass while behaviour is broken. For money, stock and access changes, exercise the behaviour. Check whether a test writes to the configured database before running it.

## Deployment

- A push to `main` deploys to production. CI runs the theme gate and compiles workers, but **the web build ignores type errors**.
- A new worker needs an entry in the root `ecosystem.config.js` and in `deploy/deploy-release.sh`, or it will not run.
- Cross-platform changes: `.agents/rules/cross-platform-parity.md`.
