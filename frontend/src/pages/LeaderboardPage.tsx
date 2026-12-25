import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Medal, Trophy } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useAuthStore } from '../store/useAuthStore';
import { LeaderboardPayload } from '../types';
import { BrandCrest } from '../components/BrandCrest';
import { HouseBadge, HouseBanner } from '../components/HouseBanner';
import { SnowAndSparkles } from '../components/SnowAndSparkles';

export const LeaderboardPage: React.FC = () => {
  const { code = '' } = useParams();
  const roomCode = code.toUpperCase();
  const myParticipant = useAuthStore((s) => s.participants[roomCode]);

  const [lb, setLb] = useState<LeaderboardPayload | null>(null);
  const [title, setTitle] = useState('The Magical Quiz Championship');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch(`/api/rooms/${roomCode}/leaderboard`)
      .then((res) => {
        setLb(res.leaderboard);
        if (res.eventTitle) setTitle(res.eventTitle);
      })
      .catch(() => {})
      .finally(() => setLoading(false));

    const socket = getSocket();
    socket.emit('room:join', { roomCode, role: 'DISPLAY' });
    const onUpdate = (data: LeaderboardPayload) => setLb(data);
    socket.on('leaderboard:updated', onUpdate);
    return () => {
      socket.off('leaderboard:updated', onUpdate);
    };
  }, [roomCode]);

  const myRank = lb?.individual.find((p) => p.participantId === myParticipant?.id);

  return (
    <div className="parchment-bg relative min-h-screen px-4 py-6 sm:py-10">
      <SnowAndSparkles lite />

      <div className="relative z-20 max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <Link
            to={`/play/${roomCode}`}
            className="inline-flex items-center gap-1.5 text-sm font-ui font-medium text-burgundy hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Quiz
          </Link>
          <span className="font-ui text-xs font-semibold px-3 py-1 rounded-full bg-cream border border-gold text-dark-brown">
            Room: {roomCode}
          </span>
        </div>

        <div className="ornate-border rounded-2xl bg-parchment-light/75 p-6 sm:p-10">
          <div className="flex flex-col items-center text-center mb-8">
            <BrandCrest size="sm" />
            <div className="flex items-center gap-2 text-gold mt-2">
              <Trophy className="w-7 h-7" />
              <h1 className="font-display text-2xl sm:text-4xl font-bold text-burgundy">
                Championship Standings
              </h1>
              <Trophy className="w-7 h-7" />
            </div>
            <p className="font-serif italic text-lg text-dark-brown/80 mt-1">{title}</p>
          </div>

          {loading ? (
            <p className="text-center font-serif italic text-lg text-dark-brown/75 py-10">
              Consulting the enchanted ledger...
            </p>
          ) : !lb ? (
            <p className="text-center font-serif italic text-lg text-burgundy py-10">
              No leaderboard data found for room {roomCode}.
            </p>
          ) : (
            <>
              {/* House Standings */}
              {lb.mode !== 'INDIVIDUAL' && lb.houses.length > 0 && (
                <div className="mb-10">
                  <h2 className="font-display text-center text-xl font-bold text-dark-brown mb-4">
                    House Cup Standings (Normalized Average)
                  </h2>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 justify-items-center">
                    {lb.houses.map((h, i) => (
                      <div key={h.houseId} className="flex flex-col items-center">
                        <span className="font-display font-bold text-sm text-burgundy mb-1">
                          #{h.rank}
                        </span>
                        <HouseBanner
                          slug={h.slug}
                          name={h.name}
                          score={h.averageScore}
                          compact
                          delay={i * 0.5}
                        />
                        <p className="font-ui text-xs text-dark-brown/75 mt-2">
                          {h.totalRawPoints} raw pts • {h.memberCount} members
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Your Rank Highlight */}
              {myRank && (
                <div className="velvet-banner rounded-xl px-5 py-3 mb-6 flex flex-wrap items-center justify-between gap-2 text-cream">
                  <span className="font-ui text-sm font-semibold">
                    Your Current Standing: <strong>#{myRank.rank}</strong> ({myRank.displayName})
                  </span>
                  <span className="font-display font-bold text-gold">
                    {myRank.totalScore} pts • {myRank.correctCount} correct
                  </span>
                </div>
              )}

              {/* Individual Top 10 */}
              <div className="parchment-card rounded-2xl overflow-hidden">
                <div className="bg-burgundy text-cream px-5 py-3 flex items-center justify-between">
                  <h2 className="font-display font-bold text-base sm:text-lg">Top Wizards</h2>
                  <span className="font-ui text-xs text-gold">
                    {lb.individual.length} total participants
                  </span>
                </div>
                <div className="divide-y divide-gold/40">
                  {lb.individual.slice(0, 10).map((entry) => {
                    const medalColor =
                      entry.rank === 1
                        ? 'text-gold'
                        : entry.rank === 2
                          ? 'text-slate-500'
                          : entry.rank === 3
                            ? 'text-amber-700'
                            : 'text-dark-brown/60';

                    return (
                      <div
                        key={entry.participantId}
                        className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
                          entry.participantId === myParticipant?.id ? 'bg-gold/20' : 'bg-cream/40'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`font-display font-bold text-lg w-9 flex items-center gap-1 ${medalColor}`}>
                            {entry.rank <= 3 ? <Medal className="w-4 h-4 shrink-0" /> : null}
                            {entry.rank}
                          </span>
                          <div className="min-w-0">
                            <p className="font-body font-bold text-lg text-dark-brown truncate">
                              {entry.displayName}
                              {entry.isTied && (
                                <span className="ml-1.5 font-ui text-[10px] uppercase text-burgundy">(Tie)</span>
                              )}
                            </p>
                            {entry.houseName && (
                              <div className="mt-0.5">
                                <HouseBadge slug={entry.houseSlug} name={entry.houseName} />
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-display font-bold text-lg text-burgundy">
                            {entry.totalScore} pts
                          </p>
                          <p className="font-ui text-xs text-dark-brown/70">
                            {entry.correctCount} correct
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  {lb.individual.length === 0 && (
                    <p className="px-5 py-8 text-center font-serif italic text-dark-brown/70">
                      No scores recorded yet.
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
