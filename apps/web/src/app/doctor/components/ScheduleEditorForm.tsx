'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_DURATION_DAYS,
  DEFAULT_INTENSIVE_DAYS,
  DEFAULT_TIMEZONE,
  toLocalDateString,
  twoPhaseScheduleSchema,
  type FrequencyType,
  type TreatmentSchedule,
  type TwoPhaseScheduleInput,
} from '@ingat-obat/shared';

export interface ScheduleEditorFormProps {
  patientId: string;
  initialSchedule: TreatmentSchedule | null;
  onSave: (payload: TwoPhaseScheduleInput) => Promise<void> | void;
  now?: Date;
}

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Jakarta', label: 'WIB (Asia/Jakarta)' },
  { value: 'Asia/Makassar', label: 'WITA (Asia/Makassar)' },
  { value: 'Asia/Jayapura', label: 'WIT (Asia/Jayapura)' },
] as const;

const WEEKDAY_OPTIONS = [
  { value: 1, label: 'Senin' },
  { value: 2, label: 'Selasa' },
  { value: 3, label: 'Rabu' },
  { value: 4, label: 'Kamis' },
  { value: 5, label: 'Jumat' },
  { value: 6, label: 'Sabtu' },
  { value: 0, label: 'Minggu' },
] as const;

const SUGGESTED_SLOTS = ['07:00', '19:00', '12:00', '21:00', '08:00'] as const;

interface FormState {
  start_date: string;
  timezone: string;
  duration_days: string;
  intensive_days: string;
  reminder_times: string[];
  intensive_frequency_type: FrequencyType;
  intensive_frequency_days: number[];
  continuation_frequency_type: FrequencyType;
  continuation_frequency_days: number[];
  doctor_notes: string;
  puskesmas_name: string;
  puskesmas_phone: string;
  puskesmas_maps_url: string;
}

function buildInitialState(
  initialSchedule: TreatmentSchedule | null,
  defaultStartDate: string,
): FormState {
  if (!initialSchedule) {
    return {
      start_date: defaultStartDate,
      timezone: DEFAULT_TIMEZONE,
      duration_days: String(DEFAULT_DURATION_DAYS),
      intensive_days: String(DEFAULT_INTENSIVE_DAYS),
      reminder_times: ['07:00'],
      intensive_frequency_type: 'daily',
      intensive_frequency_days: [],
      continuation_frequency_type: 'daily',
      continuation_frequency_days: [],
      doctor_notes: '',
      puskesmas_name: '',
      puskesmas_phone: '',
      puskesmas_maps_url: '',
    };
  }

  return {
    start_date: initialSchedule.start_date,
    timezone: initialSchedule.timezone || DEFAULT_TIMEZONE,
    duration_days: String(initialSchedule.duration_days),
    intensive_days: String(initialSchedule.intensive_days),
    reminder_times:
      initialSchedule.reminder_times.length > 0
        ? initialSchedule.reminder_times.map((slot) => slot.slice(0, 5))
        : ['07:00'],
    intensive_frequency_type: initialSchedule.intensive_frequency_type,
    intensive_frequency_days: [...initialSchedule.intensive_frequency_days],
    continuation_frequency_type: initialSchedule.continuation_frequency_type,
    continuation_frequency_days: [
      ...initialSchedule.continuation_frequency_days,
    ],
    doctor_notes: initialSchedule.doctor_notes ?? '',
    puskesmas_name: initialSchedule.puskesmas_name ?? '',
    puskesmas_phone: initialSchedule.puskesmas_phone ?? '',
    puskesmas_maps_url: initialSchedule.puskesmas_maps_url ?? '',
  };
}

function normalizeOptionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toggleDay(days: number[], targetDay: number): number[] {
  const exists = days.includes(targetDay);
  const next = exists
    ? days.filter((day) => day !== targetDay)
    : [...days, targetDay];
  return next.sort((a, b) => a - b);
}

/** Interactive 2-phase TB treatment schedule editor validated with twoPhaseScheduleSchema. */
export function ScheduleEditorForm({
  patientId,
  initialSchedule,
  onSave,
  now,
}: ScheduleEditorFormProps) {
  const defaultStartDate = useMemo(
    () => toLocalDateString(now ?? new Date(), DEFAULT_TIMEZONE),
    [now],
  );

  const [form, setForm] = useState<FormState>(() =>
    buildInitialState(initialSchedule, defaultStartDate),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setForm(buildInitialState(initialSchedule, defaultStartDate));
    setFieldErrors({});
  }, [initialSchedule?.id, initialSchedule?.updated_at, defaultStartDate]);

  const parsedDuration = Number(form.duration_days);
  const parsedIntensive = Number(form.intensive_days);
  const continuationDaysCount =
    Number.isFinite(parsedDuration) &&
    Number.isFinite(parsedIntensive) &&
    parsedDuration > parsedIntensive
      ? parsedDuration - parsedIntensive
      : 0;

  function handleAddReminderSlot() {
    const nextSuggested =
      SUGGESTED_SLOTS.find((slot) => !form.reminder_times.includes(slot)) ??
      '';
    setForm((prev) => ({
      ...prev,
      reminder_times: [...prev.reminder_times, nextSuggested],
    }));
    setFieldErrors((prev) => {
      const copy = { ...prev };
      delete copy.reminder_times;
      return copy;
    });
  }

  function handleUpdateReminderSlot(index: number, value: string) {
    setForm((prev) => {
      const next = prev.reminder_times.slice();
      next[index] = value;
      return { ...prev, reminder_times: next };
    });
    setFieldErrors((prev) => {
      const copy = { ...prev };
      delete copy.reminder_times;
      return copy;
    });
  }

  function handleRemoveReminderSlot(index: number) {
    if (form.reminder_times.length <= 1) {
      return;
    }
    setForm((prev) => ({
      ...prev,
      reminder_times: prev.reminder_times.filter((_, idx) => idx !== index),
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    const candidatePayload = {
      start_date: form.start_date,
      timezone: form.timezone.trim() || DEFAULT_TIMEZONE,
      duration_days: Number(form.duration_days),
      intensive_days: Number(form.intensive_days),
      reminder_times: form.reminder_times.map((slot) => slot.trim()),
      intensive_frequency_type: form.intensive_frequency_type,
      intensive_frequency_days:
        form.intensive_frequency_type === 'daily'
          ? []
          : [...form.intensive_frequency_days].sort((a, b) => a - b),
      continuation_frequency_type: form.continuation_frequency_type,
      continuation_frequency_days:
        form.continuation_frequency_type === 'daily'
          ? []
          : [...form.continuation_frequency_days].sort((a, b) => a - b),
      doctor_notes: normalizeOptionalText(form.doctor_notes),
      puskesmas_name: normalizeOptionalText(form.puskesmas_name),
      puskesmas_phone: normalizeOptionalText(form.puskesmas_phone),
      puskesmas_maps_url: normalizeOptionalText(form.puskesmas_maps_url),
    };

    const validation = twoPhaseScheduleSchema.safeParse(candidatePayload);
    if (!validation.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of validation.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setSubmitError('Periksa kembali isian jadwal pengobatan di bawah ini.');
      return;
    }

    setFieldErrors({});
    setIsSaving(true);
    try {
      await onSave(validation.data);
      setSubmitSuccess(
        'Jadwal 2 fase berhasil disimpan dan disinkronkan ke pasien serta PMO.',
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan jadwal pengobatan. Silakan coba lagi.';
      setSubmitError(message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section
      aria-label="Editor jadwal pengobatan 2 fase"
      data-patient-id={patientId}
      className="rounded-3xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-[#E2E8F0] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E]">
            <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-[#0F172A]">
              {initialSchedule
                ? 'Perbarui Jadwal Pengobatan 2 Fase'
                : 'Buat Jadwal Pengobatan 2 Fase'}
            </h2>
            <p className="text-xs font-medium text-[#475569]">
              Pengingat otomatis berpindah dari Fase Intensif ke Fase Lanjutan
              sesuai jumlah hari yang ditetapkan.
            </p>
          </div>
        </div>

        <span className="inline-flex w-fit items-center rounded-full border border-[#99F6E4] bg-[#F0FDFA] px-3 py-1 text-xs font-bold text-[#0F766E]">
          Fase 1: {Number.isFinite(parsedIntensive) ? parsedIntensive : 0} hari
          {' | '}
          Fase 2: {continuationDaysCount} hari
        </span>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
        {submitError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] p-4 text-sm font-semibold text-[#92400E]"
          >
            {submitError}
          </div>
        ) : null}

        {submitSuccess ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-2xl border border-[#86EFAC] bg-[#DCFCE7] p-4 text-sm font-bold text-[#15803D]"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{submitSuccess}</span>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor={`start-date-${patientId}`}
              className="block text-sm font-bold text-[#0F172A]"
            >
              Tanggal Mulai Pengobatan
            </label>
            <input
              id={`start-date-${patientId}`}
              type="date"
              value={form.start_date}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, start_date: event.target.value }))
              }
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#94A3B8] bg-white px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#0F766E]"
            />
            {fieldErrors.start_date ? (
              <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                {fieldErrors.start_date}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={`timezone-${patientId}`}
              className="block text-sm font-bold text-[#0F172A]"
            >
              Zona Waktu
            </label>
            <select
              id={`timezone-${patientId}`}
              value={form.timezone}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, timezone: event.target.value }))
              }
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#94A3B8] bg-white px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#0F766E]"
            >
              {TIMEZONE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {fieldErrors.timezone ? (
              <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                {fieldErrors.timezone}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={`duration-days-${patientId}`}
              className="block text-sm font-bold text-[#0F172A]"
            >
              Total Durasi (Hari)
            </label>
            <input
              id={`duration-days-${patientId}`}
              type="number"
              min={2}
              max={730}
              value={form.duration_days}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  duration_days: event.target.value,
                }))
              }
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#94A3B8] bg-white px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#0F766E]"
            />
            {fieldErrors.duration_days ? (
              <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                {fieldErrors.duration_days}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={`intensive-days-${patientId}`}
              className="block text-sm font-bold text-[#0F172A]"
            >
              Durasi Fase Intensif (Hari)
            </label>
            <input
              id={`intensive-days-${patientId}`}
              type="number"
              min={1}
              max={729}
              value={form.intensive_days}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  intensive_days: event.target.value,
                }))
              }
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#94A3B8] bg-white px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#0F766E]"
            />
            {fieldErrors.intensive_days ? (
              <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                {fieldErrors.intensive_days}
              </p>
            ) : null}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                Jam Pengingat Harian
              </h3>
            </div>
            <button
              type="button"
              onClick={handleAddReminderSlot}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#0F766E] bg-white px-3.5 text-xs font-bold text-[#0F766E] transition-colors hover:bg-[#F0FDFA]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tambah Jam Pengingat</span>
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {form.reminder_times.map((slot, index) => (
              <div
                key={index}
                className="flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white p-2.5"
              >
                <div className="flex-1">
                  <label
                    htmlFor={`reminder-slot-${patientId}-${index}`}
                    className="block text-xs font-bold text-[#334155]"
                  >
                    Jam Pengingat ke-{index + 1}
                  </label>
                  <input
                    id={`reminder-slot-${patientId}-${index}`}
                    type="time"
                    value={slot}
                    onChange={(event) =>
                      handleUpdateReminderSlot(index, event.target.value)
                    }
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#CBD5E1] px-2.5 text-sm font-bold text-[#0F172A] focus:border-[#0F766E]"
                  />
                </div>
                {form.reminder_times.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => handleRemoveReminderSlot(index)}
                    aria-label={`Hapus slot waktu ke-${index + 1}`}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#475569] hover:bg-[#FEE2E2] hover:text-[#991B1B]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>

          {fieldErrors.reminder_times ? (
            <p className="mt-2 text-xs font-semibold text-[#B91C1C]">
              {fieldErrors.reminder_times}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <fieldset className="rounded-2xl border border-[#CBD5E1] bg-white p-4 sm:p-5">
            <legend className="px-2 text-sm font-extrabold text-[#0F766E]">
              Fase Intensif (Hari 1 s.d.{' '}
              {Number.isFinite(parsedIntensive) ? parsedIntensive : 60})
            </legend>

            <div className="mt-2 flex flex-wrap gap-3">
              <label className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 text-sm font-semibold text-[#0F172A]">
                <input
                  type="radio"
                  name={`intensive-freq-${patientId}`}
                  value="daily"
                  checked={form.intensive_frequency_type === 'daily'}
                  onChange={() =>
                    setForm((prev) => ({
                      ...prev,
                      intensive_frequency_type: 'daily',
                    }))
                  }
                  className="h-4 w-4 accent-[#0F766E]"
                />
                <span>Setiap Hari</span>
              </label>

              <label className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 text-sm font-semibold text-[#0F172A]">
                <input
                  type="radio"
                  name={`intensive-freq-${patientId}`}
                  value="specific_days"
                  checked={form.intensive_frequency_type === 'specific_days'}
                  onChange={() =>
                    setForm((prev) => ({
                      ...prev,
                      intensive_frequency_type: 'specific_days',
                    }))
                  }
                  className="h-4 w-4 accent-[#0F766E]"
                />
                <span>Hari Tertentu</span>
              </label>
            </div>

            {form.intensive_frequency_type === 'specific_days' ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {WEEKDAY_OPTIONS.map((day) => {
                  const checked = form.intensive_frequency_days.includes(
                    day.value,
                  );
                  return (
                    <label
                      key={day.value}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors ${
                        checked
                          ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                          : 'border-[#CBD5E1] bg-white text-[#334155]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setForm((prev) => ({
                            ...prev,
                            intensive_frequency_days: toggleDay(
                              prev.intensive_frequency_days,
                              day.value,
                            ),
                          }))
                        }
                        className="h-4 w-4 accent-[#0F766E]"
                      />
                      <span>{day.label}</span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="mt-3 text-xs text-[#475569]">
                Pasien diingatkan setiap hari selama fase intensif.
              </p>
            )}

            {fieldErrors.intensive_frequency_days ? (
              <p className="mt-2 text-xs font-semibold text-[#B91C1C]">
                {fieldErrors.intensive_frequency_days}
              </p>
            ) : null}
          </fieldset>

          <fieldset className="rounded-2xl border border-[#CBD5E1] bg-white p-4 sm:p-5">
            <legend className="px-2 text-sm font-extrabold text-[#0F766E]">
              Fase Lanjutan (Hari{' '}
              {Number.isFinite(parsedIntensive) ? parsedIntensive + 1 : 61} s.d.{' '}
              {Number.isFinite(parsedDuration) ? parsedDuration : 180})
            </legend>

            <div className="mt-2 flex flex-wrap gap-3">
              <label className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 text-sm font-semibold text-[#0F172A]">
                <input
                  type="radio"
                  name={`continuation-freq-${patientId}`}
                  value="daily"
                  checked={form.continuation_frequency_type === 'daily'}
                  onChange={() =>
                    setForm((prev) => ({
                      ...prev,
                      continuation_frequency_type: 'daily',
                    }))
                  }
                  className="h-4 w-4 accent-[#0F766E]"
                />
                <span>Setiap Hari</span>
              </label>

              <label className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 text-sm font-semibold text-[#0F172A]">
                <input
                  type="radio"
                  name={`continuation-freq-${patientId}`}
                  value="specific_days"
                  checked={form.continuation_frequency_type === 'specific_days'}
                  onChange={() =>
                    setForm((prev) => ({
                      ...prev,
                      continuation_frequency_type: 'specific_days',
                    }))
                  }
                  className="h-4 w-4 accent-[#0F766E]"
                />
                <span>Hari Tertentu</span>
              </label>
            </div>

            {form.continuation_frequency_type === 'specific_days' ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {WEEKDAY_OPTIONS.map((day) => {
                  const checked = form.continuation_frequency_days.includes(
                    day.value,
                  );
                  return (
                    <label
                      key={day.value}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors ${
                        checked
                          ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                          : 'border-[#CBD5E1] bg-white text-[#334155]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setForm((prev) => ({
                            ...prev,
                            continuation_frequency_days: toggleDay(
                              prev.continuation_frequency_days,
                              day.value,
                            ),
                          }))
                        }
                        className="h-4 w-4 accent-[#0F766E]"
                      />
                      <span>{day.label}</span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="mt-3 text-xs text-[#475569]">
                Pasien diingatkan setiap hari selama fase lanjutan.
              </p>
            )}

            {fieldErrors.continuation_frequency_days ? (
              <p className="mt-2 text-xs font-semibold text-[#B91C1C]">
                {fieldErrors.continuation_frequency_days}
              </p>
            ) : null}
          </fieldset>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor={`puskesmas-name-${patientId}`}
              className="block text-sm font-bold text-[#0F172A]"
            >
              Nama Puskesmas Rujukan
            </label>
            <input
              id={`puskesmas-name-${patientId}`}
              type="text"
              value={form.puskesmas_name}
              aria-invalid={Boolean(fieldErrors.puskesmas_name)}
              aria-describedby={
                fieldErrors.puskesmas_name
                  ? `puskesmas-name-error-${patientId}`
                  : undefined
              }
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  puskesmas_name: event.target.value,
                }))
              }
              placeholder="Contoh: Puskesmas Tarogong"
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#94A3B8] bg-white px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
            />
            {fieldErrors.puskesmas_name ? (
              <p
                id={`puskesmas-name-error-${patientId}`}
                role="alert"
                className="mt-1 text-xs font-semibold text-[#B91C1C]"
              >
                {fieldErrors.puskesmas_name}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={`puskesmas-phone-${patientId}`}
              className="block text-sm font-bold text-[#0F172A]"
            >
              Nomor Telepon Puskesmas
            </label>
            <input
              id={`puskesmas-phone-${patientId}`}
              type="tel"
              value={form.puskesmas_phone}
              aria-invalid={Boolean(fieldErrors.puskesmas_phone)}
              aria-describedby={
                fieldErrors.puskesmas_phone
                  ? `puskesmas-phone-error-${patientId}`
                  : undefined
              }
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  puskesmas_phone: event.target.value,
                }))
              }
              placeholder="Contoh: 0262123456"
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#94A3B8] bg-white px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
            />
            {fieldErrors.puskesmas_phone ? (
              <p
                id={`puskesmas-phone-error-${patientId}`}
                role="alert"
                className="mt-1 text-xs font-semibold text-[#B91C1C]"
              >
                {fieldErrors.puskesmas_phone}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={`puskesmas-maps-${patientId}`}
              className="block text-sm font-bold text-[#0F172A]"
            >
              Tautan Peta Puskesmas (Opsional)
            </label>
            <input
              id={`puskesmas-maps-${patientId}`}
              type="url"
              value={form.puskesmas_maps_url}
              aria-invalid={Boolean(fieldErrors.puskesmas_maps_url)}
              aria-describedby={
                fieldErrors.puskesmas_maps_url
                  ? `puskesmas-maps-error-${patientId}`
                  : undefined
              }
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  puskesmas_maps_url: event.target.value,
                }))
              }
              placeholder="https://maps.google.com/?q=..."
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#94A3B8] bg-white px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
            />
            {fieldErrors.puskesmas_maps_url ? (
              <p
                id={`puskesmas-maps-error-${patientId}`}
                role="alert"
                className="mt-1 text-xs font-semibold text-[#B91C1C]"
              >
                {fieldErrors.puskesmas_maps_url}
              </p>
            ) : null}
          </div>
        </div>

        <div>
          <label
            htmlFor={`doctor-notes-${patientId}`}
            className="block text-sm font-bold text-[#0F172A]"
          >
            Catatan Dokter untuk Pasien & PMO
          </label>
          <textarea
            id={`doctor-notes-${patientId}`}
            rows={3}
            value={form.doctor_notes}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, doctor_notes: event.target.value }))
            }
            placeholder="Contoh: Minum obat 1 jam sebelum sarapan. Jika mual berat, hubungi Puskesmas."
            className="mt-1.5 w-full rounded-xl border border-[#94A3B8] bg-white px-3.5 py-3 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
          />
          {fieldErrors.doctor_notes ? (
            <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
              {fieldErrors.doctor_notes}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E2E8F0] pt-4">
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-6 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#115E59] disabled:opacity-70"
          >
            {isSaving ? (
              <>
                <Loader2
                  className="h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                <span>Menyimpan Jadwal...</span>
              </>
            ) : (
              <span>Simpan Jadwal</span>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
