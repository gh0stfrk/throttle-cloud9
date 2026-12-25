import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: { host: '0.0.0.0' },
  build: {
    rollupOptions: {
      // Two pages: the game, and the second-screen live leaderboard it opens.
      input: {
        // Paths are relative to the project root (where npm scripts run).
        main: 'index.html',
        leaderboard: 'leaderboard.html',
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
