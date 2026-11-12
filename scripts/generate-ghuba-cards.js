const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const ghubaAssetsDir = path.resolve('docs/creative-studio/ASSETS/ghuba');
const salesmanAssetsDir = path.resolve('../SalesmanPro-Marketing/05-Brand-Assets');

const ghubaCards = [
  {
    name: 'ghuba_scene1_hook_card.png',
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
            background: radial-gradient(circle at 50% 30%, #78350f 0%, #1c1917 65%, #0c0a09 100%);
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
            background: rgba(217, 119, 6, 0.2); border: 2px solid rgba(217, 119, 6, 0.5);
            color: #fbbf24; font-weight: 800; font-size: 28px;
            letter-spacing: 2px; text-transform: uppercase; margin-bottom: 50px;
          }
          .headline {
            font-size: 78px; font-weight: 900; line-height: 1.15;
            letter-spacing: -2px; margin-bottom: 40px;
          }
          .headline span.highlight {
            color: #f59e0b; text-decoration: underline; text-decoration-color: #d97706;
          }
          .subtext {
            font-size: 36px; font-weight: 600; color: #d6d3d1;
            max-width: 840px; line-height: 1.4; margin-bottom: 70px;
          }
          .dm-box {
            width: 880px; height: 750px;
            background: rgba(28, 25, 23, 0.85);
            border: 2px solid rgba(217, 119, 6, 0.3);
            border-radius: 40px; box-shadow: 0 40px 100px rgba(0,0,0,0.7);
            display: flex; flex-direction: column;
            align-items: center; justify-content: center; gap: 24px;
            padding: 40px; backdrop-filter: blur(20px);
          }
          .chat-bubble {
            width: 720px; padding: 24px 36px; border-radius: 24px;
            font-size: 28px; font-weight: 700; text-align: left;
            box-shadow: 0 10px 30px rgba(0,0,0,0.4);
          }
          .bubble-left {
            background: #292524; color: #f5f5f4; border: 1px solid #44403c;
            align-self: flex-start;
          }
          .bubble-right {
            background: #d97706; color: white; align-self: flex-end;
          }
          .bubble-red {
            background: #7f1d1d; color: #fca5a5; border: 1px solid #b91c1c;
            align-self: center; text-align: center;
          }
        </style>
      </head>
      <body>
        <div class="badge">🔥 Seller Frustration</div>
        <h1 class="headline">Tired of Typing <span class="highlight">'Check Your DM'</span> All Day?</h1>
        <p class="subtext">Answering 50 repetitive 'How much?' messages with zero completed sales is exhausting.</p>
        <div class="dm-box">
          <div class="chat-bubble bubble-left">Buyer 1: "Hi, how much are the leather boots?"</div>
          <div class="chat-bubble bubble-left">Buyer 2: "Is this still available? Where is your shop?"</div>
          <div class="chat-bubble bubble-left">Buyer 3: "Price please?"</div>
          <div class="chat-bubble bubble-red">⚠️ 42 Unread Messages & Zero Orders Placed!</div>
        </div>
      </body>
      </html>
    `
  },
  {
    name: 'ghuba_scene2_listing_demo.png',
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
            background: radial-gradient(circle at 50% 30%, #064e3b 0%, #1c1917 65%, #0c0a09 100%);
            font-family: 'Plus Jakarta Sans', sans-serif;
            color: #ffffff;
            display: flex; flex-direction: column;
            align-items: center; justify-content: center;
            padding: 80px; text-align: center;
          }
          .badge {
            display: inline-flex; align-items: center; gap: 12px;
            padding: 16px 36px; border-radius: 999px;
            background: rgba(16, 185, 129, 0.2); border: 2px solid rgba(16, 185, 129, 0.5);
            color: #34d399; font-weight: 800; font-size: 28px;
            letter-spacing: 2px; text-transform: uppercase; margin-bottom: 40px;
          }
          .headline {
            font-size: 78px; font-weight: 900; line-height: 1.15;
            letter-spacing: -2px; margin-bottom: 30px;
          }
          .subtext {
            font-size: 34px; font-weight: 600; color: #a7f3d0;
            max-width: 860px; line-height: 1.4; margin-bottom: 50px;
          }
          .listing-card {
            width: 880px; background: rgba(28, 25, 23, 0.9);
            border: 2px solid rgba(16, 185, 129, 0.4);
            border-radius: 40px; padding: 50px;
            box-shadow: 0 40px 100px rgba(0,0,0,0.7);
            display: flex; flex-direction: column; gap: 24px; text-align: left;
          }
          .input-pill {
            background: #292524; border: 2px solid #44403c;
            border-radius: 20px; padding: 24px 30px; font-size: 28px;
            color: #f5f5f4; font-weight: 700;
          }
          .input-pill span { color: #34d399; margin-right: 15px; }
          .price-tag {
            font-size: 48px; font-weight: 900; color: #10b981;
            margin-top: 10px; display: flex; align-items: center; justify-content: space-between;
          }
          .publish-btn {
            background: linear-gradient(135deg, #059669 0%, #047857 100%);
            color: white; font-size: 34px; font-weight: 800;
            padding: 28px; border-radius: 24px; text-align: center;
            box-shadow: 0 15px 40px rgba(5, 150, 105, 0.4); margin-top: 10px;
          }
        </style>
      </head>
      <body>
        <div class="badge">⚡ 60-Second Publishing</div>
        <h1 class="headline">Snap. Price. Publish.</h1>
        <p class="subtext">List your products, vehicles, electronics, or local services free on Ghuba.</p>
        <div class="listing-card">
          <div class="input-pill"><span>📸</span> 2 High-Res Photos Uploaded</div>
          <div class="input-pill"><span>🏷️</span> Handcrafted Leather Chukka Boots</div>
          <div class="input-pill"><span>📍</span> Nairobi CBD & Same-Day Delivery</div>
          <div class="price-tag">
            <span>Price: KES 3,800</span>
            <span style="font-size: 24px; color: #a7f3d0; background: rgba(16,185,129,0.2); padding: 8px 20px; border-radius: 999px;">✓ Verified Listing</span>
          </div>
          <div class="publish-btn">🚀 PUBLISHED IN 48 SECONDS!</div>
        </div>
      </body>
      </html>
    `
  },
  {
    name: 'ghuba_scene3_whatsapp_demo.png',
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
            background: radial-gradient(circle at 50% 30%, #047857 0%, #1c1917 65%, #0c0a09 100%);
            font-family: 'Plus Jakarta Sans', sans-serif;
            color: #ffffff;
            display: flex; flex-direction: column;
            align-items: center; justify-content: center;
            padding: 80px; text-align: center;
          }
          .badge {
            display: inline-flex; align-items: center; gap: 12px;
            padding: 16px 36px; border-radius: 999px;
            background: rgba(37, 211, 102, 0.2); border: 2px solid rgba(37, 211, 102, 0.5);
            color: #25d366; font-weight: 800; font-size: 28px;
            letter-spacing: 2px; text-transform: uppercase; margin-bottom: 40px;
          }
          .headline {
            font-size: 78px; font-weight: 900; line-height: 1.15;
            letter-spacing: -2px; margin-bottom: 30px;
          }
          .subtext {
            font-size: 34px; font-weight: 600; color: #a7f3d0;
            max-width: 860px; line-height: 1.4; margin-bottom: 50px;
          }
          .chat-card {
            width: 880px; background: rgba(28, 25, 23, 0.95);
            border: 2px solid rgba(37, 211, 102, 0.4);
            border-radius: 40px; padding: 50px;
            box-shadow: 0 40px 100px rgba(0,0,0,0.7);
            display: flex; flex-direction: column; gap: 30px; text-align: left;
          }
          .whatsapp-btn {
            background: #25d366; color: white; font-size: 36px;
            font-weight: 900; padding: 28px; border-radius: 24px;
            display: flex; align-items: center; justify-content: center; gap: 20px;
            box-shadow: 0 20px 50px rgba(37, 211, 102, 0.4);
          }
          .wa-bubble {
            background: #075e54; color: white; padding: 26px 34px;
            border-radius: 24px; font-size: 28px; line-height: 1.4;
          }
          .wa-reply {
            background: #128c7e; color: white; padding: 26px 34px;
            border-radius: 24px; font-size: 28px; align-self: flex-end; line-height: 1.4;
          }
        </style>
      </head>
      <body>
        <div class="badge">💬 Zero Middleman Fees</div>
        <h1 class="headline">Direct WhatsApp Connection</h1>
        <p class="subtext">Buyers click directly into your WhatsApp chat to confirm size, location, and payment.</p>
        <div class="chat-card">
          <div class="whatsapp-btn">
            <span>💬</span> Chat on WhatsApp (1-Tap)
          </div>
          <div class="wa-bubble">
            <strong>Buyer:</strong> "Hi! I found your Handcrafted Leather Boots on Ghuba. Is Size 42 ready for delivery today?"
          </div>
          <div class="wa-reply">
            <strong>Seller:</strong> "Yes! In stock in Nairobi CBD. Rider dispatching in 30 minutes! 🛵"
          </div>
        </div>
      </body>
      </html>
    `
  },
  {
    name: 'ghuba_scene4_outro_cta.png',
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
            background: radial-gradient(circle at 50% 35%, #b45309 0%, #1c1917 65%, #0c0a09 100%);
            font-family: 'Plus Jakarta Sans', sans-serif;
            color: #ffffff;
            display: flex; flex-direction: column;
            align-items: center; justify-content: center;
            padding: 80px; text-align: center;
          }
          .logo-container {
            width: 180px; height: 180px; border-radius: 44px;
            background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
            display: flex; align-items: center; justify-content: center;
            box-shadow: 0 30px 80px rgba(217, 119, 6, 0.5);
            margin-bottom: 40px; font-size: 80px;
          }
          .brand-name {
            font-size: 88px; font-weight: 900; letter-spacing: -2px; margin-bottom: 15px;
          }
          .tagline {
            font-size: 34px; font-weight: 700; color: #fde68a;
            margin-bottom: 70px; letter-spacing: 1px;
          }
          .cta-card {
            width: 880px; background: rgba(28, 25, 23, 0.9);
            border: 2px solid rgba(245, 158, 11, 0.3);
            border-radius: 40px; padding: 50px 40px;
            display: flex; flex-direction: column; align-items: center;
            box-shadow: 0 40px 100px rgba(0,0,0,0.7);
          }
          .cta-title {
            font-size: 46px; font-weight: 900; margin-bottom: 30px;
          }
          .cta-button {
            width: 100%; padding: 32px 40px;
            background: linear-gradient(135deg, #d97706 0%, #b45309 100%);
            color: white; border-radius: 28px; font-size: 38px;
            font-weight: 800; box-shadow: 0 20px 50px rgba(217, 119, 6, 0.4);
            margin-bottom: 25px;
          }
          .url-box {
            font-size: 38px; font-weight: 900; color: #fbbf24;
            font-family: monospace; letter-spacing: 2px;
          }
          .pill-strip {
            display: flex; gap: 30px; margin-top: 50px;
            font-size: 24px; font-weight: 700; color: #d6d3d1;
          }
        </style>
      </head>
      <body>
        <div class="logo-container">🌍</div>
        <h1 class="brand-name">Ghuba</h1>
        <p class="tagline">Discover. Advertise. Trade Across Africa.</p>
        <div class="cta-card">
          <h2 class="cta-title">Join Thousands of Buyers & Sellers</h2>
          <div class="cta-button">Visit Marketplace →</div>
          <div class="url-box">ghuba.shop</div>
        </div>
        <div class="pill-strip">
          <div>✓ Free Product Listing</div>
          <div>✓ Direct WhatsApp Chat</div>
          <div>✓ Verified Local Sellers</div>
        </div>
      </body>
      </html>
    `
  }
];

async function generateAllCards() {
  const browser = await chromium.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true
  });
  const page = await browser.newPage({
    viewport: { width: 1080, height: 1920 },
    deviceScaleFactor: 1
  });

  for (let card of ghubaCards) {
    await page.setContent(card.html);
    await page.waitForTimeout(800);
    const outPath = path.join(ghubaAssetsDir, card.name);
    await page.screenshot({ path: outPath });
    console.log(`Generated Ghuba visual card: ${outPath}`);
  }

  await browser.close();
  console.log('Ghuba visual cards generation complete!');
}

generateAllCards().catch(console.error);

