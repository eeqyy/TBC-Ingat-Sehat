import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const OUTPUT_DIRS = [
  path.join(ROOT_DIR, 'apps', 'web', 'public', 'media', 'audio'),
  path.join(ROOT_DIR, 'apps', 'mobile', 'assets', 'audio'),
];

const SAMPLE_RATE = 22050;
const CHANNELS = 1;
const BITS_PER_SAMPLE = 16;

/**
 * Defines gentle, distinct placeholder cues (16-bit PCM mono) ready to be
 * replaced 1:1 by the Audio Engineer's final recordings without code changes.
 */
const AUDIO_RECIPES = {
  'alarm_gentle.wav': [
    { freq: 523.25, durationSec: 0.28, gain: 0.28 },
    { freq: 659.25, durationSec: 0.28, gain: 0.28 },
    { freq: 783.99, durationSec: 0.42, gain: 0.3 },
    { freq: 659.25, durationSec: 0.32, gain: 0.22 },
  ],
  'vo_remind_id.wav': [
    { freq: 440.0, durationSec: 0.22, gain: 0.26 },
    { freq: 554.37, durationSec: 0.24, gain: 0.26 },
    { freq: 659.25, durationSec: 0.36, gain: 0.28 },
  ],
  'vo_remind_su.wav': [
    { freq: 392.0, durationSec: 0.24, gain: 0.26 },
    { freq: 493.88, durationSec: 0.24, gain: 0.26 },
    { freq: 587.33, durationSec: 0.38, gain: 0.28 },
  ],
  'vo_praise_id.wav': [
    { freq: 523.25, durationSec: 0.18, gain: 0.28 },
    { freq: 659.25, durationSec: 0.18, gain: 0.28 },
    { freq: 783.99, durationSec: 0.22, gain: 0.3 },
    { freq: 1046.5, durationSec: 0.42, gain: 0.32 },
  ],
  'vo_praise_su.wav': [
    { freq: 493.88, durationSec: 0.2, gain: 0.28 },
    { freq: 587.33, durationSec: 0.2, gain: 0.28 },
    { freq: 783.99, durationSec: 0.24, gain: 0.3 },
    { freq: 987.77, durationSec: 0.42, gain: 0.3 },
  ],
  'sfx_confirm.wav': [
    { freq: 587.33, durationSec: 0.14, gain: 0.3 },
    { freq: 880.0, durationSec: 0.3, gain: 0.34 },
  ],
};

function renderToneSequence(notes) {
  const totalSamples = notes.reduce(
    (sum, note) => sum + Math.floor(note.durationSec * SAMPLE_RATE),
    0,
  );
  const samples = new Int16Array(totalSamples);
  let cursor = 0;

  for (const note of notes) {
    const count = Math.floor(note.durationSec * SAMPLE_RATE);
    const attackSamples = Math.max(1, Math.floor(SAMPLE_RATE * 0.02));
    const releaseSamples = Math.max(1, Math.floor(SAMPLE_RATE * 0.06));

    for (let i = 0; i < count; i++) {
      const t = i / SAMPLE_RATE;
      let envelope = 1;
      if (i < attackSamples) {
        envelope = i / attackSamples;
      } else if (i > count - releaseSamples) {
        envelope = Math.max(0, (count - i) / releaseSamples);
      }

      // Fundamental + soft octave harmonic for a warm marimba-like chime
      const wave =
        Math.sin(2 * Math.PI * note.freq * t) * 0.8 +
        Math.sin(2 * Math.PI * note.freq * 2 * t) * 0.2;
      const clamped = Math.max(-1, Math.min(1, wave * note.gain * envelope));
      samples[cursor + i] = Math.round(clamped * 32767);
    }

    cursor += count;
  }

  return samples;
}

function encodeMonoWav16(samples) {
  const byteRate = (SAMPLE_RATE * CHANNELS * BITS_PER_SAMPLE) / 8;
  const blockAlign = (CHANNELS * BITS_PER_SAMPLE) / 8;
  const dataSize = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(CHANNELS, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(BITS_PER_SAMPLE, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < samples.length; i++) {
    buffer.writeInt16LE(samples[i], 44 + i * 2);
  }

  return buffer;
}

for (const dir of OUTPUT_DIRS) {
  mkdirSync(dir, { recursive: true });
}

for (const [filename, notes] of Object.entries(AUDIO_RECIPES)) {
  const wavBuffer = encodeMonoWav16(renderToneSequence(notes));
  for (const dir of OUTPUT_DIRS) {
    const outPath = path.join(dir, filename);
    writeFileSync(outPath, wavBuffer);
  }
  console.log(`Generated ${filename} (${wavBuffer.length} bytes)`);
}
