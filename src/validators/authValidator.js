import { z } from 'zod';
import { errorResponse } from '../utils/response.js';

export const startLoginSchema = z.object({ body: z.object({ email: z.string().trim().email() }) });

export const loginSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'Email is required' })
      .trim().email('Not a valid email'),
    password: z
      .string({ required_error: 'Password is required' })
      .min(6, 'Password must be at least 6 characters').optional(),
    otp: z.string().regex(/^\d{6}$/).optional(),
    rememberMe: z.boolean().optional(),
  }),
});

// Middleware to validate Zod schemas
export const validate = (schema) => (req, res, next) => {
  try {
    const parsed = schema.parse({
      body: req.body,
      query: req.query,
      params: req.params,
    });
    req.body = parsed.body;
    next();
  } catch (err) {
    if (err instanceof z.ZodError) return errorResponse(res, 400, err.issues[0]?.message || 'Invalid login request');
    next(err);
  }
};
