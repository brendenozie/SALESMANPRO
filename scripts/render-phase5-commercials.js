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
console.log('   TULIVU CREATIVE STUDIO: PHASE 5 COMMERCIAL ENGINE  ');
console.log('======================================================');

// ------------------------------------------------------------------
// 1. SalesmanPro Master Commercial (32.0s, 9:16 Vertical)
// Direction SP-ALT 2: The 3-Second Speed Test
// ------------------------------------------------------------------
console.log('\n[1/6] Rendering SalesmanPro Master Commercial (v5.0, 32s, 9:16)...');
const spMasterOut = path.join(outSpDir, 'SalesmanPro_Commercial_Master_32s_v5.mp4');
const spAudio = path.resolve('docs/creative-studio/EXPORTS/salesmanpro/sp_master_audio_v41_stereo.m4a');

const spFilter = [
  // Scene 1: 0-4s (120f)
  `[0:v]scale=1080:1920,zoompan=z='min(zoom+0.001,1.06)':d=120:s=1080x1920:fps=30[v0]`,
  // Scene 2: 4-11s (210f)
  `[1:v]scale=1080:1920,zoompan=z='min(zoom+0.0006,1.04)':d=210:s=1080x1920:fps=30[v1]`,
  // Scene 3: 11-18s (210f)
  `[2:v]scale=1080:1920,zoompan=z='min(zoom+0.0006,1.04)':d=210:s=1080x1920:fps=30[v2]`,
  // Scene 4: 18-25s (210f)
  `[3:v]scale=1080:1920,zoompan=z='min(zoom+0.0006,1.04)':d=210:s=1080x1920:fps=30[v3]`,
  // Scene 5: 25-32s (210f)
  `[4:v]scale=1080:1920,zoompan=z='min(zoom+0.0005,1.03)':d=210:s=1080x1920:fps=30[v4]`,
  `[v0][v1][v2][v3][v4]concat=n=5:v=1:a=0[v_sp_master]`
].join(';');

const spMasterCmd = [
  '-y',
  '-loop', '1', '-t', '4', '-i', path.join(scenesDir, 'sp_s1_countdown.png'),
  '-loop', '1', '-t', '7', '-i', path.join(scenesDir, 'sp_s2_pos_scan.png'),
  '-loop', '1', '-t', '7', '-i', path.join(scenesDir, 'sp_s3_mpesa_stk.png'),
  '-loop', '1', '-t', '7', '-i', path.join(scenesDir, 'sp_s4_analytics.png'),
  '-loop', '1', '-t', '7', '-i', path.join(scenesDir, 'sp_s5_outro_cta.png'),
  '-ss', '0', '-t', '32.0', '-i', spAudio,
  '-filter_complex', spFilter,
  '-map', '[v_sp_master]',
  '-map', '5:a',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-b:v', '8M', '-maxrate', '12M', '-bufsize', '16M',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
  '-movflags', '+faststart',
  spMasterOut
];
cp.spawnSync(ffmpeg, spMasterCmd);
console.log('✓ Completed:', spMasterOut, `(${fs.statSync(spMasterOut).size} bytes)`);

// ------------------------------------------------------------------
// 2. SalesmanPro Social Cutdown (15.0s, 9:16 Vertical)
// Focuses on Speed Challenge + POS Scan + Outro CTA
// ------------------------------------------------------------------
console.log('\n[2/6] Rendering SalesmanPro Social Cutdown (v5.0, 15s, 9:16)...');
const spCutOut = path.join(outSpDir, 'SalesmanPro_Social_Cutdown_15s_v5.mp4');
const spCutAudio = path.resolve('docs/creative-studio/EXPORTS/salesmanpro/sp_cut_audio_v41_stereo.m4a');

const spCutFilter = [
  // Scene 1: 0-3.5s (105f)
  `[0:v]scale=1080:1920,zoompan=z='min(zoom+0.0012,1.06)':d=105:s=1080x1920:fps=30[cv0]`,
  // Scene 2: 3.5-9.5s (180f)
  `[1:v]scale=1080:1920,zoompan=z='min(zoom+0.0007,1.04)':d=180:s=1080x1920:fps=30[cv1]`,
  // Scene 3: 9.5-15.0s (165f)
  `[2:v]scale=1080:1920,zoompan=z='min(zoom+0.0006,1.04)':d=165:s=1080x1920:fps=30[cv2]`,
  `[cv0][cv1][cv2]concat=n=3:v=1:a=0[v_sp_cut]`
].join(';');

const spCutCmd = [
  '-y',
  '-loop', '1', '-t', '3.5', '-i', path.join(scenesDir, 'sp_s1_countdown.png'),
  '-loop', '1', '-t', '6.0', '-i', path.join(scenesDir, 'sp_s2_pos_scan.png'),
  '-loop', '1', '-t', '5.5', '-i', path.join(scenesDir, 'sp_s5_outro_cta.png'),
  '-ss', '0', '-t', '15.0', '-i', spCutAudio,
  '-filter_complex', spCutFilter,
  '-map', '[v_sp_cut]',
  '-map', '3:a',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-b:v', '8M', '-maxrate', '12M', '-bufsize', '16M',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
  '-movflags', '+faststart',
  spCutOut
];
cp.spawnSync(ffmpeg, spCutCmd);
console.log('✓ Completed:', spCutOut, `(${fs.statSync(spCutOut).size} bytes)`);

// ------------------------------------------------------------------
// 3. SalesmanPro Recomposed Landscape Master (32.0s, 16:9 Landscape)
// Dedicated Split-Screen Layout: Tablet POS Left, Live Metrics Right
// ------------------------------------------------------------------
console.log('\n[3/6] Rendering SalesmanPro Recomposed Landscape Master (v5.0, 32s, 16:9)...');
const spLandOut = path.join(outSpDir, 'SalesmanPro_Landscape_16x9_v5.mp4');

const spLandFilter = [
  // Background Canvas: Deep Slate Navy
  `color=c=0x030712:s=1920x1080:d=32:r=30[bg]`,
  // Left: Framed Tablet POS Screen (scaled to 720x1000)
  `[0:v]scale=720:960:force_original_aspect_ratio=decrease,pad=740:980:(740-iw)/2:(980-ih)/2:color=0x1e293b[tablet]`,
  `[bg][tablet]overlay=80:50[split_base]`,
  // Right Column: Typography & Metrics
  `[split_base]drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='SALESMANPRO CLOUD ERP':fontcolor=0x38bdf8:fontsize=32:x=900:y=180,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='The 3-Second Speed Test':fontcolor=white:fontsize=56:x=900:y=240,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arial.ttf':text='All-in-One StorePOS, Inventory Ledger & M-Pesa Integration':fontcolor=0x94a3b8:fontsize=26:x=900:y=320,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Offline-First Checkout Engine':fontcolor=white:fontsize=30:x=900:y=420,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Instant Safaricom Daraja M-Pesa STK':fontcolor=white:fontsize=30:x=900:y=480,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Automated Stock & Daily Profit Sync':fontcolor=white:fontsize=30:x=900:y=540,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Free 14-Day Full Access Trial':fontcolor=0x38bdf8:fontsize=30:x=900:y=600,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='CHECKOUT VELOCITY\\: 00\\:02.84':fontcolor=0x10b981:fontsize=34:box=1:boxcolor=black@0.7:boxborderw=16:x=900:y=720,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='VISIT\\: salesmanpro.store':fontcolor=0x38bdf8:fontsize=40:x=900:y=860[v_land_txt]`,
  `[v_land_txt]zoompan=z='min(zoom+0.0003,1.03)':d=960:s=1920x1080:fps=30[v_sp_land]`
].join(';');

const spLandCmd = [
  '-y',
  '-loop', '1', '-t', '32.0', '-i', path.join(scenesDir, 'sp_s2_pos_scan.png'),
  '-ss', '0', '-t', '32.0', '-i', spAudio,
  '-filter_complex', spLandFilter,
  '-map', '[v_sp_land]',
  '-map', '1:a',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-b:v', '10M', '-maxrate', '14M', '-bufsize', '20M',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
  '-movflags', '+faststart',
  spLandOut
];
cp.spawnSync(ffmpeg, spLandCmd);
console.log('✓ Completed:', spLandOut, `(${fs.statSync(spLandOut).size} bytes)`);

// ------------------------------------------------------------------
// 4. Ghuba Master Commercial (30.0s, 9:16 Vertical)
// Direction GH-ALT 1: The Hustler's Journey
// ------------------------------------------------------------------
console.log('\n[4/6] Rendering Ghuba Master Commercial (v5.0, 30s, 9:16)...');
const ghMasterOut = path.join(outGhDir, 'Ghuba_Commercial_Master_30s_v5.mp4');
const ghAudio = path.resolve('docs/creative-studio/EXPORTS/ghuba/gh_master_audio_v41_stereo.m4a');

const ghFilter = [
  // Scene 1: 0-4s (120f)
  `[0:v]scale=1080:1920,zoompan=z='min(zoom+0.0012,1.08)':d=120:s=1080x1920:fps=30[gv0]`,
  // Scene 2: 4-11s (210f)
  `[1:v]scale=1080:1920,zoompan=z='min(zoom+0.0007,1.05)':d=210:s=1080x1920:fps=30[gv1]`,
  // Scene 3: 11-19s (240f)
  `[2:v]scale=1080:1920,zoompan=z='min(zoom+0.0006,1.04)':d=240:s=1080x1920:fps=30[gv2]`,
  // Scene 4: 19-24s (150f)
  `[3:v]scale=1080:1920,zoompan=z='min(zoom+0.0008,1.05)':d=150:s=1080x1920:fps=30[gv3]`,
  // Scene 5: 24-30s (180f)
  `[4:v]scale=1080:1920,zoompan=z='min(zoom+0.0005,1.03)':d=180:s=1080x1920:fps=30[gv4]`,
  `[gv0][gv1][gv2][gv3][gv4]concat=n=5:v=1:a=0[v_gh_master]`
].join(';');

const ghMasterCmd = [
  '-y',
  '-loop', '1', '-t', '4', '-i', path.join(scenesDir, 'gh_s1_maker_snap.png'),
  '-loop', '1', '-t', '7', '-i', path.join(scenesDir, 'gh_s2_quick_list.png'),
  '-loop', '1', '-t', '8', '-i', path.join(scenesDir, 'gh_s3_whatsapp_chat.png'),
  '-loop', '1', '-t', '5', '-i', path.join(scenesDir, 'gh_s4_delivery.png'),
  '-loop', '1', '-t', '6', '-i', path.join(scenesDir, 'gh_s5_outro_cta.png'),
  '-ss', '0', '-t', '30.0', '-i', ghAudio,
  '-filter_complex', ghFilter,
  '-map', '[v_gh_master]',
  '-map', '5:a',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-b:v', '8M', '-maxrate', '12M', '-bufsize', '16M',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
  '-movflags', '+faststart',
  ghMasterOut
];
cp.spawnSync(ffmpeg, ghMasterCmd);
console.log('✓ Completed:', ghMasterOut, `(${fs.statSync(ghMasterOut).size} bytes)`);

// ------------------------------------------------------------------
// 5. Ghuba Social Cutdown (15.0s, 9:16 Vertical)
// Focuses on Maker Snap + 60s List + WhatsApp Chat + Outro
// ------------------------------------------------------------------
console.log('\n[5/6] Rendering Ghuba Social Cutdown (v5.0, 15s, 9:16)...');
const ghCutOut = path.join(outGhDir, 'Ghuba_Social_Cutdown_15s_v5.mp4');
const ghCutAudio = path.resolve('docs/creative-studio/EXPORTS/ghuba/gh_cut_audio_v41_stereo.m4a');

const ghCutFilter = [
  // Scene 1: 0-3.5s (105f)
  `[0:v]scale=1080:1920,zoompan=z='min(zoom+0.0012,1.08)':d=105:s=1080x1920:fps=30[gcv0]`,
  // Scene 2: 3.5-9.5s (180f)
  `[1:v]scale=1080:1920,zoompan=z='min(zoom+0.0006,1.04)':d=180:s=1080x1920:fps=30[gcv1]`,
  // Scene 3: 9.5-15.0s (165f)
  `[2:v]scale=1080:1920,zoompan=z='min(zoom+0.0005,1.03)':d=165:s=1080x1920:fps=30[gcv2]`,
  `[gcv0][gcv1][gcv2]concat=n=3:v=1:a=0[v_gh_cut]`
].join(';');

const ghCutCmd = [
  '-y',
  '-loop', '1', '-t', '3.5', '-i', path.join(scenesDir, 'gh_s1_maker_snap.png'),
  '-loop', '1', '-t', '6.0', '-i', path.join(scenesDir, 'gh_s3_whatsapp_chat.png'),
  '-loop', '1', '-t', '5.5', '-i', path.join(scenesDir, 'gh_s5_outro_cta.png'),
  '-ss', '0', '-t', '15.0', '-i', ghCutAudio,
  '-filter_complex', ghCutFilter,
  '-map', '[v_gh_cut]',
  '-map', '3:a',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-b:v', '8M', '-maxrate', '12M', '-bufsize', '16M',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
  '-movflags', '+faststart',
  ghCutOut
];
cp.spawnSync(ffmpeg, ghCutCmd);
console.log('✓ Completed:', ghCutOut, `(${fs.statSync(ghCutOut).size} bytes)`);

// ------------------------------------------------------------------
// 6. Ghuba Recomposed Landscape Master (30.0s, 16:9 Landscape)
// Dedicated Split-Screen Layout: WhatsApp Phone Left, Benefits Right
// ------------------------------------------------------------------
console.log('\n[6/6] Rendering Ghuba Recomposed Landscape Master (v5.0, 30s, 16:9)...');
const ghLandOut = path.join(outGhDir, 'Ghuba_Landscape_16x9_v5.mp4');

const ghLandFilter = [
  // Background Canvas: Deep Forest Emerald
  `color=c=0x01140e:s=1920x1080:d=30:r=30[bg]`,
  // Left: Framed Mobile WhatsApp Chat Screen (scaled to 720x960)
  `[0:v]scale=720:960:force_original_aspect_ratio=decrease,pad=740:980:(740-iw)/2:(980-ih)/2:color=0x064e3b[phone]`,
  `[bg][phone]overlay=80:50[split_base]`,
  // Right Column: Typography & Benefits
  `[split_base]drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='GHUBA AFRICAN MARKETPLACE':fontcolor=0xfbbf24:fontsize=32:x=900:y=180,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='The Hustler\\'s Journey':fontcolor=white:fontsize=56:x=900:y=240,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arial.ttf':text='Direct Buyer-Seller Commerce with Zero Platform Fees':fontcolor=0xa7f3d0:fontsize=26:x=900:y=320,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Snap & List in Under 60 Seconds':fontcolor=white:fontsize=30:x=900:y=420,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Direct 1-Tap WhatsApp Inquiries':fontcolor=white:fontsize=30:x=900:y=480,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* No Hidden Escrows or Commissions':fontcolor=white:fontsize=30:x=900:y=540,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='* Keep 100% of Your Hard-Earned Profit':fontcolor=0x10b981:fontsize=30:x=900:y=600,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='LISTING STATUS\\: PUBLISHED IN 48s':fontcolor=0xfbbf24:fontsize=34:box=1:boxcolor=black@0.7:boxborderw=16:x=900:y=720,` +
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='VISIT\\: ghuba.shop':fontcolor=0xfbbf24:fontsize=40:x=900:y=860[v_land_txt]`,
  `[v_land_txt]zoompan=z='min(zoom+0.0003,1.03)':d=900:s=1920x1080:fps=30[v_gh_land]`
].join(';');

const ghLandCmd = [
  '-y',
  '-loop', '1', '-t', '30.0', '-i', path.join(scenesDir, 'gh_s3_whatsapp_chat.png'),
  '-ss', '0', '-t', '30.0', '-i', ghAudio,
  '-filter_complex', ghLandFilter,
  '-map', '[v_gh_land]',
  '-map', '1:a',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-b:v', '10M', '-maxrate', '14M', '-bufsize', '20M',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
  '-movflags', '+faststart',
  ghLandOut
];
cp.spawnSync(ffmpeg, ghLandCmd);
console.log('✓ Completed:', ghLandOut, `(${fs.statSync(ghLandOut).size} bytes)`);

console.log('\n======================================================');
console.log('   ALL 6 PHASE 5 COMMERCIAL ASSETS RENDERED!          ');
console.log('======================================================');
