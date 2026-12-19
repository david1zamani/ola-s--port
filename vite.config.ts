import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(async ({ command }) => {
  const plugins = [react()];

  // Only load local Node CMS/Drive dev middleware when running `vite` / `vite preview`
  if (command === 'serve') {
    const { odsDrivePortfolioPlugin } = await import('./server/viteDriveApiPlugin');
    plugins.push(odsDrivePortfolioPlugin(__dirname));
  }

  return {
    plugins,
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-router-dom', 'lucide-react', 'canvas-confetti'],
    },
    build: {
      outDir: 'dist',
      target: 'es2020',
      sourcemap: false,
      minify: 'esbuild',
      cssCodeSplit: true,
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks: {
            'react-vendor': ['react', 'react-dom', 'react-router-dom'],
            'ui-icons': ['lucide-react'],
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      open: false,
      watch: {
        ignored: ['**/public/uploads/**', '**/server/data/**', '**/dist/**'],
      },
    },
    preview: {
      host: '0.0.0.0',
      port: Number(process.env.PORT) || 3000,
      allowedHosts: true,
    },
  };
});
