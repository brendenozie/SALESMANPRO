# Standard Operating Procedure: Commercial Promotional Video & Multi-Format Creative Production

**SOP Code:** SOP-MKT-MASTER-001 (Consolidated Production Standard)  
**Supersedes:** SOP-MKT-001 through SOP-MKT-012  
**Effective Date:** November 12, 2026  
**Applicability:** Tulivu Creative Studio, SalesmanPro, Ghuba, and Tulivu Apps  
**Authorized By:** Creative Director & Super Admin Studio Executive

---

## 1. PURPOSE & PRODUCTION MANDATE

This Standard Operating Procedure establishes the mandatory end-to-end workflow for producing broadcast-grade commercial advertisements, promotional videos, motion graphics, and digital marketing collateral for:
1. **SalesmanPro:** Modern enterprise business management, POS, inventory, and multi-channel commerce platform.
2. **Ghuba:** The vibrant, all-in-one African discovery, classifieds, and commerce marketplace (`ghuba.shop`).
3. **Tulivu Apps:** Parent engineering laboratory and technology company.

Every video produced under this standard must compete with commercial-grade television and digital advertising standards (Square, Shopify, Replit, Etsy).

---

## 2. PRODUCTION PHASES & GATEWAYS

```
[Phase 1: Creative Strategy] ──> [Gate 1: Script & Storyboard Review]
                                                │
[Phase 2: Asset Capture & Audio] <──────────────┘
           │
           ▼
[Phase 3: Video Assembly & Motion] ──> [Gate 2: Craftsmanship Score >= 90/100]
                                                        │
[Phase 4: Dual-Gated Super Admin Portal] <──────────────┘
  ├─ Gate 1: Creative Approval (Creative Director)
  └─ Gate 2: Publishing Authorization (Super Admin / Commercial Executive)
```

### Phase 1: Creative Strategy, Scriptwriting & Storyboarding
1. **The 3-Second Hook Rule:** The opening 2–5 seconds must establish immediate visual or auditory curiosity. Long corporate logos, abstract spinning globes, or generic feature announcements are strictly forbidden.
2. **7-Part Commercial Narrative:**
   - 1) The Hook (Sensory friction or relatable pain)
   - 2) The Problem (Real business cost, wasted time, lost money)
   - 3) The Discovery (There is a better, modern way)
   - 4) Product Introduction (Sleek UI reveal in context)
   - 5) The Transformation (1-tap action, instant speed, stock sync)
   - 6) Tangible Business Value (Clarity, profit, connection)
   - 7) Emotional Call to Action (Memorable domain & uplifting benefit)
3. **Storyboard Generation:** Every scene must document exact second-by-second timestamps, camera angles, on-screen text, voiceover lines, diegetic sound effects, and safe zone boundaries.

### Phase 2: High-Fidelity Asset Capture & Studio Sound
1. **High-DPI Screen Recording:**
   - Screen recordings of `duka-yangu.salesmanpro.store` and `ghuba.shop` must be captured at 2x Retina resolution (`1920x1080` or `1080x1920`) using Chromium Playwright with smoothed cursor interpolation.
   - Never use low-bitrate compressed WebM recordings directly in final broadcast masters.
2. **Audio Voiceover & Stems:**
   - Voiceovers must be generated or recorded with studio clarity (-14 LUFS, 48,000 Hz, stereo).
   - Windows SAPI mono fallback audio is strictly prohibited for commercial releases.
3. **Diegetic Sound Foley:**
   - Product interactions must feature crisp, satisfying sound design: barcode scanner beeps, capacitive screen taps, M-Pesa notification chimes, camera shutter clicks, and paper feed sounds.
   - Background music must be dynamically ducked by **-14 dB** beneath all spoken dialogue.

### Phase 3: Video Assembly, Motion Design & Encoding
1. **Hybrid Production Engine:**
   - **Automated Fallback Engine:** FFmpeg 6.1.1 parses concatenated sequences, scales high-framerate clips, applies mobile-safe subtitles (`y=1460px`), normalizes audio loudness, and outputs faststart MP4.
   - **Adobe Creative Suite Engine:** Premiere Pro projects (`.prproj`), Photoshop key visuals (`.psd`), and Illustrator vector branding (`.svg`) are programmatically synthesized and verified for desktop finishing.
2. **Mandatory Video Encoding Standards:**
   - **Codec:** H.264 (libx264, High Profile, Level 4.2).
   - **Aspect Ratio:** 9:16 Vertical Master (`1080x1920`), 1:1 Square Feed (`1080x1080`), 16:9 Landscape (`1920x1080`).
   - **Frame Rate:** Constant 30.0 fps (Progressive).
   - **Video Bitrate:** 12.0 Mbps target (CRF 18 VBR) with minimum 8.0 Mbps on dynamic motion scenes.
   - **Audio:** AAC-LC Stereo, 48,000 Hz, 320 kbps, -14.0 LUFS (+/- 1.0 LUFS).
   - **Container:** MP4 with `moov` atom at file beginning (`+faststart`) for instant mobile streaming.

### Phase 4: Quality Certification & Dual-Gated Governance
1. **10-Dimension Craftsmanship Audit:**
   No campaign can be presented to management without scoring at least **90.0 out of 100.0** across:
   - Hook Efficacy (15 pts)
   - Storytelling & Structure (15 pts)
   - Visual Quality & Grading (15 pts)
   - Motion Design & Pacing (15 pts)
   - Sound Design & Mix (10 pts)
   - Product Demonstration (10 pts)
   - Brand Identity (5 pts)
   - Cognitive Clarity (5 pts)
   - Call to Action (5 pts)
   - Platform Fit & Safe Zones (5 pts)
2. **Strict Dual-Gated Approval Invariant:**
   - **Gate 1 (Creative Approval):** Granted exclusively by the Creative Director based on craftsmanship and artistic execution.
   - **Gate 2 (Publishing Authorization):** Granted exclusively by the Super Admin / Commercial Executive based on ad spend, release windows, and business readiness.
   - **Server-Side Security Invariant:** Gate 2 *cannot* be approved unless Gate 1 is already marked *Approved by Creative Director*.

---

## 3. ASSET ARCHIVAL & PRODUCTION DIRECTORY STRUCTURE

All campaign artifacts must be persisted in the standard production repository:
```
docs/creative-studio/
├── CONFIG/         # App versions, presets, brand guidelines
├── REFERENCES/     # 18 audited commercial benchmark campaigns
├── CAMPAIGNS/      # Campaign strategies, scripts, storyboards
├── PROJECTS/       # Native Premiere, Photoshop, and Illustrator files
├── data/           # campaigns.json persistent store
└── SOP/            # Detailed SOPs (SOP-MKT-001 to SOP-MKT-012)
```

---

**Approved by:** Super Admin & Creative Director  
**Compliance Standard:** ISO-9001 Media Quality Framework

