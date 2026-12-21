import React from 'react'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { haendlerZugang } from '../../../../lib/haendler-zugang'
import { cashbackStand } from '../../../../lib/haendler-cashback'
import { HaendlerUnterhaendler } from '../../../../components/HaendlerUnterhaendler'
import { HaendlerRahmen } from '../../../../components/HaendlerRahmen'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Unterhändler · Händlerbereich',
  robots: { index: false, follow: false },
}

export default async function UnterhaendlerSeite() {
  const zugang = await haendlerZugang()
  if (zugang.art !== 'ok') redirect('/haendlerbereich')

  const { konto, payload, istUnterhaendler, cashbackSatz } = zugang

  /* Ein Unterhändler kann selbst keine anlegen — es gibt genau eine Ebene.
     Ohne Cashbacksatz gibt es hier ebenfalls nichts zu sehen. */
  if (istUnterhaendler || cashbackSatz <= 0) redirect('/haendlerbereich')

  const stand = await cashbackStand(payload, konto.id)

  return (
    <HaendlerRahmen
      aktiv="unterhaendler"
      firma={String(konto.companyName ?? '')}
      kennung={String(konto.email ?? '')}
      titel="Unterhändler"
      lead={`Betriebe, die über dich bestellen. Du bekommst ${cashbackSatz} % auf deren Nettoeinkauf.`}
      zeigeUnterhaendler
    >
      <div className="haendler-kennzahl">
        <div className="haendler-kennzahl__kopf">
          <p className="haendler-kennzahl__label">Cashback {stand.jahr}</p>
        </div>
        <p className="haendler-kennzahl__wert">{stand.summe}</p>
        <p className="haendler-kennzahl__sub">
          aus {stand.anzahlBestellungen} bezahlten {stand.anzahlBestellungen === 1 ? 'Bestellung' : 'Bestellungen'}
        </p>
      </div>

      <div style={{ marginTop: '1.8rem' }}>
        <HaendlerUnterhaendler zeilen={stand.unterhaendler} satz={cashbackSatz} jahr={stand.jahr} />
      </div>

      <p className="muted" style={{ marginTop: '1.4rem', maxWidth: '44rem', fontSize: '0.9rem' }}>
        Das Cashback wird einmal im Jahr abgerechnet und danach als Gutschrift ausgezahlt. Gezählt werden bezahlte
        Bestellungen; stornierte und erstattete fallen heraus. Jede Bestellung behält den Satz, der bei ihr galt —
        eine spätere Änderung wirkt erst ab der nächsten.
      </p>
    </HaendlerRahmen>
  )
}
