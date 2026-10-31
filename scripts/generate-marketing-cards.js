const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

const brandAssetsDir = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\05-Brand-Assets';
const brandOutroDir = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\05-Brand-Assets';

const cards = [
  {
    name: 'scene1_hook_card.png',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800;900&display=swap');
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            width: 1080px; height: 1920px;
            background: radial-gradient(circle at 50% 30%, #1e1b4b 0%, #0f172a 60%, #020617 100%);
            font-family: 'Plus Jakarta Sans', sans-serif;
            color: #ffffff;
            display: flex; flex-direction: column;
            align-items: center; justify-content: center;
            padding: 80px; text-align: center;
            position: relative; overflow: hidden;
          }
          .badge {
            display: inline-flex; align-items: center; gap: 12px;
            padding: 16px 36px; border-radius: 999px;
            background: rgba(239, 68, 68, 0.15); border: 2px solid rgba(239, 68, 68, 0.4);
            color: #f87171; font-weight: 800; font-size: 28px;
            letter-spacing: 2px; text-transform: uppercase; margin-bottom: 50px;
          }
          .headline {
            font-size: 82px; font-weight: 900; line-height: 1.1;
            letter-spacing: -2px; margin-bottom: 40px;
          }
          .headline span.highlight {
            color: #f87171; text-decoration: underline; text-decoration-color: #ef4444;
          }
          .subtext {
            font-size: 36px; font-weight: 600; color: #94a3b8;
            max-width: 820px; line-height: 1.4; margin-bottom: 70px;
          }
          .illustration-box {
            width: 880px; height: 750px;
            background: rgba(15, 23, 42, 0.7);
            border: 2px solid rgba(255, 255, 255, 0.1);
            border-radius: 40px; box-shadow: 0 40px 100px rgba(0,0,0,0.6);
            display: flex; flex-direction: column;
            align-items: center; justify-content: center; gap: 30px;
            padding: 40px; backdrop-filter: blur(20px);
          }
          .receipt-sample {
            background: #fffbeb; color: #78350f; font-family: monospace;
            padding: 40px 60px; border-radius: 20px; font-size: 30px;
            box-shadow: 0 20px 40px rgba(0,0,0,0.3); transform: rotate(-2deg);
            border: 2px dashed #d97706; text-align: left; width: 680px;
          }
          .cross-out {
            color: #dc2626; text-decoration: line-through; font-weight: bold;
          }
          .versus-pill {
            padding: 12px 30px; background: #6366f1; color: white;
            font-size: 24px; font-weight: 800; border-radius: 30px;
          }
        </style>
      </head>
      <body>
        <div class="badge">⚠️ Retail Alert</div>
        <h1 class="headline">Still Tracking Every Sale on <span class="highlight">Paper</span>?</h1>
        <p class="subtext">Lost receipts, manual calculation errors, and slow queues are eating your daily profits.</p>
        <div class="illustration-box">
          <div class="receipt-sample">
            <div style="font-weight: bold; margin-bottom: 10px;">MANUAL LEDGER BOOK:</div>
            <div>Bose Speaker ........... <span class="cross-out">13,500</span> 14,999</div>
            <div>Bata Boots ............. 4,500</div>
            <div>Math error? ........... -1,000 ?</div>
            <div style="border-top: 2px solid #78350f; margin-top: 15px; padding-top: 10px; font-weight: bold;">TOTAL: ??? (Cash doesn't balance!)</div>
          </div>
          <div class="versus-pill">THERE IS A BETTER WAY ⚡</div>
        </div>
      </body>
      </html>
    `
  },
  {
    name: 'scene5_benefit_card.png',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800;900&display=swap');
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            width: 1080px; height: 1920px;
            background: radial-gradient(circle at 50% 30%, #064e3b 0%, #0f172a 60%, #020617 100%);
            font-family: 'Plus Jakarta Sans', sans-serif;
            color: #ffffff;
            display: flex; flex-direction: column;
            align-items: center; justify-content: center;
            padding: 80px; text-align: center;
          }
          .badge {
            display: inline-flex; align-items: center; gap: 12px;
            padding: 16px 36px; border-radius: 999px;
            background: rgba(16, 185, 129, 0.15); border: 2px solid rgba(16, 185, 129, 0.4);
            color: #34d399; font-weight: 800; font-size: 28px;
            letter-spacing: 2px; text-transform: uppercase; margin-bottom: 40px;
          }
          .headline {
            font-size: 80px; font-weight: 900; line-height: 1.15;
            letter-spacing: -2px; margin-bottom: 30px;
          }
          .headline span.green { color: #34d399; }
          .subtext {
            font-size: 34px; font-weight: 600; color: #94a3b8;
            max-width: 820px; line-height: 1.4; margin-bottom: 60px;
          }
          .metrics-grid {
            width: 900px; display: grid; grid-template-columns: 1fr 1fr;
            gap: 30px; margin-bottom: 50px;
          }
          .card {
            background: rgba(15, 23, 42, 0.8);
            border: 2px solid rgba(255, 255, 255, 0.1);
            border-radius: 30px; padding: 40px 30px; text-align: left;
            box-shadow: 0 20px 50px rgba(0,0,0,0.5);
          }
          .card-label { font-size: 22px; font-weight: 700; color: #94a3b8; margin-bottom: 15px; }
          .card-value { font-size: 54px; font-weight: 900; color: #ffffff; margin-bottom: 10px; }
          .card-tag { display: inline-block; padding: 6px 16px; border-radius: 20px; font-size: 18px; font-weight: 800; }
          .tag-green { background: rgba(16, 185, 129, 0.2); color: #34d399; }
          .tag-blue { background: rgba(99, 102, 241, 0.2); color: #818cf8; }
        </style>
      </head>
      <body>
        <div class="badge">✨ Real-Time Business Control</div>
        <h1 class="headline">Zero Guesswork.<br><span class="green">Total Clarity.</span></h1>
        <p class="subtext">Every sale updates your profit reports, stock levels, and daily revenue in real time.</p>
        <div class="metrics-grid">
          <div class="card">
            <div class="card-label">TODAY'S REVENUE</div>
            <div class="card-value">KES 142,500</div>
            <span class="card-tag tag-green">↑ +24% vs Yesterday</span>
          </div>
          <div class="card">
            <div class="card-label">COMPLETED ORDERS</div>
            <div class="card-value">84 Sales</div>
            <span class="card-tag tag-blue">⚡ Avg 18s per sale</span>
          </div>
          <div class="card">
            <div class="card-label">STOCK AUTO-SYNC</div>
            <div class="card-value">100% Accurate</div>
            <span class="card-tag tag-green">✓ 0 Discrepancies</span>
          </div>
          <div class="card">
            <div class="card-label">CUSTOMER LOYALTY</div>
            <div class="card-value">310 Members</div>
            <span class="card-tag tag-blue">★ Automated Points</span>
          </div>
        </div>
      </body>
      </html>
    `
  },
  {
    name: 'scene6_outro_cta.png',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800;900&display=swap');
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            width: 1080px; height: 1920px;
            background: radial-gradient(circle at 50% 40%, #312e81 0%, #0f172a 65%, #020617 100%);
            font-family: 'Plus Jakarta Sans', sans-serif;
            color: #ffffff;
            display: flex; flex-direction: column;
            align-items: center; justify-content: center;
            padding: 80px; text-align: center;
          }
          .logo-container {
            width: 180px; height: 180px; border-radius: 44px;
            background: linear-gradient(135deg, #6366f1 0%, #4338ca 100%);
            display: flex; align-items: center; justify-content: center;
            box-shadow: 0 30px 80px rgba(99, 102, 241, 0.5);
            margin-bottom: 40px; font-size: 80px;
          }
          .brand-name {
            font-size: 86px; font-weight: 900; letter-spacing: -2px;
            margin-bottom: 20px;
          }
          .tagline {
            font-size: 34px; font-weight: 700; color: #a5b4fc;
            margin-bottom: 80px; letter-spacing: 1px;
          }
          .cta-card {
            width: 880px; background: rgba(15, 23, 42, 0.85);
            border: 2px solid rgba(255, 255, 255, 0.15);
            border-radius: 40px; padding: 60px 40px;
            display: flex; flex-direction: column; align-items: center;
            box-shadow: 0 40px 100px rgba(0,0,0,0.6);
          }
          .cta-title {
            font-size: 48px; font-weight: 900; margin-bottom: 35px;
          }
          .cta-button {
            width: 100%; padding: 34px 50px;
            background: linear-gradient(135deg, #4f46e5 0%, #4338ca 100%);
            color: white; border-radius: 28px; font-size: 38px;
            font-weight: 800; box-shadow: 0 20px 50px rgba(79, 70, 229, 0.4);
            margin-bottom: 30px; letter-spacing: 0.5px;
          }
          .url-box {
            font-size: 34px; font-weight: 800; color: #818cf8;
            font-family: monospace; letter-spacing: 1px;
          }
          .features-strip {
            display: flex; gap: 40px; margin-top: 60px;
            font-size: 24px; font-weight: 700; color: #94a3b8;
          }
        </style>
      </head>
      <body>
        <div class="logo-container">⚡</div>
        <h1 class="brand-name">SalesmanPro</h1>
        <p class="tagline">Omnichannel Commerce, POS & Store Platform</p>
        <div class="cta-card">
          <h2 class="cta-title">Ready to Modernize Your Shop?</h2>
          <div class="cta-button">Create Your Store Today →</div>
          <div class="url-box">salesmanpro.store</div>
        </div>
        <div class="features-strip">
          <div>✓ Free 14-Day Trial</div>
          <div>✓ No Hardware Locked</div>
          <div>✓ Setup in 5 Mins</div>
        </div>
      </body>
      </html>
    `
  }
];

async function generateCards() {
  const browser = await chromium.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true
  });
  const page = await browser.newPage({
    viewport: { width: 1080, height: 1920 },
    deviceScaleFactor: 1
  });

  for (let card of cards) {
    await page.setContent(card.html);
    await page.waitForTimeout(1000);
    const outPath = path.join(brandAssetsDir, card.name);
    await page.screenshot({ path: outPath });
    console.log(`Generated marketing card: ${outPath}`);
  }

  await browser.close();
  console.log('All visual cards generated successfully!');
}

generateCards().catch(console.error);

