import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    include: ["test/putilator.test.ts"],
    testTimeout: 60_000,
  },
});
