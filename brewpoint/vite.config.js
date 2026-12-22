import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// `--mode preview` builds a self-contained copy that runs the same server code
// on SQLite inside the browser. See src/lib/platform.browser.js.
export default defineConfig(({ mode }) => {
  const preview = mode === 'preview';
  return {
    base: preview ? './' : '/',
    plugins: [react()],
    resolve: {
      alias: preview
        ? [{ find: /^.*\/platform\.js$/, replacement: fileURLToPath(new URL('./src/lib/platform.browser.js', import.meta.url)) }]
        : [],
    },
    build: { outDir: preview ? 'dist-preview' : 'dist', chunkSizeWarningLimit: 2500 },
    server: { port: 3000, proxy: { '/api': 'http://localhost:3001' } },
  };
});
