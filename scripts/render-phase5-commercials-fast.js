const fs = require('fs');
const cp = require('child_process');
const path = require('path');

const ffmpeg = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe';
const outSpDir = path.resolve('docs/creative-studio/EXPORTS/salesmanpro');
const outGhDir = path.resolve('docs/creative-studio/EXPORTS/ghuba');
const scenesDir = path.resolve('docs/creative-studio/ASSETS/phase5_scenes');

fs.mkdirSync(outSpDir, { recursive: true });
fs.mkdirSync(outGhDir, { recursive: true });

console.log('======================================================');
console.log('   TULIVU CREATIVE STUDIO: RAPID COMMERCIAL RENDERER  ');
console.log('======================================================');

// Function to render a scene using scale and fps (30fps)
function renderSceneClip(imgPath, durationSec, outPath) {
  if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  const frames = Math.round(durationSec * 30);
  const args = [
    '-y',
    '-loop', '1',
    '-i', imgPath,
    '-vf', `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z='min(zoom+0.0008,1.05)':d=${frames}:s=1080x1920:fps=30`,
    '-t', durationSec.toString(),
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-pix_fmt', 'yuv420p',
    '-r', '30',
    outPath
  ];
  cp.execSync(`"${ffmpeg}" ${args.join(' ')}`);
  console.log(`✓ Rendered scene clip: ${path.basename(outPath)} (${durationSec}s)`);
}

// ------------------------------------------------------------------
// 1. SalesmanPro Master Commercial (32.0s, 9:16 Vertical)
// ------------------------------------------------------------------
console.log('\n[1/6] Assembling SalesmanPro Master Commercial (v5.0, 32s, 9:16)...');
const spClips = [
  path.join(outSpDir, 'sp_clip1.mp4'),
  path.join(outSpDir, 'sp_clip2.mp4'),
  path.join(outSpDir, 'sp_clip3.mp4'),
  path.join(outSpDir, 'sp_clip4.mp4'),
  path.join(outSpDir, 'sp_clip5.mp4')
];

renderSceneClip(path.join(scenesDir, 'sp_s1_countdown.png'), 4.0, spClips[0]);
renderSceneClip(path.join(scenesDir, 'sp_s2_pos_scan.png'), 7.0, spClips[1]);
renderSceneClip(path.join(scenesDir, 'sp_s3_mpesa_stk.png'), 7.0, spClips[2]);
renderSceneClip(path.join(scenesDir, 'sp_s4_analytics.png'), 7.0, spClips[3]);
renderSceneClip(path.join(scenesDir, 'sp_s5_outro_cta.png'), 7.0, spClips[4]);

// Concat via concat demuxer file
const spConcatTxt = path.join(outSpDir, 'sp_concat.txt');
fs.writeFileSync(spConcatTxt, spClips.map(c => `file '${c.replace(/\\/g, '/')}'`).join('\n'));

const spMasterOut = path.join(outSpDir, 'SalesmanPro_Commercial_Master_32s_v5.mp4');
const spAudio = path.resolve('docs/creative-studio/EXPORTS/salesmanpro/sp_master_audio_v41_stereo.m4a');

cp.execSync(`"${ffmpeg}" -y -f concat -safe 0 -i "${spConcatTxt}" -ss 0 -t 32.0 -i "${spAudio}" -c:v copy -c:a aac -b:a 320k -ar 48000 -movflags +faststart "${spMasterOut}"`);
console.log('✓ Assembled Master:', spMasterOut, `(${fs.statSync(spMasterOut).size} bytes)`);

// ------------------------------------------------------------------
// 2. SalesmanPro Social Cutdown (15.0s, 9:16 Vertical)
// ------------------------------------------------------------------
console.log('\n[2/6] Assembling SalesmanPro Social Cutdown (v5.0, 15s, 9:16)...');
const spCutClips = [
  path.join(outSpDir, 'sp_cut1.mp4'),
  path.join(outSpDir, 'sp_cut2.mp4'),
  path.join(outSpDir, 'sp_cut3.mp4')
];

renderSceneClip(path.join(scenesDir, 'sp_s1_countdown.png'), 3.5, spCutClips[0]);
renderSceneClip(path.join(scenesDir, 'sp_s2_pos_scan.png'), 6.0, spCutClips[1]);
renderSceneClip(path.join(scenesDir, 'sp_s5_outro_cta.png'), 5.5, spCutClips[2]);

const spCutConcatTxt = path.join(outSpDir, 'sp_cut_concat.txt');
fs.writeFileSync(spCutConcatTxt, spCutClips.map(c => `file '${c.replace(/\\/g, '/')}'`).join('\n'));

const spCutOut = path.join(outSpDir, 'SalesmanPro_Social_Cutdown_15s_v5.mp4');
const spCutAudio = path.resolve('docs/creative-studio/EXPORTS/salesmanpro/sp_cut_audio_v41_stereo.m4a');

cp.execSync(`"${ffmpeg}" -y -f concat -safe 0 -i "${spCutConcatTxt}" -ss 0 -t 15.0 -i "${spCutAudio}" -c:v copy -c:a aac -b:a 320k -ar 48000 -movflags +faststart "${spCutOut}"`);
console.log('✓ Assembled Cutdown:', spCutOut, `(${fs.statSync(spCutOut).size} bytes)`);

// ------------------------------------------------------------------
// 3. SalesmanPro Recomposed Landscape Master (32.0s, 16:9 Landscape)
// ------------------------------------------------------------------
console.log('\n[3/6] Rendering SalesmanPro Recomposed Landscape Master (v5.0, 32s, 16:9)...');
const spLandOut = path.join(outSpDir, 'SalesmanPro_Landscape_16x9_v5.mp4');
const spLandFilter = [
  `color=c=0x030712:s=1920x1080:d=32:r=30[bg]`,
  `[0:v]scale=720:960:force_original_aspect_ratio=decrease,pad=740:980:(740-iw)/2:(980-ih)/2:color=0x1e293b[tablet]`,
  `[bg][tablet]overlay=80:50[split_base]`,
  `[split_base]drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='SALESMANPRO CLOUD ERP':fontcolor=0x38bdf8:fontsize=32:x=900:y=180,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='The 3-Second Speed Test':fontcolor=white:fontsize=56:x=900:y=240,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arial.ttf':text='All-in-One StorePOS, Inventory Ledger & M-Pesa Integration':fontcolor=0x94a3b8:fontsize=26:x=900:y=320,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Offline-First Checkout Engine':fontcolor=white:fontsize=30:x=900:y=420,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Instant Safaricom Daraja M-Pesa STK':fontcolor=white:fontsize=30:x=900:y=480,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Automated Stock & Daily Profit Sync':fontcolor=white:fontsize=30:x=900:y=540,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Free 14-Day Full Access Trial':fontcolor=0x38bdf8:fontsize=30:x=900:y=600,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='CHECKOUT VELOCITY\\: 00\\:02.84':fontcolor=0x10b981:fontsize=34:box=1:boxcolor=black@0.7:boxborderw=16:x=900:y=720,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='VISIT\\: salesmanpro.store':fontcolor=0x38bdf8:fontsize=40:x=900:y=860[v_land_txt]`
].join(';');

cp.execSync(`"${ffmpeg}" -y -loop 1 -t 32.0 -i "${path.join(scenesDir, 'sp_s2_pos_scan.png')}" -ss 0 -t 32.0 -i "${spAudio}" -filter_complex "${spLandFilter}" -map "[v_land_txt]" -map 1:a -c:v libx264 -preset ultrafast -pix_fmt yuv420p -b:v 8M -maxrate 12M -bufsize 16M -c:a aac -b:a 320k -ar 48000 -movflags +faststart "${spLandOut}"`);
console.log('✓ Assembled Landscape Master:', spLandOut, `(${fs.statSync(spLandOut).size} bytes)`);

// ------------------------------------------------------------------
// 4. Ghuba Master Commercial (30.0s, 9:16 Vertical)
// ------------------------------------------------------------------
console.log('\n[4/6] Assembling Ghuba Master Commercial (v5.0, 30s, 9:16)...');
const ghClips = [
  path.join(outGhDir, 'gh_clip1.mp4'),
  path.join(outGhDir, 'gh_clip2.mp4'),
  path.join(outGhDir, 'gh_clip3.mp4'),
  path.join(outGhDir, 'gh_clip4.mp4'),
  path.join(outGhDir, 'gh_clip5.mp4')
];

renderSceneClip(path.join(scenesDir, 'gh_s1_maker_snap.png'), 4.0, ghClips[0]);
renderSceneClip(path.join(scenesDir, 'gh_s2_quick_list.png'), 7.0, ghClips[1]);
renderSceneClip(path.join(scenesDir, 'gh_s3_whatsapp_chat.png'), 8.0, ghClips[2]);
renderSceneClip(path.join(scenesDir, 'gh_s4_delivery.png'), 5.0, ghClips[3]);
renderSceneClip(path.join(scenesDir, 'gh_s5_outro_cta.png'), 6.0, ghClips[4]);

const ghConcatTxt = path.join(outGhDir, 'gh_concat.txt');
fs.writeFileSync(ghConcatTxt, ghClips.map(c => `file '${c.replace(/\\/g, '/')}'`).join('\n'));

const ghMasterOut = path.join(outGhDir, 'Ghuba_Commercial_Master_30s_v5.mp4');
const ghAudio = path.resolve('docs/creative-studio/EXPORTS/ghuba/gh_master_audio_v41_stereo.m4a');

cp.execSync(`"${ffmpeg}" -y -f concat -safe 0 -i "${ghConcatTxt}" -ss 0 -t 30.0 -i "${ghAudio}" -c:v copy -c:a aac -b:a 320k -ar 48000 -movflags +faststart "${ghMasterOut}"`);
console.log('✓ Assembled Master:', ghMasterOut, `(${fs.statSync(ghMasterOut).size} bytes)`);

// ------------------------------------------------------------------
// 5. Ghuba Social Cutdown (15.0s, 9:16 Vertical)
// ------------------------------------------------------------------
console.log('\n[5/6] Assembling Ghuba Social Cutdown (v5.0, 15s, 9:16)...');
const ghCutClips = [
  path.join(outGhDir, 'gh_cut1.mp4'),
  path.join(outGhDir, 'gh_cut2.mp4'),
  path.join(outGhDir, 'gh_cut3.mp4')
];

renderSceneClip(path.join(scenesDir, 'gh_s1_maker_snap.png'), 3.5, ghCutClips[0]);
renderSceneClip(path.join(scenesDir, 'gh_s3_whatsapp_chat.png'), 6.0, ghCutClips[1]);
renderSceneClip(path.join(scenesDir, 'gh_s5_outro_cta.png'), 5.5, ghCutClips[2]);

const ghCutConcatTxt = path.join(outGhDir, 'gh_cut_concat.txt');
fs.writeFileSync(ghCutConcatTxt, ghCutClips.map(c => `file '${c.replace(/\\/g, '/')}'`).join('\n'));

const ghCutOut = path.join(outGhDir, 'Ghuba_Social_Cutdown_15s_v5.mp4');
const ghCutAudio = path.resolve('docs/creative-studio/EXPORTS/ghuba/gh_cut_audio_v41_stereo.m4a');

cp.execSync(`"${ffmpeg}" -y -f concat -safe 0 -i "${ghCutConcatTxt}" -ss 0 -t 15.0 -i "${ghCutAudio}" -c:v copy -c:a aac -b:a 320k -ar 48000 -movflags +faststart "${ghCutOut}"`);
console.log('✓ Assembled Cutdown:', ghCutOut, `(${fs.statSync(ghCutOut).size} bytes)`);

// ------------------------------------------------------------------
// 6. Ghuba Recomposed Landscape Master (30.0s, 16:9 Landscape)
// ------------------------------------------------------------------
console.log('\n[6/6] Rendering Ghuba Recomposed Landscape Master (v5.0, 30s, 16:9)...');
const ghLandOut = path.join(outGhDir, 'Ghuba_Landscape_16x9_v5.mp4');
const ghLandFilter = [
  `color=c=0x01140e:s=1920x1080:d=30:r=30[bg]`,
  `[0:v]scale=720:960:force_original_aspect_ratio=decrease,pad=740:980:(740-iw)/2:(980-ih)/2:color=0x064e3b[phone]`,
  `[bg][phone]overlay=80:50[split_base]`,
  `[split_base]drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='GHUBA AFRICAN MARKETPLACE':fontcolor=0xfbbf24:fontsize=32:x=900:y=180,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='The Hustlers Journey':fontcolor=white:fontsize=56:x=900:y=240,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arial.ttf':text='Direct Buyer-Seller Commerce with Zero Platform Fees':fontcolor=0xa7f3d0:fontsize=26:x=900:y=320,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Snap & List in Under 60 Seconds':fontcolor=white:fontsize=30:x=900:y=420,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Direct 1-Tap WhatsApp Inquiries':fontcolor=white:fontsize=30:x=900:y=480,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* No Hidden Escrows or Commissions':fontcolor=white:fontsize=30:x=900:y=540,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Keep 100 PERCENT of Your Hard-Earned Profit':fontcolor=0x10b981:fontsize=30:x=900:y=600,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='LISTING STATUS\\: PUBLISHED IN 48s':fontcolor=0xfbbf24:fontsize=34:box=1:boxcolor=black@0.7:boxborderw=16:x=900:y=720,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='VISIT\\: ghuba.shop':fontcolor=0xfbbf24:fontsize=40:x=900:y=860[v_land_txt]`
].join(';');

cp.execSync(`"${ffmpeg}" -y -loop 1 -t 30.0 -i "${path.join(scenesDir, 'gh_s3_whatsapp_chat.png')}" -ss 0 -t 30.0 -i "${ghAudio}" -filter_complex "${ghLandFilter}" -map "[v_land_txt]" -map 1:a -c:v libx264 -preset ultrafast -pix_fmt yuv420p -b:v 8M -maxrate 12M -bufsize 16M -c:a aac -b:a 320k -ar 48000 -movflags +faststart "${ghLandOut}"`);
console.log('✓ Assembled Landscape Master:', ghLandOut, `(${fs.statSync(ghLandOut).size} bytes)`);

console.log('\n======================================================');
console.log('   ALL 6 PHASE 5 COMMERCIAL ASSETS FULLY RENDERED!    ');
console.log('======================================================');
