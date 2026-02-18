import fastify from 'fastify'
import { config } from './config'
import { homerunPlugin } from './plugin'

// --- DNS Rebinding Protection ---

const allowedHosts: Set<string> | null = config.ALLOWED_HOSTS
  ? new Set(config.ALLOWED_HOSTS.split(',').map((h) => h.trim()))
  : null

// --- Fastify Server ---

const app = fastify()

if (allowedHosts) {
  app.addHook('onRequest', async (request, reply) => {
    const host = request.headers.host
    if (!host || !allowedHosts.has(host)) {
      return reply.code(403).send({ error: 'Forbidden: invalid Host header' })
    }
  })
}

app.get('/health', async () => ({ status: 'ok' }))

app.register(homerunPlugin, { sessionTimeoutMs: config.SESSION_TIMEOUT_MS })

// --- Startup ---

const start = async () => {
  await app.listen({ host: config.HOST, port: config.PORT })
  console.log(`Homerun MCP server listening on ${config.HOST}:${config.PORT}`)
}

start().catch((error) => {
  console.error('Server startup failed:', error)
  process.exit(1)
})

// Graceful shutdown
const shutdown = async () => {
  await app.close()
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
