export const QA_SITE_ENDPOINT = "https://abmdqbwkblijswsgidyc.supabase.co";
export const QA_SITE_ORIGIN = "http://127.0.0.1:4323";

const expectedKeys = new Set([
  "PUBLIC_NOVA_SITE_TEST_MODE",
  "PUBLIC_SUPABASE_URL",
  "PUBLIC_SUPABASE_ANON_KEY",
  "PUBLIC_BOOKING_WEBHOOK_URL",
  "PUBLIC_BOOKING_WEBHOOK_SECRET",
  "SITE_URL"
]);

export function parseEnvText(source) {
  const result = Object.create(null);

  for (const [index, rawLine] of source.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) throw new Error(`Invalid environment entry on line ${index + 1}.`);
    const [, name, rawValue] = match;
    if (Object.hasOwn(result, name)) throw new Error(`Duplicate environment setting: ${name}.`);

    let value = rawValue.trim();
    if (value.startsWith('"') || value.startsWith("'")) {
      const quote = value[0];
      if (value.at(-1) !== quote) throw new Error(`Unclosed value on line ${index + 1}.`);
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, "");
    }
    result[name] = value;
  }

  return result;
}

export function validateQaSiteConfig(config) {
  const unexpected = Object.keys(config).filter((key) => !expectedKeys.has(key));
  if (unexpected.length) throw new Error(`Unsupported QA setting: ${unexpected[0]}.`);

  for (const key of expectedKeys) {
    if (!Object.hasOwn(config, key)) throw new Error(`Missing QA setting: ${key}.`);
  }
  if (config.PUBLIC_NOVA_SITE_TEST_MODE !== "1") {
    throw new Error("QA site mode must be explicitly enabled.");
  }
  if (config.PUBLIC_SUPABASE_URL !== QA_SITE_ENDPOINT) {
    throw new Error("QA site must use the exact Supabase DEV endpoint.");
  }
  if (config.SITE_URL !== QA_SITE_ORIGIN) {
    throw new Error("QA site URL must be the local loopback address.");
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.PUBLIC_SUPABASE_ANON_KEY)) {
    throw new Error("QA site requires an active publishable Supabase DEV key.");
  }
  if (config.PUBLIC_BOOKING_WEBHOOK_URL || config.PUBLIC_BOOKING_WEBHOOK_SECRET) {
    throw new Error("Webhooks must be empty in QA site mode.");
  }

  return config;
}

export function createQaSiteEnvironment(parentEnvironment, qaConfig, projectEnvironment = {}) {
  const environment = { ...parentEnvironment };
  for (const key of Object.keys(environment)) {
    if (/^(PUBLIC_|SUPABASE_|WEBHOOK_|TELEGRAM_|GOOGLE_|ANALYTICS_)/i.test(key) || key === "SITE_URL") {
      environment[key] = "";
    }
  }
  for (const key of Object.keys(projectEnvironment)) {
    if (/^(PUBLIC_|SUPABASE_|WEBHOOK_|TELEGRAM_|GOOGLE_|ANALYTICS_)/i.test(key) || key === "SITE_URL") {
      environment[key] = "";
    }
  }
  return Object.assign(environment, qaConfig);
}
