import { getAPIUrl } from '@services/config/config'
import { RequestBodyWithAuthHeader, errorHandling } from '@services/utils/ts/requests'
import type { CpdDetails } from '@/lib/cpd'

export interface CpdEntry {
  course_uuid: string
  course_name: string
  thumbnail_image: string | null
  user_certification_uuid: string
  issued_on: string
  points: number
  is_cpd: boolean
  cpd: CpdDetails | null
  evaluated?: boolean
}

export interface MyCpd {
  profile: { profession: string; nmc_pin: string; phone: string; facility: string; region: string }
  annual_target: number | null
  total_points: number
  years: { year: string; points: number; programmes: number }[]
  entries: CpdEntry[]
}

export async function getMyCpd(orgId: number, accessToken: string): Promise<MyCpd> {
  const res = await fetch(`${getAPIUrl()}cpd/me?org_id=${orgId}`, RequestBodyWithAuthHeader('GET', null, null, accessToken))
  return errorHandling(res)
}

/** Download the NMC participant report (CSV) for an organization. Admins only. */
export async function downloadCpdReport(
  orgId: number,
  accessToken: string,
  params: { from?: string; to?: string; course_uuid?: string } = {}
): Promise<void> {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => !!v) as [string, string][]).toString()
  const res = await fetch(
    `${getAPIUrl()}cpd/org/${orgId}/report.csv${qs ? `?${qs}` : ''}`,
    RequestBodyWithAuthHeader('GET', null, null, accessToken)
  )
  await saveBlob(res, `cpd-participants${params.from ? `-${params.from}` : ''}${params.to ? `-to-${params.to}` : ''}.csv`)
}

async function saveBlob(res: Response, filename: string): Promise<void> {
  if (!res.ok) {
    let detail = `Download failed (${res.status})`
    try {
      detail = (await res.json())?.detail || detail
    } catch {}
    throw new Error(detail)
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** Raise the API's `detail` message on failure, else return the JSON body. */
async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const body = await res.json()
      detail = typeof body?.detail === 'string' ? body.detail : detail
    } catch {}
    throw new Error(detail)
  }
  return res.json()
}

const enc = encodeURIComponent

// ── Attendance register (course editors) ───────────────────────────────────

export interface RegisterParticipant {
  user_id: number
  user_uuid: string
  first_name: string
  last_name: string
  email: string
  profession: string
  nmc_pin: string
  phone: string
  facility: string
  region: string
  enrolled_on: string | null
  completed_online: boolean
  attended: string[]
  full_attendance: boolean
  certificate_uuid: string | null
  evaluated: boolean
}

export interface ProgrammeRegister {
  course: { course_uuid: string; name: string; org_id: number }
  cpd: CpdDetails | null
  session_dates: string[]
  certification_available: boolean
  participants: RegisterParticipant[]
}

export async function getRegister(courseUuid: string, token: string): Promise<ProgrammeRegister> {
  return json(await fetch(`${getAPIUrl()}cpd/courses/${enc(courseUuid)}/register`, RequestBodyWithAuthHeader('GET', null, null, token)))
}

export async function setAttendance(
  courseUuid: string,
  body: { user_ids: number[]; session_date: string; present: boolean },
  token: string
): Promise<{ changed: number }> {
  return json(
    await fetch(`${getAPIUrl()}cpd/courses/${enc(courseUuid)}/register/attendance`, RequestBodyWithAuthHeader('PUT', body, null, token))
  )
}

export async function addParticipant(
  courseUuid: string,
  email: string,
  token: string
): Promise<{ user_id: number; already_enrolled: boolean }> {
  return json(
    await fetch(
      `${getAPIUrl()}cpd/courses/${enc(courseUuid)}/register/participants`,
      RequestBodyWithAuthHeader('POST', { email }, null, token)
    )
  )
}

export async function issueCertificates(
  courseUuid: string,
  userIds: number[],
  token: string
): Promise<{ issued: { user_id: number; certificate_uuid: string }[]; skipped: { user_id: number; reason: string }[] }> {
  return json(
    await fetch(
      `${getAPIUrl()}cpd/courses/${enc(courseUuid)}/register/certificates`,
      RequestBodyWithAuthHeader('POST', { user_ids: userIds }, null, token)
    )
  )
}

// ── Programme evaluations ──────────────────────────────────────────────────

export const RATING_FIELDS = ['relevance', 'facilitation', 'organisation', 'overall'] as const
export type RatingField = (typeof RATING_FIELDS)[number]

export interface Evaluation {
  relevance: number
  facilitation: number
  organisation: number
  overall: number
  would_recommend: boolean
  comments: string
  update_date?: string
}

export interface EvaluationSummary {
  course: { course_uuid: string; name: string }
  responses: number
  averages: Record<RatingField, number | null>
  recommend_rate: number | null
  comments: { text: string; overall: number; date: string }[]
}

export async function getMyEvaluation(courseUuid: string, token: string): Promise<Evaluation | null> {
  return json(await fetch(`${getAPIUrl()}cpd/courses/${enc(courseUuid)}/evaluation`, RequestBodyWithAuthHeader('GET', null, null, token)))
}

export async function submitEvaluation(courseUuid: string, body: Evaluation, token: string): Promise<Evaluation> {
  return json(
    await fetch(`${getAPIUrl()}cpd/courses/${enc(courseUuid)}/evaluation`, RequestBodyWithAuthHeader('PUT', body, null, token))
  )
}

export async function getEvaluationSummary(courseUuid: string, token: string): Promise<EvaluationSummary> {
  return json(await fetch(`${getAPIUrl()}cpd/courses/${enc(courseUuid)}/evaluations`, RequestBodyWithAuthHeader('GET', null, null, token)))
}

export async function downloadEvaluations(courseUuid: string, token: string): Promise<void> {
  const res = await fetch(`${getAPIUrl()}cpd/courses/${enc(courseUuid)}/evaluations.csv`, RequestBodyWithAuthHeader('GET', null, null, token))
  await saveBlob(res, `evaluations-${courseUuid.replace('course_', '').slice(0, 8)}.csv`)
}
