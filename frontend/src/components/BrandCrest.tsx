import React from 'react';

interface Props {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeMap = {
  sm: 'h-12 w-auto',
  md: 'h-20 w-auto',
  lg: 'h-32 md:h-40 w-auto',
  xl: 'h-40 md:h-52 w-auto',
};

export const BrandCrest: React.FC<Props> = ({ size = 'md', className = '' }) => {
  return (
    <img
      src="/assets/crest.png"
      alt="GDGoC LDCE Christmas x Hogwarts Official Crest"
      className={`${sizeMap[size]} object-contain drop-shadow-[0_6px_14px_rgba(50,26,18,0.4)] select-none ${className}`}
      draggable={false}
    />
  );
};
