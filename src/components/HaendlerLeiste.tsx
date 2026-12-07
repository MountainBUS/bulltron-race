import React from 'react'
import Link from 'next/link'
import { HaendlerAbmelden } from './HaendlerAnmeldung'
import type { HaendlerSicht } from '../lib/haendlerpreis'

/**
 * Die Leiste über der Seite, solange ein Händler angemeldet ist.
 *
 * Sie beantwortet die eine Frage, die sich beim Blick auf einen Preis sofort
 * stellt: Ist das jetzt netto oder brutto? Ohne diesen Hinweis sähe ein
 * Händler Zahlen, die niedriger sind als auf der öffentlichen Seite, ohne zu
 * wissen, warum — und ein geteilter Bildschirm im Betrieb führte zu Rückfragen.
 */
export const HaendlerLeiste = ({ haendler, steuersatz }: { haendler: HaendlerSicht; steuersatz: number }) => (
  <div className="haendler-leiste">
    <div className="container">
      <div className="haendler-leiste__inhalt">
        <span>
          <span className="haendler-leiste__satz">Händlerpreise aktiv</span> — {haendler.companyName},{' '}
          {haendler.discountPercent} % auf die UVP. Alle Preise netto, zzgl. {steuersatz} % Umsatzsteuer.
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '1rem' }}>
          <Link href="/haendlerbereich">Händlerbereich</Link>
          <HaendlerAbmelden className="haendler-leiste__abmelden" />
        </span>
      </div>
    </div>
  </div>
)
