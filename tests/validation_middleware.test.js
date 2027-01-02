import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../src/utils/ApiError.js";
import {
  normalizeEmail,
  validateEmail,
  validateVerifyOtp,
} from "../middlewares/validation_middleware.js";

function runMiddleware(middleware, body) {
  const req = { body };
  const res = {};
  const result = { nextCalled: false, error: undefined };

  middleware(req, res, (error) => {
    result.nextCalled = true;
    result.error = error;
  });

  return { req, result };
}

describe("normalizeEmail", () => {
  it("trims and lowercases string emails", () => {
    assert.equal(normalizeEmail("  User@Example.COM "), "user@example.com");
  });

  it("returns an empty string for non-string values", () => {
    assert.equal(normalizeEmail(undefined), "");
    assert.equal(normalizeEmail(null), "");
    assert.equal(normalizeEmail(123), "");
  });
});

describe("validateEmail middleware", () => {
  it("normalizes a valid email and calls next()", () => {
    const { req, result } = runMiddleware(validateEmail, {
      email: "  User@Example.COM ",
    });

    assert.equal(result.nextCalled, true);
    assert.equal(result.error, undefined);
    assert.deepEqual(req.body, { email: "user@example.com" });
  });

  it("handles a missing request body", () => {
    const { result } = runMiddleware(validateEmail, undefined);

    assert.equal(result.nextCalled, true);
    assert.ok(result.error instanceof ApiError);
    assert.equal(result.error.statusCode, 400);
  });

  it("rejects missing, non-string, and malformed emails", () => {
    const invalidBodies = [
      {},
      { email: "" },
      { email: "   " },
      { email: 123 },
      { email: "not-an-email" },
      { email: "user@example" },
      { email: "user@example.c" },
      { email: "user name@example.com" },
      { email: "user@exam ple.com" },
      { email: `${"a".repeat(250)}@example.com` },
    ];

    for (const body of invalidBodies) {
      const { result } = runMiddleware(validateEmail, body);

      assert.equal(result.nextCalled, true);
      assert.ok(
        result.error instanceof ApiError,
        `Expected ApiError for ${JSON.stringify(body)}`
      );
      assert.equal(result.error.statusCode, 400);
      assert.equal(result.error.message, "A valid email is required");
    }
  });
});

describe("validateVerifyOtp middleware", () => {
  it("normalizes email and trims a valid 6-digit OTP string", () => {
    const { req, result } = runMiddleware(validateVerifyOtp, {
      email: " User@Example.com ",
      otp: " 012345 ",
    });

    assert.equal(result.nextCalled, true);
    assert.equal(result.error, undefined);
    assert.deepEqual(req.body, {
      email: "user@example.com",
      otp: "012345",
    });
  });

  it("accepts a numeric OTP and converts it to a string", () => {
    const { req, result } = runMiddleware(validateVerifyOtp, {
      email: "user@example.com",
      otp: 123456,
    });

    assert.equal(result.error, undefined);
    assert.equal(req.body.otp, "123456");
  });

  it("rejects invalid emails with the email error", () => {
    const { result } = runMiddleware(validateVerifyOtp, {
      email: "bad-email",
      otp: "123456",
    });

    assert.ok(result.error instanceof ApiError);
    assert.equal(result.error.statusCode, 400);
    assert.equal(result.error.message, "A valid email is required");
  });

  it("rejects missing and malformed OTP values", () => {
    const invalidOtps = [
      undefined,
      null,
      "",
      "12345",
      "1234567",
      "12a456",
      "abcdef",
      12345,
      1234567,
      {},
    ];

    for (const otp of invalidOtps) {
      const { result } = runMiddleware(validateVerifyOtp, {
        email: "user@example.com",
        otp,
      });

      assert.ok(
        result.error instanceof ApiError,
        `Expected ApiError for otp=${JSON.stringify(otp)}`
      );
      assert.equal(result.error.statusCode, 400);
      assert.equal(result.error.message, "A valid 6-digit OTP is required");
    }
  });
});
