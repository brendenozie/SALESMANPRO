/**
 * Master Video Production Engine - Tulivu Creative Studio
 * Renders all 4 commercial video assets:
 * 1. SalesmanPro 33.4s Broadcast Master
 * 2. SalesmanPro 15.0s Social Cutdown
 * 3. Ghuba 32.0s Broadcast Master
 * 4. Ghuba 15.0s Social Cutdown
 */

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ffmpeg = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe';
const fontFile = 'C\\:/Windows/Fonts/arialbd.ttf';

// Directories
const spExports = path.resolve('docs/creative-studio/EXPORTS/salesmanpro');
const ghExports = path.resolve('docs/creative-studio/EXPORTS/ghuba');
const publicPreviewDir = path.resolve('public/media/preview');

const spBrandDir = path.resolve('../SalesmanPro-Marketing/05-Brand-Assets');
const spRecordingsDir = path.resolve('../SalesmanPro-Marketing/03-Screen-Recordings');
const spAudioDir = path.resolve('../SalesmanPro-Marketing/10-Audio-Voiceovers');

const ghBrandDir = path.resolve('docs/creative-studio/ASSETS/ghuba');

console.log('===============================================================');
console.log('   TULIVU CREATIVE STUDIO: 4-CAMPAIGN COMMERCIAL RENDER ENGINE ');
console.log('===============================================================');

// -------------------------------------------------------------
// VIDEO 1: SalesmanPro 33.4s Broadcast Master
// -------------------------------------------------------------
function renderSalesmanProMaster() {
  console.log('\n>>> Rendering [1/4] SalesmanPro Broadcast Master (33.4s)...');
  const hookImg = path.join(spBrandDir, 'scene1_hook_card.png');
  const rawVideo = path.join(spRecordingsDir, 'RAW_STOREPOS_VERTICAL_1080x1920.webm');
  const benefitImg = path.join(spBrandDir, 'scene5_benefit_card.png');
  const outroImg = path.join(spBrandDir, 'scene6_outro_cta.png');
  const audioTrack = path.join(spAudioDir, 'final_mixed_audio_track.m4a');
  const outPath = path.join(spExports, 'SalesmanPro_Broadcast_Master_33s.mp4');

  const filter = [
    `[0:v]loop=loop=114:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s1]`,
    `[1:v]trim=start=22:duration=24,setpts=0.854*PTS,scale=1080:1920,setsar=1,fps=30[s2]`,
    `[2:v]loop=loop=144:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s3]`,
    `[3:v]loop=loop=129:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s4]`,
    `[s1][s2][s3][s4]concat=n=4:v=1:a=0[vraw]`,
    `[vraw]drawtext=fontfile='${fontFile}':text='STILL RUNNING ON PAPER?':enable='between(t,0.2,3.6)':fontsize=48:fontcolor=white:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='LOST RECEIPTS = LOST MONEY':enable='between(t,3.8,7.6)':fontsize=48:fontcolor=#fca5a5:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='1-TAP INSTANT CART & LIVE STOCK':enable='between(t,7.8,15.6)':fontsize=44:fontcolor=white:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='CASH • CARD • M-PESA CHECKOUT':enable='between(t,15.8,23.6)':fontsize=46:fontcolor=#86efac:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='ZERO GUESSWORK. TOTAL CLARITY.':enable='between(t,23.8,28.6)':fontsize=48:fontcolor=white:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='UPGRADE TODAY\\: salesmanpro.store':enable='between(t,28.8,33.0)':fontsize=46:fontcolor=#93c5fd:box=1:boxcolor=black@0.9:boxborderw=20:x=(w-text_w)/2:y=1480[vfinal]`
  ].join(';');

  const cmd = `"${ffmpeg}" -y -loop 1 -i "${hookImg}" -i "${rawVideo}" -loop 1 -i "${benefitImg}" -loop 1 -i "${outroImg}" -i "${audioTrack}" ` +
    `-filter_complex "${filter}" -map "[vfinal]" -map 4:a ` +
    `-c:v libx264 -preset fast -crf 18 -profile:v high -level 4.2 -pix_fmt yuv420p ` +
    `-c:a aac -b:a 320k -ar 48000 -movflags +faststart -shortest "${outPath}"`;

  execSync(cmd);
  fs.copyFileSync(outPath, path.join(publicPreviewDir, 'salesmanpro-hero-master.mp4'));
  console.log(`✓ Completed: ${outPath} (${(fs.statSync(outPath).size / 1024 / 1024).toFixed(2)} MB)`);
}

// -------------------------------------------------------------
// VIDEO 2: SalesmanPro 15.0s Social Cutdown
// -------------------------------------------------------------
function renderSalesmanProCutdown() {
  console.log('\n>>> Rendering [2/4] SalesmanPro Social Cutdown (15.0s)...');
  const rawVideo = path.join(spRecordingsDir, 'RAW_STOREPOS_VERTICAL_1080x1920.webm');
  const outroImg = path.join(spBrandDir, 'scene6_outro_cta.png');
  const audioTrack = path.join(spAudioDir, 'sp_audio_15s.m4a');
  const outPath = path.join(spExports, 'SalesmanPro_Social_Cutdown_15s.mp4');

  const filter = [
    // Dynamic live software interaction (11.5s)
    `[0:v]trim=start=24:duration=11.5,setpts=PTS-STARTPTS,scale=1080:1920,setsar=1,fps=30[s1]`,
    // Outro CTA card (3.5s)
    `[1:v]loop=loop=105:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s2]`,
    `[s1][s2]concat=n=2:v=1:a=0[vraw]`,
    `[vraw]drawtext=fontfile='${fontFile}':text='TIRED OF MESSY PAPER BOOKS?':enable='between(t,0.2,3.5)':fontsize=48:fontcolor=white:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='1-TAP CHECKOUT • M-PESA SYNC':enable='between(t,3.7,7.8)':fontsize=46:fontcolor=#86efac:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='LIVE DAILY PROFIT INTELLIGENCE':enable='between(t,8.0,11.3)':fontsize=44:fontcolor=white:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='START FREE\\: salesmanpro.store':enable='between(t,11.5,14.8)':fontsize=46:fontcolor=#93c5fd:box=1:boxcolor=black@0.9:boxborderw=20:x=(w-text_w)/2:y=1480[vfinal]`
  ].join(';');

  const cmd = `"${ffmpeg}" -y -i "${rawVideo}" -loop 1 -i "${outroImg}" -i "${audioTrack}" ` +
    `-filter_complex "${filter}" -map "[vfinal]" -map 2:a ` +
    `-c:v libx264 -preset fast -crf 18 -profile:v high -level 4.2 -pix_fmt yuv420p ` +
    `-c:a aac -b:a 320k -ar 48000 -movflags +faststart -shortest "${outPath}"`;

  execSync(cmd);
  fs.copyFileSync(outPath, path.join(publicPreviewDir, 'salesmanpro-cutdown-15s.mp4'));
  console.log(`✓ Completed: ${outPath} (${(fs.statSync(outPath).size / 1024 / 1024).toFixed(2)} MB)`);
}

// -------------------------------------------------------------
// VIDEO 3: Ghuba 32.0s Broadcast Master
// -------------------------------------------------------------
function renderGhubaMaster() {
  console.log('\n>>> Rendering [3/4] Ghuba Broadcast Master (32.0s)...');
  const card1 = path.join(ghBrandDir, 'ghuba_scene1_hook_card.png');
  const card2 = path.join(ghBrandDir, 'ghuba_scene2_listing_demo.png');
  const card3 = path.join(ghBrandDir, 'ghuba_scene3_whatsapp_demo.png');
  const card4 = path.join(ghBrandDir, 'ghuba_scene4_outro_cta.png');
  const audioTrack = path.join(ghBrandDir, 'ghuba_audio_32s.m4a');
  const outPath = path.join(ghExports, 'Ghuba_Broadcast_Master_32s.mp4');

  const filter = [
    // 4 scenes: 8.0s each = 32.0s
    `[0:v]loop=loop=240:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s1]`,
    `[1:v]loop=loop=240:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s2]`,
    `[2:v]loop=loop=240:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s3]`,
    `[3:v]loop=loop=240:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s4]`,
    `[s1][s2][s3][s4]concat=n=4:v=1:a=0[vraw]`,
    `[vraw]drawtext=fontfile='${fontFile}':text='TIRED OF TYPING PRICE IN DM?':enable='between(t,0.2,7.5)':fontsize=46:fontcolor=white:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='SNAP • PRICE • PUBLISH IN 60s':enable='between(t,8.0,15.5)':fontsize=44:fontcolor=#34d399:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='1-TAP DIRECT WHATSAPP CHAT':enable='between(t,16.0,23.5)':fontsize=46:fontcolor=#4ade80:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='JOIN THE MARKETPLACE\\: ghuba.shop':enable='between(t,24.0,31.5)':fontsize=46:fontcolor=#fbbf24:box=1:boxcolor=black@0.9:boxborderw=20:x=(w-text_w)/2:y=1480[vfinal]`
  ].join(';');

  const cmd = `"${ffmpeg}" -y -loop 1 -i "${card1}" -loop 1 -i "${card2}" -loop 1 -i "${card3}" -loop 1 -i "${card4}" -i "${audioTrack}" ` +
    `-filter_complex "${filter}" -map "[vfinal]" -map 4:a ` +
    `-c:v libx264 -preset fast -crf 18 -profile:v high -level 4.2 -pix_fmt yuv420p ` +
    `-c:a aac -b:a 320k -ar 48000 -movflags +faststart -shortest "${outPath}"`;

  execSync(cmd);
  fs.copyFileSync(outPath, path.join(publicPreviewDir, 'ghuba-flagship-master.mp4'));
  console.log(`✓ Completed: ${outPath} (${(fs.statSync(outPath).size / 1024 / 1024).toFixed(2)} MB)`);
}

// -------------------------------------------------------------
// VIDEO 4: Ghuba 15.0s Social Cutdown
// -------------------------------------------------------------
function renderGhubaCutdown() {
  console.log('\n>>> Rendering [4/4] Ghuba Social Cutdown (15.0s)...');
  const card1 = path.join(ghBrandDir, 'ghuba_scene1_hook_card.png');
  const card2 = path.join(ghBrandDir, 'ghuba_scene2_listing_demo.png');
  const card4 = path.join(ghBrandDir, 'ghuba_scene4_outro_cta.png');
  const audioTrack = path.join(ghBrandDir, 'ghuba_audio_15s.m4a');
  const outPath = path.join(ghExports, 'Ghuba_Social_Cutdown_15s.mp4');

  const filter = [
    // 3 scenes: 4.5s + 6.0s + 4.5s = 15.0s
    `[0:v]loop=loop=135:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s1]`,
    `[1:v]loop=loop=180:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s2]`,
    `[2:v]loop=loop=135:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s3]`,
    `[s1][s2][s3]concat=n=3:v=1:a=0[vraw]`,
    `[vraw]drawtext=fontfile='${fontFile}':text='TIRED OF PRICE IN DM MESSAGES?':enable='between(t,0.2,4.2)':fontsize=44:fontcolor=white:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='SNAP • PRICE • PUBLISH IN 60s':enable='between(t,4.5,10.2)':fontsize=44:fontcolor=#34d399:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480,` +
    `drawtext=fontfile='${fontFile}':text='VISIT TODAY\\: ghuba.shop':enable='between(t,10.5,14.8)':fontsize=48:fontcolor=#fbbf24:box=1:boxcolor=black@0.9:boxborderw=20:x=(w-text_w)/2:y=1480[vfinal]`
  ].join(';');

  const cmd = `"${ffmpeg}" -y -loop 1 -i "${card1}" -loop 1 -i "${card2}" -loop 1 -i "${card4}" -i "${audioTrack}" ` +
    `-filter_complex "${filter}" -map "[vfinal]" -map 3:a ` +
    `-c:v libx264 -preset fast -crf 18 -profile:v high -level 4.2 -pix_fmt yuv420p ` +
    `-c:a aac -b:a 320k -ar 48000 -movflags +faststart -shortest "${outPath}"`;

  execSync(cmd);
  fs.copyFileSync(outPath, path.join(publicPreviewDir, 'ghuba-cutdown-15s.mp4'));
  console.log(`✓ Completed: ${outPath} (${(fs.statSync(outPath).size / 1024 / 1024).toFixed(2)} MB)`);
}

// Execute All 4 Renders Sequentially
try {
  renderSalesmanProMaster();
  renderSalesmanProCutdown();
  renderGhubaMaster();
  renderGhubaCutdown();
  console.log('\n===============================================================');
  console.log('   ALL 4 COMMERCIAL CAMPAIGN VIDEOS RENDERED SUCCESSFULLY!     ');
  console.log('===============================================================');
} catch (err) {
  console.error('Fatal render failure:', err.message);
  process.exit(1);
}

