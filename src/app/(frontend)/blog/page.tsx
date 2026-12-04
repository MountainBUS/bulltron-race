import React from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { getPosts } from '../../../lib/payload'
import { mediaAlt, mediaUrl } from '../../../lib/media'
import { beitragsDatum, datumMaschine, herkunftsZeile } from '../../../lib/beitraege'
import { openGraphFuer } from '../../../lib/seo'
import { IconArrow } from '../../../components/Icons'

// Inhalte kommen aus dem Backend und sollen ohne Rebuild sichtbar werden.
export const dynamic = 'force-dynamic'

const BESCHREIBUNG =
  'Ratgeber und Technikwissen zu Lithium-Starterbatterien im Motorsport: Auswahl, Einbau, Pflege und Erfahrungen aus dem Rennbetrieb.'

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Blog',
    description: BESCHREIBUNG,
    alternates: { canonical: '/blog' },
    openGraph: await openGraphFuer({ pfad: '/blog', titel: 'Blog', beschreibung: BESCHREIBUNG }),
  }
}

export default async function BlogPage() {
  const beitraege = await getPosts().catch(() => [])
  /* Der neueste Beitrag steht groß oben, die übrigen darunter als Karten.
     getPosts sortiert bereits absteigend nach Datum. */
  const [erster, ...weitere] = beitraege

  return (
    <>
      <section className="page-hero">
        <div className="stripes" />
        <div className="glow glow--primary" style={{ width: 420, height: 420, top: '-30%', right: '4%' }} />
        <div className="container">
          <div className="page-hero__inner">
            <div className="page-hero__text">
              <span className="eyebrow">Wissen</span>
              <h1 className="h-lg">Blog</h1>
              <p className="lead" style={{ marginTop: '1.1rem' }}>
                Was wir über Lithium-Starterbatterien im Rennbetrieb wissen — Auswahl, Einbau, Pflege. Jeder
                Beitrag trägt sein Datum, damit du siehst, wie frisch die Angaben sind.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {beitraege.length === 0 ? (
            <p className="lead">
              Hier entsteht gerade der erste Beitrag. Bis dahin findest du die technischen Angaben direkt{' '}
              <Link href="/produkte">bei den Batterien</Link>.
            </p>
          ) : (
            <>
              {erster ? (
                <article className="beitrag-gross">
                  <Link
                    href={`/blog/${erster.slug}`}
                    className="beitrag-gross__media"
                    aria-label={erster.title}
                    tabIndex={-1}
                  >
                    {mediaUrl(erster.mainImage, 'hero') ? (
                      <img
                        src={mediaUrl(erster.mainImage, 'hero') as string}
                        alt={mediaAlt(erster.mainImage, erster.title)}
                      />
                    ) : null}
                  </Link>
                  <div className="beitrag-gross__body">
                    <p className="beitrag-meta">
                      <time dateTime={datumMaschine(erster.publishedAt)}>{herkunftsZeile(erster as never)}</time>
                    </p>
                    <h2 className="beitrag-gross__titel">
                      <Link href={`/blog/${erster.slug}`}>{erster.title}</Link>
                    </h2>
                    {erster.excerpt ? <p className="beitrag-gross__teaser">{erster.excerpt}</p> : null}
                    <Link href={`/blog/${erster.slug}`} className="btn btn--sm">
                      Beitrag lesen
                      <IconArrow size={15} />
                    </Link>
                  </div>
                </article>
              ) : null}

              {weitere.length > 0 ? (
                <div className="grid grid--3" style={{ marginTop: 'clamp(1.6rem, 3vw, 2.6rem)' }}>
                  {weitere.map((b) => (
                    <article className="beitrag-karte" key={b.id}>
                      <Link href={`/blog/${b.slug}`} className="beitrag-karte__media" aria-label={b.title} tabIndex={-1}>
                        {mediaUrl(b.mainImage, 'card') ? (
                          <img
                            src={mediaUrl(b.mainImage, 'card') as string}
                            alt={mediaAlt(b.mainImage, b.title)}
                            loading="lazy"
                          />
                        ) : null}
                      </Link>
                      <div className="beitrag-karte__body">
                        <p className="beitrag-meta">
                          <time dateTime={datumMaschine(b.publishedAt)}>{beitragsDatum(b.publishedAt)}</time>
                        </p>
                        <h2 className="beitrag-karte__titel">
                          <Link href={`/blog/${b.slug}`}>{b.title}</Link>
                        </h2>
                        {b.excerpt ? <p className="beitrag-karte__teaser">{b.excerpt}</p> : null}
                        <Link href={`/blog/${b.slug}`} className="link-arrow">
                          Lesen <IconArrow />
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              ) : null}
            </>
          )}
        </div>
      </section>
    </>
  )
}
