import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // One in-memory MongoDB for the whole run (see test/globalSetup.js).
    // Files run one at a time because they share it and clear it between tests.
    globalSetup: ["./test/globalSetup.js"],
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 120000, // first run downloads the mongod binary
    env: {
      NODE_ENV: "test",
      JWT_SECRET: "test-secret",
      ADMIN_EMAILS: "owner@tidewater.test",
    },
  },
});
