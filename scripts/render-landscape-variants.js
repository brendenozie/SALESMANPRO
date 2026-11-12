const cp = require('child_process');
const fs = require('fs');
const path = require('path');

const ffmpeg = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe';
const spMaster = path.resolve('docs/creative-studio/EXPORTS/salesmanpro/SalesmanPro_Broadcast_Master_33s.mp4');
const ghMaster = path.resolve('docs/creative-studio/EXPORTS/ghuba/Ghuba_Broadcast_Master_32s.mp4');

const spH169 = path.resolve('docs/creative-studio/EXPORTS/salesmanpro/SalesmanPro_Broadcast_Landscape_16x9.mp4');
const ghH169 = path.resolve('docs/creative-studio/EXPORTS/ghuba/Ghuba_Broadcast_Landscape_16x9.mp4');

console.log('Rendering 16:9 Landscape adaptations for SalesmanPro and Ghuba...');

// SalesmanPro 16:9 Landscape Adaptation (Blurred side pillars)
const cmdSP = `"${ffmpeg}" -y -i "${spMaster}" -filter_complex "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,boxblur=20:5[bg];[0:v]scale=-1:1080[fg];[bg][fg]overlay=(W-w)/2:0[v]" -map "[v]" -map 0:a -c:v libx264 -crf 18 -preset fast -c:a copy -movflags +faststart "${spH169}"`;
cp.execSync(cmdSP);
console.log(`Rendered: ${spH169} (${(fs.statSync(spH169).size / 1024 / 1024).toFixed(2)} MB)`);

// Ghuba 16:9 Landscape Adaptation (Blurred side pillars)
const cmdGH = `"${ffmpeg}" -y -i "${ghMaster}" -filter_complex "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,boxblur=20:5[bg];[0:v]scale=-1:1080[fg];[bg][fg]overlay=(W-w)/2:0[v]" -map "[v]" -map 0:a -c:v libx264 -crf 18 -preset fast -c:a copy -movflags +faststart "${ghH169}"`;
cp.execSync(cmdGH);
console.log(`Rendered: ${ghH169} (${(fs.statSync(ghH169).size / 1024 / 1024).toFixed(2)} MB)`);

console.log('All 16:9 Landscape adaptations completed cleanly!');

