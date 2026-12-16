import React from 'react';

interface LogoProps {
  variant?: 'light' | 'dark';
  markOnly?: boolean;
  className?: string;
}

export const RukuninLogo: React.FC<LogoProps> = ({
  variant = 'light',
  markOnly = false,
  className = '',
}) => {
  const textColor = variant === 'dark' ? 'text-white' : 'text-[#173C35]';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${className}`}>
      {markOnly ? (
        <img
          src="/logo-rukunin.png"
          alt="Rukunin"
          className="w-9 h-9 rounded-lg object-cover bg-white shrink-0"
        />
      ) : (
        <>
          <img
            src="/logo-mark.png"
            alt=""
            aria-hidden="true"
            className={`w-8 h-8 rounded-lg object-cover bg-white shrink-0 ${
              variant === 'dark' ? 'border border-white/20' : 'border border-[#E2E8F0]'
            }`}
          />
          <span className={`text-lg font-bold tracking-tight ${textColor}`}>
            Rukunin
          </span>
        </>
      )}
    </span>
  );
};
