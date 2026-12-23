import { correctness, strict } from "@effect/tsgo/oxlint-presets";
import uinaf, { env, ignorePatterns, options } from "@uinaf/oxlint-config/effect/vite-plus";
import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    ignorePatterns,
  },
  lint: {
    env,
    extends: [uinaf, correctness, strict],
    ignorePatterns,
    options: {
      ...options,
      typeCheck: true,
    },
    overrides: [
      {
        files: ["**/*.spec.ts", "test/support/**"],
        rules: {
          "effecttsgo/unstable-api-usage": "off",
        },
      },
      {
        files: [
          "src/index.spec.ts",
          "src/public-contract-fixtures.spec.ts",
          "src/utilities.spec.ts",
          "src/utilities/index.spec.ts",
        ],
        rules: {
          "import/no-namespace": "off",
        },
      },
      {
        files: ["scripts/**"],
        rules: {
          "no-console": "off",
        },
      },
      {
        files: ["src/utilities/localized-error.ts"],
        rules: {
          "typescript/no-unsafe-call": "off",
        },
      },
      {
        files: ["test/support/sdk-test.ts"],
        rules: {
          "anti-slop-effect/no-service-constructor-imports": "off",
        },
      },
      {
        files: ["src/core/client.ts"],
        rules: {
          "typescript/no-misused-promises": "off",
          "typescript/no-unsafe-type-assertion": "off",
        },
      },
      {
        files: ["src/core/http.spec.ts", "test/support/sdk-test.ts"],
        rules: {
          "@nkzw/no-instanceof": "off",
        },
      },
    ],
    rules: {
      "effecttsgo/any-unknown-in-error-context": "error",
      "effecttsgo/lazy-effect": "off",
      "effecttsgo/schema-class-missing-brand": "error",
      "effecttsgo/schema-number": "error",
      "effecttsgo/unsafe-effect-type-assertion": "error",
    },
  },
  pack: {
    clean: true,
    dts: true,
    entry: ["src/index.ts", "src/utilities.ts"],
    format: ["esm"],
    outDir: "dist",
    platform: "neutral",
    sourcemap: true,
    unbundle: true,
  },
  staged: {
    "*.{js,ts,tsx,mjs,cjs,mts,cts}": "effect-tsgo vp check --fix",
  },
  test: {
    coverage: {
      exclude: [
        "src/**/*.test.*",
        "src/**/*.spec.*",
        "src/**/*.d.ts",
        "src/test-support/**",
        "dist/**",
        "coverage/**",
      ],
      include: ["src/**/*.{ts,tsx}"],
      provider: "v8",
      reporter: ["text", "lcov"],
      thresholds: {
        branches: 90,
        functions: 90,
        lines: 90,
        statements: 90,
      },
    },
    exclude: ["test/live/**"],
    include: ["scripts/**/*.spec.ts", "src/**/*.spec.ts", "src/**/*.test.ts"],
    server: {
      deps: {
        inline: ["@effect/vitest"],
      },
    },
  },
});
