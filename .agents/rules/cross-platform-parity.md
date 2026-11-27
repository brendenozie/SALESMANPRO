# Mandatory Cross-Platform Parity Rule (Web → Desktop → Ghuba Flutter Mobile)

> **Scope:** Applies to ALL future autonomous agents and engineers modifying `SalesMan` (Next.js Web/Cloud Platform).

## Non-Negotiable Governance Principle

**No feature, route, database model, or API change on SalesmanPro Web is complete until its impact on BOTH SalesmanPro Desktop (Offline-First Runtime) and Ghuba Flutter Mobile App (Online-First Marketplace) has been evaluated and updated.**

---

## 1. SalesmanPro Desktop Parity Checklist (Offline-First Local Runtime)

Whenever you add or modify any **Class A, B, or C** management route (`app/admin/[slug]/*`, `app/api/admin/*`, `app/api/pos/*`, `app/api/sync/*`) or any synced Prisma model in `prisma/schema.prisma`:

1. **Cloud Sync Contract (`SalesMan`):**
   - Ensure web-originated `create`, `update`, and `delete` operations emit a `SyncChangeLog` entry (via `server/db/prismadb.ts` sync middleware or explicit `appendSyncChange()`).
   - If a new offline-mutable entity or action is added, register its handler in `lib/sync/syncCommandProcessor.ts` and include it in `app/api/sync/bootstrap/route.ts`.
   - Never allow offline operations to falsely mark online-only payment gateways (M-Pesa STK, Paystack, Stripe, PayPal) as confirmed without independent cloud verification.
2. **Desktop Local Runtime (`C:\Users\Brenden\source\repos\SalesmanProDesktop`):**
   - Add a forward-only SQLite migration in `Data/Migrations/` if local schema columns or tables changed.
   - Update or add the corresponding C# Local API endpoint under `Api/` and domain service under `Services/`.
   - Update `Workers/SyncEngineWorker.cs` to push/pull the new entity type and handle its conflict policy.
   - Update the packaged Desktop UI (`wwwroot/` / `desktop-ui/`) so the feature works 100% offline.
3. **Update `contracts/platform-parity-manifest.json`** with the new route/entity/API mapping.

---

## 2. Ghuba Flutter Mobile App Parity Checklist (Online-First Marketplace)

Ghuba Flutter is an **online-first** mobile application (not offline-first). Whenever you add, modify, or remove ANY feature affecting **Ghuba Marketplace** — including:
- `app/ghuba/*` or `app/api/ghuba/*`
- `app/api/site/*` or `app/api/shop/*` or `app/api/search/*`
- `app/api/orders/*`, `app/api/payments/*`, `app/api/webhooks/ghuba/*`
- `app/api/rider/*`, `app/api/driver/*`, `app/api/logistics/*`
- `app/api/benefits/*`, `app/api/loyalty/*`, `app/api/notifications/*`
- `app/api/auth/*` or `marketplaceListings` / `CustomerOrder` / `ListingCapacityPackage` schemas

You **MUST**:
1. Keep existing mobile API response shapes backward-compatible (or bump contract version in `contracts/platform-parity-manifest.json`).
2. Record the required Ghuba Flutter Mobile App update in `contracts/platform-parity-manifest.json` under `ghubaFlutterParityQueue` (or directly apply it in the Ghuba Flutter repository if present in the workspace).
3. Explicitly call out the Ghuba Flutter impact in your final summary / PR description.

---

## 3. Verification Command

Before finishing any Web feature PR, run:
```bash
npx ts-node -r ./scripts/register-paths.js --project tsconfig.worker.json scripts/check-platform-parity.ts
```
