const fs = require('fs');
const path = require('path');

// Generate 34 seconds of 44.1kHz 16-bit stereo PCM audio (Groove & Chords)
const sampleRate = 44100;
const duration = 34; // seconds
const numSamples = sampleRate * duration;
const numChannels = 2;
const bytesPerSample = 2;
const blockAlign = numChannels * bytesPerSample;
const byteRate = sampleRate * blockAlign;
const dataSize = numSamples * blockAlign;

const buffer = Buffer.alloc(44 + dataSize);

// RIFF Header
buffer.write('RIFF', 0);
buffer.writeUInt32LE(36 + dataSize, 4);
buffer.write('WAVE', 8);

// fmt subchunk
buffer.write('fmt ', 12);
buffer.writeUInt32LE(16, 16); // subchunk size
buffer.writeUInt16LE(1, 20);  // PCM format
buffer.writeUInt16LE(numChannels, 22);
buffer.writeUInt32LE(sampleRate, 24);
buffer.writeUInt32LE(byteRate, 28);
buffer.writeUInt16LE(blockAlign, 32);
buffer.writeUInt16LE(16, 34); // bits per sample

// data subchunk
buffer.write('data', 36);
buffer.writeUInt32LE(dataSize, 40);

// Chord progression: Am -> F -> C -> G (Classic uplifting progression)
// Am: A2 (110Hz), C3 (130.81Hz), E3 (164.81Hz)
// F:  F2 (87.31Hz), A2 (110Hz), C3 (130.81Hz)
// C:  C2 (65.41Hz), G2 (98Hz), E3 (164.81Hz)
// G:  G2 (98Hz), B2 (123.47Hz), D3 (146.83Hz)
const chords = [
  [110.0, 130.81, 164.81, 220.0],
  [87.31, 110.0, 130.81, 174.61],
  [130.81, 164.81, 196.0, 261.63],
  [98.0, 123.47, 146.83, 196.0]
];
const chordDuration = 2.0; // seconds per chord (cycle = 8s)

let offset = 44;
const bpm = 120;
const beatInterval = 60 / bpm; // 0.5s per beat

for (let i = 0; i < numSamples; i++) {
  const t = i / sampleRate;
  const chordIdx = Math.floor((t % (chords.length * chordDuration)) / chordDuration);
  const currentChord = chords[chordIdx];

  // Synthesize chord pad with soft tremolo
  let pad = 0;
  for (let f of currentChord) {
    pad += Math.sin(2 * Math.PI * f * t) * 0.15;
  }
  pad *= 0.5 + 0.2 * Math.sin(2 * Math.PI * 4 * t); // subtle warm pulse

  // Rhythmic kick on quarter notes (every 0.5s)
  const beatTime = t % beatInterval;
  let kick = 0;
  if (beatTime < 0.12) {
    const kickFreq = 120 * Math.exp(-beatTime * 35);
    kick = Math.sin(2 * Math.PI * kickFreq * beatTime) * Math.exp(-beatTime * 25) * 0.45;
  }

  // Snare/Clap on beats 2 & 4 (every 1.0s, offset 0.5s)
  const snareTime = (t + 0.5) % 1.0;
  let snare = 0;
  if (snareTime < 0.15) {
    snare = (Math.random() * 2 - 1) * Math.exp(-snareTime * 20) * 0.25;
  }

  // Soft hi-hat ticking on 8th notes (every 0.25s)
  const hatTime = t % 0.25;
  let hat = 0;
  if (hatTime < 0.04) {
    hat = (Math.random() * 2 - 1) * Math.exp(-hatTime * 80) * 0.12;
  }

  // Combine and duck slightly during start/end
  let master = pad + kick + snare + hat;
  // Fade in first 1.5s, fade out last 2s
  if (t < 1.5) master *= (t / 1.5);
  if (t > duration - 2.0) master *= ((duration - t) / 2.0);

  // Soft limit / clamp
  master = Math.max(-1, Math.min(1, master)) * 0.4; // moderate volume

  const sampleVal = Math.floor(master * 32767);
  // Stereo Left & Right
  buffer.writeInt16LE(sampleVal, offset);
  buffer.writeInt16LE(sampleVal, offset + 2);
  offset += 4;
}

const outPath = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\10-Audio-Voiceovers\\background_music_master.wav';
fs.writeFileSync(outPath, buffer);
console.log('Background music master created:', outPath, `(${buffer.length} bytes)`);

