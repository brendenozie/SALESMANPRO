# Verified Creative Application Versions & Environment Paths

**Document Code:** CFG-APP-001  
**Last Verified:** November 12, 2026  
**Host Platform:** Windows 11 Enterprise (x64)

---

## 1. Adobe Creative Cloud Suite

| Application | Installed Version | Executable Path | Headless / Automation Support | Status |
| :--- | :---: | :--- | :--- | :---: |
| **Adobe Premiere Pro** | 2023 (v23.2.0) | `C:\Program Files\Adobe\Adobe Premiere Pro 2023\Adobe Premiere Pro.exe` | Gzipped `.prproj` XML synthesis, CLI launch | **VERIFIED** |
| **Adobe Photoshop** | 2020 (v21.0.1) | `C:\Program Files\Adobe\Adobe Photoshop 2020\Photoshop.exe` | ExtendScript JSX CLI execution (`-r script.jsx`) | **VERIFIED** |
| **Adobe Illustrator** | 2022 (v26.0.1) | `C:\Program Files\Adobe\Adobe Illustrator 2022\Support Files\Contents\Windows\Illustrator.exe` | SVG vector generation, AI vector descriptors | **VERIFIED** |

---

## 2. Encoding, Playwright & Audio Engines

| Utility / Engine | Version | Binary / Module Location | Operational Role |
| :--- | :---: | :--- | :--- |
| **FFmpeg Native Engine** | 6.1.1 Essentials | `C:\Users\Brenden\AppData\Local\Microsoft\WinGet\Links\ffmpeg.exe` | 15+ Mbps H.264 broadcast encoding, filtergraphs |
| **FFprobe Analyzer** | 6.1.1 Essentials | `C:\Users\Brenden\AppData\Local\Microsoft\WinGet\Links\ffprobe.exe` | Automated stream, bitrate, and codec verification |
| **Google Chrome** | 131.0+ | `C:\Program Files\Google\Chrome\Application\chrome.exe` | High-DPI browser rendering with CDP port `9222` |
| **Playwright Core** | Current | `node_modules/playwright-core` | Scripted interaction capture & 2x Retina capture |
| **Node.js** | v22.13.1 | `C:\Program Files\nodejs\node.exe` | Orchestration scripts, timeline synthesis, test runners |

