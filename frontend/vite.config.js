import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const IGNORABLE_PROXY_ERRORS = new Set(['ECONNRESET', 'ECONNABORTED', 'EPIPE', 'ECONNREFUSED']);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
        ws: true,
        configure: (proxy) => {
          proxy.on('error', (err) => {
            if (!IGNORABLE_PROXY_ERRORS.has(err?.code)) {
              console.error('[vite ws proxy]', err.message);
            }
          });
          proxy.on('proxyReqWs', (_proxyReq, _req, socket) => {
            socket.on('error', (err) => {
              if (!IGNORABLE_PROXY_ERRORS.has(err?.code)) {
                console.error('[vite ws socket]', err.message);
              }
            });
          });
        },
      },
    },
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-forms': ['react-hook-form', '@hookform/resolvers', 'zod'],
          'vendor-network': ['axios', 'socket.io-client'],
          'vendor-icons': ['lucide-react'],
        },
      },
    },
  },
});
