import User from '../models/User.js';
import jwt from 'jsonwebtoken';
import { successResponse, errorResponse } from '../utils/response.js';
import { resolveEffectiveAccess } from '../services/accessControlService.js';
import { isAdminUser } from '../utils/hierarchy.js';
import { sendLoginOtp, consumeLoginOtp } from '../services/loginOtpService.js';
import { sendLoginNotification } from '../services/loginNotificationService.js';
import { createHash, timingSafeEqual } from 'node:crypto';

// Generate JWT
const generateToken = (res, userId, rememberMe) => {
  const token = jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: rememberMe ? (process.env.JWT_EXPIRE || '7d') : '12h',
  });

  const isProduction = process.env.NODE_ENV === 'production' || process.env.NODE_ENV !== 'development';
  const sameSite = process.env.COOKIE_SAME_SITE || (isProduction ? 'none' : 'lax');
  const secure = process.env.COOKIE_SECURE !== undefined ? process.env.COOKIE_SECURE === 'true' : isProduction;

  res.cookie('jwt', token, {
    httpOnly: true,
    secure,
    sameSite,
    ...(rememberMe ? { maxAge: (jwt.decode(token).exp - jwt.decode(token).iat) * 1000 } : {}),
  });

  return token;
};

const activeUser = (user) => user && user.isActive !== false && user.status !== 'inactive';
const normalizeEmail = (email) => email.trim().toLowerCase();
const passwordAdmin = (user) => isAdminUser(user) && user.email === String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();

export const startLogin = async (req, res, next) => {
  try {
    const user = await User.findOne({ email: normalizeEmail(req.body.email) });
    if (!activeUser(user)) return errorResponse(res, 401, 'Account is unavailable');
    if (passwordAdmin(user)) return successResponse(res, 200, 'Enter your password', { method: 'password' });
    await sendLoginOtp(user);
    return successResponse(res, 200, 'OTP sent to your email', { method: 'otp', expiresIn: 600 });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Auth user & get token
 * @route   POST /api/auth/login
 * @access  Public
 */
export const login = async (req, res, next) => {
  try {
    const { email, password, otp, rememberMe = false } = req.body;

    const user = await User.findOne({ email: normalizeEmail(email) });
    if (!activeUser(user)) return errorResponse(res, 401, 'Invalid login credentials');
    let verified = false;
    if (passwordAdmin(user) && password && !otp && process.env.ADMIN_PASSWORD) {
      const hash = (value) => createHash('sha256').update(value).digest();
      verified = timingSafeEqual(hash(password), hash(process.env.ADMIN_PASSWORD));
    } else if (!passwordAdmin(user) && otp && !password) {
      verified = await consumeLoginOtp(user, otp);
    }

    if (verified) {
      const access = await resolveEffectiveAccess(user);

      const token = generateToken(res, user._id, rememberMe);
      const response = successResponse(res, 200, 'Login successful', {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        permissions: access.permissions,
        grants: access.grants,
        scopes: access.scopes,
        teamIds: access.teamIds,
        roleId: access.roleId,
        accessVersion: access.accessVersion,
        token,
      });
      if (!isAdminUser(user)) {
        void sendLoginNotification({ user, ipAddress: req.ip, loginAt: new Date() });
      }
      return response;
    } else {
      return errorResponse(res, 401, 'Invalid or expired login credentials');
    }
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Logout user / clear cookie
 * @route   POST /api/auth/logout
 * @access  Public
 */
export const logout = (req, res) => {
  const isProduction = process.env.NODE_ENV === 'production' || process.env.NODE_ENV !== 'development';
  const sameSite = process.env.COOKIE_SAME_SITE || (isProduction ? 'none' : 'lax');
  const secure = process.env.COOKIE_SECURE !== undefined ? process.env.COOKIE_SECURE === 'true' : isProduction;

  res.cookie('jwt', '', {
    httpOnly: true,
    secure,
    sameSite,
    expires: new Date(0),
  });
  return successResponse(res, 200, 'Logged out successfully');
};

/**
 * @desc    Get current logged in user
 * @route   GET /api/auth/me
 * @access  Private
 */
export const getMe = async (req, res, next) => {
  try {
    const user = req.user;
    if (user) {
      const access = await resolveEffectiveAccess(user);

      return successResponse(res, 200, 'User profile fetched', {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        permissions: access.permissions,
        grants: access.grants,
        scopes: access.scopes,
        teamIds: access.teamIds,
        roleId: access.roleId,
        accessVersion: access.accessVersion,
      });
    } else {
      return errorResponse(res, 404, 'User not found');
    }
  } catch (error) {
    next(error);
  }
};
