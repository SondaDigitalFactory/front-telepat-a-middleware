import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { BACKEND_URL } from './src/telepatia.js'

export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      // El navegador llama a /api-telepathy/... (mismo origen, sin CORS) y Vite la reenvía igual a BACKEND_URL.
      '/api-telepathy': {
        target: BACKEND_URL,
        changeOrigin: true,
        secure: true,
      },
    },
  },
  build: {
    target: 'es2018',
    cssCodeSplit: false,
    sourcemap: false,
    minify: 'esbuild',
    reportCompressedSize: true,
    rollupOptions: {
      output: {
        entryFileNames: 'telepatia.js',
        chunkFileNames: 'telepatia-[name].js',
        assetFileNames: 'telepatia.[ext]',
      },
    },
  },
})
