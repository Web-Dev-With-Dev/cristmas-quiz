import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export interface AdminTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: 'HOST';
}

export interface ParticipantTokenPayload {
  sub: string;
  eventId: string;
  roomCode: string;
  sessionId: string;
  role: 'PARTICIPANT';
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signAdminToken(payload: AdminTokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '24h' });
}

export function verifyAdminToken(token: string): AdminTokenPayload {
  return jwt.verify(token, env.JWT_SECRET) as AdminTokenPayload;
}

export function signParticipantToken(payload: ParticipantTokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '24h' });
}

export function verifyParticipantToken(token: string): ParticipantTokenPayload {
  return jwt.verify(token, env.JWT_SECRET) as ParticipantTokenPayload;
}
