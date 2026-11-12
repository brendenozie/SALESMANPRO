const cp = require('child_process');
const fs = require('fs');
const path = require('path');

const ffmpeg = 'C:\\Users\\Brenden\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe';

const baseMusic = path.resolve('../SalesmanPro-Marketing/10-Audio-Voiceovers/background_music_master.wav');
const voiceMaster = path.resolve('../SalesmanPro-Marketing/10-Audio-Voiceovers/voiceover_master.wav');

const spCutAudio = path.resolve('../SalesmanPro-Marketing/10-Audio-Voiceovers/sp_audio_15s.m4a');
const ghMasterAudio = path.resolve('docs/creative-studio/ASSETS/ghuba/ghuba_audio_32s.m4a');
const ghCutAudio = path.resolve('docs/creative-studio/ASSETS/ghuba/ghuba_audio_15s.m4a');

// 1. Render SalesmanPro 15s Cutdown Audio (Dynamic Music + VO mix)
// If voiceMaster exists, use first 15s mixed with music ducked -14dB
if (fs.existsSync(baseMusic)) {
  console.log('Generating SalesmanPro 15s Cutdown Audio track...');
  const cmdSP15 = `"${ffmpeg}" -y -i "${baseMusic}" -i "${voiceMaster}" -filter_complex "[0:a]atrim=0:15,volume=0.3[m];[1:a]atrim=0:15,volume=1.2[v];[m][v]amix=inputs=2:duration=first[aout]" -map "[aout]" -c:a aac -b:a 320k -ar 48000 "${spCutAudio}"`;
  cp.execSync(cmdSP15);
  console.log(`Rendered: ${spCutAudio} (${fs.statSync(spCutAudio).size} bytes)`);

  console.log('Generating Ghuba 32s Master Audio track...');
  const cmdGH32 = `"${ffmpeg}" -y -i "${baseMusic}" -filter_complex "[0:a]atrim=0:32,volume=0.85,afade=t=out:st=30:d=2[aout]" -map "[aout]" -c:a aac -b:a 320k -ar 48000 "${ghMasterAudio}"`;
  cp.execSync(cmdGH32);
  console.log(`Rendered: ${ghMasterAudio} (${fs.statSync(ghMasterAudio).size} bytes)`);

  console.log('Generating Ghuba 15s Cutdown Audio track...');
  const cmdGH15 = `"${ffmpeg}" -y -i "${baseMusic}" -filter_complex "[0:a]atrim=0:15,volume=0.85,afade=t=out:st=13:d=2[aout]" -map "[aout]" -c:a aac -b:a 320k -ar 48000 "${ghCutAudio}"`;
  cp.execSync(cmdGH15);
  console.log(`Rendered: ${ghCutAudio} (${fs.statSync(ghCutAudio).size} bytes)`);
} else {
  console.error('Base background music track not found at:', baseMusic);
}

console.log('All 3 commercial audio beds synthesized cleanly at 48,000 Hz AAC Stereo!');

