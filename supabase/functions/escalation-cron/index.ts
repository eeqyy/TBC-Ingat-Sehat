// Pulih (Pendamping Untuk Literasi dan Informasi Harian) — Server-side Escalation Cron (Supabase Edge Function / Deno)
// Invokes public.evaluate_medication_schedules() using SUPABASE_SERVICE_ROLE_KEY
// so minute-15 reminders, minute-30 PMO escalations, and midnight WIB missed closures
// still run even when the patient's phone is powered off or offline.
//
// Authentication: validates dedicated `x-cron-secret` header against `CRON_SECRET`
// (failing closed if `CRON_SECRET` is unset) so it does not collide with Supabase's
// Edge Function JWT verification on the `Authorization` header.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const JSON_HEADERS = {
  'Content-Type': 'application/json',
};

function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  if (aBytes.length !== bBytes.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < aBytes.length; i += 1) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return new Response(
      JSON.stringify({ ok: false, error: 'Method not allowed' }),
      { status: 405, headers: JSON_HEADERS },
    );
  }

  const cronSecret = Deno.env.get('CRON_SECRET')?.trim();
  if (!cronSecret) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'CRON_SECRET environment variable is required',
      }),
      { status: 500, headers: JSON_HEADERS },
    );
  }

  const providedSecret = req.headers.get('x-cron-secret')?.trim() ?? '';
  if (!providedSecret || !timingSafeEqual(providedSecret, cronSecret)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Unauthorized' }),
      { status: 401, headers: JSON_HEADERS },
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable',
      }),
      { status: 500, headers: JSON_HEADERS },
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data, error } = await supabase.rpc('evaluate_medication_schedules');

  if (error) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: error.message,
      }),
      { status: 500, headers: JSON_HEADERS },
    );
  }

  return new Response(
    JSON.stringify({
      ok: true,
      result: data,
    }),
    { status: 200, headers: JSON_HEADERS },
  );
});
