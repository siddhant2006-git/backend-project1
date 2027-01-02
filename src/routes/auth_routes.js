import { Router } from "express";
import { createAuthController } from "../controller/auth_controller.js";
import { authService as defaultAuthService } from "../services/auth_service.js";
import { createRateLimiter } from "../../middlewares/rate_limit_middleware.js";
import {
  validateEmail,
  validateVerifyOtp,
} from "../../middlewares/validation_middleware.js";

const DEFAULT_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

function readEnvNumber(name, fallback) {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getRateLimitWindowMs() {
  return readEnvNumber(
    "AUTH_RATE_LIMIT_WINDOW_MS",
    DEFAULT_RATE_LIMIT_WINDOW_MS
  );
}

/**
 * Auth router with the OTP flow:
 *   validate input -> rate limit -> controller -> auth service -> MongoDB / email service
 * Rate limit window and max values are read lazily so dotenv values apply.
 */
export function createAuthRouter({
  authService = defaultAuthService,
  limiters = {},
} = {}) {
  const router = Router();
  const controller = createAuthController(authService);

  const checkEmailLimiter =
    limiters.checkEmail ||
    createRateLimiter({
      windowMs: getRateLimitWindowMs,
      max: () => readEnvNumber("CHECK_EMAIL_RATE_LIMIT_MAX", 30),
      keyGenerator: (req) => `check-email:${req.ip}`,
      message: "Too many email checks. Please try again later.",
    });

  const sendOtpLimiter =
    limiters.sendOtp ||
    createRateLimiter({
      windowMs: getRateLimitWindowMs,
      max: () => readEnvNumber("SEND_OTP_RATE_LIMIT_MAX", 5),
      keyGenerator: (req) => `send-otp:${req.ip}:${req.body?.email || ""}`,
      message: "Too many OTP requests. Please try again later.",
    });

  const verifyOtpLimiter =
    limiters.verifyOtp ||
    createRateLimiter({
      windowMs: getRateLimitWindowMs,
      max: () => readEnvNumber("VERIFY_OTP_RATE_LIMIT_MAX", 10),
      keyGenerator: (req) => `verify-otp:${req.ip}:${req.body?.email || ""}`,
      message: "Too many OTP verification attempts. Please try again later.",
    });

  router.post(
    "/check-email",
    validateEmail,
    checkEmailLimiter,
    controller.checkEmail
  );
  router.post("/send-otp", validateEmail, sendOtpLimiter, controller.sendOtp);
  router.post(
    "/verify-otp",
    validateVerifyOtp,
    verifyOtpLimiter,
    controller.verifyOtp
  );

  return router;
}
