import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Users, Wifi, WifiOff } from 'lucide-react';
import { getSocket, getTabId } from '../lib/socket';
import { useAuthStore } from '../store/useAuthStore';
import { useRoomStore } from '../store/useRoomStore';
import { BrandCrest } from '../components/BrandCrest';
import { HouseBadge, HouseBanner } from '../components/HouseBanner';
import { FloatingMobileChat, HouseChatPanel } from '../components/HouseChat';
import { SnowAndSparkles } from '../components/SnowAndSparkles';

export const LobbyPage: React.FC = () => {
  const { code = '' } = useParams();
  const roomCode = code.toUpperCase();
  const navigate = useNavigate();

  const token = useAuthStore((s) => s.participantTokens[roomCode]);
  const participant = useAuthStore((s) => s.participants[roomCode]);
  const updateParticipant = useAuthStore((s) => s.updateParticipant);

  const {
    connected,
    roomState,
    houseDistribution,
    setConnected,
    applyRoomState,
    setCounts,
    setActiveQuestion,
    addChatMessage,
    updateMessageReactions,
    setTypingUser,
  } = useRoomStore();

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      navigate(`/?code=${roomCode}`, { replace: true });
      return;
    }

    const socket = getSocket();

    const joinRoom = () => {
      socket.emit(
        'room:join',
        { roomCode, token, tabId: getTabId(), role: 'PARTICIPANT' },
        (ack: any) => {
          if (!ack?.ok) {
            setError(ack?.error || 'Could not join waiting lobby.');
            return;
          }
          if (ack.data) {
            applyRoomState(ack.data);
            if (ack.data.participant) {
              updateParticipant(roomCode, ack.data.participant);
            }
            if (ack.data.status === 'LIVE' || ack.data.status === 'PAUSED') {
              navigate(`/play/${roomCode}`);
            } else if (ack.data.status === 'FINISHED') {
              navigate(`/results/${roomCode}`);
            }
          }
        },
      );
    };

    const onConnect = () => {
      setConnected(true);
      joinRoom();
    };
    const onDisconnect = () => setConnected(false);
    const onCount = (data: any) => setCounts(data);
    const onQuizStarted = () => navigate(`/play/${roomCode}`);
    const onQuestionStarted = (q: any) => {
      setActiveQuestion(q);
      navigate(`/play/${roomCode}`);
    };
    const onQuizFinished = () => navigate(`/results/${roomCode}`);
    const onChatMsg = (m: any) => addChatMessage(m, true);
    const onReact = (d: any) => updateMessageReactions(d.messageId, d.reactions);
    const onTyping = (d: any) => setTypingUser(d.participantId, d.displayName, d.isTyping);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('participant:count', onCount);
    socket.on('quiz:started', onQuizStarted);
    socket.on('question:started', onQuestionStarted);
    socket.on('quiz:finished', onQuizFinished);
    socket.on('chat:message', onChatMsg);
    socket.on('chat:reactionUpdated', onReact);
    socket.on('chat:typing', onTyping);

    if (socket.connected) {
      setConnected(true);
      joinRoom();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('participant:count', onCount);
      socket.off('quiz:started', onQuizStarted);
      socket.off('question:started', onQuestionStarted);
      socket.off('quiz:finished', onQuizFinished);
      socket.off('chat:message', onChatMsg);
      socket.off('chat:reactionUpdated', onReact);
      socket.off('chat:typing', onTyping);
    };
  }, [roomCode, token]);

  const myHouse = participant?.house || roomState?.participant?.house;
  const myId = participant?.id || roomState?.participant?.id;

  const houses =
    houseDistribution.length > 0
      ? houseDistribution
      : roomState?.houses?.length
        ? roomState.houses
        : [
            { slug: 'GRYFFINDOR', name: 'Gryffindor', primaryColor: '#8B151B', secondaryColor: '#D4AF37', members: [], onlineCount: 0, averageScore: 0 },
            { slug: 'SLYTHERIN', name: 'Slytherin', primaryColor: '#123D2B', secondaryColor: '#C0C5CE', members: [], onlineCount: 0, averageScore: 0 },
            { slug: 'HUFFLEPUFF', name: 'Hufflepuff', primaryColor: '#D4AF37', secondaryColor: '#321A12', members: [], onlineCount: 0, averageScore: 0 },
            { slug: 'RAVENCLAW', name: 'Ravenclaw', primaryColor: '#152E48', secondaryColor: '#B87333', members: [], onlineCount: 0, averageScore: 0 },
          ];

  return (
    <div className="winter-bg relative min-h-screen px-3 sm:px-6 py-4 sm:py-5 text-snow pb-24 lg:pb-6">
      <SnowAndSparkles lite />

      <div className="relative z-20 max-w-7xl mx-auto">
        {/* Top Header */}
        <header className="winter-glass-card rounded-2xl px-3.5 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <BrandCrest size="sm" className="shrink-0 h-10 sm:h-12" />
              <div className="min-w-0">
                <h1 className="font-display font-bold text-base sm:text-xl text-cream leading-tight truncate">
                  The Great Hall — Waiting Lobby
                </h1>
                <p className="font-ui text-[11px] sm:text-xs text-gold mt-0.5 truncate">
                  Room: <strong className="tracking-widest text-cream">{roomCode}</strong>
                  <span className="hidden sm:inline italic text-cream/85">
                    {' '}• Waiting for the Headmaster to start the quiz...
                  </span>
                </p>
              </div>
            </div>

            <span
              className={`sm:hidden shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-ui font-semibold border ${
                connected
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                  : 'bg-red-500/20 text-red-200 border-red-400/50'
              }`}
            >
              {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-ui text-xs shrink-0">
            <HouseBadge slug={myHouse?.slug} name={myHouse?.name} />
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-gold/50 text-cream font-semibold">
              <Users className="w-3.5 h-3.5 text-gold shrink-0" />
              {roomState?.connectedCount ?? 1} connected
            </span>
            <span
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold border ${
                connected
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                  : 'bg-red-500/20 text-red-200 border-red-400/50'
              }`}
            >
              {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            </span>
          </div>
        </header>

        <p className="sm:hidden text-center font-serif italic text-sm text-gold/95 mb-4">
          Waiting for the Headmaster to start the quiz...
        </p>

        {error && (
          <div className="mb-4 rounded-xl bg-red-900/60 border border-red-400 px-4 py-3 text-sm font-ui text-cream">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
          {/* Four House Sections */}
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {houses.map((h, idx) => {
              const isMyHouse = myHouse?.slug === h.slug;
              const members = h.members || [];
              return (
                <div
                  key={h.slug}
                  className={`winter-glass-card rounded-2xl p-4 flex flex-col h-full transition ${
                    isMyHouse ? 'ring-2 ring-gold shadow-[0_0_24px_rgba(212,175,55,0.35)]' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="font-display font-bold text-base sm:text-lg text-cream truncate">
                          {h.name}
                        </h2>
                        {isMyHouse && (
                          <span className="font-ui text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-gold text-[#091426] shrink-0">
                            Your House
                          </span>
                        )}
                      </div>
                      <p className="font-ui text-xs text-cream/75 mt-0.5">
                        {h.onlineCount ?? members.filter((m) => m.isConnected).length} online •{' '}
                        {members.length} total
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-display font-bold text-base sm:text-lg text-gold whitespace-nowrap">
                        {h.averageScore ?? 0} pts
                      </p>
                    </div>
                  </div>

                  {/* Mini Hanging Banner + Member List */}
                  <div className="flex items-start gap-3 flex-1 min-h-0">
                    <div className="hidden sm:block shrink-0">
                      <HouseBanner slug={h.slug} name={h.name} compact delay={idx * 0.6} />
                    </div>
                    <div className="flex-1 min-w-0 bg-black/25 rounded-xl p-2.5 h-36 sm:h-40 overflow-y-auto space-y-1.5 border border-white/10">
                      {members.length === 0 ? (
                        <div className="h-full flex items-center justify-center">
                          <p className="text-xs italic font-serif text-cream/55 text-center">
                            Awaiting wizards...
                          </p>
                        </div>
                      ) : (
                        members.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-2 text-xs font-ui px-2 py-1 rounded bg-white/5"
                          >
                            <span className="flex items-center gap-1.5 min-w-0 text-cream">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  m.isConnected ? 'bg-emerald-400' : 'bg-slate-500'
                                }`}
                              />
                              <span className="truncate">{m.displayName}</span>
                              {m.id === myId && <span className="text-gold text-[10px] shrink-0">(you)</span>}
                            </span>
                            <span className="text-gold/90 font-semibold shrink-0">{m.totalScore}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Side: Private House Group Chat (Desktop) */}
          <div className="hidden lg:block lg:col-span-4 min-h-[480px] lg:h-[calc(100vh-148px)] lg:max-h-[600px]">
            <HouseChatPanel roomCode={roomCode} myParticipantId={myId} myHouse={myHouse} />
          </div>
        </div>
      </div>

      {/* Floating Chat Drawer (Mobile) */}
      <FloatingMobileChat roomCode={roomCode} myParticipantId={myId} myHouse={myHouse} />
    </div>
  );
};
