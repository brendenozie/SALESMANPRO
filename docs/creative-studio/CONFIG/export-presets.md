# FFmpeg & Premiere Pro Export Presets

**Document Code:** CFG-EXP-003  
**Target Output:** High-bitrate broadcast masters for web, social feeds, and digital ad networks.

---

## 1. Preset Definitions

### 1. Preset: `BROADCAST_VERTICAL_H264` (TikTok / Reels / Shorts Master)
```bash
ffmpeg -y -i visual_input.mp4 -i audio_input.m4a \
  -c:v libx264 -preset slow -crf 18 -profile:v high -level 4.2 \
  -pix_fmt yuv420p -r 30 -movflags +faststart \
  -c:a aac -b:a 320k -ar 48000 \
  output_vertical_master.mp4
```

### 2. Preset: `BROADCAST_LANDSCAPE_4K` (Homepage Hero & YouTube 4K)
```bash
ffmpeg -y -i visual_input.mp4 -i audio_input.m4a \
  -c:v libx264 -preset medium -crf 16 -profile:v high -level 5.1 \
  -pix_fmt yuv420p -r 30 -movflags +faststart \
  -c:a aac -b:a 320k -ar 48000 \
  output_landscape_4k.mp4
```

### 3. Preset: `COMPRESSED_PREVIEW_STREAM` (Super Admin Instant Preview)
```bash
ffmpeg -y -i visual_input.mp4 -i audio_input.m4a \
  -c:v libx264 -preset veryfast -crf 23 -maxrate 2M -bufsize 4M \
  -pix_fmt yuv420p -movflags +faststart \
  -c:a aac -b:a 128k -ar 44100 \
  output_preview.mp4
```

