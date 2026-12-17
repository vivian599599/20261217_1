import { defineConfig, loadEnv } from 'vite'
import chat from './netlify/functions/chat.mjs'

export default defineConfig({
  plugins: [{
    name: 'local-chat',
    configureServer(server) {
      process.env.OPENAI_API_KEY ??= loadEnv(server.config.mode, process.cwd(), 'OPENAI_API_KEY').OPENAI_API_KEY || ''
      server.middlewares.use('/.netlify/functions/chat', async (req, res, next) => {
        try {
          const request = new Request('http://localhost/chat', {
            method: req.method,
            ...(req.method === 'POST' && { body: req, duplex: 'half' }),
          })
          const response = await chat(request)
          res.writeHead(response.status, { 'Content-Type': 'application/json' })
          res.end(await response.text())
        } catch (error) {
          next(error)
        }
      })
    },
  }],
})
