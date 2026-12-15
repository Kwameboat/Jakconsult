'use client'
import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import {
  Certificate,
  ChatText,
  CheckCircle,
  DownloadSimple,
  PencilSimple,
  Printer,
  Star,
  UserPlus,
  UsersThree,
} from '@phosphor-icons/react'
import { useLHSession } from '@components/Contexts/LHSessionContext'
import { Button, buttonClass, DashPage, DashPageHeader, INPUT, Panel, SectionCard, StatCard, recipes } from '@/design'
import {
  RATING_FIELDS,
  RegisterParticipant,
  addParticipant,
  downloadEvaluations,
  getEvaluationSummary,
  getRegister,
  issueCertificates,
  setAttendance,
} from '@services/cpd/cpd'
import { cpdProviderRegistration, formatDateRange, formatPoints } from '@/lib/cpd'

const dayLabel = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', opts)

const fullName = (p: RegisterParticipant) => `${p.first_name} ${p.last_name}`.trim() || p.email

const RATING_LABELS: Record<string, string> = {
  relevance: 'Relevance to practice',
  facilitation: 'Facilitation',
  organisation: 'Organisation & venue',
  overall: 'Overall',
}

/** Dashboard → CPD records → a programme: the attendance register, certificate
 * issuing for in-person sessions, and participant evaluations. */
export default function ProgrammeRegisterClient({ orgslug, courseUuid }: { orgslug: string; courseUuid: string }) {
  const { t } = useTranslation()
  const session = useLHSession() as any
  const token = session?.data?.tokens?.access_token
  const qc = useQueryClient()
  const key = ['cpd', 'register', courseUuid]
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [email, setEmail] = useState('')

  const { data, isPending, error } = useQuery({
    queryKey: key,
    queryFn: () => getRegister(courseUuid, token),
    enabled: !!token,
  })
  const { data: evals } = useQuery({
    queryKey: ['cpd', 'evaluations', courseUuid],
    queryFn: () => getEvaluationSummary(courseUuid, token),
    enabled: !!token,
  })

  const refresh = () => qc.invalidateQueries({ queryKey: key })
  const fail = (e: any) => toast.error(e?.message || t('cpd.register.error', 'Something went wrong. Please try again.'))

  const attendance = useMutation({
    mutationFn: (v: { user_ids: number[]; session_date: string; present: boolean }) => setAttendance(courseUuid, v, token),
    // Boxes tick straight away (see `marks`); the overlay is dropped once the
    // register has been re-read, or at once if the server refuses.
    onError: fail,
    onSettled: async (_d, _e, v) => {
      await qc.invalidateQueries({ queryKey: key })
      setMarks((m) => {
        const n = { ...m }
        v.user_ids.forEach((id) => delete n[`${id}|${v.session_date}`])
        return n
      })
    },
  })
  const [marks, setMarks] = useState<Record<string, boolean>>({})
  const mark = (user_ids: number[], session_date: string, present: boolean) => {
    setMarks((m) => ({ ...m, ...Object.fromEntries(user_ids.map((id) => [`${id}|${session_date}`, present])) }))
    attendance.mutate({ user_ids, session_date, present })
  }
  const isPresent = (p: RegisterParticipant, d: string) => marks[`${p.user_id}|${d}`] ?? p.attended.includes(d)
  const enrol = useMutation({
    mutationFn: (e: string) => addParticipant(courseUuid, e, token),
    onSuccess: (r) => {
      toast.success(
        r.already_enrolled
          ? t('cpd.register.already', 'Already on the register.')
          : t('cpd.register.added', 'Added to the register.')
      )
      setEmail('')
      refresh()
    },
    onError: fail,
  })
  const issue = useMutation({
    mutationFn: (ids: number[]) => issueCertificates(courseUuid, ids, token),
    onSuccess: (r) => {
      if (r.issued.length) toast.success(t('cpd.register.issued', { count: r.issued.length, defaultValue: '{{count}} certificate(s) issued.' }))
      const already = r.skipped.filter((s) => s.reason === 'already_issued').length
      if (already) toast(t('cpd.register.skipped', { count: already, defaultValue: '{{count}} already had a certificate.' }))
      setSelected(new Set())
      refresh()
    },
    onError: fail,
  })

  const people = data?.participants ?? []
  const days = data?.session_dates ?? []
  const withoutCert = people.filter((p) => !p.certificate_uuid)
  const stats = useMemo(
    () => ({
      total: people.length,
      full: people.filter((p) => p.full_attendance).length,
      certified: people.filter((p) => p.certificate_uuid).length,
    }),
    [people]
  )

  const toggleSelect = (id: number) =>
    setSelected((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  const allSelected = withoutCert.length > 0 && withoutCert.every((p) => selected.has(p.user_id))

  const confirmIssue = (ids: number[]) => {
    if (!ids.length) return
    const msg = t('cpd.register.confirm_issue', {
      count: ids.length,
      points: formatPoints(data?.cpd?.points ?? 0),
      defaultValue: 'Issue the certificate ({{points}} CPD points) to {{count}} participant(s)? They will see it in My CPD straight away.',
    })
    if (window.confirm(msg)) issue.mutate(ids)
  }

  const printSheet = () => {
    if (!data) return
    const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
    const reg = cpdProviderRegistration()
    const cols = days.length ? days : ['']
    const rows = (people.length ? people : [])
      .map(
        (p, i) =>
          `<tr><td>${i + 1}</td><td>${esc(fullName(p))}</td><td>${esc(p.nmc_pin || '')}</td><td>${esc(p.phone || '')}</td>${cols
            .map(() => '<td class="sig"></td>')
            .join('')}</tr>`
      )
      .join('')
    const blanks = Array.from({ length: 8 }, (_, i) => `<tr><td>${people.length + i + 1}</td><td></td><td></td><td></td>${cols.map(() => '<td class="sig"></td>').join('')}</tr>`).join('')
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Sign-in sheet</title><style>
      body{font-family:Arial,sans-serif;color:#0d0e4f;margin:24px}h1{font-size:18px;margin:0}p{margin:4px 0;font-size:12px;color:#333}
      table{width:100%;border-collapse:collapse;margin-top:16px;font-size:12px}th,td{border:1px solid #888;padding:6px;text-align:left}
      th{background:#0d0e4f;color:#fff}td.sig{width:${Math.max(10, 50 / cols.length)}%}td{height:22px}
      @media print{th{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>
      <h1>${esc(data.course.name)} — Attendance sign-in sheet</h1>
      <p>${esc([data.cpd?.venue, formatDateRange(data.cpd?.start_date ?? null, data.cpd?.end_date ?? null), data.cpd ? `${formatPoints(data.cpd.points)} CPD points` : ''].filter(Boolean).join(' · '))}</p>
      ${reg ? `<p>CPD Provider Reg. No. ${esc(reg)}</p>` : ''}
      <table><thead><tr><th>#</th><th>Name</th><th>NMC PIN</th><th>Phone</th>${cols
        .map((d) => `<th>${d ? esc(dayLabel(d)) : 'Signature'}</th>`)
        .join('')}</tr></thead><tbody>${rows}${blanks}</tbody></table>
      <p style="margin-top:24px">Facilitator: ____________________________ &nbsp; Signature: ______________ &nbsp; Date: __________</p>
      <script>window.onload=()=>window.print()</script></body></html>`
    const w = window.open('', '_blank')
    if (!w) return toast.error(t('cpd.register.popup', 'Allow pop-ups to print the sheet.'))
    w.document.write(html)
    w.document.close()
  }

  if (error) {
    return (
      <DashPage>
        <p className="text-sm text-red-600">{(error as Error).message}</p>
      </DashPage>
    )
  }

  const cpd = data?.cpd
  const shortUuid = courseUuid.replace('course_', '')

  return (
    <DashPage bottom="xl">
      <DashPageHeader
        breadcrumbs={[
          { label: t('cpd.dash.nav', 'CPD records'), href: '/dash/cpd', icon: <Certificate size={14} /> },
          { label: data?.course.name ?? '…', href: `/dash/cpd/${shortUuid}` },
        ]}
        title={data?.course.name ?? t('cpd.register.title', 'Programme register')}
        subtitle={
          cpd
            ? [cpd.programme_code, t('cpd.register.points', { points: formatPoints(cpd.points), defaultValue: '{{points}} CPD points' }), cpd.venue, formatDateRange(cpd.start_date, cpd.end_date)].filter(Boolean).join(' · ')
            : t('cpd.register.no_cpd', 'This course has no CPD details yet.')
        }
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" icon={<Printer size={14} />} onClick={printSheet} disabled={!data}>
              {t('cpd.register.print', 'Print sign-in sheet')}
            </Button>
            <Link href={`/dash/courses/course/${shortUuid}/cpd`} className={buttonClass('secondary', 'md')}>
              <PencilSimple size={14} />
              {t('cpd.dash.edit', 'Edit CPD details')}
            </Link>
          </div>
        }
      />

      <div className={recipes.statGrid}>
        <StatCard icon={<UsersThree size={18} />} iconClass="bg-indigo-50 text-indigo-600" label={t('cpd.register.participants', 'Participants')} value={isPending ? null : stats.total} />
        <StatCard icon={<CheckCircle size={18} />} iconClass="bg-emerald-50 text-emerald-600" label={t('cpd.register.full', 'Attended every day')} value={isPending ? null : stats.full} />
        <StatCard icon={<Certificate size={18} />} iconClass="bg-amber-50 text-amber-600" label={t('cpd.register.certified', 'Certificates issued')} value={isPending ? null : stats.certified} />
        <StatCard icon={<Star size={18} />} iconClass="bg-rose-50 text-rose-600" label={t('cpd.register.evaluations', 'Evaluations')} value={evals ? evals.responses : null} />
      </div>

      {data && !data.certification_available && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {t('cpd.register.no_cert', 'Set up a certificate in the course’s Certification tab before issuing certificates.')}{' '}
          <Link className="font-semibold underline" href={`/dash/courses/course/${shortUuid}/certification`}>
            {t('cpd.register.open_cert', 'Open Certification tab')}
          </Link>
        </div>
      )}
      {data && days.length === 0 && (
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-600">
          {t('cpd.register.no_dates', 'Add a start date in the CPD tab to take attendance day by day.')}
        </div>
      )}

      <SectionCard
        icon={<UserPlus size={18} />}
        title={t('cpd.register.add', 'Add a participant')}
        description={t('cpd.register.add_desc', 'For walk-ins and people who paid at the venue. They need an academy account first.')}
        bodyClassName="p-5 pt-4"
      >
        <form
          className="flex flex-col sm:flex-row gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (email.trim()) enrol.mutate(email.trim())
          }}
        >
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('cpd.register.email', 'Participant’s email address')}
            className={INPUT + ' sm:max-w-sm'}
            aria-label={t('cpd.register.email', 'Participant’s email address')}
          />
          <Button variant="primary" type="submit" loading={enrol.isPending} icon={<UserPlus size={14} weight="bold" />}>
            {t('cpd.register.add_btn', 'Add to register')}
          </Button>
        </form>
      </SectionCard>

      <Panel divided>
        <div className="px-5 py-3 flex flex-wrap items-center gap-3 justify-between">
          <p className="font-semibold text-neutral-900">{t('cpd.register.register', 'Attendance register')}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!days.length || !people.some((p) => p.full_attendance && !p.certificate_uuid)}
              onClick={() => setSelected(new Set(people.filter((p) => p.full_attendance && !p.certificate_uuid).map((p) => p.user_id)))}
            >
              {t('cpd.register.select_full', 'Select full attendance')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Certificate size={14} weight="bold" />}
              disabled={!selected.size || !data?.certification_available}
              loading={issue.isPending}
              onClick={() => confirmIssue([...selected])}
            >
              {t('cpd.register.issue', { count: selected.size, defaultValue: 'Issue certificates ({{count}})' })}
            </Button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs font-semibold text-neutral-400 text-left">
                <th className="px-5 py-2 w-8">
                  <input
                    type="checkbox"
                    aria-label={t('cpd.register.select_all', 'Select everyone without a certificate')}
                    checked={allSelected}
                    disabled={!withoutCert.length}
                    onChange={() => setSelected(allSelected ? new Set() : new Set(withoutCert.map((p) => p.user_id)))}
                  />
                </th>
                <th className="py-2 pe-4">{t('cpd.register.participant', 'Participant')}</th>
                <th className="py-2 pe-4">{t('cpd.register.pin', 'NMC PIN')}</th>
                {days.map((d) => {
                  const everyone = people.length > 0 && people.every((p) => isPresent(p, d))
                  return (
                    <th key={d} className="py-2 pe-3 text-center whitespace-nowrap">
                      <div>{dayLabel(d)}</div>
                      <button
                        type="button"
                        disabled={!people.length}
                        className="mt-0.5 text-[11px] font-medium text-indigo-600 hover:underline disabled:text-neutral-300"
                        onClick={() => mark(people.map((p) => p.user_id), d, !everyone)}
                      >
                        {everyone ? t('cpd.register.clear_day', 'Clear') : t('cpd.register.all_present', 'All present')}
                      </button>
                    </th>
                  )
                })}
                <th className="py-2 pe-4">{t('cpd.register.certificate', 'Certificate')}</th>
                <th className="py-2 pe-5">{t('cpd.register.evaluation', 'Evaluation')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {!isPending && people.length === 0 && (
                <tr>
                  <td colSpan={5 + days.length} className="px-5 py-10 text-center text-neutral-500">
                    {t('cpd.register.empty', 'Nobody is enrolled yet. Participants appear here when they start the course or you add them above.')}
                  </td>
                </tr>
              )}
              {people.map((p) => (
                <tr key={p.user_id} className="align-middle">
                  <td className="px-5 py-3">
                    <input
                      type="checkbox"
                      aria-label={t('cpd.register.select', { name: fullName(p), defaultValue: 'Select {{name}}' })}
                      checked={selected.has(p.user_id)}
                      disabled={!!p.certificate_uuid}
                      onChange={() => toggleSelect(p.user_id)}
                    />
                  </td>
                  <td className="py-3 pe-4 min-w-[12rem]">
                    <p className="font-semibold text-neutral-900">{fullName(p)}</p>
                    <p className="text-xs text-neutral-500 truncate">{[p.profession, p.facility, p.phone].filter(Boolean).join(' · ') || p.email}</p>
                  </td>
                  <td className="py-3 pe-4 text-neutral-700 whitespace-nowrap">{p.nmc_pin || <span className="text-amber-600">{t('cpd.register.no_pin', 'Missing')}</span>}</td>
                  {days.map((d) => (
                    <td key={d} className="py-3 pe-3 text-center">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-emerald-600"
                        aria-label={`${fullName(p)} — ${dayLabel(d)}`}
                        checked={isPresent(p, d)}
                        onChange={(e) => mark([p.user_id], d, e.target.checked)}
                      />
                    </td>
                  ))}
                  <td className="py-3 pe-4 whitespace-nowrap">
                    {p.certificate_uuid ? (
                      <Link href={`/certificates/${p.certificate_uuid}/verify`} target="_blank" className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 hover:underline">
                        {t('cpd.register.issued_pill', 'Issued')}
                      </Link>
                    ) : p.full_attendance || p.completed_online ? (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">{t('cpd.register.ready', 'Ready to issue')}</span>
                    ) : (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-500">{t('cpd.register.pending', 'Not yet')}</span>
                    )}
                  </td>
                  <td className="py-3 pe-5 text-neutral-600 whitespace-nowrap">
                    {p.evaluated ? t('cpd.register.evaluated', 'Submitted') : p.certificate_uuid ? t('cpd.register.awaiting', 'Awaiting') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <SectionCard
        icon={<ChatText size={18} />}
        title={t('cpd.eval.summary', 'Participant evaluations')}
        description={t('cpd.eval.summary_desc', 'Anonymous feedback from participants who completed the programme, for your NMC programme report.')}
        actions={
          <Button
            variant="secondary"
            size="sm"
            icon={<DownloadSimple size={14} />}
            disabled={!evals?.responses}
            onClick={() => downloadEvaluations(courseUuid, token).catch(fail)}
          >
            {t('cpd.dash.download', 'Download CSV')}
          </Button>
        }
        bodyClassName="p-5 pt-4"
      >
        {!evals?.responses ? (
          <p className="text-sm text-neutral-500">{t('cpd.eval.none', 'No evaluations yet. Participants are asked for feedback in My CPD once their certificate is issued.')}</p>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              {RATING_FIELDS.map((f) => {
                const v = evals.averages[f] ?? 0
                return (
                  <div key={f}>
                    <div className="flex justify-between text-sm">
                      <span className="text-neutral-700">{t(`cpd.eval.${f}`, RATING_LABELS[f])}</span>
                      <span className="font-semibold tabular-nums text-neutral-900">{v.toFixed(1)} / 5</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-neutral-100 overflow-hidden">
                      <div className="h-full rounded-full bg-[#0d0e4f]" style={{ width: `${(v / 5) * 100}%` }} />
                    </div>
                  </div>
                )
              })}
              <p className="text-sm text-neutral-600 pt-1">
                {t('cpd.eval.recommend_rate', {
                  pct: Math.round((evals.recommend_rate ?? 0) * 100),
                  n: evals.responses,
                  defaultValue: '{{pct}}% would recommend this programme ({{n}} responses).',
                })}
              </p>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {evals.comments.length === 0 && <p className="text-sm text-neutral-500">{t('cpd.eval.no_comments', 'No written comments.')}</p>}
              {evals.comments.map((c, i) => (
                <blockquote key={i} className="rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-700">
                  “{c.text}”
                  <footer className="mt-1 text-xs text-neutral-400">
                    {c.date} · {t('cpd.eval.rated', { n: c.overall, defaultValue: 'rated {{n}}/5' })}
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        )}
      </SectionCard>
    </DashPage>
  )
}
