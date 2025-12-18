/* eslint-env node */
module.exports = {
  root: true,
  ignorePatterns: ["dist/**", "node_modules/**", "**/._*"],
  env: {
    es2023: true,
  },
  extends: ["prettier"],
  overrides: [
    {
      files: ["**/*.ts"],
      env: {
        browser: true,
        node: true,
      },
      parser: "@typescript-eslint/parser",
      parserOptions: {
        ecmaVersion: 2023,
        sourceType: "module",
        project: "./tsconfig.json",
      },
      plugins: ["@typescript-eslint"],
      extends: [
        "eslint:recommended",
        "plugin:@typescript-eslint/recommended",
        "plugin:@typescript-eslint/recommended-requiring-type-checking",
        "prettier",
      ],
      rules: {
        "no-console": ["warn", { allow: ["warn", "error"] }],
        "@typescript-eslint/no-floating-promises": "error",
        "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: false }],
      },
    },
    {
      files: ["**/*.mjs", "**/*.cjs", "**/*.js"],
      env: {
        node: true,
      },
      extends: ["eslint:recommended", "prettier"],
      parserOptions: {
        ecmaVersion: 2023,
        sourceType: "module",
      },
    },
  ],
};
