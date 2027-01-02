import nodemailer from "nodemailer";

function buildOtpEmail({ otp, expiresInMinutes }) {
  return {
    subject: "Your PlayDeck verification code",
    text: `Your PlayDeck verification code is ${otp}. It expires in ${expiresInMinutes} minutes. If you did not request this code, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;line-height:1.5">
      <h2>Verify your email</h2>
      <p>Your PlayDeck verification code is:</p>
      <p style="font-size:28px;font-weight:bold;letter-spacing:6px">${otp}</p>
      <p>This code expires in ${expiresInMinutes} minutes. If you did not request it, you can ignore this email.</p>
    </div>`,
  };
}

function isTruthyFlag(value) {
  return ["true", "1", "yes"].includes(String(value).toLowerCase());
}

/**
 * Email service: sends OTP emails through SMTP when SMTP_HOST is configured.
 * Without SMTP settings, development and test environments fall back to a
 * JSON transport that logs the OTP; production refuses to send.
 * Env is read at send time (dotenv loads after this module is imported).
 */
export function createEmailService({
  env = process.env,
  createTransport = nodemailer.createTransport,
  logger = console,
} = {}) {
  function resolveTransporter() {
    if (env.SMTP_HOST) {
      const port = Number(env.SMTP_PORT) || 587;
      const secure = isTruthyFlag(env.SMTP_SECURE) || port === 465;
      const transportConfig = { host: env.SMTP_HOST, port, secure };

      if (env.SMTP_USER) {
        transportConfig.auth = {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        };
      }

      return {
        transporter: createTransport(transportConfig),
        devFallback: false,
      };
    }

    if (env.NODE_ENV === "production") {
      throw new Error("SMTP_HOST is not configured for sending OTP emails");
    }

    return {
      transporter: createTransport({ jsonTransport: true }),
      devFallback: true,
    };
  }

  async function sendOtpEmail({ to, otp, expiresInMinutes }) {
    const { transporter, devFallback } = resolveTransporter();
    const from =
      env.EMAIL_FROM ||
      env.SMTP_FROM ||
      env.SMTP_USER ||
      "no-reply@playdeck.local";
    const { subject, text, html } = buildOtpEmail({ otp, expiresInMinutes });

    if (devFallback) {
      logger.warn(
        `[DEV EMAIL] OTP for ${to}: ${otp} (expires in ${expiresInMinutes} minutes)`
      );
    }

    try {
      return await transporter.sendMail({ from, to, subject, text, html });
    } catch (error) {
      logger.error(
        `OTP email delivery failed for ${to}: ${error?.message || error}`
      );
      throw error;
    }
  }

  return { sendOtpEmail };
}

export const emailService = createEmailService();
