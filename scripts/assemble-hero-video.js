const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const baseDir = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing';
const ffmpeg = path.join(baseDir, '00-Production-System', 'node_modules', 'ffmpeg-static', 'ffmpeg.exe');

const hookImg = path.join(baseDir, '05-Brand-Assets', 'scene1_hook_card.png');
const rawVideo = path.join(baseDir, '03-Screen-Recordings', 'RAW_STOREPOS_VERTICAL_1080x1920.webm');
const benefitImg = path.join(baseDir, '05-Brand-Assets', 'scene5_benefit_card.png');
const outroImg = path.join(baseDir, '05-Brand-Assets', 'scene6_outro_cta.png');
const audioTrack = path.join(baseDir, '10-Audio-Voiceovers', 'final_mixed_audio_track.m4a');
const outputMaster = path.join(baseDir, '11-Exports', 'SalesmanPro_Hero_Video_01_Master.mp4');

// Clean up previous export if present
if (fs.existsSync(outputMaster)) {
  fs.unlinkSync(outputMaster);
}

console.log('--- Assembling SalesmanPro Hero Video 01 Master ---');
console.log('Video resolution: 1080x1920 (9:16 Vertical)');
console.log('Target duration: ~33.4 seconds');

// Create temporary subtitle / drawtext filter for safe-area captions (y=1500)
// Captions timed to scenes:
// 0.0 - 4.0: STILL TRACKING SALES ON PAPER?
// 4.0 - 8.0: LOST RECEIPTS = LOST MONEY
// 8.0 - 16.0: 1-TAP INSTANT CART & LIVE STOCK
// 16.0 - 24.0: CASH • CARD • M-PESA CHECKOUT
// 24.0 - 29.0: ZERO GUESSWORK. TOTAL CLARITY.
// 29.0 - 34.0: UPGRADE TODAY: salesmanpro.store

const filterComplex = [
  // Scene 1: Hook Card (0 to 4.0s) with gentle zoom
  `[0:v]loop=loop=120:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s1]`,

  // Scene 2 & 3: Live Software Interaction from RAW recording (20.0s duration, speed up slightly to fit 20s)
  `[1:v]trim=start=22:duration=24,setpts=0.833*PTS,scale=1080:1920,setsar=1,fps=30[s2]`,

  // Scene 4: Benefit Metrics Card (5.0s)
  `[2:v]loop=loop=150:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s3]`,

  // Scene 5: Outro Brand CTA (4.5s)
  `[3:v]loop=loop=135:size=1:start=0,scale=1080:1920,setsar=1,fps=30[s4]`,

  // Concat all visual scenes into single 1080x1920 stream
  `[s1][s2][s3][s4]concat=n=4:v=1:a=0[vraw]`,

  // Apply safe-area caption overlays (y=1480, box with rounded look, high-contrast)
  `[vraw]drawtext=text='STILL TRACKING SALES ON PAPER?':enable='between(t,0.3,3.8)':font=Arial:fontsize=46:fontcolor=white:box=1:boxcolor=black@0.8:boxborderw=16:x=(w-text_w)/2:y=1480,` +
  `drawtext=text='LOST RECEIPTS = LOST MONEY':enable='between(t,4.0,7.8)':font=Arial:fontsize=46:fontcolor=#fca5a5:box=1:boxcolor=black@0.8:boxborderw=16:x=(w-text_w)/2:y=1480,` +
  `drawtext=text='1-TAP INSTANT CART & REAL-TIME STOCK':enable='between(t,8.0,15.8)':font=Arial:fontsize=42:fontcolor=white:box=1:boxcolor=black@0.8:boxborderw=16:x=(w-text_w)/2:y=1480,` +
  `drawtext=text='CASH • CARD • M-PESA CHECKOUT':enable='between(t,16.0,23.8)':font=Arial:fontsize=44:fontcolor=#86efac:box=1:boxcolor=black@0.8:boxborderw=16:x=(w-text_w)/2:y=1480,` +
  `drawtext=text='ZERO GUESSWORK. TOTAL CLARITY.':enable='between(t,24.0,28.8)':font=Arial:fontsize=46:fontcolor=white:box=1:boxcolor=black@0.8:boxborderw=16:x=(w-text_w)/2:y=1480,` +
  `drawtext=text='UPGRADE TODAY: salesmanpro.store':enable='between(t,29.0,33.5)':font=Arial:fontsize=44:fontcolor=#93c5fd:box=1:boxcolor=black@0.85:boxborderw=18:x=(w-text_w)/2:y=1480[vfinal]`
].join(';');

const cmd = `"${ffmpeg}" -y -loop 1 -i "${hookImg}" -i "${rawVideo}" -loop 1 -i "${benefitImg}" -loop 1 -i "${outroImg}" -i "${audioTrack}" -filter_complex "${filterComplex}" -map "[vfinal]" -map 4:a -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 256k -shortest "${outputMaster}"`;

console.log('Running master render with FFmpeg...');
const start = Date.now();
try {
  execSync(cmd, { stdio: 'inherit' });
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  const size = (fs.statSync(outputMaster).size / 1024 / 1024).toFixed(2);
  console.log(`\n Master render complete in ${elapsed}s!`);
  console.log(`Output: ${outputMaster} (${size} MB)`);
} catch (err) {
  console.error('Render failed:', err.message);
  process.exit(1);
}

