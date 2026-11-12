# SOP-MKT-001: Master Commercial Video Production Workflow

**Document Version:** 2.0  
**Effective Date:** November 2026  
**Owner:** AI Creative Studio / Production Automation Lead  
**Scope:** Applies to all commercial advertisements, product showcases, social reels, and launch films for SalesmanPro, Ghuba, and Tulivu Apps.

---

## 1. Objective

Establish a deterministic, professional, repeatable 9-stage production pipeline that takes any creative concept from initial brief to broadcast-quality multi-platform distribution.

```mermaid
flowchart LR
    S1["1. Campaign Planning"] --> S2["2. Creative Research"]
    S2 --> S3["3. Script Development"]
    S3 --> S4["4. Storyboarding"]
    S4 --> S5["5. Asset Creation"]
    S5 --> S6["6. Premiere Pro Editing"]
    S6 --> S7["7. Quality Assurance"]
    S7 --> S8["8. Multi-Platform Export"]
    S8 --> S9["9. Performance Telemetry"]
```

---

## 2. Stage-by-Stage Production Lifecycle

### Stage 1: Campaign Planning & Creative Brief
- Identify target audience, buyer persona, product focus, and emotional core.
- Define the single key message (e.g. *"Stop running your store on paper"*).
- Specify distribution platforms (TikTok, Instagram Reels, YouTube Shorts, YouTube Desktop, Web Hero).
- Establish exact time constraints (15s bumper, 30s social commercial, 60s explainer).
- Register campaign in `docs/creative-studio/CAMPAIGNS/<product>/`.

### Stage 2: Creative Research & Reference Benchmarking
- Inspect verified product capabilities (`SALESMANPRO_FEATURE_LIBRARY.md` or Ghuba marketplace features).
- Consult the **Reference Library** (`docs/creative-studio/REFERENCES/`).
- Review 3–5 benchmark references (e.g. Square for Retail, Replit Launch, Etsy "Keep Commerce Human", Shopify videos).
- Extract 3 key creative techniques to employ (e.g. kinetic typography slam, split-screen comparison, audio-synchronized UI snapping).

### Stage 3: Script Development (The 7-Stage Commercial Formula)
- Structure:
  1. **The Hook (0–3s):** High-stakes question, tension, or visual anomaly.
  2. **The Problem (3–8s):** Relatable operational friction or everyday frustration.
  3. **The Pivot / Opportunity (8–12s):** Introduction of a better, smarter way.
  4. **The Product Reveal (12–16s):** Seamless presentation of the platform in action.
  5. **The Transformation (16–24s):** Live demonstration of friction resolving into speed.
  6. **The Tangible Benefit (24–28s):** Time saved, revenue increased, clarity achieved.
  7. **The Call to Action (28–32s):** Single friction-free next step and clear destination URL.
- Read script aloud with stopwatch to verify exact syllable timing (approx. 130–145 words per minute).

### Stage 4: Storyboarding & Composition Architecture
- Break script into individual shots with millisecond timestamps.
- Define camera movement (push-in, pan, tracking, static macro).
- Frame composition according to platform safe zones (e.g. vertical safe zone keeping key text between `y=320px` and `y=1520px`).
- Document on-screen text, audio cues, voiceover line, and transition type.

### Stage 5: Asset Production & Live Capture
- Capture 100% authentic software interactions using Playwright and High-DPI Chrome viewport.
- Record at 60fps or high-bitrate 30fps without simulated cursors or fake mockup graphics.
- Generate studio-quality neural voiceovers at 48,000 Hz Stereo.
- Source or synthesize licensed music tracks matching the product aesthetic.
- Assemble Foley and sound effects (UI clicks, register dings, swooshes, notification chimes).
- Build vector brand elements and graphic overlays in Illustrator and Photoshop.

### Stage 6: Assembly & Motion Design in Adobe Premiere Pro
- Generate timeline sequence using `.prproj` XML pipeline or open Premiere Pro 2023.
- Place master video on Video Track 1, UI highlights and callouts on Video Track 2, captions on Video Track 3.
- Place voiceover on Audio Track 1, sound effects on Audio Track 2, background music on Audio Track 3.
- Apply dynamic audio ducking: background music attenuated by `-14 dB` to `-18 dB` under voice.
- Color grade footage using brand-consistent LUTs (high-contrast indigo/slate for SalesmanPro; warm saturated natural tones for Ghuba).

### Stage 7: Quality Assurance & Super Admin Review
- Audit video against the 100-Point Creative Quality Scorecard (`SOP-MKT-011`).
- Verify minimum score threshold of **85 / 100**.
- Check zero PII, zero fake claims, correct spellings, readable captions, balanced audio.
- Submit to Super Admin Console (`/super-admin/creative-studio`) for executive sign-off.

### Stage 8: Multi-Platform Rendering & Optimization
- Render master broadcast file (H.264 High Profile, CRF 18 / 15 Mbps VBR 2-pass, 48kHz AAC 320 kbps).
- Export native platform variants:
  - **Vertical (9:16, 1080×1920):** TikTok, Instagram Reels, YouTube Shorts.
  - **Landscape (16:9, 1920×1080 / 3840×2160):** YouTube Main, Website Hero, TV Broadcast.
  - **Square (1:1, 1080×1080):** Facebook Feeds, LinkedIn, WhatsApp Status.
- Generate high-CTR custom video thumbnails using Photoshop templates.

### Stage 9: Performance Telemetry & Continuous Improvement
- Track campaign KPIs: 3-second hook retention, completion rate, CTR, and store signups.
- Record findings in `docs/creative-studio/PERFORMANCE/campaign-results.md`.
- Feed creative learnings back into the Reference Leaderboard for subsequent productions.

