import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { extractTextFromUrl } from './file-extractor'

const FIXTURES_DIR = resolve(import.meta.dirname, 'fixtures')

function mockFetchWithBuffer(buffer: Buffer) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: () =>
        Promise.resolve(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)),
    }),
  )
}

describe('extractTextFromUrl', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('extracts text from a PDF file', async () => {
    const buffer = await readFile(resolve(FIXTURES_DIR, 'test.pdf'))
    mockFetchWithBuffer(buffer)

    const text = await extractTextFromUrl({
      url: 'https://example.com/resume.pdf',
      fileName: 'resume.pdf',
    })

    expect(text).toContain('Karagulian')
    expect(text).not.toContain('\u0000')
  })

  it('extracts text from a DOCX file', async () => {
    const buffer = await readFile(resolve(FIXTURES_DIR, 'test.docx'))
    mockFetchWithBuffer(buffer)

    const text = await extractTextFromUrl({
      url: 'https://example.com/cover-letter.docx',
      fileName: 'cover-letter.docx',
    })

    expect(text).toContain('Softcery')
  })

  it('extracts plain text from a .txt file', async () => {
    mockFetchWithBuffer(Buffer.from('Hello, this is my resume.'))

    const text = await extractTextFromUrl({
      url: 'https://example.com/notes.txt',
      fileName: 'notes.txt',
    })

    expect(text).toBe('Hello, this is my resume.')
  })

  it('extracts text from a .md file', async () => {
    mockFetchWithBuffer(Buffer.from('# Candidate Notes\n\nStrong technical skills.'))

    const text = await extractTextFromUrl({
      url: 'https://example.com/notes.md',
      fileName: 'notes.md',
    })

    expect(text).toContain('Strong technical skills')
  })

  it('throws on unsupported file extension', async () => {
    await expect(
      extractTextFromUrl({ url: 'https://example.com/photo.png', fileName: 'photo.png' }),
    ).rejects.toThrow('Unsupported file type ".png"')
  })

  it('throws on file with no extension', async () => {
    await expect(extractTextFromUrl({ url: 'https://example.com/file', fileName: 'file' })).rejects.toThrow(
      'Unsupported file type "(no extension)"',
    )
  })

  it('throws on HTTP error response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }))

    await expect(
      extractTextFromUrl({ url: 'https://example.com/resume.pdf', fileName: 'resume.pdf' }),
    ).rejects.toThrow('File download failed with status 403')
  })

  it('throws on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')))

    await expect(
      extractTextFromUrl({ url: 'https://example.com/resume.pdf', fileName: 'resume.pdf' }),
    ).rejects.toThrow('Network error')
  })

  it('throws on invalid PDF content', async () => {
    mockFetchWithBuffer(Buffer.from('not a real pdf'))

    await expect(
      extractTextFromUrl({ url: 'https://example.com/bad.pdf', fileName: 'bad.pdf' }),
    ).rejects.toThrow()
  })

  it('throws on invalid DOCX content', async () => {
    mockFetchWithBuffer(Buffer.from('not a real docx'))

    await expect(
      extractTextFromUrl({ url: 'https://example.com/bad.docx', fileName: 'bad.docx' }),
    ).rejects.toThrow()
  })
})
