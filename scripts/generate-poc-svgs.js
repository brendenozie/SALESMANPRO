const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const dir = 'docs/creative-studio/ASSETS/poc_components';
fs.mkdirSync(dir, { recursive: true });

// 1. Tablet Mockup Frame (iPad style dark bezel with subtle highlight and camera)
const tabletSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="1500" viewBox="0 0 960 1500">
  <defs>
    <linearGradient id="bezelGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#334155"/>
      <stop offset="50%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
  </defs>
  <rect x="10" y="10" width="940" height="1480" rx="48" ry="48" fill="url(#bezelGrad)" stroke="#475569" stroke-width="4"/>
  <circle cx="480" cy="35" r="6" fill="#1e293b" stroke="#0f172a" stroke-width="2"/>
</svg>`;
fs.writeFileSync(path.join(dir, 'tablet_frame.svg'), tabletSvg);

// 2. Smartphone Mockup Frame (iPhone style with dynamic island)
const phoneSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1600" viewBox="0 0 800 1600">
  <defs>
    <linearGradient id="phoneGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="50%" stop-color="#020617"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect x="10" y="10" width="780" height="1580" rx="56" ry="56" fill="url(#phoneGrad)" stroke="#38bdf8" stroke-width="4" stroke-opacity="0.4"/>
  <rect x="330" y="28" width="140" height="32" rx="16" fill="#000"/>
</svg>`;
fs.writeFileSync(path.join(dir, 'phone_frame.svg'), phoneSvg);

console.log('SVG templates written successfully.');

