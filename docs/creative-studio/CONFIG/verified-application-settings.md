# Verified Application Settings & System Constraints

**Document Code:** CFG-SET-002  
**Purpose:** Technical specifications for fonts, audio sample rates, video color profiles, and Windows OS workarounds.

---

## 1. Operating System & Registry Workarounds

### Windows COM Automation Restriction (`REGDB_E_CLASSNOTREG`):
- Direct PowerShell COM instantiations (e.g. `New-Object -ComObject "Photoshop.Application"`) are restricted by local Windows security policies.
- **Enforced Solution:** Use file-based synthesis (`.prproj` XML descriptors, `.jsx` scripts, and direct FFmpeg processing). This completely bypasses COM dependencies and guarantees 100% deterministic automation.

### Windows FFmpeg Fontconfig Path Rules:
- When using the `drawtext` filter on Windows, generic font names like `font='Arial'` can fail or trigger slow fontconfig lookups.
- **Enforced Solution:** Always specify the fully-qualified escaped path:
  `fontfile='C\\:/Windows/Fonts/arialbd.ttf'` (for Arial Bold) or `fontfile='C\\:/Windows/Fonts/seguiemj.ttf'` (for Segoe UI).

---

## 2. Standard Sequence Raster & Audio Settings

- **Video Frame Rate:** 30.0 fps (CFR - Constant Frame Rate). Avoid VFR (Variable Frame Rate) to prevent audio drift.
- **Timebase:** `1/15360` or `1/30` standard SMPTE drop-frame / non-drop frame.
- **Color Profile:** Rec.709 color primaries, transfer characteristic `iec61966-2-1` (sRGB), color range TV/MPEG.
- **Audio Master Specification:** 48,000 Hz, 24-bit stereo. Minimum bitrate 256 kbps AAC-LC; broadcast target 320 kbps AAC-LC.

