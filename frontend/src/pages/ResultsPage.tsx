import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Crown, Home, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { LeaderboardPayload } from '../types';
import { BrandCrest } from '../components/BrandCrest';
import { HouseBanner } from '../components/HouseBanner';
import { SnowAndSparkles } from '../components/SnowAndSparkles';

export const ResultsPage: React.FC = () => {
  const { code = '' } = useParams();
  const roomCode = code.toUpperCase();
  const [lb, setLb] = useState<LeaderboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [soundOn, setSoundOn] = useState(false);
  const audioTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    apiFetch(`/api/rooms/${roomCode}/leaderboard`)
      .then((res) => setLb(res.leaderboard))
      .catch(() => {})
      .finally(() => setLoading(false));

    return () => {
      if (audioTimerRef.current) window.clearInterval(audioTimerRef.current);
      audioCtxRef.current?.close().catch(() => {});
    };
  }, [roomCode]);

  // Subtle festive celesta/chime melody using Web Audio API (no external audio assets needed)
  const toggleMusic = () => {
    if (soundOn) {
      if (audioTimerRef.current) window.clearInterval(audioTimerRef.current);
      audioTimerRef.current = null;
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
      setSoundOn(false);
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 739.99];
      let idx = 0;
      const playNote = () => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = notes[idx % notes.length];
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.75);
        idx++;
      };
      playNote();
      audioTimerRef.current = window.setInterval(playNote, 650);
      setSoundOn(true);
    } catch {
      setSoundOn(false);
    }
  };

  const confetti = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        id: i,
        left: `${(i * 29 + 5) % 98}%`,
        color: i % 3 === 0 ? '#D4AF37' : i % 3 === 1 ? '#8B151B' : '#FFFDF7',
        delay: `${(i * 0.35) % 5}s`,
        duration: `${4.5 + (i % 4) * 1.1}s`,
        size: 6 + (i % 5) * 2,
      })),
    [],
  );

  const winner = lb?.winningHouse;
  const winningMembers = winner?.members || [];

  return (
    <div className="winter-bg relative min-h-screen overflow-hidden px-4 py-8 text-snow">
      <SnowAndSparkles />

      {/* Golden Confetti */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-10" aria-hidden="true">
        {confetti.map((c) => (
          <span
            key={c.id}
            className="animate-confetti absolute -top-6 rounded-sm"
            style={{
              left: c.left,
              width: c.size,
              height: c.size * 0.6,
              backgroundColor: c.color,
              animationDelay: c.delay,
              animationDuration: c.duration,
            }}
          />
        ))}
      </div>

      {/* Music Mute/Unmute Toggle */}
      <button
        onClick={toggleMusic}
        className="fixed top-4 right-4 z-30 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 border border-gold/60 text-cream font-ui text-xs font-semibold hover:bg-white/20 backdrop-blur"
      >
        {soundOn ? <Volume2 className="w-4 h-4 text-gold" /> : <VolumeX className="w-4 h-4 text-gold" />}
        {soundOn ? 'Mute Music' : 'Play Music'}
      </button>

      <div className="relative z-20 max-w-5xl mx-auto text-center">
        <BrandCrest size="lg" className="mx-auto" />

        <div className="flex items-center justify-center gap-2 text-gold mt-3">
          <Sparkles className="w-6 h-6" />
          <Trophy className="w-10 h-10" />
          <Sparkles className="w-6 h-6" />
        </div>

        <h1 className="font-display text-3xl sm:text-5xl md:text-6xl font-bold text-gold drop-shadow-[0_4px_18px_rgba(212,175,55,0.45)] mt-2">
          THE HOUSE CUP WINNER
        </h1>

        {loading ? (
          <p className="py-12 font-serif italic text-xl text-cream/80">Tallying final House Cup gems...</p>
        ) : !winner ? (
          <p className="py-12 font-serif italic text-xl text-cream/80">Results are not available yet.</p>
        ) : (
          <>
            {/* Winning House Spotlight */}
            <div className="parchment-card rounded-2xl max-w-xl mx-auto my-7 p-6 sm:p-8 text-dark-brown">
              <div className="flex justify-center mb-4">
                <HouseBanner slug={winner.slug} name={winner.name} score={winner.averageScore} />
              </div>
              <h2 className="font-display text-3xl font-bold text-[#8B151B] flex items-center justify-center gap-2">
                <Crown className="w-7 h-7 text-gold" />
                {winner.name}
              </h2>
              <p className="font-display text-2xl font-bold text-dark-brown mt-1">
                {winner.averageScore} Points
              </p>
              <p className="font-ui text-xs text-dark-brown/75 mt-1">
                {winner.totalCorrectAnswers} total correct answers • {winner.memberCount} wizards
              </p>

              {/* All Winning House Members */}
              {winningMembers.length > 0 && (
                <div className="mt-5 pt-4 border-t border-gold/60">
                  <p className="font-ui text-xs uppercase tracking-widest font-bold text-[#8B151B] mb-2">
                    Champions of {winner.name}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {winningMembers.map((m) => (
                      <span
                        key={m.id}
                        className="px-3 py-1 rounded-full bg-snow border border-gold text-xs font-ui font-semibold text-dark-brown shadow-sm"
                      >
                        {m.displayName} ({m.totalScore})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Final Rankings of All Four Houses */}
            <div className="max-w-2xl mx-auto space-y-2.5 my-8">
              <h3 className="font-display text-xl font-bold text-cream mb-3">Final House Standings</h3>
              {lb.houses.map((h) => (
                <div
                  key={h.houseId}
                  className="winter-glass-card rounded-xl px-5 py-3 flex items-center justify-between"
                >
                  <span className="font-display font-bold text-lg text-cream flex items-center gap-2">
                    <span className="text-gold w-7 text-left">#{h.rank}</span>
                    {h.name}
                  </span>
                  <span className="font-display font-bold text-lg text-gold">
                    {h.averageScore} pts
                  </span>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="gold-divider my-7" />

        <div className="flex flex-wrap items-center justify-center gap-4 mb-8">
          <Link
            to="/"
            className="wax-seal-btn inline-flex items-center gap-2 px-7 py-3 rounded-full font-display font-bold text-sm"
          >
            <Home className="w-4 h-4 text-gold" />
            Return to Great Hall
          </Link>
        </div>

        <p className="font-blackletter text-3xl sm:text-4xl text-cream">
          Merry Christmas from GDGoC LDCE
        </p>
        <p className="font-display text-xs sm:text-sm tracking-[0.28em] text-gold font-bold mt-2">
          Build • Learn • Create
        </p>
      </div>
    </div>
  );
};
