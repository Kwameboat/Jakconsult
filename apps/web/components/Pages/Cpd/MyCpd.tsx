'use client'
import React, { useState } from 'react'
import Link from 'next/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowSquareOut, Certificate, ChatText, IdentificationCard, Printer, Target, Trophy } from '@phosphor-icons/react'
import { useLHSession } from '@components/Contexts/LHSessionContext'
import { useOrg } from '@components/Contexts/OrgContext'
import GeneralWrapperStyled from '@components/Objects/StyledElements/Wrappers/GeneralWrapper'
import { getUriWithOrg } from '@services/config/config'
import { getMyCpd, type MyCpd as MyCpdData } from '@services/cpd/cpd'
import { cpdProviderRegistration, DELIVERY_LABELS, formatPoints } from '@/lib/cpd'
import { coursePath } from '@/lib/seo/paths'
import { Modal } from '@/design'
import EvaluationForm from './EvaluationForm'

function Stat({ icon, label, value, children }: { icon: React.ReactNode; label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="lh-t-card bg-white rounded-2xl nice-shadow p-5 min-w-0">
      <div className="flex items-center gap-2 text-xs font-semibold text-neutral-500">
        <span className="text-lh-accent-ink">{icon}</span>
        {label}
      </div>
      <div className="mt-2 text-3xl font-bold text-neutral-900 tabular-nums">{value}</div>
      {children}
    </div>
  )
}

/** The learner's CPD record: points per year, every programme completed with
 * its certificate, and a printable transcript for licence renewal. */
export default function MyCpd({ orgslug }: { orgslug: string }) {
  const { t } = useTranslation()
  const session = useLHSession() as any
  const org = useOrg() as any
  const token = session?.data?.tokens?.access_token
  const user = session?.data?.user
  const year = String(new Date().getFullYear())

  const { data, isPending, isError } = useQuery<MyCpdData>({
    queryKey: ['cpd', 'me', org?.id],
    queryFn: () => getMyCpd(org.id, token),
    enabled: !!token && !!org?.id,
    staleTime: 30_000,
  })

  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.username || ''
  const thisYear = data?.years.find((y) => y.year === year)
  const target = data?.annual_target ?? null
  const yearPoints = thisYear?.points ?? 0
  const progress = target ? Math.min(100, Math.round((yearPoints / target) * 100)) : null
  const providerReg = cpdProviderRegistration()
  const cpdEntries = (data?.entries ?? []).filter((e) => e.is_cpd)
  const toEvaluate = cpdEntries.filter((e) => e.evaluated === false)
  const qc = useQueryClient()
  const [evaluating, setEvaluating] = useState<{ uuid: string; name: string } | null>(null)

  return (
    <GeneralWrapperStyled>
      <div className="pt-2 pb-16 space-y-8 print:space-y-4">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-lh-accent-ink">
              {t('cpd.me.eyebrow', 'Continuing Professional Development')}
            </p>
            <h1 className="mt-1 text-3xl font-bold text-neutral-900">{t('cpd.me.title', 'My CPD')}</h1>
            <p className="mt-1 text-sm text-neutral-500">
              {t('cpd.me.subtitle', 'Your CPD points and certificates from {{org}}.', { org: org?.name })}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!data || cpdEntries.length === 0}
            className="print:hidden inline-flex items-center gap-2 rounded-full bg-neutral-900 text-white px-5 py-2.5 text-sm font-semibold lh-t-btn disabled:opacity-40"
          >
            <Printer size={16} />
            {t('cpd.me.print', 'Print CPD transcript')}
          </button>
        </header>

        {/* Holder details: printed on the transcript. */}
        <section className="lh-t-card bg-white rounded-2xl nice-shadow p-5 grid gap-4 sm:grid-cols-4">
          <div className="min-w-0">
            <p className="text-xs text-neutral-400">{t('cpd.me.name', 'Name')}</p>
            <p className="font-semibold text-neutral-900 truncate">{fullName || '—'}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-neutral-400 flex items-center gap-1">
              <IdentificationCard size={13} /> {t('cpd.me.pin', 'NMC PIN')}
            </p>
            <p className="font-semibold text-neutral-900 truncate">{data?.profile.nmc_pin || '—'}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-neutral-400">{t('cpd.me.profession', 'Profession')}</p>
            <p className="font-semibold text-neutral-900 truncate">{data?.profile.profession || '—'}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-neutral-400">{t('cpd.me.facility', 'Facility')}</p>
            <p className="font-semibold text-neutral-900 truncate">
              {[data?.profile.facility, data?.profile.region].filter(Boolean).join(', ') || '—'}
            </p>
          </div>
          {data && !data.profile.nmc_pin && (
            <p className="sm:col-span-4 print:hidden text-sm rounded-xl bg-amber-50 text-amber-800 px-4 py-2.5">
              {t('cpd.me.no_pin', 'Your NMC PIN is missing, so it cannot be printed on your certificates. Ask the JAK Consult team to add it to your profile.')}
            </p>
          )}
        </section>

        <div className="grid gap-4 sm:grid-cols-3">
          <Stat icon={<Target size={15} />} label={t('cpd.me.this_year', 'Points in {{year}}', { year })} value={isPending ? '…' : formatPoints(yearPoints)}>
            {progress !== null && (
              <div className="mt-3">
                <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                  <div className="h-full rounded-full bg-lh-accent lh-t-progress" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-1.5 text-xs text-neutral-500">
                  {t('cpd.me.target', '{{points}} of {{target}} points this year', { points: formatPoints(yearPoints), target: formatPoints(target) })}
                </p>
              </div>
            )}
          </Stat>
          <Stat icon={<Trophy size={15} />} label={t('cpd.me.total', 'Total CPD points')} value={isPending ? '…' : formatPoints(data?.total_points)} />
          <Stat icon={<Certificate size={15} />} label={t('cpd.me.programmes', 'CPD programmes completed')} value={isPending ? '…' : String(cpdEntries.length)} />
        </div>

        {isError && (
          <p className="text-sm text-red-600">{t('cpd.me.error', 'Your CPD record could not be loaded. Please try again.')}</p>
        )}

        {data && data.entries.length === 0 && (
          <div className="rounded-2xl border border-dashed border-neutral-200 p-10 text-center">
            <Certificate size={32} className="mx-auto text-neutral-300" />
            <p className="mt-3 font-semibold text-neutral-800">{t('cpd.me.empty_title', 'No CPD points yet')}</p>
            <p className="mt-1 text-sm text-neutral-500">
              {t('cpd.me.empty', 'Complete a CPD programme to receive your certificate and points.')}
            </p>
            <Link href={getUriWithOrg(orgslug, '/courses')} className="print:hidden inline-block mt-4 text-sm font-semibold text-lh-accent-ink underline">
              {t('cpd.me.browse', 'Browse CPD programmes')}
            </Link>
          </div>
        )}

        {toEvaluate.length > 0 && (
          <section className="print:hidden rounded-2xl border border-amber-200 bg-amber-50 p-5" aria-labelledby="cpd-feedback">
            <h2 id="cpd-feedback" className="flex items-center gap-2 font-bold text-neutral-900">
              <ChatText size={18} className="text-amber-600" />
              {t('cpd.eval.banner_title', 'How did it go?')}
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              {t('cpd.eval.banner', 'Take two minutes to rate the programmes you completed. It helps us plan the next ones.')}
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {toEvaluate.map((e) => (
                <li key={e.user_certification_uuid}>
                  <button
                    type="button"
                    onClick={() => setEvaluating({ uuid: e.course_uuid, name: e.course_name })}
                    className="rounded-full bg-white border border-amber-300 px-4 py-1.5 text-sm font-semibold text-neutral-900 hover:bg-amber-100"
                  >
                    {t('cpd.eval.rate', { name: e.course_name, defaultValue: 'Rate “{{name}}”' })}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {evaluating && (
          <Modal
            isDialogOpen
            onOpenChange={(open: boolean) => !open && setEvaluating(null)}
            dialogTitle={t('cpd.eval.title', 'Programme evaluation')}
            dialogDescription={evaluating.name}
            minWidth="md"
            dialogContent={
              <EvaluationForm
                courseUuid={evaluating.uuid}
                token={token}
                onDone={() => {
                  setEvaluating(null)
                  qc.invalidateQueries({ queryKey: ['cpd', 'me'] })
                }}
              />
            }
          />
        )}

        {data?.years.map((y) => {
          const rows = data.entries.filter((e) => (e.issued_on.slice(0, 4) || 'Unknown') === y.year)
          return (
            <section key={y.year} aria-labelledby={`cpd-${y.year}`} className="break-inside-avoid">
              <div className="flex items-baseline justify-between mb-3">
                <h2 id={`cpd-${y.year}`} className="text-lg font-bold text-neutral-900">{y.year}</h2>
                <span className="text-sm font-semibold text-neutral-600">
                  {t('cpd.me.year_total', '{{points}} CPD points', { points: formatPoints(y.points) })}
                </span>
              </div>
              <div className="lh-t-card bg-white rounded-2xl nice-shadow divide-y divide-neutral-100 overflow-hidden">
                <div className="hidden sm:grid grid-cols-[7rem_minmax(0,1fr)_9rem_5rem_7rem] gap-4 px-5 py-2.5 text-xs font-semibold text-neutral-400 bg-neutral-50">
                  <span>{t('cpd.me.col_date', 'Completed')}</span>
                  <span>{t('cpd.me.col_programme', 'Programme')}</span>
                  <span>{t('cpd.me.col_format', 'Format')}</span>
                  <span className="text-end">{t('cpd.me.col_points', 'Points')}</span>
                  <span className="text-end print:hidden">{t('cpd.me.col_cert', 'Certificate')}</span>
                </div>
                {rows.map((e) => (
                  <div key={e.user_certification_uuid} className="grid grid-cols-[1fr_auto] sm:grid-cols-[7rem_minmax(0,1fr)_9rem_5rem_7rem] gap-x-4 gap-y-1 px-5 py-3.5 items-center text-sm">
                    <span className="text-neutral-500 tabular-nums order-3 sm:order-none">
                      {e.issued_on
                        ? new Date(`${e.issued_on}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                        : '—'}
                    </span>
                    <span className="min-w-0 order-1 sm:order-none">
                      <Link href={getUriWithOrg(orgslug, coursePath({ course_uuid: e.course_uuid }))} className="font-semibold text-neutral-900 hover:underline">
                        {e.course_name}
                      </Link>
                      {e.cpd?.programme_code && <span className="ms-2 text-xs text-neutral-400">{e.cpd.programme_code}</span>}
                    </span>
                    <span className="hidden sm:block text-neutral-500 truncate">
                      {e.cpd?.delivery_mode ? DELIVERY_LABELS[e.cpd.delivery_mode] : '—'}
                    </span>
                    <span className="text-end font-bold tabular-nums text-neutral-900 order-2 sm:order-none">
                      {e.is_cpd ? formatPoints(e.points) : <span className="text-xs font-normal text-neutral-400">{t('cpd.me.not_cpd', 'Not CPD')}</span>}
                    </span>
                    <span className="text-end print:hidden order-4 sm:order-none">
                      <Link
                        href={getUriWithOrg(orgslug, `/certificates/${e.user_certification_uuid}/verify`)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-lh-accent-ink hover:underline"
                      >
                        {t('cpd.me.view', 'View')} <ArrowSquareOut size={12} />
                      </Link>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )
        })}

        {data && cpdEntries.length > 0 && (
          <p className="text-xs text-neutral-400">
            {providerReg
              ? t('cpd.me.footer_reg', {
                  org: org?.name,
                  reg: providerReg,
                  defaultValue: 'Issued by {{org}}, an NMC-recognised CPD provider (Reg. No. {{reg}}). Each certificate can be verified online with its credential ID.',
                })
              : t('cpd.me.footer', { org: org?.name, defaultValue: 'Issued by {{org}}. Each certificate can be verified online with its credential ID.' })}
          </p>
        )}
      </div>
    </GeneralWrapperStyled>
  )
}
