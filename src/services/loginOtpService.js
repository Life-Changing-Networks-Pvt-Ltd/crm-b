import { createHmac, randomInt } from 'node:crypto';
import LoginOtp from '../models/LoginOtp.js';
import { getPlatformMarketingSender } from '../modules/email-marketing/services/senderService.js';
import { sendSesEmail } from '../modules/email-marketing/services/sesService.js';

const digestOtp = (user, otp) => createHmac('sha256', process.env.JWT_SECRET)
  .update(`crm-login:${user._id}:${user.email}:${otp}`).digest('hex');

export const sendLoginOtp = async (user) => {
  await LoginOtp.init();
  const otp = String(randomInt(0, 1000000)).padStart(6, '0');
  const digest = digestOtp(user, otp);
  const now = new Date();
  try {
    await LoginOtp.findOneAndUpdate(
      { _id: user._id, resendAt: { $lte: now } },
      { $set: { digest, expiresAt: new Date(now.getTime() + 600000), resendAt: new Date(now.getTime() + 60000), attempts: 5 } },
      { upsert: true },
    );
  } catch (error) {
    if (error.code === 11000) throw Object.assign(new Error('Please wait 60 seconds before requesting another OTP.'), { statusCode: 429 });
    throw error;
  }

  const name = String(user.name || 'there');
  const safeName = name.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  try {
    const sender = getPlatformMarketingSender({ requestedFromName: 'OPH Workplace' });
    await sendSesEmail({
      ...sender,
      recipient: user.email,
      subject: 'Your OPH Workplace Login OTP',
      text: `Online Promotion House\nA brand under Life Changing Networks Pvt. Ltd.\n\nHi ${name},\n\nUse the following one-time password (OTP) to securely sign in to your CRM account.\n\n${otp}\n\nThis verification code is valid for 10 minutes.\nFor your security, do not share this code with anyone.\nIf you did not request this code, you can safely ignore this email.\n\nBest regards,\nOnline Promotion House Team\n\nThis is an automated email. Please do not reply.`,
      html: `<div style="font-family:Arial,sans-serif;background:#f5f2ee;padding:24px;color:#172033"><div style="max-width:540px;margin:auto;background:white;border-radius:16px;padding:32px"><h2 style="color:#b45309">Online Promotion House</h2><p>A brand under Life Changing Networks Pvt. Ltd.</p><h2>Verify your login</h2><p>Hi ${safeName},</p><p>Use the following one-time password (OTP) to securely sign in to your CRM account.</p><div style="background:#fff3e3;color:#b45309;text-align:center;padding:24px;font-size:36px;font-weight:bold;letter-spacing:8px;border-radius:12px">${otp}</div><p>This verification code is valid for <strong>10 minutes</strong>.</p><p>For your security, do not share this code with anyone.</p><p>If you did not request this code, you can safely ignore this email.</p><p>Best regards,<br>Online Promotion House Team</p><p style="color:#64748b;font-size:12px">This is an automated email. Please do not reply.</p></div></div>`,
      tags: { purpose: 'crm-login-otp' },
    });
  } catch (error) {
    await LoginOtp.deleteOne({ _id: user._id, digest });
    console.error('CRM login OTP delivery failed:', error.name);
    throw Object.assign(new Error('Unable to send OTP. Please try again.'), { statusCode: 503 });
  }
};

export const consumeLoginOtp = async (user, otp) => {
  const filter = { _id: user._id, expiresAt: { $gt: new Date() }, attempts: { $gt: 0 } };
  const digest = digestOtp(user, otp);
  const consumed = await LoginOtp.findOneAndDelete({ ...filter, digest });
  if (consumed) return true;
  await LoginOtp.updateOne({ ...filter, digest: { $ne: digest } }, { $inc: { attempts: -1 } });
  return false;
};
