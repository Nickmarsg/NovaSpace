/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_SUPABASE_URL?: string;
  readonly PUBLIC_SUPABASE_ANON_KEY?: string;
  readonly PUBLIC_BOOKING_WEBHOOK_URL?: string;
  readonly PUBLIC_BOOKING_WEBHOOK_SECRET?: string;
  readonly PUBLIC_NOVA_SITE_TEST_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
