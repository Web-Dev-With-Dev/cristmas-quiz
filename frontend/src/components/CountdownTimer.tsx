import React, { useEffect, useState } from 'react';

interface Props {
  deadlineAt: string;
  timerSeconds: number;
  clockOffsetMs: number;
  paused?: boolean;
  remainingMsPause?: number | null;
  size?: number;
}

export const CountdownTimer: React.FC<Props> = ({
  deadlineAt,
  timerSeconds,
  clockOffsetMs,
  paused = false,
  remainingMsPause,
  size = 86,
}) => {
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    if (paused && typeof remainingMsPause === 'number') return remainingMsPause;
    return Math.max(0, new Date(deadlineAt).getTime() - (Date.now() + clockOffsetMs));
  });

  useEffect(() => {
    if (paused) {
      if (typeof remainingMsPause === 'number') setRemainingMs(remainingMsPause);
      return;
    }
    const tick = () => {
      const serverNow = Date.now() + clockOffsetMs;
      setRemainingMs(Math.max(0, new Date(deadlineAt).getTime() - serverNow));
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [deadlineAt, clockOffsetMs, paused, remainingMsPause]);

  const totalMs = Math.max(1000, timerSeconds * 1000);
  const progress = Math.min(1, remainingMs / totalMs);
  const secondsDisplay = Math.ceil(remainingMs / 1000);
  const isUrgent = secondsDisplay <= 5 && !paused;

  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div
      className={`relative shrink-0 flex items-center justify-center rounded-full shadow-lg bg-cream/90 ${
        isUrgent ? 'animate-pulse ring-2 ring-burgundy' : ''
      }`}
      style={{ width: size, height: size }}
      aria-label={`${secondsDisplay} seconds remaining`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="rgba(198, 155, 71, 0.25)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={isUrgent ? '#650F16' : '#C69B47'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: 'stroke-dashoffset 0.1s linear' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className={`font-display font-bold leading-none ${
            isUrgent ? 'text-burgundy' : 'text-dark-brown'
          }`}
          style={{ fontSize: size * 0.34 }}
        >
          {paused ? '⏸' : secondsDisplay}
        </span>
        <span className="font-ui text-[10px] uppercase tracking-wider text-dark-brown/70 mt-0.5">
          {paused ? 'paused' : 'sec'}
        </span>
      </div>
    </div>
  );
};
