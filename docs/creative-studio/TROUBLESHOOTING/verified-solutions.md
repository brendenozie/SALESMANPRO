# Creative Studio Troubleshooting: Verified Solutions & Procedures

**Document Code:** TRB-SOL-002  
**Purpose:** Verified step-by-step procedures to resolve all documented production issues without rediscovery.

---

## 1. Resolution 1: Bypassing Windows COM via Direct File Synthesis

- **Procedure:**
  1. Do NOT call COM objects in PowerShell.
  2. For **Premiere Pro:** Synthesize `.prproj` files directly using XML generation and Node.js `zlib.gzipSync()`.
  3. For **Photoshop:** Invoke the executable directly with the ExtendScript flag:
     `& "C:\Program Files\Adobe\Adobe Photoshop 2020\Photoshop.exe" -r "c:\path\to\script.jsx"`
  4. For **Illustrator:** Generate standards-compliant `.svg` files or launch via CLI.
- **Verification:**
  Open the generated file directly in Premiere Pro or Photoshop; the project loads with zero warnings.

---

## 2. Resolution 2: Escaped Font Paths in FFmpeg `drawtext`

- **Procedure:**
  In all FFmpeg filtergraphs, replace `font=Arial` with the escaped absolute fontfile parameter:
  `fontfile='C\\:/Windows/Fonts/arialbd.ttf'` (for Arial Bold) or `fontfile='C\\:/Windows/Fonts/seguiemj.ttf'`.
- **Verification:**
  FFmpeg compiles and renders text in < 1 second with crisp vector glyph rendering.

---

## 3. Resolution 3: Broadcast Bitrate & CRF Rate Control

- **Procedure:**
  In all FFmpeg encoding commands, explicitly pass:
  `-c:v libx264 -preset slow -crf 18 -profile:v high -level 4.2 -pix_fmt yuv420p -b:a 320k`
- **Verification:**
  Run `ffprobe` on the output. Confirm video bitrate is between `12,000 kbps` and `22,000 kbps` (12–22 Mbps) and audio is 48kHz stereo at 320 kbps.

---

## 4. Resolution 4: Studio Neural TTS Integration

- **Procedure:**
  Decommission `generate-voiceover.ps1` (SAPI synthesizer).
  Synthesize all voiceover stems using high-fidelity neural voices (Edge Neural TTS / Gemini Voice / ElevenLabs / Studio Voice APIs) exporting at 48,000 Hz 24-bit stereo.
- **Verification:**
  Playback audio. Speech must have natural human cadence, emotional inflection, audible breaths, and zero robotic monotone artifacts.

