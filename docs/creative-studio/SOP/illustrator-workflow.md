# SOP-MKT-008: Adobe Illustrator Vector Branding & Motion Graphic Assets

**Document Code:** SOP-MKT-008  
**Target Application:** Adobe Illustrator 2022 (`v26.x`)  
**Executable:** `C:\Program Files\Adobe\Adobe Illustrator 2022\Support Files\Contents\Windows\Illustrator.exe`

---

## 1. Vector Asset Hierarchy & Formats

Illustrator generates infinite-resolution vector assets for video overlays, lower thirds, icons, and animated titles.

### Primary Formats:
- **Scalable Vector Graphics (`.svg`):** Used for programmatic inspection, HTML5 generative UI previews, and headless rendering.
- **Master Illustrator Document (`.ai`):** Used for multi-artboard branding kits, complex gradients, and direct import into Adobe Premiere Pro / After Effects.

---

## 2. Reusable Motion Design Components

All vector assets are stored in `docs/creative-studio/ASSETS/logos/` and `docs/creative-studio/ASSETS/illustrations/`:
1. **SalesmanPro Dynamic Logomark:**
   - 800 × 800 pt master logomark with radiant cyan-indigo gradient (`#4F46E5` $\rightarrow$ `#06B6D4`).
   - Isolated geometric shapes for kinetic assembly animations.
2. **Ghuba Marketplace Emblems:**
   - Vibrant African sun & marketplace basket motif (`#D97706`, `#059669`, `#DC2626`).
   - Category iconography: Property (Home), Vehicles (Car), Jobs (Briefcase), Services (Tools), Agriculture (Wheat).
3. **Tulivu Apps Master Corporate Crest:**
   - Sleek architectural geometric monogram in platinum and obsidian.
4. **Broadcast Lower Thirds & Feature Badges:**
   - 1080px wide animated banner ribbons for price callouts, feature highlights, and guarantee badges ("14-Day Free Trial", "Verified Merchant").

---

## 3. Automation & CLI Usage

Assets can be viewed, validated, or exported via command line:

```powershell
& "C:\Program Files\Adobe\Adobe Illustrator 2022\Support Files\Contents\Windows\Illustrator.exe" "c:\Users\Brenden\Desktop\SalesForce\SalesmanPro-Marketing\09-Illustrator-Projects\SalesmanPro_Master_Logomark.svg"
```

