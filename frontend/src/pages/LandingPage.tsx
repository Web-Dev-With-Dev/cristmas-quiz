import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { KeyRound, ShieldCheck, Sparkles, User } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuthStore } from '../store/useAuthStore';
import { BrandCrest } from '../components/BrandCrest';
import { HouseBanner } from '../components/HouseBanner';
import { SnowAndSparkles } from '../components/SnowAndSparkles';
import { HouseRevealModal } from '../components/HouseRevealModal';
import { HouseInfo } from '../types';

export const LandingPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const setParticipantSession = useAuthStore((s) => s.setParticipantSession);

  const [displayName, setDisplayName] = useState('');
  const [roomCode, setRoomCode] = useState((params.get('code') || '').toUpperCase());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealHouse, setRevealHouse] = useState<HouseInfo | null>(null);
  const [joinedName, setJoinedName] = useState('');
  const [targetRoute, setTargetRoute] = useState('');

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const code = roomCode.trim().toUpperCase();
    if (displayName.trim().length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    if (code.length !== 6) {
      setError('Please enter a valid 6-character room code.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch('/api/rooms/join', {
        method: 'POST',
        body: JSON.stringify({ displayName: displayName.trim(), roomCode: code }),
      });

      setParticipantSession(res.roomCode, res.token, res.participant);
      const nextRoute =
        res.eventStatus === 'LIVE' || res.eventStatus === 'PAUSED'
          ? `/play/${res.roomCode}`
          : res.eventStatus === 'FINISHED'
            ? `/results/${res.roomCode}`
            : `/room/${res.roomCode}`;

      if (!res.resumed && res.participant.house) {
        setJoinedName(res.participant.displayName);
        setTargetRoute(nextRoute);
        setRevealHouse(res.participant.house);
      } else {
        navigate(nextRoute);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to enter the Great Hall. Verify your room code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="winter-bg relative min-h-screen w-full overflow-hidden text-snow">
      <SnowAndSparkles />

      {/* Festive top fairy lights string */}
      <div className="pointer-events-none fixed top-0 inset-x-0 z-20 flex justify-around px-2 py-2" aria-hidden="true">
        {Array.from({ length: 18 }).map((_, i) => (
          <span
            key={i}
            className="fairy-light"
            style={{
              backgroundColor: i % 3 === 0 ? '#D4AF37' : i % 3 === 1 ? '#E13D3D' : '#2ECC71',
              boxShadow:
                i % 3 === 0
                  ? '0 0 12px #D4AF37'
                  : i % 3 === 1
                    ? '0 0 12px #E13D3D'
                    : '0 0 12px #2ECC71',
              animationDelay: `${i * 0.18}s`,
            }}
          />
        ))}
      </div>

      {/* Atmospheric poster backdrop echo */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.13] bg-center bg-cover"
        style={{ backgroundImage: 'url(/assets/poster.jpg)' }}
        aria-hidden="true"
      />

      {/* Warm candlelight glows */}
      <div
        className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full opacity-20 blur-3xl"
        style={{ background: 'radial-gradient(circle, #D4AF37 0%, transparent 70%)' }}
        aria-hidden="true"
      />

      <div className="relative z-20 max-w-6xl mx-auto px-4 pt-8 pb-10">
        <motion.div
          className="flex flex-col items-center text-center"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65 }}
        >
          {/* Official GDGoC LDCE Crest */}
          <BrandCrest size="lg" />

          <p className="font-display text-xs sm:text-sm tracking-[0.28em] uppercase text-gold font-bold mt-2">
            Google Developer Groups on Campus LDCE
          </p>

          <h1 className="font-blackletter text-5xl sm:text-7xl md:text-8xl leading-[0.95] text-cream drop-shadow-[0_4px_18px_rgba(212,175,55,0.45)] mt-2">
            Christmas <span className="font-display text-gold text-3xl sm:text-5xl align-middle">×</span> Hogwarts
          </h1>
          <p className="font-display text-base sm:text-xl tracking-[0.18em] uppercase text-gold font-bold mt-2">
            The Battle of Four Houses
          </p>
        </motion.div>

        {/* Center Direct Joining Card */}
        <motion.div
          className="parchment-card rounded-2xl max-w-md w-full mx-auto mt-7 p-6 sm:p-7"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15, duration: 0.5 }}
        >
          <form onSubmit={handleJoin} className="space-y-4">
            <div>
              <label className="block font-ui text-xs font-bold uppercase tracking-wider text-dark-brown mb-1">
                Enter Your Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-dark-brown/55 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={40}
                  placeholder="Enter Your Name"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-snow border-2 border-gold/70 focus:border-[#8B151B] focus:outline-none font-body text-lg text-dark-brown placeholder:text-dark-brown/45"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block font-ui text-xs font-bold uppercase tracking-wider text-dark-brown mb-1">
                Enter Room Code
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-dark-brown/55 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) =>
                    setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
                  }
                  maxLength={6}
                  placeholder="GDG26X"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-snow border-2 border-gold/70 focus:border-[#8B151B] focus:outline-none font-display text-xl tracking-[0.25em] uppercase text-[#8B151B] placeholder:text-dark-brown/35"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-[#8B151B]/12 border border-[#8B151B]/40 px-3.5 py-2 text-xs font-ui font-semibold text-[#8B151B]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="wax-seal-btn w-full py-3.5 rounded-full font-display font-bold text-sm sm:text-base tracking-wider flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4 text-gold" />
              {loading ? 'SORTING INTO HOUSE...' : 'ENTER THE GREAT HALL'}
            </button>
          </form>

          <p className="text-center font-ui text-[11px] text-dark-brown/70 mt-4">
            No signup or password required • Demo room: <strong className="text-[#8B151B]">GDG26X</strong>
          </p>
        </motion.div>

        {/* Small Host Login button */}
        <div className="flex justify-center mt-4">
          <Link
            to="/host/login"
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-gold/50 bg-white/5 hover:bg-white/10 text-cream/85 hover:text-gold font-ui text-xs font-medium transition"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-gold" />
            Host Login
          </Link>
        </div>

        {/* Four Hanging House Banners */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 justify-items-center mt-10">
          <HouseBanner slug="GRYFFINDOR" compact delay={0} />
          <HouseBanner slug="SLYTHERIN" compact delay={0.7} />
          <HouseBanner slug="HUFFLEPUFF" compact delay={1.4} />
          <HouseBanner slug="RAVENCLAW" compact delay={2.1} />
        </div>

        <footer className="text-center mt-8">
          <p className="font-display text-xs sm:text-sm tracking-[0.26em] text-gold font-bold">
            Build • Learn • Create
          </p>
          <p className="font-serif italic text-sm text-cream/70 mt-1">
            25 December 2026 • 8:00 PM IST • Online House Championship
          </p>
        </footer>
      </div>

      <HouseRevealModal
        house={revealHouse}
        displayName={joinedName}
        open={Boolean(revealHouse)}
        onClose={() => navigate(targetRoute)}
      />
    </div>
  );
};
