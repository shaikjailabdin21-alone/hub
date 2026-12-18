import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Inline Vite's core render-blocking entry stylesheet into dist/index.html for zero CSS network blocking
function inlineEntryCssPlugin() {
  return {
    name: 'inline-entry-css',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        if (!bundle) return html;
        return html.replace(
          /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']\/?(assets\/[^"']+\.css)["'][^>]*>/gi,
          (match, relPath) => {
            const asset = bundle[relPath];
            if (!asset || typeof asset.source !== 'string') return match;
            const cssText = asset.source;
            delete bundle[relPath];
            return `<style>${cssText}</style>`;
          }
        );
      },
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), inlineEntryCssPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'http-vendor': ['axios'],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_BACKEND_URL || 'http://127.0.0.1:5000',
        changeOrigin: true,
        secure: false,
        configure: (proxy) => {
          proxy.on('error', (err, req, res) => {
            console.warn(`[Vite Proxy] Backend connection failed for ${req.url}: ${err.message}`);
            if (res.writeHead && !res.headersSent) {
              res.writeHead(503, { 'Content-Type': 'application/json' });
              res.end(
                JSON.stringify({
                  success: false,
                  message:
                    'Backend server is offline or unreachable on http://127.0.0.1:5000. Please ensure the backend is started (`cd backend && npm run dev`).',
                })
              );
            }
          });
        },
      },
    },
  },
});
