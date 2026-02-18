import type {
  CreateNoteInput,
  HomerunErrorResponse,
  JobApplication,
  NoteResponse,
  PaginatedResponse,
  Vacancy,
  VacancyStatus,
} from './types'

const BASE_URL = 'https://api.homerun.co/v2'

export class HomerunApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'HomerunApiError'
  }
}

export type ListVacanciesParams = {
  status?: VacancyStatus | undefined
  page?: number | undefined
  perPage?: number | undefined
}

export type ListApplicationsParams = {
  vacancy_id?: string | undefined
  stage?: string | undefined
  hired_after?: string | undefined
  disqualified?: boolean | undefined
  page?: number | undefined
  perPage?: number | undefined
}

export type GetApplicationParams = {
  include?: ('notes' | 'sources' | 'vacancy' | 'disqualificationReason' | 'questionAnswers')[] | undefined
}

export type GetVacancyParams = {
  include?: ('location' | 'department' | 'stages' | 'total_candidate_count' | 'page_content')[] | undefined
}

export class HomerunClient {
  private readonly apiKey: string

  constructor({ apiKey }: { apiKey: string }) {
    this.apiKey = apiKey
  }

  async listVacancies(params?: ListVacanciesParams): Promise<PaginatedResponse<Vacancy>> {
    const query = new URLSearchParams()
    if (params?.status) query.set('filter[status]', params.status)
    if (params?.page) query.set('page', String(params.page))
    if (params?.perPage) query.set('perPage', String(params.perPage))

    return this.request<PaginatedResponse<Vacancy>>(`/vacancies?${query.toString()}`)
  }

  async getVacancy(vacancyId: string, params?: GetVacancyParams): Promise<{ data: Vacancy }> {
    const query = new URLSearchParams()
    if (params?.include) {
      for (const inc of params.include) {
        query.append('include[]', inc)
      }
    }

    return this.request<{ data: Vacancy }>(`/vacancies/${encodeURIComponent(vacancyId)}?${query.toString()}`)
  }

  async listApplications(params?: ListApplicationsParams): Promise<PaginatedResponse<JobApplication>> {
    const query = new URLSearchParams()
    if (params?.vacancy_id) query.set('filter[vacancy_id]', params.vacancy_id)
    if (params?.stage) query.set('filter[stage]', params.stage)
    if (params?.hired_after) query.set('filter[hired_after]', params.hired_after)
    if (params?.disqualified !== undefined) query.set('filter[disqualified]', String(params.disqualified))
    if (params?.page) query.set('page', String(params.page))
    if (params?.perPage) query.set('perPage', String(params.perPage))

    return this.request<PaginatedResponse<JobApplication>>(`/job-applications?${query.toString()}`)
  }

  async getApplication(
    applicationId: string,
    params?: GetApplicationParams,
  ): Promise<{ data: JobApplication }> {
    const query = new URLSearchParams()
    if (params?.include) {
      for (const inc of params.include) {
        query.append('include[]', inc)
      }
    }

    return this.request<{ data: JobApplication }>(
      `/job-applications/${encodeURIComponent(applicationId)}?${query.toString()}`,
    )
  }

  async addNote(applicationId: string, input: CreateNoteInput): Promise<NoteResponse> {
    return this.request<NoteResponse>(`/job-applications/${encodeURIComponent(applicationId)}/notes`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const url = `${BASE_URL}${path}`
    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...init?.headers,
      },
    })

    if (!response.ok) {
      const body = await response.text()
      let message: string
      try {
        const parsed = JSON.parse(body) as HomerunErrorResponse
        message = parsed.message
      } catch {
        message = body || `HTTP ${response.status}`
      }
      throw new HomerunApiError(response.status, message)
    }

    return response.json() as Promise<T>
  }
}
