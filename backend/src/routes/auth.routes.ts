import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { AdminModel, toId } from '../models';
import { env } from '../config/env';
import { signAdminToken } from '../utils/crypto';
import { ADMIN_COOKIE, requireAdmin } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { authLimiter } from '../middleware/rateLimit';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/login', authLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const admin = await AdminModel.findOne({ email: email.toLowerCase().trim() }).lean<any>();
    if (!admin) throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');

    const token = signAdminToken({
      sub: toId(admin),
      email: admin.email,
      name: admin.name,
      role: 'HOST',
    });

    res.cookie(ADMIN_COOKIE, token, {
      httpOnly: true,
      sameSite: env.COOKIE_SECURE ? 'none' : 'lax',
      secure: env.COOKIE_SECURE,
      maxAge: 24 * 60 * 60 * 1000,
      path: '/',
    });

    res.json({
      admin: { id: toId(admin), email: admin.email, name: admin.name, role: admin.role },
      token,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req, res) => {
  res.clearCookie(ADMIN_COOKIE, { path: '/' });
  res.json({ ok: true });
});

router.get('/me', requireAdmin, async (req, res, next) => {
  try {
    const admin = await AdminModel.findById(req.admin!.sub).lean<any>();
    if (!admin) throw new AppError('Admin not found.', 404);
    res.json({ admin: { id: toId(admin), email: admin.email, name: admin.name, role: admin.role } });
  } catch (err) {
    next(err);
  }
});

export default router;
