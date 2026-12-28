import { defineConfig } from 'vite';
export default defineConfig({
  clearScreen: false,
  envPrefix: ['VITE_', 'TAURI_ENV_PLATFORM'],
  optimizeDeps: {
    // Historical extracted delivery folders are not application entry points.
    entries: ['index.html', 'monitor.html', 'camera-mini.html', 'scripts/*-fixture.html'],
    // Late discovery of lazy playback and chart imports can reload an active fixture on cold starts.
    include: [
      '@tauri-apps/api/core', '@tauri-apps/api/event', '@tauri-apps/api/window',
      'mpegts.js',
      'echarts/core', 'echarts/charts', 'echarts/components',
      'echarts/renderers', 'echarts/features', 'echarts/theme/v5',
    ],
  },
  server: {
    port: 1420,
    strictPort: true,
    host: '127.0.0.1',
    watch: { ignored: ['**/src-tauri/**', '**/plugins/target/**', '**/plugins/dist/**', '**/research/**', '**/.tools/**', '**/deliverables/**', '**/licenses/**', '**/*.apk'] },
  },
  build: { target: 'es2022',rollupOptions:{input:{main:'index.html',monitor:'monitor.html',cameraMini:'camera-mini.html'}} },
});
