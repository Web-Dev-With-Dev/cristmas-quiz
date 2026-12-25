import React from 'react';
import { Crown, Flame, Shield, Sparkles } from 'lucide-react';

interface HouseBannerProps {
  slug: string;
  name?: string;
  count?: number;
  score?: number;
  compact?: boolean;
  delay?: number;
}

const HOUSE_STYLES: Record<
  string,
  { bg: string; accent: string; text: string; motto: string; icon: React.ReactNode }
> = {
  GRYFFINDOR: {
    bg: 'linear-gradient(180deg, #7A141D 0%, #650F16 65%, #380B0B 100%)',
    accent: '#C69B47',
    text: '#FFF1D0',
    motto: 'Courage',
    icon: <Flame className="w-6 h-6" />,
  },
  SLYTHERIN: {
    bg: 'linear-gradient(180deg, #1E513F 0%, #163D30 65%, #0D261E 100%)',
    accent: '#C0C5CE',
    text: '#FFF1D0',
    motto: 'Ambition',
    icon: <Sparkles className="w-6 h-6" />,
  },
  HUFFLEPUFF: {
    bg: 'linear-gradient(180deg, #D9AC4A 0%, #C69B47 65%, #8F6B24 100%)',
    accent: '#321A12',
    text: '#321A12',
    motto: 'Loyalty',
    icon: <Shield className="w-6 h-6" />,
  },
  RAVENCLAW: {
    bg: 'linear-gradient(180deg, #1E4063 0%, #152E48 65%, #0D1E30 100%)',
    accent: '#C69B47',
    text: '#FFF1D0',
    motto: 'Wisdom',
    icon: <Crown className="w-6 h-6" />,
  },
};

export const HouseBanner: React.FC<HouseBannerProps> = ({
  slug,
  name,
  count,
  score,
  compact = false,
  delay = 0,
}) => {
  const key = slug.toUpperCase();
  const style = HOUSE_STYLES[key] || HOUSE_STYLES.GRYFFINDOR;
  const displayName = name || key.charAt(0) + key.slice(1).toLowerCase();

  return (
    <div
      className="animate-sway flex flex-col items-center"
      style={{ animationDelay: `${delay}s` }}
    >
      {/* Hanging rod ring */}
      <div className="w-full h-2 rounded-full bg-gradient-to-r from-dark-brown via-gold to-dark-brown shadow-md z-10" />
      <div
        className={`house-banner-clip relative flex flex-col items-center justify-between text-center shadow-xl ${
          compact ? 'w-24 sm:w-28 h-32 px-2 pt-3 pb-6' : 'w-28 sm:w-36 md:w-40 h-44 sm:h-52 px-3 pt-4 pb-9'
        }`}
        style={{
          background: style.bg,
          color: style.text,
          borderLeft: `2px solid ${style.accent}`,
          borderRight: `2px solid ${style.accent}`,
        }}
      >
        <div
          className="rounded-full p-2 border-2 mb-1"
          style={{ borderColor: style.accent, backgroundColor: 'rgba(0,0,0,0.18)' }}
        >
          {style.icon}
        </div>
        <div>
          <p className={`font-display font-bold tracking-wide leading-tight ${compact ? 'text-xs' : 'text-sm sm:text-base'}`}>
            {displayName}
          </p>
          {!compact && (
            <p className="font-serif italic text-xs opacity-85 mt-0.5">{style.motto}</p>
          )}
        </div>
        {count !== undefined && (
          <div className="font-ui text-xs font-semibold px-2 py-0.5 rounded-full bg-black/25">
            {count} {count === 1 ? 'wizard' : 'wizards'}
          </div>
        )}
        {score !== undefined && (
          <div className="font-display text-sm font-bold px-2 py-0.5 rounded bg-black/25">
            {score.toFixed(1)} pts
          </div>
        )}
      </div>
    </div>
  );
};

export const HouseBadge: React.FC<{ slug?: string | null; name?: string | null }> = ({ slug, name }) => {
  if (!slug && !name) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-ui font-semibold border border-gold bg-cream text-dark-brown">
        Independent
      </span>
    );
  }
  const key = (slug || name || '').toUpperCase();
  const s = HOUSE_STYLES[key] || HOUSE_STYLES.GRYFFINDOR;
  return (
    <span
      className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-ui font-bold tracking-wide border shadow-sm"
      style={{ background: s.bg, color: s.text, borderColor: s.accent }}
    >
      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.accent }} />
      {name || key}
    </span>
  );
};
