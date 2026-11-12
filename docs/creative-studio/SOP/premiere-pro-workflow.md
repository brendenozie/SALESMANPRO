# SOP-MKT-006: Adobe Premiere Pro Project & Assembly Workflow

**Document Code:** SOP-MKT-006  
**Target Application:** Adobe Premiere Pro 2023 (`v23.x`)  
**Executable:** `C:\Program Files\Adobe\Adobe Premiere Pro 2023\Adobe Premiere Pro.exe`

---

## 1. Project Organization & Sequence Architecture

Every commercial project in Premiere Pro must adhere to the standardized directory and track architecture:

```text
Project: <Campaign_Name>.prproj
├── Sequences/
│   ├── SEQ_MASTER_VERTICAL_1080x1920_30fps
│   ├── SEQ_MASTER_LANDSCAPE_1920x1080_30fps
│   └── SEQ_MASTER_SQUARE_1080x1080_30fps
├── Bin: 01_FOOTAGE/ (Raw screen captures & camera video)
├── Bin: 02_GRAPHICS/ (Photoshop covers, Illustrator vectors, title cards)
├── Bin: 03_AUDIO_VO/ (Studio neural voiceover stems)
├── Bin: 04_AUDIO_SFX/ (Foley, UI clicks, scanner beeps, whooshes)
└── Bin: 05_AUDIO_MUSIC/ (Licensed music beds)
```

### Track Layout Standard:
- **Video Track 3 (V3):** Dynamic Subtitles / Safe-area Captions (`y=1480px`).
- **Video Track 2 (V2):** Motion graphics, device frames, vector overlays, callout pointers.
- **Video Track 1 (V1):** Primary live software interaction video / B-roll footage.
- **Audio Track 1 (A1):** Voiceover Dialogue (Pan: Center, EQ: High-pass 80Hz, De-esser, Compressor).
- **Audio Track 2 (A2):** Foley & Sound Effects (Volume normalized to `-12 dBFS`).
- **Audio Track 3 (A3):** Background Music (Master level `-18 dBFS`, ducked to `-28 dBFS` during dialogue).

---

## 2. Programmatic Project Synthesis (.prproj XML)

Because Windows COM automation is restricted on this environment, project files are generated programmatically via XML synthesis and gzip compression:

1. Premiere `.prproj` files are structured XML documents compressed with standard Gzip.
2. The automation script (`scripts/generate-premiere-project.js`) outputs valid `<PremiereData Version="3">` nodes with sequence settings, media clips, and track cut-points.
3. The generated `.prproj` can be opened instantly in the Premiere Pro GUI for manual fine-tuning, grading, or direct export:
   ```powershell
   & "C:\Program Files\Adobe\Adobe Premiere Pro 2023\Adobe Premiere Pro.exe" "c:\Users\Brenden\Desktop\SalesForce\SalesmanPro-Marketing\07-Premiere-Projects\SalesmanPro_Hero_Video_01.prproj"
   ```

---

## 3. Color Grading & Export Standards

- **Color Space:** Rec. 709, sRGB gamma 2.4.
- **Lumetri Color Presets:**
  - *SalesmanPro Cool Slate:* Lift blacks slightly, cool tint in shadows (`#1e1b4b`), crisp whites.
  - *Ghuba Warm Sun:* Warm mids (`#b45309`), punchy greens, rich skin tone fidelity.
- **Master Render Engine:**
  - Adobe Media Encoder or Native Premiere export: Apple ProRes 422 HQ (Archival Master) and H.264 High Profile (Broadcast Master).

