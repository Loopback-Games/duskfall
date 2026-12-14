import { defineConfig } from "@playwright/test";
const url = "http://127.0.0.1:8267";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.mjs",
  use: { baseURL: url },
  webServer: {
    command: "python3 -m http.server 8267 --bind 127.0.0.1 --directory dist",
    url,
    stdout: "ignore",
    stderr: "ignore",
  },
  reporter: "list",
});
