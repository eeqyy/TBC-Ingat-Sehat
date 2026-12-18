import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockRefresh = vi.fn();
const mockSignUp = vi.fn();
const mockSignInWithPassword = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    refresh: mockRefresh,
  }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createBrowserSupabaseClient: () => ({
    auth: {
      signUp: mockSignUp,
      signInWithPassword: mockSignInWithPassword,
    },
  }),
}));

import RegisterPage from './page';

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('only renders Pasien and PMO role options and never exposes Dokter', () => {
    render(<RegisterPage />);

    expect(screen.getByRole('radio', { name: /pasien/i })).toBeInTheDocument();
    expect(
      screen.getByRole('radio', { name: /pmo/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('radio', { name: /dokter/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/daftar sebagai dokter/i)).not.toBeInTheDocument();
  });

  it('requires 16-digit NIK when Pasien is selected and hides NIK when PMO is selected', async () => {
    const user = userEvent.setup();
    render(<RegisterPage />);

    // Default role is patient: NIK field is visible and required
    expect(screen.getByLabelText(/nik \(16 digit\)/i)).toBeInTheDocument();

    // Switch to PMO: NIK field disappears
    await user.click(screen.getByRole('radio', { name: /pmo/i }));
    expect(screen.queryByLabelText(/nik \(16 digit\)/i)).not.toBeInTheDocument();

    // Switch back to Pasien: NIK field reappears
    await user.click(screen.getByRole('radio', { name: /pasien/i }));
    expect(screen.getByLabelText(/nik \(16 digit\)/i)).toBeInTheDocument();
  });

  it('shows a friendly validation error when Pasien submits NIK shorter than 16 digits', async () => {
    const user = userEvent.setup();
    render(<RegisterPage />);

    await user.type(screen.getByLabelText(/nama lengkap/i), 'Asep Sunandar');
    await user.type(screen.getByLabelText(/email/i), 'asep@example.com');
    await user.type(screen.getByLabelText(/nomor hp/i), '081234567890');
    await user.type(screen.getByLabelText(/nik \(16 digit\)/i), '12345');
    await user.type(screen.getByLabelText(/^kata sandi$/i), 'rahasia123');

    await user.click(screen.getByRole('button', { name: /buat akun/i }));

    expect(
      await screen.findByText(/nik pasien wajib diisi tepat 16 digit angka/i),
    ).toBeInTheDocument();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('registers patient directly and redirects to /patient without email verification', async () => {
    const user = userEvent.setup();
    mockSignUp.mockResolvedValue({
      data: {
        user: { id: 'user-patient-1' },
        session: { access_token: 'tok' },
      },
      error: null,
    });

    render(<RegisterPage />);

    await user.type(screen.getByLabelText(/nama lengkap/i), 'Asep Sunandar');
    await user.type(screen.getByLabelText(/email/i), 'asep@example.com');
    await user.type(screen.getByLabelText(/nomor hp/i), '081234567890');
    await user.type(
      screen.getByLabelText(/nik \(16 digit\)/i),
      '3205010101800001',
    );
    await user.type(screen.getByLabelText(/^kata sandi$/i), 'rahasia123');

    await user.click(screen.getByRole('button', { name: /buat akun/i }));

    await waitFor(() => {
      expect(mockSignUp).toHaveBeenCalledWith({
        email: 'asep@example.com',
        password: 'rahasia123',
        options: {
          data: {
            role: 'patient',
            full_name: 'Asep Sunandar',
            phone: '081234567890',
            nik: '3205010101800001',
            preferred_language: 'id',
          },
        },
      });
    });

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/patient');
    });
  });

  it('registers PMO without NIK and redirects directly to /pmo', async () => {
    const user = userEvent.setup();
    mockSignUp.mockResolvedValue({
      data: {
        user: { id: 'user-pmo-1' },
        session: { access_token: 'tok' },
      },
      error: null,
    });

    render(<RegisterPage />);

    await user.click(screen.getByRole('radio', { name: /pmo/i }));
    await user.type(screen.getByLabelText(/nama lengkap/i), 'Siti Aminah');
    await user.type(screen.getByLabelText(/email/i), 'siti@example.com');
    await user.type(screen.getByLabelText(/nomor hp/i), '081298765432');
    await user.type(screen.getByLabelText(/^kata sandi$/i), 'rahasia123');

    await user.click(screen.getByRole('button', { name: /buat akun/i }));

    await waitFor(() => {
      expect(mockSignUp).toHaveBeenCalledWith({
        email: 'siti@example.com',
        password: 'rahasia123',
        options: {
          data: {
            role: 'pmo',
            full_name: 'Siti Aminah',
            phone: '081298765432',
            nik: null,
            preferred_language: 'id',
          },
        },
      });
    });

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/pmo');
    });
  });

  it('falls back to signInWithPassword when signUp returns null session, and shows guidance if session stays null', async () => {
    const user = userEvent.setup();
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: { id: 'user-patient-2' },
        session: null,
      },
      error: null,
    });
    mockSignInWithPassword.mockResolvedValueOnce({
      data: {
        user: null,
        session: null,
      },
      error: { message: 'Email not confirmed' },
    });

    render(<RegisterPage />);

    await user.type(screen.getByLabelText(/nama lengkap/i), 'Budi Santoso');
    await user.type(screen.getByLabelText(/email/i), 'budi@example.com');
    await user.type(screen.getByLabelText(/nomor hp/i), '081234567891');
    await user.type(
      screen.getByLabelText(/nik \(16 digit\)/i),
      '3205010101800002',
    );
    await user.type(screen.getByLabelText(/^kata sandi$/i), 'rahasia123');

    await user.click(screen.getByRole('button', { name: /buat akun/i }));

    await waitFor(() => {
      expect(mockSignInWithPassword).toHaveBeenCalledWith({
        email: 'budi@example.com',
        password: 'rahasia123',
      });
    });

    expect(
      await screen.findByText(/konfirmasi email di supabase sebelum masuk/i),
    ).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('redirects to dashboard when signUp returns null session but signInWithPassword succeeds', async () => {
    const user = userEvent.setup();
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: { id: 'user-pmo-2' },
        session: null,
      },
      error: null,
    });
    mockSignInWithPassword.mockResolvedValueOnce({
      data: {
        user: { id: 'user-pmo-2' },
        session: { access_token: 'tok-2' },
      },
      error: null,
    });

    render(<RegisterPage />);

    await user.click(screen.getByRole('radio', { name: /pmo/i }));
    await user.type(screen.getByLabelText(/nama lengkap/i), 'Dewi Lestari');
    await user.type(screen.getByLabelText(/email/i), 'dewi@example.com');
    await user.type(screen.getByLabelText(/nomor hp/i), '081234567892');
    await user.type(screen.getByLabelText(/^kata sandi$/i), 'rahasia123');

    await user.click(screen.getByRole('button', { name: /buat akun/i }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/pmo');
    });
  });
});
