import fs from "node:fs";
import path from "node:path";
import { chromium, defineConfig, devices } from "@playwright/test";

// Ensure local webServer healthcheck & Chromium never route loopback through an ambient proxy
delete process.env.http_proxy;
delete process.env.https_proxy;
delete process.env.HTTP_PROXY;
delete process.env.HTTPS_PROXY;
process.env.NO_PROXY = "localhost,127.0.0.1";
process.env.no_proxy = "localhost,127.0.0.1";

function resolveCachedChromiumExecutable(): string | undefined {
  const defaultExec = chromium.executablePath();
  if (defaultExec && fs.existsSync(defaultExec)) {
    return undefined;
  }

  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) {
    return undefined;
  }

  const msPlaywrightDir = path.join(localAppData, "ms-playwright");
  if (!fs.existsSync(msPlaywrightDir)) {
    return undefined;
  }

  const candidates = fs
    .readdirSync(msPlaywrightDir)
    .filter((name) => /^chromium-\d+$/.test(name))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

  for (const dir of candidates) {
    const exePath = path.join(msPlaywrightDir, dir, "chrome-win64", "chrome.exe");
    if (fs.existsSync(exePath)) {
      return exePath;
    }
  }

  return undefined;
}

const cachedExecutablePath = resolveCachedChromiumExecutable();

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        headless: true,
        ...(cachedExecutablePath
          ? { launchOptions: { executablePath: cachedExecutablePath } }
          : {}),
      },
    },
  ],
  webServer: {
    command: "npm run preview -- --host 127.0.0.1",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
