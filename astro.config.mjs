import { defineConfig } from "astro/config";

const isLocalDev = process.argv.some((argument) => argument === "dev");
const isQaSiteTestMode = process.env.PUBLIC_NOVA_SITE_TEST_MODE === "1";
const site = isLocalDev ? "http://127.0.0.1:4323" : process.env.SITE_URL ?? "https://nova-space.pp.ua";

export default defineConfig({
  output: "static",
  site,
  ...(isQaSiteTestMode
    ? { server: { host: "127.0.0.1", port: 4323, strictPort: true } }
    : {})
});
