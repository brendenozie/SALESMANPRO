# Creative Studio Troubleshooting: Known Issues & Error Registry

**Document Code:** TRB-ISS-001  
**Last Updated:** November 2026

---

## 1. Registry of Known System & Application Issues

### Issue 1: Windows COM Automation Registration Error (`REGDB_E_CLASSNOTREG`)
- **Symptom:** PowerShell command `New-Object -ComObject "Photoshop.Application"` or `PremierePro.Application` throws `REGDB_E_CLASSNOTREG: Class not registered`.
- **Root Cause:** Host Windows security and user registry restrictions prevent global COM server instantiations.
- **Severity:** Medium (Only affects COM scripts).
- **Resolution:** See `verified-solutions.md` (Resolution 1).

### Issue 2: Windows FFmpeg Fontconfig Failure in `drawtext`
- **Symptom:** FFmpeg command fails with `Cannot find a valid font for "Arial"` or experiences long font enumeration delays.
- **Root Cause:** Windows FFmpeg builds lack a running fontconfig daemon.
- **Severity:** High (Can halt render pipeline).
- **Resolution:** See `verified-solutions.md` (Resolution 2).

### Issue 3: Low-Bitrate / Compression Artifacting on Master Exports
- **Symptom:** Text on dashboard screenshots appears blurry or banded on mobile screens (previous export had 172 kbps bitrate).
- **Root Cause:** FFmpeg default rate controls or ultra-fast presets defaulting to aggressive quantizers.
- **Severity:** High (Directly ruins commercial broadcast quality).
- **Resolution:** See `verified-solutions.md` (Resolution 3).

### Issue 4: Robotic Windows SAPI Desktop Voiceover
- **Symptom:** Audio sounds like a 1995 robotic synthesizer, destroying viewer trust.
- **Root Cause:** Script relied on `System.Speech.Synthesis.SpeechSynthesizer`.
- **Severity:** Critical (Causes automatic quality failure).
- **Resolution:** See `verified-solutions.md` (Resolution 4).

