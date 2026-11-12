# SOP-MKT-007: Adobe Photoshop Marketing Artwork & Thumbnail Workflow

**Document Code:** SOP-MKT-007  
**Target Application:** Adobe Photoshop 2020 (`v21.x`)  
**Executable:** `C:\Program Files\Adobe\Adobe Photoshop 2020\Photoshop.exe`

---

## 1. Role of Photoshop in the Production Studio

Photoshop serves as the master engine for:
1. **Layered Video Cover Art:** 9:16 vertical poster frames for TikTok, Instagram Reels, and YouTube Shorts.
2. **High-CTR YouTube Thumbnails:** 16:9 (1280 × 720 / 1920 × 1080 px) thumbnails featuring bold emotional faces, high-contrast device mockups, and minimal punchy text (< 4 words).
3. **Product Device Mockups:** Framing live software screenshots within realistic smartphone, tablet, and desktop monitors.
4. **Social Promotion Graphics:** Square and carousel cards for Instagram, LinkedIn, and Facebook ads.

---

## 2. Reusable Template Architecture

Templates are located in `docs/creative-studio/ASSETS/templates/` and `SalesmanPro-Marketing/08-Photoshop-Projects/`:

```text
Template Hierarchy:
├── [Folder] 01_BRAND_BACKGROUNDS (Deep Slate Gradients, Mesh Patterns)
├── [Folder] 02_DEVICE_MOCKUPS (Smart Object: Double-click to replace screen)
├── [Folder] 03_GRAPHIC_CALLOUTS (Badges, Stats, Arrows, Stars)
├── [Folder] 04_TYPOGRAPHY (Editable text layers with stroke and outer glow)
└── [Folder] 05_BRAND_IDENTITY (Official logomarks, verified badges)
```

---

## 3. Automation via ExtendScript (JSX) & CLI

Photoshop can be triggered headlessly or in GUI mode using `.jsx` script files passed via CLI:

```powershell
& "C:\Program Files\Adobe\Adobe Photoshop 2020\Photoshop.exe" -r "c:\Users\Brenden\Desktop\SalesForce\SalesMan\scripts\render-thumbnails.jsx"
```

### ExtendScript Rules:
- Never block on alert dialogs; set `app.displayDialogs = DialogModes.NO`.
- Always close opened documents with `SaveOptions.DONOTSAVECHANGES` after exporting PNG/JPG.
- Export web assets with `ExportOptionsSaveForWeb` targeting sRGB profile and PNG-24 with transparency.

