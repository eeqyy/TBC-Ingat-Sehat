import { z } from 'zod';
import {
  DEFAULT_DURATION_DAYS,
  DEFAULT_INTENSIVE_DAYS,
  DEFAULT_TIMEZONE,
} from './constants';

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const NIK_16_DIGITS_REGEX = /^\d{16}$/;

/** Strict 24-hour HH:MM reminder slot schema. */
export const reminderTimeSchema = z
  .string()
  .regex(HHMM_REGEX, 'Format jam harus HH:MM (contoh: 07:00)');

/** Public signup validation schema; blocks doctor self-registration and enforces 16-digit NIK for patients. */
export const publicRegisterSchema = z
  .object({
    role: z.enum(['patient', 'pmo'], {
      errorMap: () => ({
        message: 'Pendaftaran publik hanya tersedia untuk peran Pasien atau PMO',
      }),
    }),
    full_name: z
      .string()
      .trim()
      .min(2, 'Nama lengkap minimal 2 karakter')
      .max(120, 'Nama lengkap maksimal 120 karakter'),
    email: z.string().trim().email('Format email tidak valid'),
    password: z.string().min(6, 'Kata sandi minimal 6 karakter'),
    phone: z
      .string()
      .trim()
      .min(9, 'Nomor HP minimal 9 digit')
      .max(20, 'Nomor HP maksimal 20 karakter'),
    nik: z.string().trim().optional().nullable(),
    preferred_language: z.enum(['id', 'su']).default('id'),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'patient') {
      if (!data.nik || !NIK_16_DIGITS_REGEX.test(data.nik)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['nik'],
          message: 'NIK pasien wajib diisi tepat 16 digit angka',
        });
      }
      return;
    }

    if (data.nik && data.nik.length > 0 && !NIK_16_DIGITS_REGEX.test(data.nik)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['nik'],
        message: 'Jika diisi, NIK harus berupa 16 digit angka',
      });
    }
  });

const frequencyDaysSchema = z.array(z.number().int().min(0).max(6)).default([]);

/** Two-phase treatment schedule schema enforcing intensive < total duration and valid phase rules. */
export const twoPhaseScheduleSchema = z
  .object({
    start_date: z
      .string()
      .regex(DATE_YYYY_MM_DD_REGEX, 'Tanggal mulai harus berformat YYYY-MM-DD'),
    timezone: z.string().trim().min(1).default(DEFAULT_TIMEZONE),
    duration_days: z
      .number()
      .int()
      .min(2, 'Total durasi pengobatan minimal 2 hari')
      .max(730, 'Total durasi pengobatan maksimal 730 hari')
      .default(DEFAULT_DURATION_DAYS),
    intensive_days: z
      .number()
      .int()
      .min(1, 'Durasi fase intensif minimal 1 hari')
      .default(DEFAULT_INTENSIVE_DAYS),
    reminder_times: z
      .array(reminderTimeSchema)
      .min(1, 'Minimal tentukan 1 jam pengingat minum obat'),
    intensive_frequency_type: z.enum(['daily', 'specific_days']),
    intensive_frequency_days: frequencyDaysSchema,
    continuation_frequency_type: z.enum(['daily', 'specific_days']),
    continuation_frequency_days: frequencyDaysSchema,
    doctor_notes: z.string().trim().max(1000).optional().nullable(),
    puskesmas_name: z.string().trim().max(200).optional().nullable(),
    puskesmas_phone: z.string().trim().max(30).optional().nullable(),
    puskesmas_maps_url: z.string().trim().max(500).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.intensive_days >= data.duration_days) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['intensive_days'],
        message: 'Durasi fase intensif harus lebih kecil dari total durasi hari',
      });
    }

    if (
      data.intensive_frequency_type === 'specific_days' &&
      data.intensive_frequency_days.length === 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['intensive_frequency_days'],
        message: 'Pilih minimal 1 hari minum obat untuk fase intensif',
      });
    }

    if (
      data.continuation_frequency_type === 'specific_days' &&
      data.continuation_frequency_days.length === 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['continuation_frequency_days'],
        message: 'Pilih minimal 1 hari minum obat untuk fase lanjutan',
      });
    }

    if (new Set(data.reminder_times).size !== data.reminder_times.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reminder_times'],
        message: 'Jam pengingat tidak boleh duplikat',
      });
    }
  });

export type PublicRegisterInput = z.infer<typeof publicRegisterSchema>;
export type TwoPhaseScheduleInput = z.infer<typeof twoPhaseScheduleSchema>;
