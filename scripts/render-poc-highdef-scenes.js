const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const dir = path.resolve('docs/creative-studio/ASSETS/poc_components');
fs.mkdirSync(dir, { recursive: true });

function renderHtmlToPng(htmlContent, outputPath, width, height) {
  const tempHtml = path.join(dir, 'temp_' + path.basename(outputPath, '.png') + '.html');
  fs.writeFileSync(tempHtml, htmlContent, 'utf8');
  
  const args = [
    '--headless=new',
    '--disable-gpu',
    `--window-size=${width},${height}`,
    '--hide-scrollbars',
    `--screenshot=${path.resolve(outputPath)}`,
    tempHtml
  ];
  
  cp.spawnSync(CHROME, args);
  if (fs.existsSync(tempHtml)) fs.unlinkSync(tempHtml);
  console.log(`Rendered: ${outputPath} (${width}x${height})`);
}

// 1. SalesmanPro Retail Hook Visual (Scene 1: 0-4s)
// Shows chaotic counter, slipping receipts, clock ticking
const spHookHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  body { width: 1080px; height: 1920px; background: radial-gradient(circle at 50% 30%, #1e293b 0%, #0b0f19 60%, #020617 100%); color: #fff; position: relative; overflow: hidden; }
  
  /* Ambient Retail Atmosphere */
  .grid-pattern {
    position: absolute; inset: 0;
    background-image: linear-gradient(rgba(56, 189, 248, 0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(56, 189, 248, 0.05) 1px, transparent 1px);
    background-size: 60px 60px;
  }
  
  .glow-orb {
    position: absolute; top: 250px; left: 50%; transform: translateX(-50%);
    width: 650px; height: 650px; border-radius: 50%;
    background: radial-gradient(circle, rgba(2, 132, 199, 0.25) 0%, rgba(56, 189, 248, 0) 70%);
    filter: blur(40px);
  }

  .badge {
    position: absolute; top: 180px; left: 50%; transform: translateX(-50%);
    background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.4);
    padding: 12px 28px; border-radius: 999px; font-weight: 700; font-size: 24px;
    letter-spacing: 2px; text-transform: uppercase; color: #f87171;
    display: flex; align-items: center; gap: 10px;
  }

  .card-container {
    position: absolute; top: 320px; left: 50%; transform: translateX(-50%);
    width: 900px; display: flex; flex-direction: column; align-items: center; text-align: center;
  }

  .main-hook {
    font-size: 68px; font-weight: 900; line-height: 1.15; letter-spacing: -1.5px;
    background: linear-gradient(180deg, #ffffff 0%, #cbd5e1 100%);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    margin-bottom: 24px;
  }

  .sub-hook {
    font-size: 32px; color: #94a3b8; font-weight: 500; line-height: 1.4; max-width: 760px;
  }

  /* Chaos Elements Illustration */
  .chaos-stage {
    position: absolute; top: 780px; left: 50%; transform: translateX(-50%);
    width: 860px; height: 780px; background: rgba(15, 23, 42, 0.65);
    border: 1px solid rgba(51, 65, 85, 0.5); border-radius: 36px;
    backdrop-filter: blur(20px); box-shadow: 0 32px 64px rgba(0,0,0,0.5);
    padding: 40px; display: flex; flex-direction: column; gap: 24px;
  }

  .chaos-header {
    display: flex; justify-content: space-between; align-items: center;
    border-bottom: 1px solid rgba(51, 65, 85, 0.6); padding-bottom: 20px;
  }

  .store-title { font-size: 28px; font-weight: 700; color: #e2e8f0; }
  .rush-alert { background: #ef4444; color: #fff; font-size: 20px; font-weight: 800; padding: 6px 16px; border-radius: 8px; }

  .queue-card {
    background: rgba(30, 41, 59, 0.8); border: 1px solid #334155; border-radius: 20px;
    padding: 24px; display: flex; align-items: center; justify-content: space-between;
  }
  .queue-info h4 { font-size: 26px; color: #f1f5f9; margin-bottom: 6px; }
  .queue-info p { font-size: 20px; color: #ef4444; font-weight: 600; }
  .wait-time { font-size: 36px; font-weight: 800; color: #f59e0b; }

  .receipt-stack {
    margin-top: 10px; background: rgba(15, 23, 42, 0.85); border: 2px dashed #475569;
    border-radius: 20px; padding: 30px; text-align: center;
  }
  .receipt-stack h3 { font-size: 28px; color: #f87171; margin-bottom: 10px; }
  .receipt-stack p { font-size: 20px; color: #94a3b8; }
</style>
</head>
<body>
  <div class="grid-pattern"></div>
  <div class="glow-orb"></div>
  <div class="badge">⚠️ Retail Peak Hour Bottleneck</div>
  <div class="card-container">
    <h1 class="main-hook">Long Queues.<br>Lost Sales.</h1>
    <p class="sub-hook">When customers are ready to pay, every second of checkout delay costs you money.</p>
  </div>
  <div class="chaos-stage">
    <div class="chaos-header">
      <span class="store-title">Duka Yangu Boutique • Peak Rush</span>
      <span class="rush-alert">6 CUSTOMERS WAITING</span>
    </div>
    <div class="queue-card">
      <div class="queue-info">
        <h4>Manual Paper Ledgers</h4>
        <p>Slow handwritten receipts & price checks</p>
      </div>
      <div class="wait-time">~12 Min</div>
    </div>
    <div class="receipt-stack">
      <h3>⚠️ High Risk of Reconciliation Error</h3>
      <p>Unrecorded cash tenders • Unsynced stock counts</p>
    </div>
  </div>
</body>
</html>`;

renderHtmlToPng(spHookHtml, path.join(dir, 'sp_scene1_hook.png'), 1080, 1920);

// 2. SalesmanPro Tablet POS Screen Demo (Scene 2: 4-8s)
const spPosHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  body { width: 1080px; height: 1920px; background: radial-gradient(circle at 50% 30%, #0f172a 0%, #020617 100%); color: #fff; position: relative; overflow: hidden; }
  
  .glow-orb {
    position: absolute; top: 150px; left: 50%; transform: translateX(-50%);
    width: 700px; height: 700px; border-radius: 50%;
    background: radial-gradient(circle, rgba(14, 165, 233, 0.3) 0%, rgba(56, 189, 248, 0) 70%);
    filter: blur(50px);
  }

  .badge {
    position: absolute; top: 120px; left: 50%; transform: translateX(-50%);
    background: rgba(14, 165, 233, 0.15); border: 1px solid rgba(56, 189, 248, 0.5);
    padding: 12px 28px; border-radius: 999px; font-weight: 700; font-size: 24px;
    letter-spacing: 2px; text-transform: uppercase; color: #38bdf8;
  }

  .headline-container {
    position: absolute; top: 220px; left: 50%; transform: translateX(-50%);
    width: 900px; text-align: center;
  }
  .headline { font-size: 64px; font-weight: 900; letter-spacing: -1.5px; color: #fff; margin-bottom: 12px; }
  .subheadline { font-size: 28px; color: #94a3b8; font-weight: 500; }

  /* 3D Floating Tablet Mockup */
  .tablet-mockup {
    position: absolute; top: 440px; left: 50%; transform: translateX(-50%);
    width: 940px; height: 1360px; background: #020617;
    border-radius: 44px; border: 14px solid #1e293b;
    box-shadow: 0 40px 80px rgba(0,0,0,0.8), 0 0 40px rgba(56,189,248,0.25);
    display: flex; flex-direction: column; overflow: hidden;
  }

  /* POS Top Bar */
  .pos-nav {
    background: #0f172a; padding: 20px 30px; display: flex; justify-content: space-between; align-items: center;
    border-bottom: 1px solid #334155;
  }
  .pos-brand { font-size: 28px; font-weight: 800; color: #38bdf8; display: flex; align-items: center; gap: 10px; }
  .pos-status { background: #10b981; color: #fff; font-size: 18px; font-weight: 700; padding: 6px 14px; border-radius: 999px; }

  /* POS Content Layout */
  .pos-body { display: flex; flex: 1; height: calc(100% - 75px); }
  
  /* Products Grid (Left) */
  .product-catalog {
    flex: 1.2; padding: 24px; background: #020617; overflow: hidden;
    display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; align-content: start;
  }

  .prod-card {
    background: #0f172a; border: 1px solid #1e293b; border-radius: 18px;
    padding: 16px; display: flex; flex-direction: column; gap: 8px;
  }
  .prod-img { width: 100%; height: 110px; background: #1e293b; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 36px; }
  .prod-name { font-size: 18px; font-weight: 700; color: #f1f5f9; }
  .prod-price { font-size: 22px; font-weight: 800; color: #38bdf8; }

  /* Active Scanned Card with Highlight */
  .prod-card.active {
    border: 2px solid #38bdf8; background: rgba(14, 165, 233, 0.15);
    box-shadow: 0 0 20px rgba(56, 189, 248, 0.4);
  }

  /* Cart Column (Right) */
  .cart-panel {
    flex: 1; background: #0b1120; border-left: 1px solid #1e293b;
    padding: 24px; display: flex; flex-direction: column; justify-content: space-between;
  }

  .cart-title { font-size: 22px; font-weight: 800; color: #cbd5e1; border-bottom: 1px solid #1e293b; padding-bottom: 12px; margin-bottom: 16px; }

  .cart-item {
    display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;
    background: #0f172a; padding: 12px 14px; border-radius: 12px; border: 1px solid #1e293b;
  }
  .cart-item-title { font-size: 16px; font-weight: 600; color: #e2e8f0; }
  .cart-item-price { font-size: 18px; font-weight: 700; color: #38bdf8; }

  .total-box {
    background: #0f172a; border-radius: 18px; border: 1px solid #334155; padding: 20px;
    margin-top: auto; display: flex; flex-direction: column; gap: 12px;
  }
  .total-row { display: flex; justify-content: space-between; font-size: 22px; font-weight: 600; color: #94a3b8; }
  .total-val { font-size: 32px; font-weight: 900; color: #fff; }

  .btn-pay {
    background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%);
    color: #fff; text-align: center; padding: 18px; border-radius: 14px;
    font-size: 22px; font-weight: 800; letter-spacing: 0.5px;
    box-shadow: 0 8px 24px rgba(2, 132, 199, 0.5);
  }
</style>
</head>
<body>
  <div class="glow-orb"></div>
  <div class="badge">⚡ StorePOS Cloud Engine</div>
  <div class="headline-container">
    <h1 class="headline">Checkout in 3 Seconds</h1>
    <p class="subheadline">Barcode scanning, automated stock updates, and instant tender.</p>
  </div>

  <div class="tablet-mockup">
    <div class="pos-nav">
      <div class="pos-brand">📦 SalesmanPro StorePOS</div>
      <div class="pos-status">● Offline-Ready</div>
    </div>
    <div class="pos-body">
      <div class="product-catalog">
        <div class="prod-card active">
          <div class="prod-img">👟</div>
          <div class="prod-name">Air Runner Sneaker</div>
          <div class="prod-price">KSh 4,500</div>
        </div>
        <div class="prod-card">
          <div class="prod-img">🎧</div>
          <div class="prod-name">Wireless Pro Earbuds</div>
          <div class="prod-price">KSh 2,800</div>
        </div>
        <div class="prod-card">
          <div class="prod-img">🕶️</div>
          <div class="prod-name">Polarized Sunshades</div>
          <div class="prod-price">KSh 1,200</div>
        </div>
        <div class="prod-card">
          <div class="prod-img">⌚</div>
          <div class="prod-name">FitPulse Smartwatch</div>
          <div class="prod-price">KSh 3,900</div>
        </div>
      </div>
      <div class="cart-panel">
        <div>
          <div class="cart-title">Active Order #1042</div>
          <div class="cart-item">
            <div>
              <div class="cart-item-title">Air Runner Sneaker</div>
              <div style="font-size: 13px; color: #94a3b8;">Size: 42 • Qty: 1</div>
            </div>
            <div class="cart-item-price">KSh 4,500</div>
          </div>
          <div class="cart-item">
            <div>
              <div class="cart-item-title">Wireless Pro Earbuds</div>
              <div style="font-size: 13px; color: #94a3b8;">Color: Black • Qty: 1</div>
            </div>
            <div class="cart-item-price">KSh 2,800</div>
          </div>
        </div>
        <div class="total-box">
          <div class="total-row">
            <span>Total Tender</span>
            <span class="total-val">KSh 7,300</span>
          </div>
          <div class="btn-pay">⚡ Charge M-Pesa / Split Tender</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

renderHtmlToPng(spPosHtml, path.join(dir, 'sp_scene2_pos.png'), 1080, 1920);

// 3. Ghuba Marketplace Snap & List Hook Visual (Scene 1: 0-4s)
const ghHookHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  body { width: 1080px; height: 1920px; background: radial-gradient(circle at 50% 30%, #064e3b 0%, #022c22 60%, #01140e 100%); color: #fff; position: relative; overflow: hidden; }
  
  .glow-orb {
    position: absolute; top: 200px; left: 50%; transform: translateX(-50%);
    width: 650px; height: 650px; border-radius: 50%;
    background: radial-gradient(circle, rgba(245, 158, 11, 0.28) 0%, rgba(16, 185, 129, 0) 70%);
    filter: blur(40px);
  }

  .badge {
    position: absolute; top: 160px; left: 50%; transform: translateX(-50%);
    background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.5);
    padding: 12px 28px; border-radius: 999px; font-weight: 700; font-size: 24px;
    letter-spacing: 2px; text-transform: uppercase; color: #fbbf24;
  }

  .card-container {
    position: absolute; top: 280px; left: 50%; transform: translateX(-50%);
    width: 900px; text-align: center;
  }
  .main-hook {
    font-size: 68px; font-weight: 900; line-height: 1.15; letter-spacing: -1.5px;
    background: linear-gradient(180deg, #ffffff 0%, #d1fae5 100%);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    margin-bottom: 20px;
  }
  .sub-hook { font-size: 32px; color: #a7f3d0; font-weight: 500; line-height: 1.4; }

  /* Product Studio Showcase Card */
  .studio-showcase {
    position: absolute; top: 620px; left: 50%; transform: translateX(-50%);
    width: 860px; height: 1100px; background: rgba(6, 78, 59, 0.4);
    border: 2px solid rgba(16, 185, 129, 0.4); border-radius: 44px;
    backdrop-filter: blur(25px); box-shadow: 0 40px 80px rgba(0,0,0,0.7);
    padding: 40px; display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  }

  .photo-frame {
    width: 100%; height: 680px; background: #022c22; border-radius: 32px;
    border: 3px dashed #10b981; display: flex; flex-direction: column;
    align-items: center; justify-content: center; position: relative; overflow: hidden;
  }

  .product-preview { font-size: 160px; margin-bottom: 20px; filter: drop-shadow(0 20px 30px rgba(0,0,0,0.6)); }
  .viewfinder-corner {
    position: absolute; width: 40px; height: 40px; border-color: #fbbf24; border-style: solid;
  }
  .tl { top: 30px; left: 30px; border-width: 6px 0 0 6px; }
  .tr { top: 30px; right: 30px; border-width: 6px 6px 0 0; }
  .bl { bottom: 30px; left: 30px; border-width: 0 0 6px 6px; }
  .br { bottom: 30px; right: 30px; border-width: 0 6px 6px 0; }

  .camera-shutter-bar {
    width: 100%; display: flex; justify-content: space-between; align-items: center;
    background: #022c22; padding: 24px 36px; border-radius: 24px; border: 1px solid #047857;
  }
  .action-text h3 { font-size: 28px; color: #fff; margin-bottom: 4px; }
  .action-text p { font-size: 20px; color: #34d399; }
  .shutter-btn {
    width: 76px; height: 76px; border-radius: 50%; background: #fbbf24;
    border: 6px solid #fff; box-shadow: 0 0 30px rgba(251, 191, 36, 0.7);
  }
</style>
</head>
<body>
  <div class="glow-orb"></div>
  <div class="badge">📸 The 60-Second Hustle</div>
  <div class="card-container">
    <h1 class="main-hook">Got Something to Sell?</h1>
    <p class="sub-hook">Snap a photo. Set your price. Connect directly with buyers.</p>
  </div>

  <div class="studio-showcase">
    <div class="photo-frame">
      <div class="viewfinder-corner tl"></div>
      <div class="viewfinder-corner tr"></div>
      <div class="viewfinder-corner bl"></div>
      <div class="viewfinder-corner br"></div>
      <div class="product-preview">👟</div>
      <div style="font-size: 26px; font-weight: 700; color: #fbbf24; letter-spacing: 1px;">AUTOFOCUS LOCKED</div>
    </div>
    <div class="camera-shutter-bar">
      <div class="action-text">
        <h3>Snap & List in 60s</h3>
        <p>Zero listing fees • Instant city reach</p>
      </div>
      <div class="shutter-btn"></div>
    </div>
  </div>
</body>
</html>`;

renderHtmlToPng(ghHookHtml, path.join(dir, 'gh_scene1_hook.png'), 1080, 1920);

// 4. Ghuba Marketplace Discovery & WhatsApp Chat Demo (Scene 2: 4-8s)
const ghChatHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  body { width: 1080px; height: 1920px; background: radial-gradient(circle at 50% 25%, #064e3b 0%, #01140e 100%); color: #fff; position: relative; overflow: hidden; }
  
  .glow-orb {
    position: absolute; top: 120px; left: 50%; transform: translateX(-50%);
    width: 650px; height: 650px; border-radius: 50%;
    background: radial-gradient(circle, rgba(16, 185, 129, 0.3) 0%, rgba(6, 78, 59, 0) 70%);
    filter: blur(50px);
  }

  .badge {
    position: absolute; top: 110px; left: 50%; transform: translateX(-50%);
    background: rgba(16, 185, 129, 0.2); border: 1px solid rgba(52, 211, 153, 0.5);
    padding: 12px 28px; border-radius: 999px; font-weight: 700; font-size: 24px;
    letter-spacing: 2px; text-transform: uppercase; color: #34d399;
  }

  .headline-container {
    position: absolute; top: 210px; left: 50%; transform: translateX(-50%);
    width: 900px; text-align: center;
  }
  .headline { font-size: 64px; font-weight: 900; letter-spacing: -1.5px; color: #fff; margin-bottom: 12px; }
  .subheadline { font-size: 28px; color: #a7f3d0; font-weight: 500; }

  /* 3D Floating Phone Mockup */
  .phone-mockup {
    position: absolute; top: 430px; left: 50%; transform: translateX(-50%);
    width: 820px; height: 1400px; background: #022c22;
    border-radius: 56px; border: 14px solid #064e3b;
    box-shadow: 0 40px 80px rgba(0,0,0,0.85), 0 0 40px rgba(16,185,129,0.3);
    display: flex; flex-direction: column; overflow: hidden;
  }

  /* WhatsApp Header */
  .chat-header {
    background: #075e54; padding: 24px 30px; display: flex; align-items: center; gap: 20px;
    border-bottom: 1px solid #128c7e;
  }
  .seller-avatar { width: 68px; height: 68px; border-radius: 50%; background: #fbbf24; display: flex; align-items: center; justify-content: center; font-size: 36px; }
  .chat-title h3 { font-size: 26px; color: #fff; }
  .chat-title p { font-size: 18px; color: #d1fae5; }

  /* Chat Canvas */
  .chat-body {
    flex: 1; padding: 30px; background: #0b141a; display: flex; flex-direction: column; gap: 24px;
  }

  /* Attached Ghuba Listing Preview */
  .listing-card-bubble {
    align-self: flex-start; max-width: 680px; background: #1f2c34;
    border-radius: 18px; border: 1px solid #2a3942; padding: 18px;
    display: flex; gap: 20px; align-items: center;
  }
  .listing-thumb { width: 120px; height: 120px; background: #064e3b; border-radius: 14px; display: flex; align-items: center; justify-content: center; font-size: 54px; }
  .listing-meta h4 { font-size: 22px; color: #fff; margin-bottom: 6px; }
  .listing-meta p { font-size: 18px; color: #34d399; font-weight: 700; margin-bottom: 4px; }
  .ghuba-tag { font-size: 14px; color: #fbbf24; font-weight: 700; text-transform: uppercase; }

  /* Chat Bubbles */
  .bubble-buyer {
    align-self: flex-end; background: #005c4b; color: #e9edef;
    padding: 18px 24px; border-radius: 18px 18px 4px 18px; max-width: 600px;
    font-size: 22px; line-height: 1.4; box-shadow: 0 4px 12px rgba(0,0,0,0.3);
  }

  .bubble-seller {
    align-self: flex-start; background: #202c33; color: #e9edef;
    padding: 18px 24px; border-radius: 18px 18px 18px 4px; max-width: 600px;
    font-size: 22px; line-height: 1.4; box-shadow: 0 4px 12px rgba(0,0,0,0.3);
  }

  .chat-input-bar {
    background: #1f2c34; padding: 20px 24px; display: flex; align-items: center; gap: 16px;
    border-top: 1px solid #2a3942;
  }
  .chat-input-box {
    flex: 1; background: #2a3942; padding: 16px 20px; border-radius: 999px;
    font-size: 20px; color: #8696a0;
  }
  .btn-send {
    width: 60px; height: 60px; border-radius: 50%; background: #00a884;
    display: flex; align-items: center; justify-content: center; font-size: 28px;
  }
</style>
</head>
<body>
  <div class="glow-orb"></div>
  <div class="badge">💬 Direct WhatsApp Commerce</div>
  <div class="headline-container">
    <h1 class="headline">Direct to Seller. Zero Middlemen.</h1>
    <p class="subheadline">Instant WhatsApp chat. Real-time negotiation. Fast local delivery.</p>
  </div>

  <div class="phone-mockup">
    <div class="chat-header">
      <div class="seller-avatar">👟</div>
      <div class="chat-title">
        <h3>Nairobi Kicks • Ghuba Verified</h3>
        <p>Online • Instant Response</p>
      </div>
    </div>
    <div class="chat-body">
      <div class="listing-card-bubble">
        <div class="listing-thumb">👟</div>
        <div class="listing-meta">
          <span class="ghuba-tag">Ghuba Marketplace Listing</span>
          <h4>Air Runner Sneakers (Size 42)</h4>
          <p>KSh 4,500 • Free City Delivery</p>
        </div>
      </div>
      <div class="bubble-buyer">
        Hi! Saw your listing on Ghuba. Are these still available for delivery in Westlands today?
      </div>
      <div class="bubble-seller">
        Yes, in stock! Ready for dispatch right now. Where should we send the rider? 🛵
      </div>
    </div>
    <div class="chat-input-bar">
      <div class="chat-input-box">Type a message...</div>
      <div class="btn-send">➤</div>
    </div>
  </div>
</body>
</html>`;

renderHtmlToPng(ghChatHtml, path.join(dir, 'gh_scene2_chat.png'), 1080, 1920);

console.log('All 4 high-definition visual scenes successfully rendered!');

