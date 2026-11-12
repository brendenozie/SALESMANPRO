const fs = require('fs');
const cp = require('child_process');
const path = require('path');

const ffmpeg = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe';
const fontBd = 'C\\:/Windows/Fonts/arialbd.ttf';
const fontReg = 'C\\:/Windows/Fonts/arial.ttf';
const dir = path.resolve('docs/creative-studio/ASSETS/phase5_scenes');
fs.mkdirSync(dir, { recursive: true });

console.log('--- GENERATING PHASE 5 HIGH-RESOLUTION SCENES ---');

// ==========================================
// SALESMANPRO: THE 3-SECOND SPEED TEST
// ==========================================

// SP Scene 1: The 3-Second Speed Challenge Hook (0-4s)
const sp1 = path.join(dir, 'sp_s1_countdown.png');
const sp1Filter = [
  `drawtext=fontfile='${fontBd}':text='CHECKOUT VELOCITY TEST':fontsize=32:fontcolor=0xef4444:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=340`,
  `drawtext=fontfile='${fontBd}':text='How Fast Can Your Store Sell?':fontsize=60:fontcolor=white:x=(w-text_w)/2:y=480`,
  `drawtext=fontfile='${fontReg}':text='Scan item  *  Update stock  *  Collect M-Pesa':fontsize=32:fontcolor=0x94a3b8:x=(w-text_w)/2:y=580`,
  `drawtext=fontfile='${fontBd}':text='00\\:03.00':fontsize=120:fontcolor=0x38bdf8:box=1:boxcolor=0x0b132b@0.9:boxborderw=28:x=(w-text_w)/2:y=880`,
  `drawtext=fontfile='${fontBd}':text='TARGET CHECKOUT SPEED':fontsize=32:fontcolor=0xfbbf24:x=(w-text_w)/2:y=1080`,
  `drawtext=fontfile='${fontReg}':text='Average legacy pen-and-paper queue\\: 12 minutes':fontsize=28:fontcolor=0xef4444:box=1:boxcolor=black@0.8:boxborderw=16:x=(w-text_w)/2:y=1220`
].join(',');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x030712:s=1080x1920:d=1 -vf "${sp1Filter}" -vframes 1 "${sp1}"`);
console.log('✓ Generated SP Scene 1:', sp1);

// SP Scene 2: Scan & Cart Acceleration (4-11s)
// Uses duka-yangu-pos-cart-active.png framed in iPad tablet style
const sp2 = path.join(dir, 'sp_s2_pos_scan.png');
const posScreen = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\04-Screenshots\\duka-yangu-pos-cart-active.png';
const sp2Filter = [
  `[1:v]scale=1000:1300:force_original_aspect_ratio=decrease,pad=1040:1340:(1040-iw)/2:(1340-ih)/2:color=0x1e293b[screen]`,
  `[0:v][screen]overlay=20:380[composed]`,
  `[composed]drawtext=fontfile='${fontBd}':text='STOREPOS CLOUD CHECKOUT':fontsize=32:fontcolor=0x38bdf8:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=160,` +
  `drawtext=fontfile='${fontBd}':text='Scan. Add to Cart. Done.':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=240,` +
  `drawtext=fontfile='${fontReg}':text='Instant Barcode Recognition & Automated Pricing':fontsize=30:fontcolor=0x94a3b8:x=(w-text_w)/2:y=320,` +
  `drawtext=fontfile='${fontBd}':text='SCAN VELOCITY\\: 0.4 SECONDS':fontsize=36:fontcolor=0x10b981:box=1:boxcolor=black@0.85:boxborderw=20:x=(w-text_w)/2:y=1760`
].join(';');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x0b132b:s=1080x1920:d=1 -i "${posScreen}" -filter_complex "${sp2Filter}" -vframes 1 "${sp2}"`);
console.log('✓ Generated SP Scene 2:', sp2);

// SP Scene 3: Instant M-Pesa STK Push (11-18s)
// Uses duka-yangu-pos-payment-modal.png
const sp3 = path.join(dir, 'sp_s3_mpesa_stk.png');
const payModal = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\04-Screenshots\\duka-yangu-pos-payment-modal.png';
const sp3Filter = [
  `[1:v]scale=1000:1300:force_original_aspect_ratio=decrease,pad=1040:1340:(1040-iw)/2:(1340-ih)/2:color=0x047857[modal]`,
  `[0:v][modal]overlay=20:380[composed]`,
  `[composed]drawtext=fontfile='${fontBd}':text='1-TAP M-PESA STK INTEGRATION':fontsize=32:fontcolor=0x34d399:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=160,` +
  `drawtext=fontfile='${fontBd}':text='Instant STK Push Prompt':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=240,` +
  `drawtext=fontfile='${fontReg}':text='Customer enters PIN on their phone * Zero manual typing':fontsize=30:fontcolor=0xa7f3d0:x=(w-text_w)/2:y=320,` +
  `drawtext=fontfile='${fontBd}':text='PAYMENT CONFIRMED AT 00\\:02.84!':fontsize=36:fontcolor=0x34d399:box=1:boxcolor=black@0.85:boxborderw=20:x=(w-text_w)/2:y=1760`
].join(';');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x064e3b:s=1080x1920:d=1 -i "${payModal}" -filter_complex "${sp3Filter}" -vframes 1 "${sp3}"`);
console.log('✓ Generated SP Scene 3:', sp3);

// SP Scene 4: Real-Time Inventory & Profit Sync (18-25s)
// Uses 06-analytics.png
const sp4 = path.join(dir, 'sp_s4_analytics.png');
const analyticsScreen = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\04-Screenshots\\06-analytics.png';
const sp4Filter = [
  `[1:v]scale=1000:1300:force_original_aspect_ratio=decrease,pad=1040:1340:(1040-iw)/2:(1340-ih)/2:color=0x1e293b[analytics]`,
  `[0:v][analytics]overlay=20:380[composed]`,
  `[composed]drawtext=fontfile='${fontBd}':text='AUTOMATED BUSINESS LEDGER':fontsize=32:fontcolor=0x38bdf8:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=160,` +
  `drawtext=fontfile='${fontBd}':text='Live Stock & Daily Profit Sync':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=240,` +
  `drawtext=fontfile='${fontReg}':text='Inventory decrements instantly across all branches':fontsize=30:fontcolor=0x94a3b8:x=(w-text_w)/2:y=320,` +
  `drawtext=fontfile='${fontBd}':text='GROSS MARGIN TRACKING\\: LIVE':fontsize=36:fontcolor=0x38bdf8:box=1:boxcolor=black@0.85:boxborderw=20:x=(w-text_w)/2:y=1760`
].join(';');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x020617:s=1080x1920:d=1 -i "${analyticsScreen}" -filter_complex "${sp4Filter}" -vframes 1 "${sp4}"`);
console.log('✓ Generated SP Scene 4:', sp4);

// SP Scene 5: Outro Brand Reveal & CTA (25-32s)
const sp5 = path.join(dir, 'sp_s5_outro_cta.png');
const sp5Filter = [
  `drawtext=fontfile='${fontBd}':text='SALESMANPRO CLOUD ERP':fontsize=36:fontcolor=0x38bdf8:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=500`,
  `drawtext=fontfile='${fontBd}':text='The Speed Your Store Deserves':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=620`,
  `drawtext=fontfile='${fontReg}':text='StorePOS * Offline-Ready * M-Pesa STK * Daily Reports':fontsize=32:fontcolor=0x94a3b8:x=(w-text_w)/2:y=720`,
  `drawtext=fontfile='${fontBd}':text='VISIT\\: salesmanpro.store':fontsize=56:fontcolor=0x38bdf8:box=1:boxcolor=0x0b132b@0.9:boxborderw=24:x=(w-text_w)/2:y=980`,
  `drawtext=fontfile='${fontBd}':text='START FREE 14-DAY TRIAL':fontsize=38:fontcolor=0x10b981:box=1:boxcolor=black@0.8:boxborderw=20:x=(w-text_w)/2:y=1120`,
  `drawtext=fontfile='${fontReg}':text='No Credit Card Required * Instant Setup':fontsize=28:fontcolor=0xcbd5e1:x=(w-text_w)/2:y=1220`
].join(',');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x030712:s=1080x1920:d=1 -vf "${sp5Filter}" -vframes 1 "${sp5}"`);
console.log('✓ Generated SP Scene 5:', sp5);

// ==========================================
// GHUBA: THE HUSTLER'S JOURNEY
// ==========================================

// Ghuba Scene 1: The Maker's Passion & Product Snap (0-4s)
const gh1 = path.join(dir, 'gh_s1_maker_snap.png');
const gh1Filter = [
  `drawtext=fontfile='${fontBd}':text='AFRICAN COMMERCE & CRAFT':fontsize=32:fontcolor=0xfbbf24:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=340`,
  `drawtext=fontfile='${fontBd}':text='You Build Great Products.':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=480`,
  `drawtext=fontfile='${fontReg}':text='Sell to your entire city without unfair platform fees.':fontsize=32:fontcolor=0xa7f3d0:x=(w-text_w)/2:y=580`,
  `drawtext=fontfile='${fontBd}':text='[ CAMERA AUTOFOCUS LOCKED ]':fontsize=36:fontcolor=0xfbbf24:box=1:boxcolor=0x064e3b@0.85:boxborderw=20:x=(w-text_w)/2:y=900`,
  `drawtext=fontfile='${fontReg}':text='Air Runner Sneakers (Size 42)  |  KSh 4,500':fontsize=28:fontcolor=0xcbd5e1:x=(w-text_w)/2:y=980`,
  `drawtext=fontfile='${fontBd}':text='SNAP PHOTO ON WORKBENCH':fontsize=38:fontcolor=0x10b981:box=1:boxcolor=black@0.8:boxborderw=20:x=(w-text_w)/2:y=1120`
].join(',');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x064e3b:s=1080x1920:d=1 -vf "${gh1Filter}" -vframes 1 "${gh1}"`);
console.log('✓ Generated Ghuba Scene 1:', gh1);

// Ghuba Scene 2: The 60-Second Publish (4-11s)
const gh2 = path.join(dir, 'gh_s2_quick_list.png');
const gh2Filter = [
  `drawtext=fontfile='${fontBd}':text='GHUBA QUICK LISTING MODAL':fontsize=32:fontcolor=0x34d399:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=320`,
  `drawtext=fontfile='${fontBd}':text='List Free in 60 Seconds':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=460`,
  `drawtext=fontfile='${fontReg}':text='1. Snap Photo  *  2. Set Price  *  3. Tap Publish':fontsize=32:fontcolor=0xa7f3d0:x=(w-text_w)/2:y=560`,
  `drawtext=fontfile='${fontBd}':text='LISTING PUBLISHED AT 00\\:48!':fontsize=42:fontcolor=0xfbbf24:box=1:boxcolor=0x022c22@0.9:boxborderw=24:x=(w-text_w)/2:y=900`,
  `drawtext=fontfile='${fontReg}':text='Zero Listing Fees  |  Instant City Reach':fontsize=30:fontcolor=0xcbd5e1:x=(w-text_w)/2:y=1000`,
  `drawtext=fontfile='${fontBd}':text='NO MIDDLEMEN * KEEP 100 PERCENT PROFIT':fontsize=36:fontcolor=0x10b981:box=1:boxcolor=black@0.8:boxborderw=20:x=(w-text_w)/2:y=1140`
].join(',');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x022c22:s=1080x1920:d=1 -vf "${gh2Filter}" -vframes 1 "${gh2}"`);
console.log('✓ Generated Ghuba Scene 2:', gh2);

// Ghuba Scene 3: Direct WhatsApp Chat (11-19s)
const gh3 = path.join(dir, 'gh_s3_whatsapp_chat.png');
const gh3Filter = [
  `drawtext=fontfile='${fontBd}':text='DIRECT WHATSAPP COMMERCE':fontsize=32:fontcolor=0x34d399:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=160`,
  `drawtext=fontfile='${fontBd}':text='Connect Directly to Buyers':fontsize=60:fontcolor=white:x=(w-text_w)/2:y=240`,
  `drawtext=fontfile='${fontReg}':text='Buyers tap directly into your WhatsApp to order.':fontsize=30:fontcolor=0xa7f3d0:x=(w-text_w)/2:y=320`,
  `drawtext=fontfile='${fontBd}':text='NAIROBI KICKS  (Verified Seller)':fontsize=32:fontcolor=0xfbbf24:box=1:boxcolor=0x064e3b@0.9:boxborderw=16:x=(w-text_w)/2:y=600`,
  `drawtext=fontfile='${fontReg}':text='Buyer\\: Hi! Are these sneakers available for delivery today?':fontsize=28:fontcolor=white:box=1:boxcolor=0x005c4b@0.95:boxborderw=20:x=(w-text_w)/2:y=760`,
  `drawtext=fontfile='${fontReg}':text='Seller\\: Yes! Rider ready for Westlands dispatch now.':fontsize=28:fontcolor=white:box=1:boxcolor=0x202c33@0.95:boxborderw=20:x=(w-text_w)/2:y=920`,
  `drawtext=fontfile='${fontBd}':text='REAL CONVERSATIONS * ZERO COMMISSION':fontsize=36:fontcolor=0x10b981:box=1:boxcolor=black@0.85:boxborderw=20:x=(w-text_w)/2:y=1140`
].join(',');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x075e54:s=1080x1920:d=1 -vf "${gh3Filter}" -vframes 1 "${gh3}"`);
console.log('✓ Generated Ghuba Scene 3:', gh3);

// Ghuba Scene 4: Local Delivery & Handshake (19-24s)
const gh4 = path.join(dir, 'gh_s4_delivery.png');
const gh4Filter = [
  `drawtext=fontfile='${fontBd}':text='SEAMLESS LOCAL FULFILLMENT':fontsize=32:fontcolor=0xfbbf24:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=380`,
  `drawtext=fontfile='${fontBd}':text='From Workshop to Customer':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=500`,
  `drawtext=fontfile='${fontReg}':text='Instant motorcycle dispatch  |  Same-day delivery':fontsize=32:fontcolor=0xa7f3d0:x=(w-text_w)/2:y=600`,
  `drawtext=fontfile='${fontBd}':text='PACKAGE DELIVERED IN 2 HOURS':fontsize=42:fontcolor=0x10b981:box=1:boxcolor=0x022c22@0.9:boxborderw=24:x=(w-text_w)/2:y=940`,
  `drawtext=fontfile='${fontReg}':text='Buyer verified * Payment settled * Zero commission deducted':fontsize=28:fontcolor=0xcbd5e1:x=(w-text_w)/2:y=1040`
].join(',');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x022c22:s=1080x1920:d=1 -vf "${gh4Filter}" -vframes 1 "${gh4}"`);
console.log('✓ Generated Ghuba Scene 4:', gh4);

// Ghuba Scene 5: Outro Brand Reveal & CTA (24-30s)
const gh5 = path.join(dir, 'gh_s5_outro_cta.png');
const gh5Filter = [
  `drawtext=fontfile='${fontBd}':text='GHUBA MARKETPLACE':fontsize=36:fontcolor=0xfbbf24:box=1:boxcolor=black@0.7:boxborderw=16:x=(w-text_w)/2:y=480`,
  `drawtext=fontfile='${fontBd}':text='Discover. Connect. Trade.':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=600`,
  `drawtext=fontfile='${fontReg}':text='Fashion * Electronics * Vehicles * Local Services':fontsize=32:fontcolor=0xa7f3d0:x=(w-text_w)/2:y=700`,
  `drawtext=fontfile='${fontBd}':text='VISIT\\: ghuba.shop':fontsize=56:fontcolor=0xfbbf24:box=1:boxcolor=0x064e3b@0.9:boxborderw=24:x=(w-text_w)/2:y=960`,
  `drawtext=fontfile='${fontBd}':text='LIST YOUR FIRST PRODUCT FREE':fontsize=38:fontcolor=0x10b981:box=1:boxcolor=black@0.8:boxborderw=20:x=(w-text_w)/2:y=1100`,
  `drawtext=fontfile='${fontReg}':text='Join Thousands of Buyers & Sellers Across Africa':fontsize=28:fontcolor=0xcbd5e1:x=(w-text_w)/2:y=1200`
].join(',');
cp.execSync(`"${ffmpeg}" -y -f lavfi -i color=c=0x01140e:s=1080x1920:d=1 -vf "${gh5Filter}" -vframes 1 "${gh5}"`);
console.log('✓ Generated Ghuba Scene 5:', gh5);

console.log('All 10 Phase 5 scenes successfully generated!');
