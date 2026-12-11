import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

const emailUser = process.env.EMAIL_USER?.trim();
const emailPassword = process.env.EMAIL_APP_PASSWORD?.replace(/\s+/g, "");
const emailHost = process.env.EMAIL_HOST?.trim();
const emailPort = Number(process.env.EMAIL_PORT || 465);

const configured = Boolean(
  emailHost &&
  emailUser &&
  emailPassword &&
  !emailUser.includes("your-gmail") &&
  !emailPassword.includes("your-16-character") &&
  Number.isInteger(emailPort) &&
  emailPort > 0
);

const transport = configured
  ? nodemailer.createTransport({
      host: emailHost,
      port: emailPort,
      secure: String(
        process.env.EMAIL_SECURE || emailPort === 465
      ) === "true",
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
      auth: {
        user: emailUser,
        pass: emailPassword,
      },
    })
  : null;

export const emailConfigured = configured;

// Verify SMTP connection
export async function verifyEmailTransport() {
  if (!transport) {
    throw new Error("Email service is not configured. Check your .env file.");
  }

  try {
    await transport.verify();
    console.log("[EMAIL] SMTP connection verified successfully.");
    return true;
  } catch (error) {
    console.error("[EMAIL SMTP ERROR]", error.message);
    throw error;
  }
}

// Common email sending function
async function sendEmail({ to, subject, text, html }) {
  if (!transport) {
    throw new Error(
      "Email service is not configured. Check EMAIL_HOST, EMAIL_USER and EMAIL_APP_PASSWORD."
    );
  }

  if (!to) {
    throw new Error("Recipient email address is missing.");
  }

  try {
    const info = await transport.sendMail({
      from: process.env.EMAIL_FROM || emailUser,
      to,
      subject,
      text,
      html,
    });

    if (!info.accepted || info.accepted.length === 0) {
      throw new Error("SMTP did not accept the recipient email.");
    }

    console.log("[EMAIL SENT]", {
      to,
      messageId: info.messageId,
      accepted: info.accepted,
    });

    return true;
  } catch (error) {
    console.error("[EMAIL SEND FAILED]", {
      message: error.message,
      code: error.code,
      responseCode: error.responseCode,
    });

    throw error;
  }
}

// OTP verification email
export async function sendOtpEmail(to, otp) {
  const expiry = process.env.OTP_TTL_MINUTES || 5;

  return sendEmail({
    to,
    subject: "Your Barber Queue verification code",
    text: `Your Barber Queue OTP is ${otp}. It expires in ${expiry} minutes.`,
    html: `
      <div style="font-family:Arial,sans-serif;padding:20px;color:#33281f">
        <h2>Barber Queue Verification</h2>
        <p>Your verification code is:</p>
        <h1 style="letter-spacing:8px">${otp}</h1>
        <p>This code expires in ${expiry} minutes.</p>
        <p>Please do not share this code with anyone.</p>
      </div>
    `,
  });
}

// Customer contact notification
export async function sendCustomerContactEmail(to, data) {
  const subject = `Queue update | ${data.shopName || "Barber Queue"} | #${data.token || ""}`;

  const text = `
Dear ${data.customerName || "Customer"},

${data.message}

Booking details:
Token: #${data.token || "—"}
Shop: ${data.shopName || "—"}
Barber: ${data.barber || "—"}
Service: ${data.services || "—"}
Status: ${data.status || "—"}

Regards,
Barber Queue Team
`;

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#33281f">
      <h2>Queue update</h2>
      <p>Dear ${data.customerName || "Customer"},</p>
      <p>${String(data.message || "").replace(/\n/g, "<br>")}</p>
      <h3>Booking details</h3>
      <p>
        <b>Token:</b> #${data.token || "—"}<br>
        <b>Shop:</b> ${data.shopName || "—"}<br>
        <b>Barber:</b> ${data.barber || "—"}<br>
        <b>Service:</b> ${data.services || "—"}<br>
        <b>Status:</b> ${data.status || "—"}
      </p>
      <p>Regards,<br>Barber Queue Team</p>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
}

// Booking confirmation email
export async function sendBookingNotificationEmail(to, data) {
  const subject = data.forSomeoneElse
    ? `${data.bookedBy || "A customer"} booked a slot for you | ${data.shopName || "Barber Queue"}`
    : `Your Barber Queue booking | #${data.token || ""}`;

  const greeting = `Dear ${data.recipientName || "Customer"},`;

  const intro = data.forSomeoneElse
    ? `${data.bookedBy || "A customer"} has booked a slot for you at ${data.shopName || "the barber shop"}.`
    : `Your queue booking at ${data.shopName || "the barber shop"} has been confirmed.`;

  const text = `
${greeting}

${intro}

Booking details:
Token: #${data.token || "—"}
Shop: ${data.shopName || "—"}
Barber: ${data.barber || "—"}
Services: ${data.services || "—"}
Amount: ₹${data.amount ?? "—"}

Regards,
Barber Queue Team
`;

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#33281f">
      <h2>Booking confirmation</h2>
      <p>${greeting}</p>
      <p>${intro}</p>
      <h3>Booking details</h3>
      <p>
        <b>Token:</b> #${data.token || "—"}<br>
        <b>Shop:</b> ${data.shopName || "—"}<br>
        <b>Barber:</b> ${data.barber || "—"}<br>
        <b>Services:</b> ${data.services || "—"}<br>
        <b>Amount:</b> ₹${data.amount ?? "—"}
      </p>
      <p>Regards,<br>Barber Queue Team</p>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
}

// Emergency closure notification
export async function sendEmergencyClosureEmail(to, data) {
  const subject = `Temporary Emergency Closure – ${data.shopName || "Barber Queue"}`;

  const start = data.startAt || "now";
  const end = data.endAt || "further notice";

  const text = `
Dear ${data.customerName || "Customer"},

${data.shopName || "The shop"} will be temporarily closed due to an emergency.

Closure starts: ${start}
Expected reopening: ${end}
Reason: ${data.reason || "Emergency closure"}

Your appointment or waiting queue entry may be affected.
Please contact the shop or use the available rescheduling option.

Regards,
Barber Queue Team
`;

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#33281f">
      <h2>Temporary emergency closure</h2>
      <p>Dear ${data.customerName || "Customer"},</p>
      <p>${data.shopName || "The shop"} will be temporarily closed due to an emergency.</p>
      <p>
        <b>Closure starts:</b> ${start}<br>
        <b>Expected reopening:</b> ${end}<br>
        <b>Reason:</b> ${data.reason || "Emergency closure"}
      </p>
      <p>Your appointment or waiting queue entry may be affected.</p>
      <p>Regards,<br>${data.shopName || "The shop"} Team</p>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
}