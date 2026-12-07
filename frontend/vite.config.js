import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

// The single source of configuration is the repo-root .env file. `envDir`
// makes Vite read it (instead of frontend/.env), and loadEnv lets the dev
// proxy follow SERVER_PORT when it is overridden.
export default defineConfig(({ mode }) => {
  const envDir = '..'
  const env = loadEnv(mode, envDir, '')
  const backendPort = env.SERVER_PORT || '8080'
  const frontendPort = Number(env.FRONTEND_PORT || 5173)

  return {
    plugins: [react()],
    envDir,
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: frontendPort,
      proxy: {
        '/api': {
          target: `http://localhost:${backendPort}`,
          changeOrigin: true,
        },
      },
    },
  }
})
