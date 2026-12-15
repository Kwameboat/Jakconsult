import { Metadata } from 'next'
import { getSeoContext } from '@/lib/seo/context.server'
import { buildListMetadata, seoAlternates } from '@/lib/seo/pageMetadata'
import { verificationMetadata } from '@/lib/seo/meta'
import { getConfig, getServerAPIUrl } from '@services/config/config'
import { redirect } from 'next/navigation'
import { getServerSession } from '@/lib/auth/server'

// The home page's own search and sharing settings (page builder → Page),
// cached like the extra pages' metadata. Never the page itself: it renders on the client.
async function homeSettings(orgslug: string): Promise<{ title?: string; description?: string; image?: string; noindex?: boolean } | null> {
  try {
    const res = await fetch(`${getServerAPIUrl()}landing/public/${encodeURIComponent(orgslug)}?slug=`, { next: { revalidate: 300, tags: ['landing-pages'] } })
    if (!res.ok) return null
    const data = await res.json()
    return data?.mode === 'published' ? data?.doc?.page || null : null
  } catch {
    return null
  }
}
import HomeClient from './home-client'

type MetadataProps = {
  params: Promise<{ orgslug: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

// Home: org defaults, robots switch and search engine verification tags.
export async function generateMetadata(props: MetadataProps): Promise<Metadata> {
  const { orgslug } = await props.params
  const ctx = await getSeoContext(orgslug)
  const own = await homeSettings(orgslug)
  const alternateTypes = await seoAlternates(ctx, { indexable: !own?.noindex, markdown: '/index.md', feed: '/' })
  const metadata = await buildListMetadata({ ctx, name: own?.title || 'Home', path: '/', description: own?.description, image: own?.image, noindex: !!own?.noindex, alternateTypes })
  const verification = verificationMetadata(ctx.seo)
  return verification ? { ...metadata, verification } : metadata
}

// Login-first home (NEXT_PUBLIC_LEARNHOUSE_LOGIN_HOME=true): for an academy on a
// subdomain of a site that already has its own public pages. Visitors land on
// the login page and learners go straight to their courses; no landing page.
// Browser-relative paths; the proxy adds the /orgs/{slug} prefix.
function loginHomeEnabled(): boolean {
  const v = getConfig('NEXT_PUBLIC_LEARNHOUSE_LOGIN_HOME') || process.env.NEXT_PUBLIC_LEARNHOUSE_LOGIN_HOME || ''
  return v.toLowerCase() === 'true'
}

const OrgHomePage = async (params: any) => {
  const orgslug = (await params.params).orgslug
  if (loginHomeEnabled()) {
    redirect((await getServerSession()) ? '/courses' : '/login?redirect=/courses')
  }
  return <HomeClient orgslug={orgslug} />
}

export default OrgHomePage
