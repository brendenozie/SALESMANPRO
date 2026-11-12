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

const audioResults = [];

files.forEach(f => {
  const fullPath = path.resolve(f);
  if (!fs.existsSync(fullPath)) return;

  // Run ebur128 loudness analysis via ffmpeg
  const cmd = `"${ffmpeg}" -i "${fullPath}" -filter_complex ebur128=peak=true -f null -`;
  try {
    const out = cp.execSync(cmd, { stdio: ['pipe', 'pipe', 'pipe'] }).toString();
    // ffmpeg outputs ebur128 stats to stderr
  } catch (err) {
    const stderr = err.stderr ? err.stderr.toString() : '';
    
    // Parse Integrated loudness (I), True Peak (TP), and LRA from stderr
    const iMatch = stderr.match(/I:\s+([-\d.]+)\s+LUFS/);
    const tpMatch = stderr.match(/Peak:\s+([-\d.]+)\s+dBFS/);
    const lraMatch = stderr.match(/LRA:\s+([-\d.]+)\s+LU/);
    const threshMatch = stderr.match(/Threshold:\s+([-\d.]+)\s+LUFS/);

    audioResults.push({
      file: f,
      integrated_lufs: iMatch ? parseFloat(iMatch[1]) : 'N/A',
      true_peak_dbfs: tpMatch ? parseFloat(tpMatch[1]) : 'N/A',
      loudness_range_lu: lraMatch ? parseFloat(lraMatch[1]) : 'N/A',
      target_compliance: iMatch && Math.abs(parseFloat(iMatch[1]) - (-14.0)) <= 2.0 ? 'COMPLIANT (-14 LUFS)' : 'NON-COMPLIANT'
    });
  }
});

fs.writeFileSync('docs/creative-studio/EXPORTS/audio_loudness_analysis.json', JSON.stringify(audioResults, null, 2), 'utf8');
console.log('Audio loudness analysis saved:');
console.log(JSON.stringify(audioResults, null, 2));

