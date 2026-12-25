import { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { corsOrigins } from '../config/env';
import { createRedisSubscriber, isRedisReady, redis } from '../config/redis';
import { logger } from '../utils/logger';
import { registerSocketHandlers } from './handlers';

let ioInstance: Server | null = null;

export function getIO(): Server {
  if (!ioInstance) {
    throw new Error('Socket.IO server not initialized');
  }
  return ioInstance;
}

export async function initSocketIO(httpServer: HttpServer): Promise<Server> {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (corsOrigins.includes('*') || corsOrigins.includes(origin)) {
          return cb(null, true);
        }
        // Allow localhost variants in dev
        if (process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          return cb(null, true);
        }
        return cb(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    },
    pingInterval: 20000,
    pingTimeout: 25000,
    maxHttpBufferSize: 1e6,
    transports: ['websocket', 'polling'],
  });

  // Attach Redis adapter when Redis is connected so multiple Node.js instances stay in sync
  if (isRedisReady()) {
    try {
      const pubClient = redis.duplicate();
      const subClient = createRedisSubscriber();
      await Promise.all([pubClient.connect().catch(() => {}), subClient.connect().catch(() => {})]);
      if (pubClient.status === 'ready' && subClient.status === 'ready') {
        io.adapter(createAdapter(pubClient, subClient));
        logger.info('Socket.IO Redis adapter attached for multi-instance scaling');
      } else {
        logger.warn('Redis adapter clients not ready; using default in-memory adapter.');
      }
    } catch (err) {
      logger.warn(`Could not attach Socket.IO Redis adapter: ${(err as Error).message}`);
    }
  } else {
    logger.info('Socket.IO running with default in-memory adapter (single-node mode)');
  }

  io.on('connection', (socket) => {
    registerSocketHandlers(io, socket);
  });

  ioInstance = io;
  return io;
}
