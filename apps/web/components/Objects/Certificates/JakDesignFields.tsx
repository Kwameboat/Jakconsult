'use client'
import React, { useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Trash, UploadSimple } from '@phosphor-icons/react'
import { useOrg } from '@components/Contexts/OrgContext'
import { useLHSession } from '@components/Contexts/LHSessionContext'
import { uploadLandingContent } from '@services/organizations/orgs'
import { getOrgLandingMediaDirectory } from '@services/media/media'
import { FieldLabel, INPUT } from '@/design'
import type { CertificateDesignValues } from './CertificateDesigner'

const MAX_LOGOS = 4

/** Upload an image to the organization's media and hand back its file name. */
function useImageUpload() {
  const org = useOrg() as any
  const session = useLHSession() as any
  const [busy, setBusy] = useState(false)
  const upload = async (file: File): Promise<string | null> => {
    if (!file.type.startsWith('image/')) {
      toast.error('Choose an image file (PNG or JPG).')
      return null
    }
    setBusy(true)
    try {
      const res: any = await uploadLandingContent(org.id, file, session?.data?.tokens?.access_token)
      const name = res?.data?.filename
      if (!res?.success || !name) throw new Error(res?.data?.detail || 'Upload failed')
      return name
    } catch (e: any) {
      toast.error(typeof e?.message === 'string' ? e.message : 'Upload failed')
      return null
    } finally {
      setBusy(false)
    }
  }
  const url = (name: string) => (org?.org_uuid ? getOrgLandingMediaDirectory(org.org_uuid, name) : '')
  return { upload, url, busy }
}

function PickButton({ label, busy, onFile }: { label: string; busy: boolean; onFile: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onFile(f)
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => ref.current?.click()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-gray-300 px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
      >
        <UploadSimple size={14} /> {busy ? 'Uploading…' : label}
      </button>
    </>
  )
}

/** Extra settings for the JAK Consult certificate design. */
export default function JakDesignFields({
  values,
  onChange,
}: {
  values: CertificateDesignValues
  onChange: (field: keyof CertificateDesignValues, value: string) => void
}) {
  const { upload, url, busy } = useImageUpload()
  const logos = (values.partner_logos || '').split(',').map((s) => s.trim()).filter(Boolean)
  const setLogos = (list: string[]) => onChange('partner_logos', list.join(','))

  return (
    <div className="space-y-4 rounded-xl border border-gray-200 p-4">
      <p className="text-sm font-semibold text-gray-800">JAK Consult certificate</p>
      <label className="block">
        <FieldLabel>In partnership with (optional)</FieldLabel>
        <input
          className={INPUT}
          value={values.partner_name || ''}
          maxLength={80}
          placeholder="e.g. Achimota Hospital"
          onChange={(e) => onChange('partner_name', e.target.value)}
        />
      </label>
      <label className="block">
        <FieldLabel>Signer’s title</FieldLabel>
        <input
          className={INPUT}
          value={values.signer_title || ''}
          maxLength={80}
          placeholder="e.g. Chartered Management Consultant, ChMC"
          onChange={(e) => onChange('signer_title', e.target.value)}
        />
      </label>

      <div>
        <FieldLabel>Signature</FieldLabel>
        <div className="flex items-center gap-3">
          {values.signature_image ? (
            <>
              <img src={url(values.signature_image)} alt="Signature" className="h-12 max-w-[160px] object-contain bg-white rounded border border-gray-100" />
              <button type="button" aria-label="Remove signature" className="text-gray-400 hover:text-red-600" onClick={() => onChange('signature_image', '')}>
                <Trash size={16} />
              </button>
            </>
          ) : (
            <PickButton label="Upload signature" busy={busy} onFile={async (f) => { const n = await upload(f); if (n) onChange('signature_image', n) }} />
          )}
        </div>
        <p className="mt-1 text-xs text-gray-500">A PNG with a transparent background looks best.</p>
      </div>

      <div>
        <FieldLabel>Partner and regulator logos (up to {MAX_LOGOS})</FieldLabel>
        <div className="flex flex-wrap items-center gap-3">
          {logos.map((name, i) => (
            <div key={name} className="relative">
              <img src={url(name)} alt="" className="h-12 w-12 object-contain bg-white rounded border border-gray-100" />
              <button
                type="button"
                aria-label="Remove logo"
                className="absolute -top-2 -end-2 rounded-full bg-white shadow p-0.5 text-gray-500 hover:text-red-600"
                onClick={() => setLogos(logos.filter((_, j) => j !== i))}
              >
                <Trash size={12} />
              </button>
            </div>
          ))}
          {logos.length < MAX_LOGOS && (
            <PickButton label="Add logo" busy={busy} onFile={async (f) => { const n = await upload(f); if (n) setLogos([...logos, n]) }} />
          )}
        </div>
        <p className="mt-1 text-xs text-gray-500">Shown top right, in this order, for example the hospital, GHS, MoH and NMC.</p>
      </div>
    </div>
  )
}
