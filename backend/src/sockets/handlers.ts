import { Server, Socket } from 'socket.io';
import {
  AnswerModel,
  EventLogModel,
  EventModel,
  HouseMessageModel,
  HouseModel,
  ParticipantModel,
  ParticipantSessionModel,
  QuestionInstanceModel,
  QuestionModel,
  QuizRoundModel,
  RoomModel,
  toId,
} from '../models';
import { isRedisReady, redis, redisKeys } from '../config/redis';
import { normalizeRoomCode } from '../utils/code';
import { verifyAdminToken, verifyParticipantToken } from '../utils/crypto';
import { ADMIN_COOKIE, PARTICIPANT_COOKIE } from '../middleware/auth';
import {
  getAnswerStats,
  getRevealPayload,
  getSelectedQuestions,
  sanitizeQuestionForClient,
  startQuestionByIndex,
  submitAnswerAtomic,
} from '../services/quiz.service';
import { computeLeaderboard } from '../services/leaderboard.service';
import { logger } from '../utils/logger';
import {
  AckResponse,
  answerSubmitSchema,
  chatReactSchema,
  chatSendSchema,
  chatTypingSchema,
  hostActionSchema,
  participantReadySchema,
  roomJoinSchema,
} from './types';

const roomTimers = new Map<string, NodeJS.Timeout>();

function parseCookies(cookieHeader?: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    map[key] = val;
  }
  return map;
}

export function clearRoomTimer(roomCode: string) {
  const existing = roomTimers.get(roomCode);
  if (existing) {
    clearTimeout(existing);
    roomTimers.delete(roomCode);
  }
}

export const roomName = (code: string) => `room:${code.toUpperCase()}`;
export const hostRoomName = (code: string) => `host:${code.toUpperCase()}`;
export const houseRoomName = (code: string, houseSlug: string) =>
  `house:${code.toUpperCase()}:${houseSlug.toUpperCase()}`;

export function scheduleAutoClose(
  io: Server,
  roomCode: string,
  eventId: string,
  instanceId: string,
  deadlineAt: Date,
) {
  clearRoomTimer(roomCode);
  const delayMs = Math.max(0, deadlineAt.getTime() - Date.now());
  const timer = setTimeout(async () => {
    try {
      const now = new Date();
      const updated = await QuestionInstanceModel.updateOne(
        { _id: instanceId, status: 'ACTIVE' },
        { $set: { status: 'REVEALED', closedAt: now, revealedAt: now } },
      );

      if (updated.modifiedCount > 0) {
        await EventModel.findByIdAndUpdate(eventId, { $set: { leaderboardShown: true } });

        const [reveal, lb] = await Promise.all([
          getRevealPayload(instanceId),
          computeLeaderboard(eventId, roomCode),
        ]);

        io.to(roomName(roomCode)).emit('question:closed', {
          instanceId,
          closedAt: now.toISOString(),
          reason: 'TIMER_EXPIRED',
          stats: reveal.stats ? { totalResponses: reveal.stats.totalResponses } : undefined,
        });
        io.to(roomName(roomCode)).emit('question:result', reveal);
        io.to(roomName(roomCode)).emit('leaderboard:updated', lb);
        io.to(roomName(roomCode)).emit('leaderboard:visibility', { shown: true });

        if (reveal.stats) {
          io.to(hostRoomName(roomCode)).emit('host:answerStats', reveal.stats);
        }
        logger.info(`Auto-closed & revealed question ${instanceId} in room ${roomCode}`);
      }
    } catch (err) {
      logger.error(`Error auto-closing question ${instanceId}`, err);
    } finally {
      roomTimers.delete(roomCode);
    }
  }, delayMs);
  roomTimers.set(roomCode, timer);
}

export async function broadcastParticipantCounts(io: Server, roomCode: string, eventId: string) {
  const [houses, participants, lb] = await Promise.all([
    HouseModel.find({ eventId }).sort({ slug: 1 }).lean<any>(),
    ParticipantModel.find({ eventId, isRemoved: false }).sort({ joinedAt: 1 }).lean<any>(),
    computeLeaderboard(eventId, roomCode),
  ]);

  const total = participants.length;
  const connected = participants.filter((p: any) => p.isConnected).length;
  const ready = participants.filter((p: any) => p.isReady).length;

  const distribution = houses.map((h: any) => {
    const hid = toId(h);
    const members = participants
      .filter((p: any) => String(p.houseId) === hid)
      .map((m: any) => ({
        id: toId(m),
        displayName: m.displayName,
        isConnected: m.isConnected,
        isReady: m.isReady,
        totalScore: m.totalScore,
      }));
    const lbHouse = lb.houses.find((lh) => lh.houseId === hid);
    return {
      houseId: hid,
      slug: h.slug,
      name: h.name,
      primaryColor: h.primaryColor,
      secondaryColor: h.secondaryColor,
      count: members.length,
      onlineCount: members.filter((m: any) => m.isConnected).length,
      averageScore: lbHouse?.averageScore ?? 0,
      lastQuestionDelta: lbHouse?.lastQuestionDelta ?? 0,
      members,
    };
  });

  io.to(roomName(roomCode)).emit('participant:count', {
    total,
    connected,
    disconnected: Math.max(0, total - connected),
    ready,
    houses: distribution,
  });
}

async function getHouseMessages(eventId: string, houseId: string) {
  const rows = await HouseMessageModel.find({ eventId, houseId }).sort({ createdAt: 1 }).limit(100).lean<any>();
  const participantIds = Array.from(new Set(rows.map((r: any) => r.participantId)));
  const onlineMap = new Map<string, boolean>();
  if (participantIds.length > 0) {
    const parts = await ParticipantModel.find({ _id: { $in: participantIds } })
      .select({ _id: 1, isConnected: 1 })
      .lean<any>();
    for (const p of parts) onlineMap.set(toId(p), Boolean(p.isConnected));
  }

  return rows.map((m: any) => ({
    id: toId(m),
    houseId: m.houseId,
    participantId: m.participantId,
    senderName: m.senderName,
    senderOnline: onlineMap.get(m.participantId) ?? false,
    content: m.content,
    reactions: (m.reactions as Record<string, string[]>) || {},
    createdAt: new Date(m.createdAt).toISOString(),
  }));
}

export async function buildRoomStateSnapshot(roomCode: string, participantId?: string) {
  const room = await RoomModel.findOne({ code: roomCode }).lean<any>();
  if (!room) return null;
  const event = await EventModel.findById(room.eventId).lean<any>();
  if (!event) return null;

  const [housesRaw, selectedQuestions] = await Promise.all([
    HouseModel.find({ eventId: room.eventId }).sort({ slug: 1 }).lean<any>(),
    getSelectedQuestions(room.eventId),
  ]);
  const totalQuestions = selectedQuestions.length;

  let activeQuestion = null;
  let mySubmission = null;
  let revealedResult = null;
  let answerCount = 0;

  if (room.activeInstanceId) {
    const instance = await QuestionInstanceModel.findById(room.activeInstanceId).lean<any>();
    if (instance) {
      const question = await QuestionModel.findById(instance.questionId).lean<any>();
      if (question) {
        const round = question.roundId ? await QuizRoundModel.findById(question.roundId).lean<any>() : null;
        activeQuestion = {
          ...sanitizeQuestionForClient(instance, question, round?.title ?? null, totalQuestions),
          status: instance.status,
          closedAt: instance.closedAt ? new Date(instance.closedAt).toISOString() : null,
          revealedAt: instance.revealedAt ? new Date(instance.revealedAt).toISOString() : null,
        };
      }
      answerCount = await AnswerModel.countDocuments({ questionInstanceId: toId(instance) });

      if (participantId) {
        const ans = await AnswerModel.findOne({
          eventId: room.eventId,
          questionInstanceId: toId(instance),
          participantId,
        }).lean<any>();
        if (ans) {
          mySubmission = {
            answerId: toId(ans),
            questionInstanceId: ans.questionInstanceId,
            selectedOptionIds: ans.selectedOptionIds,
            answerText: ans.answerText,
            submittedAt: new Date(ans.submittedAt).toISOString(),
            isCorrect: instance.status === 'REVEALED' ? ans.isCorrect : undefined,
            awardedPoints: instance.status === 'REVEALED' ? ans.awardedPoints : undefined,
          };
        }
      }

      if (instance.status === 'REVEALED') {
        revealedResult = await getRevealPayload(toId(instance));
      }
    }
  }

  let participantInfo = null;
  let houseMessages: any[] = [];
  if (participantId) {
    const p = await ParticipantModel.findById(participantId).lean<any>();
    if (p && !p.isRemoved) {
      const h = p.houseId ? housesRaw.find((hr: any) => toId(hr) === String(p.houseId)) : null;
      participantInfo = {
        id: toId(p),
        displayName: p.displayName,
        isReady: p.isReady,
        totalScore: p.totalScore,
        correctCount: p.correctCount,
        house: h
          ? {
              id: toId(h),
              slug: h.slug,
              name: h.name,
              primaryColor: h.primaryColor,
              secondaryColor: h.secondaryColor,
            }
          : null,
      };
      if (p.houseId) {
        houseMessages = await getHouseMessages(room.eventId, String(p.houseId));
      }
    }
  }

  const [participants, lb] = await Promise.all([
    ParticipantModel.find({ eventId: room.eventId, isRemoved: false }).sort({ joinedAt: 1 }).lean<any>(),
    computeLeaderboard(room.eventId, room.code),
  ]);

  const housesWithMembers = housesRaw.map((h: any) => {
    const hid = toId(h);
    const members = participants
      .filter((p: any) => String(p.houseId) === hid)
      .map((m: any) => ({
        id: toId(m),
        displayName: m.displayName,
        isConnected: m.isConnected,
        isReady: m.isReady,
        totalScore: m.totalScore,
      }));
    const lbHouse = lb.houses.find((lh) => lh.houseId === hid);
    return {
      houseId: hid,
      slug: h.slug,
      name: h.name,
      primaryColor: h.primaryColor,
      secondaryColor: h.secondaryColor,
      count: members.length,
      onlineCount: members.filter((m: any) => m.isConnected).length,
      averageScore: lbHouse?.averageScore ?? 0,
      lastQuestionDelta: lbHouse?.lastQuestionDelta ?? 0,
      members,
    };
  });

  return {
    roomCode: room.code,
    eventId: room.eventId,
    title: event.title,
    subtitle: event.subtitle,
    mode: event.mode,
    status: event.status,
    registrationOpen: event.registrationOpen,
    isLocked: room.isLocked,
    leaderboardShown: event.leaderboardShown,
    currentIndex: room.currentIndex,
    totalQuestions,
    remainingMsPause: room.remainingMsPause,
    participantCount: participants.length,
    connectedCount: participants.filter((p: any) => p.isConnected).length,
    serverNow: new Date().toISOString(),
    activeQuestion,
    answerCount,
    mySubmission,
    revealedResult,
    participant: participantInfo,
    houses: housesWithMembers,
    houseMessages,
    leaderboard: lb,
  };
}

interface SocketData {
  roomCode?: string;
  eventId?: string;
  role?: 'PARTICIPANT' | 'HOST' | 'DISPLAY';
  participantId?: string;
  houseId?: string;
  houseSlug?: string;
  displayName?: string;
  adminId?: string;
}

export function registerSocketHandlers(io: Server, socket: Socket) {
  const data = socket.data as SocketData;
  const cookies = parseCookies(socket.handshake.headers.cookie);

  const authHost = (explicitToken?: string) => {
    const token = explicitToken || cookies[ADMIN_COOKIE];
    if (!token) return null;
    try {
      const payload = verifyAdminToken(token);
      return payload.role === 'HOST' ? payload : null;
    } catch {
      return null;
    }
  };

  const authParticipant = (explicitToken?: string) => {
    const token = explicitToken || cookies[PARTICIPANT_COOKIE];
    if (!token) return null;
    try {
      const payload = verifyParticipantToken(token);
      return payload.role === 'PARTICIPANT' ? payload : null;
    } catch {
      return null;
    }
  };

  const handleJoin = async (raw: unknown, ack?: (res: AckResponse) => void, isReconnect = false) => {
    try {
      const parsed = roomJoinSchema.safeParse(raw);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid room join payload.', code: 'VALIDATION_ERROR' });
        return;
      }

      const code = normalizeRoomCode(parsed.data.roomCode);
      const room = await RoomModel.findOne({ code }).lean<any>();
      if (!room) {
        ack?.({ ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' });
        return;
      }
      const event = await EventModel.findById(room.eventId).lean<any>();
      if (!event) {
        ack?.({ ok: false, error: 'Event not found.', code: 'EVENT_NOT_FOUND' });
        return;
      }

      const requestedRole = parsed.data.role;

      if (requestedRole === 'HOST') {
        const admin = authHost(parsed.data.token);
        if (!admin || admin.sub !== event.adminId) {
          ack?.({ ok: false, error: 'Host authorization required.', code: 'FORBIDDEN' });
          return;
        }
        data.role = 'HOST';
        data.adminId = admin.sub;
        data.roomCode = code;
        data.eventId = room.eventId;
        await socket.join(roomName(code));
        await socket.join(hostRoomName(code));

        const state = await buildRoomStateSnapshot(code);
        socket.emit('room:state', state);
        if (room.activeInstanceId) {
          const stats = await getAnswerStats(room.activeInstanceId);
          if (stats) socket.emit('host:answerStats', stats);
        }
        ack?.({ ok: true, data: state });
        return;
      }

      if (requestedRole === 'DISPLAY') {
        data.role = 'DISPLAY';
        data.roomCode = code;
        data.eventId = room.eventId;
        await socket.join(roomName(code));

        const state = await buildRoomStateSnapshot(code);
        socket.emit('room:state', state);
        if (event.leaderboardShown || event.status === 'FINISHED') {
          const lb = await computeLeaderboard(room.eventId, code);
          socket.emit('leaderboard:updated', lb);
        }
        ack?.({ ok: true, data: state });
        return;
      }

      // PARTICIPANT role
      const pToken = authParticipant(parsed.data.token);
      if (!pToken || pToken.roomCode !== code || pToken.eventId !== room.eventId) {
        ack?.({ ok: false, error: 'Valid participant session required for this room.', code: 'UNAUTHORIZED' });
        return;
      }

      const participant = await ParticipantModel.findOne({
        _id: pToken.sub,
        eventId: room.eventId,
        isRemoved: false,
      }).lean<any>();
      if (!participant) {
        ack?.({ ok: false, error: 'Participant not found or removed by host.', code: 'PARTICIPANT_REMOVED' });
        return;
      }

      const house = participant.houseId ? await HouseModel.findById(participant.houseId).lean<any>() : null;

      data.role = 'PARTICIPANT';
      data.participantId = toId(participant);
      data.displayName = participant.displayName;
      data.houseId = house ? toId(house) : undefined;
      data.houseSlug = house?.slug;
      data.roomCode = code;
      data.eventId = room.eventId;

      await socket.join(roomName(code));
      if (house?.slug) {
        await socket.join(houseRoomName(code, house.slug));
      }

      await ParticipantModel.findByIdAndUpdate(participant._id, {
        $set: { isConnected: true, lastSeenAt: new Date() },
      });

      if (parsed.data.tabId) {
        await ParticipantSessionModel.updateMany(
          { _id: pToken.sessionId, participantId: toId(participant) },
          { $set: { activeTabId: parsed.data.tabId, lastUsedAt: new Date() } },
        );
      }

      if (isRedisReady()) {
        try {
          await redis.sadd(redisKeys.roomPresence(code), toId(participant));
        } catch {
          // non-fatal
        }
      }

      const state = await buildRoomStateSnapshot(code, toId(participant));
      if (isReconnect) {
        socket.emit('connection:restored', state);
      } else {
        socket.emit('room:joined', state);
        if (house) {
          socket.emit('house:assigned', {
            house: {
              id: toId(house),
              slug: house.slug,
              name: house.name,
              primaryColor: house.primaryColor,
              secondaryColor: house.secondaryColor,
            },
          });
        }
      }

      if (state?.leaderboard && (event.leaderboardShown || event.status === 'FINISHED')) {
        socket.emit('leaderboard:updated', state.leaderboard);
      }

      await broadcastParticipantCounts(io, code, room.eventId);
      ack?.({ ok: true, data: state });
    } catch (err) {
      logger.error('Socket room join failed', err);
      ack?.({ ok: false, error: 'Failed to join room.', code: 'INTERNAL_ERROR' });
    }
  };

  socket.on('room:join', (payload, ack) => handleJoin(payload, ack, false));
  socket.on('room:reconnect', (payload, ack) => handleJoin(payload, ack, true));

  // Private House Group Chat
  socket.on('chat:send', async (raw, ack?: (res: AckResponse) => void) => {
    try {
      const parsed = chatSendSchema.safeParse(raw);
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Message cannot be empty (max 500 chars).' });
      }
      if (
        data.role !== 'PARTICIPANT' ||
        !data.participantId ||
        !data.eventId ||
        !data.roomCode ||
        !data.houseId ||
        !data.houseSlug
      ) {
        return ack?.({ ok: false, error: 'You must belong to a house to chat.', code: 'FORBIDDEN' });
      }

      const saved = await HouseMessageModel.create({
        eventId: data.eventId,
        houseId: data.houseId,
        participantId: data.participantId,
        senderName: data.displayName || 'Wizard',
        content: parsed.data.content,
        reactions: {},
      });

      const msgPayload = {
        id: toId(saved),
        houseId: saved.houseId,
        participantId: saved.participantId,
        senderName: saved.senderName,
        senderOnline: true,
        content: saved.content,
        reactions: {},
        createdAt: new Date(saved.createdAt).toISOString(),
      };

      io.to(houseRoomName(data.roomCode, data.houseSlug)).emit('chat:message', msgPayload);
      ack?.({ ok: true, data: msgPayload });
    } catch (err) {
      logger.error('chat:send error', err);
      ack?.({ ok: false, error: 'Failed to send message.' });
    }
  });

  socket.on('chat:react', async (raw, ack?: (res: AckResponse) => void) => {
    try {
      const parsed = chatReactSchema.safeParse(raw);
      if (
        !parsed.success ||
        data.role !== 'PARTICIPANT' ||
        !data.participantId ||
        !data.houseId ||
        !data.houseSlug ||
        !data.roomCode
      ) {
        return ack?.({ ok: false, error: 'Unauthorized reaction.' });
      }

      const msg = await HouseMessageModel.findOne({
        _id: parsed.data.messageId,
        houseId: data.houseId,
        eventId: data.eventId,
      });
      if (!msg) return ack?.({ ok: false, error: 'Message not found in your house.' });

      const reactions = { ...((msg.reactions as Record<string, string[]>) || {}) };
      const emoji = parsed.data.emoji;
      const list = new Set(reactions[emoji] || []);
      if (list.has(data.participantId)) list.delete(data.participantId);
      else list.add(data.participantId);
      if (list.size === 0) delete reactions[emoji];
      else reactions[emoji] = Array.from(list);

      msg.reactions = reactions;
      msg.markModified('reactions');
      await msg.save();

      io.to(houseRoomName(data.roomCode, data.houseSlug)).emit('chat:reactionUpdated', {
        messageId: toId(msg),
        reactions,
      });
      ack?.({ ok: true, data: { messageId: toId(msg), reactions } });
    } catch (err) {
      logger.error('chat:react error', err);
      ack?.({ ok: false, error: 'Failed to react.' });
    }
  });

  socket.on('chat:typing', (raw) => {
    const parsed = chatTypingSchema.safeParse(raw);
    if (!parsed.success || data.role !== 'PARTICIPANT' || !data.roomCode || !data.houseSlug || !data.participantId) {
      return;
    }
    socket.to(houseRoomName(data.roomCode, data.houseSlug)).emit('chat:typing', {
      participantId: data.participantId,
      displayName: data.displayName || 'Wizard',
      isTyping: parsed.data.isTyping,
    });
  });

  socket.on('participant:ready', async (raw, ack?: (res: AckResponse) => void) => {
    try {
      const parsed = participantReadySchema.safeParse(raw);
      if (!parsed.success || data.role !== 'PARTICIPANT' || !data.participantId || !data.roomCode || !data.eventId) {
        return ack?.({ ok: false, error: 'Not authorized.', code: 'UNAUTHORIZED' });
      }
      await ParticipantModel.findByIdAndUpdate(data.participantId, {
        $set: { isReady: parsed.data.isReady, lastSeenAt: new Date() },
      });
      await broadcastParticipantCounts(io, data.roomCode, data.eventId);
      ack?.({ ok: true, data: { isReady: parsed.data.isReady } });
    } catch {
      ack?.({ ok: false, error: 'Failed to update ready state.' });
    }
  });

  socket.on('answer:submit', async (raw, ack?: (res: AckResponse) => void) => {
    try {
      const parsed = answerSubmitSchema.safeParse(raw);
      if (!parsed.success) {
        const msg = 'Invalid answer submission.';
        socket.emit('answer:rejected', { error: msg, code: 'VALIDATION_ERROR' });
        return ack?.({ ok: false, error: msg, code: 'VALIDATION_ERROR' });
      }
      if (data.role !== 'PARTICIPANT' || !data.participantId || !data.eventId || !data.roomCode) {
        const msg = 'Participant authentication required.';
        socket.emit('answer:rejected', { error: msg, code: 'UNAUTHORIZED' });
        return ack?.({ ok: false, error: msg, code: 'UNAUTHORIZED' });
      }

      const result = await submitAnswerAtomic({
        eventId: data.eventId,
        roomCode: data.roomCode,
        participantId: data.participantId,
        questionInstanceId: parsed.data.questionInstanceId,
        selectedOptionIds: parsed.data.selectedOptionIds,
        answerText: parsed.data.answerText,
      });

      socket.emit('answer:accepted', result);
      ack?.({ ok: true, data: result });

      io.to(roomName(data.roomCode)).emit('answer:progress', {
        questionInstanceId: result.questionInstanceId,
        responseCount: result.responseCount,
      });

      const stats = await getAnswerStats(result.questionInstanceId);
      if (stats) io.to(hostRoomName(data.roomCode)).emit('host:answerStats', stats);
    } catch (err: any) {
      const message = err?.message || 'Answer rejected.';
      const code = err?.code || 'REJECTED';
      socket.emit('answer:rejected', { error: message, code });
      ack?.({ ok: false, error: message, code });
    }
  });

  const verifyHostSocket = async (roomCodeRaw: string) => {
    const code = normalizeRoomCode(roomCodeRaw);
    if (data.role !== 'HOST' || !data.adminId || data.roomCode !== code) return null;
    const room = await RoomModel.findOne({ code }).lean<any>();
    if (!room) return null;
    const event = await EventModel.findById(room.eventId).lean<any>();
    if (!event || event.adminId !== data.adminId) return null;
    return { room, event };
  };

  socket.on('host:start', async (raw, ack?: (res: AckResponse) => void) => {
    try {
      const parsed = hostActionSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid request.' });
      const verified = await verifyHostSocket(parsed.data.roomCode);
      if (!verified) return ack?.({ ok: false, error: 'Host authorization required.', code: 'FORBIDDEN' });

      const started = await startQuestionByIndex(verified.room.eventId, 0);
      await EventModel.findByIdAndUpdate(verified.room.eventId, { $set: { leaderboardShown: false } });

      io.to(roomName(started.roomCode)).emit('quiz:started', {
        roomCode: started.roomCode,
        totalQuestions: started.totalQuestions,
        startedAt: started.instance.startedAt.toISOString(),
      });
      io.to(roomName(started.roomCode)).emit('question:started', started.sanitized);
      io.to(roomName(started.roomCode)).emit('leaderboard:visibility', { shown: false });

      scheduleAutoClose(
        io,
        started.roomCode,
        verified.room.eventId,
        toId(started.instance),
        started.instance.deadlineAt,
      );
      ack?.({ ok: true, data: started.sanitized });
    } catch (err: any) {
      ack?.({ ok: false, error: err?.message || 'Failed to start quiz.', code: err?.code });
    }
  });

  socket.on('host:nextQuestion', async (raw, ack?: (res: AckResponse) => void) => {
    try {
      const parsed = hostActionSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid request.' });
      const verified = await verifyHostSocket(parsed.data.roomCode);
      if (!verified) return ack?.({ ok: false, error: 'Host authorization required.', code: 'FORBIDDEN' });

      const nextIndex = parsed.data.questionIndex ?? verified.room.currentIndex + 1;
      const started = await startQuestionByIndex(verified.room.eventId, nextIndex);
      await EventModel.findByIdAndUpdate(verified.room.eventId, { $set: { leaderboardShown: false } });

      io.to(roomName(started.roomCode)).emit('question:started', started.sanitized);
      io.to(roomName(started.roomCode)).emit('leaderboard:visibility', { shown: false });
      scheduleAutoClose(
        io,
        started.roomCode,
        verified.room.eventId,
        toId(started.instance),
        started.instance.deadlineAt,
      );
      ack?.({ ok: true, data: started.sanitized });
    } catch (err: any) {
      ack?.({ ok: false, error: err?.message || 'No more questions.', code: err?.code });
    }
  });

  socket.on('host:pause', async (raw, ack?: (res: AckResponse) => void) => {
    try {
      const parsed = hostActionSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid request.' });
      const verified = await verifyHostSocket(parsed.data.roomCode);
      if (!verified) return ack?.({ ok: false, error: 'Host authorization required.', code: 'FORBIDDEN' });

      clearRoomTimer(verified.room.code);
      const now = new Date();
      let remainingMs = 0;

      if (verified.room.activeInstanceId) {
        const inst = await QuestionInstanceModel.findById(verified.room.activeInstanceId).lean<any>();
        if (inst && inst.status === 'ACTIVE') {
          remainingMs = Math.max(0, new Date(inst.deadlineAt).getTime() - now.getTime());
        }
      }

      await Promise.all([
        EventModel.findByIdAndUpdate(verified.room.eventId, { $set: { status: 'PAUSED' } }),
        RoomModel.findByIdAndUpdate(verified.room._id, {
          $set: { pausedAt: now, remainingMsPause: remainingMs },
        }),
      ]);

      io.to(roomName(verified.room.code)).emit('quiz:paused', { pausedAt: now.toISOString(), remainingMs });
      ack?.({ ok: true, data: { remainingMs } });
    } catch (err: any) {
      ack?.({ ok: false, error: err?.message || 'Failed to pause quiz.' });
    }
  });

  socket.on('host:resume', async (raw, ack?: (res: AckResponse) => void) => {
    try {
      const parsed = hostActionSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid request.' });
      const verified = await verifyHostSocket(parsed.data.roomCode);
      if (!verified) return ack?.({ ok: false, error: 'Host authorization required.', code: 'FORBIDDEN' });

      const now = new Date();
      let newDeadline: Date | null = null;

      await EventModel.findByIdAndUpdate(verified.room.eventId, { $set: { status: 'LIVE' } });

      if (verified.room.activeInstanceId && verified.room.remainingMsPause && verified.room.remainingMsPause > 0) {
        newDeadline = new Date(now.getTime() + verified.room.remainingMsPause);
        await QuestionInstanceModel.findByIdAndUpdate(verified.room.activeInstanceId, {
          $set: { deadlineAt: newDeadline },
        });
        scheduleAutoClose(
          io,
          verified.room.code,
          verified.room.eventId,
          verified.room.activeInstanceId,
          newDeadline,
        );
      }

      await RoomModel.findByIdAndUpdate(verified.room._id, {
        $set: { pausedAt: null, remainingMsPause: null },
      });

      io.to(roomName(verified.room.code)).emit('quiz:resumed', {
        resumedAt: now.toISOString(),
        deadlineAt: newDeadline?.toISOString() ?? null,
        serverNow: now.toISOString(),
      });
      ack?.({ ok: true, data: { deadlineAt: newDeadline?.toISOString() ?? null } });
    } catch (err: any) {
      ack?.({ ok: false, error: err?.message || 'Failed to resume quiz.' });
    }
  });

  socket.on('host:reveal', async (raw, ack?: (res: AckResponse) => void) => {
    try {
      const parsed = hostActionSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid request.' });
      const verified = await verifyHostSocket(parsed.data.roomCode);
      if (!verified || !verified.room.activeInstanceId) {
        return ack?.({ ok: false, error: 'No active question to reveal.' });
      }

      clearRoomTimer(verified.room.code);
      const now = new Date();

      await Promise.all([
        QuestionInstanceModel.findByIdAndUpdate(verified.room.activeInstanceId, {
          $set: { status: 'REVEALED', closedAt: now, revealedAt: now },
        }),
        EventModel.findByIdAndUpdate(verified.room.eventId, { $set: { leaderboardShown: true } }),
      ]);

      const [reveal, lb] = await Promise.all([
        getRevealPayload(verified.room.activeInstanceId),
        computeLeaderboard(verified.room.eventId, verified.room.code),
      ]);

      io.to(roomName(verified.room.code)).emit('question:result', reveal);
      io.to(roomName(verified.room.code)).emit('leaderboard:updated', lb);
      io.to(roomName(verified.room.code)).emit('leaderboard:visibility', { shown: true });

      ack?.({ ok: true, data: { reveal, leaderboard: lb } });
    } catch (err: any) {
      ack?.({ ok: false, error: err?.message || 'Failed to reveal answer.' });
    }
  });

  socket.on('host:showLeaderboard', async (raw, ack?: (res: AckResponse) => void) => {
    try {
      const parsed = hostActionSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid request.' });
      const verified = await verifyHostSocket(parsed.data.roomCode);
      if (!verified) return ack?.({ ok: false, error: 'Host authorization required.', code: 'FORBIDDEN' });

      const show = parsed.data.showLeaderboard ?? true;
      await EventModel.findByIdAndUpdate(verified.room.eventId, { $set: { leaderboardShown: show } });

      const lb = await computeLeaderboard(verified.room.eventId, verified.room.code);
      io.to(roomName(verified.room.code)).emit('leaderboard:updated', lb);
      io.to(roomName(verified.room.code)).emit('leaderboard:visibility', { shown: show });
      ack?.({ ok: true, data: { shown: show, leaderboard: lb } });
    } catch (err: any) {
      ack?.({ ok: false, error: err?.message || 'Failed to update leaderboard.' });
    }
  });

  socket.on('host:end', async (raw, ack?: (res: AckResponse) => void) => {
    try {
      const parsed = hostActionSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid request.' });
      const verified = await verifyHostSocket(parsed.data.roomCode);
      if (!verified) return ack?.({ ok: false, error: 'Host authorization required.', code: 'FORBIDDEN' });

      clearRoomTimer(verified.room.code);
      const now = new Date();

      await Promise.all([
        QuestionInstanceModel.updateMany(
          { eventId: verified.room.eventId, status: 'ACTIVE' },
          { $set: { status: 'CLOSED', closedAt: now } },
        ),
        EventModel.findByIdAndUpdate(verified.room.eventId, {
          $set: { status: 'FINISHED', registrationOpen: false, leaderboardShown: true },
        }),
        RoomModel.findByIdAndUpdate(verified.room._id, { $set: { isLocked: true } }),
        EventLogModel.create({
          eventId: verified.room.eventId,
          actorType: 'HOST',
          actorId: verified.event.adminId,
          action: 'EVENT_ENDED',
        }),
      ]);

      const lb = await computeLeaderboard(verified.room.eventId, verified.room.code);
      io.to(roomName(verified.room.code)).emit('quiz:finished', {
        finishedAt: now.toISOString(),
        leaderboard: lb,
      });

      ack?.({ ok: true, data: lb });
    } catch (err: any) {
      ack?.({ ok: false, error: err?.message || 'Failed to end quiz.' });
    }
  });

  socket.on('disconnect', async () => {
    if (data.role === 'PARTICIPANT' && data.participantId && data.roomCode && data.eventId) {
      try {
        await ParticipantModel.findByIdAndUpdate(data.participantId, {
          $set: { isConnected: false, lastSeenAt: new Date() },
        });
        if (isRedisReady()) {
          await redis.srem(redisKeys.roomPresence(data.roomCode), data.participantId).catch(() => {});
        }
        await broadcastParticipantCounts(io, data.roomCode, data.eventId);
      } catch {
        // non-fatal
      }
    }
  });
}
