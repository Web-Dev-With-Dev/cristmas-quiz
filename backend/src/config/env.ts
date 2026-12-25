import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_SECRET: z.string().min(16).default('dev-only-jwt-secret-change-in-production-gdgoc-ldce'),
  SESSION_SECRET: z.string().min(16).default('dev-only-session-secret-change-in-production-gdgoc'),
  CORS_ORIGIN: z.string().default('http://localhost:5173,http://localhost:3000,http://localhost'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  ADMIN_EMAIL: z.string().email().default('host@gdgocldce.org'),
  ADMIN_PASSWORD: z.string().min(6).default('Hogwarts@2026!'),
  ADMIN_NAME: z.string().default('Headmaster GDGoC LDCE'),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  if (process.env.NODE_ENV !== 'test') {
    process.exit(1);
  }
}

export const env = parsed.success
  ? parsed.data
  : {
      NODE_ENV: 'test' as const,
      PORT: 4000,
      MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/gdgoc_quiz_test',
      REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
      JWT_SECRET: 'test-jwt-secret-must-be-long-enough-1234',
      SESSION_SECRET: 'test-session-secret-must-be-long-enough-1234',
      CORS_ORIGIN: 'http://localhost:5173',
      COOKIE_SECURE: false,
      ADMIN_EMAIL: 'host@gdgocldce.org',
      ADMIN_PASSWORD: 'Hogwarts@2026!',
      ADMIN_NAME: 'Headmaster GDGoC LDCE',
      CLOUDINARY_CLOUD_NAME: '',
      CLOUDINARY_API_KEY: '',
      CLOUDINARY_API_SECRET: '',
    };

export const corsOrigins = env.CORS_ORIGIN.split(',')
  .map((o) => o.trim())
  .filter(Boolean);
