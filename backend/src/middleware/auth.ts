import { NextFunction, Request, Response } from 'express';
import { verifyAdminToken, verifyParticipantToken, AdminTokenPayload, ParticipantTokenPayload } from '../utils/crypto';
import { AppError } from './errorHandler';

declare global {
  namespace Express {
    interface Request {
      admin?: AdminTokenPayload;
      participant?: ParticipantTokenPayload;
    }
  }
}

export const ADMIN_COOKIE = 'gdgoc_admin_token';
export const PARTICIPANT_COOKIE = 'gdgoc_participant_token';

function extractBearer(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return undefined;
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[ADMIN_COOKIE] || extractBearer(req);
    if (!token) {
      throw new AppError('Host authentication required.', 401, 'UNAUTHORIZED');
    }
    const payload = verifyAdminToken(token);
    if (payload.role !== 'HOST') {
      throw new AppError('Forbidden: host privileges required.', 403, 'FORBIDDEN');
    }
    req.admin = payload;
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError('Invalid or expired host session.', 401, 'UNAUTHORIZED'));
  }
}

export function requireParticipant(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[PARTICIPANT_COOKIE] || extractBearer(req);
    if (!token) {
      throw new AppError('Participant session required.', 401, 'UNAUTHORIZED');
    }
    const payload = verifyParticipantToken(token);
    if (payload.role !== 'PARTICIPANT') {
      throw new AppError('Forbidden: invalid participant role.', 403, 'FORBIDDEN');
    }
    req.participant = payload;
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError('Invalid or expired participant session.', 401, 'UNAUTHORIZED'));
  }
}

export function optionalParticipant(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[PARTICIPANT_COOKIE] || extractBearer(req);
    if (token) {
      req.participant = verifyParticipantToken(token);
    }
  } catch {
    // ignore invalid optional token
  }
  next();
}
