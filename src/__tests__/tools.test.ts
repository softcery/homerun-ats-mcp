import { describe, it, expect, vi, beforeEach } from 'vitest'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { HomerunClient, HomerunApiError } from './homerun-client'
import { registerTools } from './tools'
import type {
  PaginatedResponse,
  Vacancy,
  JobApplication,
  NoteResponse,
  ApplicationFile,
} from './types'

vi.mock('./file-extractor', () => ({
  extractTextFromUrl: vi.fn(),
}))

// Extract registered tool callbacks by intercepting registerTool calls.
// We capture the raw callback functions to test our handler logic directly.
type ToolResult = { content: { type: 'text'; text: string }[]; isError?: true }
type ToolCallback = (args: Record<string, unknown>) => Promise<ToolResult>
type ToolRegistry = Map<string, ToolCallback>

function createServerWithTools(client: HomerunClient): ToolRegistry {
  const tools: ToolRegistry = new Map()

  // Create a minimal McpServer mock that captures registerTool calls
  const server = { registerTool: vi.fn() } as unknown as McpServer
  vi.mocked(server.registerTool).mockImplementation(((name: string, _config: unknown, cb: ToolCallback) => {
    tools.set(name, cb)
  }) as typeof server.registerTool)

  registerTools({ server, client })
  return tools
}

function callTool(tools: ToolRegistry, name: string, args: Record<string, unknown>): Promise<ToolResult> {
  const handler = tools.get(name)
  if (!handler) throw new Error(`Tool "${name}" not found`)
  return handler(args)
}

const PAGINATION_META = {
  current_page: 1,
  from: 1,
  last_page: 1,
  per_page: 15,
  to: 1,
  total: 1,
}

const VACANCY: Vacancy = {
  id: 'vac-1',
  title: 'Backend Engineer',
  description: null,
  status: 'public',
  type: null,
  location_type: null,
  application_form_url: null,
  job_url: null,
  expires_at: null,
  created_at: '2026-01-01T00:00:00Z',
  location: null,
  department: null,
  stages: null,
  total_candidate_count: null,
  page_content: null,
}

const APPLICATION: JobApplication = {
  id: 'app-1',
  rating: 0,
  total_votes: 0,
  sourced: false,
  disqualified: false,
  created_at: '2026-02-01T00:00:00Z',
  hired_at: null,
  first_reply_at: null,
  retention_period_ends_at: null,
  homerun_url: null,
  vacancy_id: 'vac-1',
  personal_info: {
    first_name: 'John',
    last_name: 'Smith',
    email: 'john@example.com',
    phone_number: null,
    city: null,
    country: null,
    date_of_birth: null,
    photo: null,
  },
  education: null,
  experience: null,
  pronouns: null,
  skype: null,
  facebook: null,
  twitter: null,
  linkedin: null,
  github: null,
  website: null,
  assignment: null,
  custom_data: null,
  stage: null,
  sources: null,
  disqualification_reason: null,
  question_answers: null,
  notes: null,
  files: null,
}

describe('MCP Tools', () => {
  let client: HomerunClient
  let tools: ToolRegistry

  beforeEach(() => {
    vi.restoreAllMocks()
    client = new HomerunClient({ apiKey: 'test-key' })
    tools = createServerWithTools(client)
  })

  it('registers all six tools', () => {
    expect(tools.size).toBe(6)
    expect(tools.has('list_vacancies')).toBe(true)
    expect(tools.has('get_vacancy')).toBe(true)
    expect(tools.has('list_applications')).toBe(true)
    expect(tools.has('get_application')).toBe(true)
    expect(tools.has('add_note')).toBe(true)
    expect(tools.has('download_file')).toBe(true)
  })

  describe('list_vacancies', () => {
    it('returns vacancy data as JSON', async () => {
      const response: PaginatedResponse<Vacancy> = { data: [VACANCY], meta: PAGINATION_META }
      vi.spyOn(client, 'listVacancies').mockResolvedValue(response)

      const result = await callTool(tools, 'list_vacancies', {})

      expect(result.isError).toBeUndefined()
      const parsed = JSON.parse(result.content[0]!.text)
      expect(parsed.data[0].title).toBe('Backend Engineer')
    })

    it('passes filter parameters to client', async () => {
      const spy = vi.spyOn(client, 'listVacancies').mockResolvedValue({ data: [], meta: PAGINATION_META })

      await callTool(tools, 'list_vacancies', { status: 'draft', page: 2, per_page: 50 })

      expect(spy).toHaveBeenCalledWith({ status: 'draft', page: 2, perPage: 50 })
    })

    it('returns error on API failure', async () => {
      vi.spyOn(client, 'listVacancies').mockRejectedValue(new HomerunApiError(401, 'Unauthorized'))

      const result = await callTool(tools, 'list_vacancies', {})

      expect(result.isError).toBe(true)
      expect(result.content[0]!.text).toContain('Authentication failed')
    })
  })

  describe('get_vacancy', () => {
    it('returns vacancy details', async () => {
      vi.spyOn(client, 'getVacancy').mockResolvedValue({ data: VACANCY })

      const result = await callTool(tools, 'get_vacancy', { vacancy_id: 'vac-1' })

      const parsed = JSON.parse(result.content[0]!.text)
      expect(parsed.data.id).toBe('vac-1')
    })

    it('passes include parameters', async () => {
      const spy = vi.spyOn(client, 'getVacancy').mockResolvedValue({ data: VACANCY })

      await callTool(tools, 'get_vacancy', { vacancy_id: 'vac-1', include: ['location', 'stages'] })

      expect(spy).toHaveBeenCalledWith('vac-1', { include: ['location', 'stages'] })
    })
  })

  describe('list_applications', () => {
    it('returns application data', async () => {
      const response: PaginatedResponse<JobApplication> = { data: [APPLICATION], meta: PAGINATION_META }
      vi.spyOn(client, 'listApplications').mockResolvedValue(response)

      const result = await callTool(tools, 'list_applications', {})

      const parsed = JSON.parse(result.content[0]!.text)
      expect(parsed.data[0].personal_info.first_name).toBe('John')
    })

    it('passes filter parameters', async () => {
      const spy = vi.spyOn(client, 'listApplications').mockResolvedValue({ data: [], meta: PAGINATION_META })

      await callTool(tools, 'list_applications', { vacancy_id: 'vac-1', disqualified: false })

      expect(spy).toHaveBeenCalledWith({
        vacancy_id: 'vac-1',
        stage: undefined,
        hired_after: undefined,
        disqualified: false,
        page: undefined,
        perPage: undefined,
      })
    })
  })

  describe('get_application', () => {
    it('returns application details', async () => {
      vi.spyOn(client, 'getApplication').mockResolvedValue({ data: APPLICATION })

      const result = await callTool(tools, 'get_application', { application_id: 'app-1' })

      const parsed = JSON.parse(result.content[0]!.text)
      expect(parsed.data.id).toBe('app-1')
    })
  })

  describe('add_note', () => {
    it('creates note and returns confirmation', async () => {
      const response: NoteResponse = {
        data: {
          display_name: 'AI',
          is_sensitive: false,
          note: 'Good candidate',
          created_at: '2026-02-17T00:00:00Z',
          updated_at: '2026-02-17T00:00:00Z',
        },
      }
      vi.spyOn(client, 'addNote').mockResolvedValue(response)

      const result = await callTool(tools, 'add_note', {
        application_id: 'app-1',
        note: 'Good candidate',
        display_name: 'AI',
      })

      expect(result.isError).toBeUndefined()
      const parsed = JSON.parse(result.content[0]!.text)
      expect(parsed.data.note).toBe('Good candidate')
    })

    it('passes sensitive flag', async () => {
      const spy = vi.spyOn(client, 'addNote').mockResolvedValue({
        data: {
          display_name: 'AI',
          is_sensitive: true,
          note: 'Private note',
          created_at: '2026-02-17T00:00:00Z',
          updated_at: '2026-02-17T00:00:00Z',
        },
      })

      await callTool(tools, 'add_note', {
        application_id: 'app-1',
        note: 'Private note',
        display_name: 'AI',
        is_sensitive: true,
      })

      expect(spy).toHaveBeenCalledWith('app-1', {
        note: 'Private note',
        display_name: 'AI',
        is_sensitive: true,
      })
    })
  })

  describe('download_file', () => {
    const FILES: ApplicationFile[] = [
      { name: 'resume.pdf', type: 'cv', temporary_download_url: 'https://cdn.homerun.co/resume.pdf' },
      {
        name: 'cover.docx',
        type: 'cover_letter',
        temporary_download_url: 'https://cdn.homerun.co/cover.docx',
      },
    ]

    const APPLICATION_WITH_FILES: JobApplication = {
      ...APPLICATION,
      files: FILES,
    }

    it('extracts text from a matching file', async () => {
      vi.spyOn(client, 'getApplication').mockResolvedValue({ data: APPLICATION_WITH_FILES })
      const { extractTextFromUrl } = await import('./file-extractor')
      vi.mocked(extractTextFromUrl).mockResolvedValue('Extracted resume content')

      const result = await callTool(tools, 'download_file', {
        application_id: 'app-1',
        file_name: 'resume.pdf',
      })

      expect(result.isError).toBeUndefined()
      expect(result.content[0]!.text).toContain('resume.pdf')
      expect(result.content[0]!.text).toContain('Extracted resume content')
      expect(extractTextFromUrl).toHaveBeenCalledWith({
        url: 'https://cdn.homerun.co/resume.pdf',
        fileName: 'resume.pdf',
      })
    })

    it('returns error when file is not found', async () => {
      vi.spyOn(client, 'getApplication').mockResolvedValue({ data: APPLICATION_WITH_FILES })

      const result = await callTool(tools, 'download_file', {
        application_id: 'app-1',
        file_name: 'nonexistent.pdf',
      })

      expect(result.isError).toBe(true)
      expect(result.content[0]!.text).toContain('nonexistent.pdf')
      expect(result.content[0]!.text).toContain('resume.pdf')
      expect(result.content[0]!.text).toContain('cover.docx')
    })

    it('returns error when application has no files', async () => {
      vi.spyOn(client, 'getApplication').mockResolvedValue({ data: APPLICATION })

      const result = await callTool(tools, 'download_file', {
        application_id: 'app-1',
        file_name: 'resume.pdf',
      })

      expect(result.isError).toBe(true)
      expect(result.content[0]!.text).toContain('no files')
    })

    it('returns error on API failure', async () => {
      vi.spyOn(client, 'getApplication').mockRejectedValue(new HomerunApiError(404, 'Not found'))

      const result = await callTool(tools, 'download_file', {
        application_id: 'nonexistent',
        file_name: 'resume.pdf',
      })

      expect(result.isError).toBe(true)
      expect(result.content[0]!.text).toBe('Resource not found.')
    })

    it('returns error on extraction failure', async () => {
      vi.spyOn(client, 'getApplication').mockResolvedValue({ data: APPLICATION_WITH_FILES })
      const { extractTextFromUrl } = await import('./file-extractor')
      vi.mocked(extractTextFromUrl).mockRejectedValue(new Error('PDF parsing failed'))

      const result = await callTool(tools, 'download_file', {
        application_id: 'app-1',
        file_name: 'resume.pdf',
      })

      expect(result.isError).toBe(true)
      expect(result.content[0]!.text).toContain('PDF parsing failed')
    })
  })

  describe('error formatting', () => {
    it('formats 404 as not found', async () => {
      vi.spyOn(client, 'getVacancy').mockRejectedValue(new HomerunApiError(404, 'Not found'))

      const result = await callTool(tools, 'get_vacancy', { vacancy_id: 'nonexistent' })

      expect(result.isError).toBe(true)
      expect(result.content[0]!.text).toBe('Resource not found.')
    })

    it('formats 429 as rate limit', async () => {
      vi.spyOn(client, 'listVacancies').mockRejectedValue(new HomerunApiError(429, 'Too many requests'))

      const result = await callTool(tools, 'list_vacancies', {})

      expect(result.isError).toBe(true)
      expect(result.content[0]!.text).toContain('Rate limit exceeded')
    })

    it('formats 402 as plan limitation', async () => {
      vi.spyOn(client, 'listVacancies').mockRejectedValue(new HomerunApiError(402, 'Plan required'))

      const result = await callTool(tools, 'list_vacancies', {})

      expect(result.isError).toBe(true)
      expect(result.content[0]!.text).toContain('plan does not include API access')
    })

    it('formats unknown errors gracefully', async () => {
      vi.spyOn(client, 'listVacancies').mockRejectedValue(new Error('Network failure'))

      const result = await callTool(tools, 'list_vacancies', {})

      expect(result.isError).toBe(true)
      expect(result.content[0]!.text).toBe('Network failure')
    })
  })
})
