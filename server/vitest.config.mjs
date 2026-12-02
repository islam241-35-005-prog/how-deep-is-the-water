import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    globals: false,
    coverage: { include: ['src/**/*.js'], exclude: ['src/**/*.fake.js'] },
  },
});
