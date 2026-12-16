import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    baseURL: "http://localhost:3001",
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `${process.platform === "win32" ? ".venv\\Scripts\\python.exe" : ".venv/bin/python"} backend/tests/serve_e2e.py`,
      cwd: "..",
      env: { PYTHONPATH: "backend" },
      url: "http://127.0.0.1:8001/api/health",
      reuseExistingServer: false,
    },
    {
      command: "npm run build && npm run start -- --port 3001",
      env: { API_INTERNAL_URL: "http://127.0.0.1:8001" },
      url: "http://localhost:3001",
      reuseExistingServer: false,
    },
  ],
});
