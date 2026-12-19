import express from 'express';
import { login, logout, getMe, startLogin } from '../controllers/authController.js';
import rateLimit from 'express-rate-limit';
import { protect } from '../middleware/authMiddleware.js';
import { validate, loginSchema, startLoginSchema } from '../validators/authValidator.js';

const router = express.Router();

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 50, message: { success: false, message: 'Too many login attempts. Please try again later.' } });
router.post('/start-login', loginLimiter, validate(startLoginSchema), startLogin);
router.post('/login', loginLimiter, validate(loginSchema), login);
router.post('/logout', logout);
router.get('/me', protect, getMe);

export default router;
