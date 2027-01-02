import { ApiError } from "../src/utils/ApiError.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_EMAIL_LENGTH = 254;
const OTP_PATTERN = /^\d{6}$/;

export function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function getValidEmail(req) {
  const email = normalizeEmail(req.body?.email);

  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    return null;
  }

  return email;
}

export function validateEmail(req, res, next) {
  const email = getValidEmail(req);

  if (!email) {
    return next(new ApiError(400, "A valid email is required"));
  }

  req.body = { ...req.body, email };
  return next();
}

export function validateVerifyOtp(req, res, next) {
  const email = getValidEmail(req);

  if (!email) {
    return next(new ApiError(400, "A valid email is required"));
  }

  const rawOtp = req.body?.otp;
  const otp =
    typeof rawOtp === "string"
      ? rawOtp.trim()
      : typeof rawOtp === "number"
        ? String(rawOtp)
        : "";

  if (!OTP_PATTERN.test(otp)) {
    return next(new ApiError(400, "A valid 6-digit OTP is required"));
  }

  req.body = { ...req.body, email, otp };
  return next();
}
