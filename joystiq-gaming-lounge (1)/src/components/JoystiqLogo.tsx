import { useState } from 'react';

interface JoystiqLogoProps {
  hasCustomLogo: boolean;
  logoVersion: number;
  customLogoDataUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const OFFICIAL_TRANSPARENT_LOGO = '/assets/joystiq-logo-transparent.png';

export function JoystiqLogo({
  hasCustomLogo,
  logoVersion,
  customLogoDataUrl,
  size = 'md',
}: JoystiqLogoProps) {
  const [customFailed, setCustomFailed] = useState(false);

  const heightClass =
    size === 'xl'
      ? 'h-32 sm:h-36'
      : size === 'lg'
        ? 'h-20 sm:h-24'
        : size === 'sm'
          ? 'h-10 sm:h-12'
          : 'h-14 sm:h-16';

  const src =
    hasCustomLogo && customLogoDataUrl && !customFailed
      ? customLogoDataUrl
      : OFFICIAL_TRANSPARENT_LOGO;

  return (
    <img
      src={src}
      alt="JOYSTIQ Gaming Café"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (hasCustomLogo && !customFailed) {
          setCustomFailed(true);
        }
      }}
      className={`${heightClass} w-auto object-contain select-none shrink-0`}
    />
  );
}
