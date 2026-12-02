import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Dev: the API and the SignalR hub live on the C# server at 5080; production: the server hosts client/dist itself.
// The desktop (Steam) build (--mode desktop) goes to dist-desktop and is served from the app's own app:// origin.
export default defineConfig(({ mode }) => ({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:5080', changeOrigin: true },
      '/hubs': { target: 'http://localhost:5080', changeOrigin: true, ws: true },
    },
  },
  build: { outDir: mode === 'desktop' ? 'dist-desktop' : 'dist', sourcemap: false, chunkSizeWarningLimit: 1200 },
}));
