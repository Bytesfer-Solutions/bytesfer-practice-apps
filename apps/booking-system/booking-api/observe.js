// Structured logs and request metrics: one JSON line and one histogram sample per request.
import crypto from "node:crypto";
import pino from "pino";
import client from "prom-client";

// JSON lines with an ISO time. Secrets are redacted even if someone logs them by mistake.
export function createLogger(destination) {
  return pino({
    base: undefined,
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: ["password", "*.password", "token", "*.token", "authorization", "*.authorization"],
  }, destination);
}

export function createMetrics() {
  const registry = new client.Registry();
  const duration = new client.Histogram({
    name: "http_request_duration_seconds",
    help: "Time to answer a request, by method, route and status",
    labelNames: ["method", "route", "status_code"],
    buckets: [0.005, 0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
    registers: [registry],
  });
  return { registry, duration };
}

const GOOD_ID = /^[A-Za-z0-9-]{8,64}$/;

export function observe({ log, metrics, monitor }) {
  return (req, res, next) => {
    // Reuse the caller's request id if it looks safe, so one id follows a request across services.
    const incoming = req.get("X-Request-Id");
    req.id = incoming && GOOD_ID.test(incoming) ? incoming : crypto.randomUUID();
    res.set("X-Request-Id", req.id);
    req.log = log.child({ req_id: req.id });
    const start = process.hrtime.bigint();
    res.on("finish", () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      // The route pattern, never the real path: "/bookings/:id", not "/bookings/7" (one series per route, not per id).
      const route = req.route ? `${req.baseUrl}${req.route.path}` : "unmatched";
      metrics.duration.observe({ method: req.method, route, status_code: res.statusCode }, ms / 1000);
      monitor?.record({ status: res.statusCode, ms });
      const level = res.statusCode >= 500 ? "error" : "info";
      req.log[level]({ method: req.method, route, status: res.statusCode, ms: Math.round(ms * 10) / 10, user_id: req.user?.id }, "request");
    });
    next();
  };
}

// GET /metrics for Prometheus; only with the right token, because route names and counts are not for the public.
export function metricsRoute(metrics, token) {
  const expected = Buffer.from(`Bearer ${token}`);
  return async (req, res) => {
    const given = Buffer.from(req.get("Authorization") ?? "");
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
      return res.status(404).json({ error: { code: "not_found", message: "No route GET /metrics" } });
    }
    res.set("Content-Type", metrics.registry.contentType).send(await metrics.registry.metrics());
  };
}
