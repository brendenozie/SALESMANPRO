# Website Builder Hero Section Audit

## Executive summary

The existing implementation already has one authoritative store-content model: `Company.heroSlides` (`Banner` records) and the Website's `draftConfig` / `publishedConfig` JSON. The audit extended those paths instead of adding another hero table or configuration service.

The main data-flow defect was at the public custom-page route: the loaded store data was not passed to `WebsiteRenderer`, so the published Website config could render without the current store/listing context. Hero slide synchronization also did not preserve all image-role fields consistently, and the Website Builder did not clearly expose a separate supporting image.

Core corrections are implemented and covered by the focused sync lifecycle suite. Production publish/storefront testing against a live Ghuba listing and the complete theme/device matrix were not available, so final acceptance is **not fully certified**.

## Architecture and authoritative data

| Concern | Existing authority / implementation |
|---|---|
| Store hero records | `Company.heroSlides` relation to `Banner` in `prisma/schema.prisma` |
| Website visual config | `Website.draftConfig`, `Website.publishedConfig`, `Website.templateKey` |
| Builder | `components/website-builder/editor/WebsiteBuilderStudio.tsx` |
| Listing selection | `components/website-builder/shared/DestinationSelector.tsx` and `/api/stores/[id]/destinations` |
| Builder-to-store sync | `extractStoreSyncPatchFromWebsiteConfig` / `syncWebsiteConfigToCompany` in `lib/website-builder/store-website-sync.ts` |
| Store-to-builder sync | `syncCompanyToWebsiteConfig` and template migration in the same module |
| Save/publish validation | `lib/website-builder/website-service.ts` and `destination-validator.server.ts` |
| Website config compilation | `lib/website-builder/template-compiler.ts` |
| Public tenant/listing load | `lib/loadStore.ts` |
| Public route | `app/site/[slug]/[...pageSlug]/page.tsx` |
| Shared custom-page hero | `AuthenticTemplateRenderer.tsx` -> `sections/HeroSection.tsx` |
| Ghuba homepage hero | `GhubaLayout/body/components/BannerSlider/BannerSlider.tsx` |

The data path is:

1. The builder's `DestinationSelector` retrieves tenant catalog entries and stores a structured `ContentDestination`; the listing `entityId` remains the relationship key.
2. The Website draft stores section/slide content, theme key, destination, and image-role configuration.
3. Save/publish validates configured destinations. Publishing syncs canonical hero fields back to `Company.heroSlides`.
4. Public `loadStore` loads the company, then tenant-scoped listing rows referenced by hero destinations. `applyWebsiteConfigToStoreData` refreshes listing-backed image/copy without overwriting background or supporting images.
5. The public route passes both published config and loaded store data to `WebsiteRenderer`; the custom page and theme-specific renderers consume those values.

## Image roles and theme behavior

- **Primary product image:** `productImageUrl`, populated from the currently attached marketplace listing's first image when available. It is not the static banner/background field.
- **Background/template image:** legacy `imageUrl`, with `backgroundImageUrl` used by the shared Website hero renderer. Existing theme seed imagery remains compatible.
- **Supporting image:** optional `Banner.secondaryImageUrl` and Website slide `secondaryImageUrl`. It is independent of the listing relationship. Themes with an existing supporting slot keep using that slot; other themes can show an optional shared overlay, which is not rendered until an image is configured.
- **Per-role settings:** each slide can persist independent visibility, fit/crop, position, size, and opacity values for Background, Product, and Supporting. Background can also opt into a separate underlay. The Website Builder always exposes all three roles; theme capabilities choose native-slot versus overlay rendering rather than hiding a role.
- Listing title and description are refreshed when their modes are `listing`; edited/custom copy remains available through the existing slide content.
- CTA text can be customized. With a listing attached, the destination is resolved from the structured listing relationship using the selected theme's destination profile; a manually copied URL does not replace that relationship.
- Ghuba's existing BannerSlider composition uses a foreground listing image and background image, and now also renders a separate supporting image. The shared Website HeroSection renders the image roles in its split, centered, minimal, and slider layouts.

The repository contains both a shared Website hero and theme-specific home-page hero components. Theme hero renderers now bind the new image roles to their existing visual slots without changing their layouts. Browser/device checks have not been run, so visual parity and responsive behavior are not certified.

## Theme-by-theme renderer pass

The active theme hero implementations were reviewed individually rather than forcing every theme into the shared split layout. The visual design and CSS composition were retained; only image-role precedence, editable field targets, and preserved slide data were changed.

| Existing composition | Theme renderers | Role mapping |
|---|---|---|
| Single product image / full-bleed visual | Ecommerce, accessories, baby, bike, book, cake, earphones, gaming, groceries, hardware, honey, meat, peanuts, shoes, furniture, fashion, delivery, automotive, finance, fitness, marketplace, media, nonprofit, portfolio, courses, school, restaurant, bookings, consultancy, events, and company portfolio variants | `productImageUrl` now takes precedence in the theme's existing main image slot; `imageUrl` remains the fallback/template asset. |
| Background plus product card / picture-in-picture / product strip | Glasses, watch, flowers, agrovet | The listing image remains in the existing product-specific slot. `secondaryImageUrl`, when set, replaces the existing background/large visual; otherwise the prior theme image remains. |
| Two-photo grid | Public Speaking and Delivery | Listing-backed `productImageUrl` uses the large primary slot. `secondaryImageUrl` independently uses the supporting slot; absent a configured secondary image, the prior image arrangement/default is preserved. |
| Main portrait plus compact supporting thumbnail | Pets | The listing image uses the main portrait; `secondaryImageUrl` can fill the existing compact supporting slot, which otherwise keeps its theme default. |
| Featured card with side cards | Directory | Listing-backed `productImageUrl` fills the existing feature image; `secondaryImageUrl` can fill the first side-card image. The feature image links to the attached listing detail route. |
| Ambient background plus app mockup | SaaS | `secondaryImageUrl` fills the existing ambient background and the listing-backed `productImageUrl` fills the existing mockup; the primary CTA resolves to the attached listing. |
| Existing specialized product image | Security, Healthcare, Real Estate, Property Management, Services, Travel, Motorcycle, and Ghuba | Existing foreground/product positions are retained and continue to prefer their dedicated product image field; background/template visuals remain separate. |

Before this pass, multiple theme components read only `imageUrl` or preferred it over `productImageUrl`, so attaching a listing could leave its primary image invisible. The Public Speaking and Delivery two-photo grids also treated `productImageUrl` as the supporting image. After the pass, the primary listing image reaches each existing primary slot, while the supported background/supporting slots read `secondaryImageUrl` independently. Marketplace slide normalization now preserves the remaining slide fields—including its structured destination—rather than reconstructing a reduced object. The final Directory, School, Restaurant, Courses 2, and SaaS integrations now bind their existing layouts to these roles; their listing CTAs also use the theme-aware destination resolver where applicable.

This is a renderer/data-binding pass, not a visual redesign. Themes with no native secondary slot use an optional lazy-loaded overlay; an unset supporting role adds no image request. For multi-slide theme heroes, the shared background/supporting layer is only rendered when those role values are consistent across slides, avoiding a stale first-slide overlay during carousel transitions. Authentic homepages use their selected theme's layout; the builder does not expose the generic shared layout selector there. Custom pages continue to use the shared Website hero and its generic layout choices.

The three-role style adapter is now mounted for both the public authentic-theme homepage and the Website Builder's authentic-theme preview. It scopes its DOM matching to the hero section containing the configured role image, applies fit/crop, position, size, and visibility to the theme's existing image/background slot, and only adds the Supporting overlay when that role has no existing rendered slot and the theme uses overlay mode. The adapter does not scan or observe the rest of the storefront after locating that hero section. All 58 registered templates, including `default-site@v1`, now report editable Background, Product, and Supporting roles; unknown template IDs remain unsupported. The capability test verifies registry coverage and the 10 themes with native Supporting slots.

## Severity-ranked findings and before/after evidence

### P1 — Public custom-page renderer lacked loaded store context — fixed

- **Before:** the public route loaded `pageData` but did not pass it as `storeFormData` to `WebsiteRenderer`. Published section slides could therefore miss current tenant data and the attached listing's current image/copy.
- **After:** the route passes `storeFormData={pageData}`, `ghubaData`, category, and variant. `loadStore` also retrieves linked listings by both company ID and referenced IDs.
- **Evidence:** before/after behavior is exercised through the `applyWebsiteConfigToStoreData` lifecycle assertions; route/browser publish behavior still needs live verification.

### P1 — Listing identity and current image could diverge — fixed in the existing flow

- **Before:** website hero data did not consistently preserve the listing relationship and the current listing image separately from its static hero image.
- **After:** the structured destination remains on the hero; a tenant-scoped listing lookup refreshes the primary image and listing copy. A completed lookup with no available listing clears stale primary imagery and falls back to saved hero copy, without removing the background or secondary image.
- **Evidence:** tests cover listing ID retention, dynamic image refresh, role independence, unavailable-listing fallback, and clearing both current and legacy destination references when a listing is removed.

### P2 — Supporting image was not an independent editable/persisted role — fixed

- **Before:** the builder and Company Banner persistence path lacked a consistently separate supporting-image setting.
- **After:** `secondaryImageUrl` is nullable/additive on `Banner`, included in builder upload/media controls, Website compilation/sync, template switching, and the shared/Ghuba renderers. Image fit, position, and visibility controls are available in the Website Builder.
- **Evidence:** lifecycle tests verify independent persistence and theme-switch retention. Prisma Client generation succeeded.

### P2 — Theme switching could discard hero slide content — fixed

- **Before:** template migration could rebuild the home page without retaining the custom hero slides and listing link.
- **After:** the migration carries reusable slide content and structured destinations into the new template while re-resolving routes for that template.
- **Evidence:** lifecycle tests assert custom slide, listing ID, and supporting image retention.

### P2 — Theme visual acceptance remains incomplete

- **Before:** the homepage inspector exposed shared layout variants that did not describe the selected theme's authentic design, and supporting/background roles lacked a consistent editor/rendering fallback.
- **After:** authentic homepages retain the theme-owned design, all three roles remain editable, native supporting slots are preserved, and other themes receive an optional overlay. Shared custom-page heroes apply role fit/position/size/visibility directly.
- The capability map is covered for all 58 registered templates. It is not a visual certification of every theme's native image sizing/cropping behavior; theme components have different markup, and browser validation across themes and breakpoints remains outstanding.

### P3 — Hero destination schema is permissive before service validation

- `HeroSlideItemSchema.destination` remains a generic record for backward compatibility. Save/publish reparses destinations with `ContentDestinationSchema` and performs server validation, but a typed nested schema at the config boundary would improve early error reporting.

## Database, API, and tenant-safety findings

- `Banner` stores `imageUrl`, `productImageUrl`, `secondaryImageUrl`, and structured `destination`; no parallel hero database model was added.
- `Website` stores draft and published JSON separately and records the selected template key.
- The destination catalog uses authenticated store ownership scoping and queries catalog rows by the selected company. Server validation checks listing ownership, availability/publication, and theme compatibility before persistence/publication.
- Public hydration only queries IDs in the current company's hero destinations, and its listing query is constrained by `companyId`. On Ghuba, rows must also meet marketplace publication visibility checks.
- `secondaryImageUrl` is an additive optional Prisma field. Prisma Client was regenerated; no destructive migration/schema rewrite was performed.

## Implemented changes

1. Preserved primary product, supporting, background, and listing roles across Website compile, builder sync, store edit sync, and public hydration.
2. Added an independent supporting-image field to Banner persistence and shared Background/Product/Supporting controls in both Create/Edit Store and Website Builder.
3. Added listing metadata to the selector callback, automatic primary-image/copy hydration, graceful stale/unavailable listing fallback, and theme-profile CTA resolution.
4. Added save/publish destination validation and preserved hero content/destination when switching templates.
5. Passed loaded store and Ghuba context into the public Website renderer.
6. Updated shared and Ghuba hero composition to render supporting imagery and respect image fit/position/visibility.
7. Updated individual theme hero renderers to prefer the listing primary image in their existing image slots and to use independent secondary imagery only where the current composition provides a slot.
8. Preserved structured marketplace destinations through theme slide normalization so existing theme CTA routing continues to use the resolved listing destination.
9. Made the homepage inspector theme-aware, retaining generic layout choices only for shared custom-page heroes while keeping Background, Product, and Supporting controls available across themes.
10. Added theme-aware listing navigation to the existing Directory, School, Restaurant, and SaaS hero actions without changing their visual designs.
11. Added per-role visibility, fit/crop, position, size, and background-layer settings to Website slide config and additive Banner JSON persistence; synchronized those settings through compile, draft/publish, store edit, public hydration, and theme switching.
12. Added a lazy supporting-image overlay for themes without a native slot, and only render shared role layers for carousels when the relevant role settings are consistent across slides.
13. Added lifecycle and normalization assertions for listing relationship, dynamic image, role separation, CTA route resolution, unavailable listing fallback, persistence, reverse sync, and theme switching.
14. Mounted the theme-role adapter in authentic theme preview and the public storefront, kept attached-listing images authoritative in Create/Edit Store, and extended supporting-role fallback to registered themes without a native slot.

## Validation results

| Check | Result |
|---|---|
| `npx prisma generate` | Passed (Prisma Client v5.22.0 generated) |
| `npx prisma validate` | Passed; Prisma reported existing MongoDB relation native-type warnings in unrelated models |
| `npx tsx tests/store-website-sync-lifecycle.test.ts` | Passed: 76 assertions, 0 failures |
| `npx tsx tests/theme-hero-capabilities.test.ts` | Passed: all 58 registered templates and native/overlay support |
| `npx tsx tests/hero-visual-config.test.ts` | Passed: legacy normalization, independent role descriptors, placement, background-layer setting, and opacity clamping |
| `npm run test:theme-ecosystem` | Passed: 53 tests, 0 failures |
| TypeScript `transpileModule` syntax check | Passed for 81 changed TS/TSX files; 0 syntax diagnostics, not semantic type-checking |
| `git diff --check` | Passed; Git emitted only line-ending normalization warnings |
| Targeted TypeScript semantic check | No diagnostics in the 7 changed hero/editor entry files; 2 diagnostics remain in imported `editable-adapters.ts` at lines 535 and 537. This was not a full-project check. |
| Full `npx tsc --noEmit --pretty false` | Not completed: earlier run ran out of heap (approximately 4 GB) and exited 134. |
| ESLint | Not run: ESLint executable is not installed in `node_modules` |
| Live create/edit, publish, Ghuba listing, browser/device matrix, logout/login | Not run; requires configured application/database/browser environment |

## Remaining acceptance work

Before claiming full completion, run an authenticated end-to-end pass with a real Ghuba listing and at least one two-image and one single-image theme. Verify create/edit, upload/remove, save/reload, theme switch/return, publish, listing detail navigation, and desktop/tablet/mobile presentation. Confirm native theme-specific crop/size controls visually and run the frontend typecheck/build in CI.
