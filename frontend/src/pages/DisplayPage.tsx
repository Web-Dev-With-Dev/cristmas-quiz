import React, { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Trophy, Users } from 'lucide-react';
import { getSocket } from '../lib/socket';
import { getApiUrl } from '../lib/api';
import { useRoomStore } from '../store/useRoomStore';
import { BrandCrest } from '../components/BrandCrest';
import { HouseBanner } from '../components/HouseBanner';
import { CountdownTimer } from '../components/CountdownTimer';
import { SnowAndSparkles } from '../components/SnowAndSparkles';

/**
 * Read-only Google Meet Presentation Screen (/display/:code).
 * NEVER displays admin controls or unreleased correct answers.
 */
export const DisplayPage: React.FC = () => {
  const { code = '' } = useParams();
  const roomCode = code.toUpperCase();
  const joinUrl = `${window.location.origin}/join?code=${roomCode}`;

  const {
    roomState,
    houseDistribution,
    answerCount,
    revealedResult,
    leaderboard,
    clockOffsetMs,
    applyRoomState,
    setActiveQuestion,
    setCounts,
    setAnswerCount,
    setRevealedResult,
    setLeaderboard,
    markQuestionClosed,
    patchRoomState,
  } = useRoomStore();

  useEffect(() => {
    const socket = getSocket();

    const join = () => {
      socket.emit('room:join', { roomCode, role: 'DISPLAY' }, (ack: any) => {
        if (ack?.ok && ack.data) applyRoomState(ack.data);
      });
    };

    socket.on('connect', join);
    socket.on('room:state', applyRoomState);
    socket.on('participant:count', setCounts);
    socket.on('question:started', setActiveQuestion);
    socket.on('answer:progress', (d: any) => setAnswerCount(d.responseCount));
    socket.on('question:closed', (d: any) => markQuestionClosed(d.instanceId));
    socket.on('question:result', setRevealedResult);
    socket.on('leaderboard:updated', setLeaderboard);
    socket.on('leaderboard:visibility', (d: any) => patchRoomState({ leaderboardShown: d.shown }));
    socket.on('quiz:paused', (d: any) => patchRoomState({ status: 'PAUSED', remainingMsPause: d.remainingMs }));
    socket.on('quiz:resumed', () => patchRoomState({ status: 'LIVE', remainingMsPause: null }));
    socket.on('quiz:finished', (d: any) => {
      if (d.leaderboard) setLeaderboard(d.leaderboard);
      patchRoomState({ status: 'FINISHED', leaderboardShown: true });
    });

    if (socket.connected) join();

    return () => {
      socket.off('connect', join);
      socket.off('room:state', applyRoomState);
      socket.off('participant:count', setCounts);
      socket.off('question:started', setActiveQuestion);
      socket.off('answer:progress');
      socket.off('question:closed');
      socket.off('question:result', setRevealedResult);
      socket.off('leaderboard:updated', setLeaderboard);
      socket.off('leaderboard:visibility');
      socket.off('quiz:paused');
      socket.off('quiz:resumed');
      socket.off('quiz:finished');
    };
  }, [roomCode]);

  const activeQ = roomState?.activeQuestion;
  const showResults = roomState?.status === 'FINISHED' || roomState?.leaderboardShown;
  const isRevealed = activeQ?.status === 'REVEALED' && revealedResult?.instanceId === activeQ.instanceId;

  return (
    <div className="parchment-bg relative min-h-screen p-4 sm:p-8">
      <SnowAndSparkles lite />

      <div className="relative z-20 max-w-7xl mx-auto">
        <div className="ornate-border rounded-2xl bg-parchment-light/85 p-6 sm:p-8 min-h-[88vh] flex flex-col justify-between">
          {/* Header Strip */}
          <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-gold/60 pb-4">
            <div className="flex items-center gap-4">
              <BrandCrest size="sm" />
              <div>
                <h1 className="font-display text-xl sm:text-3xl font-bold text-burgundy leading-tight">
                  Christmas × Hogwarts — Quiz Championship
                </h1>
                <p className="font-serif italic text-base text-dark-brown/80">
                  GDGoC LDCE • Live Projector Screen
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="velvet-banner rounded-xl px-4 py-2 text-center text-cream">
                <p className="font-ui text-[10px] uppercase tracking-widest text-gold">Room Code</p>
                <p className="font-display text-2xl font-bold tracking-[0.2em]">{roomCode}</p>
              </div>
              <div className="px-4 py-2 rounded-xl bg-cream border-2 border-gold text-center">
                <p className="font-ui text-[10px] uppercase tracking-widest text-dark-brown/70">Joined</p>
                <p className="font-display text-2xl font-bold text-burgundy flex items-center gap-1.5">
                  <Users className="w-5 h-5" />
                  {roomState?.participantCount ?? 0}
                </p>
              </div>
            </div>
          </header>

          {/* Main Stage */}
          <main className="my-6 flex-1 flex flex-col justify-center">
            {showResults && leaderboard ? (
              <div className="text-center">
                <div className="flex items-center justify-center gap-2 text-gold mb-2">
                  <Trophy className="w-8 h-8" />
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-burgundy">
                    {roomState?.status === 'FINISHED'
                      ? leaderboard.mode === 'HOUSE'
                        ? 'The House Cup Has Been Awarded!'
                        : 'The Champion of the Great Hall!'
                      : 'Live Championship Standings'}
                  </h2>
                </div>

                {leaderboard.houses.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 justify-items-center my-6">
                    {leaderboard.houses.map((h, i) => (
                      <HouseBanner
                        key={h.houseId}
                        slug={h.slug}
                        name={h.name}
                        score={h.averageScore}
                        count={h.memberCount}
                        delay={i * 0.5}
                      />
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-4xl mx-auto mt-4">
                  {leaderboard.individual.slice(0, 6).map((p) => (
                    <div
                      key={p.participantId}
                      className="parchment-card rounded-xl px-5 py-3 flex items-center justify-between"
                    >
                      <span className="font-display font-bold text-lg text-dark-brown">
                        #{p.rank} {p.displayName}
                      </span>
                      <span className="font-display font-bold text-lg text-burgundy">
                        {p.totalScore} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : activeQ ? (
              <div className="max-w-5xl w-full mx-auto">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <div>
                    <p className="font-ui text-sm font-bold uppercase tracking-wider text-burgundy">
                      {activeQ.roundTitle || activeQ.category} • Question {activeQ.orderIndex + 1} /{' '}
                      {activeQ.totalQuestions}
                    </p>
                    <p className="font-ui text-sm text-dark-brown/75 mt-0.5">
                      Responses received: <strong className="text-burgundy">{answerCount}</strong> /{' '}
                      {roomState?.participantCount ?? 0}
                    </p>
                  </div>
                  <CountdownTimer
                    deadlineAt={activeQ.deadlineAt}
                    timerSeconds={activeQ.timerSeconds}
                    clockOffsetMs={clockOffsetMs}
                    paused={roomState?.status === 'PAUSED'}
                    remainingMsPause={roomState?.remainingMsPause}
                    size={104}
                  />
                </div>

                {/* Response Progress Bar */}
                <div className="w-full h-3 rounded-full bg-dark-brown/15 overflow-hidden mb-6 border border-gold/50">
                  <div
                    className="h-full bg-gradient-to-r from-burgundy via-gold to-forest transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        roomState?.participantCount
                          ? (answerCount / roomState.participantCount) * 100
                          : 0,
                      )}%`,
                    }}
                  />
                </div>

                <h2 className="font-body font-bold text-2xl sm:text-4xl text-dark-brown leading-snug mb-6">
                  {activeQ.prompt}
                </h2>

                {activeQ.imageUrl && (
                  <div className="mb-6 flex justify-center">
                    <img
                      src={activeQ.imageUrl.startsWith('/api/') ? getApiUrl(activeQ.imageUrl) : activeQ.imageUrl}
                      alt="Question visual"
                      className="max-h-72 w-auto max-w-full rounded-2xl border-4 border-gold shadow-xl object-contain bg-snow"
                    />
                  </div>
                )}

                {activeQ.codeSnippet && (
                  <pre className="mb-6 p-5 rounded-xl bg-dark-brown text-cream font-mono text-base overflow-x-auto border-2 border-gold">
                    <code>{activeQ.codeSnippet}</code>
                  </pre>
                )}

                {isRevealed && revealedResult?.correctAnswerText && (
                  <div className="mb-5 rounded-xl bg-forest text-cream border-2 border-gold px-6 py-4 text-center font-display text-2xl font-bold">
                    Answer: {revealedResult.correctAnswerText}
                  </div>
                )}

                {activeQ.options.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {activeQ.options.map((opt) => {
                      const isCorrect = isRevealed && revealedResult?.correctOptionIds.includes(opt.id);
                      return (
                        <div
                          key={opt.id}
                          className={`rounded-xl px-5 py-4 border-2 flex items-center gap-3 font-body text-xl font-semibold ${
                            isCorrect
                              ? 'bg-forest text-cream border-gold ring-2 ring-gold'
                              : 'bg-cream border-gold/70 text-dark-brown'
                          }`}
                        >
                          <span className="w-9 h-9 rounded-full bg-parchment border border-dark-brown/40 flex items-center justify-center font-display font-bold text-base text-dark-brown shrink-0">
                            {opt.label}
                          </span>
                          <span>{opt.text}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {isRevealed && revealedResult?.explanation && (
                  <div className="mt-5 rounded-xl bg-forest/15 border border-forest px-5 py-3 text-base font-body text-dark-brown">
                    <strong>Answer Note:</strong> {revealedResult.explanation}
                  </div>
                )}
              </div>
            ) : (
              /* Lobby Join QR Screen for Google Meet */
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
                <div className="flex flex-col items-center text-center">
                  <div className="p-5 rounded-2xl bg-cream border-4 border-gold shadow-xl">
                    <QRCodeSVG
                      value={joinUrl}
                      size={220}
                      fgColor="#321A12"
                      bgColor="#FFF1D0"
                      level="M"
                    />
                  </div>
                  <p className="font-display font-bold text-xl text-burgundy mt-4">
                    Scan to Join the Great Hall
                  </p>
                  <p className="font-ui text-sm text-dark-brown/80 mt-1">{joinUrl}</p>
                </div>

                <div className="grid grid-cols-2 gap-4 justify-items-center">
                  {(houseDistribution.length
                    ? houseDistribution
                    : [
                        { slug: 'GRYFFINDOR', name: 'Gryffindor', count: 0 },
                        { slug: 'SLYTHERIN', name: 'Slytherin', count: 0 },
                        { slug: 'HUFFLEPUFF', name: 'Hufflepuff', count: 0 },
                        { slug: 'RAVENCLAW', name: 'Ravenclaw', count: 0 },
                      ]
                  ).map((h, i) => (
                    <HouseBanner
                      key={h.slug}
                      slug={h.slug}
                      name={h.name}
                      count={h.count ?? 0}
                      delay={i * 0.6}
                    />
                  ))}
                </div>
              </div>
            )}
          </main>

          <footer className="text-center border-t border-gold/50 pt-3 font-display text-xs tracking-[0.25em] text-burgundy font-bold">
            Build • Learn • Create — GDGoC LDCE
          </footer>
        </div>
      </div>
    </div>
  );
};
