# PHASE 5 VISUAL PRODUCTION SOP & TOOLING ARCHITECTURE
**Tulivu Creative Studio — Next-Generation Commercial Production Standard Operating Procedure**
*Date: November 12, 2026 | Focus: Multi-Tool Motion Design, Device Framing, and Kinetic UI Synthesis*

---

## 1. Core Production Philosophy

**"Automation should accelerate professional creativity, not replace it with repetitive templates."**

In Phase 5, the production pipeline departs completely from static PNG scene concatenation. The studio utilizes an integrated multi-tier toolchain:
- **Playwright & Headless Chrome:** For capturing pixel-perfect, interactive 60fps WebM/MP4 recordings of the live software with simulated realistic cursor movements, button hover states, and dynamic data input.
- **Node.js Canvas / SVG / Photoshop:** For rendering layered 2.5D visual components, 3D device frames (tablets and smartphones with rounded bezels, camera cutouts, and realistic glass glares), and rich environmental textures.
- **FFmpeg Advanced Filtergraphs:** For multi-stream compositing, layered depth overlays, animated masking, motion blur, kinetic typography, dynamic camera push-ins, and audio ducking.
- **Adobe Premiere Pro / JSX Scripts:** For high-end timeline arrangement, color grading LUTs, and non-linear audio mastering where local Adobe automation is triggered.

---

## 2. Mandatory Production Stages & Review Gates

```
[Stage 1: Creative Concept & Script] 
                 │
                 ▼
[Stage 2: Scene-by-Scene Storyboard & Motion Plan]
                 │
                 ▼
[Stage 3: Authentic Product UI Screen Capture (Playwright / Headless Video)]
                 │
                 ▼
[Stage 4: 2.5D Visual Asset & Device Mockup Synthesis (Node Canvas / SVG)]
                 │
                 ▼
[Stage 5: 5-8 Second Proof-of-Concept Production & Review Gate] ◄── MANDATORY STOP GATE
                 │ (Must Pass Visual Craftsmanship >= 90/100)
                 ▼
[Stage 6: Full Commercial Assembly & Motion Design (FFmpeg Multi-layer Graph)]
                 │
                 ▼
[Stage 7: EBU R128 Audio Mastering & Dialogue Ducking]
                 │
                 ▼
[Stage 8: Independent Creative QA (100-Point Metric)] & Technical QA (FFprobe / BS.1770)
                 │
                 ▼
[Stage 9: Gate 1 Craftsmanship Approval]
                 │
                 ▼
[Stage 10: Gate 2 Publishing Authorization] (LOCKED in Staging by Default)
```

---

## 3. The 5–8 Second Proof-of-Concept (PoC) Review Protocol

Before producing full 30-second masters and platform cutdowns, the studio **must render an authentic 5–8 second Proof-of-Concept clip** for each brand representing Scene 1 (the hook) and Scene 2 (the transition into the product demonstration).

### PoC Evaluation Criteria (The "Stop & Redesign" Check):
1. **Does it look like a slide presentation?** If yes, **REJECT IMMEDIATELY**.
2. **Is there continuous organic motion or camera drift?** Must feature realistic perspective, not flat static graphics.
3. **Is the product demonstrated in a realistic device frame?** Must be housed in a high-res mobile/tablet mockup with natural proportions.
4. **Is the audio punchy and sound-designed?** Must feature sound effects aligned with visual actions (shutter click, scanner beep, UI pop).
5. **Is the typography minimal and integrated?** Max 3–5 words per scene.

*Only after the PoC passes this checklist does the pipeline proceed to full commercial production.*

---

## 4. Multi-Layer FFmpeg Motion Filtergraph Blueprint

To achieve broadcast-grade visual depth without relying on Adobe Premiere manual rendering, the FFmpeg engine executes layered compositing:

```bash
# Example Layered Compositing Architecture:
# Stream 0: Background Environment (Warm cinematic gradient / blurred store interior with slow drift)
# Stream 1: Device Frame / Mockup (Tablet or Smartphone PNG with transparent screen cutout)
# Stream 2: Authentic Software Screen Recording (Scaled and cropped to fit device screen bounds)
# Stream 3: Kinetic UI Overlay (Floating badges, scanner laser beams, checkmark bursts)
# Stream 4: Master Audio Bed (Stereo 48kHz, voiceover ducked, SFX aligned)

ffmpeg -i bg_ambient.png -i raw_ui_recording.mp4 -i device_mockup.png -i master_audio.m4a \
-filter_complex "
  [0:v]zoompan=z='min(zoom+0.0005,1.06)':d=210:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[bg];
  [1:v]scale=900:1600[screen];
  [2:v]scale=960:1680[frame];
  [frame][screen]overlay=30:40[device];
  [bg][device]overlay='(W-w)/2':'(H-h)/2 + sin(t*2)*15'[composite];
  [composite]drawtext=text='StorePOS Checkout':fontcolor=white:fontsize=44:x=(w-text_w)/2:y=180:box=1:boxcolor=black@0.4:boxborderw=12[final_v]
" -map "[final_v]" -map 3:a -c:v libx264 -b:v 8M -maxrate 12M -bufsize 16M -c:a aac -b:a 320k output.mp4
```

*This filtergraph creates floating device parallax (`sin(t*2)*15`), ambient background drift, crisp device framing, and clean vector typography overlays.*

---

## 5. Safe Area & Multi-Platform Layout Standards

For 9:16 vertical video across TikTok, Instagram Reels, and YouTube Shorts:
- **Top Safe Margin:** 150px (Reserved for platform headers, search icons).
- **Bottom Safe Margin:** 320px (Reserved for usernames, captions, sound titles).
- **Right Safe Margin:** 120px (Reserved for like, comment, share, and bookmark buttons).
- **Active Visual Zone:** All critical device interactions and text overlays must remain centered between $Y = 200\text{px}$ and $Y = 1580\text{px}$.

*Full SOP published in `docs/creative-studio/PHASE_5_VISUAL_PRODUCTION_SOP.md`.*

