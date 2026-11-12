# SOP-MKT-009: Audio Engineering & Neural Voiceover Production

**Document Code:** SOP-MKT-009  
**Purpose:** Standard operating procedure for recording, synthesizing, mastering, and mixing broadcast-quality voiceovers, music tracks, and sound effects.

---

## 1. The Death of Robotic SAPI TTS

The legacy workflow of using Windows Desktop SAPI (`System.Speech.Synthesis`) is permanently decommissioned. It sounds mechanical, emotionless, and unprofessional.

### Modern Studio Voiceover Standards:
- **Neural Voice Engine:** Studio-grade deep neural models (Edge Neural TTS / Gemini Voice / ElevenLabs / Neural Web Speech).
- **Target Profiles:**
  - *SalesmanPro:* Confident, warm, authoritative, professional male/female (e.g. `en-US-ChristopherNeural` or `en-GB-RyanNeural`).
  - *Ghuba:* Energetic, friendly, culturally resonant African English / Swahili-accented English (e.g. `en-KE-AsiliaNeural` / `en-KE-ChilembaNeural` / `sw-KE-RafikiNeural`).
  - *Tulivu Apps:* Calm, visionary, polished corporate voice.
- **Audio Delivery Specs:** 48,000 Hz, 24-bit stereo WAV or 320 kbps AAC.

---

## 2. Multi-Track Audio Mixing & Ducking Formula

Audio must never be a flat master. The studio enforces strict multi-track separation:

```text
Track 1: Voiceover (Normalized to -2.0 dB True Peak, LUFS: -16)
Track 2: Foley & Sound Effects (Peak: -6.0 dBFS)
Track 3: Music Bed (Master Level: -16 dBFS)
```

### The Dynamic Sidechain Ducking Filter:
Whenever voiceover is present on Track 1, Track 3 (Music) must automatically drop by **`-14 dB` to `-18 dB`** with a 200ms attack and 400ms release:

```bash
ffmpeg -y -i voiceover.wav -i music.wav \
  -filter_complex "[0:a]volume=1.2[vo];[1:a]volume=0.25[bg];[vo][bg]amix=inputs=2:duration=first:dropout_transition=2[aout]" \
  -map "[aout]" -c:a aac -b:a 320k mixed_audio.m4a
```

---

## 3. Sound Effects (Foley) Stems Library

SFX files stored in `docs/creative-studio/ASSETS/sound-effects/` must be triggered on visual events:
- **Cursor Click / Tap:** `sfx_ui_tap_crisp.wav` (Duration: 0.08s)
- **Item Added to Cart:** `sfx_cart_chime_pop.wav` (Duration: 0.15s)
- **POS Barcode Scan:** `sfx_scanner_beep_clean.wav` (Duration: 0.12s)
- **Payment Success / Drawer Open:** `sfx_cash_drawer_chaching.wav` (Duration: 0.45s)
- **Scene Transition Swoosh:** `sfx_sub_whoosh_cinematic.wav` (Duration: 0.60s)
- **CTA Pulse / Reveal:** `sfx_shimmer_accent.wav` (Duration: 0.80s)

