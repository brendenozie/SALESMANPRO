const fs = require('fs');
const cp = require('child_process');
const crypto = require('crypto');
const path = require('path');

const ffmpeg = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe';
const ffprobe = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffprobe.exe';

const videoFiles = [
  'docs/creative-studio/EXPORTS/salesmanpro/SalesmanPro_Commercial_Master_32s_v5.mp4',
  'docs/creative-studio/EXPORTS/salesmanpro/SalesmanPro_Social_Cutdown_15s_v5.mp4',
  'docs/creative-studio/EXPORTS/salesmanpro/SalesmanPro_Landscape_16x9_v5.mp4',
  'docs/creative-studio/EXPORTS/ghuba/Ghuba_Commercial_Master_30s_v5.mp4',
  'docs/creative-studio/EXPORTS/ghuba/Ghuba_Social_Cutdown_15s_v5.mp4',
  'docs/creative-studio/EXPORTS/ghuba/Ghuba_Landscape_16x9_v5.mp4'
];

const results = [];

videoFiles.forEach(relPath => {
  const absPath = path.resolve(relPath);
  console.log(`Auditing: ${path.basename(absPath)}...`);
  
  // 1. File stats and SHA-256
  const fileBytes = fs.readFileSync(absPath);
  const hash = crypto.createHash('sha256').update(fileBytes).digest('hex');
  const sizeBytes = fileBytes.length;

  // 2. FFprobe metadata
  const probeRaw = cp.execSync(`"${ffprobe}" -v quiet -print_format json -show_format -show_streams "${absPath}"`).toString();
  const probe = JSON.parse(probeRaw);
  
  const vStream = probe.streams.find(s => s.codec_type === 'video');
  const aStream = probe.streams.find(s => s.codec_type === 'audio');
  
  const duration = parseFloat(probe.format.duration);
  const totalBitrate = Math.round(parseFloat(probe.format.bit_rate) / 1000);
  const vBitrate = vStream.bit_rate ? Math.round(parseFloat(vStream.bit_rate) / 1000) : Math.round((sizeBytes * 8 / duration) / 1000 - 320);
  const aBitrate = aStream && aStream.bit_rate ? Math.round(parseFloat(aStream.bit_rate) / 1000) : 320;
  
  // 3. EBU R128 Loudness measurement
  let integratedLoudness = 'N/A';
  let truePeak = 'N/A';
  try {
    const ebuRaw = cp.execSync(`"${ffmpeg}" -i "${absPath}" -af ebur128=peak=true -f null - 2>&1`).toString();
    const ilMatch = ebuRaw.match(/I:\s+([-\d.]+)\s+LUFS/);
    const tpMatch = ebuRaw.match(/Peak:\s+([-\d.]+)\s+dBFS/);
    if (ilMatch) integratedLoudness = `${ilMatch[1]} LUFS`;
    if (tpMatch) truePeak = `${tpMatch[1]} dBFS`;
  } catch (e) {
    console.error('EBU check failed:', e.message);
  }

  results.push({
    file: path.basename(absPath),
    relPath,
    sizeBytes,
    sizeMB: (sizeBytes / (1024 * 1024)).toFixed(2),
    sha256: hash,
    duration: duration.toFixed(2),
    width: vStream.width,
    height: vStream.height,
    aspect: `${vStream.width}:${vStream.height}`,
    fps: eval(vStream.r_frame_rate).toFixed(2),
    vCodec: vStream.codec_name,
    pixFmt: vStream.pix_fmt,
    totalBitrateKbps: totalBitrate,
    videoBitrateKbps: vBitrate,
    aCodec: aStream ? aStream.codec_name : 'none',
    channels: aStream ? aStream.channels : 0,
    sampleRate: aStream ? aStream.sample_rate : 0,
    audioBitrateKbps: aBitrate,
    integratedLoudness,
    truePeak
  });
});

fs.writeFileSync('scripts/probe-phase5-results.json', JSON.stringify(results, null, 2));
console.log('Audit complete. Results saved to scripts/probe-phase5-results.json');
console.table(results.map(r => ({
  file: r.file,
  res: r.aspect,
  dur: `${r.duration}s`,
  size: `${r.sizeMB} MB`,
  vKbps: r.videoBitrateKbps,
  lufs: r.integratedLoudness,
  peak: r.truePeak
})));

