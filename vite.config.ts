import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Relative URLs, because GitHub Pages serves the game from a folder instead of the root of the site
  base: './',
  // The tests in e2e run in a browser with Playwright instead: `npm run test:e2e`
  test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
});
