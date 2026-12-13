import React from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getPostBySlug, getPosts } from '../../../../lib/payload'
import { mediaAlt, mediaUrl } from '../../../../lib/media'
import { beitragsDatum, datumMaschine, herkunftsZeile, verknuepfteProdukte } from '../../../../lib/beitraege'
import { openGraphFuer } from '../../../../lib/seo'
import { RichText } from '../../../../components/RichText'
import { ProductCard } from '../../../../components/ProductCard'
import { IconArrow } from '../../../../components/Icons'
import { JsonLd, brotkrumenKnoten, idFirma, idWebsite } from '../../../../lib/strukturierte-daten'

// Inhalte kommen aus dem Backend und sollen ohne Rebuild sichtbar werden.
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const b = await getPostBySlug(slug).catch(() => null)
  if (!b) return { title: 'Beitrag nicht gefunden' }

  const seo = (b.seo ?? {}) as Record<string, any>
  const titel = seo.title || b.title
  const beschreibung = seo.description || b.excerpt || undefined

  return {
    title: titel,
    description: beschreibung,
    alternates: { canonical: `/blog/${b.slug}` },
    robots: seo.noindex ? { index: false, follow: false } : undefined,
    openGraph: {
      /* `openGraphFuer` setzt og:type auf „website" — das ist der richtige
         Wert für die übrigen Seiten, für einen Beitrag ist es „article".
         Damit kommen Datum und Verfasser als eigene Angaben dazu. */
      ...(await openGraphFuer({
        pfad: `/blog/${b.slug}`,
        bild: seo.image ?? b.mainImage,
        titel,
        beschreibung,
      })),
      type: 'article',
      publishedTime: datumMaschine(b.publishedAt),
      modifiedTime: datumMaschine(b.updatedAt) || datumMaschine(b.publishedAt),
      ...(b.author ? { authors: [b.author] } : {}),
    },
  }
}

export default async function BeitragPage({ params }: Props) {
  const { slug } = await params
  const b = await getPostBySlug(slug).catch(() => null)
  if (!b) notFound()

  const bild = mediaUrl(b.mainImage, 'hero')
  const produkte = verknuepfteProdukte(b as never)

  /* Am Fuß die drei nächsten anderen Beiträge, damit die Seite nicht in einer
     Sackgasse endet. */
  const alle = await getPosts().catch(() => [])
  const weitere = alle.filter((a) => a.id !== b.id).slice(0, 3)

  /* Strukturierte Angaben für Suchmaschinen. Nur Felder, die wirklich
     gefüllt sind — ein erfundener Verfasser oder ein geschätztes Bild wäre
     eine falsche Angabe. */
  /* Anders als bei den Metadaten löst Next hier keine relativen Adressen
     auf — JSON-LD geht unverändert in die Seite. Schema.org erwartet eine
     vollständige Adresse, deshalb wird sie hier selbst gebildet. */
  const basis = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'
  const bildAbsolut = bild ? new URL(bild, basis).toString() : null

  const strukturdaten: Record<string, unknown> = {
    '@type': 'BlogPosting',
    '@id': `${new URL(`/blog/${b.slug}`, basis).toString()}#beitrag`,
    headline: b.title,
    url: new URL(`/blog/${b.slug}`, basis).toString(),
    datePublished: datumMaschine(b.publishedAt),
    dateModified: datumMaschine(b.updatedAt) || datumMaschine(b.publishedAt),
    ...(b.excerpt ? { description: b.excerpt } : {}),
    ...(bildAbsolut ? { image: bildAbsolut } : {}),
    ...(b.author ? { author: { '@type': 'Person', name: b.author } } : {}),
    /* Verweist auf die Firma, die das Layout einmal fuer die ganze Seite
       ausgibt — mit Anschrift, Logo und Umsatzsteuer-ID. Vorher stand hier
       nur der Name, also eine zweite, duennere Firma neben der echten. */
    publisher: { '@id': idFirma() },
    isPartOf: { '@id': idWebsite() },
  }

  const knoten = [
    strukturdaten,
    brotkrumenKnoten([
      { name: 'Start', pfad: '/' },
      { name: 'Blog', pfad: '/blog' },
      { name: b.title },
    ]),
  ]

  return (
    <>
      <JsonLd knoten={knoten} />

      <section className={`page-hero${bild ? ' page-hero--foto' : ''}`}>
        {bild ? (
          <>
            <img className="page-hero__bg" src={bild} alt={mediaAlt(b.mainImage, b.title)} />
            <div className="page-hero__scrim" />
          </>
        ) : (
          <>
            <div className="stripes" />
            <div className="glow glow--primary" style={{ width: 420, height: 420, top: '-30%', right: '4%' }} />
          </>
        )}
        <div className="container">
          <div className="page-hero__inner">
            <div className="page-hero__text">
              <span className="eyebrow">
                <Link href="/blog" style={{ color: 'inherit' }}>
                  Blog
                </Link>
              </span>
              <h1 className="h-lg">{b.title}</h1>
              <p className="beitrag-meta" style={{ marginTop: '1.1rem' }}>
                <time dateTime={datumMaschine(b.publishedAt)}>{herkunftsZeile(b as never)}</time>
              </p>
              {b.excerpt ? (
                <p className="lead" style={{ marginTop: '0.9rem' }}>
                  {b.excerpt}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="beitrag-inhalt">
            <RichText data={b.content} />
            <p className="beitrag-fuss">
              Stand: <time dateTime={datumMaschine(b.publishedAt)}>{beitragsDatum(b.publishedAt)}</time>.
              Technische Angaben können sich ändern — maßgeblich sind die Angaben auf der jeweiligen{' '}
              <Link href="/produkte">Produktseite</Link>.
            </p>
          </div>
        </div>
      </section>

      {produkte.length > 0 ? (
        <section className="section section--alt">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Passend dazu</span>
              <h2 className="h-md">{produkte.length === 1 ? 'Die Batterie zum Beitrag' : 'Die Batterien zum Beitrag'}</h2>
            </div>
            <div className="grid grid--3">
              {produkte.map((p) => (
                <ProductCard product={p} key={p.id} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {weitere.length > 0 ? (
        <section className={produkte.length > 0 ? 'section' : 'section section--alt'}>
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Weiterlesen</span>
              <h2 className="h-md">Mehr aus dem Blog</h2>
            </div>
            <div className="grid grid--3">
              {weitere.map((a) => (
                <article className="beitrag-karte" key={a.id}>
                  <Link href={`/blog/${a.slug}`} className="beitrag-karte__media" aria-label={a.title} tabIndex={-1}>
                    {mediaUrl(a.mainImage, 'card') ? (
                      <img
                        src={mediaUrl(a.mainImage, 'card') as string}
                        alt={mediaAlt(a.mainImage, a.title)}
                        loading="lazy"
                      />
                    ) : null}
                  </Link>
                  <div className="beitrag-karte__body">
                    <p className="beitrag-meta">
                      <time dateTime={datumMaschine(a.publishedAt)}>{beitragsDatum(a.publishedAt)}</time>
                    </p>
                    <h3 className="beitrag-karte__titel">
                      <Link href={`/blog/${a.slug}`}>{a.title}</Link>
                    </h3>
                    {a.excerpt ? <p className="beitrag-karte__teaser">{a.excerpt}</p> : null}
                    <Link href={`/blog/${a.slug}`} className="link-arrow">
                      Lesen <IconArrow />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  )
}
