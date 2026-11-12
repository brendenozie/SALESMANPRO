const fs = require('fs');
const cp = require('child_process');
const path = require('path');

const ffmpeg = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe';
const fontFile = 'C\\:/Windows/Fonts/arialbd.ttf';
const fontFileReg = 'C\\:/Windows/Fonts/arial.ttf';
const dir = path.resolve('docs/creative-studio/ASSETS/poc_components');
fs.mkdirSync(dir, { recursive: true });

// 1. Render SalesmanPro Scene 1 Hook (Retail Rush)
const spHookOut = path.join(dir, 'sp_scene1_hook.png');
const spHookFilter = [
  `drawtext=fontfile='${fontFile}':text='PEAK HOUR BOTTLENECK':fontsize=32:fontcolor=0xef4444:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=340`,
  `drawtext=fontfile='${fontFile}':text='Long Queues. Lost Sales.':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=480`,
  `drawtext=fontfile='${fontFileReg}':text='When checkout slows down, customers walk out.':fontsize=32:fontcolor=0x94a3b8:x=(w-text_w)/2:y=580`,
  `drawtext=fontfile='${fontFile}':text='MANUAL PAPER LEDGER':fontsize=36:fontcolor=0xf59e0b:box=1:boxcolor=0x1e293b@0.85:boxborderw=20:x=(w-text_w)/2:y=900`,
  `drawtext=fontfile='${fontFileReg}':text='Slow handwritten receipts  |  Unrecorded cash':fontsize=28:fontcolor=0xcbd5e1:x=(w-text_w)/2:y=980`,
  `drawtext=fontfile='${fontFile}':text='AVERAGE WAIT TIME\\: ~12 MINUTES':fontsize=38:fontcolor=0xef4444:box=1:boxcolor=black@0.8:boxborderw=20:x=(w-text_w)/2:y=1120`
].join(',');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x0b132b:s=1080x1920:d=1 -vf "${spHookFilter}" -vframes 1 "${spHookOut}"`);
console.log('✓ Generated SP Hook:', spHookOut);

// 2. Render SalesmanPro Scene 2 Tablet Mockup with duka-yangu POS
const spPosOut = path.join(dir, 'sp_scene2_pos.png');
const posScreen = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\04-Screenshots\\duka-yangu-pos-cart-active.png';
const spPosFilter = [
  `[1:v]scale=1000:1300:force_original_aspect_ratio=decrease,pad=1040:1340:(1040-iw)/2:(1340-ih)/2:color=0x1e293b[screen]`,
  `[0:v][screen]overlay=20:380[composed]`,
  `[composed]drawtext=fontfile='${fontFile}':text='STOREPOS CLOUD ENGINE':fontsize=32:fontcolor=0x38bdf8:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=160,` +
  `drawtext=fontfile='${fontFile}':text='Lightning-Fast Checkout':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=240,` +
  `drawtext=fontfile='${fontFileReg}':text='Instant Barcode Scan  |  M-Pesa STK Push':fontsize=30:fontcolor=0x94a3b8:x=(w-text_w)/2:y=320,` +
  `drawtext=fontfile='${fontFile}':text='TRANSACTION SPEED\\: 3 SECONDS':fontsize=36:fontcolor=0x10b981:box=1:boxcolor=black@0.85:boxborderw=20:x=(w-text_w)/2:y=1760`
].join(';');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x020617:s=1080x1920:d=1 -i "${posScreen}" -filter_complex "${spPosFilter}" -vframes 1 "${spPosOut}"`);
console.log('✓ Generated SP POS Demonstration:', spPosOut);

// 3. Render Ghuba Scene 1 Hook (Photo Studio Autofocus)
const ghHookOut = path.join(dir, 'gh_scene1_hook.png');
const ghHookFilter = [
  `drawtext=fontfile='${fontFile}':text='THE 60-SECOND HUSTLE':fontsize=32:fontcolor=0xfbbf24:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=340`,
  `drawtext=fontfile='${fontFile}':text='Got Something to Sell?':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=480`,
  `drawtext=fontfile='${fontFileReg}':text='Snap a photo. Set your price. Reach the city.':fontsize=32:fontcolor=0xa7f3d0:x=(w-text_w)/2:y=580`,
  `drawtext=fontfile='${fontFile}':text='[ CAMERA AUTOFOCUS LOCKED ]':fontsize=36:fontcolor=0xfbbf24:box=1:boxcolor=0x064e3b@0.85:boxborderw=20:x=(w-text_w)/2:y=900`,
  `drawtext=fontfile='${fontFileReg}':text='Air Runner Sneakers (Size 42)  |  KSh 4,500':fontsize=28:fontcolor=0xcbd5e1:x=(w-text_w)/2:y=980`,
  `drawtext=fontfile='${fontFile}':text='PUBLISH FREE IN 60 SECONDS':fontsize=38:fontcolor=0x10b981:box=1:boxcolor=black@0.8:boxborderw=20:x=(w-text_w)/2:y=1120`
].join(',');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x064e3b:s=1080x1920:d=1 -vf "${ghHookFilter}" -vframes 1 "${ghHookOut}"`);
console.log('✓ Generated Ghuba Hook:', ghHookOut);

// 4. Render Ghuba Scene 2 Direct WhatsApp Chat UI
const ghChatOut = path.join(dir, 'gh_scene2_chat.png');
const ghChatFilter = [
  `drawtext=fontfile='${fontFile}':text='DIRECT WHATSAPP COMMERCE':fontsize=32:fontcolor=0x34d399:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=160`,
  `drawtext=fontfile='${fontFile}':text='Zero Middlemen. Direct Deals.':fontsize=60:fontcolor=white:x=(w-text_w)/2:y=240`,
  `drawtext=fontfile='${fontFileReg}':text='Buyers tap directly into your WhatsApp to order.':fontsize=30:fontcolor=0xa7f3d0:x=(w-text_w)/2:y=320`,
  `drawtext=fontfile='${fontFile}':text='NAIROBI KICKS  (Verified Seller)':fontsize=32:fontcolor=0xfbbf24:box=1:boxcolor=0x064e3b@0.9:boxborderw=16:x=(w-text_w)/2:y=600`,
  `drawtext=fontfile='${fontFileReg}':text='Buyer\\: Hi! Are these sneakers available for delivery today?':fontsize=28:fontcolor=white:box=1:boxcolor=0x005c4b@0.95:boxborderw=20:x=(w-text_w)/2:y=760`,
  `drawtext=fontfile='${fontFileReg}':text='Seller\\: Yes! Rider ready for Westlands dispatch now.':fontsize=28:fontcolor=white:box=1:boxcolor=0x202c33@0.95:boxborderw=20:x=(w-text_w)/2:y=920`,
  `drawtext=fontfile='${fontFile}':text='ZERO COMMISSION * FAST DISPATCH':fontsize=36:fontcolor=0x10b981:box=1:boxcolor=black@0.85:boxborderw=20:x=(w-text_w)/2:y=1140`
].join(',');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x01140e:s=1080x1920:d=1 -vf "${ghChatFilter}" -vframes 1 "${ghChatOut}"`);
console.log('✓ Generated Ghuba Chat:', ghChatOut);

