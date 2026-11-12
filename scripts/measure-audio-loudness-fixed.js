const cp = require('child_process');
const fs = require('fs');
const path = require('path');

const ffmpeg = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe';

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
  if (!fs.existsSync(fullPath)) return;

  const res = cp.spawnSync(ffmpeg, ['-i', fullPath, '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-']);
  const stderr = res.stderr ? res.stderr.toString() : '';

  // Look for summary block at the end:
  // Integrated loudness:
  //   I: -14.2 LUFS
  //   Threshold: -24.3 LUFS
  // Loudness range:
  //   LRA: 4.8 LU
  // True peak:
  //   Peak: -1.0 dBFS
  const iMatch = stderr.match(/Integrated loudness:\s+I:\s+([-\d.]+)\s+LUFS/);
  const tpMatch = stderr.match(/True peak:\s+Peak:\s+([-\d.]+)\s+dBFS/);
  const lraMatch = stderr.match(/Loudness range:\s+LRA:\s+([-\d.]+)\s+LU/);

  results.push({
    file: f,
    integrated_lufs: iMatch ? parseFloat(iMatch[1]) : 'N/A',
    true_peak_dbfs: tpMatch ? parseFloat(tpMatch[1]) : 'N/A',
    loudness_range_lu: lraMatch ? parseFloat(lraMatch[1]) : 'N/A',
    compliance: iMatch && parseFloat(iMatch[1]) >= -16.0 && parseFloat(iMatch[1]) <= -12.0 ? 'PASS (-14 LUFS Target)' : 'FAIL'
  });
});

fs.writeFileSync('docs/creative-studio/EXPORTS/audio_loudness_analysis.json', JSON.stringify(results, null, 2), 'utf8');
console.log(JSON.stringify(results, null, 2));

