# Creative Studio Troubleshooting: Application Recovery Runbook

**Document Code:** TRB-REC-003  
**Purpose:** Disaster recovery, process cleanup, and automated checkpoint restoration during automated video rendering.

---

## 1. Process Hanging & Zombie Task Cleanup

If Adobe Premiere Pro, Photoshop, or FFmpeg hangs in headless mode:

```powershell
# Check for hung encoding or Adobe background processes
Get-Process -Name "ffmpeg", "PProHeadless", "Adobe Premiere Pro", "Photoshop" -ErrorAction SilentlyContinue |
  Select-Object Id, ProcessName, CPU, WorkingSet64

# Graceful termination if process has stalled > 120 seconds
Stop-Process -Name "ffmpeg", "PProHeadless" -Force -ErrorAction SilentlyContinue
```

---

## 2. Checkpoint & Asset Recovery Protocol

1. **Atomic File Writes:** Never overwrite master files directly. Always render to `<filename>_temp.mp4` and rename to `<filename>.mp4` only upon 100% successful exit code.
2. **Versioned Archive:** Keep previous render passes in `11-Exports/archive/` tagged with timestamp (`_v1_YYYYMMDD_HHMM.mp4`).
3. **Corrupt XML Recovery:** If a synthesized `.prproj` fails to open in Premiere, decompress it using gzip and validate XML syntax using xmllint or Node `xml2js`.

