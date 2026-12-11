import { describe, it, expect } from 'vitest';
import {
  publicRegisterSchema,
  twoPhaseScheduleSchema,
  reminderTimeSchema,
  DEFAULT_TIMEZONE,
  DEFAULT_DURATION_DAYS,
  DEFAULT_INTENSIVE_DAYS,
  UNDO_WINDOW_MS,
  DAILY_ENCOURAGEMENTS,
  WEEKLY_BADGES,
} from '../src';

describe('publicRegisterSchema', () => {
  it('accepts patient with 16-digit NIK and rejects doctor role', () => {
    expect(
      publicRegisterSchema.safeParse({
        role: 'patient',
        full_name: 'Asep Sunandar',
        email: 'asep@example.com',
        password: 'password123',
        phone: '081234567890',
        nik: '3205010101800001',
      }).success,
    ).toBe(true);

    expect(
      publicRegisterSchema.safeParse({
        role: 'doctor',
        full_name: 'Dr. Fake',
        email: 'fake@example.com',
        password: 'password123',
        phone: '081234567890',
      }).success,
    ).toBe(false);

    expect(
      publicRegisterSchema.safeParse({
        role: 'patient',
        full_name: 'Asep',
        email: 'asep@example.com',
        password: 'password123',
        phone: '081234567890',
        nik: '12345',
      }).success,
    ).toBe(false);
  });

  it('rejects patient without NIK or with non-numeric 16-char NIK, and accepts pmo without NIK', () => {
    expect(
      publicRegisterSchema.safeParse({
        role: 'patient',
        full_name: 'Asep Sunandar',
        email: 'asep@example.com',
        password: 'password123',
        phone: '081234567890',
      }).success,
    ).toBe(false);

    expect(
      publicRegisterSchema.safeParse({
        role: 'patient',
        full_name: 'Asep Sunandar',
        email: 'asep@example.com',
        password: 'password123',
        phone: '081234567890',
        nik: '320501010180000A',
      }).success,
    ).toBe(false);

    const pmoParsed = publicRegisterSchema.safeParse({
      role: 'pmo',
      full_name: 'Ibu Siti',
      email: 'siti@example.com',
      password: 'password123',
      phone: '081298765432',
    });
    expect(pmoParsed.success).toBe(true);
    if (pmoParsed.success) {
      expect(pmoParsed.data.preferred_language).toBe('id');
    }
  });
});

describe('reminderTimeSchema', () => {
  it('validates 24-hour HH:MM strings strictly', () => {
    expect(reminderTimeSchema.safeParse('00:00').success).toBe(true);
    expect(reminderTimeSchema.safeParse('07:00').success).toBe(true);
    expect(reminderTimeSchema.safeParse('23:59').success).toBe(true);

    expect(reminderTimeSchema.safeParse('7:00').success).toBe(false);
    expect(reminderTimeSchema.safeParse('24:00').success).toBe(false);
    expect(reminderTimeSchema.safeParse('12:60').success).toBe(false);
    expect(reminderTimeSchema.safeParse('07:00:00').success).toBe(false);
  });
});

describe('twoPhaseScheduleSchema & constants', () => {
  it('enforces intensive_days < duration_days, valid HH:MM, and specific_days non-empty', () => {
    expect(DEFAULT_TIMEZONE).toBe('Asia/Jakarta');
    expect(DEFAULT_DURATION_DAYS).toBe(180);
    expect(DEFAULT_INTENSIVE_DAYS).toBe(60);
    expect(UNDO_WINDOW_MS).toBe(10_000);
    expect(WEEKLY_BADGES).toHaveLength(26);

    expect(
      twoPhaseScheduleSchema.safeParse({
        start_date: '2026-12-11',
        duration_days: 180,
        intensive_days: 60,
        reminder_times: ['07:00'],
        intensive_frequency_type: 'daily',
        intensive_frequency_days: [],
        continuation_frequency_type: 'specific_days',
        continuation_frequency_days: [1, 3, 5],
        timezone: 'Asia/Jakarta',
      }).success,
    ).toBe(true);

    expect(
      twoPhaseScheduleSchema.safeParse({
        start_date: '2026-12-11',
        duration_days: 60,
        intensive_days: 60,
        reminder_times: ['07:00'],
        intensive_frequency_type: 'daily',
        intensive_frequency_days: [],
        continuation_frequency_type: 'specific_days',
        continuation_frequency_days: [],
      }).success,
    ).toBe(false);
  });

  it('rejects empty intensive specific_days, invalid day numbers, duplicate times, and defaults timezone', () => {
    expect(
      twoPhaseScheduleSchema.safeParse({
        start_date: '2026-12-11',
        duration_days: 180,
        intensive_days: 60,
        reminder_times: ['07:00'],
        intensive_frequency_type: 'specific_days',
        intensive_frequency_days: [],
        continuation_frequency_type: 'daily',
        continuation_frequency_days: [],
      }).success,
    ).toBe(false);

    expect(
      twoPhaseScheduleSchema.safeParse({
        start_date: '2026-12-11',
        duration_days: 180,
        intensive_days: 60,
        reminder_times: ['07:00'],
        intensive_frequency_type: 'daily',
        intensive_frequency_days: [],
        continuation_frequency_type: 'specific_days',
        continuation_frequency_days: [7],
      }).success,
    ).toBe(false);

    expect(
      twoPhaseScheduleSchema.safeParse({
        start_date: '2026-12-11',
        duration_days: 180,
        intensive_days: 60,
        reminder_times: ['07:00', '07:00'],
        intensive_frequency_type: 'daily',
        intensive_frequency_days: [],
        continuation_frequency_type: 'daily',
        continuation_frequency_days: [],
      }).success,
    ).toBe(false);

    const parsed = twoPhaseScheduleSchema.safeParse({
      start_date: '2026-12-11',
      duration_days: 180,
      intensive_days: 60,
      reminder_times: ['07:00', '19:00'],
      intensive_frequency_type: 'daily',
      intensive_frequency_days: [],
      continuation_frequency_type: 'daily',
      continuation_frequency_days: [],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.timezone).toBe('Asia/Jakarta');
    }
  });

  it('provides stigma-free Indonesian & Sundanese daily encouragements and sequential weekly badges', () => {
    expect(DAILY_ENCOURAGEMENTS.length).toBeGreaterThanOrEqual(7);
    for (const item of DAILY_ENCOURAGEMENTS) {
      expect(item.id.trim().length).toBeGreaterThan(0);
      expect(item.su.trim().length).toBeGreaterThan(0);
    }

    WEEKLY_BADGES.forEach((badge, index) => {
      expect(badge.week).toBe(index + 1);
      expect(badge.title.trim().length).toBeGreaterThan(0);
      expect(badge.description.trim().length).toBeGreaterThan(0);
    });
  });
});
