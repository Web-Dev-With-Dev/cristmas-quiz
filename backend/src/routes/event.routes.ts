import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import {
  EventModel,
  HouseModel,
  ParticipantModel,
  ParticipantSessionModel,
  QuestionModel,
  QuizRoundModel,
  RoomModel,
  toId,
} from '../models';
import { requireAdmin } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { generateRoomCode } from '../utils/code';
import { AppError } from '../middleware/errorHandler';
import { getIO } from '../sockets';
import { broadcastParticipantCounts, roomName } from '../sockets/handlers';
import { computeLeaderboard } from '../services/leaderboard.service';

const router = Router();
router.use(requireAdmin);

const createEventSchema = z.object({
  title: z.string().min(3).max(120),
  subtitle: z.string().max(160).optional(),
  description: z.string().max(500).optional(),
  mode: z.enum(['INDIVIDUAL', 'HOUSE']).default('HOUSE'),
  correctPoints: z.coerce.number().int().min(1).max(1000).default(100),
  negativeMarking: z.boolean().default(false),
  negativePoints: z.coerce.number().int().min(0).max(500).default(0),
  speedBonusEnabled: z.boolean().default(false),
  speedBonusMax: z.coerce.number().int().min(0).max(500).default(50),
  defaultTimerSec: z.coerce.number().int().min(5).max(180).default(45),
});

const updateEventSchema = z.object({
  title: z.string().min(3).max(120).optional(),
  subtitle: z.string().max(160).optional(),
  mode: z.enum(['INDIVIDUAL', 'HOUSE']).optional(),
  registrationOpen: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  leaderboardShown: z.boolean().optional(),
  status: z.enum(['DRAFT', 'LOBBY_OPEN', 'LIVE', 'PAUSED', 'FINISHED']).optional(),
  correctPoints: z.coerce.number().int().min(1).max(1000).optional(),
  negativeMarking: z.boolean().optional(),
  negativePoints: z.coerce.number().int().min(0).max(500).optional(),
  speedBonusEnabled: z.boolean().optional(),
  speedBonusMax: z.coerce.number().int().min(0).max(500).optional(),
  defaultTimerSec: z.coerce.number().int().min(5).max(180).optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const events = await EventModel.find({ adminId: req.admin!.sub }).sort({ createdAt: -1 }).lean<any>();
    const result = await Promise.all(
      events.map(async (ev: any) => {
        const eid = toId(ev);
        const [room, participantCount, questionCount] = await Promise.all([
          RoomModel.findOne({ eventId: eid }).lean<any>(),
          ParticipantModel.countDocuments({ eventId: eid, isRemoved: false }),
          QuestionModel.countDocuments({ eventId: eid }),
        ]);
        return {
          ...ev,
          id: eid,
          room: room ? { ...room, id: toId(room) } : null,
          _count: { participants: participantCount, questions: questionCount },
        };
      }),
    );
    res.json({ events: result });
  } catch (err) {
    next(err);
  }
});

router.post('/', validateBody(createEventSchema), async (req, res, next) => {
  try {
    const input = req.body as z.infer<typeof createEventSchema>;
    let code = generateRoomCode(6);
    for (let i = 0; i < 10; i++) {
      const exists = await RoomModel.findOne({ code }).lean<any>();
      if (!exists) break;
      code = generateRoomCode(6);
    }

    const event = await EventModel.create({
      title: input.title,
      subtitle: input.subtitle || 'The Battle of Four Houses',
      description: input.description || null,
      mode: input.mode,
      status: 'LOBBY_OPEN',
      correctPoints: input.correctPoints,
      negativeMarking: input.negativeMarking,
      negativePoints: input.negativePoints,
      speedBonusEnabled: input.speedBonusEnabled,
      speedBonusMax: input.speedBonusMax,
      defaultTimerSec: input.defaultTimerSec,
      registrationOpen: true,
      adminId: req.admin!.sub,
    });
    const eventId = toId(event);

    const [room, houses, rounds] = await Promise.all([
      RoomModel.create({ code, eventId }),
      HouseModel.insertMany([
        { eventId, slug: 'GRYFFINDOR', name: 'Gryffindor', primaryColor: '#8B151B', secondaryColor: '#D4AF37', crestIcon: 'lion' },
        { eventId, slug: 'SLYTHERIN', name: 'Slytherin', primaryColor: '#123D2B', secondaryColor: '#C0C5CE', crestIcon: 'snake' },
        { eventId, slug: 'HUFFLEPUFF', name: 'Hufflepuff', primaryColor: '#D4AF37', secondaryColor: '#321A12', crestIcon: 'badger' },
        { eventId, slug: 'RAVENCLAW', name: 'Ravenclaw', primaryColor: '#152E48', secondaryColor: '#B87333', crestIcon: 'eagle' },
      ]),
      QuizRoundModel.insertMany([
        { eventId, orderIndex: 1, title: 'Round 1: Harry Potter Trivia' },
        { eventId, orderIndex: 2, title: 'Round 2: Technology & Computer Science' },
        { eventId, orderIndex: 3, title: 'Round 3: Christmas & Magical Logic' },
      ]),
    ]);

    res.status(201).json({
      event: {
        ...event.toJSON(),
        id: eventId,
        room: { ...room.toJSON(), id: toId(room) },
        houses: houses.map((h) => ({ ...h.toJSON(), id: toId(h) })),
        rounds: rounds.map((r) => ({ ...r.toJSON(), id: toId(r) })),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const eventId = String(req.params.id);
    const event = await EventModel.findOne({ _id: eventId, adminId: req.admin!.sub }).lean<any>();
    if (!event) throw new AppError('Event not found.', 404);

    const [room, houses, rounds, questions, participants, leaderboard] = await Promise.all([
      RoomModel.findOne({ eventId }).lean<any>(),
      HouseModel.find({ eventId }).sort({ slug: 1 }).lean<any>(),
      QuizRoundModel.find({ eventId }).sort({ orderIndex: 1 }).lean<any>(),
      QuestionModel.find({ eventId }).sort({ orderIndex: 1, createdAt: 1 }).lean<any>(),
      ParticipantModel.find({ eventId, isRemoved: false }).sort({ totalScore: -1, joinedAt: 1 }).lean<any>(),
      computeLeaderboard(eventId),
    ]);

    res.json({
      event: {
        ...event,
        id: eventId,
        room: room ? { ...room, id: toId(room) } : null,
        houses: houses.map((h: any) => ({ ...h, id: toId(h) })),
        rounds: rounds.map((r: any) => ({ ...r, id: toId(r) })),
        questions: questions.map((q: any) => ({
          ...q,
          id: toId(q),
          options: (q.options || []).map((o: any) => ({ ...o, id: toId(o) })),
        })),
        participants: participants.map((p: any) => ({ ...p, id: toId(p) })),
      },
      leaderboard,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', validateBody(updateEventSchema), async (req, res, next) => {
  try {
    const eventId = String(req.params.id);
    const event = await EventModel.findOne({ _id: eventId, adminId: req.admin!.sub }).lean<any>();
    if (!event) throw new AppError('Event not found.', 404);
    const room = await RoomModel.findOne({ eventId }).lean<any>();
    if (!room) throw new AppError('Room not found.', 404);

    const { isLocked, ...eventFields } = req.body as z.infer<typeof updateEventSchema>;
    const updated = await EventModel.findByIdAndUpdate(eventId, { $set: eventFields }, { new: true }).lean<any>();

    if (typeof isLocked === 'boolean') {
      await RoomModel.findByIdAndUpdate(room._id, { $set: { isLocked } });
    }

    try {
      const io = getIO();
      io.to(roomName(room.code)).emit('room:settingsUpdated', {
        registrationOpen: updated?.registrationOpen,
        isLocked: typeof isLocked === 'boolean' ? isLocked : room.isLocked,
        status: updated?.status,
        mode: updated?.mode,
      });
    } catch {
      // ignore if socket not initialized
    }

    res.json({ event: { ...updated, id: eventId, room: { ...room, id: toId(room) } } });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/qr', async (req, res, next) => {
  try {
    const eventId = String(req.params.id);
    const event = await EventModel.findOne({ _id: eventId, adminId: req.admin!.sub }).lean<any>();
    if (!event) throw new AppError('Event not found.', 404);
    const room = await RoomModel.findOne({ eventId }).lean<any>();
    if (!room) throw new AppError('Room not found.', 404);

    const origin = (req.query.origin as string) || req.headers.origin || 'http://localhost:5173';
    const joinUrl = `${origin.replace(/\/$/, '')}/?code=${room.code}`;
    const qrDataUrl = await QRCode.toDataURL(joinUrl, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 360,
      color: { dark: '#321A12', light: '#FFFDF7' },
    });

    res.json({ roomCode: room.code, joinUrl, qrDataUrl });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/participants/:participantId', async (req, res, next) => {
  try {
    const eventId = String(req.params.id);
    const participantId = String(req.params.participantId);
    const event = await EventModel.findOne({ _id: eventId, adminId: req.admin!.sub }).lean<any>();
    if (!event) throw new AppError('Event not found.', 404);
    const room = await RoomModel.findOne({ eventId }).lean<any>();

    await ParticipantModel.updateOne(
      { _id: participantId, eventId },
      { $set: { isRemoved: true, isConnected: false } },
    );
    await ParticipantSessionModel.updateMany({ participantId }, { $set: { isActive: false } });

    if (room) {
      try {
        await broadcastParticipantCounts(getIO(), room.code, eventId);
      } catch {
        // ignore
      }
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
