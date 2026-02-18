import { z } from 'zod/v4'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { HomerunApiError, type HomerunClient } from './homerun-client'
import { extractTextFromUrl } from './file-extractor'

function formatError(error: unknown): { content: { type: 'text'; text: string }[]; isError: true } {
  if (error instanceof HomerunApiError) {
    const messages: Record<number, string> = {
      401: 'Authentication failed — check your Homerun API key.',
      402: 'Your Homerun plan does not include API access.',
      403: 'Your API key lacks the required scope for this action.',
      404: 'Resource not found.',
      429: 'Rate limit exceeded — Homerun allows 60 requests per minute. Wait and retry.',
    }
    const text = messages[error.status] ?? `Homerun API error (${error.status}): ${error.message}`
    return { content: [{ type: 'text', text }], isError: true }
  }

  const text = error instanceof Error ? error.message : 'An unexpected error occurred.'
  return { content: [{ type: 'text', text }], isError: true }
}

export function registerTools({ server, client }: { server: McpServer; client: HomerunClient }): void {
  server.registerTool(
    'list_vacancies',
    {
      title: 'List Vacancies',
      description:
        'List job openings in Homerun. Returns vacancies with title, status, location, department, and employment type. Supports filtering by status and pagination.',
      inputSchema: {
        status: z.enum(['draft', 'private', 'public']).optional().describe('Filter by vacancy status'),
        page: z.number().int().min(1).optional().describe('Page number (starts at 1)'),
        per_page: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe('Results per page (1-100, default 15)'),
      },
    },
    async ({ status, page, per_page }) => {
      try {
        const result = await client.listVacancies({
          status,
          page,
          perPage: per_page,
        })
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] }
      } catch (error) {
        return formatError(error)
      }
    },
  )

  server.registerTool(
    'get_vacancy',
    {
      title: 'Get Vacancy',
      description:
        'Get full details of a specific vacancy including description, hiring stages, location, department, and remote status.',
      inputSchema: {
        vacancy_id: z.string().describe('The vacancy ID'),
        include: z
          .array(z.enum(['location', 'department', 'stages', 'total_candidate_count', 'page_content']))
          .optional()
          .describe('Related data to include in the response'),
      },
    },
    async ({ vacancy_id, include }) => {
      try {
        const result = await client.getVacancy(vacancy_id, { include })
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] }
      } catch (error) {
        return formatError(error)
      }
    },
  )

  server.registerTool(
    'list_applications',
    {
      title: 'List Applications',
      description:
        'Search and filter job applications in Homerun. Returns applications with candidate name, email, stage, rating, and applied date. Supports filtering by vacancy, stage, hired status, and disqualification.',
      inputSchema: {
        vacancy_id: z.string().optional().describe('Filter by vacancy ID'),
        stage: z.string().optional().describe('Filter by stage name (vacancy-specific)'),
        hired_after: z
          .string()
          .optional()
          .describe('Filter for applications hired after this date (YYYY-MM-DD)'),
        disqualified: z.boolean().optional().describe('Filter by disqualification status'),
        page: z.number().int().min(1).optional().describe('Page number (starts at 1)'),
        per_page: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe('Results per page (1-100, default 15)'),
      },
    },
    async ({ vacancy_id, stage, hired_after, disqualified, page, per_page }) => {
      try {
        const result = await client.listApplications({
          vacancy_id,
          stage,
          hired_after,
          disqualified,
          page,
          perPage: per_page,
        })
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] }
      } catch (error) {
        return formatError(error)
      }
    },
  )

  server.registerTool(
    'get_application',
    {
      title: 'Get Application',
      description:
        'Get full details of a specific job application including candidate profile, social links, custom data, notes, files, and optionally related data like vacancy, sources, and question answers.',
      inputSchema: {
        application_id: z.string().describe('The application ID'),
        include: z
          .array(z.enum(['notes', 'sources', 'vacancy', 'disqualificationReason', 'questionAnswers']))
          .optional()
          .describe('Related data to include in the response'),
      },
    },
    async ({ application_id, include }) => {
      try {
        const result = await client.getApplication(application_id, { include })
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] }
      } catch (error) {
        return formatError(error)
      }
    },
  )

  server.registerTool(
    'add_note',
    {
      title: 'Add Note',
      description:
        'Add a review note to a job application. Use this to record observations, assessments, or comments about a candidate.',
      inputSchema: {
        application_id: z.string().describe('The application ID to add the note to'),
        note: z.string().describe('The note content (supports plain text)'),
        display_name: z.string().describe('Name to display as the note author'),
        is_sensitive: z
          .boolean()
          .optional()
          .describe('Mark the note as sensitive (hidden by default in Homerun UI)'),
      },
    },
    async ({ application_id, note, display_name, is_sensitive }) => {
      try {
        const result = await client.addNote(application_id, {
          note,
          display_name,
          is_sensitive,
        })
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] }
      } catch (error) {
        return formatError(error)
      }
    },
  )

  server.registerTool(
    'download_file',
    {
      title: 'Download File',
      description:
        "Download and extract text content from a candidate's file (CV, cover letter, etc.). Use after get_application to read files listed in the application. Supports PDF, DOCX, and plain text.",
      inputSchema: {
        application_id: z.string().describe('The application ID containing the file'),
        file_name: z.string().describe("Exact filename from the application's file list"),
      },
    },
    async ({ application_id, file_name }) => {
      try {
        const { data: application } = await client.getApplication(application_id)

        if (!application.files || application.files.length === 0) {
          return {
            content: [{ type: 'text', text: 'This application has no files attached.' }],
            isError: true,
          }
        }

        const file = application.files.find((f) => f.name === file_name)

        if (!file) {
          const available = application.files.map((f) => f.name).join(', ')
          return {
            content: [{ type: 'text', text: `File "${file_name}" not found. Available files: ${available}` }],
            isError: true,
          }
        }

        const text = await extractTextFromUrl({ url: file.temporary_download_url, fileName: file.name })
        return { content: [{ type: 'text', text: `--- ${file.name} ---\n\n${text}` }] }
      } catch (error) {
        return formatError(error)
      }
    },
  )
}
