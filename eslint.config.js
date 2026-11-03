import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

const DETERMINISM_MESSAGE =
  "Frames must be a pure function of t (ADR-0007). Use the seeded mulberry32.";

export default tseslint.config(
  // 1. Global ignores
  {
    ignores: [
      "**/node_modules",
      "**/dist",
      "**/coverage",
      "video/vendor/**",
      "video/snaps/**",
      "video/review/**",
      "video/renders/**",
      "video/.hyperframes/**",
      ".baseline/**",
      "packages/engine/test/reference/**",
      "packages/engine/test/fixtures/*.cast.js",
      "**/.vitest/**",
    ],
  },

  // 2. Recommended rules
  { files: ["**/*.{js,cjs,mjs}"], ...js.configs.recommended },
  ...tseslint.configs.recommended.map((config) => ({ ...config, files: ["**/*.{ts,tsx}"] })),

  // 3. v0 browser scripts (classic <script> files sharing globals)
  {
    files: ["video/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: {
        ...globals.browser,
        LifeCore: "readonly",
        LifeRender: "readonly",
        gsap: "readonly",
      },
    },
    rules: { "no-unused-vars": ["error", { args: "none" }] },
  },

  // 4. v0 Node tools
  {
    files: ["video/tools/**/*.cjs"],
    languageOptions: {
      sourceType: "commonjs",
      // events.cjs aliases `global.window = global` so cast.js can run in Node, then reads window.LIFE.
      globals: { ...globals.node, LifeCore: "readonly", window: "readonly" },
    },
  },

  // 4b. ES-module Node scripts (build scripts, video tools)
  {
    files: ["video/tools/**/*.mjs", "packages/*/scripts/**/*.mjs"],
    languageOptions: { sourceType: "module", globals: { ...globals.node } },
  },

  // 5. Determinism: engine, model and layout source must not read clocks, randomness, timers or the DOM
  {
    files: ["packages/engine/src/**", "packages/model/src/**", "packages/layout/src/**"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: DETERMINISM_MESSAGE },
        { object: "Date", property: "now", message: DETERMINISM_MESSAGE },
        { object: "performance", property: "now", message: DETERMINISM_MESSAGE },
      ],
      "no-restricted-globals": [
        "error",
        ...[
          "Date",
          "setTimeout",
          "setInterval",
          "requestAnimationFrame",
          "queueMicrotask",
          "document",
          "window",
          "navigator",
          "localStorage",
          "indexedDB",
        ].map((name) => ({ name, message: DETERMINISM_MESSAGE })),
      ],
    },
  },

  // 6. The v0 compatibility shim and its bundle entry are the only engine files allowed to touch the DOM
  {
    files: ["packages/engine/src/compat.ts", "packages/engine/src/compat-entry.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        ...[
          "Date",
          "setTimeout",
          "setInterval",
          "requestAnimationFrame",
          "queueMicrotask",
          "navigator",
          "localStorage",
          "indexedDB",
        ].map((name) => ({ name, message: DETERMINISM_MESSAGE })),
      ],
    },
  },
);
