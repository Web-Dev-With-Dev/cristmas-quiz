import Redis from 'ioredis';
import { env } from './env';
import { logger } from '../utils/logger';

let redisAvailable = false;

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: 3,
  lazyConnect: true,
  retryStrategy: (times) => Math.min(times * 200, 3000),
});

redis.on('connect', () => {
  redisAvailable = true;
  logger.info('Redis connected');
});

redis.on('ready', () => {
  redisAvailable = true;
});

redis.on('error', (err) => {
  redisAvailable = false;
  logger.warn(`Redis error: ${err.message}`);
});

redis.on('close', () => {
  redisAvailable = false;
});

export const isRedisReady = () => redisAvailable && redis.status === 'ready';

export async function connectRedis(): Promise<boolean> {
  try {
    await redis.connect();
    await redis.ping();
    redisAvailable = true;
    return true;
  } catch (err) {
    redisAvailable = false;
    logger.warn(`Redis unavailable at startup (${(err as Error).message}). Operating in degraded single-node DB mode.`);
    return false;
  }
}

export function createRedisSubscriber(): Redis {
  return new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    lazyConnect: true,
    retryStrategy: (times) => Math.min(times * 200, 3000),
  });
}

// Redis key builders for room state, presence, and live leaderboard
export const redisKeys = {
  roomState: (code: string) => `gdgoc:room:${code.toUpperCase()}:state`,
  roomPresence: (code: string) => `gdgoc:room:${code.toUpperCase()}:presence`,
  roomLeaderboard: (code: string) => `gdgoc:room:${code.toUpperCase()}:lb`,
  roomAnswerCount: (code: string, instanceId: string) => `gdgoc:room:${code.toUpperCase()}:ans:${instanceId}`,
  roomAnswerDist: (code: string, instanceId: string) => `gdgoc:room:${code.toUpperCase()}:dist:${instanceId}`,
};
