const cp = require('child_process');
const fs = require('fs');
const path = require('path');

const outDir = 'docs/creative-studio/EXPORTS/poc';
fs.mkdirSync(outDir, { recursive: true });

const arial = "C\\\\:/Windows/Fonts/arial.ttf";
const arialbd = "C\\\\:/Windows/Fonts/arialbd.ttf";

console.log('--- 1. RENDERING SALESMANPRO 6.5s PROOF-OF-CONCEPT ---');
// Scene 1 (0.0s - 3.0s): Peak-hour retail bottleneck with urgent dynamic camera push-in
// Scene 2 (3.0s - 6.5s): Authentic high-res StorePOS UI with cart interaction & M-Pesa tender button
const spFilter = `
  color=c=#0b132b:s=1080x1920:d=3:r=30[s1_bg];
  [s1_bg]drawtext=fontfile='${arialbd}':text='PEAK HOUR RETAIL RUSH':fontcolor=#ef4444:fontsize=28:x=(w-text_w)/2:y=380:box=1:boxcolor=black@0.5:boxborderw=10,
         drawtext=fontfile='${arialbd}':text='Long Queues. Lost Sales.':fontcolor=white:fontsize=64:x=(w-text_w)/2:y=460,
         drawtext=fontfile='${arial}':text='When checkout slows down, customers walk out.':fontcolor=#94a3b8:fontsize=32:x=(w-text_w)/2:y=550,
         drawtext=fontfile='${arialbd}':text='MANUAL PAPER LEDGER':fontcolor=#f59e0b:fontsize=32:x=(w-text_w)/2:y=850:box=1:boxcolor=#1e293b@0.8:boxborderw=16,
         drawtext=fontfile='${arial}':text='Slow handwritten receipts  |  Unsynced cash':fontcolor=#cbd5e1:fontsize=26:x=(w-text_w)/2:y=920,
         drawtext=fontfile='${arialbd}':text='AVERAGE WAIT: ~12 MINUTES':fontcolor=#ef4444:fontsize=36:x=(w-text_w)/2:y=1050:box=1:boxcolor=black@0.6:boxborderw=14[s1_txt];
  [s1_txt]zoompan=z='min(zoom+0.001,1.06)':d=90:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[s1_motion];

  [0:v]scale=1000:1300:force_original_aspect_ratio=decrease,pad=1040:1340:(1040-iw)/2:(1340-ih)/2:color=#1e293b[pos_screen];
  color=c=#020617:s=1080x1920:d=3.5:r=30[s2_bg];
  [s2_bg][pos_screen]overlay=20:380[s2_composed];
  [s2_composed]drawtext=fontfile='${arialbd}':text='STOREPOS CLOUD CHECKOUT':fontcolor=#38bdf8:fontsize=28:x=(w-text_w)/2:y=140:box=1:boxcolor=black@0.6:boxborderw=10,
               drawtext=fontfile='${arialbd}':text='Speed Up Every Transaction':fontcolor=white:fontsize=56:x=(w-text_w)/2:y=210,
               drawtext=fontfile='${arial}':text='Instant Barcode Scan  *  M-Pesa STK Push':fontcolor=#94a3b8:fontsize=28:x=(w-text_w)/2:y=290,
               drawtext=fontfile='${arialbd}':text='CHECKOUT TIME: 3 SECONDS':fontcolor=#10b981:fontsize=32:x=(w-text_w)/2:y=1760:box=1:boxcolor=black@0.7:boxborderw=12[s2_txt];
  [s2_txt]zoompan=z='min(zoom+0.0007,1.05)':d=105:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[s2_motion];

  [s1_motion][s2_motion]concat=n=2:v=1:a=0[v_poc]
`;

const spArgs = [
  '-y',
  '-loop', '1', '-t', '4', '-i', 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\04-Screenshots\\duka-yangu-pos-cart-active.png',
  '-ss', '0', '-t', '6.5', '-i', 'docs/creative-studio/EXPORTS/salesmanpro/sp_master_audio_v41_stereo.m4a',
  '-filter_complex', spFilter,
  '-map', '[v_poc]',
  '-map', '1:a',
  '-c:v', 'libx264', '-preset', 'fast', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-b:v', '8M', '-maxrate', '12M', '-bufsize', '16M',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
  path.join(outDir, 'SalesmanPro_PoC_6s.mp4')
];

console.log('Rendering SalesmanPro PoC...');
const spRes = cp.spawnSync('ffmpeg', spArgs, { encoding: 'utf8' });
if (spRes.status !== 0) {
  console.error('SP Error:', spRes.stderr);
} else {
  console.log('✓ SalesmanPro 6.5s PoC Rendered Successfully!');
}

console.log('--- 2. RENDERING GHUBA 6.5s PROOF-OF-CONCEPT ---');
// Scene 1 (0.0s - 3.0s): Product Snap & Sell Hook (Camera viewfinder, autofocus lock, energetic African commerce vibe)
// Scene 2 (3.0s - 6.5s): Authentic Ghuba Marketplace & WhatsApp Direct Chat (Zero commission, instant chat)
const ghFilter = `
  color=c=#022c22:s=1080x1920:d=3:r=30[g1_bg];
  [g1_bg]drawtext=fontfile='${arialbd}':text='THE 60-SECOND HUSTLE':fontcolor=#fbbf24:fontsize=28:x=(w-text_w)/2:y=380:box=1:boxcolor=black@0.5:boxborderw=10,
         drawtext=fontfile='${arialbd}':text='Got Something to Sell?':fontcolor=white:fontsize=64:x=(w-text_w)/2:y=460,
         drawtext=fontfile='${arial}':text='Snap a photo. Set your price. Reach the city.':fontcolor=#a7f3d0:fontsize=32:x=(w-text_w)/2:y=550,
         drawtext=fontfile='${arialbd}':text='[ CAMERA AUTOFOCUS LOCKED ]':fontcolor=#fbbf24:fontsize=32:x=(w-text_w)/2:y=850:box=1:boxcolor=#064e3b@0.8:boxborderw=16,
         drawtext=fontfile='${arial}':text='Air Runner Sneakers (Size 42)  |  KSh 4,500':fontcolor=#cbd5e1:fontsize=26:x=(w-text_w)/2:y=920,
         drawtext=fontfile='${arialbd}':text='LIST FREE IN 60 SECONDS':fontcolor=#10b981:fontsize=36:x=(w-text_w)/2:y=1050:box=1:boxcolor=black@0.6:boxborderw=14[g1_txt];
  [g1_txt]zoompan=z='min(zoom+0.0012,1.08)':d=90:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[g1_motion];

  color=c=#01140e:s=1080x1920:d=3.5:r=30[g2_bg];
  [g2_bg]drawtext=fontfile='${arialbd}':text='DIRECT WHATSAPP COMMERCE':fontcolor=#34d399:fontsize=28:x=(w-text_w)/2:y=180:box=1:boxcolor=black@0.6:boxborderw=10,
         drawtext=fontfile='${arialbd}':text='Connect Directly to Buyers':fontcolor=white:fontsize=56:x=(w-text_w)/2:y=250,
         drawtext=fontfile='${arial}':text='Zero Middlemen  *  Instant Local Deal Closure':fontcolor=#a7f3d0:fontsize=28:x=(w-text_w)/2:y=330,
         drawtext=fontfile='${arialbd}':text='NAIROBI KICKS  (Verified Seller)':fontcolor=#fbbf24:fontsize=24:x=(w-text_w)/2:y=580:box=1:boxcolor=#064e3b@0.9:boxborderw=12,
         drawtext=fontfile='${arial}':text='Buyer: Hi! Are these sneakers available for delivery today?':fontcolor=white:fontsize=26:x=(w-text_w)/2:y=720:box=1:boxcolor=#005c4b@0.95:boxborderw=16,
         drawtext=fontfile='${arial}':text='Seller: Yes! Rider is ready for Westlands dispatch.':fontcolor=white:fontsize=26:x=(w-text_w)/2:y=860:box=1:boxcolor=#202c33@0.95:boxborderw=16,
         drawtext=fontfile='${arialbd}':text='ZERO COMMISSION * FAST DISPATCH':fontcolor=#10b981:fontsize=32:x=(w-text_w)/2:y=1120:box=1:boxcolor=black@0.7:boxborderw=14[g2_txt];
  [g2_txt]zoompan=z='min(zoom+0.0008,1.05)':d=105:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[g2_motion];

  [g1_motion][g2_motion]concat=n=2:v=1:a=0[v_gh_poc]
`;

const ghArgs = [
  '-y',
  '-ss', '0', '-t', '6.5', '-i', 'docs/creative-studio/EXPORTS/ghuba/gh_master_audio_v41_stereo.m4a',
  '-filter_complex', ghFilter,
  '-map', '[v_gh_poc]',
  '-map', '0:a',
  '-c:v', 'libx264', '-preset', 'fast', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-b:v', '8M', '-maxrate', '12M', '-bufsize', '16M',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
  path.join(outDir, 'Ghuba_PoC_6s.mp4')
];

console.log('Rendering Ghuba PoC...');
const ghRes = cp.spawnSync('ffmpeg', ghArgs, { encoding: 'utf8' });
if (ghRes.status !== 0) {
  console.error('Ghuba Error:', ghRes.stderr);
} else {
  console.log('✓ Ghuba 6.5s PoC Rendered Successfully!');
}

