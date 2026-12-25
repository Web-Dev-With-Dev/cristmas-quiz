export interface EvalEvent {
  correctPoints: number;
  negativeMarking: boolean;
  negativePoints: number;
  speedBonusEnabled: boolean;
  speedBonusMax: number;
}

export interface EvalOption {
  id: string;
  label: string;
  text: string;
  isCorrect: boolean;
}

export interface EvalQuestion {
  type: string;
  timerSeconds: number;
  maxMarks: number;
  correctAnswerText?: string | null;
  options: EvalOption[];
}

export interface EvaluationResult {
  isCorrect: boolean;
  awardedPoints: number;
  reason: string;
}

export function normalizeTextAnswer(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ');
}

export function evaluateAnswer(params: {
  event: EvalEvent;
  question: EvalQuestion;
  selectedOptionIds: string[];
  answerText?: string;
  responseTimeMs: number;
}): EvaluationResult {
  const { event, question, selectedOptionIds, answerText, responseTimeMs } = params;
  const maxPoints = question.maxMarks || event.correctPoints || 100;

  let isCorrect = false;

  const isTextMode =
    question.type === 'TEXT' ||
    (question.type === 'IMAGE' && (!question.options || question.options.length === 0));

  if (isTextMode) {
    const expected = normalizeTextAnswer(question.correctAnswerText || '');
    const actual = normalizeTextAnswer(answerText || '');
    isCorrect = expected.length > 0 && actual === expected;
  } else if (question.type === 'MULTIPLE_SELECT') {
    const correctIds = question.options
      .filter((o) => o.isCorrect)
      .map((o) => String(o.id))
      .sort();
    const chosenIds = Array.from(new Set(selectedOptionIds.map(String))).sort();
    isCorrect =
      correctIds.length > 0 &&
      correctIds.length === chosenIds.length &&
      correctIds.every((id, idx) => id === chosenIds[idx]);
  } else {
    const correctIds = question.options.filter((o) => o.isCorrect).map((o) => String(o.id));
    isCorrect = selectedOptionIds.length === 1 && correctIds.includes(String(selectedOptionIds[0]));
  }

  if (isCorrect) {
    let points = maxPoints;
    if (event.speedBonusEnabled && event.speedBonusMax > 0) {
      const totalMs = Math.max(1000, question.timerSeconds * 1000);
      const clampedMs = Math.min(Math.max(0, responseTimeMs), totalMs);
      const speedRatio = 1 - clampedMs / totalMs;
      const bonus = Math.round(event.speedBonusMax * speedRatio);
      points += bonus;
      return {
        isCorrect: true,
        awardedPoints: points,
        reason: `CORRECT_WITH_SPEED_BONUS_${bonus}`,
      };
    }
    return {
      isCorrect: true,
      awardedPoints: points,
      reason: 'CORRECT_ANSWER',
    };
  }

  if (event.negativeMarking && event.negativePoints > 0) {
    return {
      isCorrect: false,
      awardedPoints: -event.negativePoints,
      reason: 'INCORRECT_NEGATIVE_MARKING',
    };
  }

  return {
    isCorrect: false,
    awardedPoints: 0,
    reason: 'INCORRECT_ANSWER',
  };
}
