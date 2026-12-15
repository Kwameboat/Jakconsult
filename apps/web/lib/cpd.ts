// Continuing Professional Development (CPD) helpers shared by the course page,
// course editor, certificates and the My CPD page.
//
// A course is a CPD programme when `course.extra_metadata.cpd` is set (the API
// validates it, see apps/api/src/services/cpd/cpd.py).
import { getConfig } from '@services/config/config'

export type CpdDeliveryMode = '' | 'in_person' | 'online' | 'blended'

export interface CpdDetails {
  points: number
  delivery_mode: CpdDeliveryMode
  venue: string
  start_date: string | null
  end_date: string | null
  fee_ghs: number | null
  eligibility: string
  programme_code: string
  registration_open: boolean
}

export const EMPTY_CPD: CpdDetails = {
  points: 0,
  delivery_mode: '',
  venue: '',
  start_date: null,
  end_date: null,
  fee_ghs: null,
  eligibility: '',
  programme_code: '',
  registration_open: true,
}

export const DELIVERY_LABELS: Record<Exclude<CpdDeliveryMode, ''>, string> = {
  in_person: 'In person',
  online: 'Online',
  blended: 'Blended (online + in person)',
}

/** The course's CPD details, or null when it is not a CPD programme. */
export function courseCpd(course: any): CpdDetails | null {
  const raw = course?.extra_metadata?.cpd
  if (!raw || typeof raw !== 'object') return null
  return { ...EMPTY_CPD, ...raw }
}

/** The provider's NMC CPD registration number, printed on CPD certificates.
 * Set NEXT_PUBLIC_CPD_PROVIDER_REG (e.g. NMC/CPD-26/030); empty hides it. */
export function cpdProviderRegistration(): string {
  return getConfig('NEXT_PUBLIC_CPD_PROVIDER_REG') || process.env.NEXT_PUBLIC_CPD_PROVIDER_REG || ''
}

export function formatPoints(points: number | null | undefined): string {
  const n = Number(points || 0)
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

export function formatCedis(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return ''
  if (amount === 0) return 'Free'
  return `GH₵ ${amount.toLocaleString('en-GH', { maximumFractionDigits: 2 })}`
}

export function formatDateRange(start: string | null, end: string | null): string {
  const fmt = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  if (start && end && start !== end) return `${fmt(start)} – ${fmt(end)}`
  if (start) return fmt(start)
  if (end) return fmt(end)
  return ''
}
