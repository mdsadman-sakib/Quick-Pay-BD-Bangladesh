// src/utils/mailer.ts
import nodemailer from 'nodemailer';
import { env } from '../config/env';   // ✅ env থেকে নিন — dotenv guaranteed loaded

/* ─────────────────────────────────────────────────
 * Transporter
 * ───────────────────────────────────────────────── */
const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: false, // 587 → false, 465 → true
  auth: {
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
  },
});

/* ─────────────────────────────────────────────────
 * Startup verify
 * ───────────────────────────────────────────────── */
if (env.SMTP_USER && env.SMTP_PASS) {
  transporter.verify((error) => {
    if (error) {
      console.error('❌ [mailer] SMTP VERIFY FAILED:', error.message);
      console.error('   → Gmail App Password check করুন');
    } else {
      console.log('✅ [mailer] SMTP server ready');
    }
  });
} else {
  console.warn(
    '⚠️  [mailer] SMTP credentials missing — email will be logged to console only',
  );
}

/* ─────────────────────────────────────────────────
 * sendMail
 * ───────────────────────────────────────────────── */
export async function sendMail(to: string, subject: string, html: string) {
  console.log('📧 [mailer] Sending email...');
  console.log('   To:', to);
  console.log('   Subject:', subject);

  // ❌ No credentials — dev mode fallback
  if (!env.SMTP_USER || !env.SMTP_PASS) {
    console.log('⚠️  [mailer] SMTP NOT CONFIGURED — printing to console:');
    console.log(html);
    return;
  }

  try {
    const info = await transporter.sendMail({
      from: `"QuickPayBD" <${env.SMTP_USER}>`,
      to,
      subject,
      html,
    });
    console.log('✅ [mailer] Email sent!');
    console.log('   MessageId:', info.messageId);
    console.log('   Response:', info.response);
    return info;
  } catch (err: any) {
    console.error('❌ [mailer] Send FAILED:');
    console.error('   Message:', err.message);
    console.error('   Code:', err.code);
    throw err;
  }
}

/* ─────────────────────────────────────────────────
 * resetCodeEmail
 * ───────────────────────────────────────────────── */
export function resetCodeEmail(code: string, type: 'password' | 'pin') {
  const label = type === 'password' ? 'Password' : 'Transaction PIN';
  return `
    <div style="font-family:sans-serif;max-width:500px;margin:auto;padding:20px;border:1px solid #eee;border-radius:10px">
      <h2 style="color:#1e40af">QuickPayBD — ${label} Reset</h2>
      <p>আপনার ${label} reset code:</p>
      <h1 style="letter-spacing:8px;color:#111;background:#f3f4f6;padding:15px;text-align:center;border-radius:8px">${code}</h1>
      <p>এই কোডটি <b>10 মিনিট</b> পর্যন্ত বৈধ।</p>
      <p style="color:#666;font-size:12px">যদি আপনি রিকোয়েস্ট না করে থাকেন, এই ইমেইল উপেক্ষা করুন।</p>
    </div>
  `;
}