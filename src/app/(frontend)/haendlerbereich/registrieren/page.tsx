import React from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { HaendlerRegistrierung } from '../../../../components/HaendlerRegistrierung'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Als Händler registrieren',
  description:
    'Werkstätten, Tuner und Motorsportbetriebe: Zugang zum Händlerbereich mit Nettopreisen und eigenen Konditionen beantragen.',
  robots: { index: false, follow: false },
}

export default function RegistrierenPage() {
  return (
    <>
      <section className="page-hero">
        <div className="stripes" />
        <div className="glow glow--primary" style={{ width: 420, height: 420, top: '-30%', right: '4%' }} />
        <div className="container">
          <div className="page-hero__inner">
            <div className="page-hero__text">
              <span className="eyebrow">Händler</span>
              <h1 className="h-lg">Als Händler registrieren</h1>
              <p className="lead" style={{ marginTop: '1.1rem' }}>
                Für Werkstätten, Tuner und Motorsportbetriebe. Nach der Freigabe siehst du Nettopreise mit deinen
                Konditionen und kannst direkt bestellen.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <nav className="crumbs" aria-label="Breadcrumb" style={{ marginBottom: '1.6rem' }}>
            <Link href="/haendlerbereich">Händlerbereich</Link>
            <span>/</span>
            <span style={{ color: 'var(--text-soft)' }}>Registrieren</span>
          </nav>
          <HaendlerRegistrierung />
        </div>
      </section>
    </>
  )
}
