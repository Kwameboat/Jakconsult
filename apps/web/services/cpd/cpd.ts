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
  a.download = `cpd-participants${params.from ? `-${params.from}` : ''}${params.to ? `-to-${params.to}` : ''}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
