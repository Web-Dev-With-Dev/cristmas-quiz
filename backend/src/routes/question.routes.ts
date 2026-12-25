import { Router } from 'express';
import { z } from 'zod';
import { EventModel, QuestionModel, toId } from '../models';
import { requireAdmin } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import { parseCsvLine } from '../utils/csv';

const router = Router();
router.use(requireAdmin);

const optionSchema = z.object({
  label: z.string().min(1).max(4),
  text: z.string().min(1).max(400),
  isCorrect: z.boolean(),
});

const questionSchema = z.object({
  roundId: z.string().nullable().optional(),
  type: z.enum(['SINGLE_CHOICE', 'MULTIPLE_SELECT', 'TRUE_FALSE', 'TEXT', 'CODE', 'IMAGE']).default('SINGLE_CHOICE'),
  prompt: z.string().min(3).max(1200),
  codeSnippet: z.string().max(3000).nullable().optional(),
  imageUrl: z.string().max(500).nullable().optional(),
  explanation: z.string().max(1000).nullable().optional(),
  category: z.string().max(80).default('General'),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
  timerSeconds: z.coerce.number().int().min(5).max(180).default(45),
  maxMarks: z.coerce.number().int().min(1).max(1000).default(100),
  correctAnswerText: z.string().max(200).nullable().optional(),
  isTieBreaker: z.boolean().default(false),
  isSelected: z.boolean().default(true),
  options: z.array(optionSchema).optional(),
});

async function assertEventOwnership(eventId: string, adminId: string) {
  const event = await EventModel.findOne({ _id: eventId, adminId }).lean<any>();
  if (!event) throw new AppError('Event not found.', 404);
  return event;
}

router.post('/event/:eventId', validateBody(questionSchema), async (req, res, next) => {
  try {
    const eventId = String(req.params.eventId);
    await assertEventOwnership(eventId, req.admin!.sub);
    const input = req.body as z.infer<typeof questionSchema>;
    const count = await QuestionModel.countDocuments({ eventId });

    const created = await QuestionModel.create({
      eventId,
      roundId: input.roundId || null,
      type: input.type,
      prompt: input.prompt,
      codeSnippet: input.codeSnippet || null,
      imageUrl: input.imageUrl || null,
      explanation: input.explanation || null,
      category: input.category,
      difficulty: input.difficulty,
      timerSeconds: input.timerSeconds,
      maxMarks: input.maxMarks,
      correctAnswerText: input.correctAnswerText || null,
      isTieBreaker: input.isTieBreaker,
      isSelected: input.isSelected,
      orderIndex: count,
      options: (input.options || []).map((o, idx) => ({ ...o, orderIndex: idx })),
    });

    res.status(201).json({ question: { ...created.toJSON(), id: toId(created) } });
  } catch (err) {
    next(err);
  }
});

router.put('/:questionId', validateBody(questionSchema.partial()), async (req, res, next) => {
  try {
    const qId = String(req.params.questionId);
    const existing = await QuestionModel.findById(qId).lean<any>();
    if (!existing) throw new AppError('Question not found.', 404);
    await assertEventOwnership(existing.eventId, req.admin!.sub);

    const input = req.body as Partial<z.infer<typeof questionSchema>>;
    const updateData: Record<string, unknown> = { ...input };
    if (input.options) {
      updateData.options = input.options.map((o, idx) => ({ ...o, orderIndex: idx }));
    }

    const updated = await QuestionModel.findByIdAndUpdate(qId, { $set: updateData }, { new: true }).lean<any>();
    res.json({ question: { ...updated, id: toId(updated) } });
  } catch (err) {
    next(err);
  }
});

router.delete('/:questionId', async (req, res, next) => {
  try {
    const qId = String(req.params.questionId);
    const existing = await QuestionModel.findById(qId).lean<any>();
    if (!existing) throw new AppError('Question not found.', 404);
    await assertEventOwnership(existing.eventId, req.admin!.sub);
    await QuestionModel.findByIdAndDelete(qId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/event/:eventId/select-count', async (req, res, next) => {
  try {
    const eventId = String(req.params.eventId);
    await assertEventOwnership(eventId, req.admin!.sub);
    const count = z.coerce.number().int().min(1).max(200).parse(req.body.count);
    const all = await QuestionModel.find({ eventId }).sort({ orderIndex: 1, createdAt: 1 }).select('_id').lean<any>();

    const selectedIds = all.slice(0, count).map((q: any) => q._id);
    const unselectedIds = all.slice(count).map((q: any) => q._id);

    await Promise.all([
      QuestionModel.updateMany({ _id: { $in: selectedIds } }, { $set: { isSelected: true } }),
      QuestionModel.updateMany({ _id: { $in: unselectedIds } }, { $set: { isSelected: false } }),
    ]);

    res.json({ selectedCount: selectedIds.length, total: all.length });
  } catch (err) {
    next(err);
  }
});

router.post('/event/:eventId/import-json', async (req, res, next) => {
  try {
    const eventId = String(req.params.eventId);
    await assertEventOwnership(eventId, req.admin!.sub);
    const items = z.array(questionSchema).min(1).max(100).parse(req.body.questions);
    const startIdx = await QuestionModel.countDocuments({ eventId });

    const docs = items.map((q, i) => ({
      eventId,
      type: q.type,
      prompt: q.prompt,
      codeSnippet: q.codeSnippet || null,
      imageUrl: q.imageUrl || null,
      explanation: q.explanation || null,
      category: q.category,
      difficulty: q.difficulty,
      timerSeconds: q.timerSeconds,
      maxMarks: q.maxMarks,
      correctAnswerText: q.correctAnswerText || null,
      isSelected: q.isSelected,
      orderIndex: startIdx + i,
      options: (q.options || []).map((o, idx) => ({ ...o, orderIndex: idx })),
    }));

    const created = await QuestionModel.insertMany(docs);
    res.status(201).json({ imported: created.length });
  } catch (err) {
    next(err);
  }
});

router.post('/event/:eventId/import-csv', async (req, res, next) => {
  try {
    const eventId = String(req.params.eventId);
    await assertEventOwnership(eventId, req.admin!.sub);
    const csvText = z.string().min(10).parse(req.body.csv);
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      throw new AppError('CSV must contain a header row and at least one question row.', 400);
    }

    const startIdx = await QuestionModel.countDocuments({ eventId });
    const docs: any[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      if (cols.length < 6) continue;
      const [prompt, optA, optB, optC, optD, correctLabelRaw, category, diffRaw, timerRaw, explanation] = cols;
      if (!prompt) continue;

      const correctLabels = correctLabelRaw
        .toUpperCase()
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter(Boolean);

      const diff =
        diffRaw?.toUpperCase() === 'EASY'
          ? 'EASY'
          : diffRaw?.toUpperCase() === 'HARD'
            ? 'HARD'
            : 'MEDIUM';
      const timerSeconds = Math.min(180, Math.max(5, Number(timerRaw) || 45));

      const options = [
        { label: 'A', text: optA, isCorrect: correctLabels.includes('A'), orderIndex: 0 },
        { label: 'B', text: optB, isCorrect: correctLabels.includes('B'), orderIndex: 1 },
        { label: 'C', text: optC, isCorrect: correctLabels.includes('C'), orderIndex: 2 },
        { label: 'D', text: optD, isCorrect: correctLabels.includes('D'), orderIndex: 3 },
      ].filter((o) => o.text && o.text.length > 0);

      docs.push({
        eventId,
        type: correctLabels.length > 1 ? 'MULTIPLE_SELECT' : 'SINGLE_CHOICE',
        prompt,
        category: category || 'Imported',
        difficulty: diff,
        timerSeconds,
        maxMarks: 100,
        explanation: explanation || null,
        orderIndex: startIdx + docs.length,
        isSelected: true,
        options,
      });
    }

    if (docs.length > 0) await QuestionModel.insertMany(docs);
    res.status(201).json({ imported: docs.length });
  } catch (err) {
    next(err);
  }
});

export default router;
