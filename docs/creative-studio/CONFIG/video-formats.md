# Video Formats, Aspect Ratios & UI Safe Zones

**Document Code:** CFG-FMT-004  
**Scope:** Multi-format visual framing rules for cross-platform content syndication.

---

## 1. Supported Aspect Ratios & Canvas Dimensions

| Format | Dimensions | Aspect Ratio | Target Destinations | Key Visual Centering |
| :--- | :---: | :---: | :--- | :--- |
| **Vertical** | 1080 × 1920 | 9:16 | TikTok, Instagram Reels, YouTube Shorts, WhatsApp Status | Center within `x: 100 to 980`, `y: 320 to 1480` |
| **Landscape** | 1920 × 1080 | 16:9 | YouTube Main, Web Hero, Investor Pitch Decks, TV | Standard 16:9 SMPTE title-safe bounds |
| **Square** | 1080 × 1080 | 1:1 | Meta Newsfeed, LinkedIn Video Ads, Twitter/X | Center within 880 × 880 inner bounds |
| **Portrait** | 1080 × 1350 | 4:5 | Facebook / Instagram Feed Sponsored Video Ads | Standard vertical feed bounds |

---

## 2. The 9:16 Vertical Safe Zone Blueprint

When producing vertical videos for mobile social platforms, UI overlays cover substantial portions of the screen:
- **Top 12% (`0px` to `240px`):** Blocked by app navigation, search bars, and live headers.
- **Bottom 24% (`1460px` to `1920px`):** Blocked by username, description caption, music ticker, and app interaction bar.
- **Right Margin (`920px` to `1080px`):** Blocked by like, comment, share, bookmark, and sound buttons.

### Enforced Rule:
All critical typography, button callouts, product prices, and focal software demonstrations must be centered horizontally and vertically confined within:
- **Horizontal:** `80px` to `900px` (avoiding the right-side like/comment buttons).
- **Vertical:** `260px` to `1440px`.
- **Subtitles / Captions:** Locked exactly at `y = 1420px` with a dark translucent backplate.

