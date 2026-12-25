import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { connectDB, disconnectDB } from './config/db';
import { connectRedis } from './config/redis';
import { initSocketIO } from './sockets';
import { logger } from './utils/logger';

async function bootstrap() {
  await connectDB();
  await connectRedis();

  const app = createApp();
  const server = http.createServer(app);

  await initSocketIO(server);

  server.listen(env.PORT, () => {
    logger.info(`GDGoC LDCE Magical Quiz backend (MongoDB) listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await disconnectDB().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Failed to bootstrap server', err);
  process.exit(1);
});
