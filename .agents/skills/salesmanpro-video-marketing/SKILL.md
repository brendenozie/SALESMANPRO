---
name: salesmanpro-video-marketing
description: >-
  Standard operating procedure, creative reference library, and production automation toolkit
  for creating, recording, editing, and producing broadcast-quality commercial videos, reels,
  and digital advertisements for SalesmanPro, Ghuba, and Tulivu Apps using Playwright, FFmpeg,
  Adobe Premiere Pro, Photoshop, and Illustrator.
---

# Tulivu Creative Studio: Commercial Production System & Agent Knowledge Base

This skill enables any autonomous agent or human creator to plan, storyboard, record, edit, evaluate, and package broadcast-ready commercial advertisements and social reels for **SalesmanPro**, **Ghuba**, and **Tulivu Apps** without re-discovering tooling or repeating setup.

---

## 1. Studio Knowledge Base Sitemap (`docs/creative-studio/`)

All permanent studio documentation, verified workflows, and creative assets are persisted in:
`c:\Users\Brenden\Desktop\SalesForce\SalesMan\docs\creative-studio\`

| Directory / File | Content & Role in Production |
| :--- | :--- |
| **`README.md`** | Master operational overview and studio principles ("No ordinary slideshows"). |
| **`SOP/`** | 12 Complete Standard Operating Procedures: `SOP-MKT-001` through `SOP-MKT-012` covering campaign planning, scriptwriting (7-stage curve), storyboarding, High-DPI capture, Premiere Pro assembly, Photoshop artwork, Illustrator branding, neural audio mixing (-14dB ducking), broadcast encoding, 100-point QA audit, and social syndication. |
| **`CONFIG/`** | Verified application paths (Premiere Pro 2023, Photoshop 2020, Illustrator 2022), Windows font escaping rules (`fontfile='C\\:/Windows/Fonts/arialbd.ttf'`), export presets (CRF 18 broadcast), safe zones (`y=1480px`), and brand guidelines. |
| **`REFERENCES/`** | The 18 verified commercial advertising case studies (Square for Retail, Shopify, Replit, ElevenLabs, Notion, Slack, Airtable, Loom, Zelios, Opzami, Markingo, Etsy, eBay, Amazon Ads, Jumia Kenya, OLX) and the Benchmark Quality Leaderboard. |
| **`CAMPAIGNS/`** | Active, approved, and versioned campaign strategies, scripts, and storyboards for `salesmanpro/`, `ghuba/`, and `tulivu-apps/`. |
| **`TROUBLESHOOTING/`** | Registry of known system issues (`known-issues.md`) and verified solutions (`verified-solutions.md`), including Windows COM automation workarounds and fontconfig fixes. |
| **`PERFORMANCE/`** | Campaign audit reports, telemetry tracking, and iterative creative improvement logs. |
| **`data/campaigns.json`** | Persistent campaign state backing the Super Admin Creative Studio portal. |

---

## 2. Core Operational Rules & Constraints

1. **Brand Separation & Personality Standards:**
   - **SalesmanPro:** Modern dark slate, rich indigo (`#4F46E5`), cyan accents, authoritative, transformational, 1-tap StorePOS, automated reconciliation.
   - **Ghuba:** Vibrant African sun amber (`#D97706`), marketplace emerald (`#059669`), warm natural light, community-driven, full-screen vertical discovery feed, 60-second mobile listing, WhatsApp direct enquiries.
   - **Tulivu Apps:** Minimalist obsidian (`#050505`), platinum silver, architectural 3D lines, visionary technology leadership.
2. **Strict Merchant Tenant Isolation:**
   - For SalesmanPro: Only record or test stores owned by `brendenozie@gmail.com` (primary demo tenant: **Duka Yangu**, slug: `duka-yangu`). Never modify external merchants' live data.
3. **Authenticity Guarantee:**
   - Every product interaction, price calculation, and checkout confirmation must be recorded from genuine running software behavior via Playwright. Zero simulated fake screens.
4. **Dual-Gated Approval Rule:**
   - **Gate 1 (Creative Approval):** Video must score $\ge 85 / 100$ on the 100-Point Scorecard (`SOP-MKT-011`) and receive Creative Director signoff in the Super Admin portal (`/super-admin/creative-studio`).
   - **Gate 2 (Publishing Authorization):** Separate executive authorization required before any video is released to live social media or paid ad networks.

---

## 3. The 9-Stage Commercial Production Journey

```mermaid
flowchart TD
    A["1. Campaign Brief (SOP-002)"] --> B["2. Benchmark Reference (REFERENCES/)"]
    B --> C["3. Scriptwriting: 7-Stage Arc (SOP-003)"]
    C --> D["4. Storyboard & Safe Zones (SOP-004)"]
    D --> E["5. Live Capture & 48kHz Audio (SOP-005, 009)"]
    E --> F["6. Premiere Pro / FFmpeg Master (SOP-006, 010)"]
    F --> G["7. 100-Point QA Audit (SOP-011)"]
    G --> H["8. Super Admin Review (/super-admin/creative-studio)"]
    H --> I["9. Multi-Platform Syndication (SOP-012)"]
```

---

## 4. Cold-Start Retrieval Protocol for Agents

When instructed to create a new promotional video or marketing campaign:
1. **Read Brand Guidelines:** `docs/creative-studio/CONFIG/brand-guidelines.md`
2. **Review Campaign Strategy:** `docs/creative-studio/CAMPAIGNS/<product>/campaign-strategy.md`
3. **Consult the Benchmark Leaderboard:** `docs/creative-studio/REFERENCES/BENCHMARKS/reference-leaderboard.md`
4. **Draft Script using the 7-Stage Formula:** `docs/creative-studio/SOP/script-writing.md`
5. **Frame Storyboard within Safe Zones:** `docs/creative-studio/CONFIG/video-formats.md` (keep text between `y=320px` and `y=1480px`)
6. **Encode with Broadcast Parameters:** `docs/creative-studio/CONFIG/export-presets.md` (CRF 18, 48kHz audio, faststart)
7. **Audit against 100-Point Rubric:** `docs/creative-studio/SOP/quality-assurance.md`
8. **Register in Database:** Update `docs/creative-studio/data/campaigns.json` so the campaign appears in the Super Admin Console at `http://localhost:3000/super-admin/creative-studio`.
