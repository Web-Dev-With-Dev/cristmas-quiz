import { describe, expect, it } from 'vitest';
import { evaluateAnswer, EvalEvent, EvalQuestion, normalizeTextAnswer } from '../src/services/scoring.service';
import { generateRoomCode, normalizeRoomCode, normalizeDisplayName } from '../src/utils/code';
import { escapeCsvCell, parseCsvLine } from '../src/utils/csv';

const baseEvent: EvalEvent = {
  correctPoints: 100,
  negativeMarking: false,
  negativePoints: 0,
  speedBonusEnabled: false,
  speedBonusMax: 50,
};

function makeQuestion(overrides: Partial<EvalQuestion>): EvalQuestion {
  return {
    type: 'SINGLE_CHOICE',
    timerSeconds: 45,
    maxMarks: 100,
    correctAnswerText: null,
    options: [
      { id: 'opt-a', label: 'A', text: 'Alpha', isCorrect: true },
      { id: 'opt-b', label: 'B', text: 'Beta', isCorrect: false },
      { id: 'opt-c', label: 'C', text: 'Gamma', isCorrect: false },
      { id: 'opt-d', label: 'D', text: 'Delta', isCorrect: false },
    ],
    ...overrides,
  };
}

describe('Room & Code Utilities', () => {
  it('generates 6-character uppercase room codes without ambiguous chars', () => {
    for (let i = 0; i < 50; i++) {
      expect(generateRoomCode(6)).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    }
  });

  it('normalizes room codes and display names safely', () => {
    expect(normalizeRoomCode(' gdg-26x ')).toBe('GDG26X');
    expect(normalizeDisplayName('  Harry   Potter ')).toBe('harry potter');
  });

  it('handles CSV escaping and quoted parsing', () => {
    expect(escapeCsvCell('Hello, "Wizard"')).toBe('"Hello, ""Wizard"""');
    expect(parseCsvLine('"Hello, World",A,B,C,D,A')).toEqual(['Hello, World', 'A', 'B', 'C', 'D', 'A']);
  });
});

describe('Server-side Scoring Engine', () => {
  it('awards 100 points for correct single-choice answer', () => {
    const res = evaluateAnswer({
      event: baseEvent,
      question: makeQuestion({}),
      selectedOptionIds: ['opt-a'],
      responseTimeMs: 5000,
    });
    expect(res.isCorrect).toBe(true);
    expect(res.awardedPoints).toBe(100);
  });

  it('awards 0 points for wrong answer when negative marking is disabled', () => {
    const res = evaluateAnswer({
      event: baseEvent,
      question: makeQuestion({}),
      selectedOptionIds: ['opt-b'],
      responseTimeMs: 5000,
    });
    expect(res.isCorrect).toBe(false);
    expect(res.awardedPoints).toBe(0);
  });

  it('applies negative marking when enabled', () => {
    const res = evaluateAnswer({
      event: { ...baseEvent, negativeMarking: true, negativePoints: 25 },
      question: makeQuestion({}),
      selectedOptionIds: ['opt-b'],
      responseTimeMs: 5000,
    });
    expect(res.isCorrect).toBe(false);
    expect(res.awardedPoints).toBe(-25);
  });

  it('evaluates speed bonus strictly from server responseTimeMs', () => {
    const fast = evaluateAnswer({
      event: { ...baseEvent, speedBonusEnabled: true, speedBonusMax: 50 },
      question: makeQuestion({ timerSeconds: 45 }),
      selectedOptionIds: ['opt-a'],
      responseTimeMs: 0,
    });
    const slow = evaluateAnswer({
      event: { ...baseEvent, speedBonusEnabled: true, speedBonusMax: 50 },
      question: makeQuestion({ timerSeconds: 45 }),
      selectedOptionIds: ['opt-a'],
      responseTimeMs: 45000,
    });
    expect(fast.awardedPoints).toBe(150);
    expect(slow.awardedPoints).toBe(100);
  });

  it('requires exact matching set for MULTIPLE_SELECT questions', () => {
    const q = makeQuestion({
      type: 'MULTIPLE_SELECT',
      options: [
        { id: '1', label: 'A', text: 'Atomicity', isCorrect: true },
        { id: '2', label: 'B', text: 'Availability', isCorrect: false },
        { id: '3', label: 'C', text: 'Isolation', isCorrect: true },
        { id: '4', label: 'D', text: 'Durability', isCorrect: true },
      ],
    });
    expect(
      evaluateAnswer({ event: baseEvent, question: q, selectedOptionIds: ['1', '3', '4'], responseTimeMs: 1000 })
        .isCorrect,
    ).toBe(true);
    expect(
      evaluateAnswer({ event: baseEvent, question: q, selectedOptionIds: ['1', '3'], responseTimeMs: 1000 })
        .isCorrect,
    ).toBe(false);
  });

  it('normalizes and validates TEXT answers', () => {
    expect(normalizeTextAnswer('  Build • Learn • Create! ')).toBe('build learn create');
    const q = makeQuestion({ type: 'TEXT', correctAnswerText: 'Build Learn Create', options: [] });
    expect(
      evaluateAnswer({ event: baseEvent, question: q, selectedOptionIds: [], answerText: 'build learn create', responseTimeMs: 2000 })
        .isCorrect,
    ).toBe(true);
  });
});
