import type { MetadataRoute } from 'next'
import { getAllPages, getCategories, getEvents, getPosts, getProducts, getTeams } from '../../lib/payload'

// Inhalte kommen aus dem Backend und sollen ohne Rebuild sichtbar werden.
export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'
  const [products, categories, pages, teams, events, posts] = await Promise.all([
    getProducts(),
    getCategories(),
    getAllPages(),
    getTeams().catch(() => []),
    getEvents().catch(() => []),
    getPosts().catch(() => []),
  ])

  return [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/produkte`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/haendler`, changeFrequency: 'weekly', priority: 0.6 },
    ...(teams.length > 0 ? [{ url: `${base}/teams`, changeFrequency: 'weekly' as const, priority: 0.6 }] : []),
    ...(events.length > 0 ? [{ url: `${base}/veranstaltungen`, changeFrequency: 'weekly' as const, priority: 0.6 }] : []),
    ...(posts.length > 0 ? [{ url: `${base}/blog`, changeFrequency: 'weekly' as const, priority: 0.6 }] : []),
    ...posts.map((post) => ({
      url: `${base}/blog/${post.slug}`,
      lastModified: post.updatedAt,
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    })),
    ...events.map((event) => ({
      url: `${base}/veranstaltungen/${event.slug}`,
      lastModified: event.updatedAt,
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    })),
    ...teams.map((team) => ({
      url: `${base}/teams/${team.slug}`,
      lastModified: team.updatedAt,
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    })),
    ...categories.map((category) => ({
      url: `${base}/${category.slug}`,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
    ...products.map((product) => ({
      url: `${base}/produkte/${product.slug}`,
      lastModified: product.updatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
    ...pages.map((page) => ({
      url: `${base}/${page.slug}`,
      lastModified: page.updatedAt,
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    })),
  ]
}
