import type { UserRole } from '@ingat-obat/shared';

const VALID_ROLES = new Set<UserRole>(['doctor', 'patient', 'pmo']);
const DEFAULT_WEB_URL = 'https://ingat-obat-ten.vercel.app';

/** Type guard verifying whether an unknown value is a valid UserRole. */
export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && VALID_ROLES.has(value as UserRole);
}

/** Resolves the initial Expo Router path for an authenticated role (or login when signed out). */
export function getInitialRouteForRole(
  role: UserRole | null | undefined,
): string {
  switch (role) {
    case 'patient':
      return '/(patient)';
    case 'pmo':
      return '/(pmo)';
    case 'doctor':
      return '/doctor-redirect';
    default:
      return '/(auth)/login';
  }
}

/** Resolves the Doctor Web Dashboard URL from EXPO_PUBLIC_WEB_URL with a safe production fallback. */
export function getWebDoctorDashboardUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_WEB_URL ?? '').trim();
  const base = (configured || DEFAULT_WEB_URL).replace(/\/+$/, '');
  if (base.endsWith('/doctor')) {
    return base;
  }
  return `${base}/doctor`;
}
