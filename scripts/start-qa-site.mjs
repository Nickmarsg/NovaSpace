import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createQaSiteEnvironment,
  parseEnvText,
  validateQaSiteConfig
} from "./qa-site-config.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configPath = "C:\\NOVA SPACE VR SITE TEST\\Config\\qa-site.env";
const configKeysPath = path.join(repositoryRoot, ".env");
const astroCliPath = path.join(repositoryRoot, "node_modules", "astro", "bin", "astro.mjs");

async function assertPortFree(port, host) {
  await new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", (error) => {
      if (error.code === "EADDRINUSE") {
        reject(new Error(`Порт ${port} уже зайнятий. Закрий попередній локальний сайт і повтори запуск.`));
      } else {
        reject(error);
      }
    });
    server.listen(port, host, () => server.close((error) => error ? reject(error) : resolve()));
  });
}

async function main() {
  const config = validateQaSiteConfig(parseEnvText(await readFile(configPath, "utf8")));
  const projectConfig = parseEnvText(await readFile(configKeysPath, "utf8").catch(() => ""));
  await assertPortFree(4323, "127.0.0.1");

  const environment = createQaSiteEnvironment(process.env, config, projectConfig);
  const child = spawn(process.execPath, [astroCliPath, "dev", "--host", "127.0.0.1", "--port", "4323"], {
    cwd: repositoryRoot,
    env: environment,
    stdio: "inherit",
    windowsHide: false
  });

  child.once("error", (error) => {
    console.error(`Не вдалося запустити NOVA SPACE TEST: ${error.message}`);
    process.exitCode = 1;
  });
  child.once("exit", (code, signal) => {
    if (signal) console.log("Локальний сайт NOVA SPACE TEST зупинено.");
    process.exitCode = code ?? 1;
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => child.kill(signal));
  }
}

main().catch((error) => {
  console.error(`Запуск QA зупинено: ${error.message}`);
  process.exitCode = 1;
});
