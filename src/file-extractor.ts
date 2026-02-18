import { extname } from 'node:path'
import { PDFParse } from 'pdf-parse'
import mammoth from 'mammoth'

const FETCH_TIMEOUT_MS = 30_000

const EXTENSION_MIME_MAP: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
}

function detectMimeType(fileName: string): string | null {
  const ext = extname(fileName).toLowerCase()
  return EXTENSION_MIME_MAP[ext] ?? null
}

async function parseByMimeType(buffer: Buffer, mimeType: string): Promise<string> {
  switch (mimeType) {
    case 'text/plain':
    case 'text/markdown': {
      return buffer.toString('utf-8')
    }

    case 'application/pdf': {
      const parser = new PDFParse({ data: buffer })
      const result = await parser.getText()
      await parser.destroy()
      return result.text
    }

    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
      const result = await mammoth.extractRawText({ buffer })
      return result.value
    }

    default: {
      throw new Error(`Unsupported file type: ${mimeType}`)
    }
  }
}

export async function extractTextFromUrl({
  url,
  fileName,
}: {
  url: string
  fileName: string
}): Promise<string> {
  const mimeType = detectMimeType(fileName)
  if (!mimeType) {
    const ext = extname(fileName) || '(no extension)'
    throw new Error(
      `Unsupported file type "${ext}". Supported: ${Object.keys(EXTENSION_MIME_MAP).join(', ')}`,
    )
  }

  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })

  if (!response.ok) {
    throw new Error(`File download failed with status ${response.status}`)
  }

  const arrayBuffer = await response.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)

  const text = await parseByMimeType(buffer, mimeType)

  // Strip null bytes — PDF parsers often produce them
  return text.replaceAll('\u0000', '')
}
