import React from 'react';

interface LogoProps {
  variant?: 'light' | 'dark';
  markOnly?: boolean;
  className?: string;
}

const RuangRtMarkSvg: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg
    viewBox="0 0 512 512"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <rect width="512" height="512" rx="112" fill="#3A6C5F" />
    <path
      d="M131 368V230L256 129L347 202"
      stroke="#F5F8F6"
      strokeWidth="41"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M381 262V368H219V291"
      stroke="#82CFAF"
      strokeWidth="41"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="256" cy="222" r="23" fill="#F0C26C" />
  </svg>
);

export const RukuninLogo: React.FC<LogoProps> = ({
  variant = 'light',
  markOnly = false,
  className = '',
}) => {
  const textColor = variant === 'dark' ? 'text-white' : 'text-[#173C35]';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${className}`}>
      {markOnly ? (
        <RuangRtMarkSvg className="w-9 h-9 rounded-lg shrink-0 shadow-xs" />
      ) : (
        <>
          <RuangRtMarkSvg
            className={`w-8 h-8 rounded-lg shrink-0 ${
              variant === 'dark' ? 'ring-1 ring-white/20' : 'ring-1 ring-[#E2E8F0]'
            }`}
          />
          <span className={`text-lg font-bold tracking-tight ${textColor}`}>
            RuangRT
          </span>
        </>
      )}
    </span>
  );
};
