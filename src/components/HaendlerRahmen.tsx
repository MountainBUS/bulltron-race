import React from 'react'
import Link from 'next/link'
import {
  IconBox,
  IconCard,
  IconFiles,
  IconHome,
  IconImage,
  IconPin,
  IconUsers,
} from './Icons'
import { HaendlerAbmelden } from './HaendlerAnmeldung'

/**
 * Der Rahmen für alle Seiten im Händlerbereich: Kopf, seitliche Navigation,
 * Inhalt.
 *
 * WARUM EINE NAVIGATION STATT EINER LANGEN SEITE. Vorher standen Konditionen,
 * Bestellungen, Unterlagen, Produktbilder, Unterhändler, Karteneintrag und
 * Stammdaten untereinander auf einer Seite — 462 Zeilen, und mit jedem neuen
 * Bereich wurde sie länger. Wer seine Rechnungsdaten ändern wollte, scrollte
 * an allem vorbei.
 *
 * Die Navigation steht links und auf schmalen Schirmen oben als Reiterreihe.
 * Beides aus derselben Liste, damit kein Punkt an einer Stelle fehlt.
 */

export type HaendlerSeite =
  | 'start'
  | 'bestellungen'
  | 'unterlagen'
  | 'produktbilder'
  | 'unterhaendler'
  | 'eintrag'
  | 'stammdaten'

type Punkt = {
  id: HaendlerSeite
  text: string
  pfad: string
  symbol: React.ReactNode
}

export const navigationsPunkte = (zeigeUnterhaendler: boolean): Punkt[] => {
  const alle: Array<Punkt | null> = [
    { id: 'start', text: 'Startseite', pfad: '/haendlerbereich', symbol: <IconHome /> },
    { id: 'bestellungen', text: 'Bestellungen', pfad: '/haendlerbereich/bestellungen', symbol: <IconBox /> },
    { id: 'unterlagen', text: 'Unterlagen', pfad: '/haendlerbereich/unterlagen', symbol: <IconFiles /> },
    { id: 'produktbilder', text: 'Produktbilder', pfad: '/haendlerbereich/produktbilder', symbol: <IconImage /> },
    zeigeUnterhaendler
      ? { id: 'unterhaendler', text: 'Unterhändler', pfad: '/haendlerbereich/unterhaendler', symbol: <IconUsers /> }
      : null,
    { id: 'eintrag', text: 'Händlerkarte', pfad: '/haendlerbereich/eintrag', symbol: <IconPin /> },
    { id: 'stammdaten', text: 'Stammdaten', pfad: '/haendlerbereich/stammdaten', symbol: <IconCard /> },
  ]
  return alle.filter((p): p is Punkt => p !== null)
}

export const HaendlerRahmen = ({
  aktiv,
  firma,
  kennung,
  titel,
  lead,
  zeigeUnterhaendler,
  children,
}: {
  aktiv: HaendlerSeite
  firma: string
  /** Die Adresse des Zugangs — damit klar ist, mit welchem Konto man hier ist. */
  kennung?: string | null
  titel: string
  lead?: string
  zeigeUnterhaendler: boolean
  children: React.ReactNode
}) => {
  const punkte = navigationsPunkte(zeigeUnterhaendler)

  return (
    <section className="section haendler-flaeche">
      <div className="container">
        <div className="haendler-kopf">
          <div>
            <span className="eyebrow">Händlerbereich</span>
            <p className="haendler-kopf__firma">{firma}</p>
            {kennung ? <p className="haendler-kopf__kennung">{kennung}</p> : null}
          </div>
          <div className="haendler-kopf__rechts">
            <Link href="/produkte" className="btn btn--sm">
              Zum Sortiment
            </Link>
            <HaendlerAbmelden />
          </div>
        </div>

        <div className="haendler-raster">
          <nav className="haendler-nav" aria-label="Händlerbereich">
            <ul>
              {punkte.map((p) => (
                <li key={p.id}>
                  <Link
                    href={p.pfad}
                    className={`haendler-nav__punkt${p.id === aktiv ? ' haendler-nav__punkt--aktiv' : ''}`}
                    aria-current={p.id === aktiv ? 'page' : undefined}
                  >
                    <span className="haendler-nav__symbol" aria-hidden="true">
                      {p.symbol}
                    </span>
                    <span>{p.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="haendler-inhalt">
            <div className="section-head">
              <h1 className="h-md">{titel}</h1>
            </div>
            {lead ? (
              <p className="muted" style={{ maxWidth: '46rem', marginTop: '-0.6rem', marginBottom: '1.8rem' }}>
                {lead}
              </p>
            ) : null}
            {children}
          </div>
        </div>
      </div>
    </section>
  )
}

/**
 * Die Vorschaltseite für alle, die noch nicht hineindürfen — nicht
 * angemeldet oder nicht freigegeben. Ohne Navigation: Dort gibt es nichts zu
 * navigieren.
 */
export const HaendlerVorschalt = ({
  titel,
  lead,
  children,
}: {
  titel: string
  lead?: string
  children: React.ReactNode
}) => (
  <>
    <section className="page-hero">
      <div className="stripes" />
      <div className="glow glow--primary" style={{ width: 420, height: 420, top: '-30%', right: '4%' }} />
      <div className="container">
        <div className="page-hero__inner">
          <div className="page-hero__text">
            <span className="eyebrow">Händler</span>
            <h1 className="h-lg">{titel}</h1>
            {lead ? (
              <p className="lead" style={{ marginTop: '1.1rem' }}>
                {lead}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </section>

    <section className="section">
      <div className="container">{children}</div>
    </section>
  </>
)
