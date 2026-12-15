import React from 'react'
import { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getOrgOr404 } from '@/lib/org.server'
import { getServerSession } from '@/lib/auth/server'
import MyCpd from '@components/Pages/Cpd/MyCpd'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ orgslug: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { orgslug } = await props.params
  const org = await getOrgOr404(orgslug)
  return { title: 'My CPD | ' + org.name, robots: { index: false } }
}

export default async function MyCpdPage(props: Props) {
  const { orgslug } = await props.params
  // Personal record: signed-out visitors log in and come back here.
  if (!(await getServerSession())) redirect('/login?redirect=/cpd/me')
  return <MyCpd orgslug={orgslug} />
}
