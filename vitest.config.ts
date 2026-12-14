import { defineConfig } from "vitest/config";

export default defineConfig({
  // The 10-minute snow simulations (#100) make millions of expect calls and need more than 5 s.
  test: { include: ["tests/**/*.test.ts"], environment: "node", testTimeout: 30_000 },
});
