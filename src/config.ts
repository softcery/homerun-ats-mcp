import { z } from 'zod'

const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  HOST: z.string().default('0.0.0.0'),
  SESSION_TIMEOUT_MS: z.coerce.number().int().min(60_000).default(1_800_000), // 30 minutes
  ALLOWED_HOSTS: z.string().optional(), // comma-separated allowed Host header values
})

export const config = schema.parse(process.env)
