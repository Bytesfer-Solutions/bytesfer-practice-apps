// Start the API: settings come from the environment, checked by loadConfig (see .env.example).
import { createMonitor } from "./alerts.js";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDb } from "./db.js";
import { createGatewayClient } from "./gateway-client.js";
import { createLogger } from "./observe.js";
import pkg from "./package.json" with { type: "json" };

const log = createLogger();
const config = loadConfig(process.env);
if (config.problems.length) {
  log.fatal({ env: config.appEnv, problems: config.problems }, "not starting");
  process.exit(1);
}
const db = openDb(config.dbPath);
const gateway = createGatewayClient({ url: config.gatewayUrl, secretKey: config.gatewaySecretKey });
const publicUrl = config.publicUrl ?? `http://127.0.0.1:${config.port}`; // where the gateway sends webhooks

// In production, notify() would also post to the team's chat or paging tool.
const monitor = createMonitor({ notify: (alert) => log.error(alert, "ALERT") });
setInterval(() => monitor.check(), Number(process.env.ALERT_CHECK_SECONDS ?? 30) * 1000).unref();

createApp(db, { jwtSecret: config.jwtSecret, gateway, publicUrl, webhookSecret: config.webhookSecret,
  catalogueCacheSeconds: Number(process.env.CATALOGUE_CACHE_SECONDS ?? 5), log, monitor, metricsToken: process.env.METRICS_TOKEN,
  internalToken: process.env.INTERNAL_TOKEN })
  .listen(config.port, () => log.info({ version: pkg.version, env: config.appEnv, port: config.port }, "booking API started"));
