import { describe, it, expect } from 'vitest';
import {
  formatQrPayload,
  parseQrPayload,
  getTimeOfDayBucket,
  buildSupportiveWhatsAppUrl,
  AUDIO_MANIFEST,
  MASCOT_STATES,
  DEFAULT_EDUCATION_VIDEOS,
} from '../src';

describe('QR 2-way payload formatting & parsing', () => {
  it('formats and parses all three official INGAT OBAT QR prefixes', () => {
    const patientQr = formatQrPayload('patient', 'PAS-88412');
    expect(patientQr).toBe('ingatobat:patient:PAS-88412');
    expect(parseQrPayload(patientQr)).toEqual({
      ok: true,
      kind: 'patient',
      value: 'PAS-88412',
    });

    const inviteQr = formatQrPayload('invite', 'INV-99201');
    expect(inviteQr).toBe('ingatobat:invite:INV-99201');
    expect(parseQrPayload(inviteQr)).toEqual({
      ok: true,
      kind: 'invite',
      value: 'INV-99201',
    });

    const pmoQr = formatQrPayload('pmo', 'Siti.PMO@Example.com');
    expect(pmoQr).toBe('ingatobat:pmo:siti.pmo@example.com');
    expect(parseQrPayload(pmoQr)).toEqual({
      ok: true,
      kind: 'pmo',
      value: 'siti.pmo@example.com',
    });
  });

  it('rejects random URLs, wrong prefixes, empty values, and invalid PMO emails with friendly Indonesian errors (no em-dash)', () => {
    const invalidInputs = [
      '',
      '   ',
      'https://example.com/ingatobat',
      'otherapp:patient:PAS-123',
      'ingatobat:doctor:DOC-123',
      'ingatobat:patient:',
      'ingatobat:patient:   ',
      'ingatobat:patient:PAS 123',
      'ingatobat:invite:',
      'ingatobat:pmo:bukan-email',
      'ingatobat:pmo:invalid@domain',
      'ingatobat:patient:PAS-123:extra',
    ];

    for (const raw of invalidInputs) {
      const result = parseQrPayload(raw);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.length).toBeGreaterThan(10);
        expect(result.error).not.toContain('—');
      }
    }
  });
});

describe('Time-of-day buckets & stigma-free WhatsApp helper', () => {
  it('maps HH:MM strings to pagi, siang, sore, malam', () => {
    expect(getTimeOfDayBucket('04:00')).toBe('pagi');
    expect(getTimeOfDayBucket('07:00')).toBe('pagi');
    expect(getTimeOfDayBucket('10:59')).toBe('pagi');
    expect(getTimeOfDayBucket('11:00')).toBe('siang');
    expect(getTimeOfDayBucket('14:30')).toBe('siang');
    expect(getTimeOfDayBucket('15:00')).toBe('sore');
    expect(getTimeOfDayBucket('17:45')).toBe('sore');
    expect(getTimeOfDayBucket('18:00')).toBe('malam');
    expect(getTimeOfDayBucket('21:00')).toBe('malam');
    expect(getTimeOfDayBucket('02:30')).toBe('malam');
  });

  it('formats 08... phone numbers to 628... with stigma-free Indonesian and Sundanese text', () => {
    const idUrl = buildSupportiveWhatsAppUrl('0812-3456-7890', 'Pak Asep', 'id');
    expect(idUrl.startsWith('https://wa.me/6281234567890?text=')).toBe(true);
    const idText = decodeURIComponent(idUrl.split('?text=')[1]);
    expect(idText).toContain('Pak Asep');
    expect(idText).not.toContain('—');
    expect(idText.toLowerCase()).not.toMatch(/tbc|tuberkulosis|menular|paru/);

    const suUrl = buildSupportiveWhatsAppUrl('+62 813 9876 5432', 'Ibu Eneng', 'su');
    expect(suUrl.startsWith('https://wa.me/6281398765432?text=')).toBe(true);
    const suText = decodeURIComponent(suUrl.split('?text=')[1]);
    expect(suText).toContain('Ibu Eneng');
    expect(suText).not.toContain('—');
    expect(suText.toLowerCase()).not.toMatch(/tbc|tuberkulosis|menular|paru/);
    // Ensure Sundanese phrasing differs from Indonesian
    expect(suText).not.toBe(idText);
  });
});

describe('Media manifest, mascot states, and default education videos', () => {
  it('exposes all 6 required audio manifest keys with web paths and mobile filenames', () => {
    const expectedKeys = [
      'alarm_gentle',
      'vo_remind_id',
      'vo_remind_su',
      'vo_praise_id',
      'vo_praise_su',
      'sfx_confirm',
    ] as const;

    expect(Object.keys(AUDIO_MANIFEST).sort()).toEqual([...expectedKeys].sort());
    for (const key of expectedKeys) {
      expect(AUDIO_MANIFEST[key].key).toBe(key);
      expect(AUDIO_MANIFEST[key].webPath).toBe(`/media/audio/${key}.wav`);
      expect(AUDIO_MANIFEST[key].mobileFile).toBe(`${key}.wav`);
    }
  });

  it('exposes the 3 mascot states', () => {
    expect(Object.keys(MASCOT_STATES).sort()).toEqual([
      'celebrate_thumbs_up',
      'idle',
      'remind_wave',
    ]);
    expect(MASCOT_STATES.idle.state).toBe('idle');
    expect(MASCOT_STATES.remind_wave.state).toBe('remind_wave');
    expect(MASCOT_STATES.celebrate_thumbs_up.state).toBe('celebrate_thumbs_up');
  });

  it('provides 3 concise TB micro-education videos (30-60s) with MP4 and Indonesian VTT subtitles', () => {
    expect(DEFAULT_EDUCATION_VIDEOS).toHaveLength(3);
    DEFAULT_EDUCATION_VIDEOS.forEach((video, idx) => {
      expect(video.duration_seconds).toBeGreaterThanOrEqual(30);
      expect(video.duration_seconds).toBeLessThanOrEqual(60);
      expect(video.video_url.endsWith('.mp4')).toBe(true);
      expect(video.subtitle_vtt_url?.endsWith('.vtt')).toBe(true);
      expect(video.sort_order).toBe(idx + 1);
      expect(video.title).not.toContain('—');
      expect(video.description).not.toContain('—');
    });
  });
});
