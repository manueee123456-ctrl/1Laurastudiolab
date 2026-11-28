import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { nodeHandler } from './server/study.js'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  function mount(server) {
    server.middlewares.use('/api/study', (req, res) => nodeHandler(req, res, env))
  }
  return {
    plugins: [react(), { name: 'local-study-api', configureServer: mount, configurePreviewServer: mount }]
  }
})
