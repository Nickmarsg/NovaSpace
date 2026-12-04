import test from "node:test";
import assert from "node:assert/strict";
import {
  createQaSiteEnvironment,
  parseEnvText,
  QA_SITE_ENDPOINT,
  QA_SITE_ORIGIN,
  validateQaSiteConfig
} from "../scripts/qa-site-config.mjs";

const validConfig = {
  PUBLIC_NOVA_SITE_TEST_MODE: "1",
  PUBLIC_SUPABASE_URL: QA_SITE_ENDPOINT,
  PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_test_key",
  PUBLIC_BOOKING_WEBHOOK_URL: "",
  PUBLIC_BOOKING_WEBHOOK_SECRET: "",
  SITE_URL: QA_SITE_ORIGIN
};

test("parses the dedicated environment file without exposing values", () => {
  assert.deepEqual({ ...parseEnvText("PUBLIC_NOVA_SITE_TEST_MODE=1\nSITE_URL='http://127.0.0.1:4323'\n") }, {
    PUBLIC_NOVA_SITE_TEST_MODE: "1",
    SITE_URL: QA_SITE_ORIGIN
  });
});

test("accepts only the exact DEV endpoint and loopback origin", () => {
  assert.deepEqual(validateQaSiteConfig({ ...validConfig }), validConfig);
  assert.throws(() => validateQaSiteConfig({ ...validConfig, PUBLIC_SUPABASE_URL: "https://lciqrptrxqqjkdogngbi.supabase.co" }), /exact Supabase DEV endpoint/);
  assert.throws(() => validateQaSiteConfig({ ...validConfig, PUBLIC_SUPABASE_URL: "https://attacker.example" }), /exact Supabase DEV endpoint/);
});

test("fails closed when mode, key, webhook, or an unknown integration is unsafe", () => {
  assert.throws(() => validateQaSiteConfig({ ...validConfig, PUBLIC_NOVA_SITE_TEST_MODE: "0" }), /explicitly enabled/);
  assert.throws(() => validateQaSiteConfig({ ...validConfig, PUBLIC_SUPABASE_ANON_KEY: "sb_secret_not_publishable" }), /publishable/);
  assert.throws(() => validateQaSiteConfig({ ...validConfig, PUBLIC_BOOKING_WEBHOOK_URL: "https://example.invalid" }), /Webhooks must be empty/);
  assert.throws(() => validateQaSiteConfig({ ...validConfig, PUBLIC_TELEGRAM_BOT_TOKEN: "blocked" }), /Unsupported QA setting/);
});

test("overrides inherited and project integration settings with the isolated QA values", () => {
  const environment = createQaSiteEnvironment(
    { PUBLIC_SUPABASE_URL: "https://production.example", PUBLIC_BOOKING_WEBHOOK_SECRET: "inherited", TELEGRAM_TOKEN: "inherited" },
    validConfig,
    { PUBLIC_SUPABASE_ANON_KEY: "from-project-env", PUBLIC_BOOKING_WEBHOOK_URL: "https://production.example/hook" }
  );
  assert.equal(environment.PUBLIC_SUPABASE_URL, QA_SITE_ENDPOINT);
  assert.equal(environment.PUBLIC_SUPABASE_ANON_KEY, validConfig.PUBLIC_SUPABASE_ANON_KEY);
  assert.equal(environment.PUBLIC_BOOKING_WEBHOOK_URL, "");
  assert.equal(environment.PUBLIC_BOOKING_WEBHOOK_SECRET, "");
  assert.equal(environment.TELEGRAM_TOKEN, "");
});
