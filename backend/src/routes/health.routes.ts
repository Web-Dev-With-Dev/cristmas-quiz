import { Router } from 'express';
import { isDBReady } from '../config/db';
import { isRedisReady } from '../config/redis';

const router = Router();

router.get('/', (_req, res) => {
  const dbOk = isDBReady();
  res.status(dbOk ? 200 : 503).json({
    status: dbOk ? 'ok' : 'degraded',
    service: 'gdgoc-ldce-christmas-hogwarts-quiz',
    database: dbOk ? 'mongodb-connected' : 'disconnected',
    redis: isRedisReady() ? 'connected' : 'unavailable',
    timestamp: new Date().toISOString(),
  });
});

export default router;
