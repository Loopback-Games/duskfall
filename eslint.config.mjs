// TypeScript checks the source. ESLint also checks the actual modules shipped to the browser.
export default [
  {
    files: ["dist/*.js", "**/*.mjs"],
    rules: {
      eqeqeq: "error",
      "no-debugger": "error",
      "no-console": "error",
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-dupe-else-if": "error",
      "no-duplicate-case": "error",
      "no-fallthrough": "error",
      "no-unsafe-finally": "error",
      "no-unused-vars": "error",
      "no-unreachable": "error",
      "no-var": "error",
      "prefer-const": "error",
    },
  },
];
