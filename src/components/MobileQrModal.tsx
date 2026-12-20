import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Smartphone, X } from 'lucide-react';

interface MobileQrCardProps {
  compact?: boolean;
}

export function MobileQrCard({ compact = false }: MobileQrCardProps) {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const currentUrl =
    typeof window !== 'undefined' ? window.location.origin : '';
  const isDevPreview = currentUrl.includes('ais-dev-');

  useEffect(() => {
    if (!currentUrl) return;
    let active = true;
    QRCode.toDataURL(currentUrl, {
      width: compact ? 280 : 220,
      margin: 3,
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((dataUrl) => {
        if (active) setQrUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [currentUrl, compact]);

  const handleCopy = () => {
    if (!currentUrl) return;
    navigator.clipboard
      .writeText(currentUrl)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  };

  return (
    <div
      className={
        compact
          ? 'flex flex-col items-center text-center'
          : 'flex flex-col items-center gap-5 sm:flex-row sm:items-start'
      }
    >
      <div className="shrink-0 rounded-2xl border border-[var(--border-strong)] bg-white p-3 shadow-md">
        {qrUrl ? (
          <img
            src={qrUrl}
            alt="QR code to open SV AI on mobile"
            className={compact ? 'h-48 w-48 sm:h-56 sm:w-56' : 'h-36 w-36 sm:h-40 sm:w-40'}
          />
        ) : (
          <div
            className={`flex items-center justify-center text-xs text-neutral-500 ${
              compact ? 'h-48 w-48 sm:h-56 sm:w-56' : 'h-36 w-36 sm:h-40 sm:w-40'
            }`}
          >
            Generating QR…
          </div>
        )}
      </div>

      <div className={compact ? 'mt-4 w-full space-y-3' : 'min-w-0 flex-1 space-y-3'}>
        <div className={compact ? 'text-center' : ''}>
          <div className="text-sm font-medium text-[var(--text-primary)]">
            Scan with your phone camera
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            Open the scanned link in <strong>Google Chrome</strong> (not an in-app camera browser) with cookies allowed.
            {isDevPreview
              ? ' If Google asks you to sign in, use the same Google account.'
              : ''}
          </p>
        </div>

        <div className="break-all rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[11px] font-[var(--font-mono)] text-[var(--text-secondary)]">
          {currentUrl}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold-text)] transition-colors hover:bg-[var(--accent-gold-hover)]"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Link copied' : 'Copy link'}
        </button>
      </div>
    </div>
  );
}

interface MobileQrModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileQrModal({ isOpen, onClose }: MobileQrModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Open SV AI on mobile"
      onClick={onClose}
    >
      <div
        className="sv-fade-in relative max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3.5 right-3.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          aria-label="Close QR dialog"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-4 flex items-center justify-center gap-2 text-[var(--accent-gold)]">
          <Smartphone className="h-5 w-5" />
          <h2 className="font-[var(--font-display)] text-base font-semibold tracking-wide">
            Open on Mobile
          </h2>
        </div>

        <MobileQrCard compact />
      </div>
    </div>
  );
}
