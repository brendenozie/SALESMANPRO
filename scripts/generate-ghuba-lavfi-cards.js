const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ffmpeg = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe';
const fontFile = 'C\\:/Windows/Fonts/arialbd.ttf';
const ghubaDir = path.resolve('docs/creative-studio/ASSETS/ghuba');

const cards = [
  {
    name: 'ghuba_scene1_hook_card.png',
    bg: '0x1c1917',
    badge: 'SELLER FRUSTRATION',
    badgeColor: '0xfbbf24',
    title: 'TIRED OF ENDLESS DMs?',
    subtitle: 'Answering 50 repetitive Price in DM messages with 0 orders?',
    highlight: '42 UNREAD DMs AND ZERO SALES',
    highlightColor: '0xef4444'
  },
  {
    name: 'ghuba_scene2_listing_demo.png',
    bg: '0x064e3b',
    badge: '60-SECOND PUBLISHING',
    badgeColor: '0x34d399',
    title: 'SNAP. PRICE. PUBLISH.',
    subtitle: 'List your products or services in under 60 seconds.',
    highlight: 'PUBLISHED IN 48 SECONDS • FREE LISTING',
    highlightColor: '0x10b981'
  },
  {
    name: 'ghuba_scene3_whatsapp_demo.png',
    bg: '0x075e54',
    badge: 'ZERO MIDDLEMAN FEES',
    badgeColor: '0x25d366',
    title: 'DIRECT WHATSAPP CHAT',
    subtitle: 'Buyers tap directly into your WhatsApp to order.',
    highlight: '1-TAP DIRECT WHATSAPP INQUIRY',
    highlightColor: '0x22c55e'
  },
  {
    name: 'ghuba_scene4_outro_cta.png',
    bg: '0x78350f',
    badge: 'AFRICAN MARKETPLACE',
    badgeColor: '0xfde68a',
    title: 'DISCOVER. SELL. CONNECT.',
    subtitle: 'Join thousands of buyers and sellers on Ghuba today.',
    highlight: 'VISIT TODAY\\: ghuba.shop',
    highlightColor: '0xfbbf24'
  }
];

cards.forEach(c => {
  const outPath = path.join(ghubaDir, c.name);
  const filter = [
    `drawtext=fontfile='${fontFile}':text='${c.badge}':fontsize=32:fontcolor=${c.badgeColor}:box=1:boxcolor=black@0.8:boxborderw=16:x=(w-text_w)/2:y=300`,
    `drawtext=fontfile='${fontFile}':text='${c.title}':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=440`,
    `drawtext=fontfile='${fontFile}':text='${c.subtitle}':fontsize=32:fontcolor=0xd1d5db:x=(w-text_w)/2:y=540`,
    `drawtext=fontfile='${fontFile}':text='${c.highlight}':fontsize=42:fontcolor=${c.highlightColor}:box=1:boxcolor=black@0.85:boxborderw=24:x=(w-text_w)/2:y=1000`
  ].join(',');

  const cmd = `"${ffmpeg}" -y -f lavfi -i color=c=${c.bg}:s=1080x1920:d=1 -vf "${filter}" -vframes 1 "${outPath}"`;
  cp.execSync(cmd);
  console.log(`Generated via FFmpeg lavfi: ${outPath} (${fs.statSync(outPath).size} bytes)`);
});

console.log('All 4 Ghuba cards generated successfully via FFmpeg lavfi!');

