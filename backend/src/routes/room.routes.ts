import { Router } from 'express';
import { z } from 'zod';
import {
  EventModel,
  HouseModel,
  ParticipantModel,
  ParticipantSessionModel,
  QuestionModel,
  RoomModel,
  toId,
} from '../models';
import { env } from '../config/env';
import { normalizeDisplayName, normalizeRoomCode } from '../utils/code';
import { generateSessionToken, hashToken, signParticipantToken } from '../utils/crypto';
import { PARTICIPANT_COOKIE, optionalParticipant } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { joinLimiter } from '../middleware/rateLimit';
import { AppError } from '../middleware/errorHandler';
import { pickBalancedHouse, withEventLock } from '../services/house.service';
import { computeLeaderboard } from '../services/leaderboard.service';
import { buildRoomStateSnapshot, broadcastParticipantCounts } from '../sockets/handlers';
import { getIO } from '../sockets';

const router = Router();

const joinSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(40, 'Display name must be 40 characters or fewer.'),
  roomCode: z.string().min(4).max(8),
  deviceHint: z.string().max(100).optional(),
});

router.get('/:code', async (req, res, next) => {
  try {
    const code = normalizeRoomCode(String(req.params.code));
    const room = await RoomModel.findOne({ code }).lean<any>();
    if (!room) throw new AppError('Room not found. Check your 6-character code.', 404, 'ROOM_NOT_FOUND');
    const event = await EventModel.findById(room.eventId).lean<any>();
    if (!event) throw new AppError('Event not found.', 404);

    const [houses, participants, questionCount] = await Promise.all([
      HouseModel.find({ eventId: room.eventId }).sort({ slug: 1 }).lean<any>(),
      ParticipantModel.find({ eventId: room.eventId, isRemoved: false }).lean<any>(),
      QuestionModel.countDocuments({ eventId: room.eventId, isSelected: true }),
    ]);

    res.json({
      room: {
        code: room.code,
        eventId: room.eventId,
        title: event.title,
        subtitle: event.subtitle,
        description: event.description,
        mode: event.mode,
        status: event.status,
        registrationOpen: event.registrationOpen,
        isLocked: room.isLocked,
        leaderboardShown: event.leaderboardShown,
        participantCount: participants.length,
        connectedCount: participants.filter((p: any) => p.isConnected).length,
        questionCount,
        houses: houses.map((h: any) => ({
          id: toId(h),
          slug: h.slug,
          name: h.name,
          primaryColor: h.primaryColor,
          secondaryColor: h.secondaryColor,
          count: participants.filter((p: any) => String(p.houseId) === toId(h)).length,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/join', joinLimiter, optionalParticipant, validateBody(joinSchema), async (req, res, next) => {
  try {
    const input = req.body as z.infer<typeof joinSchema>;
    const code = normalizeRoomCode(input.roomCode);

    const room = await RoomModel.findOne({ code }).lean<any>();
    if (!room) throw new AppError('Room not found. Please verify the 6-character code.', 404, 'ROOM_NOT_FOUND');
    const event = await EventModel.findById(room.eventId).lean<any>();
    if (!event) throw new AppError('Event not found.', 404);

    // Resume existing active session for this room
    if (req.participant && req.participant.roomCode === code && req.participant.eventId === room.eventId) {
      const existing = await ParticipantModel.findOne({
        _id: req.participant.sub,
        eventId: room.eventId,
        isRemoved: false,
      }).lean<any>();
      if (existing) {
        const house = existing.houseId ? await HouseModel.findById(existing.houseId).lean<any>() : null;
        const token = signParticipantToken({
          sub: toId(existing),
          eventId: room.eventId,
          roomCode: code,
          sessionId: req.participant.sessionId,
          role: 'PARTICIPANT',
        });
        res.json({
          resumed: true,
          token,
          participant: {
            id: toId(existing),
            displayName: existing.displayName,
            totalScore: existing.totalScore,
            correctCount: existing.correctCount,
            house: house
              ? {
                  id: toId(house),
                  slug: house.slug,
                  name: house.name,
                  primaryColor: house.primaryColor,
                  secondaryColor: house.secondaryColor,
                }
              : null,
          },
          roomCode: code,
          eventStatus: event.status,
        });
        return;
      }
    }

    if (event.status === 'FINISHED') {
      throw new AppError('This quiz championship has already ended.', 403, 'EVENT_FINISHED');
    }
    if (room.isLocked || !event.registrationOpen) {
      throw new AppError('Registration for this room is currently locked by the host.', 403, 'ROOM_LOCKED');
    }

    const baseName = input.displayName.trim().replace(/\s+/g, ' ');
    const normName = normalizeDisplayName(baseName);
    const tokenHash = hashToken(generateSessionToken());

    // Strictly serialized per event so balanced house allocation guarantees |max - min| <= 1
    const created = await withEventLock(room.eventId, async () => {
      const assignedHouse = event.mode === 'HOUSE' ? await pickBalancedHouse(room.eventId) : null;

      const dupCount = await ParticipantModel.countDocuments({
        eventId: room.eventId,
        isRemoved: false,
        normalizedName: { $regex: `^${normName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}` },
      });
      const finalName = dupCount > 0 ? `${baseName} #${dupCount + 1}` : baseName;

      const participant = await ParticipantModel.create({
        eventId: room.eventId,
        houseId: assignedHouse?.id ?? null,
        displayName: finalName,
        normalizedName: normalizeDisplayName(finalName),
        isConnected: true,
      });

      const session = await ParticipantSessionModel.create({
        participantId: toId(participant),
        tokenHash,
        deviceHint: input.deviceHint || req.headers['user-agent']?.slice(0, 80) || null,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });

      return { participant, session, house: assignedHouse };
    });

    const jwtToken = signParticipantToken({
      sub: toId(created.participant),
      eventId: room.eventId,
      roomCode: code,
      sessionId: toId(created.session),
      role: 'PARTICIPANT',
    });

    res.cookie(PARTICIPANT_COOKIE, jwtToken, {
      httpOnly: true,
      sameSite: env.COOKIE_SECURE ? 'none' : 'lax',
      secure: env.COOKIE_SECURE,
      maxAge: 24 * 60 * 60 * 1000,
      path: '/',
    });

    try {
      await broadcastParticipantCounts(getIO(), code, room.eventId);
    } catch {
      // socket not initialized in unit tests
    }

    res.status(201).json({
      resumed: false,
      token: jwtToken,
      roomCode: code,
      eventStatus: event.status,
      participant: {
        id: toId(created.participant),
        displayName: created.participant.displayName,
        totalScore: created.participant.totalScore,
        correctCount: created.participant.correctCount,
        house: created.house
          ? {
              id: created.house.id,
              slug: created.house.slug,
              name: created.house.name,
              primaryColor: created.house.primaryColor,
              secondaryColor: created.house.secondaryColor,
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:code/state', optionalParticipant, async (req, res, next) => {
  try {
    const code = normalizeRoomCode(String(req.params.code));
    const participantId =
      req.participant && req.participant.roomCode === code ? req.participant.sub : undefined;
    const state = await buildRoomStateSnapshot(code, participantId);
    if (!state) throw new AppError('Room not found.', 404);
    res.json({ state });
  } catch (err) {
    next(err);
  }
});

router.get('/:code/leaderboard', async (req, res, next) => {
  try {
    const code = normalizeRoomCode(String(req.params.code));
    const room = await RoomModel.findOne({ code }).lean<any>();
    if (!room) throw new AppError('Room not found.', 404);
    const event = await EventModel.findById(room.eventId).lean<any>();
    if (!event) throw new AppError('Event not found.', 404);

    const lb = await computeLeaderboard(room.eventId, code);
    res.json({
      leaderboard: lb,
      eventTitle: event.title,
      status: event.status,
      mode: event.mode,
      leaderboardShown: event.leaderboardShown,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
