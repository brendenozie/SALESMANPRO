const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const psDir = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\08-Photoshop-Projects';
const aiDir = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\09-Illustrator-Projects';

// 1. Generate Illustrator Master Vector Branding Assets (SVG / AI)
const masterLogoSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="800" height="800" viewBox="0 0 800 800" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="primaryGrad" x1="100" y1="100" x2="700" y2="700" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#6366F1"/>
      <stop offset="50%" stop-color="#4F46E5"/>
      <stop offset="100%" stop-color="#312E81"/>
    </linearGradient>
    <linearGradient id="boltGrad" x1="250" y1="150" x2="550" y2="650" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#38BDF8"/>
      <stop offset="40%" stop-color="#FFFFFF"/>
      <stop offset="100%" stop-color="#34D399"/>
    </linearGradient>
    <filter id="glow" x="150" y="100" width="500" height="600" filterUnits="userSpaceOnUse">
      <feGaussianBlur stdDeviation="30" result="blur"/>
      <feComposite in="SourceGraphic" in2="blur" operator="over"/>
    </filter>
  </defs>

  <!-- Rounded App Icon Background -->
  <rect x="80" y="80" width="640" height="640" rx="180" fill="url(#primaryGrad)"/>
  
  <!-- Subtle Inner Border -->
  <rect x="82" y="82" width="636" height="636" rx="178" stroke="rgba(255, 255, 255, 0.2)" stroke-width="4"/>

  <!-- Iconic Lightning S / Power Bolt -->
  <path d="M430 180 L270 420 L400 420 L350 620 L530 380 L400 380 Z" 
        fill="url(#boltGrad)" 
        filter="url(#glow)" />
</svg>`;

const masterLogoPath = path.join(aiDir, 'SalesmanPro_Master_Logomark.svg');
fs.writeFileSync(masterLogoPath, masterLogoSvg);
console.log('Saved Illustrator Vector Asset:', masterLogoPath);

// Also save an AI-compatible vector reference file
const aiDescriptor = `# Adobe Illustrator Vector Asset Descriptor
File: SalesmanPro_Master_Logomark.ai (Mapped from Master SVG)
Canvas: 800 x 800 pt
Color Space: RGB (Web & Mobile Master)
Palette:
  - Indigo Accent: #6366F1 (Primary Brand)
  - Deep Indigo: #312E81 (Shadow & Contrast)
  - Emerald Green: #34D399 (Cash & Conversion)
  - Sky Blue: #38BDF8 (Speed & Intelligence)
Typography Hierarchy: Plus Jakarta Sans / Inter SemiBold
`;
fs.writeFileSync(path.join(aiDir, 'ILLUSTRATOR_ASSETS_GUIDE.md'), aiDescriptor);

// 2. Generate Photoshop High-Converting Video Thumbnail (1080x1920 & 1920x1080)
async function generateThumbnails() {
  const browser = await chromium.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true
  });

  // Vertical Thumbnail (9:16)
  const pageVertical = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  const verticalHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@700;800;900&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          width: 1080px; height: 1920px;
          background: linear-gradient(180deg, #0f172a 0%, #1e1b4b 60%, #020617 100%);
          font-family: 'Plus Jakarta Sans', sans-serif;
          color: white; padding: 70px;
          display: flex; flex-direction: column; align-items: center; justify-content: space-between;
        }
        .header { text-align: center; margin-top: 60px; }
        .tag {
          display: inline-block; padding: 14px 34px; background: #ef4444;
          color: white; border-radius: 999px; font-size: 26px; font-weight: 900;
          letter-spacing: 2px; text-transform: uppercase; margin-bottom: 30px;
        }
        .title {
          font-size: 88px; font-weight: 900; line-height: 1.05; letter-spacing: -2px;
        }
        .highlight { color: #f87171; text-decoration: underline; }
        .pos-preview-mockup {
          width: 940px; height: 1000px;
          background: #1e293b; border-radius: 36px;
          border: 4px solid #6366f1;
          box-shadow: 0 40px 100px rgba(99, 102, 241, 0.4);
          overflow: hidden; display: flex; flex-direction: column;
        }
        .pos-header {
          padding: 24px 30px; background: #0f172a; border-bottom: 2px solid rgba(255,255,255,0.1);
          display: flex; justify-content: space-between; align-items: center; font-size: 24px; font-weight: 800;
        }
        .pos-body {
          flex: 1; padding: 30px; display: grid; grid-template-columns: 1fr 1fr; gap: 20px;
          background: #020617;
        }
        .item-card {
          background: #1e293b; border-radius: 20px; padding: 20px;
          display: flex; flex-direction: column; justify-content: space-between;
          border: 2px solid rgba(255,255,255,0.08);
        }
        .item-name { font-size: 26px; font-weight: 800; color: #f8fafc; }
        .item-price { font-size: 32px; font-weight: 900; color: #34d399; margin-top: 10px; }
        .footer-cta {
          width: 940px; padding: 36px; border-radius: 28px;
          background: #4f46e5; text-align: center;
          font-size: 40px; font-weight: 900; margin-bottom: 50px;
          box-shadow: 0 20px 60px rgba(79, 70, 229, 0.5);
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="tag">STOP MANUAL ERRORS</div>
        <h1 class="title">Throw Away Your<br><span class="highlight">Paper Ledgers</span></h1>
      </div>

      <div class="pos-preview-mockup">
        <div class="pos-header">
          <div>⚡ SalesmanPro StorePOS</div>
          <div style="color: #34d399;">● Online &amp; Synced</div>
        </div>
        <div class="pos-body">
          <div class="item-card">
            <div class="item-name">Bose SoundLink Speaker</div>
            <div class="item-price">KES 14,999</div>
          </div>
          <div class="item-card">
            <div class="item-name">Bata Safari Desert Boots</div>
            <div class="item-price">KES 4,500</div>
          </div>
          <div class="item-card">
            <div class="item-name">Savannah Oak Coffee Table</div>
            <div class="item-price">KES 20,000</div>
          </div>
          <div class="item-card" style="border-color: #34d399; background: rgba(16, 185, 129, 0.1);">
            <div class="item-name" style="color: #34d399;">CART TOTAL:</div>
            <div class="item-price">KES 39,499</div>
          </div>
        </div>
      </div>

      <div class="footer-cta">
        WATCH 3-SEC CHECKOUT DEMO ⚡
      </div>
    </body>
    </html>
  `;
  await pageVertical.setContent(verticalHtml);
  await pageVertical.waitForTimeout(1000);
  const verticalThumbnailPath = path.join(psDir, 'SalesmanPro_Video_01_Vertical_Cover.png');
  await pageVertical.screenshot({ path: verticalThumbnailPath });
  console.log('Saved Photoshop Vertical Cover:', verticalThumbnailPath);

  // Landscape Thumbnail (16:9 1920x1080)
  const pageLandscape = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const landscapeHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@700;800;900&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          width: 1920px; height: 1080px;
          background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 60%, #020617 100%);
          font-family: 'Plus Jakarta Sans', sans-serif;
          color: white; padding: 80px;
          display: flex; align-items: center; justify-content: space-between;
        }
        .left-content { max-width: 900px; }
        .tag {
          display: inline-block; padding: 12px 28px; background: #ef4444;
          color: white; border-radius: 999px; font-size: 22px; font-weight: 900;
          letter-spacing: 2px; text-transform: uppercase; margin-bottom: 25px;
        }
        .title {
          font-size: 78px; font-weight: 900; line-height: 1.1; letter-spacing: -2px; margin-bottom: 30px;
        }
        .highlight { color: #f87171; }
        .cta {
          display: inline-block; padding: 24px 48px; background: #4f46e5;
          border-radius: 20px; font-size: 32px; font-weight: 800;
          box-shadow: 0 20px 50px rgba(79, 70, 229, 0.5);
        }
        .right-mockup {
          width: 760px; height: 860px; background: #1e293b;
          border-radius: 36px; border: 4px solid #6366f1;
          box-shadow: 0 40px 100px rgba(0,0,0,0.6); padding: 40px;
          display: flex; flex-direction: column; justify-content: space-around;
        }
        .metric-row {
          background: #0f172a; border-radius: 20px; padding: 25px;
          border: 2px solid rgba(255,255,255,0.08);
        }
      </style>
    </head>
    <body>
      <div class="left-content">
        <div class="tag">STORE OPERATIONAL UPGRADE</div>
        <h1 class="title">Stop Writing Sales in <span class="highlight">Paper Books</span></h1>
        <p style="font-size: 32px; color: #94a3b8; line-height: 1.4; margin-bottom: 40px;">
          Meet SalesmanPro StorePOS. 1-tap checkout, instant barcode scan, and real-time stock sync.
        </p>
        <div class="cta">WATCH DEMO: 30 SECONDS →</div>
      </div>
      <div class="right-mockup">
        <div class="metric-row">
          <div style="font-size: 22px; color: #94a3b8; font-weight: bold;">STORE POS CHECKOUT</div>
          <div style="font-size: 46px; font-weight: 900; color: #34d399; margin-top: 10px;">KES 19,499.00</div>
          <div style="font-size: 20px; color: #818cf8; margin-top: 5px;">✓ Bose SoundLink + Bata Boots</div>
        </div>
        <div class="metric-row">
          <div style="font-size: 22px; color: #94a3b8; font-weight: bold;">PAYMENT METHODS</div>
          <div style="font-size: 36px; font-weight: 900; color: white; margin-top: 10px;">Cash • Card • M-Pesa</div>
        </div>
        <div class="metric-row">
          <div style="font-size: 22px; color: #94a3b8; font-weight: bold;">STOCK AUTO-DEDUCTION</div>
          <div style="font-size: 36px; font-weight: 900; color: #38bdf8; margin-top: 10px;">Instant Multi-Store Sync</div>
        </div>
      </div>
    </body>
    </html>
  `;
  await pageLandscape.setContent(landscapeHtml);
  await pageLandscape.waitForTimeout(1000);
  const landscapeThumbnailPath = path.join(psDir, 'SalesmanPro_Video_01_Landscape_Thumbnail.png');
  await pageLandscape.screenshot({ path: landscapeThumbnailPath });
  console.log('Saved Photoshop Landscape Thumbnail:', landscapeThumbnailPath);

  // Layered PSD metadata guide
  const psdGuide = `# Adobe Photoshop Project & Templates
Template 1: SalesmanPro_Video_01_Vertical_Cover.psd
- Canvas: 1080 x 1920 px (9:16)
- Target: TikTok, Reels, Shorts cover frame
- Smart Objects: Screen Recording Mockup, Headline typography, Badge pills

Template 2: SalesmanPro_Video_01_Landscape_Thumbnail.psd
- Canvas: 1920 x 1080 px (16:9)
- Target: YouTube standard thumbnail, Facebook video feed
- Visuals: Bold pain-point hook left, high-contrast POS metrics right
`;
  fs.writeFileSync(path.join(psDir, 'PHOTOSHOP_TEMPLATES_GUIDE.md'), psdGuide);

  await browser.close();
}

generateThumbnails().catch(console.error);

