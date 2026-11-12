const fs = require('fs');
const cp = require('child_process');
const path = require('path');

const ffmpeg = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe';
const outDir = path.resolve('docs/creative-studio/EXPORTS/poc');
fs.mkdirSync(outDir, { recursive: true });

console.log('--- 1. RENDERING SALESMANPRO 6.5s PROOF-OF-CONCEPT VIDEO ---');
const spHookPng = path.resolve('docs/creative-studio/ASSETS/poc_components/sp_scene1_hook.png');
const spPosPng = path.resolve('docs/creative-studio/ASSETS/poc_components/sp_scene2_pos.png');
const spAudio = path.resolve('docs/creative-studio/EXPORTS/salesmanpro/sp_master_audio_v41_stereo.m4a');
const spOut = path.join(outDir, 'SalesmanPro_PoC_6s.mp4');

const spFilter = [
  `[0:v]scale=1080:1920,zoompan=z='min(zoom+0.001,1.06)':d=90:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[v0]`,
  `[1:v]scale=1080:1920,zoompan=z='min(zoom+0.0006,1.04)':d=105:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[v1]`,
  `[v0][v1]concat=n=2:v=1:a=0[v_poc]`
].join(';');

const spCmd = [
  '-y',
  '-loop', '1', '-t', '3', '-i', spHookPng,
  '-loop', '1', '-t', '3.5', '-i', spPosPng,
  '-ss', '0', '-t', '6.5', '-i', spAudio,
  '-filter_complex', spFilter,
  '-map', '[v_poc]',
  '-map', '2:a',
  '-c:v', 'libx264', '-preset', 'fast', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-b:v', '8M', '-maxrate', '12M', '-bufsize', '16M',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
  '-movflags', '+faststart',
  spOut
];

const resSp = cp.spawnSync(ffmpeg, spCmd, { encoding: 'utf8' });
if (resSp.status !== 0) {
  console.error('SP Error:', resSp.stderr);
} else {
  console.log('✓ Successfully rendered SalesmanPro PoC:', spOut, `(${fs.statSync(spOut).size} bytes)`);
}

console.log('--- 2. RENDERING GHUBA 6.5s PROOF-OF-CONCEPT VIDEO ---');
const ghHookPng = path.resolve('docs/creative-studio/ASSETS/poc_components/gh_scene1_hook.png');
const ghChatPng = path.resolve('docs/creative-studio/ASSETS/poc_components/gh_scene2_chat.png');
const ghAudio = path.resolve('docs/creative-studio/EXPORTS/ghuba/gh_master_audio_v41_stereo.m4a');
const ghOut = path.join(outDir, 'Ghuba_PoC_6s.mp4');

const ghFilter = [
  `[0:v]scale=1080:1920,zoompan=z='min(zoom+0.0012,1.08)':d=90:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[gv0]`,
  `[1:v]scale=1080:1920,zoompan=z='min(zoom+0.0006,1.04)':d=105:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30[gv1]`,
  `[gv0][gv1]concat=n=2:v=1:a=0[v_gh_poc]`
].join(';');

const ghCmd = [
  '-y',
  '-loop', '1', '-t', '3', '-i', ghHookPng,
  '-loop', '1', '-t', '3.5', '-i', ghChatPng,
  '-ss', '0', '-t', '6.5', '-i', ghAudio,
  '-filter_complex', ghFilter,
  '-map', '[v_gh_poc]',
  '-map', '2:a',
  '-c:v', 'libx264', '-preset', 'fast', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-b:v', '8M', '-maxrate', '12M', '-bufsize', '16M',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
  '-movflags', '+faststart',
  ghOut
];

const resGh = cp.spawnSync(ffmpeg, ghCmd, { encoding: 'utf8' });
if (resGh.status !== 0) {
  console.error('Ghuba Error:', resGh.stderr);
} else {
  console.log('✓ Successfully rendered Ghuba PoC:', ghOut, `(${fs.statSync(ghOut).size} bytes)`);
}

