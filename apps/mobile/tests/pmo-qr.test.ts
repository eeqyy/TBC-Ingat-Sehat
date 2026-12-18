import { describe, expect, it } from 'vitest';
import { resolvePmoInviteInput } from '../src/services/pmo-data';
import { handlePmoQrScan } from '../src/services/qr-handler';

describe('handlePmoQrScan', () => {
  it('accepts valid patient invite QR payloads and normalizes invite code', () => {
    expect(handlePmoQrScan('ingatobat:invite:ABC123')).toEqual({
      ok: true,
      inviteCode: 'ABC123',
    });

    expect(handlePmoQrScan('  ingatobat:invite:ab23cd  ')).toEqual({
      ok: true,
      inviteCode: 'AB23CD',
    });
  });

  it('rejects patient card QR, PMO account QR, malformed invite codes, and arbitrary strings with friendly Indonesian copy', () => {
    const patientResult = handlePmoQrScan('ingatobat:patient:IO-123456');
    expect(patientResult.ok).toBe(false);
    if (!patientResult.ok) {
      expect(patientResult.message.length).toBeGreaterThan(10);
      expect(patientResult.message).not.toContain('—');
    }

    const pmoResult = handlePmoQrScan('ingatobat:pmo:pmo@example.com');
    expect(pmoResult.ok).toBe(false);
    if (!pmoResult.ok) {
      expect(pmoResult.message.length).toBeGreaterThan(10);
      expect(pmoResult.message).not.toContain('—');
    }

    const shortInviteResult = handlePmoQrScan('ingatobat:invite:AB12');
    expect(shortInviteResult.ok).toBe(false);
    if (!shortInviteResult.ok) {
      expect(shortInviteResult.message.length).toBeGreaterThan(10);
      expect(shortInviteResult.message).not.toContain('—');
    }

    const urlResult = handlePmoQrScan('https://example.com');
    expect(urlResult.ok).toBe(false);
    if (!urlResult.ok) {
      expect(urlResult.message.length).toBeGreaterThan(10);
      expect(urlResult.message).not.toContain('—');
    }

    const emptyResult = handlePmoQrScan('   ');
    expect(emptyResult.ok).toBe(false);
    if (!emptyResult.ok) {
      expect(emptyResult.message).not.toContain('—');
    }
  });
});

describe('resolvePmoInviteInput', () => {
  it('normalizes 6-character referral codes and invite QR payloads', () => {
    expect(resolvePmoInviteInput(' abc234 ')).toEqual({
      ok: true,
      inviteCode: 'ABC234',
    });
    expect(resolvePmoInviteInput('ingatobat:invite:xyz789')).toEqual({
      ok: true,
      inviteCode: 'XYZ789',
    });
  });

  it('rejects empty, short, or non-invite QR inputs cleanly', () => {
    const emptyRes = resolvePmoInviteInput('   ');
    expect(emptyRes.ok).toBe(false);

    const shortRes = resolvePmoInviteInput('AB12');
    expect(shortRes.ok).toBe(false);

    const patientQrRes = resolvePmoInviteInput('ingatobat:patient:IO-999999');
    expect(patientQrRes.ok).toBe(false);
  });
});
