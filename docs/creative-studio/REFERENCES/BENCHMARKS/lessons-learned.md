# Creative Studio: Key Lessons Learned & Architectural Rules

**Document Code:** REF-LES-003  
**Scope:** Synthesis of creative lessons distilled from benchmark studies and applied to our studio production system.

---

## 1. Top 10 Core Production Laws

1. **Law 1: Never Lead With a Logo.**
   The audience does not care about our brand yet; they care about their own problems. Hook them with their problem first, then reveal our brand as the solution.

2. **Law 2: Kill the Slideshow.**
   Never concatenate static PNG cards with crossfades. If an image is on screen, give it a subtle scale push-in (Ken Burns), kinetic typography, or animated callout badges.

3. **Law 3: Audio Sells the Reality.**
   A visual without sound feels fake. When a product is tapped in SalesmanPro, an audible tap must trigger. When barcode scans, an optic beep must fire.

4. **Law 4: Duck the Music Automatically.**
   Background music must drop by `-14 dB` to `-18 dB` whenever the voiceover speaks. Muddy audio destroys viewer retention.

5. **Law 5: Show Real Software, Never Fake Mocks.**
   Sophisticated buyers can immediately spot fake graphic mockups. Always record genuine interactions from the verified `duka-yangu` store environment.

6. **Law 6: Keep Mobile Safe Areas Clean.**
   Never place subtitles or CTA URLs in the bottom 440px or top 240px of vertical 9:16 video. Lock captions at `y = 1480px`.

7. **Law 7: One Video, One Truth.**
   Do not cram 15 features into a 30-second video. Focus on one high-stakes workflow (e.g. POS checkout speed or instant mobile product listing).

8. **Law 8: Differentiate the Visual Personalities.**
   SalesmanPro is dark slate, electric indigo, authoritative, and transformational. Ghuba is vibrant amber/emerald, community-driven, warm, and joyful.

9. **Law 9: Encode for Broadcast Bitrate.**
   Never export at 172 kbps. Render at 15–20 Mbps CRF 18 to ensure fine text remains razor-sharp on Retina mobile screens.

10. **Law 10: Require Super Admin Sign-off.**
    Always require executive review via `/super-admin/creative-studio` before any video is released to live ad networks or social media channels.

