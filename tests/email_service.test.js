import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createEmailService } from "../src/services/email_service.js";

function createLogger() {
  const entries = { warn: [], error: [], log: [] };
  return {
    entries,
    logger: {
      warn: (message) => entries.warn.push(message),
      error: (message) => entries.error.push(message),
      log: (message) => entries.log.push(message),
    },
  };
}

function createTransportRecorder({ failWith = null } = {}) {
  const calls = { configs: [], mails: [] };
  const createTransport = (config) => {
    calls.configs.push(config);
    return {
      async sendMail(mail) {
        if (failWith) throw failWith;
        calls.mails.push(mail);
        return { messageId: "test-message-id" };
      },
    };
  };
  return { calls, createTransport };
}

describe("createEmailService", () => {
  it("sends the OTP email through SMTP when SMTP_HOST is configured", async () => {
    const { calls, createTransport } = createTransportRecorder();
    const { logger, entries } = createLogger();
    const env = {
      NODE_ENV: "production",
      SMTP_HOST: "smtp.example.com",
      SMTP_PORT: "465",
      SMTP_USER: "mailer@example.com",
      SMTP_PASS: "smtp-password",
      EMAIL_FROM: "PlayDeck <no-reply@example.com>",
    };

    const service = createEmailService({ env, createTransport, logger });
    const result = await service.sendOtpEmail({
      to: "user@example.com",
      otp: "482913",
      expiresInMinutes: 10,
    });

    assert.deepEqual(result, { messageId: "test-message-id" });
    assert.equal(calls.configs.length, 1);
    assert.deepEqual(calls.configs[0], {
      host: "smtp.example.com",
      port: 465,
      secure: true,
      auth: { user: "mailer@example.com", pass: "smtp-password" },
    });

    assert.equal(calls.mails.length, 1);
    const mail = calls.mails[0];
    assert.equal(mail.from, "PlayDeck <no-reply@example.com>");
    assert.equal(mail.to, "user@example.com");
    assert.match(mail.subject, /verification code/i);
    assert.match(mail.text, /482913/);
    assert.match(mail.html, /482913/);
    assert.match(mail.text, /10 minutes/);

    // OTP must never be written to logs when SMTP is configured.
    assert.equal(entries.warn.length, 0);
    assert.equal(entries.error.length, 0);
    assert.equal(entries.log.length, 0);
  });

  it("uses port 587 / secure false by default and omits auth without SMTP_USER", async () => {
    const { calls, createTransport } = createTransportRecorder();
    const { logger } = createLogger();
    const env = {
      NODE_ENV: "production",
      SMTP_HOST: "smtp.example.com",
      SMTP_FROM: "no-reply@example.com",
    };

    const service = createEmailService({ env, createTransport, logger });
    await service.sendOtpEmail({
      to: "user@example.com",
      otp: "123456",
      expiresInMinutes: 5,
    });

    assert.deepEqual(calls.configs[0], {
      host: "smtp.example.com",
      port: 587,
      secure: false,
    });
    assert.equal(calls.mails[0].from, "no-reply@example.com");
  });

  it("falls back to a JSON transport that logs the OTP outside production", async () => {
    const { calls, createTransport } = createTransportRecorder();
    const { logger, entries } = createLogger();
    const env = { NODE_ENV: "development" };

    const service = createEmailService({ env, createTransport, logger });
    const result = await service.sendOtpEmail({
      to: "user@example.com",
      otp: "654321",
      expiresInMinutes: 10,
    });

    assert.deepEqual(result, { messageId: "test-message-id" });
    assert.deepEqual(calls.configs[0], { jsonTransport: true });
    assert.equal(calls.mails.length, 1);
    assert.equal(entries.warn.length, 1);
    assert.match(entries.warn[0], /654321/);
    assert.match(entries.warn[0], /user@example\.com/);
  });

  it("refuses to send in production when SMTP_HOST is missing", async () => {
    const { calls, createTransport } = createTransportRecorder();
    const { logger, entries } = createLogger();
    const env = { NODE_ENV: "production" };

    const service = createEmailService({ env, createTransport, logger });

    await assert.rejects(
      () =>
        service.sendOtpEmail({
          to: "user@example.com",
          otp: "654321",
          expiresInMinutes: 10,
        }),
      /SMTP_HOST is not configured/
    );

    assert.equal(calls.configs.length, 0);
    assert.equal(calls.mails.length, 0);
    assert.equal(entries.warn.length, 0);
  });

  it("logs and rethrows transport failures without leaking the OTP", async () => {
    const { createTransport } = createTransportRecorder({
      failWith: new Error("SMTP connection refused"),
    });
    const { logger, entries } = createLogger();
    const env = {
      NODE_ENV: "production",
      SMTP_HOST: "smtp.example.com",
      SMTP_USER: "mailer@example.com",
      SMTP_PASS: "smtp-password",
    };

    const service = createEmailService({ env, createTransport, logger });

    await assert.rejects(
      () =>
        service.sendOtpEmail({
          to: "user@example.com",
          otp: "654321",
          expiresInMinutes: 10,
        }),
      /SMTP connection refused/
    );

    assert.equal(entries.error.length, 1);
    assert.match(entries.error[0], /user@example\.com/);
    assert.match(entries.error[0], /SMTP connection refused/);
    assert.doesNotMatch(entries.error[0], /654321/);
  });

  it("reads env lazily so values loaded by dotenv after import are used", async () => {
    const { calls, createTransport } = createTransportRecorder();
    const { logger } = createLogger();
    const env = { NODE_ENV: "development" };
    const service = createEmailService({ env, createTransport, logger });

    await service.sendOtpEmail({
      to: "user@example.com",
      otp: "111111",
      expiresInMinutes: 10,
    });
    assert.deepEqual(calls.configs[0], { jsonTransport: true });

    env.NODE_ENV = "production";
    env.SMTP_HOST = "smtp.example.com";
    env.EMAIL_FROM = "no-reply@example.com";

    await service.sendOtpEmail({
      to: "user@example.com",
      otp: "222222",
      expiresInMinutes: 10,
    });

    assert.equal(calls.configs[1].host, "smtp.example.com");
    assert.equal(calls.mails[1].from, "no-reply@example.com");
  });
});
