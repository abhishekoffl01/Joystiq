import { useId, useState } from 'react';

interface LogoLoaderProps {
  variant?: 'fullscreen' | 'overlay' | 'inline';
  hasCustomLogo?: boolean;
  customLogoDataUrl?: string | null;
  errorMessage?: string | null;
  onRetry?: () => void;
}

const OFFICIAL_TRANSPARENT_LOGO = '/assets/joystiq-logo-transparent.png';

export function LogoLoader({
  variant = 'fullscreen',
  hasCustomLogo = false,
  customLogoDataUrl = null,
  errorMessage = null,
  onRetry,
}: LogoLoaderProps) {
  const gradientId = useId();
  const [customFailed, setCustomFailed] = useState(false);

  const logoSrc =
    hasCustomLogo && customLogoDataUrl && !customFailed
      ? customLogoDataUrl
      : OFFICIAL_TRANSPARENT_LOGO;

  const isCompact = variant === 'inline';

  const containerClass =
    variant === 'overlay'
      ? 'fixed inset-0 z-[100] bg-[#090912]/85 backdrop-blur-md flex flex-col items-center justify-center p-6'
      : variant === 'fullscreen'
        ? 'min-h-screen bg-[#090912] flex flex-col items-center justify-center p-6'
        : 'w-full py-12 flex flex-col items-center justify-center';

  const ringSizeClass = isCompact ? 'w-28 h-28 sm:w-32 sm:h-32' : 'w-44 h-44 sm:w-52 sm:h-52';

  return (
    <div role="status" aria-live="polite" aria-label="JOYSTIQ connecting" className={containerClass}>
      <div className={`relative ${ringSizeClass} flex items-center justify-center`}>
        {/* Subtle ambient brand glow */}
        <div
          aria-hidden="true"
          className="absolute inset-3 rounded-full bg-gradient-to-tr from-[#00D4FF]/20 via-[#6366F1]/15 to-[#E040FB]/20 blur-2xl"
        />

        {/* Circular loading ring orbiting around the logo */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className="absolute inset-0 w-full h-full animate-[spin_1.15s_linear_infinite]"
        >
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00D4FF" />
              <stop offset="55%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#E040FB" />
            </linearGradient>
          </defs>
          <circle
            cx="60"
            cy="60"
            r="55"
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="3"
          />
          <circle
            cx="60"
            cy="60"
            r="55"
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="115 240"
          />
        </svg>

        {/* Centered JOYSTIQ logo */}
        <img
          src={logoSrc}
          alt="JOYSTIQ Gaming Café"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            if (hasCustomLogo && !customFailed) {
              setCustomFailed(true);
            }
          }}
          className="relative z-10 max-w-[74%] max-h-[74%] w-auto h-auto object-contain select-none drop-shadow-[0_0_18px_rgba(0,212,255,0.22)]"
        />
      </div>

      {onRetry && (
        <div className="mt-6 flex flex-col items-center gap-3 max-w-sm text-center">
          {errorMessage && (
            <p className="text-xs text-slate-400 break-words leading-relaxed">{errorMessage}</p>
          )}
          <button
            type="button"
            onClick={onRetry}
            className="rounded-full border border-white/[0.14] bg-white/[0.06] px-5 py-2 text-xs font-semibold text-white hover:border-[#00D4FF]/60 hover:bg-[#00D4FF]/15 transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
