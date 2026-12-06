// Alerts over the last few minutes of requests: too many server errors, or answers too slow.
// It tells someone once when a problem starts ("firing") and once when it ends ("resolved").
export function createMonitor({
  notify, now = () => new Date(), windowSeconds = 300, minRequests = 20,
  maxErrorRate = 0.05, maxP95Ms = 500, maxRecords = 50_000,
}) {
  const recent = [];
  const firing = new Set();

  function forgetOld() {
    const cutoff = now().getTime() - windowSeconds * 1000;
    while (recent.length && recent[0].t < cutoff) recent.shift();
  }

  return {
    record({ status, ms }) {
      recent.push({ t: now().getTime(), error: status >= 500, ms });
      if (recent.length > maxRecords) recent.shift(); // memory stays bounded under heavy traffic
    },
    check() {
      forgetOld();
      const n = recent.length;
      const errorRate = n ? recent.filter((r) => r.error).length / n : 0;
      const sorted = recent.map((r) => r.ms).sort((a, b) => a - b);
      const p95 = n ? sorted[Math.ceil(n * 0.95) - 1] : 0;
      const rules = [
        ["high_error_rate", Math.round(errorRate * 1000) / 1000, maxErrorRate],
        ["slow_responses", Math.round(p95), maxP95Ms],
      ];
      for (const [alert, value, limit] of rules) {
        // Too few requests prove nothing: 1 error out of 2 is not an outage.
        const bad = n >= minRequests && value > limit;
        if (bad && !firing.has(alert)) {
          firing.add(alert);
          notify({ alert, state: "firing", value, limit, requests: n });
        } else if (!bad && firing.has(alert)) {
          firing.delete(alert);
          notify({ alert, state: "resolved", value, limit, requests: n });
        }
      }
      return { requests: n, errorRate, p95 };
    },
  };
}
