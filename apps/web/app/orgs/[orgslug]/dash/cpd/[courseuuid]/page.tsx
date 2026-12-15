import { Metadata } from 'next'
import React from 'react'
import { getOrganizationContextInfo } from '@services/organizations/orgs'
import ProgrammeRegisterClient from './client'

type Props = { params: Promise<{ orgslug: string; courseuuid: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { orgslug } = await props.params
  const org = await getOrganizationContextInfo(orgslug, { revalidate: 120, tags: ['organizations'] })
  return { title: 'Programme register | ' + org.name, robots: { index: false, follow: false } }
}

export default async function ProgrammeRegisterPage(props: Props) {
  const { orgslug, courseuuid } = await props.params
  return <ProgrammeRegisterClient orgslug={orgslug} courseUuid={`course_${courseuuid.replace(/^course_/, '')}`} />
}
