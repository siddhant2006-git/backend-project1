import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { ApiError } from "../src/utils/ApiError.js";

async function withServer(app, run) {
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  const { port } = server.address();

  try {
    return await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

async function postJson(baseUrl, path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json();

  return {
    status: response.status,
    headers: response.headers,
    body: payload,
  };
}

function createFakeAuthService(overrides = {}) {
  const calls = {
    checkEmailExists: [],
    sendOtp: [],
    verifyOtp: [],
  };

  const service = {
    async checkEmailExists(email) {
      calls.checkEmailExists.push(email);
      return email === "user@example.com";
    },
    async sendOtp(email) {
      calls.sendOtp.push(email);
      return { expiresInMinutes: 10, resendCooldownSeconds: 60 };
    },
    async verifyOtp(email, otp) {
      calls.verifyOtp.push({ email, otp });
      return {
        user: { _id: "user-1", email, username: "tester" },
        accesstoken: "access-token",
        refreshToken: "refresh-token",
      };
    },
    ...overrides,
  };

  return { service, calls };
}

describe("POST /api/auth/check-email", () => {
  it("returns exists: true for a registered email (normalized before the service)", async () => {
    const { service, calls } = createFakeAuthService();
    const app = createApp({ authService: service });

    await withServer(app, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/auth/check-email", {
        email: "  User@Example.COM ",
      });

      assert.equal(response.status, 200);
      assert.deepEqual(response.body, {
        statusCode: 200,
        data: { email: "user@example.com", exists: true },
        message: "Email is already registered",
        success: true,
      });
      assert.deepEqual(calls.checkEmailExists, ["user@example.com"]);
    });
  });

  it("returns exists: false for an unknown email", async () => {
    const { service } = createFakeAuthService();
    const app = createApp({ authService: service });

    await withServer(app, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/auth/check-email", {
        email: "new@example.com",
      });

      assert.equal(response.status, 200);
      assert.equal(response.body.data.exists, false);
      assert.equal(response.body.message, "Email is not registered");
    });
  });

  it("rejects an invalid email before calling the service", async () => {
    const { service, calls } = createFakeAuthService();
    const app = createApp({ authService: service });

    await withServer(app, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/auth/check-email", {
        email: "not-an-email",
      });

      assert.equal(response.status, 400);
      assert.deepEqual(response.body, {
        success: false,
        message: "A valid email is required",
        errors: [],
        statusCode: 400,
      });
      assert.equal(calls.checkEmailExists.length, 0);
    });
  });
});

describe("POST /api/auth/send-otp", () => {
  it("sends the OTP through the service and returns the expiry details", async () => {
    const { service, calls } = createFakeAuthService();
    const app = createApp({ authService: service });

    await withServer(app, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/auth/send-otp", {
        email: " User@Example.com ",
      });

      assert.equal(response.status, 200);
      assert.deepEqual(response.body, {
        statusCode: 200,
        data: { expiresInMinutes: 10, resendCooldownSeconds: 60 },
        message: "OTP sent to your email",
        success: true,
      });
      assert.deepEqual(calls.sendOtp, ["user@example.com"]);
    });
  });

  it("returns the ApiError status/message when the email is not registered", async () => {
    const { service } = createFakeAuthService({
      async sendOtp() {
        throw new ApiError(404, "No account found with this email");
      },
    });
    const app = createApp({ authService: service });

    await withServer(app, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/auth/send-otp", {
        email: "missing@example.com",
      });

      assert.equal(response.status, 404);
      assert.deepEqual(response.body, {
        success: false,
        message: "No account found with this email",
        errors: [],
        statusCode: 404,
      });
    });
  });

  it("rate limits repeated OTP requests for the same IP and email", async () => {
    const { service, calls } = createFakeAuthService();
    const app = createApp({ authService: service });

    await withServer(app, async (baseUrl) => {
      for (let index = 0; index < 5; index += 1) {
        const allowed = await postJson(baseUrl, "/api/auth/send-otp", {
          email: "user@example.com",
        });
        assert.equal(allowed.status, 200);
      }

      const blocked = await postJson(baseUrl, "/api/auth/send-otp", {
        email: "user@example.com",
      });

      assert.equal(blocked.status, 429);
      assert.equal(blocked.body.success, false);
      assert.equal(blocked.body.statusCode, 429);
      assert.match(blocked.body.message, /Too many OTP requests/);
      assert.ok(Number(blocked.headers.get("Retry-After")) > 0);
      assert.equal(calls.sendOtp.length, 5);

      // A different email has its own bucket.
      const otherEmail = await postJson(baseUrl, "/api/auth/send-otp", {
        email: "other@example.com",
      });
      assert.equal(otherEmail.status, 200);
    });
  });
});

describe("POST /api/auth/verify-otp", () => {
  it("signs the user in, returns tokens, and sets httpOnly auth cookies", async () => {
    const { service, calls } = createFakeAuthService();
    const app = createApp({ authService: service });

    await withServer(app, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/auth/verify-otp", {
        email: " User@Example.com ",
        otp: " 012345 ",
      });

      assert.equal(response.status, 200);
      assert.deepEqual(response.body, {
        statusCode: 200,
        data: {
          user: {
            _id: "user-1",
            email: "user@example.com",
            username: "tester",
          },
          accesstoken: "access-token",
          refreshToken: "refresh-token",
        },
        message: "Signed in successfully",
        success: true,
      });
      assert.deepEqual(calls.verifyOtp, [
        { email: "user@example.com", otp: "012345" },
      ]);

      const setCookies = response.headers.getSetCookie();
      const accessCookie = setCookies.find((cookie) =>
        cookie.startsWith("accessToken=")
      );
      const refreshCookie = setCookies.find((cookie) =>
        cookie.startsWith("refreshToken=")
      );

      assert.ok(accessCookie, "accessToken cookie should be set");
      assert.ok(refreshCookie, "refreshToken cookie should be set");
      assert.match(accessCookie, /^accessToken=access-token;/);
      assert.match(refreshCookie, /^refreshToken=refresh-token;/);
      for (const cookie of [accessCookie, refreshCookie]) {
        assert.match(cookie, /HttpOnly/i);
        assert.match(cookie, /Path=\//i);
      }
    });
  });

  it("rejects a malformed OTP before calling the service", async () => {
    const { service, calls } = createFakeAuthService();
    const app = createApp({ authService: service });

    await withServer(app, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/auth/verify-otp", {
        email: "user@example.com",
        otp: "123",
      });

      assert.equal(response.status, 400);
      assert.equal(response.body.message, "A valid 6-digit OTP is required");
      assert.equal(calls.verifyOtp.length, 0);
      assert.equal(response.headers.getSetCookie().length, 0);
    });
  });

  it("propagates verification failures without setting cookies", async () => {
    const { service } = createFakeAuthService({
      async verifyOtp() {
        throw new ApiError(401, "Incorrect OTP. 2 attempts left.");
      },
    });
    const app = createApp({ authService: service });

    await withServer(app, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/auth/verify-otp", {
        email: "user@example.com",
        otp: "000000",
      });

      assert.equal(response.status, 401);
      assert.deepEqual(response.body, {
        success: false,
        message: "Incorrect OTP. 2 attempts left.",
        errors: [],
        statusCode: 401,
      });
      assert.equal(response.headers.getSetCookie().length, 0);
    });
  });
});
