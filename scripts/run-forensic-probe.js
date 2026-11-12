const cp = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ffprobe = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffprobe.exe';

const files = [
  'docs/creative-studio/EXPORTS/salesmanpro/SalesmanPro_Broadcast_Master_33s.mp4',
  'docs/creative-studio/EXPORTS/salesmanpro/SalesmanPro_Social_Cutdown_15s.mp4',
  'docs/creative-studio/EXPORTS/salesmanpro/SalesmanPro_Broadcast_Landscape_16x9.mp4',
  'docs/creative-studio/EXPORTS/ghuba/Ghuba_Broadcast_Master_32s.mp4',
  'docs/creative-studio/EXPORTS/ghuba/Ghuba_Social_Cutdown_15s.mp4',
  'docs/creative-studio/EXPORTS/ghuba/Ghuba_Broadcast_Landscape_16x9.mp4'
];

const results = [];

files.forEach(f => {
  const fullPath = path.resolve(f);
  if (!fs.existsSync(fullPath)) {
    results.push({ file: f, status: 'MISSING' });
    return;
  }

  const stat = fs.statSync(fullPath);
  const fileBuf = fs.readFileSync(fullPath);
  const sha256 = crypto.createHash('sha256').update(fileBuf).digest('hex');

  const cmd = `"${ffprobe}" -v quiet -print_format json -show_format -show_streams "${fullPath}"`;
  const rawOut = cp.execSync(cmd).toString();
  const data = JSON.parse(rawOut);

  const vStream = data.streams.find(s => s.codec_type === 'video');
  const aStream = data.streams.find(s => s.codec_type === 'audio');

  results.push({
    file: f,
    size_bytes: stat.size,
    size_mb: (stat.size / 1024 / 1024).toFixed(2),
    sha256: sha256,
    format: {
      duration_s: parseFloat(data.format.duration).toFixed(2),
      overall_bitrate_kbps: Math.round(data.format.bit_rate / 1000)
    },
    video: vStream ? {
      codec: vStream.codec_name,
      profile: vStream.profile,
      width: vStream.width,
      height: vStream.height,
      dar: vStream.display_aspect_ratio,
      fps: vStream.r_frame_rate,
      pix_fmt: vStream.pix_fmt,
      color_space: vStream.color_space,
      color_primaries: vStream.color_primaries,
      color_transfer: vStream.color_transfer,
      bitrate_kbps: vStream.bit_rate ? Math.round(vStream.bit_rate / 1000) : 'N/A',
      nb_frames: vStream.nb_frames
    } : null,
    audio: aStream ? {
      codec: aStream.codec_name,
      channels: aStream.channels,
      channel_layout: aStream.channel_layout,
      sample_rate_hz: aStream.sample_rate,
      bitrate_kbps: aStream.bit_rate ? Math.round(aStream.bit_rate / 1000) : 'N/A'
    } : null
  });
});

fs.writeFileSync('docs/creative-studio/EXPORTS/forensic_probe_results.json', JSON.stringify(results, null, 2), 'utf8');
console.log('Forensic probe saved to docs/creative-studio/EXPORTS/forensic_probe_results.json');
console.log(JSON.stringify(results, null, 2));

