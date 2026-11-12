---
name: salesmanpro-video-marketing
description: Master production toolkit, creative reference library, and standard operating procedure for producing broadcast-grade commercial videos, social reels, motion design, and marketing collateral for SalesmanPro, Ghuba, and Tulivu Apps using Playwright, FFmpeg, Adobe Premiere Pro, Photoshop, and Illustrator.
---

# Tulivu Creative Studio: Master Video Marketing & Production Skill

This skill provides verified procedures, production standards, and automation recipes for authoring, editing, and certifying commercial promotional videos across the Tulivu ecosystem:
1. **SalesmanPro:** Business management, StorePOS, inventory synchronization, and multi-channel commerce.
2. **Ghuba:** The vibrant African marketplace connecting buyers, sellers, and services (`ghuba.shop`).
3. **Tulivu Apps:** Parent engineering laboratory and technology company.

---

## 1. Core Operating Philosophy: The Hybrid Production Model

To guarantee broadcast commercial excellence and avoid flat-presentation pitfalls:
- **Permanent Golden Rule:** Automation should accelerate professional creativity, not replace it with repetitive templates.
- **The "Text-Card Trap" Ban:** Never build commercials around sequences of solid color boxes with written text. Full-screen typography cards as the primary storytelling device are strictly prohibited.
- **Visual Storytelling & Proof of Concept:** Every commercial must follow the "Show, Don't Tell" mandate with human empathy, relatable environments, and authentic product screen recordings. Before full production, an authentic 5–8 second Proof-of-Concept (PoC) must be produced and approved.
- **Headless Automation:** Automated capture (Chromium Playwright), audio normalization (-14 LUFS), mobile-safe typography (`y=200px` to `1580px`), and multi-format MP4 rendering are executed via Node.js and the native FFmpeg engine.
- **Adobe Creative Suite Validation:** Premiere Pro (`.prproj`), Photoshop (`.psd`), and Illustrator (`.svg`/`.ai`) project assets are synthesized programmatically to industry standards and verified for desktop finishing by creative editors.
- **Dual-Gated Governance:** Creative craftsmanship (Gate 1) is evaluated independently from commercial publishing authorization (Gate 2). Gate 2 remains locked by default until stakeholder sign-off.

---

## 2. Production Checklist & Workflow

### Step 1: Creative Script & Storyboard Authoring
- Review brand identity in [brand-guidelines.md](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/creative-studio/CONFIG/brand-guidelines.md).
- Follow the 7-part commercial narrative: Hook (0-5s) -> Problem -> Discovery -> Product Reveal -> Transformation -> Benefits -> Call to Action.
- Verify that every scene respects vertical 9:16 mobile safe areas (top 250px and bottom 380px cleared of critical text).

### Step 2: Screen & Audio Capture
- Capture high-DPI (2x Retina) product interactions from authenticated tenants:
  - SalesmanPro: StorePOS, optical barcode scan, multi-tender M-Pesa modal, real-time stock sync.
  - Ghuba: 60-second listing flow, multi-category discovery feed, 1-tap WhatsApp chat CTA.
- Normalize voiceover audio to -14.0 LUFS with AAC-LC 48kHz stereo.
- Apply dynamic background music ducking (-14 dB under speech).

### Step 3: Multi-Format Assembly & FFmpeg Rendering
- Execute `scripts/assemble-broadcast-video.js` with verified encoding flags:
  - Video Codec: `libx264`, High Profile, Level 4.2.
  - Rate Control: CRF 18 (target 12–16 Mbps VBR on dynamic scenes).
  - Audio: AAC-LC 48,000 Hz, 320 kbps.
  - Faststart: `-movflags +faststart`.
  - Subtitles: Scaled, styled, and positioned above the bottom UI navigation zone.

### Step 4: Adobe Project Generation
- Synthesize Gzipped Premiere Pro project XML (`.prproj`) linking raw clips, audio stems, and graphics.
- Generate layered Photoshop key visuals (`.psd`) and ExtendScript (`.jsx`) for promotional thumbnails.
- Export clean, scalable vector brand marks (`.svg`) for Illustrator finishing.

### Step 5: Super Admin Studio Certification
- Access `/super-admin/creative-studio`.
- Audit video craftsmanship against the 10-dimension rubric (Target: >= 90/100).
- Gate 1: Grant Creative Approval if craftsmanship meets broadcast standards.
- Gate 2: Super Admin grants Publishing Authorization once marketing budget and launch dates are confirmed.

---

## 3. Reference Standards & Documentation Links

- **Consolidated Production SOP:** [UPDATED_PRODUCTION_SOP.md](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/creative-studio/UPDATED_PRODUCTION_SOP.md)
- **Adobe Capability Matrix:** [ADOBE_CAPABILITY_MATRIX.md](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/creative-studio/ADOBE_CAPABILITY_MATRIX.md)
- **18 Commercial Case Studies:** [reference-analysis.md](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/creative-studio/REFERENCES/BENCHMARKS/reference-analysis.md)
- **SalesmanPro Flagship Campaign:** [FLAGSHIP_SALESMANPRO_CAMPAIGN.md](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/creative-studio/FLAGSHIP_SALESMANPRO_CAMPAIGN.md)
- **Ghuba Flagship Campaign:** [FLAGSHIP_GHUBA_CAMPAIGN.md](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/creative-studio/FLAGSHIP_GHUBA_CAMPAIGN.md)
- **Encoding Presets:** [export-presets.md](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/creative-studio/CONFIG/export-presets.md)
