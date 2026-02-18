// Homerun API v2 response types
// Isolated from MCP and Fastify — pure data shapes

// --- Pagination ---

export type PaginationMeta = {
  current_page: number
  from: number | null
  last_page: number
  per_page: number
  to: number | null
  total: number
}

export type PaginatedResponse<T> = {
  data: T[]
  meta: PaginationMeta
}

// --- Vacancies ---

export type VacancyStatus = 'draft' | 'private' | 'public'

export type VacancyLocationType = 'on-site' | 'remote' | 'hybrid'

export type VacancyLocation = {
  name: string | null
  country: string | null
  address: string | null
  postal_code: string | null
  city: string | null
  region: string | null
}

export type VacancyDepartment = {
  name: string
}

export type VacancyStage = {
  name: string
}

export type Vacancy = {
  id: string
  title: string
  description: string | null
  status: VacancyStatus
  type: string | null
  location_type: VacancyLocationType | null
  application_form_url: string | null
  job_url: string | null
  expires_at: string | null
  created_at: string
  location: VacancyLocation | null
  department: VacancyDepartment | null
  stages: VacancyStage[] | null
  total_candidate_count: number | null
  page_content: string | null
}

// --- Job Applications ---

export type PersonalInfo = {
  first_name: string
  last_name: string
  email: string
  phone_number: string | null
  city: string | null
  country: string | null
  date_of_birth: string | null
  photo: string | null
}

export type ApplicationNote = {
  display_name: string
  is_sensitive: boolean
  note: string
  created_at: string
  updated_at: string
}

export type ApplicationFile = {
  name: string
  type: string
  temporary_download_url: string
}

export type QuestionAnswer = {
  language: string
  original_question: string
  original_question_type: string
  answer: unknown
}

export type JobApplication = {
  id: string
  rating: number
  total_votes: number
  sourced: boolean
  disqualified: boolean
  created_at: string
  hired_at: string | null
  first_reply_at: string | null
  retention_period_ends_at: string | null
  homerun_url: string | null
  vacancy_id: string | null
  personal_info: PersonalInfo
  education: string | null
  experience: string | null
  pronouns: string | null
  skype: string | null
  facebook: string | null
  twitter: string | null
  linkedin: string | null
  github: string | null
  website: string | null
  assignment: string | null
  custom_data: Record<string, unknown> | null
  stage: { name: string } | null
  sources: { name: string }[] | null
  disqualification_reason: { name: string } | null
  question_answers: QuestionAnswer[] | null
  notes: ApplicationNote[] | null
  files: ApplicationFile[] | null
}

// --- Notes ---

export type CreateNoteInput = {
  note: string
  display_name: string
  is_sensitive?: boolean | undefined
}

export type NoteResponse = {
  data: ApplicationNote
}

// --- Errors ---

export type HomerunErrorResponse = {
  code: number
  error: boolean
  message: string
}
