import crypto from "crypto";
import { ApiError } from "../utils/ApiError.js";
import { User } from "../model/usermodel.js";
import { Otp } from "../model/otp_model.js";
import { emailService } from "./email_service.js";
import { issueSession } from "./session_service.js";

const DEFAULT_OTP_EXPIRY_MINUTES = 10;
const DEFAULT_OTP_RESEND_COOLDOWN_SECONDS = 60;
const DEFAULT_OTP_MAX_ATTEMPTS = 5;

function readPositiveNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readPositiveInteger(value, fallback) {
  const parsed = readPositiveNumber(value, fallback);
  return Math.max(1, Math.floor(parsed));
}

function getOtpConfig() {
  return {
    expiryMs:
      readPositiveNumber(
        process.env.OTP_EXPIRY_MINUTES,
        DEFAULT_OTP_EXPIRY_MINUTES
      ) *
      60 *
      1000,
    cooldownMs:
      readPositiveNumber(
        process.env.OTP_RESEND_COOLDOWN_SECONDS,
        DEFAULT_OTP_RESEND_COOLDOWN_SECONDS
      ) * 1000,
    maxAttempts: readPositiveInteger(
      process.env.OTP_MAX_ATTEMPTS,
      DEFAULT_OTP_MAX_ATTEMPTS
    ),
    pepper:
      process.env.OTP_SECRET ||
      process.env.ACCESS_TOKEN_SECRET ||
      "dev-only-otp-pepper",
  };
}

function generateOtp() {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function hashOtp(otp, pepper) {
  return crypto.createHmac("sha256", pepper).update(String(otp)).digest("hex");
}

function hashesMatch(firstHash, secondHash) {
  if (typeof firstHash !== "string" || typeof secondHash !== "string") {
    return false;
  }

  const first = Buffer.from(firstHash, "hex");
  const second = Buffer.from(secondHash, "hex");

  if (first.length === 0 || first.length !== second.length) {
    return false;
  }

  return crypto.timingSafeEqual(first, second);
}

/**
 * OTP auth service:
 *  - checkEmailExists: MongoDB lookup for the email
 *  - sendOtp: creates a hashed, expiring OTP and sends it via the email service
 *  - verifyOtp: validates the OTP and issues a signed-in session
 */
export function createAuthService({
  userModel = User,
  otpModel = Otp,
  mailer = emailService,
  sessions = { issueSession },
  config = getOtpConfig,
  generateOtp: createOtp = generateOtp,
  now = () => new Date(),
} = {}) {
  function resolveConfig() {
    return typeof config === "function" ? config() : config;
  }

  async function checkEmailExists(email) {
    const user = await userModel.exists({ email });
    return Boolean(user);
  }

  async function sendOtp(email) {
    const user = await userModel.findOne({ email });

    if (!user) {
      throw new ApiError(404, "No account found with this email");
    }

    const cfg = resolveConfig();
    const currentTime = now();
    const existingOtp = await otpModel.findOne({ email });

    if (existingOtp?.lastSentAt) {
      const elapsedMs =
        currentTime.getTime() - new Date(existingOtp.lastSentAt).getTime();

      if (elapsedMs < cfg.cooldownMs) {
        const retryAfterSeconds = Math.ceil(
          (cfg.cooldownMs - elapsedMs) / 1000
        );
        throw new ApiError(
          429,
          `Please wait ${retryAfterSeconds} seconds before requesting another OTP`
        );
      }
    }

    const otp = createOtp();
    const otpHash = hashOtp(otp, cfg.pepper);
    const expiresAt = new Date(currentTime.getTime() + cfg.expiryMs);
    const expiresInMinutes = Math.max(1, Math.round(cfg.expiryMs / 60000));

    await otpModel.findOneAndUpdate(
      { email },
      {
        $set: {
          otpHash,
          expiresAt,
          attempts: 0,
          lastSentAt: currentTime,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    try {
      await mailer.sendOtpEmail({
        to: email,
        otp,
        expiresInMinutes,
      });
    } catch (error) {
      // Do not keep an undelivered OTP around or let it trigger the cooldown.
      try {
        await otpModel.deleteOne({ email });
      } catch {
        // Cleanup failure must not hide the delivery error.
      }
      throw new ApiError(
        502,
        "Unable to send the OTP email. Please try again later."
      );
    }

    return {
      expiresInMinutes,
      resendCooldownSeconds: Math.ceil(cfg.cooldownMs / 1000),
    };
  }

  async function verifyOtp(email, otp) {
    const cfg = resolveConfig();
    const invalidMessage =
      "OTP is invalid or has expired. Please request a new one.";

    const user = await userModel.findOne({ email });
    if (!user) {
      throw new ApiError(404, "No account found with this email");
    }

    const record = await otpModel.findOne({ email });
    if (!record) {
      throw new ApiError(400, invalidMessage);
    }

    const currentTime = now();
    if (new Date(record.expiresAt).getTime() <= currentTime.getTime()) {
      await otpModel.deleteOne({ _id: record._id });
      throw new ApiError(400, invalidMessage);
    }

    if (record.attempts >= cfg.maxAttempts) {
      await otpModel.deleteOne({ _id: record._id });
      throw new ApiError(
        429,
        "Too many incorrect attempts. Please request a new OTP."
      );
    }

    const submittedHash = hashOtp(otp, cfg.pepper);
    if (!hashesMatch(submittedHash, record.otpHash)) {
      const attempts = (record.attempts || 0) + 1;

      if (attempts >= cfg.maxAttempts) {
        await otpModel.deleteOne({ _id: record._id });
        throw new ApiError(
          429,
          "Too many incorrect attempts. Please request a new OTP."
        );
      }

      await otpModel.updateOne({ _id: record._id }, { $inc: { attempts: 1 } });
      const remainingAttempts = cfg.maxAttempts - attempts;
      throw new ApiError(
        401,
        `Incorrect OTP. ${remainingAttempts} attempt${remainingAttempts === 1 ? "" : "s"} left.`
      );
    }

    // OTP is single-use: consume it before issuing the session.
    await otpModel.deleteOne({ _id: record._id });

    return sessions.issueSession(user);
  }

  return {
    checkEmailExists,
    sendOtp,
    verifyOtp,
  };
}

export const authService = createAuthService();
export { generateOtp, getOtpConfig, hashOtp, hashesMatch };
