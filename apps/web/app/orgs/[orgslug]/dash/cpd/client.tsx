'use client'
import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import { BookOpen, Certificate, DownloadSimple, PencilSimple, UsersThree } from '@phosphor-icons/react'
import { useLHSession } from '@components/Contexts/LHSessionContext'
import { Button, DashPage, DashPageHeader, FieldLabel, INPUT, Panel, SectionCard, StatCard, recipes } from '@/design'
import { getAllOrgCourses } from '@services/courses/courses'
import { downloadCpdReport } from '@services/cpd/cpd'
import { courseCpd, cpdProviderRegistration, DELIVERY_LABELS, formatCedis, formatDateRange, formatPoints } from '@/lib/cpd'

/** Dashboard → CPD records: the org's CPD programmes and the participant
 * report (names, NMC PINs, points) kept for the Nursing and Midwifery Council. */
export default function CpdDashClient({ orgId, orgslug }: { orgId: number; orgslug: string }) {
  const { t } = useTranslation()
  const session = useLHSession() as any
  const token = session?.data?.tokens?.access_token
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [courseUuid, setCourseUuid] = useState('')
  const [downloading, setDownloading] = useState(false)

  const { data: courses, isPending } = useQuery({
    queryKey: ['cpd', 'dash', 'courses', orgslug],
    queryFn: () => getAllOrgCourses(orgslug, token, true),
    enabled: !!token,
    staleTime: 30_000,
  })

  const programmes = useMemo(
    () => (Array.isArray(courses) ? courses : []).map((c: any) => ({ course: c, cpd: courseCpd(c) })).filter((p) => p.cpd),
    [courses]
  )
  const openCount = programmes.filter((p) => p.cpd!.registration_open).length
  const providerReg = cpdProviderRegistration()

  const download = async () => {
    if (from && to && to < from) {
      toast.error(t('cpd.dash.range_invalid', 'The end date must be on or after the start date.'))
      return
    }
    setDownloading(true)
    try {
      await downloadCpdReport(orgId, token, { from, to, course_uuid: courseUuid })
    } catch (e: any) {
      toast.error(e?.message || t('cpd.dash.download_failed', 'The report could not be downloaded.'))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <DashPage bottom="xl">
      <DashPageHeader
        breadcrumbs={[{ label: t('cpd.dash.nav', 'CPD records'), href: '/dash/cpd', icon: <Certificate size={14} /> }]}
        title={t('cpd.dash.title', 'CPD records')}
        subtitle={
          providerReg
            ? t('cpd.dash.subtitle_reg', {
                reg: providerReg,
                defaultValue: 'Programmes that award CPD points, and the participant report for the NMC. Provider Reg. No. {{reg}}.',
              })
            : t('cpd.dash.subtitle', 'Programmes that award CPD points, and the participant report for the NMC.')
        }
      />

      <div className={recipes.statGrid}>
        <StatCard icon={<Certificate size={18} />} iconClass="bg-indigo-50 text-indigo-600" label={t('cpd.dash.programmes', 'CPD programmes')} value={isPending ? null : programmes.length} />
        <StatCard icon={<UsersThree size={18} />} iconClass="bg-emerald-50 text-emerald-600" label={t('cpd.dash.open', 'Open for registration')} value={isPending ? null : openCount} />
      </div>

      <SectionCard
        icon={<DownloadSimple size={18} />}
        title={t('cpd.dash.report', 'Participant report')}
        description={t(
          'cpd.dash.report_desc',
          'One row per certificate issued: programme, CPD points, participant name, email, NMC PIN, profession, phone, facility and region. Opens in Excel or Google Sheets.'
        )}
        bodyClassName="p-5 pt-4"
      >
        <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-end">
          <label className="block min-w-0">
            <FieldLabel>{t('cpd.dash.programme', 'Programme')}</FieldLabel>
            <select value={courseUuid} onChange={(e) => setCourseUuid(e.target.value)} className={INPUT}>
              <option value="">{t('cpd.dash.all_programmes', 'All programmes')}</option>
              {programmes.map(({ course }) => (
                <option key={course.course_uuid} value={course.course_uuid}>
                  {course.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <FieldLabel>{t('cpd.dash.from', 'Completed from')}</FieldLabel>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={INPUT} />
          </label>
          <label className="block">
            <FieldLabel>{t('cpd.dash.to', 'to')}</FieldLabel>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={INPUT} />
          </label>
          <Button variant="primary" icon={<DownloadSimple size={14} weight="bold" />} loading={downloading} onClick={download}>
            {t('cpd.dash.download', 'Download CSV')}
          </Button>
        </div>
      </SectionCard>

      <Panel divided>
        <div className="px-5 py-3 text-xs font-semibold text-neutral-400 hidden md:grid grid-cols-[minmax(0,2fr)_5rem_8rem_minmax(0,1.3fr)_6rem_7rem_2.5rem] gap-4">
          <span>{t('cpd.dash.programme_hint', 'Programme (open for register)')}</span>
          <span className="text-end">{t('cpd.dash.points', 'Points')}</span>
          <span>{t('cpd.dash.format', 'Format')}</span>
          <span>{t('cpd.dash.dates', 'Dates')}</span>
          <span>{t('cpd.dash.fee', 'Fee')}</span>
          <span>{t('cpd.dash.status', 'Status')}</span>
          <span />
        </div>
        {!isPending && programmes.length === 0 && (
          <div className="px-5 py-10 text-center">
            <BookOpen size={28} className="mx-auto text-neutral-300" />
            <p className="mt-2 font-semibold text-neutral-800">{t('cpd.dash.empty_title', 'No CPD programmes yet')}</p>
            <p className="mt-1 text-sm text-neutral-500">
              {t('cpd.dash.empty', 'Open a course in the editor, go to the CPD tab and turn on “This course is a CPD programme”.')}
            </p>
          </div>
        )}
        {programmes.map(({ course, cpd }) => (
          <div
            key={course.course_uuid}
            className="px-5 py-3.5 grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,2fr)_5rem_8rem_minmax(0,1.3fr)_6rem_7rem_2.5rem] gap-x-4 gap-y-1 items-center text-sm"
          >
            <div className="min-w-0">
              <Link
                href={`/dash/cpd/${course.course_uuid.replace('course_', '')}`}
                className="block font-semibold text-neutral-900 truncate hover:underline"
                title={t('cpd.dash.open_register', 'Open register, certificates and evaluations')}
              >
                {course.name}
              </Link>
              {cpd!.programme_code && <p className="text-xs text-neutral-400">{cpd!.programme_code}</p>}
            </div>
            <span className="md:text-end font-bold tabular-nums text-neutral-900">{formatPoints(cpd!.points)}</span>
            <span className="hidden md:block text-neutral-600 truncate">{cpd!.delivery_mode ? DELIVERY_LABELS[cpd!.delivery_mode] : '—'}</span>
            <span className="hidden md:block text-neutral-600 truncate">{formatDateRange(cpd!.start_date, cpd!.end_date) || '—'}</span>
            <span className="hidden md:block text-neutral-600">{formatCedis(cpd!.fee_ghs) || '—'}</span>
            <span className="hidden md:block">
              <span
                className={
                  'text-[11px] font-semibold px-2 py-0.5 rounded-full ' +
                  (cpd!.registration_open ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-100 text-neutral-500')
                }
              >
                {cpd!.registration_open ? t('cpd.course.open', 'Registration open') : t('cpd.course.closed', 'Registration closed')}
              </span>
            </span>
            <Link
              href={`/dash/courses/course/${course.course_uuid.replace('course_', '')}/cpd`}
              aria-label={t('cpd.dash.edit', 'Edit CPD details')}
              title={t('cpd.dash.edit', 'Edit CPD details')}
              className="hidden md:inline-flex justify-center text-neutral-400 hover:text-neutral-900"
            >
              <PencilSimple size={16} />
            </Link>
          </div>
        ))}
      </Panel>
    </DashPage>
  )
}
