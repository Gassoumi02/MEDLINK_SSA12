/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

/**
 * Optional dev-only proxy used when the API gateway is not running:
 * MEDILINK_DEV_PROXY=services sends each /api/<service> prefix straight to the
 * service port, so VITE_API_URL can point at the dev server itself.
 */
const serviceProxy: Record<string, ProxyOptions> = {
  '/api/users': { target: 'http://localhost:8081', changeOrigin: true },
  '/api/requests': { target: 'http://localhost:8082', changeOrigin: true },
  '/api/appointments': { target: 'http://localhost:8083', changeOrigin: true },
  '/api/stocks': { target: 'http://localhost:8084', changeOrigin: true },
  '/api/donations': { target: 'http://localhost:8085', changeOrigin: true },
  '/api/matching': { target: 'http://localhost:8086', changeOrigin: true },
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxyMode = env.MEDILINK_DEV_PROXY ?? process.env.MEDILINK_DEV_PROXY;
  return {
    plugins: [react()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: Number(env.PORT ?? 5173),
      strictPort: true,
      proxy: proxyMode === 'services' ? serviceProxy : undefined,
    },
    preview: { port: 3000 },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
            query: ['@tanstack/react-query'],
            motion: ['framer-motion'],
            map: ['leaflet', 'react-leaflet'],
            keycloak: ['keycloak-js'],
          },
        },
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.tsx'],
      css: false,
      restoreMocks: true,
      // Full user flows (sheets, pickers, MSW round trips) can be slow on a loaded CI box.
      testTimeout: 20_000,
      // Playwright specs in e2e/ run with their own runner.
      exclude: ['**/node_modules/**', 'dist/**', 'e2e/**'],
    },
  };
});
