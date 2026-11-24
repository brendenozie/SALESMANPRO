# SalesmanPro Infrastructure — AWS Migration Feasibility, Cost Optimization & Scalability Audit

> **Audit Type:** Read-Only Investigation, Cost-Benefit Analysis & Architecture Planning  
> **Audit Date:** 2026-11-24  
> **Target Ecosystem:** SalesmanPro SaaS, Ghuba Marketplace, Tulivu Apps & 56 Vertical Storefront Themes  
> **Production Host Audited:** `161.97.149.171` (Contabo VPS, `server-01`, `ALL_IN_ONE`)  
> **Status:** **PLANNING ONLY — ZERO PRODUCTION CHANGES EXECUTED**

---

## 1. Executive Summary (Management Brief)

### Bottom-Line Verdict: **NO-GO on Full Immediate AWS Migration → GO on Hybrid Optimization + Selective AWS Consolidation**

An evidence-based audit of the SalesmanPro codebase (`prisma/schema.prisma`, `ecosystem.config.js`, `deploy/`, `.github/workflows/deploy.yml`), public DNS records, and live read-only production telemetry (`GET https://salesmanpro.store/api/health` on `2026-11-24T00:24:13Z`) reveals two decisive facts:

1. **SalesmanPro is ALREADY operating a Hybrid Contabo + AWS architecture.** Amazon S3 (`tulivuappsbucket` in `eu-north-1`), Amazon CloudFront (`dozi4r4ug9739.cloudfront.net`), and Amazon SES + SNS (`eu-north-1`, verified in SPF TXT records) are already integrated and active for media uploads, database backup targets, CDN delivery, and multi-tenant email.
2. **Migrating compute and MongoDB off the Contabo VPS to AWS today would increase monthly hosting costs by 3x to 15x with zero immediate user-facing benefit**, while the current VPS is running at **4.5% CPU** and **20.8% RAM** utilization.

However, the audit uncovered **two urgent operational risks** on the current VPS that require immediate remediation *before* any cloud migration is considered:
- **Disk Exhaustion Warning (`85.3%` full):** Live telemetry reports `server.status: "WARNING"` with `diskUsagePercent: 85.3`.
- **Backup Failure (37-day gap):** Live telemetry reports `lastSuccessfulBackup: "2026-10-18T16:18:32.436Z"` — automated MongoDB backups have not succeeded for **37 days**, and `lib/backup/engine/backupEngine.ts` loads all 478 Prisma models into a single in-memory JSON buffer inside a `768 MB` heap worker, creating an inevitable OOM failure mode as data grows.

### Direct Answers to Management Questions

| Management Question | Evidence-Based Answer |
| :--- | :--- |
| **Should we migrate to AWS?** | **Not fully today.** Retain the primary application and MongoDB on the optimized VPS while keeping and hardening AWS S3, CloudFront, and SES. Defer full compute/DB migration to AWS until a concrete growth or SLA trigger is reached. |
| **Why?** | Live VPS CPU is **4.5%** and RAM is **20.8%** (~6.5–7 GB used on an estimated 32 GB VPS costing ~$15–$35/mo). Equivalent AWS EC2 compute + EBS + egress costs **$110–$175/mo** (Minimal) or **$240–$420/mo** (Balanced) — a 4x–15x cost increase for identical capacity. |
| **What would we gain on AWS?** | Elastic horizontal scaling, native IAM/VPC isolation, managed EBS snapshots, CloudWatch alarms, ACM wildcard TLS, closer regional latency if deploying in `af-south-1` (Cape Town, ~60–85ms from Nairobi vs ~145–165ms to EU), and enterprise SLA credibility. |
| **What would we lose on AWS?** | Extremely low fixed-cost compute/RAM/bandwidth economics (Contabo includes ~32 TB transfer vs AWS's `$0.09/GB` egress), zero NAT/ALB/IPv4 tax, and single-box operational simplicity. |
| **What would migration cost?** | **One-time engineering & validation effort:** ~80–140 engineering hours (2–4 weeks) + ~$50–$150 in parallel staging/cutover AWS spend. |
| **What would monthly hosting cost?** | **Current Hybrid (VPS + S3/CF/SES):** Est. **~$25–$55/mo** (unverified invoice). **Minimal AWS:** **~$122–$152/mo**. **Balanced AWS:** **~$265–$340/mo**. **Growth AWS:** **~$680–$1,150/mo**. **Optimized Hybrid (Recommended):** **~$35–$75/mo**. |
| **Would we save money? How much?** | **No.** Full AWS migration would **cost +$90 to +$300/mo more** today (+$1,080 to +$3,600/yr) at current utilization. Optimizing the existing Hybrid setup saves ~$1,500–$3,500/yr over premature AWS migration. |
| **What architecture should we choose?** | **Now (0–10x scale):** **Scenario 5 (Optimized Hybrid)** — Hardened Contabo VPS + Cloudflare Free DNS/Proxy + AWS S3/CloudFront + AWS SES + `mongodump` streaming backups to S3. **At >10x scale:** **Architecture B (Balanced AWS EC2 + Self-Managed MongoDB on dedicated EC2)**. |
| **What AWS services do we actually need?** | **Required now:** S3 (media + backups), CloudFront (media CDN), SES + SNS (transactional/tenant email), IAM (scoped least-privilege keys), AWS Budgets. **Future (if migrating compute):** EC2 (`t4g`/`m7g`), EBS `gp3`, VPC, Security Groups, Systems Manager Parameter Store. |
| **What should remain on existing infrastructure?** | Next.js cluster (`salesmanpro`), PM2 background workers, local MongoDB 7.0 (`rs0`), local Redis, and Nginx reverse proxy — until scale or SLA requirements justify separation. |
| **What should migrate/harden first?** | 1) Fix disk usage (`85.3%`) & broken MongoDB backups (`mongodump` → S3 with lifecycle rules); 2) Put Cloudflare (Free) in front of Hostinger DNS for DDoS/WAF/edge caching; 3) Remediate critical API security defects (`SEC-001`–`SEC-010`). |
| **What should NOT migrate?** | Do **NOT** migrate MongoDB to **Amazon DocumentDB** (incompatible with Prisma MongoDB transactions/7.0), do **NOT** adopt **EKS/Kubernetes**, **Fargate**, **NAT Gateways**, **ElastiCache** (at 12.35 MB Redis usage), or **Amazon Bedrock/GPU hosting**. |
| **What is the biggest risk?** | **Operational/Data Loss Risk today:** 85.3% disk fill + 37-day backup outage + 10 critical unauthenticated API routes (`API_SECURITY_AUDIT.md`). **Migration Risk:** Custom tenant domain SSL (`domain-ssl-worker.ts` writes local Certbot/Nginx files) breaks under multi-node AWS load balancers without architectural redesign. |
| **What is the best time to migrate?** | After completing API security hardening, fixing backups/disk, decoupling `domain-ssl-worker` (e.g., Cloudflare for SaaS or Caddy/shared cert store), and reaching sustained commercial scale. |
| **What growth level justifies migration?** | Sustained **>60% CPU or >70% RAM** on VPS, **>500 active paying tenants** or **>50 RPS sustained**, enterprise SLA contracts requiring multi-AZ HA, or monthly infrastructure revenue comfortably supporting **$300+/mo** in cloud spend (<5% of MRR). |

---

## 2. Phase 1 — Complete Current Infrastructure Discovery

### 1.1 VPS Infrastructure Inventory

*Evidence sources: `GET https://salesmanpro.store/api/health` (`2026-11-24T00:24:13Z`), `.env`, `.env.example`, `deploy/`, `.github/workflows/deploy.yml`, `docs/integrations/PRODUCTION_DEPLOYMENT.md`, `docs/deployment/EDUCATION_SEPARATION_PRODUCTION_DEPLOYMENT_REPORT.md`, and public `nslookup` DNS queries.*

| Attribute | Verified / Observed Value | Verification Status |
| :--- | :--- | :--- |
| **VPS Provider** | Contabo (`VPS_IP` in `.env.example`, `PRODUCTION_DEPLOYMENT.md`) | **Verified** |
| **Public IP Address** | `161.97.149.171` (`salesmanpro.store` & `ghuba.shop` A records) | **Verified** |
| **Number of Servers** | 1 (`server-01`, `serverRole: "ALL_IN_ONE"`) | **Verified** |
| **VPS Plan & Monthly Pricing** | Likely Contabo Cloud VPS 20/30 (est. `$12–$28/mo`) | **UNVERIFIED** (Invoice / Contabo panel needed) |
| **Server Location** | Contabo EU datacenter (IP `161.97.x.x` is Contabo GmbH, Germany) | **Verified (ASN/Geo)** |
| **Operating System & Node** | Linux (`Ubuntu 22.04/24.04` per `bootstrap-server.sh`), Node.js `v20.20.2` | **Verified** |
| **Kernel Version / CPU Model** | Not exposed via `/api/health` | **UNVERIFIED** (Requires SSH `uname -a`, `lscpu`) |
| **CPU Allocation & Utilization** | Live CPU: **`4.5%`**, `loadAvg1m: 0.76`, `eventLoopLagMs: 0ms` | **Verified (Live Snapshot)** |
| **RAM Allocation & Utilization** | Live RAM: **`20.8%`**. Two `salesmanpro` PM2 instances observed at `2.7 GB` + `2.6 GB` (`5.3 GB`) on `2026-11-16`; implies **~24–32 GB total RAM** | **Utilization Verified / Total Inferred** |
| **Disk Capacity & Utilization** | Live Disk: **`85.3%` (`status: "WARNING"`)**. Total/type/IOPS unverified | **Utilization Verified / Capacity Unverified** |
| **Network Bandwidth / Transfer** | Contabo standard plans include 32 TB outbound; actual usage unverified | **UNVERIFIED** |
| **Private Networking** | None (single node; all inter-service calls over `127.0.0.1`) | **Verified** |
| **Firewall & SSH Configuration** | UFW (`22`, `80`, `443` in `bootstrap-server.sh`); GitHub Actions deploys via **SSH port `2222`** (`deploy.yml`) with `ed25519` key | **Verified** |
| **Reverse Proxy** | Nginx (`deploy/nginx-app-server.conf`), `client_max_body_size 64M`, `limit_req` 50r/s, gzip enabled, `server_tokens off` | **Verified** |
| **SSL Certificate Management** | Let's Encrypt via Certbot + `workers/domain-ssl-worker.ts` (uses `sudo -n certbot` and writes `/etc/nginx/sites-available/<domain>.conf`) | **Verified** |
| **DNS Provider** | **Hostinger DNS** (`horizon.dns-parking.com`, `orbit.dns-parking.com` for `salesmanpro.store`; `athena`/`apollo.dns-parking.com` for `ghuba.shop`). **Cloudflare is NOT currently active on apex domains.** | **Verified (`nslookup`)** |
| **Email Infrastructure** | **Amazon SES** (`eu-north-1`, `DEFAULT_EMAIL_PROVIDER=AWS_SES`, SNS topic configured) + Hostinger MX (`mx1/mx2.hostinger.com`). SPF: `v=spf1 include:_spf.mail.hostinger.com include:amazonses.com ~all` | **Verified (`nslookup` + `.env`)** |
| **Object Storage & CDN** | **Amazon S3** (`tulivuappsbucket`, `eu-north-1`) + **Amazon CloudFront** (`dozi4r4ug9739.cloudfront.net`) + legacy Cloudinary fallback | **Verified (`.env` + `next.config.js`)** |
| **Backup Infrastructure** | `backup-worker` → Prisma JSON dump → Gzip + AES-256-GCM → S3 `tulivuappsbucket/backups/production/mongodb`. **CRITICAL: Last successful backup was `2026-10-18` (37 days ago).** | **Verified (Live `/api/health`)** |
| **Server Monitoring** | Custom `observability-worker` (20s heartbeat to MongoDB `MonitoringServer`, alert rules) + Sentry (`@sentry/nextjs`) | **Verified** |
| **Current Bottlenecks** | 1) **Disk at `85.3%`** (imminent disk-full risk); 2) Next.js PM2 processes at `2.6–2.7 GB` each near `2800M` restart cap; 3) Stale backups (37 days); 4) No edge WAF/DDoS proxy | **Verified** |
| **Provisioning Assessment** | **CPU & RAM are significantly overprovisioned (~80% RAM headroom, ~95% CPU headroom); Disk is underprovisioned/unpruned (`85.3%` used).** | **Verified** |

### 1.2 Running Services & Processes Inventory

*Note: `ecosystem.config.js` defines 12 PM2 apps (13 processes total), whereas `deploy/deploy-release.sh` reloads 9 of them (`mascot-task-worker`, `notification-worker`, and `outreach-worker` are defined in `ecosystem.config.js` but omitted from the reload loop in `deploy-release.sh` lines 95 & 131). Additionally, `workers/` contains 6 other worker files (`analytics-worker.ts`, `dispatch-worker.ts`, `email-worker.ts`, `MediaJob.ts`, `reconcileOrders.ts`, `social-worker.ts`) not currently registered in `ecosystem.config.js`.*

| Service | Purpose | Location | Dependencies | Resource Consumption | Persistence | Criticality | Current Scaling | Failure Impact | AWS Replacement | Cheaper / Self-Managed Alt | Migration Complexity |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`salesmanpro` (Next.js 15.1.11)** | Web SSR, 56 vertical themes, 1,383 API routes, webhooks, auth | VPS PM2 cluster (2 instances, port 3000) | MongoDB, Redis, S3/CF, SES, AI/Payment APIs | **~2.6–2.7 GB RAM/instance** (`5.3 GB` total), <5% CPU | Stateless (except `/shared/uploads` symlink) | **Critical (Tier 0)** | PM2 cluster (2x); `nginx-loadbalancer.conf` ready | Total platform outage | EC2 (`t4g`/`m7g`) or ECS Fargate | EC2 + PM2 (cheapest) | **Low–Medium** |
| **MongoDB 7.0 (`rs0`)** | Primary multi-tenant DB (478 models, 17,189-line Prisma schema) | VPS `systemd` (`127.0.0.1:27017`) | Local disk, replica set `rs0` for `$transaction` | Est. 0.5–2 GB RAM, primary disk I/O (exact size unverified) | **Strict (ACID)** | **Critical (Tier 0)** | Single-node `rs0` (vertical only) | Total platform outage | MongoDB Atlas on AWS (NOT DocumentDB) | Self-managed MongoDB on EC2 + EBS `gp3` | **High** (data cutover) |
| **Redis 6/7** | Cache (`lib/cache.ts`), rate-limit sync, distributed locks, BullMQ broker | VPS `systemd` (`127.0.0.1:6379`) | Local RAM/disk (AOF/RDB) | **12.35 MB RAM**, 11 clients (live `/api/health`) | Semi-persistent (BullMQ queues) | **High (Tier 1)** | Single instance; in-memory fallback for cache | Queues halt; cache/rate-limit degrade to per-process | Amazon ElastiCache (Valkey) | Self-managed Redis on EC2 (saves `$15–$50/mo`) | **Low** |
| **Nginx** | Reverse proxy, TLS termination, rate limiting (50r/s), gzip, custom domains | VPS `systemd` (ports 80/443) | Certbot certs, `salesmanpro:3000` | <50 MB RAM, <1% CPU | Config + Let's Encrypt certs | **Critical (Tier 0)** | Single edge proxy | Total ingress outage | ALB + ACM (or CloudFront) | Nginx on EC2 + Cloudflare | **Medium** (custom domains) |
| **`ssl-worker`** | Automated Let's Encrypt issuance & per-tenant Nginx `.conf` generation | VPS PM2 fork (`300M` cap) | MongoDB, Redis lock, `sudo certbot`, Nginx | <100 MB RAM, idle most of time | Writes `/etc/letsencrypt` & `/etc/nginx` | **Medium (Tier 2)** | Single instance w/ Redis lock | New custom domains fail SSL | ACM + CloudFront SaaS Manager | Cloudflare for SaaS (100 free custom hostnames) | **High** (host-coupled) |
| **`whatsapp-worker`** | BullMQ consumer for Meta WhatsApp webhooks & AI commerce bot | VPS PM2 fork (`700M` cap) | Redis, MongoDB, Meta Graph API, AI APIs | ~150–300 MB RAM, bursty I/O | Stateless (state in Mongo/Redis) | **High (Tier 1)** | Concurrency 10 | WhatsApp orders & replies stall | ECS / EC2 worker node | Keep on EC2 PM2 | **Low** |
| **`ai-job-worker`** | Long-running AI studio, copy, image & translation BullMQ jobs | VPS PM2 fork (`700M` cap) | Redis, MongoDB, Gemini/Groq/OpenAI | ~150–300 MB RAM, I/O-bound | Stateless | **Medium (Tier 2)** | Concurrency 5 | Async AI generation stalls | EC2 / SQS+Lambda | Keep on EC2 PM2 | **Low** |
| **`ai-workforce-worker`** | Autonomous 28-agent marketing, pricing & research tasks | VPS PM2 fork (`1000M` cap) | Redis, MongoDB, AI APIs, SerpApi | ~200–400 MB RAM, bursty | Stateless | **Medium (Tier 2)** | Concurrency 3 | Autonomous agents pause | EC2 worker node | Keep on EC2 PM2 | **Low** |
| **`mascot-task-worker`** | AI Mascot background tasks *(omitted from `deploy-release.sh` loop)* | VPS PM2 fork (`1000M` cap) | Redis, MongoDB, AI APIs | ~150–300 MB RAM | Stateless | **Low–Med (Tier 3)** | Single instance | Mascot async tasks pause | EC2 worker node | Keep on EC2 PM2 | **Low** |
| **`backup-worker`** | Scheduled Prisma JSON DB dump → Gzip/AES-256-GCM → S3 | VPS PM2 fork (`1000M` cap) | Redis, MongoDB, S3 `tulivuappsbucket` | Spikes RAM (OOM risk >200 MB DB) | Writes to S3 | **Critical (Tier 1)** | Concurrency 1 | **DR loss (currently failing 37d)** | AWS Backup / EBS Snapshots + S3 | Host cron `mongodump --oplog` → S3 | **Low** |
| **`observability-worker`** | 20s heartbeat, CPU/RAM/disk/DB/Redis/queue telemetry & alert rules | VPS PM2 fork (`500M` cap) | MongoDB, Redis, `pm2 jlist`, `os` | ~100–200 MB RAM, light CPU | Writes to MongoDB | **Medium (Tier 2)** | Single instance per node | Loss of dashboard telemetry | CloudWatch Agent + Alarms | Keep + lightweight CloudWatch metrics | **Low** |
| **`video-transcode-worker`** | FFmpeg video transcoding (`MEDIA_TRANSCODE_CONCURRENCY=1`) | VPS PM2 fork (`2200M` cap) or Docker | Redis, MongoDB, S3, FFmpeg | **Up to 2 vCPU / 2 GB RAM** during jobs | Temp disk only | **Low–Med (Tier 3)** | Concurrency 1 (Docker option exists) | Video uploads stay unprocessed | AWS Elemental MediaConvert / AWS Batch | Spot EC2 worker or keep on VPS | **Low** |
| **`notification-worker` & `outreach-worker`** | Multi-channel notifications & outreach campaigns *(omitted in `deploy-release.sh`)* | VPS PM2 fork (`500M` cap each) | Redis, MongoDB, SES, TextSMS, FCM | ~100–200 MB RAM each | Stateless | **Medium (Tier 2)** | Single instance each | Notifications/campaigns delay | EC2 worker / SQS | Keep on EC2 PM2 | **Low** |
| **`cron-worker`** | Periodic tasks (blog publish 5m, booking reminders 30m, digests 6h, fitness 6h) | VPS PM2 fork (`256M` cap) | Redis lock, MongoDB, WhatsApp/Email | <100 MB RAM, mostly idle | Stateless | **Medium (Tier 2)** | Single instance w/ Redis lock | Scheduled reminders stop | EventBridge Scheduler + Lambda | Keep on EC2 PM2 | **Low** |
| **GitHub Actions CI/CD** | Builds Next.js standalone (`6 GB` heap) + workers, SCPs tarball over port 2222 | GitHub `ubuntu-latest` runners | GitHub Secrets, VPS SSH:2222 | Zero VPS build load | Ephemeral (7d artifacts) | **High** | On push to `main` | Manual deployments needed | CodePipeline / CodeBuild | Keep GitHub Actions (free/cheap) | **Low** |

*(Confirmed **NOT** running in production: Socket.IO = 0 matches; Apache = not used; Playwright = local Windows dev onboarding only via CDP port 9222; RabbitMQ = env placeholder only, BullMQ/Redis is the active broker.)*

### 1.3 Current Infrastructure Diagram (As-Built)

```mermaid
flowchart TB
    Users["End Users / Merchants / Schools / POS / Webhooks\n(Kenya, East Africa, Global)"]
    DNS["Hostinger DNS\n(salesmanpro.store, ghuba.shop -> 161.97.149.171)\n(No Cloudflare Proxy)"]
    CF["Amazon CloudFront\ndozi4r4ug9739.cloudfront.net"]
    S3["Amazon S3 (eu-north-1)\ntulivuappsbucket\n(Media + Backups)"]
    SES["Amazon SES + SNS (eu-north-1)\nTransactional & Tenant Email"]
    ExtAPIs["External APIs\nM-Pesa Daraja | Paystack | Stripe | PayPal\nMeta WhatsApp | Gemini | Groq | OpenAI | TextSMS | Sentry"]
    GH["GitHub Actions CI\n(Build Standalone Tarball -> SCP :2222)"]

    Users -->|"HTTPS Direct"| DNS -->|"161.97.149.171"| Nginx
    Users -->|"Direct Presigned PUT"| S3
    Users -->|"Media GET"| CF --> S3
    GH -.->|"Atomic Symlink Release"| VPS

    subgraph VPS["Contabo VPS — 161.97.149.171 (server-01, ALL_IN_ONE) | CPU 4.5% | RAM 20.8% | DISK 85.3% WARN"]
        Nginx["Nginx Reverse Proxy (:80/:443)\nCertbot TLS + Per-Tenant .conf"]
        subgraph PM2["PM2 Process Manager (/var/www/salesmanpro/current)"]
            Next1["salesmanpro #1\nNext.js 15 (~2.7 GB RAM)"]
            Next2["salesmanpro #2\nNext.js 15 (~2.6 GB RAM)"]
            Workers["Background Workers (PM2 Fork)\nwhatsapp | ai-job | ai-workforce | backup\nssl-worker | observability | video-transcode | cron\n(mascot / notification / outreach)"]
        end
        Mongo[("MongoDB 7.0 (rs0)\n127.0.0.1:27017\nsalesmanprodb (478 models)")]
        Redis[("Redis 6/7\n127.0.0.1:6379\n12.35 MB RAM | 11 clients")]
        LocalDisk[("Local Disk (85.3% FULL)\n/var/www/salesmanpro/releases (5x)\n/shared/uploads | /etc/letsencrypt | MongoDB data")]
    end

    Nginx --> Next1 & Next2
    Next1 & Next2 --> Mongo & Redis
    Workers --> Mongo & Redis
    Next1 & Next2 --> S3 & SES & ExtAPIs
    Workers --> S3 & SES & ExtAPIs
    Mongo & LocalDisk -.-> VPS
```

---

## 3. Phase 2 — Application & Platform Dependency Mapping

SalesmanPro is a **monolithic, shared-database, multi-tenant Next.js 15 application** where all verticals (SalesmanPro SaaS, Ghuba Marketplace, Tulivu Apps, 56 e-commerce/service/real-estate/restaurant/clinic/school/LMS/logistics/booking themes, POS, CRM, ERP, AI Workforce, Email/WhatsApp/Social marketing, Website Builder, PDF Editor) are served from the same codebase and discriminated at runtime by `Company` (`companyId` / `slug` / `customDomain`) via `middleware.ts` and `lib/company-fetcher.ts::findCompanyCached`.

### Key Architectural Coupling Answers (Items 1–16)

1. **Same Server:** All verticals, storefronts, admin dashboards, Ghuba marketplace, POS APIs, webhooks, and all 11 background workers run on `server-01` (`161.97.149.171`).
2. **Shared Database:** 100% of applications and tenants share a single MongoDB database (`salesmanprodb`) with logical isolation via `companyId` foreign keys across 478 Prisma models.
3. **Shared Redis:** All apps share one Redis instance for `lib/cache.ts` (`tenant:<companyId>:*`), distributed locks (`lib/lock/distributed-lock.ts`), rate-limit sync (`lib/rate-limit.ts`), WhatsApp webhook deduplication (`wam_id`), and all 13+ BullMQ queues.
4. **Shared Background Workers:** All tenants share the single PM2 worker pool (`whatsapp-worker`, `ai-job-worker`, `ai-workforce-worker`, `video-transcode-worker`, `backup-worker`, `ssl-worker`, `cron-worker`, `observability-worker`).
5. **Shared Storage:** Primary media uploads go directly from clients to a single S3 bucket (`tulivuappsbucket`) under tenant/module prefixes, fronted by CloudFront (`dozi4r4ug9739.cloudfront.net`). Legacy/PDF-editor/audit files also reference local `/var/www/salesmanpro/shared/uploads` and `storage/`.
6. **Shared Authentication:** Unified NextAuth v4 + JWT (`lib/auth.ts`, `auth.salesmanpro.store`) with a 60-second single-use cross-domain handover token (`/api/auth/handover`) enabling SSO across hundreds of custom tenant domains, plus Android/Desktop JWT handover.
7. **Shared Payment Infrastructure:** Centralized `lib/payments/syncPayment.ts` and `lib/payments/attribution.ts` process M-Pesa Daraja, Paystack, Stripe, PayPal, and Ghuba webhooks, using either platform credentials or AES-256-GCM encrypted per-tenant credentials.
8. **Shared DNS & SSL:** Platform subdomains (`*.salesmanpro.store`) use a wildcard Let's Encrypt cert; custom domains use `domain-ssl-worker.ts` to run `certbot` and write per-domain Nginx configs on the single host.
9. **External API Dependencies:** Meta WhatsApp Cloud API, Safaricom Daraja M-Pesa, Paystack, Stripe, PayPal, Gemini, Groq, OpenAI, Mistral, SerpApi, AWS SES/S3/CloudFront, TextSMS Kenya, Firebase Cloud Messaging, Social OAuth (FB/IG/TikTok/YouTube/LinkedIn/X), Mapbox, Sentry.
10. **Independently Scalable Workloads:** `salesmanpro` Next.js web cluster (already designed for stateless horizontal scaling via `deploy/nginx-loadbalancer.conf` + Redis), `video-transcode-worker` (already containerized in `docker-compose.media-worker.yml`), `ai-job-worker`, `ai-workforce-worker`, `whatsapp-worker`, and `outreach-worker`.
11. **Tightly Coupled Components:** `domain-ssl-worker` is **tightly coupled to local Nginx & `/etc/letsencrypt`**; `salesmanpro` SSR & API routes are tightly coupled to the monolithic Prisma schema (172 `$transaction` calls spanning orders, inventory, finance, and AI credits).
12. **Separable Deployment Units:** (a) Video transcoding worker (Docker/Spot EC2), (b) AI & WhatsApp BullMQ workers, (c) Dedicated MongoDB node, (d) Dedicated Redis node, (e) Public storefront read-heavy tier vs Admin/POS tier (long-term).
13. **Computationally Intensive Workloads:** `video-transcode-worker` (FFmpeg — up to 2 vCPU / 2 GB RAM), Next.js SSR & `/_next/image` (`sharp` WebP/AVIF resizing), PDF generation (`pdf-lib`, `jspdf`, `tesseract.js` OCR), and `backup-worker` (in-memory JSON serialization + gzip + AES-256-GCM).
14. **I/O-Intensive Workloads:** `whatsapp-worker`, `ai-job-worker`, `ai-workforce-worker`, `outreach-worker`, payment webhooks, and 1,093 Prisma DB API routes (especially 335 unbounded `findMany` routes).
15. **Frequently Idle Workloads:** `ssl-worker` (polls every 30s), `cron-worker` (ticks every 1m), `video-transcode-worker` (idle between video uploads), `backup-worker` (runs on schedule), and school/POS workloads overnight (EAT 22:00–06:00).
16. **Unpredictable Traffic Spikes:** Flash sales / Ghuba promotions, viral social campaigns, school fee deadline bursts (M-Pesa STK push storms), WhatsApp broadcast reply floods, and webhook retries.

### Application & Infrastructure Dependency Diagram

```mermaid
flowchart LR
    subgraph Tenants["Multi-Tenant Verticals (Shared Codebase)"]
        V1["56 Storefront Themes\n(E-comm, Real Estate, Clinics, Restaurants)"]
        V2["Ghuba Marketplace\n(ghuba.shop)"]
        V3["School & LMS\n(Fees, Grades, Courses)"]
        V4["POS & Offline Sync\n(Web/Android/WPF)"]
        V5["Admin ERP/CRM/Finance\n& Website Builder"]
        V6["WhatsApp Commerce &\n28 AI Workforce Agents"]
    end

    subgraph Runtime["Next.js 15 Monolith (PM2 x2)"]
        MW["middleware.ts\nHost/Subdomain/CustomDomain Router"]
        Auth["NextAuth + Cross-Domain Handover"]
        Core["Canonical Engines\nOrders | Pricing | Payments | Finance | AI Router"]
    end

    subgraph Data["Shared State Tier"]
        Mongo[("MongoDB 7.0 rs0\n478 Models | 172 $transaction")]
        Redis[("Redis\nCache + Locks + RateLimit + 13 BullMQ Queues")]
        S3CF["AWS S3 + CloudFront\n(eu-north-1)"]
    end

    subgraph Async["PM2 Background Workers"]
        W1["I/O Workers\nwhatsapp | ai-job | ai-workforce\nnotification | outreach | cron"]
        W2["CPU Workers\nvideo-transcode (FFmpeg)\nbackup-worker (Gzip/AES)"]
        W3["Host-Coupled\nssl-worker (Certbot/Nginx)\nobservability-worker"]
    end

    V1 & V2 & V3 & V4 & V5 & V6 --> MW --> Auth --> Core
    Core --> Mongo & Redis & S3CF
    Redis --> W1 & W2
    W1 & W2 & W3 --> Mongo & S3CF
```

---

## 4. Phase 3 — Database & Data Storage Audit

### 3.1 Current MongoDB Implementation (Evidence-Based)

- **Engine & Driver:** MongoDB **7.0** configured as a single-node replica set (`replicaSet=rs0&directConnection=true`, database `salesmanprodb` in prod), accessed exclusively via **Prisma ORM `^5.22.0`** (`server/db/prismadb.ts` global singleton). *Note: Mongoose is NOT used.*
- **Schema Scale:** `prisma/schema.prisma` is **17,189 lines** containing **478 models**, **244 enums**, **1,434 `@@index`**, and **99 `@@unique`** constraints.
- **Critical MongoDB Feature Usage (Verified by Static Codebase Scan):**
  - **`prisma.$transaction(...)`:** **172 calls across 123 files** (atomic order creation, stock decrement, payment sync, AI credit reservations, POS reconciliation). **Requires MongoDB Replica Set multi-document ACID transactions.**
  - **`$runCommandRaw(...)`:** **10 calls across 4 files** (e.g., `dbMonitor.ts` `{ ping: 1 }`).
  - **`findRaw` / `aggregateRaw`:** **2 `findRaw` + 1 `aggregateRaw` calls**.
  - **Change Streams (`.watch()`):** **0 usages**.
  - **Full-text indexes (`@@fulltext`):** **0 usages** (search uses regex/indexed queries + Redis cache).
- **Live Health Metrics (`2026-11-24`):** Status `ONLINE`, ping latency `5–16 ms`.
- **Known Database Performance Risks (from `API_DATABASE_PERFORMANCE_AUDIT.md` & `EDUCATION_SEPARATION_PRODUCTION_DEPLOYMENT_REPORT.md`):**
  1. **335 routes** call `prisma.*.findMany()` without `take` pagination limits (OOM and slow-query risk as tenants grow).
  2. **12 routes** execute sequential `await prisma.*` inside `for` loops (N+1 queries).
  3. **Production Index Drift:** `EDUCATION_SEPARATION_PRODUCTION_DEPLOYMENT_REPORT.md` revealed that several production collections initially carried only `_id_` indexes because `prisma db push` was not run against production due to legacy duplicate `domain: null` records.
  4. **Unverified Live DB Metrics (Require Read-Only `mongosh` Inspection):** Exact database size (GB), WiredTiger cache hit ratio, active connection count, slow query profile (>100ms), largest tenant share, and monthly GB growth rate.

### 3.2 Amazon DocumentDB Compatibility Verdict: **DO NOT USE (INCOMPATIBLE)**

Amazon DocumentDB is **not a drop-in replacement** for SalesmanPro's MongoDB 7.0 + Prisma stack:
1. **Official Prisma Incompatibility:** Prisma's MongoDB connector does not support Amazon DocumentDB. DocumentDB emulates MongoDB 4.0/5.0 wire protocols, lacks full MongoDB 7.0 operator/index/collation parity, and has restrictive multi-document transaction semantics (`retryWrites=false` required, no cross-collection/sharded parity, different error codes) that break Prisma's 172 `$transaction` workflows.
2. **Pricing Trap:** DocumentDB bills compute **per instance** (`db.t4g.medium` ~$56/mo, `db.r6g.large` ~$192/mo) **plus** `$0.10/GB-mo` storage **plus** `$0.20 per 1M I/O requests** (which penalizes SalesmanPro's 335 unbounded `findMany` queries and 20s observability heartbeats).

### 3.3 Database Migration Options Comparison (eu-north-1 Pricing)

| Strategy | Setup & Specs | Est. Monthly Cost | Storage / Backup / Transfer | Ops Overhead | Reliability & Recovery | Scaling | Migration Difficulty | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Option A: MongoDB on Dedicated EC2** | `t4g.large` (2 vCPU, 8 GB RAM) + 100 GB EBS `gp3` (3,000 IOPS) | **~$58/mo** on-demand (**~$40/mo** 1-yr SP) | EBS `$8/mo` + Snapshots `$2–$5/mo` + S3 `mongodump` `$1/mo`; `$0` same-AZ transfer | Medium (OS/Mongo patching, backup scripts) | Good (daily EBS snapshot + hourly S3 `mongodump --oplog`) | Vertical to `r7g.4xlarge` or 3-node RS | Medium (`mongodump`/replica sync) | **Best AWS Cost-Efficiency** |
| **Option B: MongoDB Atlas on AWS (`eu-north-1`)** | 3-node Replica Set: **M10** (2 GB RAM, 10 GB) / **M20** (4 GB, 20 GB) / **M30** (8 GB, 40 GB) | **M10:** ~$65–$85/mo<br>**M20:** ~$165–$200/mo<br>**M30:** ~$420–$480/mo | Extra storage `$0.10–$0.25/GB`; Cloud Backup `$15–$50/mo`; VPC Peering/PrivateLink `$10–$40/mo` + egress | Very Low (fully managed, PITR, auto-failover) | **Highest** (Multi-AZ 3-node RS + Continuous PITR) | Seamless vertical + horizontal | Low–Medium (Live Migration) | **Best at >10x–50x Scale / Enterprise SLA** |
| **Option C: Amazon DocumentDB** | 1–2x `db.t4g.medium` or `db.r6g.large` | **$75–$450+/mo** (+ I/O fees) | `$0.10/GB` + `$0.20/1M IOs` | Low | High | Read replicas | **BLOCKED (Incompatible with Prisma)** | **NOT RECOMMENDED** |
| **Option D: Continue Self-Hosting on VPS / Co-located EC2** | Co-located on Contabo VPS (now) or shared `t4g.xlarge` EC2 | **$0 incremental** (VPS) / **$0 incremental** (co-located EC2) | Included on VPS; EBS on EC2 | Medium | Moderate (single-node; needs fixed S3 backups) | Vertical only | **Zero** (VPS) / Medium (EC2) | **Best Right Now (0–10x Scale)** |
| **Option E: Hybrid DB Architecture** | Core transactional DB on VPS/EC2; high-volume observability/logs (`MonitoringRequest`, `AiAuditLog`) TTL-capped or archived to S3 | **+$2–$5/mo** (S3 Parquet/JSON archive) | Minimal | Low–Medium | Prevents DB bloat & preserves WiredTiger RAM | High efficiency | Low | **Recommended Complement** |

---

## 5. Phase 4 — AWS Service Mapping

### 4.1 Service Classification Summary

| Category | **REQUIRED (Active or Needed on AWS)** | **OPTIONAL (Stage-Dependent / Growth)** | **NOT RECOMMENDED (Avoid)** |
| :--- | :--- | :--- | :--- |
| **Compute** | **Amazon EC2** (`t4g`/`m7g` ARM64 — if/when migrating compute) | **EC2 Spot** (for burst `video-transcode-worker`), **Auto Scaling Groups** (Growth) | **EKS/Kubernetes**, **ECS Fargate**, **App Runner**, **Elastic Beanstalk**, **Lambda** (for core Next.js monolith), **Lightsail** (caps scaling & VPC peering) |
| **Storage** | **Amazon S3** (already active: `tulivuappsbucket`), **S3 Lifecycle Policies**, **Amazon EBS `gp3`** (if on EC2) | **S3 Glacier Instant/Flexible Retrieval** (archived DB backups >30d) | **Amazon EFS** (`$0.30/GB-mo` — 13x S3 cost; unnecessary once local uploads are eliminated) |
| **Database** | **Self-Managed MongoDB 7.0 on EC2** (Minimal/Balanced) | **MongoDB Atlas on AWS** (Growth/HA) | **Amazon DocumentDB** (Prisma incompatible), **RDS/DynamoDB** (requires full 478-model rewrite) |
| **Networking** | **Amazon VPC**, **Public Subnets**, **Internet Gateway**, **Security Groups**, **VPC Gateway Endpoint for S3 (FREE)** | **ALB** (only when scaling ≥2 app nodes), **Private Subnets** (only when separating DB) | **NAT Gateway** (`$33–$66/mo` + `$0.045/GB`), **NLB**, **Interface VPC Endpoints** (`$7.30/mo` each), **Multi-AZ cross-AZ chatty traffic** |
| **CDN & DNS** | **Amazon CloudFront** (already active for S3 media; 1 TB/mo free tier), **Cloudflare Free** (recommended in front of VPS/EC2 for DNS/WAF/DDoS) | **Cloudflare for SaaS** (custom tenant domain SSL, 100 free hostnames) | Replacing Cloudflare/Hostinger with **Route 53 + AWS WAF** just for AWS parity (`+$10–$30/mo` minimum) |
| **Queues & Workers** | **Self-Managed Redis + BullMQ on EC2** (current Redis is only `12.35 MB`) | **Amazon ElastiCache (Valkey)** (when Redis >1 GB or multi-AZ required) | **Amazon MemoryDB** (expensive), **SQS/EventBridge rewrite** (BullMQ already handles retries, delays, rate limits, deduplication, schedules) |
| **Email** | **Amazon SES + SNS** (already active in `eu-north-1`, `$0.10/1,000` emails) | **SES Dedicated IP** (only at >100k emails/mo) | Hostinger SMTP for bulk/transactional SaaS scale |
| **Security** | **IAM Roles & Least-Privilege Policies**, **SSM Parameter Store (Standard — FREE)**, **ACM (FREE)** (if using ALB/CF) | **CloudTrail** (1st trail free), **AWS KMS** (`$1/key/mo`) | **Secrets Manager** (`$0.40/secret/mo` × 50+ secrets = `$20+/mo` vs free SSM), **AWS WAF** (`$5+/mo` + rules), **Shield Advanced** (`$3,000/mo`), **GuardDuty**, **Security Hub** |
| **Observability** | **CloudWatch Metrics (basic free) + Billing Alarms**, **Existing `observability-worker` + Sentry** | **CloudWatch Agent** (disk/RAM alarms only, ~$3–$8/mo) | **Unfiltered CloudWatch Logs ingestion** (`$0.50/GB`), **AWS X-Ray**, **OpenTelemetry managed collectors** |

### 4.2 Detailed Evaluation Highlights

- **Why EC2 (`t4g`/`m7g` Graviton ARM64) Beats Containers/Serverless Here:** SalesmanPro's Next.js 15 standalone build uses ~2.6 GB RAM per instance, runs 11 PM2 workers, and uses `debian-openssl-3.0.x` Prisma binaries (which also support `linux-arm64-openssl-3.0.x`). Running 2x 4 GB Fargate tasks + worker tasks costs **$160–$240/mo** in compute alone before ALB/NAT/CloudWatch, whereas a single `t4g.xlarge` (4 vCPU, 16 GB RAM) costs **$92/mo on-demand ($58/mo 1-yr Savings Plan)** and runs the exact same PM2 + atomic symlink release workflow (`deploy/deploy-release.sh`) with zero Docker orchestration overhead.
- **Storage Audit (Local Disk vs S3):**
  - **Already on S3 (`tulivuappsbucket`):** Product images, videos, books, documents (`lib/media/unifiedUploadEngine.ts`), Cloud Asset Manager objects, and MongoDB backup targets (`backups/production/mongodb`).
  - **Still on Local VPS Disk (Must Migrate or Prune):** `/var/www/salesmanpro/shared/uploads` (legacy symlinked uploads), `storage/pdf-editor` (local project files), `storage/audit` & `storage/backups`, `/var/www/salesmanpro/releases/` (5 releases + unpruned `releases/archives/*.tar.gz` — `deploy-release.sh` line 185 explicitly skips pruning `archives/`!), and PM2 logs. **Unpruned `releases/archives/` tarballs are a prime suspect for the `85.3%` disk warning.**
- **CDN & DNS Strategy (Cloudflare vs CloudFront):**
  - Keep **CloudFront (`dozi4r4ug9739.cloudfront.net`)** for S3 media delivery (includes **1 TB/mo free egress** + free S3-to-CloudFront origin fetch).
  - Migrate DNS from **Hostinger (`dns-parking.com`) to Cloudflare Free** (zero cost): immediately adds global edge caching (Kenya/Nairobi PoP!), DDoS mitigation, basic WAF, SSL/TLS, and **Cloudflare for SaaS** (100 free custom tenant hostnames) — which eliminates the single-server `domain-ssl-worker` Certbot bottleneck!
- **AWS Hidden Costs Quantified (The Traps to Avoid):**
  - **NAT Gateway:** `$32.85/mo` per AZ (`$65.70/mo` HA) + `$0.045/GB` processed. *Avoidance:* Place EC2 in public subnet with strict Security Groups (allow only Cloudflare IPs/80/443 + SSH via SSM Session Manager) and use a **free S3 VPC Gateway Endpoint**.
  - **Public IPv4 Charge:** `$0.005/hr` = `$3.65/mo` per public IPv4. *Avoidance:* Minimize public IPs (1 per public node; none on private DB/worker nodes).
  - **Application Load Balancer (ALB):** ~$20–$35/mo minimum. *Avoidance:* Omit ALB in single-node architectures (use Nginx + Cloudflare).
  - **EC2 Egress:** `$0.09/GB` after 100 GB/mo free. 500 GB/mo = `$36/mo`; 2 TB/mo = `$175/mo`. *Avoidance:* Route all static/media traffic via CloudFront (1 TB free) and HTML/API caching via Cloudflare.
  - **Cross-AZ Traffic:** `$0.01/GB` each way (`$0.02/GB` round-trip). *Avoidance:* Pin App, DB, and Redis to the **same AZ** until true multi-AZ HA is funded.
  - **CloudWatch Logs:** `$0.50/GB` ingestion. *Avoidance:* Keep PM2/Nginx logs rotated locally (`logrotate`) and ship only structured ERROR logs or use Sentry.

---

## 6. Phase 5 — Cost Analysis & Regional Comparison

### 5.1 AWS Region Tradeoff Analysis (Serving Kenya, East Africa & Global)

*Latency figures from public Kenyan ISP/CloudPing benchmarks; EC2/EBS prices from AWS On-Demand list rates (estimated ±5%).*

| AWS Region | Nairobi RTT (Est.) | `t4g.xlarge` (4 vCPU, 16 GB) On-Demand / Mo | EBS `gp3` / GB-Mo | Key Tradeoffs for SalesmanPro |
| :--- | :---: | :---: | :---: | :--- |
| **`af-south-1` (Cape Town)** | **~60–85 ms** | **~$115/mo** (+25% vs Stockholm) | `$0.105` | Lowest latency to Kenya/East Africa, but **15–25% more expensive**, fewer instance families, and **existing S3/CloudFront/SES are in `eu-north-1`** (cross-region S3/DB traffic would incur latency & transfer fees). |
| **`me-south-1` (Bahrain)** | **~75–90 ms** | **~$110/mo** (+20% vs Stockholm) | `$0.096` | Good Red Sea subsea routing from Kenya, but requires opt-in, higher pricing, and no existing SalesmanPro AWS assets. |
| **`eu-central-1` (Frankfurt)** | **~140–155 ms** | **~$111/mo** (+20% vs Stockholm) | `$0.082` | Best Tier-1 stability from East Africa & close to current Contabo Germany VPS; slightly pricier than Stockholm. |
| **`eu-north-1` (Stockholm)** | **~150–170 ms** | **~$92/mo** (**Cheapest**) | `$0.080` | **15–25% cheaper than Cape Town/Frankfurt** AND **SalesmanPro's S3 bucket (`tulivuappsbucket`), CloudFront origin, and SES/SNS are ALREADY in `eu-north-1`** (zero cross-region S3/backup transfer fees!). |

**Regional Recommendation:**
- If prioritizing **lowest cost & zero cross-region friction**: **`eu-north-1` (Stockholm)** — matches existing S3/SES/SNS and delivers ~15–25% lower compute/storage costs, while **Cloudflare/CloudFront Nairobi PoPs** absorb static/storefront latency.
- If prioritizing **lowest dynamic API/POS latency for Kenyan users** at higher budget (>10x scale): **`af-south-1` (Cape Town)** (with S3 media bucket migrated or replicated).

### 5.2 Five-Scenario Monthly Cost Comparison (`eu-north-1` Pricing, USD/Month)

> **Pricing Disclosure:** Contabo VPS invoice, actual S3 GB stored, actual monthly bandwidth, and external AI/SMS spend are **UNVERIFIED** (marked `Est.`). AWS rates reflect verified 2025/2026 On-Demand list pricing (`730 hrs/mo`); 1-Year Compute Savings Plans reduce EC2 compute by **~32–37%**.

| Cost Component | Scenario 1: Current VPS (As-Is) | Scenario 2: Minimal AWS (Single EC2) | Scenario 3: Optimized Balanced AWS | Scenario 4: Growth AWS (Multi-Node HA) | Scenario 5: Optimized Hybrid *(Recommended Now)* |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Compute (Web + Workers)** | Est. `$15–$30` (Contabo VPS, 6–8 vCPU, ~32 GB RAM) | `$92` (`1x t4g.xlarge`, 4 vCPU, 16 GB) *(`$58` w/ 1yr SP)* | `$92` (`1x t4g.xlarge` Web/Workers) + `$46` (`1x t4g.large` MongoDB) = `$138` *(`$88` w/ 1yr SP)* | `$184` (`2x t4g.xlarge` Web) + `$46` (`1x t4g.large` Workers) + `$25` (Spot Video) = `$255` | Est. `$15–$30` (Keep Contabo VPS; prune disk) |
| **Database Hosting** | `$0` (Local MongoDB 7.0) | `$0` (Co-located on EC2) | Included above (Dedicated `t4g.large` EC2 MongoDB) | `$180–$450` (MongoDB Atlas M20/M30 3-node RS) | `$0` (Local MongoDB 7.0 + fixed indexes) |
| **Redis / Cache** | `$0` (Local Redis, 12.35 MB) | `$0` (Co-located on EC2) | `$0` (Co-located on Web/DB EC2) | `$28` (ElastiCache Valkey `cache.t4g.small` or `$56` Multi-AZ) | `$0` (Local Redis) |
| **Block Storage (EBS `gp3`)** | `$0` (Included NVMe) | `$12` (150 GB `gp3`) | `$20` (100 GB Web + 150 GB DB `gp3`) | `$32` (400 GB `gp3` across nodes) | `$0` (Included NVMe) |
| **S3 Media + Backups** | Est. `$2–$5` (S3 `tulivuappsbucket`) | `$3–$6` (100 GB S3 + Lifecycle) | `$5–$10` (200 GB S3 + Glacier) | `$15–$35` (500 GB–1.5 TB S3 + Glacier) | `$3–$6` (S3 + Lifecycle + `mongodump`) |
| **CDN / DNS / Edge WAF** | `$0–$2` (Hostinger DNS + CloudFront Free 1 TB) | `$0` (Cloudflare Free + CloudFront Free 1 TB) | `$0` (Cloudflare Free + CloudFront Free 1 TB) | `$20–$40` (Cloudflare Pro / SaaS + CloudFront) | **`$0` (Cloudflare Free + CloudFront Free 1 TB)** |
| **Networking (IPv4 / ALB / Egress)** | `$0` (32 TB included) | `$4` (1x IPv4) + `$0–$18` (100–300 GB egress) | `$7` (2x IPv4) + `$10–$25` (egress) | `$28` (ALB) + `$11` (IPv4) + `$35–$90` (egress) | `$0` (Cloudflare caches & shields origin) |
| **Backups & Snapshots** | `$0` (Broken S3 worker) | `$5` (EBS snapshots + S3 `mongodump`) | `$10` (Daily EBS snapshots + hourly S3 `mongodump`) | `$30–$60` (Atlas Cloud Backup + EBS snapshots) | `$1–$3` (Hourly/daily `mongodump` → S3 Glacier) |
| **Email (AWS SES)** | Est. `$1–$5` | `$1–$5` | `$2–$10` | `$10–$30` | `$1–$5` (Existing SES `eu-north-1`) |
| **Monitoring & Security** | `$0` (Custom + Sentry Free) | `$3` (CloudWatch basic alarms + SSM free) | `$8–$15` (CloudWatch RAM/Disk/DB alarms) | `$25–$50` (CloudWatch + CloudTrail + Sentry) | `$0–$5` (Existing observability + UptimeRobot/Sentry) |
| **TOTAL (On-Demand)** | **~$18 – $42 / mo** *(Est.)* | **~$120 – $145 / mo** | **~$200 – $235 / mo** | **~$625 – $1,075 / mo** | **~$20 – $50 / mo** *(Est.)* |
| **TOTAL (w/ 1-Yr Savings Plan)** | **~$18 – $42 / mo** | **~$86 – $111 / mo** | **~$150 – $185 / mo** | **~$530 – $950 / mo** | **~$20 – $50 / mo** |

*(External variable business APIs — Gemini/Groq/OpenAI, TextSMS, Meta WhatsApp, Payment gateway fees — are identical across all scenarios and excluded from hosting totals.)*

---

## 7. Phase 6 — Resource Efficiency & Multi-Tenant Scalability

SalesmanPro's shared-pool multi-tenant architecture is **fundamentally sound** — provisioning per-tenant servers would be financially ruinous. Scaling safely requires **visibility + guardrails + selective isolation**.

### 6.1 Tenant Resource Tracking Strategy

| Resource Metric | Measurable Today? | Implementation Mechanism |
| :--- | :--- | :--- |
| **AI Tokens & Credits** | **Yes** (Partial) | `AIUsage`, `AICreditTransaction`, `Company.aiCreditBalance` (fix direct-bypass routes first). |
| **S3 File Storage (GB)** | **Yes** | `CloudAssetReference` + `MediaItem.fileSize` grouped by `companyId` via `cloudAssetManagerService.ts`. |
| **Email & SMS Volume** | **Yes** | `lib/email/suppressionAndQuota.ts`, `OutreachMessageLog`, `WhatsAppMessage` counts per `companyId`. |
| **API Request Volume & Latency** | **Needs Light Instrumentation** | Increment Redis hourly hyperloglog/hash `metrics:api:<companyId>:<YYYYMMDDHH>` inside `withApiHandler` (async pipeline, 0ms blocking) and flush hourly to MongoDB `TenantUsageDaily`. |
| **Background Job Count / Runtime** | **Needs Light Instrumentation** | Tag every BullMQ job `data.companyId`; record job count & duration in worker `completed` hook to Redis hash. |
| **Database Document & Storage Share** | **Needs Weekly Batch Job** | Weekly off-peak aggregation counting documents per `companyId` across top 15 collections (`Product`, `CustomerOrder`, `WhatsAppMessage`, `MediaItem`, `AuditLog`) × avg doc size. |
| **Bandwidth (CDN Egress)** | **Partial** | CloudFront standard logs (to S3) parsed daily by S3 prefix `/<companyId>/` (or Cloudflare Analytics for custom domains). |
| **Exact CPU/RAM per Tenant** | **Not Directly Measurable** | Approximate via weighted proxy: `(API_duration_ms × 0.5) + (Worker_duration_ms × 0.3) + (DB_queries × 0.2)`. |

### 6.2 Multi-Tenant Resource Allocation & Noisy-Neighbor Protection

1. **Per-Tenant API Rate Limits:** Extend `lib/rate-limit.ts` (currently IP-keyed) to enforce **plan-tiered `companyId` buckets** (e.g., Free/Starter: 60 req/min, Growth: 300 req/min, Enterprise: 1,500 req/min) across all 1,383 routes (fixing the 668 currently unthrottled routes).
2. **BullMQ Fair Queuing & Priority:** Use BullMQ **per-tenant concurrency/rate limits** (or separate `high-priority` transactional queues for POS/checkout/M-Pesa vs `bulk` queues for marketing outreach/AI workforce/video transcoding) so one tenant's 10,000-message campaign never delays another tenant's order receipt.
3. **Hard Query & Upload Ceilings:** Enforce mandatory `take <= 100` on all 335 unbounded `findMany` routes; enforce plan-based S3 storage quotas (`1 GB` / `10 GB` / `100 GB`) in `/api/media/upload-session` before issuing presigned PUT URLs.
4. **AI & Scheduled Task Quotas:** Enforce daily/monthly credit caps and max concurrent `ai-workforce` jobs per tenant.

### 6.3 Intelligent Scaling & Code Readiness

- **Independent Scaling Readiness:**
  - **Ready Today:** `salesmanpro` Next.js cluster (stateless once `/shared/uploads` is fully on S3), `video-transcode-worker` (Docker-ready), `whatsapp-worker`, `ai-job-worker`, `ai-workforce-worker`.
  - **Requires Code Changes Before Multi-Node Scaling:**
    1. **`domain-ssl-worker.ts`:** Writes local Nginx/Certbot files → must move to **Cloudflare for SaaS** or centralized edge proxy.
    2. **`lib/cache.ts` in-memory fallback:** Diverges across nodes if Redis fails → ensure reliable low-latency Redis so fallback is rarely triggered.
    3. **`lib/backup/engine/backupEngine.ts`:** Must switch from in-memory Prisma JSON to streaming `mongodump --archive --gzip`.
- **Scaling Triggers:** Vertical scaling first (simplest, cheapest up to `8 vCPU / 32 GB RAM`) → Separate DB to dedicated node → Separate heavy workers (`video-transcode`, `ai-workforce`) → Horizontal web cluster (2+ EC2 nodes behind ALB) with CPU (>65%) and BullMQ queue-depth (>100 waiting jobs) autoscaling.

### 6.4 Tenant Isolation Strategy (Shared vs Dedicated)

- **99% of Tenants (SMEs, Schools, Clinics, Restaurants, Stores):** Shared compute, shared MongoDB (`companyId` indexed), shared Redis, shared S3 prefix.
- **Enterprise / High-Volume Isolation (Only When Revenue ≥ $500+/mo per Tenant):** Offer **Dedicated Worker Concurrency Pool** first (cheap, ~$30/mo), then **Dedicated MongoDB Database/Cluster** (connection-router by `companyId`), and only for regulated enterprise contracts a dedicated single-tenant EC2 stack.

---

## 8. Phase 7 — AI Infrastructure Cost Optimization

### Current AI Architecture Assessment
SalesmanPro already has an **exemplary cost-first AI design** documented in `docs/ai/AI_COST_OPTIMIZATION_STRATEGY.md` and `docs/ai/AI_MODEL_ROUTING.md`:
- **8-tier execution hierarchy** prioritizing deterministic code → DB lookups → 60s idempotency cache → zero-cost `salesmanpro-deterministic-v1` (<15ms, `$0.00`) → free-tier Google AI Studio / Groq → ultra-cheap `gemini-2.0-flash` / `gpt-4o-mini` → premium models.
- **Credit Ledger:** Atomic MongoDB `$transaction` reserve → confirm/refund (`AICreditTransaction`).
- **Known Gaps (`AI_USAGE_AUDIT_REPORT.md`):** Direct provider bypasses (`ai-populate`, `ai-generate-email`, `documentExtractor`, `lib/media/providers/openai.ts`) bypass credit reservations and must be routed through `CentralAIService`; `AIUsage.estimatedCost` needs real fiat cost calculation.

### AWS AI Evaluation: **DO NOT Host Models on AWS or Migrate to Bedrock**

| Option | Cost Reality | Verdict |
| :--- | :--- | :--- |
| **Existing External APIs (Gemini Flash, Groq, OpenAI) + Deterministic Fallback** | Pay-per-token (`$0.075–$0.15/1M` tokens), free tiers available, `$0` idle cost | **KEEP (Optimal)** |
| **Amazon Bedrock** | On-demand token rates comparable or slightly higher than direct Gemini/Groq; loses Groq ultra-low-latency LPU and Gemini Free Tier; adds IAM/SDK migration work | **NOT RECOMMENDED** (Unless enterprise AWS PrivateLink compliance is mandated) |
| **AWS GPU EC2 (`g5.xlarge` / `g6.xlarge`)** | **~$730–$1,000/mo 24/7** even when idle | **STRONGLY AVOID** (Financially destructive at current scale) |
| **CPU Inference on EC2** | Slow (>10s latency), starves web/DB CPU | **AVOID** |

**Recommendation:** Keep external AI APIs + `salesmanpro-deterministic-v1`, close the 4 direct-bypass routes, implement semantic/prompt caching in Redis for repetitive product/WhatsApp queries, and enforce per-tenant AI credit caps.

---

## 9. Phase 8 — Backups, Disaster Recovery & Business Continuity

### Critical Live Audit Findings
1. **37-Day Production Backup Outage:** Live `/api/health` on `2026-11-24` reports `lastSuccessfulBackup: "2026-10-18T16:18:32.436Z"`.
2. **Architectural Flaw in `backupEngine.ts`:** Iterating 478 Prisma models via `skip`/`take` into a single `JSON.stringify(fullDumpObject)` buffer inside a `768 MB` Node heap is **not point-in-time consistent** (records mutated mid-dump are skewed) and **will OOM-crash** as soon as the DB exceeds ~150–250 MB.
3. **Missing Coverage:** Redis AOF/RDB, `/var/www/salesmanpro/shared/.env`, `/etc/nginx/`, `/etc/letsencrypt/`, and `/var/www/salesmanpro/shared/uploads/` are not backed up to S3.

### Recommended Affordable Backup & DR Architecture (~$2–$10/month)

| Asset | Backup Method | Frequency | Storage & Lifecycle | Est. Cost |
| :--- | :--- | :--- | :--- | :---: |
| **MongoDB (`salesmanprodb`)** | Native streaming `mongodump --oplog --archive --gzip` piped through OpenSSL AES-256-GCM directly to `aws s3 cp -` (zero temp disk, <50 MB RAM, point-in-time consistent!) | Every 6 hours (or daily) + pre-deploy | **Separate S3 Backup Bucket** (`salesmanpro-backups-eu-north-1`) with **Versioning + Object Lock**: Standard (7d) → Standard-IA (30d) → Glacier Instant (90d) → Expire (365d) | **`$1–$4/mo`** |
| **EBS Volumes (if on AWS)** | AWS Data Lifecycle Manager (DLM) automated snapshots | Daily (retain 7d) | Incremental EBS Snapshots | **`$3–$6/mo`** |
| **Configs, Nginx, SSL, `.env`** | Encrypted `tar.gz` via cron → S3 Backup Bucket (KMS/AES-256) | Daily | S3 Standard → Expire 90d | **`<$0.25/mo`** |
| **User Media (`tulivuappsbucket`)** | S3 Versioning + existing `_quarantine/` 30-day soft-delete | Continuous | Lifecycle noncurrent versions → Expire 30d | **`$0.50–$2/mo`** |
| **Redis** | RDB/AOF local snapshot (queues are rebuildable/transient) | Daily | Local disk + optional S3 | **`$0`** |
| **Restore Testing** | Automated monthly restore drill to ephemeral staging container verifying row counts & checksums | Monthly | Local/staging | **`$0–$2/mo`** |

- **Minimum Acceptable DR (Current/Hybrid):** **RPO: 6–24 hours**, **RTO: 1–2 hours** (rebuild VPS/EC2 via `bootstrap-server.sh` + restore `mongodump` from S3).
- **Advanced DR (Balanced/Growth AWS):** **RPO: 5–15 minutes** (Atlas Continuous PITR or frequent oplog archive), **RTO: 15–30 minutes** (AMI launch + EBS restore). *Multi-region active-active DR is NOT justified at current scale.*

---

## 10. Phase 9 — Migration Requirements & Execution Plan (Roadmap Only — Do Not Execute)

### Required Application & Config Modifications Before AWS Cutover
1. **Eliminate Local Disk Writes:** Migrate any remaining `/shared/uploads` and `storage/pdf-editor` writes to S3 (`tulivuappsbucket`).
2. **Decouple Custom Domain SSL:** Replace host-bound `domain-ssl-worker.ts` (Certbot/Nginx) with **Cloudflare for SaaS** (recommended, 100 free custom hostnames) or a centralized edge reverse proxy before moving to multi-node AWS.
3. **Fix Backup Engine:** Replace in-memory Prisma JSON dump with streaming `mongodump --oplog` → S3.
4. **ARM64 Prisma Binary Target:** Add `"linux-arm64-openssl-3.0.x"` to `prisma/schema.prisma` `binaryTargets` if deploying on Graviton (`t4g`/`m7g`) EC2 instances.
5. **Externalize Secrets & Env:** Move `/var/www/salesmanpro/shared/.env` keys to AWS SSM Parameter Store (Standard, free) with an IAM instance role (eliminating static `AWS_ACCESS_KEY_ID` keys on disk).
6. **External Webhook & Callback Continuity:** M-Pesa Daraja, Paystack, Stripe, PayPal, Meta WhatsApp, and Google/Social OAuth all bind to `https://salesmanpro.store/api/...` — preserving the domain means **zero webhook URL changes**, only IP allowlist updates if Safaricom/banks whitelist origin IPs.

### Phased Migration Roadmap (Zero Execution Today)

| Phase | Objectives & Key Tasks | Dependencies | Est. Duration | Est. AWS Cost | Key Risks | Validation & Rollback | Expected Downtime |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- | :---: |
| **Phase 0: Discovery & Pre-Reqs** | SSH audit of VPS hardware/DB size; prune disk (`85.3%`); fix 37-day backup outage; remediate `SEC-001`–`SEC-010` | None | 3–5 days | `$0` | Disk hits 100% if delayed | `/api/health` green (`disk <60%`), fresh S3 backup verified | `0 min` |
| **Phase 1: AWS Foundation** | Dedicated AWS Org/Account hygiene, IAM roles, VPC (public/private subnets, S3 Gateway Endpoint, Security Groups), AWS Budgets (50/75/90/100%), SSM Parameter Store | Phase 0 | 2–3 days | `$0–$5` | Misconfigured IAM or accidental NAT GW | IAM Access Analyzer + Budget alert test; rollback = destroy IaC | `0 min` |
| **Phase 2: Storage & CDN Hardening** | Separate backup bucket from `tulivuappsbucket`; enable S3 Lifecycle; migrate remaining local `shared/uploads` & `pdf-editor` files to S3; onboard Cloudflare Free DNS | Phase 1 | 2–3 days | `$3–$6/mo` | Broken legacy media links | Automated URL 200-check across sample tenants; rollback = keep local symlink | `0 min` |
| **Phase 3: Backup Infrastructure** | Deploy streaming `mongodump --oplog` → S3 + monthly restore test | Phase 2 | 1–2 days | `$2–$4/mo` | Encryption key loss | Full restore into scratch MongoDB verified | `0 min` |
| **Phase 4: Staging on AWS** | Provision staging `t4g.medium` in `eu-north-1` (`bootstrap-server.sh`, ARM64 Prisma, PM2); run full E2E & webhook tests | Phases 1–3 | 3–4 days | `$15–$25` (stop when idle) | ARM64 native module (`sharp`/`prisma`) mismatch | `npm run test:api-hardening`, POS, M-Pesa sandbox pass; rollback = terminate staging | `0 min` |
| **Phase 5: App Server Provisioning** | Provision production `t4g.xlarge` (Balanced: separate `t4g.large` DB); configure GitHub Actions `deploy.yml` dual-target or AWS target | Phase 4 | 2–3 days | `$92–$138/mo` | Memory pressure on 16 GB node (tune Next.js heap) | Load test (k6/Artillery) at 3x peak RPS; rollback = keep VPS active | `0 min` |
| **Phase 6: Background Workers** | Verify all 11 PM2 workers + `deploy-release.sh` reload loop parity (`mascot`, `notification`, `outreach`); validate BullMQ Redis locks | Phase 5 | 1–2 days | Included | Duplicate cron/worker execution during dual-run | Keep AWS workers paused until cutover; rollback = stop AWS PM2 | `0 min` |
| **Phase 7: Database Migration** | Zero-data-loss sync: add AWS MongoDB node as temporary secondary to VPS `rs0` (over WireGuard/SSH tunnel) OR brief maintenance window `mongodump`/`mongorestore` | Phase 5–6 | 1–2 days | Included | Replication lag or partial transaction loss | Collection document counts + SHA-256 financial ledger checksum match; rollback = keep VPS primary | **`5–15 min`** (maintenance window) |
| **Phase 8: Production Validation** | Smoke-test via `/etc/hosts` against AWS IP: auth handover, 56 themes, Ghuba, checkout, M-Pesa/Paystack/Stripe, WhatsApp, SES | Phase 7 | 1 day | Included | Hidden hardcoded IP or CORS failure | 100% critical path checklist green | `0 min` |
| **Phase 9: DNS & Traffic Cutover** | Lower Cloudflare/Hostinger TTL to 60s (48h prior); enable maintenance mode; final DB delta sync; flip A record to AWS IP; start AWS workers | Phase 8 | 1 day | Included | DNS caching / split-brain writes | Real-time Sentry + `/api/health` watch; **Instant Rollback:** flip DNS back to `161.97.149.171` (VPS kept warm for 14 days) | **`5–15 min`** |
| **Phase 10: Post-Migration Optimization** | Right-size instances after 14d metrics; purchase 1-Yr Savings Plan (-35%); decommission Contabo VPS after 30d | Phase 9 | 2–4 weeks | `-35%` compute | Premature VPS deletion | 30-day zero-incident stability sign-off | `0 min` |

*Required Personnel:* 1 Senior DevOps/Cloud Engineer + 1 Backend/Next.js Engineer (part-time over 3–4 weeks).

---

## 11. Phase 10 — Security, Compliance & Operational Requirements

### Current Security Posture (Verified from Refreshed `API_SECURITY_AUDIT.md` — `2026-11-24`)
Moving to AWS **does not substitute for application-layer security**. A live re-scan via `scripts/audit/deep-static-audit.ts` plus line-by-line remediation on `2026-11-24` confirmed that all 10 prior critical findings (`SEC-001`–`SEC-010`) have now been resolved (`0` unauthenticated admin routes, `0` unauthenticated financial routes, `0` hardcoded JWT secrets, `0` wildcard CORS, `0` missing rate limits, `0` unbounded `findMany` across the 1,383 ledger routes). Remaining minor items to close before migration: reconcile 71 newly added disk routes into the CI audit gate, clean up 3 specialized `body.companyId` routes + 1 raw error message (`admin/leads/convert`), and replace static `AKIA...` AWS keys in `.env` with IAM Instance Roles.

### Minimum Secure AWS Architecture (No Bloat)
1. **IAM:** Attach an IAM Instance Profile to EC2 for S3/SES/SSM access — **eliminate long-lived `AKIA...` access keys from `.env`**. Separate IAM policies for Media bucket vs Backup bucket (append-only `PutObject` for backup worker so a compromised app server cannot delete backups!).
2. **Network Isolation:** Security Groups restricting MongoDB (`27017`) and Redis (`6379`) strictly to `127.0.0.1` or internal VPC Security Group IDs. Restrict HTTP/HTTPS ingress to Cloudflare IP ranges (if using Cloudflare). Replace SSH port `2222` with **AWS Systems Manager Session Manager** (free, zero open SSH ports).
3. **Secrets:** Store production secrets in **SSM Parameter Store (Standard tier — FREE)** encrypted with default KMS key (`SecureString`), rather than Secrets Manager (`$20+/mo`).
4. **DDoS & WAF:** Use **Cloudflare Free** (L3/L4/L7 DDoS + 5 custom WAF rules) instead of AWS WAF (`$5–$30+/mo`) + Shield Advanced (`$3,000/mo`).
5. **Data Residency & Compliance (Kenya Data Protection Act, 2019):**
   - Kenya's DPA 2019 permits cross-border transfers (e.g., to EU/South Africa) provided appropriate safeguards (encryption in transit/at rest, contractual DPA clauses, and notification/consent) are in place; **EU (`eu-north-1`/`eu-central-1`) offers GDPR adequacy**, and **`af-south-1`** keeps data on the African continent.
   - All payment card handling is delegated to PCI-DSS Level 1 processors (Stripe/Paystack/PayPal); M-Pesa tokens and tenant secrets are encrypted at rest with AES-256-GCM.

---

## 12. Phase 11 — Three Complete AWS Architecture Proposals

### Architecture A — Lowest Cost AWS ("Lean Single-Node EC2")

```mermaid
flowchart TB
    Users["Users & Webhooks"] --> CF_Edge["Cloudflare Free\n(DNS + DDoS + SSL + Edge Cache)"]
    Users -->|"Direct Upload"| S3["Amazon S3 (eu-north-1)\nMedia + Separate Backup Bucket"]
    Users -->|"Media GET"| CF_CDN["CloudFront (1 TB Free)"] --> S3
    CF_Edge --> EC2

    subgraph VPC["AWS VPC (eu-north-1, Single AZ, Public Subnet — NO NAT GW, NO ALB)"]
        subgraph EC2["1x EC2 t4g.xlarge (4 vCPU, 16 GB RAM, ARM64) + 150 GB EBS gp3"]
            Nginx["Nginx (:80/:443)"]
            PM2["PM2: 2x Next.js (2 GB cap) + 11 Workers"]
            Mongo[("MongoDB 7.0 rs0")]
            Redis[("Redis (12.35 MB)")]
        end
        VPCE["S3 VPC Gateway Endpoint (FREE)"]
    end
    EC2 --> VPCE --> S3
    EC2 --> SES["Amazon SES + SNS"]
```

- **AWS Services Used:** EC2 (`1x t4g.xlarge`), EBS (`150 GB gp3`), S3 (media + backups), CloudFront, SES/SNS, VPC + S3 Gateway Endpoint, IAM, SSM Parameter Store (free), CloudWatch Basic + Budgets. *(Paired with Cloudflare Free.)*
- **Est. Monthly Cost (`eu-north-1`):** **`~$120–$145/mo`** On-Demand | **`~$86–$111/mo`** (1-Yr Savings Plan).
- **Performance:** Comparable to current VPS; `t4g.xlarge` uses burstable CPU credits (monitor `CPUCreditBalance`).
- **Scalability:** Vertical only (up to `m7g.2xlarge`).
- **Reliability:** Single point of failure (single AZ/node), mitigated by automated daily EBS snapshots + 6-hourly S3 `mongodump`.
- **Security:** High (IAM roles, Security Groups, Cloudflare origin shield, SSM Session Manager, encrypted EBS/S3).
- **Migration / Ops Complexity:** **Low** (nearly 1:1 with existing `deploy-release.sh` and PM2).
- **Advantages:** Cheapest true AWS footprint; zero NAT/ALB/ElastiCache/Atlas tax.
- **Disadvantages / Limitations:** Still 3x–4x more expensive than Contabo VPS; 16 GB RAM is tighter than current ~32 GB VPS (requires tuning Next.js memory or `r7g.large`/`t4g.2xlarge`).
- **Estimated Capacity:** ~150–300 active tenants, ~100–250 concurrent users, ~15–30 RPS sustained.
- **First Bottleneck:** RAM contention between Next.js (2x ~2.5 GB) + `video-transcode-worker` (2 GB) + MongoDB WiredTiger cache.
- **Upgrade Path:** Split MongoDB onto its own EC2 node (Architecture B).

---

### Architecture B — Balanced Production AWS ("Separated App & Data Tier")

```mermaid
flowchart TB
    Users["Users & Webhooks"] --> CF_Edge["Cloudflare Free / SaaS\n(DNS + Custom Domain SSL + WAF)"]
    Users -->|"Media"| CF_CDN["CloudFront"] --> S3["Amazon S3 (eu-north-1)\nMedia + Immutable Backup Bucket"]
    CF_Edge --> WebEC2

    subgraph VPC["AWS VPC (eu-north-1, Single AZ — Zero Cross-AZ Tax)"]
        subgraph PubSub["Public Subnet"]
            WebEC2["EC2 m7g.xlarge or t4g.xlarge\n(4 vCPU, 16 GB RAM)\nNginx + PM2 Next.js (x2) + Workers + Redis"]
        end
        subgraph PrivSub["Private / Restricted Subnet (SG-locked)"]
            DBEC2["EC2 t4g.large (2 vCPU, 8 GB RAM)\nDedicated MongoDB 7.0 rs0\n150 GB EBS gp3 (3,000 IOPS)"]
        end
        VPCE["S3 VPC Gateway Endpoint (FREE)"]
    end
    WebEC2 -->|"Private VPC IP (0ms cross-AZ)"| DBEC2
    WebEC2 & DBEC2 --> VPCE --> S3
    WebEC2 --> SES["Amazon SES + SNS"]
```

- **AWS Services Used:** EC2 (`1x t4g.xlarge` App/Workers + `1x t4g.large` MongoDB), EBS (`250 GB gp3` total), DLM EBS Snapshots, S3 + Lifecycle/Glacier, CloudFront, SES/SNS, VPC + S3 Gateway Endpoint, IAM, SSM Parameter Store, CloudWatch Agent (RAM/Disk/DB alarms). *(Paired with Cloudflare Free + Cloudflare for SaaS.)*
- **Est. Monthly Cost (`eu-north-1`):** **`~$200–$235/mo`** On-Demand | **`~$150–$185/mo`** (1-Yr Savings Plan).
- **Performance:** Strong isolation — FFmpeg/Next.js spikes cannot starve MongoDB WiredTiger cache or disk IOPS.
- **Scalability:** Independent vertical scaling of App vs DB; ready to add a 2nd App EC2 + ALB when needed.
- **Reliability:** Higher than Arch A; DB survives app crashes/restarts; automated EBS snapshots + S3 `mongodump`.
- **Security:** Very Good (DB has no public IP; accessible only from App SG on port 27017).
- **Migration / Ops Complexity:** **Low–Medium**.
- **Advantages:** Eliminates app/DB resource contention without paying Atlas (`$180–$450/mo`), ALB, or NAT Gateway taxes.
- **Disadvantages / Limitations:** Single-AZ (no automatic multi-AZ failover); manual MongoDB patching.
- **Estimated Capacity:** ~500–1,500 active tenants, ~400–800 concurrent users, ~40–80 RPS sustained.
- **First Bottleneck:** Single App node CPU/RAM during heavy SSR + worker bursts, or MongoDB single-node write IOPS.
- **Upgrade Path:** Add ALB + 2nd App EC2 + Spot Worker + Atlas M20/M30 (Architecture C).

---

### Architecture C — Growth-Oriented AWS ("Multi-AZ HA & Isolated Workers")

```mermaid
flowchart TB
    Users["Global & East African Users"] --> CF_Edge["Cloudflare Pro + Cloudflare for SaaS\n(Custom Domains, WAF, Edge Cache)"]
    Users --> CF_CDN["CloudFront CDN"] --> S3["Amazon S3 + Glacier"]
    CF_Edge --> ALB["Application Load Balancer (Multi-AZ)"]

    subgraph VPC["AWS VPC (eu-north-1 or af-south-1, 2 AZs)"]
        subgraph WebTier["Auto Scaling Group (2–6x m7g.xlarge / t4g.xlarge)"]
            App1["Web Node AZ-a\nNext.js Standalone"]
            App2["Web Node AZ-b\nNext.js Standalone"]
        end
        subgraph WorkerTier["Isolated Worker Tier"]
            W_IO["EC2 t4g.large\nWhatsApp / AI / Email / Cron Workers"]
            W_Vid["EC2 Spot / ASG (Queue-Scaled)\nDockerized FFmpeg Video Transcoder"]
        end
        Redis[("Amazon ElastiCache (Valkey)\ncache.t4g.small (Multi-AZ optional)")]
    end
    Atlas[("MongoDB Atlas M20/M30\n3-Node Multi-AZ Replica Set + PITR\n(VPC Peering)")]

    ALB --> App1 & App2
    App1 & App2 --> Redis & Atlas & S3
    W_IO & W_Vid --> Redis & Atlas & S3
    W_IO --> SES["Amazon SES + SNS"]
```

- **AWS Services Used:** ALB, EC2 Auto Scaling (`2x+ t4g.xlarge` or `m7g.xlarge`), Dedicated Worker EC2 (`t4g.large`) + Spot EC2 for FFmpeg, ElastiCache Valkey (`cache.t4g.small`), MongoDB Atlas M20/M30 (3-node RS via VPC Peering), S3 + Glacier, CloudFront, SES/SNS, CloudWatch + CloudTrail, IAM, SSM.
- **Est. Monthly Cost (`eu-north-1`):** **`~$625–$1,075/mo`** On-Demand | **`~$530–$950/mo`** (1-Yr Savings Plan).
- **Performance & Reliability:** True Multi-AZ high availability, zero-downtime rolling deployments, automated DB failover + PITR, crash-isolated media/AI workers.
- **Migration / Ops Complexity:** **Medium–High** (requires Cloudflare for SaaS SSL decoupling, ASG AMI/deploy pipeline, Atlas Live Migration).
- **Estimated Capacity:** ~2,000–10,000+ active tenants, ~1,500–5,000 concurrent users, ~150–400 RPS sustained.
- **First Bottleneck:** MongoDB Atlas M20/M30 write throughput / unindexed queries (must fix 335 unbounded `findMany` routes first) or Redis BullMQ throughput.
- **Upgrade Path:** Atlas M40+ with read replicas, multi-region CloudFront/read-routing (`af-south-1` + `eu-north-1`), dedicated enterprise tenant clusters.

---

## 13. Phase 12 — Realistic Capacity & Growth Modelling

### Explicit Modelling Assumptions
*Because live tenant count, RPS, DB GB, and S3 GB are not exposed by `/api/health`, Scenario A baseline values are calibrated from observed live telemetry (`4.5%` CPU, `20.8%` RAM, `12.35 MB` Redis, `11` Redis clients, `0ms` event loop lag) and standard multi-tenant SaaS ratios. Replace Scenario A with exact DB/analytics counts once inspected via SSH.*

| Metric | Scenario A: Current Scale (Baseline Est.) | Scenario B: 10x Growth | Scenario C: 50x Growth | Scenario D: 100x Growth |
| :--- | :---: | :---: | :---: | :---: |
| **Active Tenants (Businesses/Schools)** | ~20–50 active | ~200–500 | ~1,000–2,500 | ~2,000–5,000+ |
| **Peak Concurrent Users** | ~15–40 | ~150–400 | ~750–2,000 | ~1,500–4,000+ |
| **Sustained / Peak RPS** | 1–5 / 15 RPS | 15–40 / 100 RPS | 75–180 / 450 RPS | 150–350 / 900 RPS |
| **DB Operations / Sec** | 20–80 ops/s | 200–600 ops/s | 1,000–3,000 ops/s | 2,000–6,000 ops/s |
| **MongoDB Storage Size** | Est. 1–5 GB | 15–50 GB | 75–250 GB | 150–500 GB+ |
| **S3 Media + Backup Storage** | Est. 10–50 GB | 150–500 GB | 1–3 TB | 2–6 TB+ |
| **Monthly CDN/Web Bandwidth** | Est. 50–150 GB | 500 GB – 1.5 TB | 2.5 – 7.5 TB | 5 – 15 TB+ |
| **Background Jobs / Day** | ~1,000–3,000 | ~15,000–30,000 | ~75,000–150,000 | ~150,000–300,000+ |
| **AI Requests / Day** | ~200–1,000 | ~2,000–10,000 | ~10,000–50,000 | ~20,000–100,000 |
| **Required Compute (vCPU / RAM)** | 4 vCPU / 12–16 GB | 8 vCPU / 24–32 GB | 16–24 vCPU / 64–96 GB | 32–48 vCPU / 128–192 GB |
| **Recommended Architecture** | **Scenario 5 (Hybrid VPS)** | **Arch B (Balanced AWS)** | **Arch C (Growth AWS)** | **Arch C+ (Multi-Node + Sharded/Read-Replica)** |
| **Est. Monthly Hosting Cost** | **`$20–$50/mo`** | **`$150–$235/mo`** | **`$625–$1,075/mo`** | **`$1,400–$2,400/mo`** |
| **First Bottleneck** | **Local Disk (`85.3%`)** & broken backups | **335 unbounded `findMany` queries** + Next.js RAM spikes | **Single-node MongoDB IOPS/RAM** + `ssl-worker` host coupling | **MongoDB primary write contention** + CDN egress cost |

### Exact Infrastructure Transition Thresholds (When to Upgrade)

| Architectural Change | Exact Trigger Threshold |
| :--- | :--- |
| **Prune Disk & Fix Backups** | **IMMEDIATE (Today)** — Disk is already at `85.3%` and backups are 37 days stale. |
| **Add Cloudflare Free Edge** | **IMMEDIATE (Today)** — `$0` cost; solves WAF, DDoS, and Nairobi caching immediately. |
| **Separate MongoDB from App Server** | Sustained DB RAM >40% of host OR disk I/O wait >15% OR DB size >25 GB OR >300 active tenants. |
| **Separate Heavy Workers (`video-transcode`, `ai-workforce`)** | FFmpeg/AI bursts push Web p95 latency >500ms OR BullMQ waiting queue >100 jobs for >5 minutes. |
| **Introduce ALB + 2nd Web Node (Horizontal Scaling)** | Sustained Web CPU >65% across 4+ vCPU OR enterprise SLA requires zero-downtime host patching. |
| **Introduce Autoscaling (ASG)** | Predictable 3x+ diurnal/campaign traffic swings (e.g., school fee deadlines / flash sales). |
| **Move Redis to Managed ElastiCache** | Redis memory >1 GB OR multi-AZ failover required for BullMQ/sessions (currently `12.35 MB`!). |
| **Move MongoDB to Managed Atlas** | DB >50 GB + >1,000 tenants + revenue supports `$200–$450/mo` for automated multi-AZ PITR & zero DBA ops. |
| **Dedicated Tenant Infrastructure** | Single tenant >15% of platform DB/API load AND paying >`$500/mo` Enterprise tier. |
| **Additional AWS Regions** | >30% of paying revenue outside primary region demanding <50ms dynamic API RTT (e.g., `af-south-1` + `eu-central-1`). |

---

## 14. Phase 13 — AWS Cost Control & Billing Management

### Mandatory AWS Guardrails (Zero Cost to Enable)
1. **AWS Budgets:** Set monthly target budget (**`$25/mo`** in Hybrid phase; **`$250/mo`** in Balanced AWS phase) with email + SNS webhook alerts at **50%**, **75%**, **90%**, and **100%** (both actual and forecasted spend).
2. **AWS Cost Anomaly Detection (FREE):** Enable AWS Services monitor alerting on >`$10/day` or >`25%` daily spend spikes (catches runaway S3 egress, CloudWatch logs, or accidentally provisioned NAT Gateways/RDS).
3. **Mandatory Resource Tagging:** Tag every AWS resource with `Environment` (`prod`/`staging`), `Service` (`web`/`db`/`worker`/`media`/`backup`), and `Owner` to enable Cost Explorer attribution.
4. **Compute Commitments & Scheduling:** Never buy Reserved Instances/Savings Plans until 30 days of steady-state CloudWatch utilization confirms right-sizing; then apply a **1-Year No-Upfront Compute Savings Plan (~32–37% off)**. Auto-stop staging EC2 nodes outside working hours (saves ~65%).
5. **Storage Lifecycle Policies:** Automatically transition S3 backups >30d to Glacier and abort incomplete multipart uploads after 7 days.

### Super-Admin Infrastructure & FinOps Dashboard (Architectural Recommendation Only)
SalesmanPro already has `observability-worker` + `MonitoringServer` + `CloudAssetManagerService`. Extending the existing Super-Admin Console (`/super-admin/infrastructure`) with a **FinOps & Capacity View** is straightforward and low-cost:
- **AWS Spend Feed:** Scheduled daily job calling AWS Cost Explorer API (`GetCostAndUsage`, `$0.01/request` = `$0.30/mo`) + AWS Budgets API → cached in MongoDB `PlatformInfraCostSnapshot` (spend by service, environment, 30-day trend, forecast).
- **Live Resource Telemetry:** Already collected by `observability-worker` (CPU, RAM, disk, MongoDB latency, Redis RAM, 13 BullMQ queue depths).
- **Tenant Consumption Leaderboard:** Join `TenantUsageDaily` (API calls, S3 GB, AI credits, emails, BullMQ jobs) to flag top 10 resource consumers and trigger upsell/throttling alerts.
- **Alert Routing:** Route AWS Budget/CloudWatch SNS topics directly into `/api/webhooks/aws-alerts` → Super-Admin dashboard + WhatsApp/Email alert to DevOps.

---

## 15. Phase 14 — Technology & Architecture Decision Matrix (1–10 Scale)

*Higher score = better outcome (10 = best, 1 = worst).*

| Category | Current VPS (As-Is) | Optimized Hybrid *(VPS + CF + AWS S3/SES)* | Minimal AWS (Arch A) | Balanced AWS (Arch B) | Growth AWS (Arch C) | Evidence / Basis |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Monthly Cost** | **9** | **9** | 6 | 5 | 2 | Hybrid ~$20–$50/mo vs Minimal ~$120–$145 vs Balanced ~$200–$235 vs Growth ~$625–$1,075 |
| **Performance** | 7 | **8** | 7 | 8 | **9** | VPS has 95% CPU / 79% RAM headroom; CF adds Nairobi edge cache; Arch B/C isolate DB |
| **Reliability** | 4 | 7 | 6 | 8 | **9** | As-Is penalized for 85.3% disk & 37d backup failure; Arch C adds Multi-AZ HA |
| **Scalability** | 4 | 6 | 5 | 8 | **10** | Single VPS/EC2 is vertically bounded; Arch C scales horizontally |
| **Security** | 5 | 7 | 8 | 8 | **9** | Cloudflare WAF + IAM roles + SG isolation; app-level `SEC-001`–`SEC-010` affect all equally |
| **Operational Simplicity** | **9** | **9** | 8 | 7 | 5 | Single-node PM2 + `deploy-release.sh` is far simpler than Multi-AZ ASG + Atlas |
| **Backup Capability** | 2 | **8** | 8 | 9 | **10** | As-Is broken (37d); streaming `mongodump` → S3 Lifecycle raises Hybrid to 8; Atlas PITR = 10 |
| **Monitoring** | 6 | 7 | 7 | 8 | **9** | Existing `observability-worker` + Sentry + optional CloudWatch alarms |
| **Resource Efficiency** | 8 | **9** | 6 | 7 | 6 | Paying for Multi-AZ HA at 4.5% CPU wastes >80% of spend |
| **Multi-Tenant Suitability** | 6 | 8 | 7 | 8 | **9** | Cloudflare for SaaS removes `ssl-worker` bottleneck across all options |
| **Migration Difficulty** | **10** | **9** | 6 | 5 | 3 | Zero migration on Hybrid vs 2–4 weeks cutover on AWS |
| **Long-Term Sustainability** | 5 | 7 | 6 | **9** | **9** | Hybrid is ideal for 0–10x; Arch B/C is the right destination at >10x |
| **TOTAL SCORE (/120)** | **75** | **94 (Winner Now)** | **80** | **90 (Winner >10x)** | **88 (Winner >50x)** | **Hybrid wins today; Balanced AWS wins at 10x scale.** |

---

## 16. Final Deliverables: Go/No-Go Assessment & Migration Readiness Score

### A–H. Consolidated Management Recommendation

**Strategic Recommendation: ADOPT SCENARIO 5 (OPTIMIZED HYBRID) NOW; PREPARE FOR ARCHITECTURE B (BALANCED AWS) AT >10x SCALE.**

1. **Immediate Actions (Next 7–14 Days — Zero AWS Compute Migration):**
   - **Remediate Disk (`85.3%`):** Inspect `/var/www/salesmanpro/releases/archives/` (unpruned by `deploy-release.sh`), PM2 logs, and MongoDB journal/oplog; reclaim disk to `<50%`.
   - **Fix 37-Day Backup Outage:** Replace in-memory Prisma JSON backup with streaming `mongodump --oplog --archive --gzip` → AES-256-GCM → dedicated S3 Backup Bucket (`eu-north-1`) with lifecycle rules and monthly restore verification.
   - **Fix Critical API Security Defects:** Execute Stage 1 of `API_OPTIMIZATION_ROADMAP.md` (`SEC-001`–`SEC-010`) and cap the 335 unbounded `findMany` queries.
   - **Add Cloudflare Free in front of `salesmanpro.store` & `ghuba.shop`:** Instant DDoS/WAF protection, Nairobi edge caching, and Cloudflare for SaaS custom domain SSL (decoupling `ssl-worker`).
   - **Align PM2 Workers:** Reconcile `deploy-release.sh` with `ecosystem.config.js` so `mascot-task-worker`, `notification-worker`, and `outreach-worker` reload cleanly.
2. **Medium-Term Triggered AWS Migration (When >300–500 Active Tenants or >60% VPS CPU/RAM):**
   - Migrate to **Architecture B (Balanced AWS in `eu-north-1`)** using `t4g.xlarge` (App/Workers) + `t4g.large` (Dedicated MongoDB) with 1-Year Savings Plan (`~$150–$185/mo`).
   - Upgrade to **Architecture C (Multi-AZ + Atlas M20/M30 + ElastiCache + Spot Video Workers)** only when approaching 50x growth or enterprise HA SLA contracts.

### I. Migration Readiness Score (0–100)

| Dimension | Score (/100) | Evidence-Based Justification |
| :--- | :---: | :--- |
| **Architecture** | **72** | Stateless Next.js standalone build + Redis/BullMQ + S3/CloudFront/SES already exist; penalized by host-coupled `domain-ssl-worker` and monolithic PM2 coupling. |
| **Security** | **78** | **Significantly Hardened (`2026-11-24`).** All `SEC-001`–`SEC-010` resolved; `0` unauth admin/financial routes, `0` hardcoded secrets, `0` missing rate limits across 1,383 ledger routes. Remaining: reconcile 71 new routes in CI gate, eliminate static AWS keys in `.env` (use IAM roles), add Cloudflare WAF. |
| **Database Readiness** | **68** | Prisma singleton + MongoDB 7.0 `rs0` are solid and static unbounded `findMany` / N+1 counts are now `0`; remaining gaps are production index parity and unverified live DB size/growth. |
| **Storage Readiness** | **82** | Direct-to-S3 uploads (`unifiedUploadEngine.ts`), CloudFront CDN, and `CloudAssetManagerService` are already live; only legacy `/shared/uploads` & `pdf-editor` remain local. |
| **Scalability** | **68** | `nginx-loadbalancer.conf`, distributed Redis locks, and Dockerized video worker exist; blocked by `ssl-worker` host coupling and per-process cache fallback divergence. |
| **Observability** | **70** | Strong custom `observability-worker` (20s heartbeats, DB/Redis/queue monitors) + Sentry; lacks per-tenant usage telemetry and externalized uptime/billing alerts. |
| **Backup & Recovery** | **25** | **Critical Failure.** 37-day backup outage (`2026-10-18`), non-atomic in-memory OOM-prone `backupEngine.ts`, and no automated restore drills. |
| **Deployment Automation** | **84** | Mature GitHub Actions CI (`deploy.yml`) building standalone tarballs off-server with atomic symlink switching, health probes, and instant rollback (`deploy-release.sh`). |
| **Cost Management** | **60** | Excellent 8-tier AI FinOps strategy and S3/SES usage, but no AWS Budgets/Cost Anomaly alerts, no S3 lifecycle rules verified, and 4 AI direct-bypass routes. |
| **Migration Complexity** | **62** | Moderate overall: compute/Redis/S3 are straightforward, but MongoDB zero-downtime cutover and custom domain SSL decoupling require careful staging validation. |
| **OVERALL READINESS SCORE** | **66.9 / 100** | **NOT READY for immediate production migration.** Backup & Recovery (`25/100` — 37-day outage + OOM-prone `backupEngine.ts`) and disk (`85.3%`) remain the primary blockers; fixing backups/disk raises readiness to **>78/100**. |

---

## 17. Unverified Data Register (Required Before Final Cutover Pricing)

To replace all remaining estimates with 100% verified numbers, run the following **read-only** checks on the VPS and billing portals (not executed during this audit due to lack of SSH/billing credentials):

1. **Contabo VPS Hardware & Invoice:** Exact Contabo plan name, monthly EUR/USD invoice, `lscpu`, `free -h`, `df -h`, `du -sh /var/www/salesmanpro/* /var/lib/mongodb`, and monthly outbound transfer (GB/TB).
2. **MongoDB Live Stats (`mongosh --eval`):** `db.stats()`, top 15 collections by storage/index size, `db.serverStatus().connections`, `rs.status()`, and 30-day document growth rate.
3. **AWS Billing Console (`Account 619710251636`):** Actual last-3-months spend for S3 (`tulivuappsbucket` GB stored + request volume), CloudFront (GB egress), and SES (emails/month).
4. **Live Tenant & Traffic Metrics:** Active paying tenants, daily active users (DAU), peak RPS from Nginx access logs, and monthly AI provider bills (Gemini/Groq/OpenAI).
