// Settings per environment. Live payment keys only in production; test keys everywhere else.
export function loadConfig(env) {
  const appEnv = env.APP_ENV ?? "development";
  const key = env.GATEWAY_SECRET_KEY ?? "";
  const problems = [];
  if (!["development", "staging", "production"].includes(appEnv)) problems.push(`APP_ENV must be development, staging or production, not "${appEnv}"`);
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) problems.push("JWT_SECRET must be at least 32 characters");
  if (!key) problems.push("GATEWAY_SECRET_KEY is missing");
  if (!env.GATEWAY_WEBHOOK_SECRET) problems.push("GATEWAY_WEBHOOK_SECRET is missing");
  if (appEnv === "production" && key && !key.startsWith("sk_live_")) problems.push("production must use a live gateway key (sk_live_...)");
  if (appEnv !== "production" && key.startsWith("sk_live_")) problems.push(`${appEnv} must never use a live gateway key: real money would move`);
  return {
    problems,
    appEnv,
    port: Number(env.PORT ?? 3000),
    dbPath: env.DB_PATH ?? "booking.db",
    jwtSecret: env.JWT_SECRET,
    gatewayUrl: env.GATEWAY_URL ?? "http://127.0.0.1:4010",
    gatewaySecretKey: key,
    webhookSecret: env.GATEWAY_WEBHOOK_SECRET,
    publicUrl: env.PUBLIC_URL,
  };
}
