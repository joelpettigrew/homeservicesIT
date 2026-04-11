import React from 'react';
import logoImg from '../homeservicesIT.png';

export const HomeServicesITLogo: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  const dimensions = {
    sm: 'w-10 h-10',
    md: 'w-20 h-20',
    lg: 'w-48 h-48'
  };

  const borderRadius = {
    sm: 'rounded-xl',
    md: 'rounded-[1.5rem]',
    lg: 'rounded-[3rem]'
  };

  return (
    <div className={`${dimensions[size]} ${borderRadius[size]} flex items-center justify-center overflow-hidden relative shadow-xl bg-white`}>
      <img 
        src={logoImg} 
        alt="HomeServicesIT Logo" 
        className="w-full h-full object-contain scale-[4.5]"
        referrerPolicy="no-referrer"
      />
    </div>
  );
};

export const HomeServicesITText: React.FC<{ size?: 'sm' | 'md' | 'lg', light?: boolean }> = ({ size = 'md', light = false }) => {
  const textSizes = {
    sm: 'text-2xl',
    md: 'text-5xl',
    lg: 'text-7xl'
  };

  return (
    <div className={`${textSizes[size]} font-black tracking-tight flex items-center gap-0.5`}>
      <span className={light ? 'text-white' : 'text-slate-900'}>HomeServices</span>
      <span className="text-brand-muted">IT</span>
    </div>
  );
};
