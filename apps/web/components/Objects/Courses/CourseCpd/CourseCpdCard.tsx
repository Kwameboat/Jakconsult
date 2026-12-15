'use client'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarBlank, Certificate, IdentificationBadge, Laptop, MapPin, Money, UsersThree } from '@phosphor-icons/react'
import { courseCpd, cpdProviderRegistration, DELIVERY_LABELS, formatCedis, formatDateRange, formatPoints } from '@/lib/cpd'

/** The CPD facts of a programme (points, format, venue, dates, fee,
 * eligibility) in the course page's side column. Nothing for other courses. */
export default function CourseCpdCard({ course }: { course: any }) {
  const { t } = useTranslation()
  const cpd = courseCpd(course)
  if (!cpd) return null

  const providerReg = cpdProviderRegistration()
  const dates = formatDateRange(cpd.start_date, cpd.end_date)
  const fee = formatCedis(cpd.fee_ghs)
  const rows: { icon: React.ReactNode; label: string; value: string }[] = []
  if (cpd.delivery_mode)
    rows.push({ icon: <Laptop size={16} />, label: t('cpd.course.format', 'Format'), value: DELIVERY_LABELS[cpd.delivery_mode] })
  if (cpd.venue) rows.push({ icon: <MapPin size={16} />, label: t('cpd.course.venue', 'Venue'), value: cpd.venue })
  if (dates) rows.push({ icon: <CalendarBlank size={16} />, label: t('cpd.course.dates', 'Dates'), value: dates })
  if (fee) rows.push({ icon: <Money size={16} />, label: t('cpd.course.fee', 'Fee'), value: fee })
  if (cpd.eligibility) rows.push({ icon: <UsersThree size={16} />, label: t('cpd.course.eligibility', 'Who can attend'), value: cpd.eligibility })
  if (cpd.programme_code)
    rows.push({ icon: <IdentificationBadge size={16} />, label: t('cpd.course.code', 'Programme code'), value: cpd.programme_code })

  return (
    <section aria-labelledby="course-cpd" className="lh-t-card bg-white rounded-2xl nice-shadow p-4">
      <div className="flex items-center justify-between gap-3">
        <p id="course-cpd" className="text-xs font-semibold text-neutral-400">
          {t('cpd.course.title', 'CPD programme')}
        </p>
        <span
          className={
            'text-[11px] font-semibold px-2 py-0.5 rounded-full ' +
            (cpd.registration_open ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-100 text-neutral-500')
          }
        >
          {cpd.registration_open ? t('cpd.course.open', 'Registration open') : t('cpd.course.closed', 'Registration closed')}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <div className="size-11 shrink-0 rounded-xl bg-lh-accent-soft text-lh-accent-ink flex items-center justify-center">
          <Certificate size={22} weight="duotone" />
        </div>
        <div className="min-w-0">
          <div className="text-2xl font-bold text-neutral-900 leading-none">{formatPoints(cpd.points)}</div>
          <div className="text-xs text-neutral-500 mt-1">{t('cpd.course.points_label', 'CPD points on completion')}</div>
        </div>
      </div>

      {rows.length > 0 && (
        <dl className="mt-4 space-y-2.5">
          {rows.map((r) => (
            <div key={r.label} className="flex gap-2.5 text-sm">
              <dt className="text-neutral-400 pt-0.5" aria-label={r.label} title={r.label}>
                {r.icon}
              </dt>
              <dd className="min-w-0 text-neutral-700 break-words">{r.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {providerReg && (
        <p className="mt-4 pt-3 border-t border-neutral-100 text-[11px] leading-snug text-neutral-500">
          {t('cpd.course.provider', {
            reg: providerReg,
            defaultValue: 'Run by an NMC-recognised CPD provider (Reg. No. {{reg}}).',
          })}
        </p>
      )}
    </section>
  )
}
