import React from 'react'
import type { Metadata } from 'next'
import { HaendlerPasswort, HaendlerPasswortVergessen } from '../../../../components/HaendlerPasswort'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Passwort setzen',
  description: 'Erstes Passwort für den Händlerbereich setzen oder ein vergessenes ersetzen.',
  robots: { index: false, follow: false },
}

type Props = { searchParams: Promise<{ token?: string }> }

/**
 * Zwei Zustände auf einer Seite:
 *
 *   mit Token  — der Link aus der Einladung oder aus „Passwort vergessen".
 *   ohne Token — das Formular, über das man sich einen neuen Link schickt.
 *
 * Der Token steht in der Adresse. Deshalb trägt die Seite `noindex` und wird
 * nie zwischengespeichert.
 */
export default async function PasswortPage({ searchParams }: Props) {
  const { token } = await searchParams

  return (
    <>
      <section className="page-hero">
        <div className="stripes" />
        <div className="glow glow--primary" style={{ width: 420, height: 420, top: '-30%', right: '4%' }} />
        <div className="container">
          <div className="page-hero__inner">
            <div className="page-hero__text">
              <span className="eyebrow">Händler</span>
              <h1 className="h-lg">{token ? 'Passwort setzen' : 'Passwort vergessen'}</h1>
              <p className="lead" style={{ marginTop: '1.1rem' }}>
                {token
                  ? 'Vergib ein Passwort für deinen Zugang zum Händlerbereich.'
                  : 'Trag deine E-Mail-Adresse ein, dann schicken wir dir einen Link.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {token ? (
            <>
              <HaendlerPasswort token={token} />
              <div style={{ marginTop: 'clamp(2.4rem, 5vw, 3.6rem)' }}>
                <div className="section-head">
                  <span className="eyebrow">Link abgelaufen?</span>
                  <h2 className="h-md">Neuen Link anfordern</h2>
                </div>
                <HaendlerPasswortVergessen />
              </div>
            </>
          ) : (
            <HaendlerPasswortVergessen />
          )}
        </div>
      </section>
    </>
  )
}
