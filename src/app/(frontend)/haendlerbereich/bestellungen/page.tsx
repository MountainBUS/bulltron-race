import React from 'react'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { haendlerZugang, BESTELLSTATUS, datumKurz } from '../../../../lib/haendler-zugang'
import { euroAusCent } from '../../../../lib/haendlerpreis'
import { toCents } from '../../../../lib/format'
import { HaendlerRahmen } from '../../../../components/HaendlerRahmen'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Bestellungen · Händlerbereich',
  robots: { index: false, follow: false },
}

export default async function BestellungenSeite() {
  const zugang = await haendlerZugang()
  /* Wer hier nichts verloren hat, landet auf der Startseite — dort steht die
     Anmeldung und der Hinweis auf eine ausstehende Freigabe. */
  if (zugang.art !== 'ok') redirect('/haendlerbereich')

  const { konto, payload, istUnterhaendler, cashbackSatz } = zugang

  const bestellungen = await payload.find({
    collection: 'orders',
    where: { dealerAccount: { equals: konto.id } },
    limit: 100,
    sort: '-createdAt',
    depth: 0,
    overrideAccess: true,
  })

  return (
    <HaendlerRahmen
      aktiv="bestellungen"
      firma={String(konto.companyName ?? '')}
      kennung={String(konto.email ?? '')}
      titel="Bestellungen"
      lead="Alles, was über diesen Zugang bestellt wurde — mit Zahlweg, Stand und Betrag."
      zeigeUnterhaendler={!istUnterhaendler && cashbackSatz > 0}
    >
      {bestellungen.docs.length === 0 ? (
        <p className="muted">Hier erscheinen deine Bestellungen, sobald die erste eingegangen ist.</p>
      ) : (
        <div className="konto-tabelle__huelle">
          <table className="konto-tabelle">
            <thead>
              <tr>
                <th scope="col">Bestellung</th>
                <th scope="col">Datum</th>
                <th scope="col">Zahlweg</th>
                <th scope="col">Status</th>
                <th scope="col">Betrag</th>
              </tr>
            </thead>
            <tbody>
              {bestellungen.docs.map((bestellung) => {
                const b = bestellung as Record<string, any>
                return (
                  <tr key={b.id}>
                    <td>{b.orderNumber ?? `#${b.id}`}</td>
                    <td>{datumKurz(b.createdAt)}</td>
                    <td>{b.paymentMethod === 'invoice' ? 'Auf Rechnung' : 'Stripe'}</td>
                    <td>{BESTELLSTATUS[b.status] ?? b.status}</td>
                    <td className="mono-num">{euroAusCent(toCents(Number(b.total ?? 0)))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </HaendlerRahmen>
  )
}
