import nodemailer from "nodemailer";
import dotenv from "dotenv";
import {
  bookingNotificationTemplate,
  customerContactTemplate,
  closureTemplate,
  otpTemplate,
} from "../services/mailTemplates.js";

dotenv.config();

/**
 * Transport layer only: knows how to hand one finished email to SMTP.
 * What the emails say lives in services/mailTemplates.js, and when/how they
 * are queued lives in services/mailService.js.
 */
const configured = Boolean(
  process.env.EMAIL_HOST &&
    process.env.EMAIL_USER &&
    process.env.EMAIL_APP_PASSWORD &&
    !process.env.EMAIL_USER.includes("your-gmail") &&
    !process.env.EMAIL_APP_PASSWORD.includes("your-16-character"),
);

const transport = configured
  ? nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: Number(process.env.EMAIL_PORT || 465),
      secure: String(process.env.EMAIL_SECURE || "true") === "true",
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_APP_PASSWORD,
      },
    })
  : null;

export const emailConfigured = configured;

/** Sends one email. Returns false when SMTP is not configured. */
export async function deliverMail({ to, subject, text, html }) {
  if (!transport) return false;
  await transport.sendMail({
    from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
    to,
    subject,
    text,
    ...(html ? { html } : {}),
  });
  return true;
}

// Thin named senders kept for existing callers.
export const sendOtpEmail = (to, otp) =>
  deliverMail({ to, ...otpTemplate(otp) });
export const sendCustomerContactEmail = (to, data) =>
  deliverMail({ to, ...customerContactTemplate(data) });
export const sendBookingNotificationEmail = (to, data) =>
  deliverMail({ to, ...bookingNotificationTemplate(data) });
export const sendEmergencyClosureEmail = (to, data) =>
  deliverMail({ to, ...closureTemplate({ kind: "emergency", ...data }) });
