import { afterEach, describe, expect, it } from 'vitest';
import {
  getInitialRouteForRole,
  getWebDoctorDashboardUrl,
  isUserRole,
} from '../src/lib/routing';

describe('mobile role routing', () => {
  const originalWebUrl = process.env.EXPO_PUBLIC_WEB_URL;

  afterEach(() => {
    if (originalWebUrl === undefined) {
      delete process.env.EXPO_PUBLIC_WEB_URL;
    } else {
      process.env.EXPO_PUBLIC_WEB_URL = originalWebUrl;
    }
  });

  it('routes patient role to /(patient)', () => {
    expect(getInitialRouteForRole('patient')).toBe('/(patient)');
  });

  it('routes pmo role to /(pmo)', () => {
    expect(getInitialRouteForRole('pmo')).toBe('/(pmo)');
  });

  it('routes doctor role to /doctor-redirect', () => {
    expect(getInitialRouteForRole('doctor')).toBe('/doctor-redirect');
  });

  it('routes null role to /(auth)/login', () => {
    expect(getInitialRouteForRole(null)).toBe('/(auth)/login');
  });

  it('validates supported user roles safely', () => {
    expect(isUserRole('patient')).toBe(true);
    expect(isUserRole('pmo')).toBe(true);
    expect(isUserRole('doctor')).toBe(true);
    expect(isUserRole('admin')).toBe(false);
    expect(isUserRole(null)).toBe(false);
  });

  it('resolves doctor web dashboard URL with default and custom env', () => {
    delete process.env.EXPO_PUBLIC_WEB_URL;
    expect(getWebDoctorDashboardUrl()).toBe(
      'https://ingat-obat-ten.vercel.app/doctor',
    );

    process.env.EXPO_PUBLIC_WEB_URL = 'https://custom.ingatobat.id/';
    expect(getWebDoctorDashboardUrl()).toBe(
      'https://custom.ingatobat.id/doctor',
    );

    process.env.EXPO_PUBLIC_WEB_URL = 'https://custom.ingatobat.id/doctor/';
    expect(getWebDoctorDashboardUrl()).toBe(
      'https://custom.ingatobat.id/doctor',
    );
  });
});
