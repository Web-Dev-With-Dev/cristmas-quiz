import crypto from 'crypto';
import https from 'https';
import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { UploadedAssetModel, toId } from '../models';
import { env } from '../config/env';
import { requireAdmin } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { logger } from '../utils/logger';

const router = Router();

const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
const MAX_BYTES = 8 * 1024 * 1024; // 8 MB

const uploadSchema = z.object({
  dataUrl: z.string().min(30),
});

function hasCloudinaryConfig(): boolean {
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
  );
}

async function uploadToCloudinary(dataUrl: string): Promise<{ imageUrl: string; publicId: string }> {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'gdgoc-hogwarts-quiz';
  const paramsToSign = `folder=${folder}&timestamp=${timestamp}`;
  const signature = crypto
    .createHash('sha1')
    .update(paramsToSign + env.CLOUDINARY_API_SECRET)
    .digest('hex');

  const body = new URLSearchParams({
    file: dataUrl,
    api_key: env.CLOUDINARY_API_KEY,
    timestamp: String(timestamp),
    folder,
    signature,
  });

  const payload = body.toString();

  // Use Node https.request with family: 4 to avoid Docker Alpine IPv6 ETIMEDOUT
  const data: any = await new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'api.cloudinary.com',
        port: 443,
        path: `/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
        method: 'POST',
        family: 4,
        timeout: 20000,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          try {
            const json = JSON.parse(text);
            if ((res.statusCode || 500) >= 400 || !json?.secure_url) {
              return reject(
                new AppError(json?.error?.message || 'Cloudinary upload failed.', 502, 'CLOUDINARY_ERROR'),
              );
            }
            resolve(json);
          } catch {
            reject(new AppError('Invalid response from Cloudinary.', 502, 'CLOUDINARY_ERROR'));
          }
        });
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error('Cloudinary request timed out'));
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });

  return {
    imageUrl: data.secure_url,
    publicId: data.public_id,
  };
}

router.post('/image', requireAdmin, async (req, res, next) => {
  try {
    const parsed = uploadSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError('Please provide a valid image file.', 400, 'INVALID_IMAGE');
    }

    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(parsed.data.dataUrl);
    if (!match) {
      throw new AppError('Invalid image encoding. Upload a PNG, JPG, WebP, or GIF.', 400, 'INVALID_IMAGE');
    }

    const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    if (!ALLOWED_MIMES.has(mimeType)) {
      throw new AppError('Unsupported image format. Use PNG, JPG, WebP, or GIF.', 400, 'UNSUPPORTED_FORMAT');
    }

    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > MAX_BYTES) {
      throw new AppError('Image must be under 4 MB.', 400, 'IMAGE_TOO_LARGE');
    }

    // Prefer Cloudinary CDN when fully configured, with safe MongoDB fallback
    if (hasCloudinaryConfig()) {
      try {
        const cloud = await uploadToCloudinary(parsed.data.dataUrl);
        logger.info(`Uploaded quiz image to Cloudinary: ${cloud.publicId}`);
        res.status(201).json({
          provider: 'cloudinary',
          id: cloud.publicId,
          mimeType,
          sizeBytes: buffer.length,
          imageUrl: cloud.imageUrl,
        });
        return;
      } catch (cloudErr: any) {
        logger.warn(
          `Cloudinary upload failed (${cloudErr?.message || 'network error'}). Falling back to MongoDB storage.`,
        );
      }
    }

    // Fallback: store binary image in MongoDB
    const asset = await UploadedAssetModel.create({
      mimeType,
      data: buffer,
      sizeBytes: buffer.length,
      uploadedBy: req.admin!.sub,
    });

    const id = toId(asset);
    res.status(201).json({
      provider: 'mongodb',
      id,
      mimeType,
      sizeBytes: buffer.length,
      imageUrl: `/api/uploads/${id}`,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError('Image not found.', 404, 'NOT_FOUND');
    }
    const asset = await UploadedAssetModel.findById(id).lean<any>();
    if (!asset || !asset.data) {
      throw new AppError('Image not found.', 404, 'NOT_FOUND');
    }

    const buf = Buffer.isBuffer(asset.data) ? asset.data : Buffer.from(asset.data.buffer || asset.data);
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

export default router;
