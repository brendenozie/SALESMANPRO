# SALESMANPRO SOCIAL MEDIA & DISTRIBUTION AUDIT

**Audit Date:** 2026-11-13  
**Scope:** Social OAuth, Token Security, Platform Adapters, Decoupled Blog Distribution, and Newsletters.

---

## 1. Existing Social Infrastructure Assessment

SalesmanPro's `lib/social/` subsystem is production-grade for core commerce social marketing:
- **Token Security:** `lib/social/socialCrypto.ts` uses AES-256-GCM encryption (`accessTokenEncrypted`, `accessTokenIv`, `accessTokenTag`) and never returns tokens in `getConnectedAccounts()`.
- **Queue & Retry:** `app/api/social/publish/route.ts`, `app/api/social/publish/[id]/retry/route.ts`, and `lib/social/queue/socialQueue.ts` use BullMQ for asynchronous scheduled/immediate delivery with per-destination `SocialPublication` records.
- **Verified Adapters:** `facebookAdapter`, `instagramAdapter`, `tiktokAdapter`, `youtubeAdapter` (verified by `npm run test:social`).

### Pre-Remediation Gaps
1. `SocialPlatform` enum only supported `FACEBOOK`, `INSTAGRAM`, `TIKTOK`, `YOUTUBE` — missing `LINKEDIN`, `X`, and `WHATSAPP`.
2. `SocialMediaPost` had `productId` and `campaignId` but no `blogId` relation.
3. No workflow existed to distribute a published blog article to social channels with independent per-platform tracking and manual-share fallback.

---

## 2. Implemented Distribution Upgrades

- **New Platform Adapters:** Added `lib/social/adapters/linkedinAdapter.ts`, `lib/social/adapters/xAdapter.ts`, and `lib/social/adapters/whatsappAdapter.ts`, registered in `SocialPlatformRegistry` (`lib/social/adapters/index.ts`), with `PLATFORM_LIMITS` updated in `lib/social/types.ts`.
- **Decoupled Blog Distribution:** Added `lib/blog/distributionService.ts` and `POST /api/admin/[slug]/blogs/[id]/distribute`:
  - Only `APPROVED`, `PUBLISHED`, or `UPDATED` articles can be distributed.
  - Website publishing and social publishing remain strictly decoupled: each connected platform receives its own `SocialPublication` record with independent `status`, `error`, and `retryCount`.
  - When a platform account is not connected via OAuth, the service returns `MANUAL_REQUIRED` with an official intent/share URL rather than failing or scraping.

---

## 3. Newsletter & Audience Communication

- **Pre-Remediation:** `NewsletterSection.tsx` components in both `components/site/` and `components/website-builder/sections/` were non-functional UI stubs (`console.log` / `toast.success` only).
- **Implemented:**
  - Added `NewsletterSubscriber` and `NewsletterCampaign` models to `prisma/schema.prisma`.
  - `lib/blog/newsletterService.ts` links subscribers to existing `Client` or `Consumer` records by email without duplicating customer identities, records `consentRecordedAt` and `consentSource`, and dispatches campaigns through `EmailService` (`lib/email/emailService.ts`).
  - Added `POST /api/site/[slug]/newsletter/subscribe`, `GET/POST /api/site/[slug]/newsletter/unsubscribe`, and `GET/POST /api/admin/[slug]/newsletter`, and wired both `NewsletterSection` components to the live subscribe endpoint.

