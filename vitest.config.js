import { defineConfig, configDefaults } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    // Claude Code worktrees live in .claude/worktrees/ and carry their own tests
    exclude: [...configDefaults.exclude, '.claude/**'],
  },
});
