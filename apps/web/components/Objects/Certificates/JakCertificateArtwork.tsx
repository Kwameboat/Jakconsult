'use client'
import React from 'react'
import { Great_Vibes, Montserrat } from 'next/font/google'
import { useOrg } from '@components/Contexts/OrgContext'
import { getOrgLandingMediaDirectory } from '@services/media/media'
import { cpdProviderRegistration } from '@/lib/cpd'

const script = Great_Vibes({ weight: '400', subsets: ['latin'], display: 'swap' })
const heading = Montserrat({ weight: ['600', '700', '800'], style: ['normal', 'italic'], subsets: ['latin'], display: 'swap' })

const NAVY = '#0d0e4f'
const RED = '#ef0000'
const SALMON = '#f47f6b'
const W = 1123
const H = 794

/** "Certificate of …": the word that follows, per certificate type. */
export const CERTIFICATE_OF: Record<string, string> = {
  competency: 'Competency',
  completion: 'Completion',
  participation: 'Participation',
  workshop: 'Attendance',
  achievement: 'Achievement',
  assessment: 'Assessment',
  mastery: 'Mastery',
  professional: 'Professional Development',
  continuing: 'Continuing Education',
  specialization: 'Specialization',
}

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}
const parse = (iso?: string | null) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`)
  return isNaN(d.getTime()) ? null : d
}
const weekday = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'long' })
const month = (d: Date) => d.toLocaleDateString('en-GB', { month: 'long' })

/** "Thursday 17th September, 2026", or a range for multi-day programmes. */
export function programmeDateLine(start?: string | null, end?: string | null): string {
  const a = parse(start)
  if (!a) return ''
  const b = parse(end)
  const one = (d: Date) => `${weekday(d)} ${ordinal(d.getDate())} ${month(d)}, ${d.getFullYear()}`
  if (!b || b.getTime() === a.getTime()) return one(a)
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth())
    return `${weekday(a)} ${ordinal(a.getDate())} – ${weekday(b)} ${ordinal(b.getDate())} ${month(b)}, ${b.getFullYear()}`
  return `${one(a)} – ${one(b)}`
}

/** "17TH SEPTEMBER, 2026" */
function shortDate(d: Date) {
  return `${ordinal(d.getDate())} ${month(d)}, ${d.getFullYear()}`.toUpperCase()
}

export interface JakCertificateProps {
  certificationName: string
  certificationType?: string
  certificateInstructor?: string
  certificateId?: string
  awardedDate?: string
  /** ISO date the certificate was issued, for the date line when there are no programme dates. */
  awardedOn?: string
  learnerName?: string
  qr: string
  cpdPoints?: number | null
  nmcPin?: string | null
  programme?: { start_date?: string | null; end_date?: string | null } | null
  /** The certification's stored config: partner_name, partner_logos, signer_title, signature_image. */
  config?: Record<string, any> | null
}

function Corner({ flip }: { flip?: boolean }) {
  return (
    <svg
      width={290}
      height={458}
      viewBox="0 0 380 600"
      style={{ position: 'absolute', ...(flip ? { right: 0, bottom: 0, transform: 'rotate(180deg)' } : { left: 0, top: 0 }) }}
      aria-hidden
    >
      <path d="M0,0 H300 C190,50 140,140 162,262 C184,384 104,488 0,600 Z" fill={SALMON} />
      <path d="M0,0 H268 C165,48 118,136 140,258 C162,380 86,476 0,566 Z" fill={RED} />
      <path d="M0,0 H246 C146,46 98,132 120,254 C142,376 70,462 0,540 Z" fill={NAVY} />
      <path d="M0,0 H150 C88,40 52,112 66,214 C80,316 40,390 0,440 Z" fill="#1c1d78" opacity={0.55} />
    </svg>
  )
}

/** The JAK Consult certificate, laid out like the paper certificates the
 * company issues: wave corners, partner logos, script name and a signature. */
export default function JakCertificateArtwork(props: JakCertificateProps) {
  const org = useOrg() as any
  const cfg = props.config || {}
  const media = (f: string) => (/^(https?:|data:|\/)/.test(f) ? f : org?.org_uuid ? getOrgLandingMediaDirectory(org.org_uuid, f) : '')
  const partner = String(cfg.partner_name || '').trim()
  const logos = String(cfg.partner_logos || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4)
    .map(media)
  const signature = cfg.signature_image ? media(String(cfg.signature_image)) : ''
  const signerTitle = String(cfg.signer_title || '').trim()
  const of = CERTIFICATE_OF[props.certificationType || 'completion'] || 'Completion'
  const dateLine = programmeDateLine(props.programme?.start_date, props.programme?.end_date)
  const endDay = parse(props.programme?.end_date) || parse(props.programme?.start_date) || parse(props.awardedOn)
  const footDate = endDay ? shortDate(endDay) : (props.awardedDate || '').toUpperCase()
  const isCpd = typeof props.cpdPoints === 'number' && props.cpdPoints > 0
  const providerReg = cpdProviderRegistration()
  const orgName = (org?.name || 'JAK Consult').replace(/\s+CPD Academy$/i, '')

  const dotted: React.CSSProperties = { borderTop: `3px dotted #111`, width: '100%' }

  return (
    <div
      dir="ltr"
      data-lh-user-content=""
      className={heading.className}
      style={{ width: W, height: H, position: 'relative', overflow: 'hidden', background: '#fbf8f1', color: '#111' }}
    >
      {/* Ring pattern on the paper */}
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }} aria-hidden>
        <defs>
          <pattern id="jak-rings" width="54" height="54" patternUnits="userSpaceOnUse">
            <circle cx="27" cy="27" r="17" fill="none" stroke="#e9e1cf" strokeWidth="5" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#jak-rings)" opacity={0.55} />
      </svg>
      <div style={{ position: 'absolute', inset: 16, border: `2px solid ${NAVY}` }} />
      <Corner />
      <Corner flip />

      {/* Header */}
      <img src="/jak-certificate-logo.png" alt={orgName} style={{ position: 'absolute', top: 66, left: 132, width: 170 }} />
      <div style={{ position: 'absolute', top: 104, left: 312, right: 356, textAlign: 'center', color: NAVY, lineHeight: 1.25 }}>
        <div style={{ fontSize: 22, fontWeight: 800, textTransform: 'uppercase' }}>
          {partner ? `${orgName} in partnership` : orgName}
        </div>
        {partner && <div style={{ fontSize: 20, fontWeight: 700 }}>with {partner}</div>}
      </div>
      {logos.length > 0 && (
        <div style={{ position: 'absolute', top: 84, right: 64, width: 286, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10 }}>
          {logos.map((src, i) => (
            <img key={i} src={src} alt="" crossOrigin="anonymous" style={{ maxHeight: 92, maxWidth: 286 / logos.length - 8, objectFit: 'contain' }} />
          ))}
        </div>
      )}

      {/* Title */}
      <div style={{ position: 'absolute', top: 218, left: 0, right: 0, textAlign: 'center' }}>
        <div style={{ fontSize: 76, fontWeight: 800, letterSpacing: '0.01em', lineHeight: 1 }}>CERTIFICATE</div>
        <div style={{ fontSize: 28, fontWeight: 800, fontStyle: 'italic', color: RED, marginTop: 6, textTransform: 'uppercase' }}>of {of}</div>
        <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: '0.04em', marginTop: 26 }}>THIS CERTIFICATE IS PROUDLY PRESENTED TO:</div>
      </div>

      {/* Name */}
      <div style={{ position: 'absolute', top: 395, left: 215, right: 215, textAlign: 'center', borderBottom: '2px solid #111', paddingBottom: 2 }}>
        <div
          dir="auto"
          className={script.className}
          style={{ fontSize: 66, lineHeight: 1.15, color: props.learnerName ? '#111' : '#c9c3b6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
        >
          {props.learnerName || 'Participant Name'}
        </div>
      </div>

      {/* Citation */}
      <div style={{ position: 'absolute', top: 492, left: 230, right: 230, textAlign: 'center', fontSize: 22, fontWeight: 700, lineHeight: 1.36, color: '#1f2937' }}>
        <div dir="auto" style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          Acquiring this Certificate of {of} for successfully completing {props.certificationName || 'the programme'}
        </div>
        {dateLine && <div>{dateLine}</div>}
        {(isCpd || props.nmcPin) && (
          <div style={{ fontSize: 14, fontWeight: 700, color: NAVY, marginTop: 6, letterSpacing: '0.02em' }}>
            {[isCpd ? `${props.cpdPoints} CPD POINTS` : '', props.nmcPin ? `NMC PIN: ${props.nmcPin}` : ''].filter(Boolean).join('  ·  ')}
          </div>
        )}
      </div>

      {/* QR */}
      <div style={{ position: 'absolute', left: 74, bottom: 68, width: 126, height: 126, background: '#fff', padding: 6 }}>
        {props.qr ? <img src={props.qr} alt="" style={{ width: '100%', height: '100%' }} /> : <div style={{ width: '100%', height: '100%', background: '#eee' }} />}
      </div>

      {/* Signature */}
      <div style={{ position: 'absolute', left: 300, bottom: 58, width: 300, textAlign: 'center' }}>
        <div style={{ height: 86, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          {signature && <img src={signature} alt="" crossOrigin="anonymous" style={{ maxHeight: 96, maxWidth: 220, marginBottom: -18 }} />}
        </div>
        <div style={dotted} />
        <div dir="auto" style={{ fontSize: 14, fontWeight: 700, marginTop: 8 }}>{props.certificateInstructor || orgName}</div>
        {signerTitle && <div dir="auto" style={{ fontSize: 14, fontWeight: 700 }}>{signerTitle}</div>}
      </div>

      {/* Date */}
      <div style={{ position: 'absolute', left: 690, bottom: 108, width: 270, textAlign: 'center' }}>
        <div style={{ fontSize: 19, fontWeight: 800, paddingBottom: 6 }}>{footDate}</div>
        <div style={dotted} />
      </div>

      {props.certificateId && (
        <div style={{ position: 'absolute', bottom: 30, left: 0, right: 0, textAlign: 'center', fontSize: 10.5, color: '#4b5563', letterSpacing: '0.03em' }}>
          Credential ID {props.certificateId}
          {providerReg ? ` · NMC-recognised CPD Provider, Reg. No. ${providerReg}` : ''}
        </div>
      )}
    </div>
  )
}
