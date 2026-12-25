import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Copy,
  Download,
  Eye,
  MonitorPlay,
  Pause,
  Play,
  SkipForward,
  StopCircle,
  Trophy,
  UserMinus,
  Users,
} from 'lucide-react';
import { getSocket } from '../lib/socket';
import { apiFetch, getApiUrl } from '../lib/api';
import { useAuthStore } from '../store/useAuthStore';
import { useRoomStore } from '../store/useRoomStore';
import { BrandCrest } from '../components/BrandCrest';
import { CountdownTimer } from '../components/CountdownTimer';

export const HostLivePage: React.FC = () => {
  const { code = '' } = useParams();
  const roomCode = code.toUpperCase();
  const navigate = useNavigate();

  const { adminToken } = useAuthStore();
  const {
    connected,
    roomState,
    houseDistribution,
    answerCount,
    hostStats,
    leaderboard,
    clockOffsetMs,
    setConnected,
    applyRoomState,
    setActiveQuestion,
    setCounts,
    setAnswerCount,
    setHostStats,
    setLeaderboard,
    markQuestionClosed,
    patchRoomState,
  } = useRoomStore();

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setError(null);
    setTimeout(() => setNotice(null), 3500);
  };

  useEffect(() => {
    if (!adminToken) {
      navigate('/host/login', { replace: true });
      return;
    }

    const socket = getSocket();

    const joinHost = () => {
      socket.emit('room:join', { roomCode, token: adminToken, role: 'HOST' }, (ack: any) => {
        if (!ack?.ok) {
          setError(ack?.error || 'Host authorization failed.');
          return;
        }
        applyRoomState(ack.data);
      });
    };

    const onConnect = () => {
      setConnected(true);
      joinHost();
    };
    const onDisconnect = () => setConnected(false);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', applyRoomState);
    socket.on('participant:count', setCounts);
    socket.on('question:started', setActiveQuestion);
    socket.on('answer:progress', (d: any) => setAnswerCount(d.responseCount));
    socket.on('host:answerStats', setHostStats);
    socket.on('question:closed', (d: any) => markQuestionClosed(d.instanceId));
    socket.on('leaderboard:updated', setLeaderboard);
    socket.on('leaderboard:visibility', (d: any) => patchRoomState({ leaderboardShown: d.shown }));
    socket.on('quiz:paused', (d: any) => patchRoomState({ status: 'PAUSED', remainingMsPause: d.remainingMs }));
    socket.on('quiz:resumed', () => patchRoomState({ status: 'LIVE', remainingMsPause: null }));

    if (socket.connected) {
      setConnected(true);
      joinHost();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', applyRoomState);
      socket.off('participant:count', setCounts);
      socket.off('question:started', setActiveQuestion);
      socket.off('answer:progress');
      socket.off('host:answerStats', setHostStats);
      socket.off('question:closed');
      socket.off('leaderboard:updated', setLeaderboard);
      socket.off('leaderboard:visibility');
      socket.off('quiz:paused');
      socket.off('quiz:resumed');
    };
  }, [roomCode, adminToken]);

  const emitAction = (event: string, payload: Record<string, unknown> = {}, successMsg?: string) => {
    setError(null);
    getSocket().emit(event, { roomCode, ...payload }, (ack: any) => {
      if (!ack?.ok) setError(ack?.error || `Action ${event} failed.`);
      else if (successMsg) flash(successMsg);
    });
  };

  const handleCopyJoinLink = () => {
    const url = `${window.location.origin}/?code=${roomCode}`;
    navigator.clipboard.writeText(url).then(() => flash(`Copied joining link: ${url}`));
  };

  const handleRemoveParticipant = async (participantId: string, name: string) => {
    if (!roomState?.eventId) return;
    if (!window.confirm(`Remove ${name} from the room?`)) return;
    try {
      await apiFetch(`/api/events/${roomState.eventId}/participants/${participantId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      flash(`Removed ${name}.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to remove participant.');
    }
  };

  const activeQ = roomState?.activeQuestion;
  const isPaused = roomState?.status === 'PAUSED';
  const housesList = houseDistribution.length ? houseDistribution : roomState?.houses || [];

  return (
    <div className="winter-bg min-h-screen px-4 py-6 text-snow">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Header */}
        <header className="winter-glass-card rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/host/dashboard" className="text-gold hover:text-cream" title="Back to Dashboard">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <BrandCrest size="sm" />
            <div>
              <h1 className="font-display text-xl font-bold text-cream leading-tight">
                Headmaster Control Room — <span className="text-gold tracking-widest">{roomCode}</span>
              </h1>
              <p className="font-ui text-xs text-cream/75">
                Status: <strong>{roomState?.status || 'Connecting...'}</strong> •{' '}
                {connected ? 'Live Socket Connected' : 'Reconnecting...'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleCopyJoinLink}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 border border-gold/60 text-cream font-ui text-xs font-semibold hover:bg-white/20"
            >
              <Copy className="w-4 h-4 text-gold" />
              Copy Join Link
            </button>
            <Link
              to={`/display/${roomCode}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 border border-gold/60 text-cream font-ui text-xs font-semibold hover:bg-white/20"
            >
              <MonitorPlay className="w-4 h-4 text-gold" />
              Projector View
            </Link>
            {roomState?.eventId && (
              <a
                href={getApiUrl(`/api/export/event/${roomState.eventId}/csv`)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#123D2B] text-cream border border-gold font-ui text-xs font-semibold"
              >
                <Download className="w-4 h-4 text-gold" />
                Export CSV
              </a>
            )}
          </div>
        </header>

        {notice && (
          <div className="rounded-xl bg-emerald-900/80 text-cream px-4 py-2.5 text-sm font-ui border border-gold">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-red-950/80 border border-red-400 text-cream px-4 py-2.5 text-sm font-ui">
            {error}
          </div>
        )}

        {/* Metrics Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="winter-glass-card rounded-xl p-4">
            <p className="font-ui text-xs uppercase text-gold">Total Joined</p>
            <p className="font-display text-3xl font-bold text-cream flex items-center gap-2 mt-1">
              <Users className="w-6 h-6 text-gold" />
              {roomState?.participantCount ?? 0}
            </p>
          </div>
          <div className="winter-glass-card rounded-xl p-4">
            <p className="font-ui text-xs uppercase text-gold">Connected Now</p>
            <p className="font-display text-3xl font-bold text-emerald-400 mt-1">
              {roomState?.connectedCount ?? 0}
            </p>
          </div>
          <div className="winter-glass-card rounded-xl p-4">
            <p className="font-ui text-xs uppercase text-gold">Question</p>
            <p className="font-display text-3xl font-bold text-cream mt-1">
              {roomState && roomState.currentIndex >= 0
                ? `${roomState.currentIndex + 1} / ${roomState.totalQuestions}`
                : `0 / ${roomState?.totalQuestions ?? 0}`}
            </p>
          </div>
          <div className="winter-glass-card rounded-xl p-4">
            <p className="font-ui text-xs uppercase text-gold">Responses In</p>
            <p className="font-display text-3xl font-bold text-gold mt-1">
              {hostStats?.totalResponses ?? answerCount}
            </p>
          </div>
        </div>

        {/* Control Deck */}
        <div className="parchment-card rounded-2xl p-5 flex flex-wrap items-center gap-3 text-dark-brown">
          {roomState?.status === 'LOBBY_OPEN' || roomState?.status === 'DRAFT' ? (
            <button
              onClick={() => emitAction('host:start', {}, 'The House Battle has begun! Question 1 is live.')}
              className="wax-seal-btn inline-flex items-center gap-2.5 px-8 py-4 rounded-full font-display font-bold text-base tracking-wide"
            >
              <Play className="w-5 h-5 text-gold" />
              START THE HOUSE BATTLE
            </button>
          ) : (
            <>
              <button
                onClick={() => emitAction('host:nextQuestion', {}, 'Next question launched to all four houses!')}
                className="wax-seal-btn inline-flex items-center gap-2 px-6 py-3 rounded-full font-display font-bold text-sm"
              >
                <SkipForward className="w-4 h-4 text-gold" />
                NEXT QUESTION
              </button>
              <button
                onClick={() => emitAction('host:reveal', {}, 'Answer revealed & leaderboard updated!')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#123D2B] text-cream border border-gold font-ui text-sm font-semibold"
              >
                <Eye className="w-4 h-4 text-gold" />
                Reveal Answer
              </button>
              {isPaused ? (
                <button
                  onClick={() => emitAction('host:resume', {}, 'Quiz resumed!')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gold text-[#091426] font-ui text-sm font-bold"
                >
                  <Play className="w-4 h-4" />
                  Resume
                </button>
              ) : (
                <button
                  onClick={() => emitAction('host:pause', {}, 'Quiz paused.')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-snow border-2 border-gold text-dark-brown font-ui text-sm font-bold"
                >
                  <Pause className="w-4 h-4" />
                  Pause
                </button>
              )}
              <button
                onClick={() =>
                  emitAction(
                    'host:showLeaderboard',
                    { showLeaderboard: !roomState?.leaderboardShown },
                    !roomState?.leaderboardShown ? 'Leaderboard visible to all!' : 'Returned to question view.',
                  )
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#091426] text-cream border border-gold font-ui text-sm font-semibold"
              >
                <Trophy className="w-4 h-4 text-gold" />
                {roomState?.leaderboardShown ? 'Hide Leaderboard' : 'Show Leaderboard'}
              </button>
              <button
                onClick={() => {
                  if (window.confirm('End the House Battle and display the final House Cup Winner?')) {
                    emitAction('host:end', {}, 'Battle ended! Final winner celebration launched.');
                  }
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#5C1017] text-cream border border-gold font-ui text-sm font-semibold ml-auto"
              >
                <StopCircle className="w-4 h-4 text-gold" />
                End Quiz
              </button>
            </>
          )}
        </div>

        {/* Active Question + House Rosters */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 parchment-card rounded-2xl p-6 text-dark-brown">
            {activeQ ? (
              <>
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div>
                    <p className="font-ui text-xs font-bold uppercase text-[#8B151B]">
                      {activeQ.roundTitle || activeQ.category} • {activeQ.status}
                    </p>
                    <h2 className="font-body font-bold text-xl sm:text-2xl text-dark-brown mt-1">
                      {activeQ.prompt}
                    </h2>
                  </div>
                  <CountdownTimer
                    deadlineAt={activeQ.deadlineAt}
                    timerSeconds={activeQ.timerSeconds}
                    clockOffsetMs={clockOffsetMs}
                    paused={isPaused}
                    remainingMsPause={roomState?.remainingMsPause}
                    size={76}
                  />
                </div>

                <div className="space-y-3 mt-5">
                  {activeQ.options.map((opt) => {
                    const count = hostStats?.distribution?.[opt.id] ?? 0;
                    const total = Math.max(1, hostStats?.totalResponses ?? answerCount ?? 1);
                    const pct = Math.round((count / total) * 100);
                    return (
                      <div key={opt.id} className="font-ui text-sm">
                        <div className="flex justify-between mb-1">
                          <span className="font-semibold text-dark-brown">
                            {opt.label}. {opt.text}
                          </span>
                          <span className="text-[#8B151B] font-bold">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-3 rounded-full bg-dark-brown/15 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#8B151B] to-gold transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="font-serif italic text-lg text-center py-12 text-dark-brown/75">
                Click <strong>START THE HOUSE BATTLE</strong> when all houses are ready!
              </p>
            )}
          </div>

          {/* All Four Houses + Remove Participant */}
          <div className="winter-glass-card rounded-2xl p-4 space-y-3 max-h-[520px] overflow-y-auto">
            <h3 className="font-display font-bold text-base text-gold">House Rosters &amp; Scores</h3>
            {housesList.map((h: any) => {
              const lbH = leaderboard?.houses?.find((lh) => lh.slug === h.slug);
              const members = h.members || [];
              return (
                <div key={h.slug} className="rounded-xl bg-black/25 p-3 border border-white/10">
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="font-display font-bold text-sm text-cream">{h.name}</span>
                    <span className="font-display font-bold text-sm text-gold">
                      {lbH?.averageScore ?? h.averageScore ?? 0} pts
                    </span>
                  </div>
                  <div className="space-y-1">
                    {members.map((m: any) => (
                      <div key={m.id} className="flex items-center justify-between text-xs font-ui">
                        <span className="flex items-center gap-1.5 truncate text-cream/90">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              m.isConnected ? 'bg-emerald-400' : 'bg-slate-500'
                            }`}
                          />
                          {m.displayName}
                        </span>
                        <button
                          onClick={() => handleRemoveParticipant(m.id, m.displayName)}
                          className="text-red-300 hover:text-red-100 p-0.5"
                          title={`Remove ${m.displayName}`}
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
