const cp = require('child_process');
const path = require('path');
const ffmpeg = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe';

const files = [
  'docs/creative-studio/EXPORTS/salesmanpro/SalesmanPro_Commercial_Master_32s_v5.mp4',
  'docs/creative-studio/EXPORTS/salesmanpro/SalesmanPro_Social_Cutdown_15s_v5.mp4',
  'docs/creative-studio/EXPORTS/salesmanpro/SalesmanPro_Landscape_16x9_v5.mp4',
  'docs/creative-studio/EXPORTS/ghuba/Ghuba_Commercial_Master_30s_v5.mp4',
  'docs/creative-studio/EXPORTS/ghuba/Ghuba_Social_Cutdown_15s_v5.mp4',
  'docs/creative-studio/EXPORTS/ghuba/Ghuba_Landscape_16x9_v5.mp4'
];

console.log('--- EXACT EBU R128 LOUDNESS MEASUREMENT ---');
files.forEach(f => {
  const abs = path.resolve(f);
  try {
    const raw = cp.execSync(`"${ffmpeg}" -i "${abs}" -af ebur128=peak=true -f null - 2>&1`).toString();
    const il = raw.match(/Integrated loudness:\s+I:\s+([-\d.]+)\s+LUFS/);
    const tp = raw.match(/True peak:\s+Peak:\s+([-\d.]+)\s+dBFS/);
    const lra = raw.match(/Loudness range:\s+LRA:\s+([-\d.]+)\s+LU/);
    console.log(`${path.basename(f)}:`);
    console.log(`  Integrated: ${il ? il[1] : 'N/A'} LUFS`);
    console.log(`  True Peak:  ${tp ? tp[1] : 'N/A'} dBFS`);
    console.log(`  LRA:        ${lra ? lra[1] : 'N/A'} LU`);
  } catch(e) {
    console.error(f, e.message);
  }
});

