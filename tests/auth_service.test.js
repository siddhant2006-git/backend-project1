import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../src/utils/ApiError.js";
import {
  createAuthService,
  generateOtp,
  hashOtp,
} from "../src/services/auth_service.js";

const BASE_TIME = new Date("2026-12-29T10:00:00.000Z");
const MINUTE = 60 * 1000;

function createFakeUserModel(users) {
  return {
    async exists(filter) {
      const user = users.find((candidate) => candidate.email === filter.email);
      return user ? { _id: user._id } : null;
    },
    async findOne(filter) {
      return (
        users.find((candidate) => candidate.email === filter.email) || null
      );
    },
  };
}

function matchesFilter(doc, filter) {
  return Object.entries(filter).every(([key, value]) => doc[key] === value);
}

function createFakeOtpModel() {
  const docs = new Map();
  let nextId = 1;
  const find = (filter) =>
    [...docs.values()].find((doc) => matchesFilter(doc, filter));
  const clone = (doc) => (doc ? { ...doc } : null);

  return {
    docs,
    async findOne(filter) {
      return clone(find(filter));
    },
    async findOneAndUpdate(filter, update, options = {}) {
      let doc = find(filter);
      if (!doc) {
        if (!options.upsert) return null;
        doc = { _id: `otp-${nextId++}`, ...filter };
        docs.set(doc._id, doc);
      }
      Object.assign(doc, update.$set || {});
      return clone(doc);
    },
    async updateOne(filter, update) {
      const doc = find(filter);
      if (!doc) return { modifiedCount: 0 };
      for (const [field, amount] of Object.entries(update.$inc || {})) {
        doc[field] = (doc[field] || 0) + amount;
      }
      return { modifiedCount: 1 };
    },
    async deleteOne(filter) {
      const doc = find(filter);
      if (!doc) return { deletedCount: 0 };
      docs.delete(doc._id);
      return { deletedCount: 1 };
    },
  };
}

function createHarness(options = {}) {
  const users = options.users || [
    { _id: "user-1", email: "user@example.com" },
    { _id: "user-2", email: "other@example.com" },
  ];
  const otp = options.otp || "482913";
  const currentTime = { value: new Date(BASE_TIME) };
  const state = { failEmail: false };
  const otpModel = createFakeOtpModel();
  const sentEmails = [];
  const issuedSessions = [];

  const mailer = {
    async sendOtpEmail(message) {
      if (state.failEmail) {
        throw new Error("SMTP connection refused");
      }
      sentEmails.push(message);
    },
  };
  const sessions = {
    async issueSession(user) {
      issuedSessions.push(user);
      return {
        user: { _id: user._id, email: user.email },
        accesstoken: "access-token",
        refreshToken: "refresh-token",
      };
    },
  };
  const config = {
    expiryMs: 10 * MINUTE,
    cooldownMs: MINUTE,
    maxAttempts: 3,
    pepper: "test-pepper",
  };

  const service = createAuthService({
    userModel: createFakeUserModel(users),
    otpModel,
    mailer,
    sessions,
    config,
    generateOtp: () => otp,
    now: () => new Date(currentTime.value),
  });

  return {
    service,
    otpModel,
    sentEmails,
    issuedSessions,
    currentTime,
    state,
    users,
  };
}

async function expectApiError(action, statusCode, messagePattern) {
  await assert.rejects(action, (error) => {
    assert.ok(error instanceof ApiError, `Expected ApiError, got ${error}`);
    assert.equal(error.statusCode, statusCode);
    if (messagePattern) {
      assert.match(error.message, messagePattern);
    }
    return true;
  });
}

describe("authService.checkEmailExists", () => {
  it("returns true for a registered email and false otherwise", async () => {
    const { service } = createHarness();

    assert.equal(await service.checkEmailExists("user@example.com"), true);
    assert.equal(await service.checkEmailExists("missing@example.com"), false);
  });
});

describe("authService.sendOtp", () => {
  it("rejects emails that are not registered", async () => {
    const { service, otpModel, sentEmails } = createHarness();

    await expectApiError(
      () => service.sendOtp("missing@example.com"),
      404,
      /No account found/
    );

    assert.equal(otpModel.docs.size, 0);
    assert.equal(sentEmails.length, 0);
  });

  it("stores a hashed, expiring OTP and emails the plain OTP", async () => {
    const { service, otpModel, sentEmails, currentTime } = createHarness();

    const result = await service.sendOtp("user@example.com");

    assert.deepEqual(result, {
      expiresInMinutes: 10,
      resendCooldownSeconds: 60,
    });

    assert.equal(sentEmails.length, 1);
    assert.deepEqual(sentEmails[0], {
      to: "user@example.com",
      otp: "482913",
      expiresInMinutes: 10,
    });

    assert.equal(otpModel.docs.size, 1);
    const record = [...otpModel.docs.values()][0];
    assert.equal(record.email, "user@example.com");
    assert.equal(record.otpHash, hashOtp("482913", "test-pepper"));
    assert.notEqual(record.otpHash, "482913");
    assert.equal(Object.values(record).includes("482913"), false);
    assert.equal(record.attempts, 0);
    assert.equal(
      record.expiresAt.getTime(),
      currentTime.value.getTime() + 10 * MINUTE
    );
    assert.equal(record.lastSentAt.getTime(), currentTime.value.getTime());
  });

  it("enforces the resend cooldown per email", async () => {
    const { service, otpModel, sentEmails, currentTime } = createHarness();

    await service.sendOtp("user@example.com");
    const firstHash = [...otpModel.docs.values()][0].otpHash;

    currentTime.value = new Date(BASE_TIME.getTime() + 30 * 1000);
    await expectApiError(
      () => service.sendOtp("user@example.com"),
      429,
      /Please wait 30 seconds/
    );

    assert.equal(sentEmails.length, 1);
    assert.equal([...otpModel.docs.values()][0].otpHash, firstHash);

    currentTime.value = new Date(BASE_TIME.getTime() + MINUTE);
    await service.sendOtp("user@example.com");

    assert.equal(sentEmails.length, 2);
    const record = [...otpModel.docs.values()][0];
    assert.equal(
      record.expiresAt.getTime(),
      currentTime.value.getTime() + 10 * MINUTE
    );
    assert.equal(record.lastSentAt.getTime(), currentTime.value.getTime());
  });

  it("replaces the previous OTP and resets attempts after the cooldown", async () => {
    const { service, otpModel, currentTime } = createHarness({
      otp: "111111",
    });

    await service.sendOtp("user@example.com");
    await expectApiError(
      () => service.verifyOtp("user@example.com", "000000"),
      401
    );
    assert.equal([...otpModel.docs.values()][0].attempts, 1);

    currentTime.value = new Date(BASE_TIME.getTime() + MINUTE);
    await service.sendOtp("user@example.com");

    const record = [...otpModel.docs.values()][0];
    assert.equal(record.attempts, 0);
    assert.equal(record.otpHash, hashOtp("111111", "test-pepper"));
    assert.equal(otpModel.docs.size, 1);
  });

  it("removes the stored OTP when email delivery fails, and allows an immediate retry", async () => {
    const { service, otpModel, sentEmails, state } = createHarness();
    state.failEmail = true;

    await expectApiError(
      () => service.sendOtp("user@example.com"),
      502,
      /Unable to send the OTP email/
    );

    assert.equal(otpModel.docs.size, 0);
    assert.equal(sentEmails.length, 0);

    state.failEmail = false;
    await service.sendOtp("user@example.com");

    assert.equal(otpModel.docs.size, 1);
    assert.equal(sentEmails.length, 1);
  });
});

describe("authService.verifyOtp", () => {
  it("signs the user in with the correct OTP and consumes it", async () => {
    const { service, otpModel, issuedSessions } = createHarness();
    await service.sendOtp("user@example.com");

    const result = await service.verifyOtp("user@example.com", "482913");

    assert.deepEqual(result, {
      user: { _id: "user-1", email: "user@example.com" },
      accesstoken: "access-token",
      refreshToken: "refresh-token",
    });
    assert.equal(issuedSessions.length, 1);
    assert.equal(issuedSessions[0].email, "user@example.com");
    assert.equal(otpModel.docs.size, 0);

    await expectApiError(
      () => service.verifyOtp("user@example.com", "482913"),
      400,
      /invalid or has expired/
    );
    assert.equal(issuedSessions.length, 1);
  });

  it("rejects an incorrect OTP, counts the attempt, and still accepts the correct OTP afterwards", async () => {
    const { service, otpModel } = createHarness();
    await service.sendOtp("user@example.com");

    await expectApiError(
      () => service.verifyOtp("user@example.com", "000000"),
      401,
      /Incorrect OTP\. 2 attempts left\./
    );
    assert.equal([...otpModel.docs.values()][0].attempts, 1);

    const result = await service.verifyOtp("user@example.com", "482913");
    assert.equal(result.user._id, "user-1");
    assert.equal(otpModel.docs.size, 0);
  });

  it("invalidates the OTP after the maximum number of incorrect attempts", async () => {
    const { service, otpModel, issuedSessions } = createHarness();
    await service.sendOtp("user@example.com");

    await expectApiError(
      () => service.verifyOtp("user@example.com", "000000"),
      401,
      /2 attempts left/
    );
    await expectApiError(
      () => service.verifyOtp("user@example.com", "000000"),
      401,
      /1 attempt left/
    );
    await expectApiError(
      () => service.verifyOtp("user@example.com", "000000"),
      429,
      /Too many incorrect attempts/
    );

    assert.equal(otpModel.docs.size, 0);

    await expectApiError(
      () => service.verifyOtp("user@example.com", "482913"),
      400,
      /invalid or has expired/
    );
    assert.equal(issuedSessions.length, 0);
  });

  it("rejects an expired OTP and deletes it", async () => {
    const { service, otpModel, currentTime, issuedSessions } = createHarness();
    await service.sendOtp("user@example.com");

    currentTime.value = new Date(BASE_TIME.getTime() + 10 * MINUTE);

    await expectApiError(
      () => service.verifyOtp("user@example.com", "482913"),
      400,
      /invalid or has expired/
    );
    assert.equal(otpModel.docs.size, 0);
    assert.equal(issuedSessions.length, 0);
  });

  it("rejects verification for an email without an OTP record", async () => {
    const { service, issuedSessions } = createHarness();

    await expectApiError(
      () => service.verifyOtp("other@example.com", "482913"),
      400,
      /invalid or has expired/
    );
    assert.equal(issuedSessions.length, 0);
  });

  it("does not allow an OTP issued for one email to verify another email", async () => {
    const { service, otpModel, issuedSessions } = createHarness();
    await service.sendOtp("user@example.com");

    await expectApiError(
      () => service.verifyOtp("other@example.com", "482913"),
      400,
      /invalid or has expired/
    );
    assert.equal(issuedSessions.length, 0);
    assert.equal(otpModel.docs.size, 1);

    const result = await service.verifyOtp("user@example.com", "482913");
    assert.equal(result.user.email, "user@example.com");
  });

  it("rejects verification when the account no longer exists", async () => {
    const { service, otpModel } = createHarness({ users: [] });

    await expectApiError(
      () => service.verifyOtp("user@example.com", "482913"),
      404,
      /No account found/
    );
    assert.equal(otpModel.docs.size, 0);
  });

  it("issues no session when reading the OTP store fails before verification", async () => {
    const currentTime = new Date(BASE_TIME);
    const issuedSessions = [];
    const service = createAuthService({
      userModel: createFakeUserModel([
        { _id: "user-1", email: "user@example.com" },
      ]),
      otpModel: {
        async findOne() {
          throw new Error("database unavailable");
        },
      },
      mailer: { async sendOtpEmail() {} },
      sessions: {
        async issueSession(user) {
          issuedSessions.push(user);
          return {};
        },
      },
      config: {
        expiryMs: 10 * MINUTE,
        cooldownMs: MINUTE,
        maxAttempts: 3,
        pepper: "test-pepper",
      },
      now: () => currentTime,
    });

    await assert.rejects(
      () => service.verifyOtp("user@example.com", "482913"),
      /database unavailable/
    );
    assert.equal(issuedSessions.length, 0);
  });
});

describe("OTP helpers", () => {
  it("generates 6-digit OTP strings", () => {
    for (let index = 0; index < 100; index += 1) {
      assert.match(generateOtp(), /^\d{6}$/);
    }
  });

  it("hashes the OTP with the pepper, deterministically", () => {
    const first = hashOtp("012345", "pepper-a");
    const second = hashOtp("012345", "pepper-a");
    const differentPepper = hashOtp("012345", "pepper-b");

    assert.equal(first, second);
    assert.notEqual(first, differentPepper);
    assert.match(first, /^[a-f0-9]{64}$/);
  });
});
