const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ghubaDir = path.resolve('docs/creative-studio/ASSETS/ghuba');
const ffmpeg = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe';

const cards = [
  {
    name: 'ghuba_scene1_hook_card',
    bg1: '#78350f', bg2: '#1c1917',
    badge: 'SELLER FRUSTRATION', badgeColor: '#fbbf24',
    title: 'TIRED OF ENDLESS DMs?',
    subtitle: 'Answering 50 repetitive "Price?" messages with zero sales?',
    boxTitle: 'MANUAL DM CHAOS:',
    lines: [
      'Buyer 1: "Hi, how much for the boots?"',
      'Buyer 2: "Is this still available?"',
      'Buyer 3: "Location please?"',
      '42 Unread Messages & Zero Orders Placed!'
    ],
    highlightColor: '#f59e0b',
    footer: 'THERE IS A FASTER WAY TO SELL'
  },
  {
    name: 'ghuba_scene2_listing_demo',
    bg1: '#064e3b', bg2: '#1c1917',
    badge: '60-SECOND PUBLISHING', badgeColor: '#34d399',
    title: 'SNAP. PRICE. PUBLISH.',
    subtitle: 'List your products or services in under 60 seconds.',
    boxTitle: 'GHUBA QUICK LISTING ENGINE:',
    lines: [
      '📸 2 High-Resolution Photos Uploaded',
      '🏷️ Handcrafted Leather Chukka Boots',
      '📍 Nairobi CBD • Verified Merchant',
      'Price: KES 3,800  [PUBLISHED IN 48s]'
    ],
    highlightColor: '#10b981',
    footer: 'POST FREE ACROSS AFRICA'
  },
  {
    name: 'ghuba_scene3_whatsapp_demo',
    bg1: '#047857', bg2: '#1c1917',
    badge: 'ZERO MIDDLEMAN FEES', badgeColor: '#4ade80',
    title: 'DIRECT WHATSAPP CHAT',
    subtitle: 'Buyers tap directly into your WhatsApp to order.',
    boxTitle: '1-TAP DIRECT COMMUNICATION:',
    lines: [
      '💬 Buyer: "Hi, I saw your boots on Ghuba!"',
      '🛵 Seller: "Ready for delivery in Nairobi CBD!"',
      '🤝 Deal agreed in under 2 minutes.',
      '✓ Zero commission taken. You keep 100%.'
    ],
    highlightColor: '#25d366',
    footer: 'DIRECT BUYER-TO-SELLER COMMERCE'
  },
  {
    name: 'ghuba_scene4_outro_cta',
    bg1: '#b45309', bg2: '#1c1917',
    badge: 'AFRICAN MARKETPLACE', badgeColor: '#fde68a',
    title: 'DISCOVER. SELL. CONNECT.',
    subtitle: 'Join thousands of buyers and sellers on Ghuba today.',
    boxTitle: 'JOIN THE GHUBA COMMUNITY:',
    lines: [
      '✓ Free Product & Service Listings',
      '✓ Direct 1-Tap WhatsApp Inquiries',
      '✓ Verified Local Merchants & Deals',
      'VISIT: ghuba.shop'
    ],
    highlightColor: '#fbbf24',
    footer: 'VISIT GHUBA.SHOP TODAY'
  }
];

function buildSVG(c) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
  <defs>
    <radialGradient id="grad_${c.name}" cx="50%" cy="30%" r="80%">
      <stop offset="0%" stop-color="${c.bg1}"/>
      <stop offset="60%" stop-color="${c.bg2}"/>
      <stop offset="100%" stop-color="#0c0a09"/>
    </radialGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="20" stdDeviation="25" flood-color="#000000" flood-opacity="0.6"/>
    </filter>
  </defs>

  <rect width="1080" height="1920" fill="url(#grad_${c.name})"/>

  <!-- Badge -->
  <g transform="translate(540, 240)">
    <rect x="-240" y="-36" width="480" height="72" rx="36" fill="${c.bg1}" fill-opacity="0.5" stroke="${c.badgeColor}" stroke-width="3"/>
    <text x="0" y="12" fill="${c.badgeColor}" font-family="Arial, Helvetica, sans-serif" font-size="28" font-weight="900" text-anchor="middle" letter-spacing="3">${c.badge}</text>
  </g>

  <!-- Title -->
  <text x="540" y="400" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="68" font-weight="900" text-anchor="middle" letter-spacing="-1">${c.title}</text>

  <!-- Subtitle -->
  <text x="540" y="480" fill="#d6d3d1" font-family="Arial, Helvetica, sans-serif" font-size="32" font-weight="600" text-anchor="middle">${c.subtitle}</text>

  <!-- Main Showcase Box -->
  <g transform="translate(100, 580)" filter="url(#shadow)">
    <rect width="880" height="740" rx="40" fill="#1c1917" fill-opacity="0.9" stroke="${c.highlightColor}" stroke-width="3"/>
    
    <text x="60" y="90" fill="${c.highlightColor}" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="900" letter-spacing="1">${c.boxTitle}</text>
    
    <g transform="translate(60, 160)">
      <rect width="760" height="100" rx="20" fill="#292524" stroke="#44403c" stroke-width="2"/>
      <text x="40" y="62" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700">${c.lines[0]}</text>
    </g>

    <g transform="translate(60, 290)">
      <rect width="760" height="100" rx="20" fill="#292524" stroke="#44403c" stroke-width="2"/>
      <text x="40" y="62" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700">${c.lines[1]}</text>
    </g>

    <g transform="translate(60, 420)">
      <rect width="760" height="100" rx="20" fill="#292524" stroke="#44403c" stroke-width="2"/>
      <text x="40" y="62" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700">${c.lines[2]}</text>
    </g>

    <g transform="translate(60, 560)">
      <rect width="760" height="120" rx="24" fill="${c.highlightColor}" fill-opacity="0.2" stroke="${c.highlightColor}" stroke-width="3"/>
      <text x="380" y="74" fill="${c.highlightColor}" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="900" text-anchor="middle">${c.lines[3]}</text>
    </g>
  </g>

  <!-- Footer Banner -->
  <g transform="translate(540, 1420)">
    <rect x="-380" y="-45" width="760" height="90" rx="30" fill="${c.highlightColor}"/>
    <text x="0" y="14" fill="#0c0a09" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="900" text-anchor="middle" letter-spacing="2">${c.footer}</text>
  </g>
</svg>`;
}

cards.forEach(c => {
  const svgPath = path.join(ghubaDir, `${c.name}.svg`);
  const pngPath = path.join(ghubaDir, `${c.name}.png`);
  fs.writeFileSync(svgPath, buildSVG(c), 'utf8');
  console.log(`Wrote SVG: ${svgPath}`);
  const cmd = `"${ffmpeg}" -y -i "${svgPath}" "${pngPath}"`;
  execSync(cmd);
  console.log(`Rendered PNG: ${pngPath}`);
});

console.log('All Ghuba visual assets rendered cleanly via FFmpeg native SVG rasterizer!');

