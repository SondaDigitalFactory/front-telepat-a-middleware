import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

function readKeyFile(path) {
  if (!path) return ''
  try {
    return readFileSync(path, 'utf8').trim()
  } catch {
    console.warn(`[telepatia] No se pudo leer ${path}`)
    return ''
  }
}

export default defineConfig(({ mode }) => {
  // Sin prefijo VITE_: estas llaves solo las usa el proxy local y nunca entran al bundle.
  const fileEnv = loadEnv(mode, process.cwd(), '')
  const env = { ...fileEnv, ...process.env }
  const devHeaders = {
    'X-API-Key': env.X_API_KEY,
    'Doctor-Key': env.DOCTOR_KEY,
    userApp: env.USER_APP || readKeyFile(env.USER_APP_FILE),
  }

  const addDevHeaders = (proxy) => {
    proxy.on('proxyReq', (proxyReq) => {
      for (const [name, value] of Object.entries(devHeaders)) {
        if (value && !proxyReq.getHeader(name)) proxyReq.setHeader(name, value)
      }
    })
  }

  const service = env.SERVICE_URL || 'http://localhost:8080'

  return {
    plugins: [react()],
    base: './',
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api/v1': {
          target: service,
          changeOrigin: true,
          configure: addDevHeaders,
        },
        '/api-telepathy': {
          target: service,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api-telepathy/, '/api'),
          configure: addDevHeaders,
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
  }
})
