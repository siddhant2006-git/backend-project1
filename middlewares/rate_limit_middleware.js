import { ApiError } from "../src/utils/ApiError.js";

function resolveOption(option, req) {
  return typeof option === "function" ? option(req) : option;
}

function defaultKeyGenerator(req) {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

/**
 * In-memory fixed-window rate limiter.
 * Limits are per process; use a shared store (for example Redis) when running
 * more than one server instance in production.
 */
export function createRateLimiter({
  windowMs,
  max,
  keyGenerator = defaultKeyGenerator,
  message,
  now = () => Date.now(),
}) {
  const hits = new Map();
  let lastSweep = now();

  function sweep(currentTime) {
    for (const [key, entry] of hits) {
      if (entry.resetAt <= currentTime) {
        hits.delete(key);
      }
    }
    lastSweep = currentTime;
  }

  function limiter(req, res, next) {
    const currentTime = now();
    const resolvedWindowMs = resolveOption(windowMs, req);
    const resolvedMax = resolveOption(max, req);

    if (currentTime - lastSweep >= resolvedWindowMs) {
      sweep(currentTime);
    }

    const key = keyGenerator(req);
    let entry = hits.get(key);

    if (!entry || entry.resetAt <= currentTime) {
      entry = { count: 0, resetAt: currentTime + resolvedWindowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    const remaining = Math.max(0, resolvedMax - entry.count);
    const resetSeconds = Math.max(
      1,
      Math.ceil((entry.resetAt - currentTime) / 1000)
    );

    res.setHeader("RateLimit-Limit", String(resolvedMax));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(resetSeconds));

    if (entry.count > resolvedMax) {
      res.setHeader("Retry-After", String(resetSeconds));
      const errorMessage =
        typeof message === "function"
          ? message(resetSeconds)
          : message ||
            `Too many requests. Please try again in ${resetSeconds} seconds.`;

      return next(new ApiError(429, errorMessage));
    }

    return next();
  }

  limiter.reset = () => {
    hits.clear();
    lastSweep = now();
  };

  return limiter;
}
