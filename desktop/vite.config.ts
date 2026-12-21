import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, fs: { allow: ['..'] } },
  build: { target: 'chrome105', sourcemap: false },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
