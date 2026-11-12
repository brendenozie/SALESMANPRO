# SOP-MKT-005: Asset Creation & Software Capture Pipeline

**Document Code:** SOP-MKT-005  
**Purpose:** Standard operating procedure for capturing live, authentic product demonstrations and generating high-resolution visual and audio assets without simulated or misleading mocks.

---

## 1. Authentic Software Demonstration Capture

All software footage for SalesmanPro and Ghuba must be recorded from genuine, running application code.

### Operating Rules:
1. **Isolated Merchant Environment:**
   - Always target the authorized demonstration tenant:
     - User: `brendenozie@gmail.com`
     - Store: **Duka Yangu** (slug: `duka-yangu`)
   - Never record or manipulate live external customer data.
2. **High-DPI Capture Setup:**
   - Launch Playwright with High-DPI device scale factor (`deviceScaleFactor: 2`).
   - Standardize viewport dimensions:
     - **Vertical Capture:** `1080 × 1920` (Viewport: 540 × 960 @ 2x DPR).
     - **Landscape Capture:** `1920 × 1080` (Viewport: 1920 × 1080 @ 1x DPR or 1280 × 720 @ 2x DPR).
   - Inject the authenticated NextAuth session cookie (`next-auth.session-token`) into the browser context.
3. **Cursor Physics & Simulation:**
   - Cursors must move smoothly with easing curves (`cubic-bezier`), hovering briefly over clickable targets before clicking.
   - Click actions must trigger genuine DOM state transitions (e.g. cart badge count incrementing, modal sliding in, invoice drawer popping).

---

## 2. Audio & Sound Asset Generation

1. **Neural Voiceover Generation:**
   - Synthesize speech using high-fidelity neural TTS engines at 48,000 Hz, 24-bit stereo.
   - Pacing must be calibrated to match the storyboard visual timestamps.
2. **Music Beds:**
   - Store music in `docs/creative-studio/ASSETS/music/`.
   - Maintain appropriate stems for:
     - Upbeat Corporate Tech (SalesmanPro)
     - Rhythmic Afro-Fusion / Modern African Beats (Ghuba)
     - Cinematic Tech Ambient (Tulivu Apps)
3. **Foley & UI Sound Effects:**
   - Maintain tactile SFX library in `docs/creative-studio/ASSETS/sound-effects/`:
     - POS scanner beep
     - Register drawer chime / cha-ching
     - Subtle pop / click on button press
     - Cinematic sub-bass whoosh on scene transition
     - Success chime on order completion

