import React, { useId } from 'react';

export default function BrandLogo({
  size = 'md', // 'sm' | 'md' | 'lg' | 'xl'
  theme = 'light', // 'light' | 'dark'
  showText = true,
  centered = false,
  badgeText = '',
  subtitle = '',
  className = '',
}) {
  const rawId = useId().replace(/:/g, '');
  const bgGradId = `hdBg_${rawId}`;
  const sheenGradId = `hdSheen_${rawId}`;

  const iconSizeClasses = {
    sm: 'w-8 h-8',
    md: 'w-9 h-9',
    lg: 'w-10 h-10',
    xl: 'w-11 h-11',
  };

  const iconPixelSizes = {
    sm: 32,
    md: 36,
    lg: 40,
    xl: 44,
  };

  const titleClasses = {
    sm: 'text-sm sm:text-base',
    md: 'text-base',
    lg: 'text-lg sm:text-xl',
    xl: 'text-xl',
  };

  const pxSize = iconPixelSizes[size] || iconPixelSizes.md;
  const isDark = theme === 'dark';

  return (
    <div
      className={`inline-flex ${
        centered ? 'flex-col items-center text-center space-y-1.5' : 'items-center space-x-2.5'
      } ${className}`}
    >
      {/* Custom Geometric Enterprise Vector Mark */}
      <div
        style={{ width: `${pxSize}px`, height: `${pxSize}px` }}
        className={`${
          iconSizeClasses[size] || iconSizeClasses.md
        } flex-shrink-0 rounded-xl shadow-sm select-none`}
      >
        <svg
          width={pxSize}
          height={pxSize}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full block"
          aria-label="HelpDesk Enterprise Logo"
        >
          <defs>
            <linearGradient id={bgGradId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1E3A8A" />
              <stop offset="52%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
            <linearGradient id={sheenGradId} x1="12" y1="8" x2="46" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${bgGradId})`} />
          <rect
            x="3"
            y="3"
            width="58"
            height="58"
            rx="15"
            stroke={`url(#${sheenGradId})`}
            strokeWidth="2"
          />
          <path
            d="M16 31C16 21.6112 23.1634 14 32 14C40.8366 14 48 21.6112 48 31"
            stroke="#BAE6FD"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <rect x="19" y="25" width="6.5" height="22" rx="3.25" fill="#FFFFFF" />
          <rect x="38.5" y="25" width="6.5" height="22" rx="3.25" fill="#FFFFFF" />
          <rect x="22" y="33" width="20" height="6" rx="3" fill="#FFFFFF" />
          <rect x="12.5" y="28" width="4.5" height="11" rx="2.25" fill="#7DD3FC" />
          <rect x="47" y="28" width="4.5" height="11" rx="2.25" fill="#7DD3FC" />
          <path
            d="M48 38.5C48 44.5 43.2 48.5 36.5 48.5"
            stroke="#BAE6FD"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="34" cy="48.5" r="4.2" fill="#10B981" stroke="#0F172A" strokeWidth="1.6" />
        </svg>
      </div>

      {showText && (
        <div className={centered ? 'text-center' : 'min-w-0 truncate'}>
          <div
            className={`font-extrabold tracking-tight leading-tight flex items-center ${
              centered ? 'justify-center' : ''
            } gap-1.5 ${titleClasses[size] || titleClasses.md} ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            <span>HelpDesk</span>
            {badgeText ? (
              <span
                className={`text-[10px] sm:text-xs font-extrabold px-1.5 py-0.5 rounded-md tracking-wider uppercase ${
                  isDark
                    ? 'bg-primary-500/25 text-sky-300 border border-sky-400/30'
                    : 'bg-primary-50 text-primary-700 border border-primary-200'
                }`}
              >
                {badgeText}
              </span>
            ) : (
              <span className={isDark ? 'text-sky-400' : 'text-primary-600'}>Enterprise</span>
            )}
          </div>
          {subtitle && (
            <span
              className={`block ${
                centered ? 'text-xs sm:text-sm mt-1' : 'text-[10px] leading-none mt-0.5 truncate'
              } ${isDark ? 'text-slate-400' : 'text-slate-500'}`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
