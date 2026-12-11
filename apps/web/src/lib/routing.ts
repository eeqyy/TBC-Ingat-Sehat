import type { UserRole } from '@ingat-obat/shared';

const ROLE_DASHBOARD_PATHS: Readonly<Record<UserRole, string>> = {
  doctor: '/doctor',
  patient: '/patient',
  pmo: '/pmo',
};

const VALID_ROLES = new Set<UserRole>(['doctor', 'patient', 'pmo']);

/** Type guard verifying whether an unknown value is a valid UserRole. */
export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && VALID_ROLES.has(value as UserRole);
}

/** Resolves the home dashboard path for a given authenticated user role. */
export function getDashboardPathForRole(
  role: string | null | undefined,
): string | null {
  if (!isUserRole(role)) {
    return null;
  }
  return ROLE_DASHBOARD_PATHS[role];
}

/** Returns the required role if the pathname is a protected role route, otherwise null. */
export function isProtectedRoleRoute(pathname: string): UserRole | null {
  if (pathname === '/doctor' || pathname.startsWith('/doctor/')) {
    return 'doctor';
  }
  if (pathname === '/patient' || pathname.startsWith('/patient/')) {
    return 'patient';
  }
  if (pathname === '/pmo' || pathname.startsWith('/pmo/')) {
    return 'pmo';
  }
  return null;
}

/** Returns true for public authentication routes (/login, /register). */
export function isPublicAuthRoute(pathname: string): boolean {
  return (
    pathname === '/login' ||
    pathname.startsWith('/login/') ||
    pathname === '/register' ||
    pathname.startsWith('/register/')
  );
}

/** Validates an optional post-login redirect path against the authenticated user's role prefix. */
export function resolveSafeNextPath(
  nextPath: string | null | undefined,
  role: UserRole,
): string {
  const defaultPath = ROLE_DASHBOARD_PATHS[role];
  if (!nextPath || !nextPath.startsWith('/') || nextPath.startsWith('//')) {
    return defaultPath;
  }
  const targetRole = isProtectedRoleRoute(nextPath);
  if (targetRole === role) {
    return nextPath;
  }
  return defaultPath;
}
