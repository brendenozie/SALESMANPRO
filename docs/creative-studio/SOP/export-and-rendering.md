# SOP-MKT-010: Export Standards, Encoding Presets & Rendering Pipeline

**Document Code:** SOP-MKT-010  
**Purpose:** Technical specifications and command-line recipes for rendering broadcast-ready master video files and platform-optimized distribution variants.

---

## 1. Master Export Presets

All final exports must bypass amateur low-bitrate compression. The studio mandates high-fidelity encoding settings:

| Preset Name | Resolution | Framerate | Codec & Profile | Bitrate / CRF | Audio Spec | Destination |
| :--- | :---: | :---: | :--- | :--- | :--- | :--- |
| **MASTER_VERTICAL_BROADCAST** | 1080 × 1920 | 30 / 60 fps | H.264 High Profile | CRF 18 (~15 Mbps) | AAC-LC 320k 48kHz Stereo | TikTok, IG Reels, YT Shorts |
| **MASTER_LANDSCAPE_4K_HERO** | 3840 × 2160 | 30 / 60 fps | H.264 / ProRes 422 | CRF 16 (~35 Mbps) | AAC-LC 320k 48kHz Stereo | Website Hero, TV Broadcast |
| **MASTER_LANDSCAPE_1080P** | 1920 × 1080 | 30 / 60 fps | H.264 High Profile | CRF 18 (~18 Mbps) | AAC-LC 320k 48kHz Stereo | YouTube Main, LinkedIn Ads |
| **MASTER_SQUARE_FEED** | 1080 × 1080 | 30 fps | H.264 High Profile | CRF 18 (~12 Mbps) | AAC-LC 320k 48kHz Stereo | Facebook, Instagram Feed, WhatsApp |

---

## 2. Verified FFmpeg Master Render Recipe

```bash
ffmpeg -y \
  -i input_visuals.mp4 \
  -i master_audio.wav \
  -c:v libx264 \
  -preset slow \
  -profile:v high \
  -level 4.2 \
  -crf 18 \
  -pix_fmt yuv420p \
  -movflags +faststart \
  -c:a aac \
  -b:a 320k \
  -ar 48000 \
  output_master_broadcast.mp4
```

### Key Encoding Flags Explained:
- `-crf 18`: Visually lossless compression (prevents text ringing and banding).
- `-preset slow`: Maximizes compression efficiency and fine detail retention.
- `-movflags +faststart`: Places the MP4 moov atom at the front of the file, allowing instant web and mobile playback before full download completes.
- `-pix_fmt yuv420p`: Guarantees universal playback compatibility across iOS, Android, web browsers, and smart TVs.

