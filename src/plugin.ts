import { randomUUID } from 'node:crypto'
import type { FastifyPluginAsync } from 'fastify'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js'
import { HomerunClient } from './homerun-client'
import { registerTools } from './tools'

type Session = {
  transport: StreamableHTTPServerTransport
  server: McpServer
  createdAt: number
}

export type HomerunPluginOptions = {
  sessionTimeoutMs: number
}

const CLEANUP_INTERVAL_MS = 60_000

export const homerunPlugin: FastifyPluginAsync<HomerunPluginOptions> = async (app, opts) => {
  const sessions = new Map<string, Session>()

  // Periodic session cleanup
  const cleanupInterval = setInterval(() => {
    const now = Date.now()
    for (const [sessionId, session] of sessions) {
      if (now - session.createdAt > opts.sessionTimeoutMs) {
        session.transport.close().catch(() => {})
        sessions.delete(sessionId)
      }
    }
  }, CLEANUP_INTERVAL_MS)

  // Graceful cleanup on server close
  app.addHook('onClose', async () => {
    clearInterval(cleanupInterval)
    for (const [, session] of sessions) {
      await session.transport.close().catch(() => {})
    }
    sessions.clear()
  })

  // MCP POST endpoint — handles initialize and subsequent requests
  app.post('/mcp', async (request, reply) => {
    const sessionId = request.headers['mcp-session-id'] as string | undefined

    // Reuse existing session
    if (sessionId) {
      const session = sessions.get(sessionId)
      if (!session) {
        return reply.code(404).send({
          jsonrpc: '2.0',
          error: { code: -32000, message: 'Session not found or expired' },
          id: null,
        })
      }
      reply.hijack()
      await session.transport.handleRequest(request.raw, reply.raw, request.body)
      return
    }

    // New session — must be an initialize request
    if (!isInitializeRequest(request.body)) {
      return reply.code(400).send({
        jsonrpc: '2.0',
        error: { code: -32600, message: 'First request must be an initialize request' },
        id: null,
      })
    }

    // Extract API key from Authorization header
    const authHeader = request.headers.authorization
    const apiKey = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null

    if (!apiKey) {
      return reply.code(401).send({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'Missing Authorization: Bearer <homerun_api_key> header' },
        id: null,
      })
    }

    // Create per-session Homerun client, MCP server, and transport
    const client = new HomerunClient({ apiKey })
    const server = new McpServer({
      name: 'homerun-ats',
      version: '1.0.0',
    })

    registerTools({ server, client })

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (sid) => {
        sessions.set(sid, { transport, server, createdAt: Date.now() })
      },
    })

    transport.onclose = () => {
      const sid = transport.sessionId
      if (sid) sessions.delete(sid)
    }

    // SDK types don't account for exactOptionalPropertyTypes — the Transport interface
    // uses `onclose?: () => void` while the implementation returns `(() => void) | undefined`
    await server.connect(transport as unknown as Transport)

    reply.hijack()
    await transport.handleRequest(request.raw, reply.raw, request.body)
  })

  // MCP GET endpoint — SSE stream for server-initiated messages
  app.get('/mcp', async (request, reply) => {
    const sessionId = request.headers['mcp-session-id'] as string | undefined
    if (!sessionId) {
      return reply.code(400).send({ error: 'Missing mcp-session-id header' })
    }

    const session = sessions.get(sessionId)
    if (!session) {
      return reply.code(404).send({ error: 'Session not found or expired' })
    }

    reply.hijack()
    await session.transport.handleRequest(request.raw, reply.raw)
  })

  // MCP DELETE endpoint — session termination
  app.delete('/mcp', async (request, reply) => {
    const sessionId = request.headers['mcp-session-id'] as string | undefined
    if (!sessionId) {
      return reply.code(400).send({ error: 'Missing mcp-session-id header' })
    }

    const session = sessions.get(sessionId)
    if (!session) {
      return reply.code(404).send({ error: 'Session not found or expired' })
    }

    reply.hijack()
    await session.transport.handleRequest(request.raw, reply.raw)
  })
}
