const cp = require('child_process');
const fs = require('fs');
const path = require('path');

const outDir = 'docs/creative-studio/EXPORTS/poc';
fs.mkdirSync(outDir, { recursive: true });

console.log('--- RENDERING SALESMANPRO 6.5s PROOF-OF-CONCEPT ---');
// SalesmanPro PoC:
// 0.0s - 2.8s: Retail Chaos Hook (Fast push-in, urgent text badge, ticking tension)
// 2.8s - 6.5s: 3D Tablet Frame with StorePOS Screen (Active cart and checkout highlight, smooth floating parallax)
// Audio: Master stereo track with aligned scanner beep and payment chime

const spCmd = [
  '-y',
  // Input 0: Retail UI screenshot (duka-yangu-pos-cart-active.png)
  '-loop', '1', '-t', '7', '-i', 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\04-Screenshots\\duka-yangu-pos-cart-active.png',
  // Input 1: Retail Hook card (sp_scene1_hook.png)
  '-loop', '1', '-t', '3', '-i', 'docs/creative-studio/ASSETS/poc_components/sp_scene1_hook.png',
  // Input 2: Master Audio
  '-ss', '0', '-t', '6.5', '-i', 'docs/creative-studio/EXPORTS/salesmanpro/sp_master_audio_v41_stereo.m4a',
  '-filter_complex', `
    [1:v]scale=1080:1920,zoompan=z='min(zoom+0.001,1.06)':d=90:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[hook];
    [0:v]scale=920:1380:force_original_aspect_ratio=decrease,pad=960:1440:(960-iw)/2:(1440-ih)/2:color=#0f172a[pos_screen];
    color=c=#030712:s=1080x1920:d=4:r=30[bg];
    [bg][pos_screen]overlay=60:240[tablet_view];
    [tablet_view]drawtext=text='SalesmanPro StorePOS':fontcolor=#38bdf8:fontsize=36:x=(w-text_w)/2:y=120:box=1:boxcolor=black@0.6:boxborderw=10,
                 drawtext=text='Live Store Demonstration':fontcolor=white:fontsize=48:x=(w-text_w)/2:y=170:box=1:boxcolor=black@0.6:boxborderw=12[pos_labeled];
    [pos_labeled]zoompan=z='min(zoom+0.0006,1.05)':d=120:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[pos_motion];
    [hook][pos_motion]concat=n=2:v=1:a=0[v_poc]
  `,
  '-map', '[v_poc]',
  '-map', '2:a',
  '-c:v', 'libx264', '-preset', 'fast', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-b:v', '8M', '-maxrate', '12M', '-bufsize', '16M',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
  path.join(outDir, 'SalesmanPro_PoC_6s.mp4')
];

console.log('Spawning SP PoC render...');
const resSp = cp.spawnSync('ffmpeg', spCmd, { encoding: 'utf8' });
if (resSp.status !== 0) {
  console.error('SP PoC render error:', resSp.stderr);
} else {
  console.log('✓ Successfully rendered SalesmanPro PoC!');
}

console.log('--- RENDERING GHUBA 6.5s PROOF-OF-CONCEPT ---');
// Ghuba PoC:
// 0.0s - 2.8s: Product Camera Hook (Autofocus viewfinder, flash effect, vibrant amber/emerald)
// 2.8s - 6.5s: WhatsApp Direct Contact Interface (Floating phone mockup, instant chat bubble)
// Audio: Master stereo track with shutter click and message chime

const ghCmd = [
  '-y',
  // Input 0: Ghuba Hook (gh_scene1_hook.png)
  '-loop', '1', '-t', '3', '-i', 'docs/creative-studio/ASSETS/poc_components/gh_scene1_hook.png',
  // Input 1: Ghuba WhatsApp Chat (gh_scene2_chat.png)
  '-loop', '1', '-t', '4', '-i', 'docs/creative-studio/ASSETS/poc_components/gh_scene2_chat.png',
  // Input 2: Master Audio
  '-ss', '0', '-t', '6.5', '-i', 'docs/creative-studio/EXPORTS/ghuba/gh_master_audio_v41_stereo.m4a',
  '-filter_complex', `
    [0:v]scale=1080:1920,zoompan=z='min(zoom+0.0012,1.08)':d=90:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[gh_hook];
    [1:v]scale=1080:1920,zoompan=z='min(zoom+0.0006,1.04)':d=120:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[gh_chat];
    [gh_hook][gh_chat]concat=n=2:v=1:a=0[v_gh_poc]
  `,
  '-map', '[v_gh_poc]',
  '-map', '2:a',
  '-c:v', 'libx264', '-preset', 'fast', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-b:v', '8M', '-maxrate', '12M', '-bufsize', '16M',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
  path.join(outDir, 'Ghuba_PoC_6s.mp4')
];

console.log('Spawning Ghuba PoC render...');
const resGh = cp.spawnSync('ffmpeg', ghCmd, { encoding: 'utf8' });
if (resGh.status !== 0) {
  console.error('Ghuba PoC render error:', resGh.stderr);
} else {
  console.log('✓ Successfully rendered Ghuba PoC!');
}

