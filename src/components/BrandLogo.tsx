import React, { useState } from 'react';
import { DEFAULT_BRANDING, isValidLogoUrl, type BrandSettings } from '../shared/branding';

interface BrandLogoProps {
  branding: BrandSettings;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  branding,
  size = 'md',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const src = isValidLogoUrl(branding.logoUrl) ? branding.logoUrl : DEFAULT_BRANDING.logoUrl;

  // Reset error flag if logo URL changes
  React.useEffect(() => {
    setImgError(false);
  }, [src]);

  const heightPx =
    size === 'lg'
      ? Math.min(64, Math.max(40, branding.logoHeightPx + 12))
      : size === 'sm'
        ? Math.min(44, Math.max(24, branding.logoHeightPx - 8))
        : branding.logoHeightPx;

  const bgClass =
    branding.logoBg === 'white'
      ? 'bg-white px-2.5 py-1.5 rounded-lg'
      : branding.logoBg === 'black'
        ? 'bg-black px-2 py-1.5 rounded-lg'
        : '';

  if (imgError) {
    return (
      <div className={`inline-flex flex-col leading-none ${className}`}>
        <span className="font-display text-xl font-extrabold tracking-[0.14em] text-white">
          {branding.companyName}
        </span>
        <span className="text-[10px] tracking-[0.18em] text-slate-300 mt-1">
          {branding.companySubtitle}
        </span>
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center overflow-hidden ${bgClass} ${className}`}>
      <img
        src={src}
        alt={branding.companyName}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        style={{ height: `${heightPx}px` }}
        className="w-auto max-w-full object-contain block"
      />
    </div>
  );
};
