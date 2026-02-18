import { describe, it, expect, vi, beforeEach } from 'vitest'
import { HomerunClient, HomerunApiError } from './homerun-client'
import type { PaginatedResponse, Vacancy, JobApplication, NoteResponse } from './types'

const API_KEY = 'test-api-key'
const BASE_URL = 'https://api.homerun.co/v2'

function mockFetch(body: unknown, status = 200): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(body),
      text: () => Promise.resolve(JSON.stringify(body)),
    }),
  )
}

function lastFetchCall(): { url: string; init: RequestInit } {
  const mock = vi.mocked(fetch)
  const [url, init] = mock.mock.calls[mock.mock.calls.length - 1]!
  return { url: url as string, init: init as RequestInit }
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
  title: 'Frontend Engineer',
  description: 'Build UIs',
  status: 'public',
  type: 'Full-time',
  location_type: 'remote',
  application_form_url: null,
  job_url: null,
  expires_at: null,
  created_at: '2026-01-15T10:00:00Z',
  location: null,
  department: null,
  stages: null,
  total_candidate_count: null,
  page_content: null,
}

const APPLICATION: JobApplication = {
  id: 'app-1',
  rating: 3,
  total_votes: 2,
  sourced: false,
  disqualified: false,
  created_at: '2026-02-01T10:00:00Z',
  hired_at: null,
  first_reply_at: null,
  retention_period_ends_at: null,
  homerun_url: null,
  vacancy_id: 'vac-1',
  personal_info: {
    first_name: 'Jane',
    last_name: 'Doe',
    email: 'jane@example.com',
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

describe('HomerunClient', () => {
  let client: HomerunClient

  beforeEach(() => {
    vi.restoreAllMocks()
    client = new HomerunClient({ apiKey: API_KEY })
  })

  describe('authentication', () => {
    it('sends Bearer token in Authorization header', async () => {
      const response: PaginatedResponse<Vacancy> = { data: [], meta: PAGINATION_META }
      mockFetch(response)

      await client.listVacancies()

      const { init } = lastFetchCall()
      const headers = init.headers as Record<string, string>
      expect(headers['Authorization']).toBe(`Bearer ${API_KEY}`)
    })
  })

  describe('listVacancies', () => {
    it('returns paginated vacancies', async () => {
      const response: PaginatedResponse<Vacancy> = { data: [VACANCY], meta: PAGINATION_META }
      mockFetch(response)

      const result = await client.listVacancies()

      expect(result.data).toHaveLength(1)
      expect(result.data[0]!.title).toBe('Frontend Engineer')
      expect(result.meta.total).toBe(1)
    })

    it('applies status filter', async () => {
      mockFetch({ data: [], meta: PAGINATION_META })

      await client.listVacancies({ status: 'draft' })

      const { url } = lastFetchCall()
      expect(url).toContain('filter%5Bstatus%5D=draft')
    })

    it('applies pagination parameters', async () => {
      mockFetch({ data: [], meta: PAGINATION_META })

      await client.listVacancies({ page: 2, perPage: 50 })

      const { url } = lastFetchCall()
      expect(url).toContain('page=2')
      expect(url).toContain('perPage=50')
    })
  })

  describe('getVacancy', () => {
    it('returns vacancy details', async () => {
      mockFetch({ data: VACANCY })

      const result = await client.getVacancy('vac-1')

      expect(result.data.id).toBe('vac-1')
      const { url } = lastFetchCall()
      expect(url).toBe(`${BASE_URL}/vacancies/vac-1?`)
    })

    it('passes include parameters', async () => {
      mockFetch({ data: VACANCY })

      await client.getVacancy('vac-1', { include: ['location', 'stages'] })

      const { url } = lastFetchCall()
      expect(url).toContain('include%5B%5D=location')
      expect(url).toContain('include%5B%5D=stages')
    })
  })

  describe('listApplications', () => {
    it('returns paginated applications', async () => {
      const response: PaginatedResponse<JobApplication> = { data: [APPLICATION], meta: PAGINATION_META }
      mockFetch(response)

      const result = await client.listApplications()

      expect(result.data).toHaveLength(1)
      expect(result.data[0]!.personal_info.first_name).toBe('Jane')
    })

    it('applies vacancy filter', async () => {
      mockFetch({ data: [], meta: PAGINATION_META })

      await client.listApplications({ vacancy_id: 'vac-1' })

      const { url } = lastFetchCall()
      expect(url).toContain('filter%5Bvacancy_id%5D=vac-1')
    })

    it('applies disqualified filter', async () => {
      mockFetch({ data: [], meta: PAGINATION_META })

      await client.listApplications({ disqualified: true })

      const { url } = lastFetchCall()
      expect(url).toContain('filter%5Bdisqualified%5D=true')
    })
  })

  describe('getApplication', () => {
    it('returns application details', async () => {
      mockFetch({ data: APPLICATION })

      const result = await client.getApplication('app-1')

      expect(result.data.id).toBe('app-1')
    })

    it('passes include parameters', async () => {
      mockFetch({ data: APPLICATION })

      await client.getApplication('app-1', { include: ['notes', 'sources'] })

      const { url } = lastFetchCall()
      expect(url).toContain('include%5B%5D=notes')
      expect(url).toContain('include%5B%5D=sources')
    })
  })

  describe('addNote', () => {
    it('creates a note on an application', async () => {
      const response: NoteResponse = {
        data: {
          display_name: 'AI Reviewer',
          is_sensitive: false,
          note: 'Strong candidate',
          created_at: '2026-02-17T10:00:00Z',
          updated_at: '2026-02-17T10:00:00Z',
        },
      }
      mockFetch(response, 201)

      const result = await client.addNote('app-1', {
        note: 'Strong candidate',
        display_name: 'AI Reviewer',
      })

      expect(result.data.note).toBe('Strong candidate')
      const { url, init } = lastFetchCall()
      expect(url).toBe(`${BASE_URL}/job-applications/app-1/notes`)
      expect(init.method).toBe('POST')
      expect(JSON.parse(init.body as string)).toEqual({
        note: 'Strong candidate',
        display_name: 'AI Reviewer',
      })
    })
  })

  describe('error handling', () => {
    it('throws HomerunApiError with message on 401', async () => {
      mockFetch({ code: 401, error: true, message: 'Invalid API key' }, 401)

      await expect(client.listVacancies()).rejects.toThrow(HomerunApiError)
      await expect(client.listVacancies()).rejects.toThrow('Invalid API key')
    })

    it('throws HomerunApiError with status code', async () => {
      mockFetch({ code: 429, error: true, message: 'Rate limit exceeded' }, 429)

      try {
        await client.listVacancies()
      } catch (error) {
        expect(error).toBeInstanceOf(HomerunApiError)
        expect((error as HomerunApiError).status).toBe(429)
      }
    })

    it('handles non-JSON error responses', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: false,
          status: 500,
          json: () => Promise.reject(new Error('not json')),
          text: () => Promise.resolve('Internal Server Error'),
        }),
      )

      await expect(client.listVacancies()).rejects.toThrow('Internal Server Error')
    })
  })
})
