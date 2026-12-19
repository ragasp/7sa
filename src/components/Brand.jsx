import React from 'react';

export function Mark({ size = 40, radius = 11 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="7SA">
      <rect width="64" height="64" rx={17} fill="#10201C" />
      <g stroke="#F4F1E6" strokeLinecap="round">
        <path d="M15 22h22" strokeWidth="4.4" />
        <path d="M15 32h15" strokeWidth="4.4" strokeOpacity=".62" />
        <path d="M15 42h9" strokeWidth="4.4" strokeOpacity=".34" />
      </g>
      <circle cx="45" cy="22" r="6" fill="#D9603B" />
    </svg>
  );
}

export function Logo({ size = 40, dark = false, compact = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <Mark size={size} />
      {!compact && (
        <div
          className="text-[26px] font-extrabold leading-[1.2] tracking-[-0.02em]"
          style={{ color: dark ? '#F4F1E6' : '#10201C' }}
        >
          7SA
        </div>
      )}
    </div>
  );
}

export function WordmarkUnderline({ children }) {
  return <span className="underline-chalk px-0.5">{children}</span>;
}
