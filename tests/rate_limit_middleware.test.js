import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../src/utils/ApiError.js";
import { createRateLimiter } from "../middlewares/rate_limit_middleware.js";

function runLimiter(limiter, req) {
  const headers = {};
  const res = {
    setHeader(name, value) {
      headers[name] = value;
    },
  };
  const result = { nextCalled: false, error: undefined };

  limiter(req, res, (error) => {
    result.nextCalled = true;
    result.error = error;
  });

  return { headers, result };
}

describe("createRateLimiter", () => {
  it("allows requests up to max and blocks the next one with 429", () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      max: 2,
      now: () => 1_000,
    });

    const first = runLimiter(limiter, { ip: "127.0.0.1" });
    const second = runLimiter(limiter, { ip: "127.0.0.1" });
    const third = runLimiter(limiter, { ip: "127.0.0.1" });

    assert.equal(first.result.error, undefined);
    assert.equal(first.headers["RateLimit-Limit"], "2");
    assert.equal(first.headers["RateLimit-Remaining"], "1");

    assert.equal(second.result.error, undefined);
    assert.equal(second.headers["RateLimit-Remaining"], "0");

    assert.ok(third.result.error instanceof ApiError);
    assert.equal(third.result.error.statusCode, 429);
    assert.equal(third.headers["Retry-After"], "60");
    assert.match(third.result.error.message, /Too many requests/);
  });

  it("starts a fresh window after windowMs has passed", () => {
    let currentTime = 0;
    const limiter = createRateLimiter({
      windowMs: 60_000,
      max: 1,
      now: () => currentTime,
    });
    const req = { ip: "127.0.0.1" };

    assert.equal(runLimiter(limiter, req).result.error, undefined);
    assert.equal(runLimiter(limiter, req).result.error.statusCode, 429);

    currentTime = 30_000;
    const stillBlocked = runLimiter(limiter, req);
    assert.equal(stillBlocked.result.error.statusCode, 429);
    assert.equal(stillBlocked.headers["Retry-After"], "30");

    currentTime = 60_000;
    assert.equal(runLimiter(limiter, req).result.error, undefined);
  });

  it("keeps separate counters for different keys", () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      max: 1,
      keyGenerator: (req) => req.body.email,
      now: () => 1_000,
    });

    const aFirst = runLimiter(limiter, { body: { email: "a@example.com" } });
    const aSecond = runLimiter(limiter, { body: { email: "a@example.com" } });
    const bFirst = runLimiter(limiter, { body: { email: "b@example.com" } });

    assert.equal(aFirst.result.error, undefined);
    assert.equal(aSecond.result.error.statusCode, 429);
    assert.equal(bFirst.result.error, undefined);
  });

  it("supports function options for windowMs and max", () => {
    const limiter = createRateLimiter({
      windowMs: () => 10_000,
      max: () => 1,
      now: () => 1_000,
    });
    const req = { ip: "127.0.0.1" };

    assert.equal(runLimiter(limiter, req).result.error, undefined);
    assert.equal(runLimiter(limiter, req).result.error.statusCode, 429);
  });

  it("uses a custom message or message function", () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      max: 1,
      now: () => 1_000,
      message: (retryAfterSeconds) => `Slow down for ${retryAfterSeconds}s`,
    });
    const req = { ip: "127.0.0.1" };

    runLimiter(limiter, req);
    const blocked = runLimiter(limiter, req);

    assert.equal(blocked.result.error.message, "Slow down for 60s");
  });

  it("clears all counters on reset()", () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      max: 1,
      now: () => 1_000,
    });
    const req = { ip: "127.0.0.1" };

    runLimiter(limiter, req);
    assert.equal(runLimiter(limiter, req).result.error.statusCode, 429);

    limiter.reset();
    assert.equal(runLimiter(limiter, req).result.error, undefined);
  });
});
