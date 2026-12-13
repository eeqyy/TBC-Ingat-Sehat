'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode } from 'lucide-react';

export interface QrDisplayProps {
  payload: string;
  label: string;
  sublabel?: string;
  size?: number;
  showCopyButton?: boolean;
}

/** Renders an accessible QR code image from an official INGAT OBAT payload with text fallback and copy action. */
export function QrDisplay({
  payload,
  label,
  sublabel,
  size = 192,
  showCopyButton = true,
}: QrDisplayProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setHasError(false);

    if (!payload.trim()) {
      setDataUrl(null);
      setHasError(true);
      return;
    }

    void QRCode.toDataURL(payload, {
      width: size,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setDataUrl(url);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDataUrl(null);
          setHasError(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [payload, size]);

  async function handleCopy() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Clipboard unavailable in restricted context
    }
  }

  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#CBD5E1] bg-white p-4 text-center">
      <div className="text-sm font-bold text-[#0F172A]">{label}</div>
      {sublabel ? (
        <p className="text-xs text-[#334155]">{sublabel}</p>
      ) : null}

      <div className="flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white p-3">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`Kode QR ${label}`}
            width={size}
            height={size}
            className="h-auto w-auto rounded-lg"
          />
        ) : (
          <div
            style={{ width: size, height: size }}
            className="flex flex-col items-center justify-center gap-2 rounded-lg bg-[#F8FAFC] p-4 text-[#334155]"
          >
            <QrCode className="h-8 w-8 text-[#0F766E]" aria-hidden="true" />
            <span className="text-xs font-medium">
              {hasError
                ? 'Kode QR tidak dapat dirender. Gunakan kode teks di bawah.'
                : 'Menyiapkan kode QR...'}
            </span>
          </div>
        )}
      </div>

      <code className="max-w-full break-all rounded-lg bg-[#F8FAFC] px-3 py-1.5 font-mono text-xs font-semibold text-[#334155]">
        {payload}
      </code>

      {showCopyButton ? (
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-bold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <span>Kode Tersalin</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Salin Kode QR</span>
            </>
          )}
        </button>
      ) : null}
    </div>
  );
}
