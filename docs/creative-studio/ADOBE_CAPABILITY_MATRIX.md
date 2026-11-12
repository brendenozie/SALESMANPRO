# Adobe Creative Cloud Capability Matrix & Automation Truth Document

**Document Code:** MATRIX-ADOBE-2026-003  
**Verified On:** Windows 11 Enterprise (x64)  
**Host Executables:**
- **Adobe Premiere Pro 2023 (v23.2.0):** `C:\Program Files\Adobe\Adobe Premiere Pro 2023\Adobe Premiere Pro.exe`
- **Adobe Photoshop 2020 (v21.0.1):** `C:\Program Files\Adobe\Adobe Photoshop 2020\Photoshop.exe`
- **Adobe Illustrator 2022 (v26.0.1):** `C:\Program Files\Adobe\Adobe Illustrator 2022\Support Files\Contents\Windows\Illustrator.exe`
- **FFmpeg Native Engine (v6.1.1):** `C:\Users\Brenden\AppData\Local\Microsoft\WinGet\Links\ffmpeg.exe`

---

## 1. Executive Summary & Production Philosophy

The Tulivu Creative Studio operates on a **Verified Hybrid Production Model**. In commercial digital content production, claiming that complex desktop creative suites (Premiere Pro, Photoshop, Illustrator) can run as fully headless, unattended background microservices in a multi-tenant cloud environment is technically dishonest.

Windows COM Automation (`New-Object -ComObject ...`) is restricted by OS DCOM security and COM class registration (`REGDB_E_CLASSNOTREG`). Furthermore, launching Adobe desktop binaries headlessly from non-interactive background worker shells either triggers GUI modal blocks or exits prematurely without executing queued ExtendScript scripts unless an active user desktop session is attached.

### The Verified Operating Paradigm:
1. **Script-Synthesized Source Assets:** Autonomous code synthesizes fully valid, native project files (gzipped XML `.prproj`, layered PSD specifications, vector SVGs, and automated ExtendScript `.jsx` recipes).
2. **Automated Headless Fallback & Rapid Prototyping:** FFmpeg 6.1.1, Chromium Playwright, and Node.js render 1080x1920 broadcast-quality previews, burned subtitles, audio mixdowns, and faststart MP4 masters headlessly without human intervention.
3. **Adobe Application Validation & Human-Assisted Mastering:** Human creative directors and motion editors open the generated `.prproj`, `.psd`, and `.ai`/`.svg` assets directly in the genuine Adobe desktop applications for advanced color grading (Lumetri Color), dynamic typography adjustments, and multi-track mastering.

---

## 2. Definitive Adobe Capability Matrix

| Operational Capability | Automation Classification | Tool / Engine | Exact Technical Procedure | Limitations & Constraints |
| :--- | :---: | :---: | :--- | :--- |
| **Premiere Pro Project Generation** | **Script-Generated** | Node.js + `pako`/`zlib` | Programmatically generates Premiere Pro XML schema with sequences, video tracks, audio tracks, and asset bins, compressed via gzip into `.prproj`. | Assets must be placed in relative paths matching the project directory tree. |
| **Premiere Pro Project Opening & Verification** | **Adobe-Validated** | `Adobe Premiere Pro.exe` | Launched via CLI: `& "C:\Program Files\Adobe\Adobe Premiere Pro 2023\Adobe Premiere Pro.exe" "path\project.prproj"`. Verified to load sequence without missing media prompts. | Requires interactive desktop GUI session; cannot run silently on headless headless servers. |
| **Premiere Pro Headless CLI Export** | **Unsupported** | None | Premiere Pro lacks an official headless command-line rendering utility without Adobe Media Encoder Watch Folders. | Do not claim headless CLI rendering directly from `Adobe Premiere Pro.exe`. |
| **Broadcast Video Assembly & Rendering** | **Fully Automated** | FFmpeg Native Engine | Programmatic concatenation, `drawtext` mobile-safe subtitling, LUFS normalization, 48kHz stereo resampling, faststart MP4. | CPU-intensive filtergraphs; requires strictly escaped colons and font paths. |
| **Layered PSD File Generation** | **Script-Generated** | Node.js / Canvas / SVG | Programmatic generation of multi-resolution layer definitions and SVG-to-PSD vector layers. | Complex layer styles (bevel, emboss) require interactive Photoshop mastering. |
| **Photoshop ExtendScript Automation** | **Human-Assisted** | `Photoshop.exe` + `.jsx` | Automated generation of `.jsx` ExtendScript recipes that create layered promotional art, text layers, and masks. Executable in GUI via File > Scripts > Browse. | Background CLI execution (`Photoshop.exe -r script.jsx`) in headless tasks does not complete without interactive GUI window focus. |
| **Vector Asset Generation** | **Fully Automated** | Node.js / SVG Engine | Dynamic generation of scalable vector assets, brand marks, and iconography formatted to W3C SVG standards. | Pure vector math; fully deterministic. |
| **Illustrator Vector Editing & Ingestion** | **Adobe-Validated** | `Illustrator.exe` | Illustrator opens generated SVG vector masters natively, preserving path points, anchor tangents, and fill swatches. | Complex 3D extrusions require interactive Illustrator GUI operations. |
| **Screen Capture & Interaction Recording** | **Fully Automated** | Playwright Core + Chromium | High-DPI 2x Retina screen recording of real application features on `duka-yangu.salesmanpro.store` and `ghuba.shop`. | Requires running local/staging server or accessible web tenant. |
| **Audio Voice Synthesis & Processing** | **Fully Automated** | Neural TTS + FFmpeg | Multi-voice generation, dynamic audio ducking (-14dB under speech), LUFS loudness normalization (-14 LUFS). | Windows SAPI fallback is mono; high-production masters require neural cloud voices. |

---

## 3. Detailed Workflow Protocols for Each Application

### Protocol A: Adobe Premiere Pro 2023 Workflow
1. **Creation:** Run `node scripts/create-premiere-project.js`. The script generates an uncompressed Premiere XML timeline declaring tracks, clips, in/out points, and transitions, then compresses it via Gzip into `SalesmanPro_Master.prproj`.
2. **Verification:** Launch `Adobe Premiere Pro.exe` with the file path. Verify that the project loads into the Project Panel, timeline clips connect cleanly to footage in `01-RawFootage/`, and audio tracks are mapped.
3. **Editing:** Creative editors apply Lumetri Look presets (`SL Clean Fuji`, `Kodak 5205`), adjust timing by frames, and add motion transitions.
4. **Export:** Export via Premiere Pro GUI using the verified *Tulivu Broadcast Master H.264* preset (1080x1920, 30fps, VBR 2-Pass, Target 15 Mbps, Max 20 Mbps, AAC 48kHz Stereo 320 kbps).

### Protocol B: Adobe Photoshop 2020 Workflow
1. **Creation:** Run `node scripts/generate-photoshop-assets.js`. The script creates layered SVG and PNG compositions alongside an ExtendScript file `build_layered_master.jsx`.
2. **ExtendScript Recipe:**
   ```javascript
   var doc = app.documents.add(1080, 1920, 72, "SalesmanPro_Thumbnail", NewDocumentMode.RGB);
   var bgLayer = doc.artLayers.add();
   bgLayer.name = "Dark Indigo Gradient";
   // Inject brand colors #0F172A to #4F46E5...
   var textLayer = doc.artLayers.add();
   textLayer.kind = LayerKind.TEXT;
   textLayer.textItem.contents = "ONE POWERFUL PLATFORM";
   ```
3. **Execution & Save:** Creative artist runs script via Photoshop GUI (`File > Scripts > Browse...`) or opens the generated layered art. Artist fine-tunes typography kerning, drop shadows, and exports master thumbnail PSD and web-optimized JPG.

### Protocol C: Adobe Illustrator 2022 Workflow
1. **Creation:** Generate SVG vector files with exact brand swatches (`#4F46E5`, `#D97706`, `#059669`) in `03-Graphics/`.
2. **Ingestion:** Open `.svg` directly in Illustrator 2022. File opens with preserved paths, zero clipping mask corruptions, and editable type objects.
3. **Asset Export:** Save as native `.ai` master and export production vector assets (`Asset Export` panel) for video overlay.

---

## 4. Quality Gate & Production Fail-Safe

When Adobe software is unavailable or when automated continuous integration builds require instant video generation:
- The **FFmpeg Production Engine** takes precedence.
- FFmpeg reproduces exact cuts, audio ducking, brand color overlays, and caption typography.
- Both workflows share the exact same underlying raw assets, audio stems, and storyboard timing sheets.

---

**Certified by:** Tulivu Creative Studio Engineering  
**Standard Compliance:** SOP-MKT-001 through SOP-MKT-012

