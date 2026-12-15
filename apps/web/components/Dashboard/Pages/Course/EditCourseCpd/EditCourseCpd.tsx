'use client'
import React, { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Certificate, ClipboardText } from '@phosphor-icons/react'
import { Switch } from '@components/ui/switch'
import { useCourse, useCourseDispatch } from '@components/Contexts/CourseContext'
import { useLHSession } from '@components/Contexts/LHSessionContext'
import { FieldLabel, INPUT, SectionCard, SettingRow, TEXTAREA } from '@components/Dashboard/Shared/DashKit/DashKit'
import { updateCourse } from '@services/courses/courses'
import { courseCpd, cpdProviderRegistration, DELIVERY_LABELS, EMPTY_CPD, type CpdDetails } from '@/lib/cpd'
import { EditorPage, EditorSkeleton, ErrorNotice, FieldHint } from '../courseEditorUi'
import { useSectionDraft } from '../courseEditorSave'

type Draft = { enabled: boolean; cpd: CpdDetails }

function validate(d: Draft, t: (k: string, f: string) => string): string | null {
  if (!d.enabled) return null
  const p = Number(d.cpd.points)
  if (!Number.isFinite(p) || p <= 0 || p > 100)
    return t('cpd.editor.points_invalid', 'Enter the confirmed CPD points (more than 0, at most 100).')
  if (d.cpd.start_date && d.cpd.end_date && d.cpd.end_date < d.cpd.start_date)
    return t('cpd.editor.dates_invalid', 'The end date must be on or after the start date.')
  if (d.cpd.fee_ghs !== null && (!Number.isFinite(Number(d.cpd.fee_ghs)) || Number(d.cpd.fee_ghs) < 0))
    return t('cpd.editor.fee_invalid', 'The fee must be 0 or more.')
  return null
}

/**
 * Course editor → CPD tab. Marks the course as a CPD programme and records
 * what the NMC expects an announcement to state: confirmed points, delivery
 * format, venue, dates, fee and eligibility. Saved with the editor's Save
 * button into `extra_metadata.cpd` (validated by the API).
 */
export default function EditCourseCpd() {
  const { t } = useTranslation()
  const course = useCourse() as any
  const dispatchCourse = useCourseDispatch() as any
  const session = useLHSession() as any
  const token = session?.data?.tokens?.access_token
  const courseStructure = course?.courseStructure

  const serverKey = JSON.stringify(courseCpd(courseStructure))
  const serverValue = useMemo<Draft>(() => {
    const saved = JSON.parse(serverKey) as CpdDetails | null
    return { enabled: !!saved, cpd: saved ?? EMPTY_CPD }
  }, [serverKey])

  const draft = useSectionDraft<Draft>('cpd', {
    label: t('cpd.editor.title', 'CPD programme'),
    tab: 'cpd',
    validate: (v: Draft) => validate(v, t),
    save: async (v: Draft) => {
      const cpd = v.enabled
        ? {
            ...v.cpd,
            points: Number(v.cpd.points),
            fee_ghs: v.cpd.fee_ghs === null || (v.cpd.fee_ghs as any) === '' ? null : Number(v.cpd.fee_ghs),
            start_date: v.cpd.start_date || null,
            end_date: v.cpd.end_date || null,
          }
        : null
      // Only this key is sent; the API merges it into the course's metadata.
      const res = await updateCourse(courseStructure.course_uuid, { extra_metadata: { cpd } }, token)
      dispatchCourse({ type: 'patchStructure', payload: { extra_metadata: res?.extra_metadata ?? null } })
    },
  })

  if (!courseStructure) {
    return (
      <EditorPage>
        <EditorSkeleton sections={2} />
      </EditorPage>
    )
  }

  const value = draft.value ?? serverValue
  const { enabled, cpd } = value
  const set = (patch: Partial<CpdDetails>) => draft.set({ enabled, cpd: { ...cpd, ...patch } })
  const providerReg = cpdProviderRegistration()

  return (
    <EditorPage>
      <SectionCard
        icon={<Certificate size={18} />}
        title={t('cpd.editor.title', 'CPD programme')}
        description={t(
          'cpd.editor.subtitle',
          'Award CPD points to nurses and midwives who complete this course. Points are credited when the learner earns the course certificate.'
        )}
        bodyClassName="p-5 pt-4"
      >
        {draft.error && (
          <div className="mb-4">
            <ErrorNotice>{draft.error}</ErrorNotice>
          </div>
        )}

        <div className="rounded-xl bg-neutral-50 ring-1 ring-inset ring-neutral-200/70 px-4 py-3 mb-5">
          <SettingRow
            icon={<Certificate size={16} />}
            title={t('cpd.editor.enable', 'This course is a CPD programme')}
            description={
              providerReg
                ? t('cpd.editor.enable_desc_reg', {
                    reg: providerReg,
                    defaultValue: 'Certificates show the CPD points, the learner’s NMC PIN and your provider number ({{reg}}).',
                  })
                : t('cpd.editor.enable_desc', 'Certificates show the CPD points and the learner’s NMC PIN.')
            }
            control={
              <Switch
                checked={enabled}
                onCheckedChange={(on) => draft.set({ enabled: on, cpd })}
                aria-label={t('cpd.editor.enable', 'This course is a CPD programme')}
              />
            }
          />
        </div>

        <fieldset disabled={!enabled} className={`grid gap-5 min-w-0 transition-opacity ${enabled ? '' : 'opacity-55'}`}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <FieldLabel>{t('cpd.editor.points', 'CPD points')}</FieldLabel>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                inputMode="decimal"
                value={cpd.points || ''}
                onChange={(e) => set({ points: e.target.value === '' ? 0 : Number(e.target.value) })}
                className={INPUT}
                placeholder="e.g. 5"
              />
              <FieldHint>{t('cpd.editor.points_hint', 'The confirmed points for completing the programme.')}</FieldHint>
            </label>
            <label className="block">
              <FieldLabel>{t('cpd.editor.code', 'NMC programme code (optional)')}</FieldLabel>
              <input
                value={cpd.programme_code}
                maxLength={60}
                onChange={(e) => set({ programme_code: e.target.value })}
                className={INPUT}
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <FieldLabel>{t('cpd.editor.format', 'Delivery format')}</FieldLabel>
              <select
                value={cpd.delivery_mode}
                onChange={(e) => set({ delivery_mode: e.target.value as CpdDetails['delivery_mode'] })}
                className={INPUT}
              >
                <option value="">{t('cpd.editor.format_unset', 'Not set')}</option>
                {Object.entries(DELIVERY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <FieldLabel>{t('cpd.editor.venue', 'Venue or online access')}</FieldLabel>
              <input
                value={cpd.venue}
                maxLength={200}
                onChange={(e) => set({ venue: e.target.value })}
                className={INPUT}
                placeholder="e.g. JAK Consult, Opp. GCB Market Branch, Sunyani"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <FieldLabel>{t('cpd.editor.start', 'Start date')}</FieldLabel>
              <input type="date" value={cpd.start_date ?? ''} onChange={(e) => set({ start_date: e.target.value || null })} className={INPUT} />
            </label>
            <label className="block">
              <FieldLabel>{t('cpd.editor.end', 'End date')}</FieldLabel>
              <input type="date" value={cpd.end_date ?? ''} onChange={(e) => set({ end_date: e.target.value || null })} className={INPUT} />
            </label>
            <label className="block">
              <FieldLabel>{t('cpd.editor.fee', 'Fee (GH₵)')}</FieldLabel>
              <input
                type="number"
                min={0}
                step={1}
                inputMode="decimal"
                value={cpd.fee_ghs ?? ''}
                onChange={(e) => set({ fee_ghs: e.target.value === '' ? null : Number(e.target.value) })}
                className={INPUT}
                placeholder={t('cpd.editor.fee_placeholder', 'Leave empty to hide, 0 for free')}
              />
            </label>
          </div>

          <label className="block">
            <FieldLabel>{t('cpd.editor.eligibility', 'Eligibility')}</FieldLabel>
            <textarea
              value={cpd.eligibility}
              maxLength={600}
              rows={3}
              onChange={(e) => set({ eligibility: e.target.value })}
              className={TEXTAREA}
              placeholder="e.g. Registered nurses and midwives with a valid NMC PIN"
            />
          </label>

          <div className="rounded-xl ring-1 ring-inset ring-neutral-200/80 px-4 py-3">
            <SettingRow
              icon={<ClipboardText size={16} />}
              title={t('cpd.editor.registration_open', 'Registration open')}
              description={t('cpd.editor.registration_open_desc', 'Shown on the course page. Turn off when the programme is full or closed.')}
              control={
                <Switch
                  checked={cpd.registration_open}
                  onCheckedChange={(on) => set({ registration_open: on })}
                  aria-label={t('cpd.editor.registration_open', 'Registration open')}
                />
              }
            />
          </div>
        </fieldset>
      </SectionCard>
    </EditorPage>
  )
}
