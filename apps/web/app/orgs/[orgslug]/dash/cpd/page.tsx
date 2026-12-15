import { Metadata } from 'next'
import React from 'react'
import { getOrganizationContextInfo } from '@services/organizations/orgs'
import CpdDashClient from './client'

type Props = { params: Promise<{ orgslug: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { orgslug } = await props.params
  const org = await getOrganizationContextInfo(orgslug, { revalidate: 120, tags: ['organizations'] })
  return { title: 'CPD records | ' + org.name, robots: { index: false, follow: false } }
}

export default async function CpdDashPage(props: Props) {
  const { orgslug } = await props.params
  const org = await getOrganizationContextInfo(orgslug, { revalidate: 120, tags: ['organizations'] })
  return <CpdDashClient orgId={org.id} orgslug={orgslug} />
}
