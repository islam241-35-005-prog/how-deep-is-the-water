module.exports = {
  root: true,
  env: { es2022: true, node: true, browser: true },
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
  extends: ['eslint:recommended', 'plugin:react/recommended', 'plugin:react/jsx-runtime', 'plugin:react-hooks/recommended'],
  settings: { react: { version: '18.3' } },
  ignorePatterns: ['node_modules/', 'dist/', 'coverage/', 'playwright-report/'],
  rules: {
    'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
    'react/prop-types': 'off',
  },
  overrides: [
    { files: ['server/**/*.js'], parserOptions: { sourceType: 'script' } },
    { files: ['server/tests/**/*.test.js', '**/*.mjs'], parserOptions: { sourceType: 'module' } },
    { files: ['**/*.test.{js,jsx}', '**/tests/**/*.js'], env: { node: true } },
  ],
};
