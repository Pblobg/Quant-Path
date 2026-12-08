import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Keeps the strict `script-src 'self'` CSP meta tag intact inside `index.html`
 * and production `dist/index.html`, while relaxing only dev-server responses so
 * `@vitejs/plugin-react`'s inline React Refresh preamble and HMR WebSocket work
 * cleanly under `npm run dev`.
 */
function devCspPlugin(): Plugin {
  return {
    name: 'quantpath-dev-csp',
    apply: 'serve',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        if (!ctx.server) return html;
        return html
          .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
          .replace("connect-src 'self'", "connect-src 'self' ws: wss:");
      },
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [devCspPlugin(), react()],
  server: {
    port: 5173,
  },
});
