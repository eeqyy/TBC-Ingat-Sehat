// @vitest-environment node
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockGetUser, mockProfileMaybeSingle, mockHasSupabaseEnv } = vi.hoisted(
  () => ({
    mockGetUser: vi.fn(),
    mockProfileMaybeSingle: vi.fn(),
    mockHasSupabaseEnv: vi.fn(),
  }),
);

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mockProfileMaybeSingle,
        }),
      }),
    }),
  }),
}));

vi.mock('@/lib/supabase/env', () => ({
  hasSupabaseEnv: mockHasSupabaseEnv,
  getSupabaseEnv: () => ({
    url: 'https://example.supabase.co',
    anonKey: 'anon-key',
  }),
}));

import { middleware } from '@/middleware';

describe('middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasSupabaseEnv.mockReturnValue(true);
    mockGetUser.mockResolvedValue({ data: { user: null } });
    mockProfileMaybeSingle.mockResolvedValue({ data: null });
  });

  it('fails closed on protected routes when Supabase env is missing and clears existing query params', async () => {
    mockHasSupabaseEnv.mockReturnValue(false);

    for (const protectedPath of [
      'https://ingatobat.id/doctor?tab=active',
      'https://ingatobat.id/patient?foo=bar',
      'https://ingatobat.id/pmo?ref=123',
    ]) {
      const response = await middleware(new NextRequest(protectedPath));
      expect(response.status).toBe(307);
      const location = response.headers.get('location');
      expect(location).toBe('https://ingatobat.id/login?error=env_missing');
    }

    const publicResponse = await middleware(
      new NextRequest('https://ingatobat.id/login?next=%2Fpatient'),
    );
    expect(publicResponse.status).toBe(200);
    expect(publicResponse.headers.get('location')).toBeNull();
  });

  it('clears prior search params before redirecting unauthenticated users to /login?next=...', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });

    const response = await middleware(
      new NextRequest('https://ingatobat.id/patient/settings?error=stale&foo=1'),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      'https://ingatobat.id/login?next=%2Fpatient%2Fsettings',
    );
  });

  it('clears prior search params before redirecting to /login?error=profile_unavailable', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'u-1' } } });
    mockProfileMaybeSingle.mockResolvedValueOnce({ data: null });

    const response = await middleware(
      new NextRequest('https://ingatobat.id/doctor?next=%2Fpatient&tab=all'),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      'https://ingatobat.id/login?error=profile_unavailable',
    );
  });
});
