import { z } from 'zod';

export const roomJoinSchema = z.object({
  roomCode: z.string().min(4).max(8),
  token: z.string().optional(),
  tabId: z.string().max(120).optional(),
  role: z.enum(['PARTICIPANT', 'HOST', 'DISPLAY']).default('PARTICIPANT'),
});

export const participantReadySchema = z.object({
  roomCode: z.string().min(4).max(8),
  isReady: z.boolean(),
});

export const answerSubmitSchema = z.object({
  roomCode: z.string().min(4).max(8),
  questionInstanceId: z.string().min(1),
  selectedOptionIds: z.array(z.string()).default([]),
  answerText: z.string().max(200).optional(),
});

export const hostActionSchema = z.object({
  roomCode: z.string().min(4).max(8),
  questionIndex: z.number().int().min(0).optional(),
  showLeaderboard: z.boolean().optional(),
});

export const chatSendSchema = z.object({
  roomCode: z.string().min(4).max(8),
  content: z.string().trim().min(1).max(500),
});

export const chatReactSchema = z.object({
  roomCode: z.string().min(4).max(8),
  messageId: z.string().min(1),
  emoji: z.string().trim().min(1).max(8),
});

export const chatTypingSchema = z.object({
  roomCode: z.string().min(4).max(8),
  isTyping: z.boolean(),
});

export interface AckResponse<T = unknown> {
  ok: boolean;
  error?: string;
  code?: string;
  data?: T;
}
