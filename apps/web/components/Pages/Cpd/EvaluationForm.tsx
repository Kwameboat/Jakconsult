'use client'
import React, { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import { Star } from '@phosphor-icons/react'
import { Button, TEXTAREA } from '@/design'
import { RATING_FIELDS, getMyEvaluation, submitEvaluation, type Evaluation, type RatingField } from '@services/cpd/cpd'

const QUESTIONS: Record<RatingField, string> = {
  relevance: 'How relevant was the programme to your practice?',
  facilitation: 'How would you rate the facilitators?',
  organisation: 'How well was it organised (venue, timing, materials)?',
  overall: 'Overall, how would you rate the programme?',
}

function Stars({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} / 5`}
          onClick={() => onChange(n)}
          className="p-0.5 rounded focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <Star size={26} weight={n <= value ? 'fill' : 'regular'} className={n <= value ? 'text-amber-400' : 'text-neutral-300'} />
        </button>
      ))}
    </div>
  )
}

/** Programme evaluation a participant fills in after their certificate is
 * issued. Answers are shown to staff without the participant's name. */
export default function EvaluationForm({
  courseUuid,
  token,
  onDone,
}: {
  courseUuid: string
  token: string
  onDone: () => void
}) {
  const { t } = useTranslation()
  const [form, setForm] = useState<Evaluation>({
    relevance: 0,
    facilitation: 0,
    organisation: 0,
    overall: 0,
    would_recommend: true,
    comments: '',
  })
  const { data: existing } = useQuery({
    queryKey: ['cpd', 'evaluation', courseUuid],
    queryFn: () => getMyEvaluation(courseUuid, token),
    enabled: !!token,
  })
  useEffect(() => {
    if (existing) setForm({ ...existing, comments: existing.comments ?? '' })
  }, [existing])

  const save = useMutation({
    mutationFn: () => submitEvaluation(courseUuid, form, token),
    onSuccess: () => {
      toast.success(t('cpd.eval.thanks', 'Thank you for your feedback.'))
      onDone()
    },
    onError: (e: any) => toast.error(e?.message || t('cpd.register.error', 'Something went wrong. Please try again.')),
  })
  const complete = RATING_FIELDS.every((f) => form[f] >= 1)

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (complete) save.mutate()
      }}
    >
      <p className="text-sm text-neutral-500">
        {t('cpd.eval.intro', 'Your answers help us improve. Facilitators see them without your name.')}
      </p>
      {RATING_FIELDS.map((f) => (
        <div key={f}>
          <p className="text-sm font-medium text-neutral-800 mb-1">{t(`cpd.eval.q_${f}`, QUESTIONS[f])}</p>
          <Stars label={t(`cpd.eval.q_${f}`, QUESTIONS[f])} value={form[f]} onChange={(v) => setForm((s) => ({ ...s, [f]: v }))} />
        </div>
      ))}
      <fieldset>
        <legend className="text-sm font-medium text-neutral-800 mb-1">
          {t('cpd.eval.q_recommend', 'Would you recommend this programme to a colleague?')}
        </legend>
        <div className="flex gap-4 text-sm">
          {[true, false].map((v) => (
            <label key={String(v)} className="flex items-center gap-2">
              <input type="radio" name="recommend" checked={form.would_recommend === v} onChange={() => setForm((s) => ({ ...s, would_recommend: v }))} />
              {v ? t('common.yes', 'Yes') : t('common.no', 'No')}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className="text-sm font-medium text-neutral-800">{t('cpd.eval.q_comments', 'Anything we should keep or change? (optional)')}</span>
        <textarea
          className={TEXTAREA + ' mt-1'}
          rows={4}
          maxLength={2000}
          value={form.comments}
          onChange={(e) => setForm((s) => ({ ...s, comments: e.target.value }))}
        />
      </label>
      <div className="flex justify-end">
        <Button variant="primary" type="submit" disabled={!complete} loading={save.isPending}>
          {existing ? t('cpd.eval.update', 'Update feedback') : t('cpd.eval.submit', 'Send feedback')}
        </Button>
      </div>
    </form>
  )
}
