# SOP-MKT-011: Quality Assurance & 100-Point Creative Audit System

**Document Code:** SOP-MKT-011  
**Purpose:** Objective evaluation framework and compliance checklist for certifying whether a commercial video is approved for broadcast distribution or requires revision.

---

## 1. The 100-Point Creative Evaluation Rubric

Every completed video must be audited against the 10 core dimensions before submission to the Super Admin:

| Dimension | Max Points | Passing Criteria | Scoring Guidance |
| :--- | :---: | :--- | :--- |
| **1. Opening Hook & Attention Capture** | 15 | Captures interest within first 2.0s; introduces tension, question, or striking visual anomaly. | 13–15: Scroll-stopping hook.<br>10–12: Competent.<br>< 10: Boring logo start or slow intro. |
| **2. Storytelling & Emotional Arc** | 15 | Follows the 7-stage narrative journey; connects with viewer's real operational pain. | 13–15: Relatable, moving, clear.<br>10–12: Functional.<br>< 10: Pure feature checklist. |
| **3. Visual Quality & Cinematography** | 15 | 1080p/4K resolution, 15+ Mbps bitrate, clean hardware framing, zero compression noise. | 13–15: Crystal clear, cinematic.<br>10–12: Minor artifacts.<br>< 10: Blurry or low-bitrate. |
| **4. Editing & Motion Design** | 15 | Rhythmic pacing, audio-synced cuts, kinetic typography, dynamic transitions. | 13–15: Broadcast-commercial feel.<br>10–12: Acceptable.<br>< 10: Stiff slideshow. |
| **5. Audio & Sound Design** | 10 | 48kHz neural voiceover, ducked music (-14dB), tactile Foley SFX on every interaction. | 9–10: Rich immersive sound mix.<br>7–8: Voice ok, no SFX.<br>< 7: Robotic TTS or muddy mix. |
| **6. Product Demo & Authenticity** | 10 | 100% genuine verified software footage; authentic currency, items, and calculations. | 9–10: Flawless live demo.<br>7–8: Accurate.<br>< 7: Fake mockups or unverified claims. |
| **7. Brand Consistency** | 5 | Official brand hex colors, correct typography, official vector logomarks. | 5: Flawless alignment.<br>4: Minor mismatch.<br>< 3: Wrong logo or colors. |
| **8. Message Clarity** | 5 | Single, punchy, unambiguous value proposition; zero cognitive overload. | 5: Razor-sharp message.<br>4: Clear.<br>< 3: Confusing or multiple messages. |
| **9. Call to Action (CTA) Impact** | 5 | High-contrast button, clean vanity URL, compelling risk-free offer (e.g. 14-day trial). | 5: Highly motivating next step.<br>4: Clear.<br>< 3: Missing or weak CTA. |
| **10. Platform Optimization** | 5 | Complies with safe zones (`y=1480px`), native aspect ratio, custom high-CTR cover art. | 5: Native-fit for feed UI.<br>4: Good.<br>< 3: Captions covered by mobile UI. |
| **TOTAL** | **100** | **MINIMUM PASSING SCORE: 85 / 100** | |

---

## 2. Hard Disqualification Rules (Zero Tolerance)

Even if a video receives an aggregate score $\ge 85$, it is **AUTOMATICALLY REJECTED** if it contains:
1. **Unverified Feature Claims:** Showing features that do not exist or are non-functional in the codebase.
2. **Private Data Exposure:** Revealing customer PII, real telephone numbers, API tokens, or server passwords.
3. **Robotic SAPI Audio:** Voiceovers synthesized using legacy desktop robotic synthesizers.
4. **Unlicensed Media:** Copyright-infringing music or uncredited stock footage.
5. **Mobile Safe Zone Violations:** Subtitles or CTA buttons cut off by TikTok/Reels UI buttons.

