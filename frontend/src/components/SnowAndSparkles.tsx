import React, { useMemo } from 'react';

interface Props {
  lite?: boolean;
}

export const SnowAndSparkles: React.FC<Props> = ({ lite = false }) => {
  const flakes = useMemo(() => {
    const count = lite ? 12 : 28;
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: `${(i * 37) % 100}%`,
      size: 3 + (i % 4),
      delay: `${(i * 0.7) % 9}s`,
      duration: `${9 + (i % 7) * 1.8}s`,
      opacity: 0.35 + (i % 4) * 0.14,
    }));
  }, [lite]);

  const sparkles = useMemo(() => {
    const count = lite ? 6 : 16;
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: `${(i * 53 + 7) % 96}%`,
      top: `${(i * 29 + 11) % 88}%`,
      size: 4 + (i % 3) * 2,
      delay: `${(i * 0.6) % 4}s`,
      duration: `${2.4 + (i % 4) * 0.9}s`,
    }));
  }, [lite]);

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-10" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={`snow-${f.id}`}
          className="animate-snowfall absolute -top-4 rounded-full bg-cream"
          style={{
            left: f.left,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animationDelay: f.delay,
            animationDuration: f.duration,
            boxShadow: '0 0 6px rgba(255, 241, 208, 0.7)',
          }}
        />
      ))}
      {sparkles.map((s) => (
        <span
          key={`sp-${s.id}`}
          className="animate-twinkle absolute rounded-full bg-gold"
          style={{
            left: s.left,
            top: s.top,
            width: s.size,
            height: s.size,
            animationDelay: s.delay,
            animationDuration: s.duration,
            boxShadow: '0 0 10px rgba(198, 155, 71, 0.9)',
          }}
        />
      ))}
    </div>
  );
};
