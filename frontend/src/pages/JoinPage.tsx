import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, Sparkles, User } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuthStore } from '../store/useAuthStore';
import { BrandCrest } from '../components/BrandCrest';
import { SnowAndSparkles } from '../components/SnowAndSparkles';
import { HouseRevealModal } from '../components/HouseRevealModal';
import { HouseInfo } from '../types';

export const JoinPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const setParticipantSession = useAuthStore((s) => s.setParticipantSession);

  const [displayName, setDisplayName] = useState('');
  const [roomCode, setRoomCode] = useState((params.get('code') || '').toUpperCase());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealHouse, setRevealHouse] = useState<HouseInfo | null>(null);
  const [joinedCode, setJoinedCode] = useState('');
  const [joinedName, setJoinedName] = useState('');
  const [targetRoute, setTargetRoute] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const code = roomCode.trim().toUpperCase();
    if (displayName.trim().length < 2) {
      setError('Please enter a display name (at least 2 characters).');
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
        body: JSON.stringify({
          displayName: displayName.trim(),
          roomCode: code,
        }),
      });

      setParticipantSession(res.roomCode, res.token, res.participant);
      const nextRoute =
        res.eventStatus === 'LIVE' || res.eventStatus === 'PAUSED'
          ? `/play/${res.roomCode}`
          : res.eventStatus === 'FINISHED'
            ? `/results/${res.roomCode}`
            : `/room/${res.roomCode}`;

      if (!res.resumed && res.participant.house) {
        setJoinedCode(res.roomCode);
        setJoinedName(res.participant.displayName);
        setTargetRoute(nextRoute);
        setRevealHouse(res.participant.house);
      } else {
        navigate(nextRoute);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to join room. Check your code and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="parchment-bg relative min-h-screen flex items-center justify-center px-4 py-10">
      <SnowAndSparkles lite />

      <div className="relative z-20 max-w-md w-full">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-ui font-medium text-burgundy hover:underline mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Invitation
        </Link>

        <div className="parchment-card rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col items-center text-center mb-6">
            <BrandCrest size="md" />
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-burgundy mt-2">
              Enter the Great Hall
            </h1>
            <p className="font-serif italic text-base text-dark-brown/80 mt-1">
              No account needed — enter your name and room code to begin
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block font-ui text-xs font-semibold uppercase tracking-wider text-dark-brown mb-1.5">
                Full Name or Nickname
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-dark-brown/55 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={40}
                  placeholder="e.g., Hermione Granger"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-cream border-2 border-gold/60 focus:border-burgundy focus:outline-none font-body text-lg text-dark-brown placeholder:text-dark-brown/40"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block font-ui text-xs font-semibold uppercase tracking-wider text-dark-brown mb-1.5">
                6-Character Room Code
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-dark-brown/55 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                  maxLength={6}
                  placeholder="GDG26X"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-cream border-2 border-gold/60 focus:border-burgundy focus:outline-none font-display text-xl tracking-[0.25em] uppercase text-burgundy placeholder:text-dark-brown/35"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-burgundy/10 border border-burgundy/40 px-4 py-2.5 text-sm font-ui text-burgundy">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="wax-seal-btn w-full py-3.5 rounded-full font-display font-bold text-base tracking-wide flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4 text-gold" />
              {loading ? 'Sorting Into House...' : 'Join the Championship'}
            </button>
          </form>

          <p className="text-center font-ui text-xs text-dark-brown/65 mt-5">
            Default demo room code: <strong className="text-burgundy tracking-wider">GDG26X</strong>
          </p>
        </div>
      </div>

      <HouseRevealModal
        house={revealHouse}
        displayName={joinedName}
        open={Boolean(revealHouse)}
        onClose={() => navigate(targetRoute || `/room/${joinedCode}`)}
      />
    </div>
  );
};
