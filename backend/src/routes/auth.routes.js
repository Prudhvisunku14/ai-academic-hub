import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { login, loginValidation, me, register, registerValidation } from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Try again later.' },
});

router.post('/register', limiter, registerValidation, register);
router.post('/login', limiter, loginValidation, login);
router.get('/me', requireAuth, me);

export default router;
