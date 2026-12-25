import {
  AnswerModel,
  EventLogModel,
  EventModel,
  ParticipantModel,
  QuestionInstanceModel,
  QuestionModel,
  QuizRoundModel,
  RoomModel,
  ScoreLedgerModel,
  toId,
} from '../models';
import { isRedisReady, redis, redisKeys } from '../config/redis';
import { evaluateAnswer } from './scoring.service';
import { AppError } from '../middleware/errorHandler';
import { logger } from '../utils/logger';

export interface SanitizedQuestionPayload {
  instanceId: string;
  questionId: string;
  orderIndex: number;
  totalQuestions: number;
  roundTitle: string | null;
  type: string;
  prompt: string;
  codeSnippet: string | null;
  imageUrl: string | null;
  category: string;
  difficulty: string;
  timerSeconds: number;
  maxMarks: number;
  startedAt: string;
  deadlineAt: string;
  serverNow: string;
  options: { id: string; label: string; text: string; orderIndex: number }[];
}

export function sanitizeQuestionForClient(
  instance: any,
  question: any,
  roundTitle: string | null,
  totalQuestions: number,
): SanitizedQuestionPayload {
  return {
    instanceId: toId(instance),
    questionId: toId(question),
    orderIndex: instance.orderIndex,
    totalQuestions,
    roundTitle,
    type: question.type,
    prompt: question.prompt,
    codeSnippet: question.codeSnippet || null,
    imageUrl: question.imageUrl || null,
    category: question.category,
    difficulty: question.difficulty,
    timerSeconds: question.timerSeconds,
    maxMarks: question.maxMarks,
    startedAt: new Date(instance.startedAt).toISOString(),
    deadlineAt: new Date(instance.deadlineAt).toISOString(),
    serverNow: new Date().toISOString(),
    options: (question.options || [])
      .slice()
      .sort((a: any, b: any) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0))
      .map((o: any) => ({
        id: toId(o),
        label: o.label,
        text: o.text,
        orderIndex: o.orderIndex ?? 0,
      })),
  };
}

export async function getSelectedQuestions(eventId: string) {
  return QuestionModel.find({ eventId, isSelected: true }).sort({ orderIndex: 1, createdAt: 1 }).lean<any>();
}

export async function getEligibleHouseCounts(eventId: string): Promise<Record<string, number>> {
  const counts = await ParticipantModel.aggregate([
    { $match: { eventId, isRemoved: false, houseId: { $ne: null } } },
    { $group: { _id: '$houseId', count: { $sum: 1 } } },
  ]);
  const map: Record<string, number> = {};
  for (const c of counts) {
    if (c._id) map[String(c._id)] = c.count;
  }
  return map;
}

export async function startQuestionByIndex(eventId: string, questionIndex: number) {
  const [event, room] = await Promise.all([
    EventModel.findById(eventId).lean<any>(),
    RoomModel.findOne({ eventId }).lean<any>(),
  ]);
  if (!event || !room) throw new AppError('Event or room not found.', 404);

  const selectedQuestions = await getSelectedQuestions(eventId);
  if (selectedQuestions.length === 0) {
    throw new AppError('No questions are selected for this event.', 400);
  }
  if (questionIndex < 0 || questionIndex >= selectedQuestions.length) {
    throw new AppError('No more questions available in this quiz.', 400, 'NO_MORE_QUESTIONS');
  }

  const targetQuestion = selectedQuestions[questionIndex];
  const round = targetQuestion.roundId ? await QuizRoundModel.findById(targetQuestion.roundId).lean<any>() : null;
  const eligibleCounts = await getEligibleHouseCounts(eventId);
  const now = new Date();
  const deadline = new Date(now.getTime() + targetQuestion.timerSeconds * 1000);

  await QuestionInstanceModel.updateMany(
    { eventId, status: 'ACTIVE' },
    { $set: { status: 'CLOSED', closedAt: now } },
  );

  const instance = await QuestionInstanceModel.create({
    eventId,
    questionId: toId(targetQuestion),
    orderIndex: questionIndex,
    status: 'ACTIVE',
    startedAt: now,
    deadlineAt: deadline,
    eligibleCounts,
  });

  await Promise.all([
    RoomModel.findByIdAndUpdate(room._id, {
      $set: {
        currentIndex: questionIndex,
        activeInstanceId: toId(instance),
        pausedAt: null,
        remainingMsPause: null,
      },
    }),
    EventModel.findByIdAndUpdate(eventId, { $set: { status: 'LIVE' } }),
    EventLogModel.create({
      eventId,
      actorType: 'HOST',
      actorId: event.adminId,
      action: 'QUESTION_STARTED',
      metaJson: { questionIndex, questionId: toId(targetQuestion), instanceId: toId(instance) },
    }),
  ]);

  if (isRedisReady()) {
    try {
      await redis.set(
        redisKeys.roomState(room.code),
        JSON.stringify({
          status: 'LIVE',
          activeInstanceId: toId(instance),
          currentIndex: questionIndex,
          deadlineAt: deadline.toISOString(),
        }),
        'EX',
        3600,
      );
      await redis.set(redisKeys.roomAnswerCount(room.code, toId(instance)), '0', 'EX', 3600);
    } catch {
      // non-fatal
    }
  }

  return {
    roomCode: room.code,
    instance,
    totalQuestions: selectedQuestions.length,
    sanitized: sanitizeQuestionForClient(instance, targetQuestion, round?.title ?? null, selectedQuestions.length),
  };
}

export async function submitAnswerAtomic(params: {
  eventId: string;
  roomCode: string;
  participantId: string;
  questionInstanceId: string;
  selectedOptionIds: string[];
  answerText?: string;
}) {
  const serverReceivedAt = new Date();

  const [event, participant, instance] = await Promise.all([
    EventModel.findById(params.eventId).lean<any>(),
    ParticipantModel.findOne({ _id: params.participantId, eventId: params.eventId, isRemoved: false }).lean<any>(),
    QuestionInstanceModel.findOne({ _id: params.questionInstanceId, eventId: params.eventId }).lean<any>(),
  ]);

  if (!event) throw new AppError('Event not found.', 404, 'EVENT_NOT_FOUND');
  if (!participant) throw new AppError('Participant not found or removed.', 403, 'PARTICIPANT_INVALID');
  if (!instance) throw new AppError('Question instance not found.', 404, 'INSTANCE_NOT_FOUND');
  if (event.status === 'PAUSED') {
    throw new AppError('Quiz is currently paused by the host.', 409, 'QUIZ_PAUSED');
  }
  if (instance.status !== 'ACTIVE') {
    throw new AppError('This question is already closed.', 409, 'QUESTION_CLOSED');
  }

  const GRACE_MS = 150;
  if (serverReceivedAt.getTime() > new Date(instance.deadlineAt).getTime() + GRACE_MS) {
    throw new AppError('Time has expired for this question.', 409, 'DEADLINE_EXPIRED');
  }

  const question = await QuestionModel.findById(instance.questionId).lean<any>();
  if (!question) throw new AppError('Question not found.', 404, 'QUESTION_NOT_FOUND');

  const options = (question.options || []).map((o: any) => ({
    id: toId(o),
    label: o.label,
    text: o.text,
    isCorrect: o.isCorrect,
  }));
  const validOptionIds = new Set(options.map((o: any) => o.id));
  const sanitizedOptionIds = Array.from(new Set(params.selectedOptionIds || [])).filter((id) =>
    validOptionIds.has(String(id)),
  );

  const isTextMode =
    question.type === 'TEXT' ||
    (question.type === 'IMAGE' && (!question.options || question.options.length === 0));

  if (isTextMode) {
    if (!params.answerText || params.answerText.trim().length === 0) {
      throw new AppError('Please enter an answer before submitting.', 400, 'EMPTY_ANSWER');
    }
  } else if (sanitizedOptionIds.length === 0) {
    throw new AppError('Please select an option before submitting.', 400, 'EMPTY_ANSWER');
  }

  const responseTimeMs = Math.max(0, serverReceivedAt.getTime() - new Date(instance.startedAt).getTime());

  const evalResult = evaluateAnswer({
    event: {
      correctPoints: event.correctPoints,
      negativeMarking: event.negativeMarking,
      negativePoints: event.negativePoints,
      speedBonusEnabled: event.speedBonusEnabled,
      speedBonusMax: event.speedBonusMax,
    },
    question: {
      type: question.type,
      timerSeconds: question.timerSeconds,
      maxMarks: question.maxMarks,
      correctAnswerText: question.correctAnswerText,
      options,
    },
    selectedOptionIds: sanitizedOptionIds,
    answerText: params.answerText?.trim().slice(0, 200),
    responseTimeMs,
  });

  // MongoDB unique composite index on (eventId, questionInstanceId, participantId)
  // guarantees strictly ONE answer per participant per question!
  let savedAnswer;
  try {
    savedAnswer = await AnswerModel.create({
      eventId: params.eventId,
      questionInstanceId: params.questionInstanceId,
      participantId: params.participantId,
      selectedOptionIds: sanitizedOptionIds,
      answerText: params.answerText?.trim().slice(0, 200) || null,
      isCorrect: evalResult.isCorrect,
      awardedPoints: evalResult.awardedPoints,
      responseTimeMs,
      submittedAt: serverReceivedAt,
    });
  } catch (err: any) {
    if (err?.code === 11000) {
      throw new AppError('Answer already submitted for this question.', 409, 'DUPLICATE_ANSWER');
    }
    logger.error('Answer submission failed', err);
    throw err;
  }

  // Idempotent ScoreLedger write + atomic $inc on Participant
  try {
    await ScoreLedgerModel.create({
      eventId: params.eventId,
      questionInstanceId: params.questionInstanceId,
      participantId: params.participantId,
      answerId: toId(savedAnswer),
      houseId: participant.houseId || null,
      pointsDelta: evalResult.awardedPoints,
      reason: evalResult.reason,
    });

    await ParticipantModel.findByIdAndUpdate(params.participantId, {
      $inc: {
        totalScore: evalResult.awardedPoints,
        correctCount: evalResult.isCorrect ? 1 : 0,
      },
      $set: { lastSeenAt: serverReceivedAt },
    });
  } catch (err: any) {
    if (err?.code !== 11000) {
      logger.error('Score ledger update failed', err);
    }
  }

  let responseCount: number | undefined;
  if (isRedisReady()) {
    try {
      responseCount = await redis.incr(redisKeys.roomAnswerCount(params.roomCode, params.questionInstanceId));
      for (const optId of sanitizedOptionIds) {
        await redis.hincrby(redisKeys.roomAnswerDist(params.roomCode, params.questionInstanceId), optId, 1);
      }
    } catch {
      // non-fatal
    }
  }

  if (responseCount === undefined) {
    responseCount = await AnswerModel.countDocuments({ questionInstanceId: params.questionInstanceId });
  }

  return {
    answerId: toId(savedAnswer),
    questionInstanceId: savedAnswer.questionInstanceId,
    selectedOptionIds: savedAnswer.selectedOptionIds,
    answerText: savedAnswer.answerText,
    submittedAt: savedAnswer.submittedAt.toISOString(),
    responseCount,
  };
}

export async function getAnswerStats(questionInstanceId: string) {
  const instance = await QuestionInstanceModel.findById(questionInstanceId).lean<any>();
  if (!instance) return null;
  const [question, answers] = await Promise.all([
    QuestionModel.findById(instance.questionId).lean<any>(),
    AnswerModel.find({ questionInstanceId }).lean<any>(),
  ]);
  if (!question) return null;

  const distribution: Record<string, number> = {};
  for (const o of question.options || []) {
    distribution[toId(o)] = 0;
  }
  let correctCount = 0;
  for (const a of answers) {
    if (a.isCorrect) correctCount++;
    for (const id of a.selectedOptionIds || []) {
      distribution[String(id)] = (distribution[String(id)] || 0) + 1;
    }
  }

  return {
    instanceId: toId(instance),
    totalResponses: answers.length,
    correctCount,
    incorrectCount: answers.length - correctCount,
    distribution,
  };
}

export async function getRevealPayload(questionInstanceId: string) {
  const instance = await QuestionInstanceModel.findById(questionInstanceId).lean<any>();
  if (!instance) throw new AppError('Question instance not found.', 404);
  const question = await QuestionModel.findById(instance.questionId).lean<any>();
  if (!question) throw new AppError('Question not found.', 404);

  const stats = await getAnswerStats(questionInstanceId);

  return {
    instanceId: toId(instance),
    questionId: toId(question),
    correctOptionIds: (question.options || []).filter((o: any) => o.isCorrect).map((o: any) => toId(o)),
    correctAnswerText: question.correctAnswerText || null,
    explanation: question.explanation || null,
    stats,
  };
}
