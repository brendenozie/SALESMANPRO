---
name: salesmanpro-video-marketing
description: >-
  Standard operating procedure and production automation toolkit for creating, recording,
  editing, and exporting high-converting marketing videos and product demonstrations
  for SalesmanPro using Playwright, FFmpeg, Adobe Premiere Pro, Photoshop, and Illustrator.
---

# SalesmanPro Video Marketing Production System

This skill teaches any AI agent or operator how to autonomously research, plan, record, edit, and produce broadcast-quality marketing videos for SalesmanPro without repeating initial discovery or tooling setup.

---

## 1. Quick Start & Production Workspace

The dedicated video production workspace is located at:
```text
c:\Users\Brenden\Desktop\SalesForce\SalesmanPro-Marketing\
├── 00-Production-System/        # FFmpeg engine, recording recipes, automation scripts
├── 01-Product-Research/         # Target audiences & Feature Marketing Matrix
├── 02-Feature-Library/          # SALESMANPRO_FEATURE_LIBRARY.md (Verified capabilities)
├── 03-Screen-Recordings/        # Raw master screen recordings (.webm)
├── 04-Screenshots/              # 2x Retina workflow screenshots
├── 05-Brand-Assets/             # Title cards, logos, color palettes
├── 06-Scripts-Storyboards/      # Master storyboards & creative briefs
├── 07-Premiere-Projects/        # Editable Adobe Premiere Pro (.prproj) projects
├── 08-Photoshop-Projects/       # Layered Photoshop thumbnail templates
├── 09-Illustrator-Projects/     # Master vector branding assets (.svg, .ai)
├── 10-Audio-Voiceovers/         # Voiceover stems & background music beds
├── 11-Exports/                  # Finished video masters (.mp4)
├── 12-Platform-Variants/        # Cross-platform specs (TikTok, Reels, Shorts)
├── 13-Campaign-Analytics/       # 3-Day Campaign roadmap & KPI tracking
├── 14-Production-Documentation/ # SOPs, Environment Audit, Quality Scorecard
└── 15-Reusable-Templates/       # Reusable caption & timeline presets
```

---

## 2. Core Operational Rules & Constraints

1. **Strict Ownership Restriction:**  
   Only create, modify, or record stores owned by **`brendenozie@gmail.com`** (primary test store: **Duka Yangu**, slug: `duka-yangu`). Never modify external merchants' live data.
2. **Authenticity Guarantee:**  
   Every product interaction, price calculation, and checkout confirmation must be recorded from genuine software behavior. Zero simulated fake screens.
3. **Quality Benchmark:**  
   Every video must pass the 100-point evaluation rubric (`VIDEO_BENCHMARK_SCORECARD.md`) with a minimum score of **85 / 100**.

---

## 3. Standard Production Journey for New Videos

```mermaid
flowchart TD
    A["1. Select Verified Feature<br>(SALESMANPRO_FEATURE_LIBRARY.md)"] --> B["2. Draft Storyboard<br>(HPDRBC 6-Stage Formula)"]
    B --> C["3. Capture / Reuse Footage<br>(Playwright + Chrome 1080x1920)"]
    C --> D["4. Produce Audio Stem<br>(Voiceover + Music Ducking)"]
    D --> E["5. Master Assembly<br>(FFmpeg / Premiere Pro)"]
    E --> F["6. Quality Audit (Score >= 85)<br>(SOP-MKT-003)"]
```

### Step 1: Feature Selection
Consult [`02-Feature-Library/SALESMANPRO_FEATURE_LIBRARY.md`](file:///c:/Users/Brenden/Desktop/SalesForce/SalesmanPro-Marketing/02-Feature-Library/SALESMANPRO_FEATURE_LIBRARY.md) and [`01-Product-Research/FEATURE_MARKETING_MATRIX.md`](file:///c:/Users/Brenden/Desktop/SalesForce/SalesmanPro-Marketing/01-Product-Research/FEATURE_MARKETING_MATRIX.md). Prioritize features based on customer problem severity and visual demonstration speed.

### Step 2: Storyboard Creation
Follow the **HPDRBC Framework**:
1. **Hook (0-3s):** Disrupt feed with a high-stakes problem question.
2. **Problem (3-8s):** Show the pain of manual inefficiency.
3. **Demonstration (8-20s):** Clean, deliberate cursor actions on real product cards.
4. **Result (20-26s):** Completed transaction / updated inventory / generated invoice.
5. **Benefit (26-30s):** Translate action into executive value (peace of mind, profit clarity).
6. **Call to Action (30-35s):** Direct user to `salesmanpro.store`.

### Step 3: Screen Recording
- Use [`00-Production-System/FEATURE_RECORDING_RECIPES/`](file:///c:/Users/Brenden/Desktop/SalesForce/SalesmanPro-Marketing/00-Production-System/FEATURE_RECORDING_RECIPES/) for proven capture scripts.
- To record new workflows, launch Playwright with `recordVideo: { dir: '03-Screen-Recordings', size: { width: 1080, height: 1920 } }`.
- Inject the NextAuth session token for `brendenozie@gmail.com` into context cookies.
- Save raw video as `RAW_<FEATURE>_VERTICAL_1080x1920.webm`.

### Step 4: Audio Production
- Synthesize voiceover track: `scripts/generate-voiceover.ps1`.
- Synthesize / mix background music: `scripts/generate-background-track.js`.
- Duck music by `-14dB` under voice:
  ```bash
  ffmpeg -y -i voiceover.wav -i music.wav -filter_complex "[0:a]atempo=1.38,volume=1.8[vo];[1:a]volume=0.22[bg];[vo][bg]amix=inputs=2:duration=first[aout]" -map "[aout]" mixed_audio.m4a
  ```

### Step 5: Video Assembly & Adobe Projects
- Generate or open Premiere Pro project:
  ```powershell
  & "C:\Program Files\Adobe\Adobe Premiere Pro 2023\Adobe Premiere Pro.exe" "07-Premiere-Projects\SalesmanPro_Hero_Video_01.prproj"
  ```
- Or run automated FFmpeg render via `scripts/assemble-hero-video.js` to produce the final broadcast MP4 at `11-Exports/`.
- Ensure captions are locked at `y = 1480px` (clearing TikTok/Reels bottom overlays).

### Step 6: Post-Production Evaluation
Run the scorecard audit in `14-Production-Documentation/VIDEO_BENCHMARK_SCORECARD.md`. Only release videos scoring **85 / 100** or higher.

