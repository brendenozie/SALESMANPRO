# Creative Techniques: Motion Design & Kinetic Typography

**Scope:** Text animation, easing curves, interface micro-interactions, and visual accents.

---

## 1. Principles of Commercial Kinetic Typography

1. **Words Must Hit on the Beat:**
   - Text keyframes must land on the exact syllable of the voiceover and the musical downbeat.
   - Never allow titles to drift randomly.
2. **Size Hierarchy & Operative Coloring:**
   - In the sentence *"Stop Running Your Shop on Paper"*, color *"Stop"* in clean white, *"Running Your Shop"* in muted slate (`#94A3B8`), and *"PAPER"* in warning crimson (`#EF4444`) scaled 130% larger.
3. **Easing Physics:**
   - Never use linear interpolation (`Linear`).
   - Use aggressive cubic bezier curves: `cubic-bezier(0.16, 1, 0.3, 1)` (ease-out-expo).
   - Text shoots in at high velocity and decelerates with buttery smoothness into its final resting position.

---

## 2. Dynamic Split-Screen Comparisons (Before vs. After)

A cornerstone technique of SaaS and commerce advertising:
- **Left Canvas (45% Width):** The Old Way (desaturated colors, slow paper receipts, manual calculations, red warning badges).
- **Center Divider:** Glowing indigo/emerald vertical dividing laser line.
- **Right Canvas (55% Width):** The SalesmanPro / Ghuba Way (vibrant colors, 1-tap barcode scanning, real-time analytics, instant confirmation).
- As the video progresses, the divider wipes from left to right, completely overtaking the chaotic past with modern digital efficiency.

