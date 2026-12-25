import { Router } from 'express';
import { EventModel, RoomModel } from '../models';
import { requireAdmin } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { computeLeaderboard } from '../services/leaderboard.service';
import { toCsv } from '../utils/csv';

const router = Router();
router.use(requireAdmin);

router.get('/event/:eventId/csv', async (req, res, next) => {
  try {
    const eventId = String(req.params.eventId);
    const event = await EventModel.findOne({ _id: eventId, adminId: req.admin!.sub }).lean<any>();
    if (!event) throw new AppError('Event not found.', 404);
    const room = await RoomModel.findOne({ eventId }).lean<any>();

    const lb = await computeLeaderboard(eventId, room?.code);
    const headers = ['Rank', 'Display Name', 'House', 'Total Score', 'Correct Answers', 'Tied'];
    const rows = lb.individual.map((p) => [
      p.rank,
      p.displayName,
      p.houseName || 'Individual',
      p.totalScore,
      p.correctCount,
      p.isTied ? 'Yes' : 'No',
    ]);

    const csv = toCsv(headers, rows);
    const filename = `gdgoc-ldce-results-${room?.code || eventId}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

export default router;
