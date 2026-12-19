import { getPlatformMarketingSender } from '../modules/email-marketing/services/senderService.js';
import { sendSesEmail } from '../modules/email-marketing/services/sesService.js';

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

export const sendLoginNotification = async ({ user, ipAddress, loginAt }) => {
  const recipient = String(process.env.LOGIN_NOTIFICATION_EMAIL || 'info@onlinepromotionhouse.com').trim();
  const userName = String(user.name || 'User').replace(/[\r\n]+/g, ' ').trim();
  const loginIp = ['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(ipAddress)
    ? `${ipAddress} (localhost)`
    : ipAddress || 'Unavailable';
  const loginTime = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'medium',
    hour12: true,
  }).format(loginAt);
  const details = [
    ['Name', user.name],
    ['Email', user.email],
    ['Role', user.role],
    ['Login date and time (IST)', loginTime],
    ['IP address', loginIp],
  ];
  const textDetails = details.map(([label, value]) => `${label}: ${value}`).join('\n');
  const htmlDetails = details.map(([label, value]) => (
    `<tr><th style="text-align:left;padding:12px;border-bottom:1px solid #e5e7eb;color:#64748b">${escapeHtml(label)}</th><td style="padding:12px;border-bottom:1px solid #e5e7eb;overflow-wrap:anywhere">${escapeHtml(value)}</td></tr>`
  )).join('');

  try {
    const sender = getPlatformMarketingSender({ requestedFromName: 'OPH Workplace' });
    await sendSesEmail({
      ...sender,
      recipient,
      subject: `${userName} ! Login into OPH CRM Workplace.`,
      text: `Online Promotion House\nA brand under Life Changing Networks Pvt. Ltd.\n\nHi Admin,\n${userName} has successfully logged into OPH CRM Workplace. Please find the login details below.\n\n${textDetails}\n\nBest regards,\nOnline Promotion House Team\n\nThis is an automated notification. Please do not reply.`,
      html: `<div style="font-family:Arial,sans-serif;background:#f5f2ee;padding:24px;color:#172033"><div style="max-width:560px;margin:auto;background:#fff;border-radius:16px;padding:32px"><h2 style="color:#b45309">Online Promotion House</h2><p>A brand under Life Changing Networks Pvt. Ltd.</p><p>Hi Admin,</p><p><strong>${escapeHtml(userName)}</strong> has successfully logged into OPH CRM Workplace. Please find the login details below.</p><table style="width:100%;border-collapse:collapse;background:#fff8ef;border-radius:8px">${htmlDetails}</table><p>Best regards,<br>Online Promotion House Team</p><p style="font-size:12px;color:#64748b">This is an automated notification. Please do not reply.</p></div></div>`,
      tags: { purpose: 'crm-user-login-alert' },
    });
  } catch (error) {
    console.error('CRM user login notification failed:', error?.name || 'Error');
  }
};
