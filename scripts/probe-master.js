const { execSync } = require('child_process');
const path = require('path');

const target = path.resolve('../SalesmanPro-Marketing/11-Exports/SalesmanPro_Broadcast_Master_v2.mp4');
const ffprobe = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffprobe.exe';

try {
  const cmd = `"${ffprobe}" -v quiet -print_format json -show_format -show_streams "${target}"`;
  const out = execSync(cmd).toString();
  const data = JSON.parse(out);
  console.log('FORMAT:', JSON.stringify({
    filename: data.format.filename,
    duration: data.format.duration,
    size_bytes: data.format.size,
    size_mb: (Number(data.format.size) / (1024 * 1024)).toFixed(2) + ' MB',
    total_bit_rate: data.format.bit_rate + ' bps (' + (Number(data.format.bit_rate) / 1000).toFixed(1) + ' kbps)',
    format_name: data.format.format_name,
    nb_streams: data.format.nb_streams
  }, null, 2));

  data.streams.forEach((s, idx) => {
    console.log(`STREAM [${idx}] ${s.codec_type}:`, JSON.stringify({
      codec_name: s.codec_name,
      codec_long_name: s.codec_long_name,
      profile: s.profile,
      width: s.width,
      height: s.height,
      aspect_ratio: s.display_aspect_ratio,
      r_frame_rate: s.r_frame_rate,
      avg_frame_rate: s.avg_frame_rate,
      bit_rate: s.bit_rate ? (Number(s.bit_rate) / 1000).toFixed(1) + ' kbps' : 'N/A',
      sample_rate: s.sample_rate ? s.sample_rate + ' Hz' : undefined,
      channels: s.channels,
      channel_layout: s.channel_layout,
      duration: s.duration
    }, null, 2));
  });
} catch (err) {
  console.error('Probe error:', err.message);
}

