import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, CheckCircle2, Clock, Crown, Send, Trophy, Wifi, WifiOff, XCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { getSocket, getTabId } from '../lib/socket';
import { getApiUrl } from '../lib/api';
import { useAuthStore } from '../store/useAuthStore';
import { useRoomStore } from '../store/useRoomStore';
import { BrandCrest } from '../components/BrandCrest';
import { HouseBadge } from '../components/HouseBanner';
import { CountdownTimer } from '../components/CountdownTimer';
import { FloatingMobileChat, HouseChatPanel } from '../components/HouseChat';
import { SnowAndSparkles } from '../components/SnowAndSparkles';
import { QuizProtection } from '../components/QuizProtection';

export const PlayPage: React.FC = () => {
  const { code = '' } = useParams();
  const roomCode = code.toUpperCase();
  const navigate = useNavigate();

  const token = useAuthStore((s) => s.participantTokens[roomCode]);
  const participant = useAuthStore((s) => s.participants[roomCode]);
  const updateParticipant = useAuthStore((s) => s.updateParticipant);

  const {
    connected,
    roomState,
    answerCount,
    mySubmission,
    revealedResult,
    leaderboard,
    clockOffsetMs,
    setConnected,
    applyRoomState,
    setActiveQuestion,
    setCounts,
    setAnswerCount,
    setMySubmission,
    setRevealedResult,
    setLeaderboard,
    markQuestionClosed,
    patchRoomState,
    addChatMessage,
    updateMessageReactions,
    setTypingUser,
  } = useRoomStore();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [textAnswer, setTextAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const activeQ = roomState?.activeQuestion;

  useEffect(() => {
    if (mySubmission && mySubmission.questionInstanceId === activeQ?.instanceId) {
      setSelectedIds(mySubmission.selectedOptionIds || []);
      setTextAnswer(mySubmission.answerText || '');
    } else {
      setSelectedIds([]);
      setTextAnswer('');
    }
    setFeedbackError(null);
  }, [activeQ?.instanceId]);

  useEffect(() => {
    if (!token) {
      navigate(`/?code=${roomCode}`, { replace: true });
      return;
    }

    const socket = getSocket();

    const syncRoom = (isReconnect = false) => {
      socket.emit(
        isReconnect ? 'room:reconnect' : 'room:join',
        { roomCode, token, tabId: getTabId(), role: 'PARTICIPANT' },
        (ack: any) => {
          if (ack?.ok && ack.data) {
            applyRoomState(ack.data);
            if (ack.data.participant) {
              updateParticipant(roomCode, ack.data.participant);
            }
            if (ack.data.status === 'FINISHED') {
              navigate(`/results/${roomCode}`);
            }
          }
        },
      );
    };

    const onConnect = () => {
      setConnected(true);
      syncRoom(true);
    };
    const onDisconnect = () => setConnected(false);
    const onCounts = (d: any) => setCounts(d);
    const onQuestionStarted = (q: any) => {
      setActiveQuestion(q);
      setSelectedIds([]);
      setTextAnswer('');
      setFeedbackError(null);
    };
    const onProgress = (d: any) => setAnswerCount(d.responseCount);
    const onQuestionClosed = (d: any) => markQuestionClosed(d.instanceId);
    const onResult = (r: any) => setRevealedResult(r);
    const onLeaderboard = (lb: any) => {
      setLeaderboard(lb);
      const me = lb.individual?.find((p: any) => p.participantId === participant?.id);
      if (me) {
        updateParticipant(roomCode, { totalScore: me.totalScore, correctCount: me.correctCount });
      }
    };
    const onVis = (d: any) => patchRoomState({ leaderboardShown: d.shown });
    const onPaused = (d: any) => patchRoomState({ status: 'PAUSED', remainingMsPause: d.remainingMs });
    const onResumed = (d: any) => {
      patchRoomState({ status: 'LIVE', remainingMsPause: null });
      if (d.deadlineAt && roomState?.activeQuestion) {
        patchRoomState({ activeQuestion: { ...roomState.activeQuestion, deadlineAt: d.deadlineAt } });
      }
    };
    const onFinished = (d: any) => {
      if (d.leaderboard) setLeaderboard(d.leaderboard);
      navigate(`/results/${roomCode}`);
    };
    const onChatMsg = (m: any) => addChatMessage(m, true);
    const onReact = (d: any) => updateMessageReactions(d.messageId, d.reactions);
    const onTyping = (d: any) => setTypingUser(d.participantId, d.displayName, d.isTyping);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('participant:count', onCounts);
    socket.on('question:started', onQuestionStarted);
    socket.on('answer:progress', onProgress);
    socket.on('question:closed', onQuestionClosed);
    socket.on('question:result', onResult);
    socket.on('leaderboard:updated', onLeaderboard);
    socket.on('leaderboard:visibility', onVis);
    socket.on('quiz:paused', onPaused);
    socket.on('quiz:resumed', onResumed);
    socket.on('quiz:finished', onFinished);
    socket.on('chat:message', onChatMsg);
    socket.on('chat:reactionUpdated', onReact);
    socket.on('chat:typing', onTyping);

    if (socket.connected) {
      setConnected(true);
      syncRoom(false);
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('participant:count', onCounts);
      socket.off('question:started', onQuestionStarted);
      socket.off('answer:progress', onProgress);
      socket.off('question:closed', onQuestionClosed);
      socket.off('question:result', onResult);
      socket.off('leaderboard:updated', onLeaderboard);
      socket.off('leaderboard:visibility', onVis);
      socket.off('quiz:paused', onPaused);
      socket.off('quiz:resumed', onResumed);
      socket.off('quiz:finished', onFinished);
      socket.off('chat:message', onChatMsg);
      socket.off('chat:reactionUpdated', onReact);
      socket.off('chat:typing', onTyping);
    };
  }, [roomCode, token]);

  const myHouse = participant?.house || roomState?.participant?.house;
  const myId = participant?.id || roomState?.participant?.id;
  const isSubmitted = Boolean(mySubmission && activeQ && mySubmission.questionInstanceId === activeQ.instanceId);
  const isClosed = activeQ?.status === 'CLOSED' || activeQ?.status === 'REVEALED';
  const isRevealed = activeQ?.status === 'REVEALED' && revealedResult?.instanceId === activeQ.instanceId;
  const isPaused = roomState?.status === 'PAUSED';
  const isMulti = activeQ?.type === 'MULTIPLE_SELECT';
  const isTextMode = Boolean(
    activeQ && (activeQ.type === 'TEXT' || (activeQ.type === 'IMAGE' && activeQ.options.length === 0)),
  );
  const showLeaderboardOverlay = Boolean(roomState?.leaderboardShown && leaderboard);

  const myHouseScore = leaderboard?.houses?.find((h) => h.slug === myHouse?.slug)?.averageScore ?? 0;

  const myAnswerWasCorrect =
    isRevealed &&
    isSubmitted &&
    revealedResult &&
    (isTextMode
      ? mySubmission?.isCorrect
      : mySubmission?.selectedOptionIds?.some((id) => revealedResult.correctOptionIds.includes(id)));

  const handleToggleOption = (optionId: string) => {
    if (isSubmitted || isClosed || isPaused) return;
    if (isMulti) {
      setSelectedIds((prev) =>
        prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId],
      );
    } else {
      setSelectedIds([optionId]);
    }
  };

  const handleSubmit = () => {
    if (!activeQ || isSubmitted || isClosed || isPaused || submitting) return;
    if (isTextMode && !textAnswer.trim()) {
      setFeedbackError('Please enter your answer first.');
      return;
    }
    if (!isTextMode && selectedIds.length === 0) {
      setFeedbackError('Please select an answer option first.');
      return;
    }
    setSubmitting(true);
    setFeedbackError(null);
    getSocket().emit(
      'answer:submit',
      {
        roomCode,
        questionInstanceId: activeQ.instanceId,
        selectedOptionIds: isTextMode ? [] : selectedIds,
        answerText: isTextMode ? textAnswer.trim() : undefined,
      },
      (ack: any) => {
        setSubmitting(false);
        if (ack?.ok && ack.data) {
          setMySubmission(ack.data);
        } else {
          setFeedbackError(ack?.error || 'Could not submit answer.');
        }
      },
    );
  };

  const isQuizProtected = Boolean(activeQ && !showLeaderboardOverlay);

  return (
    <div className={`winter-bg relative min-h-screen px-3 sm:px-5 py-3 sm:py-5 text-snow pb-24 lg:pb-6 ${isQuizProtected ? 'quiz-protected' : ''}`}>
      <SnowAndSparkles lite />
      <QuizProtection
        active={isQuizProtected}
        participantName={participant?.displayName || roomState?.participant?.displayName || 'Wizard'}
        roomCode={roomCode}
      />

      <div className="relative z-20 max-w-7xl mx-auto">
        {/* TOP SECTION: Crisply aligned on both mobile (2 clean rows) and desktop (1 row) */}
        <header className="winter-glass-card rounded-2xl px-3.5 sm:px-5 py-3 mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <BrandCrest size="sm" className="shrink-0 h-10 sm:h-12" />
              <div className="min-w-0">
                <p className="font-display font-bold text-sm sm:text-base text-cream leading-tight truncate">
                  {participant?.displayName || roomState?.participant?.displayName || 'Wizard'}
                </p>
                <div className="mt-1">
                  <HouseBadge slug={myHouse?.slug} name={myHouse?.name} />
                </div>
              </div>
            </div>

            {/* Mobile Wifi indicator stays pinned top-right */}
            <span
              className={`sm:hidden shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-ui font-semibold border ${
                connected
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                  : 'bg-red-500/20 text-red-200 border-red-400/50'
              }`}
            >
              {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-3 font-ui text-xs shrink-0">
            <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-gold/50 text-center">
              <div className="text-[10px] uppercase tracking-wider text-gold leading-none">House Score</div>
              <div className="font-display font-bold text-sm sm:text-base text-cream mt-0.5 leading-tight">
                {myHouseScore} pts
              </div>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-gold/50 text-center">
              <div className="text-[10px] uppercase tracking-wider text-gold leading-none">Question</div>
              <div className="font-display font-bold text-sm sm:text-base text-cream mt-0.5 leading-tight">
                {activeQ ? `${activeQ.orderIndex + 1}/${activeQ.totalQuestions}` : '—'}
              </div>
            </div>
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full font-semibold border ${
                connected
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                  : 'bg-red-500/20 text-red-200 border-red-400/50'
              }`}
              title={connected ? 'Connected live' : 'Reconnecting'}
            >
              {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{connected ? 'Live' : 'Offline'}</span>
            </span>
          </div>
        </header>

        {/* Main Desktop 2-Column Layout: Balanced height alignment */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
          {/* CENTER SECTION */}
          <div className="lg:col-span-8 flex flex-col gap-4 min-w-0">
            <div className="flex-1 flex flex-col">
              <AnimatePresence mode="wait">
                {showLeaderboardOverlay && leaderboard ? (
                  <motion.div
                    key="lb-overlay"
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    className="parchment-card rounded-2xl p-4 sm:p-7 text-dark-brown flex-1 flex flex-col justify-between"
                  >
                    <div>
                      <div className="text-center mb-4 sm:mb-5">
                        <div className="flex items-center justify-center gap-2 text-[#8B151B]">
                          <Trophy className="w-6 h-6 sm:w-7 sm:h-7 text-gold shrink-0" />
                          <h2 className="font-display text-lg sm:text-2xl md:text-3xl font-bold leading-tight">
                            HOUSE CUP LEADERBOARD
                          </h2>
                          <Trophy className="w-6 h-6 sm:w-7 sm:h-7 text-gold shrink-0" />
                        </div>
                        {isRevealed && isSubmitted && (
                          <p
                            className={`inline-flex items-center gap-1.5 mt-2.5 px-3.5 py-1 rounded-full font-ui text-xs font-bold ${
                              myAnswerWasCorrect
                                ? 'bg-emerald-800 text-cream'
                                : 'bg-[#8B151B] text-cream'
                            }`}
                          >
                            {myAnswerWasCorrect ? (
                              <CheckCircle2 className="w-4 h-4 text-gold shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 shrink-0" />
                            )}
                            {myAnswerWasCorrect
                              ? 'Your answer was CORRECT! (+100 pts)'
                              : 'Your answer was incorrect'}
                          </p>
                        )}
                        {isRevealed && revealedResult?.explanation && (
                          <p className="font-body italic text-sm text-dark-brown/85 mt-2 max-w-xl mx-auto">
                            {revealedResult.explanation}
                          </p>
                        )}
                      </div>

                      {/* Animated House Standings */}
                      <div className="space-y-2.5 sm:space-y-3">
                        {leaderboard.houses.map((h) => (
                          <motion.div
                            layout
                            key={h.houseId}
                            initial={{ opacity: 0, x: -12 }}
                            animate={{ opacity: 1, x: 0 }}
                            className={`rounded-xl px-3 sm:px-4 py-3 flex items-center justify-between gap-2 border-2 shadow-md ${
                              h.slug === myHouse?.slug
                                ? 'bg-snow border-[#8B151B] ring-2 ring-gold'
                                : 'bg-snow/85 border-gold/60'
                            }`}
                          >
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                              <span className="font-display font-bold text-lg sm:text-xl w-6 sm:w-8 text-[#8B151B] flex items-center justify-center shrink-0">
                                {h.rank === 1 ? <Crown className="w-5 h-5 text-gold" /> : h.rank}
                              </span>
                              <div className="min-w-0">
                                <HouseBadge slug={h.slug} name={h.name} />
                              </div>
                              <span className="font-ui text-xs text-dark-brown/70 hidden sm:inline shrink-0">
                                {h.memberCount} {h.memberCount === 1 ? 'member' : 'members'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                              <span className="font-display font-bold text-base sm:text-xl text-dark-brown whitespace-nowrap">
                                {h.averageScore} pts
                              </span>
                              {(h.lastQuestionDelta ?? 0) > 0 && (
                                <span className="font-ui text-[11px] sm:text-xs font-extrabold px-2 py-0.5 rounded-full bg-emerald-800 text-gold whitespace-nowrap">
                                  +{h.lastQuestionDelta}
                                </span>
                              )}
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    </div>

                    <p className="text-center font-serif italic text-sm sm:text-base text-[#8B151B] mt-5 animate-pulse">
                      Waiting for the Headmaster to launch the next question...
                    </p>
                  </motion.div>
                ) : activeQ ? (
                  <motion.div
                    key={activeQ.instanceId}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="parchment-card rounded-2xl p-4 sm:p-7 text-dark-brown flex-1 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3 mb-4">
                        <div className="min-w-0 flex-1">
                          <p className="font-ui text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#8B151B] truncate">
                            {activeQ.roundTitle || activeQ.category}
                          </p>
                          <p className="font-display font-bold text-base sm:text-lg text-dark-brown mt-0.5">
                            Question {activeQ.orderIndex + 1} of {activeQ.totalQuestions}
                          </p>
                          {isMulti && (
                            <p className="font-ui text-[11px] text-[#8B151B] font-semibold mt-0.5">
                              Select all that apply
                            </p>
                          )}
                        </div>
                        <CountdownTimer
                          deadlineAt={activeQ.deadlineAt}
                          timerSeconds={activeQ.timerSeconds}
                          clockOffsetMs={clockOffsetMs}
                          paused={isPaused}
                          remainingMsPause={roomState?.remainingMsPause}
                          size={72}
                        />
                      </div>

                      {isPaused && (
                        <div className="mb-4 rounded-xl bg-gold/30 border border-gold px-4 py-2 text-center font-ui text-xs sm:text-sm font-bold text-dark-brown">
                          Quiz paused by the Headmaster. Timer frozen.
                        </div>
                      )}

                      <h2 className="font-body font-bold text-lg sm:text-2xl leading-snug text-dark-brown mb-4 break-words">
                        {activeQ.prompt}
                      </h2>

                      {activeQ.codeSnippet && (
                        <pre className="mb-4 p-3.5 sm:p-4 rounded-xl bg-[#091426] text-cream font-mono text-xs sm:text-sm overflow-x-auto border-2 border-gold/60">
                          <code>{activeQ.codeSnippet}</code>
                        </pre>
                      )}

                      {activeQ.imageUrl && (
                        <div className="mb-4 flex justify-center">
                          <img
                            src={activeQ.imageUrl.startsWith('/api/') ? getApiUrl(activeQ.imageUrl) : activeQ.imageUrl}
                            alt="Guess the image"
                            className="max-h-64 w-auto max-w-full rounded-xl border-2 border-gold shadow-lg object-contain bg-snow"
                          />
                        </div>
                      )}

                      {isTextMode ? (
                        <div className="mb-4">
                          <input
                            type="text"
                            disabled={isSubmitted || isClosed || isPaused}
                            value={textAnswer}
                            onChange={(e) => setTextAnswer(e.target.value)}
                            placeholder={activeQ.type === 'IMAGE' ? 'Guess what is in the image...' : 'Type your answer...'}
                            className="w-full px-4 py-3.5 rounded-xl bg-snow border-2 border-gold focus:border-[#8B151B] focus:outline-none font-body text-base sm:text-lg text-dark-brown"
                          />
                          {isRevealed && revealedResult?.correctAnswerText && (
                            <p className="mt-2 font-ui text-sm font-bold text-emerald-800">
                              Correct Answer: {revealedResult.correctAnswerText}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mb-4">
                          {activeQ.options.map((opt) => {
                            const isSelected = selectedIds.includes(opt.id);
                            const isCorrectOpt = isRevealed && revealedResult?.correctOptionIds.includes(opt.id);
                            const isWrongSelected = isRevealed && isSelected && !isCorrectOpt;

                            let stateClass =
                              'bg-snow border-gold/70 text-dark-brown hover:border-[#8B151B] hover:bg-cream';
                            if (isCorrectOpt) {
                              stateClass = 'bg-emerald-800 text-cream border-gold ring-2 ring-gold';
                            } else if (isWrongSelected) {
                              stateClass = 'bg-[#8B151B] text-cream border-red-950';
                            } else if (isSelected) {
                              stateClass = 'bg-[#8B151B] text-cream border-gold ring-2 ring-gold shadow-md';
                            }

                            return (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={isSubmitted || isClosed || isPaused}
                                onClick={() => handleToggleOption(opt.id)}
                                className={`flex items-center justify-between gap-2.5 w-full h-full min-h-[60px] text-left px-3.5 sm:px-4 py-3 rounded-xl border-2 transition font-body text-base sm:text-lg font-semibold ${stateClass} disabled:cursor-not-allowed`}
                              >
                                <span className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                                  <span
                                    className={`inline-flex items-center justify-center w-8 h-8 rounded-full font-display font-bold text-sm shrink-0 border ${
                                      isSelected || isCorrectOpt
                                        ? 'bg-snow text-dark-brown border-gold'
                                        : 'bg-parchment border-dark-brown/40 text-dark-brown'
                                    }`}
                                  >
                                    {opt.label}
                                  </span>
                                  <span className="break-words leading-snug">{opt.text}</span>
                                </span>
                                {isSelected && !isRevealed && <Check className="w-5 h-5 text-gold shrink-0" />}
                                {isCorrectOpt && <CheckCircle2 className="w-5 h-5 text-gold shrink-0" />}
                                {isWrongSelected && <XCircle className="w-5 h-5 text-cream shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {feedbackError && (
                        <div className="mb-3 rounded-xl bg-[#8B151B]/12 border border-[#8B151B]/40 px-3.5 py-2 text-xs sm:text-sm font-ui text-[#8B151B]">
                          {feedbackError}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-3 border-t border-gold/60 mt-2">
                      <span className="font-ui text-xs text-dark-brown/75 text-center sm:text-left">
                        {answerCount} {answerCount === 1 ? 'wizard has' : 'wizards have'} submitted
                      </span>
                      {isSubmitted ? (
                        <div className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-emerald-800 text-cream border border-gold font-ui text-xs sm:text-sm font-bold">
                          <CheckCircle2 className="w-4 h-4 text-gold shrink-0" />
                          Your answer has been locked!
                        </div>
                      ) : isClosed ? (
                        <div className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-dark-brown text-cream font-ui text-xs sm:text-sm font-semibold">
                          <Clock className="w-4 h-4 text-gold shrink-0" />
                          Time Expired
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={handleSubmit}
                          disabled={submitting || isPaused}
                          className="wax-seal-btn w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full font-display font-bold text-sm tracking-wide disabled:opacity-60"
                        >
                          <Send className="w-4 h-4 text-gold shrink-0" />
                          {submitting ? 'LOCKING...' : 'SUBMIT ANSWER'}
                        </button>
                      )}
                    </div>
                  </motion.div>
                ) : (
                  <div className="parchment-card rounded-2xl p-8 sm:p-10 text-center text-dark-brown flex-1 flex flex-col items-center justify-center">
                    <Clock className="w-10 h-10 text-gold mx-auto mb-3 animate-pulse" />
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-[#8B151B]">
                      Waiting for the Headmaster...
                    </h2>
                    <p className="font-serif italic text-base sm:text-lg text-dark-brown/80 mt-1 max-w-md">
                      Discuss strategy with your housemates while the next question loads!
                    </p>
                  </div>
                )}
              </AnimatePresence>
            </div>

            {/* BOTTOM SECTION: Live scores of all four houses */}
            {leaderboard?.houses && leaderboard.houses.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 shrink-0">
                {leaderboard.houses.map((h) => (
                  <div
                    key={h.houseId}
                    className={`winter-glass-card rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 min-w-0 ${
                      h.slug === myHouse?.slug ? 'ring-1 ring-gold' : ''
                    }`}
                  >
                    <span className="font-display font-bold text-[11px] sm:text-xs text-cream truncate">
                      {h.name}
                    </span>
                    <span className="font-display font-bold text-xs sm:text-sm text-gold shrink-0">
                      {h.averageScore}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT SECTION: Private House Group Chat (Desktop) — aligned height with question column */}
          <div className="hidden lg:block lg:col-span-4 min-h-[520px] lg:h-[calc(100vh-148px)] lg:max-h-[680px] sticky top-4">
            <HouseChatPanel roomCode={roomCode} myParticipantId={myId} myHouse={myHouse} />
          </div>
        </div>
      </div>

      {/* MOBILE FLOATING CHAT DRAWER */}
      <FloatingMobileChat roomCode={roomCode} myParticipantId={myId} myHouse={myHouse} />
    </div>
  );
};
