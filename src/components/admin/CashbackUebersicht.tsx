import React from 'react'
import { getPayloadClient } from '../../lib/payload'
import { istBezahlt } from '../../lib/unterhaendler'

/**
 * Das aufgelaufene Cashback je Händler, oben im Dashboard des Backends.
 *
 * WOFÜR. Am Jahresende wird abgerechnet und ausgezahlt; bis dahin soll
 * ersichtlich sein, worauf das hinausläuft — und zwar ohne dass jemand die
 * Bestellungen durchzählt. Die Zahlen stehen daneben auch im Händlerbereich,
 * dort allerdings nur die des angemeldeten Händlers.
 *
 * GERECHNET WIRD AUS DEN BETRÄGEN AN DEN BESTELLUNGEN, nicht aus dem heute
 * geltenden Satz: So steht hier dieselbe Zahl, die die Jahresabrechnung
 * ergeben wird.
 *
 * Gibt es keine Unterhändler, rendert der Baustein nichts.
 */

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })

type Zeile = {
  id: number
  name: string
  unterhaendler: number
  laufend: number
  vorjahr: number
  abgerechnet: string | null
}

export const CashbackUebersicht = async () => {
  const jahr = new Date().getFullYear()
  let zeilen: Zeile[] = []

  try {
    const payload = await getPayloadClient()

    const konten = await payload.find({
      collection: 'dealer-accounts',
      limit: 2000,
      depth: 0,
      overrideAccess: true,
    })
    const alle = konten.docs as Record<string, any>[]

    /* Wer führt überhaupt Unterhändler? Ohne einen gibt es nichts zu zeigen. */
    const kinderJe = new Map<number, number>()
    for (const k of alle) {
      const elter = typeof k.parentAccount === 'object' ? k.parentAccount?.id : k.parentAccount
      if (!elter) continue
      kinderJe.set(Number(elter), (kinderJe.get(Number(elter)) ?? 0) + 1)
    }
    if (kinderJe.size === 0) return null

    const bestellungen = await payload.find({
      collection: 'orders',
      where: {
        commissionParent: { exists: true },
        createdAt: { greater_than_equal: `${jahr - 1}-01-01T00:00:00.000Z` },
      },
      limit: 20000,
      depth: 0,
      overrideAccess: true,
    })

    const summe = new Map<number, { laufend: number; vorjahr: number }>()
    for (const roh of bestellungen.docs as Record<string, any>[]) {
      if (!istBezahlt(roh.status)) continue
      const elter = typeof roh.commissionParent === 'object' ? roh.commissionParent?.id : roh.commissionParent
      if (!elter) continue
      const istJahr = Number(String(roh.createdAt).slice(0, 4))
      const bisher = summe.get(Number(elter)) ?? { laufend: 0, vorjahr: 0 }
      const betrag = Number(roh.commissionAmount ?? 0)
      if (istJahr === jahr) bisher.laufend += betrag
      else if (istJahr === jahr - 1) bisher.vorjahr += betrag
      summe.set(Number(elter), bisher)
    }

    /* Gibt es schon eine Abrechnung? Dann interessiert hier ihr Stand mehr als
       die nachgerechnete Zahl. Gesucht wird in beiden Jahren: Abgerechnet
       wird in der Regel im Januar für das Jahr davor, es kann aber auch
       unterjährig geschehen. Gezeigt wird die jüngste gefundene. */
    const abrechnungen = await payload.find({
      collection: 'commission-statements',
      where: { year: { greater_than_equal: jahr - 1 } },
      limit: 2000,
      sort: 'year',
      depth: 0,
      overrideAccess: true,
    })
    const standJe = new Map<number, string>()
    for (const a of abrechnungen.docs as Record<string, any>[]) {
      const wem = typeof a.dealerAccount === 'object' ? a.dealerAccount?.id : a.dealerAccount
      if (!wem) continue
      const wie = a.creditNumber
        ? `Gutschrift ${a.creditNumber}`
        : a.status === 'festgeschrieben'
          ? 'festgeschrieben'
          : 'Entwurf'
      standJe.set(Number(wem), `${a.year}: ${wie}`)
    }

    zeilen = [...kinderJe.entries()]
      .map(([id, anzahl]) => {
        const konto = alle.find((k) => Number(k.id) === id)
        const betraege = summe.get(id) ?? { laufend: 0, vorjahr: 0 }
        return {
          id,
          name: String(konto?.companyName ?? `Konto ${id}`),
          unterhaendler: anzahl,
          laufend: betraege.laufend,
          vorjahr: betraege.vorjahr,
          abgerechnet: standJe.get(id) ?? null,
        }
      })
      .sort((a, b) => b.laufend - a.laufend || a.name.localeCompare(b.name, 'de'))
  } catch {
    /* Beim ersten Start kann die Tabelle noch fehlen. Dann lieber nichts
       zeigen als das Dashboard zerlegen. */
    return null
  }

  if (zeilen.length === 0) return null

  const zelle: React.CSSProperties = { padding: '0.35rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.08)' }
  const rechts: React.CSSProperties = { ...zelle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }

  return (
    <div
      style={{
        border: '1px solid rgba(255,255,255,0.14)',
        padding: '1.1rem 1.3rem',
        marginBottom: '1.6rem',
        borderRadius: 3,
      }}
    >
      <h3 style={{ margin: '0 0 0.2rem', fontSize: '1rem' }}>Jahres-Cashback der Händler</h3>
      <p style={{ margin: '0 0 0.9rem', opacity: 0.75, fontSize: '0.88rem' }}>
        Aufgelaufen aus bezahlten Bestellungen der Unterhändler. Abgerechnet wird einmal im Jahr unter Shop →
        Provisionsabrechnungen; die Gutschrift entsteht dort auf Knopfdruck.
      </p>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
        <thead>
          <tr style={{ textAlign: 'left', opacity: 0.7 }}>
            <th style={zelle}>Händler</th>
            <th style={{ ...rechts, textAlign: 'right' }}>Unterhändler</th>
            <th style={{ ...rechts, textAlign: 'right' }}>{jahr}</th>
            <th style={{ ...rechts, textAlign: 'right' }}>{jahr - 1}</th>
            <th style={zelle}>Abgerechnet</th>
          </tr>
        </thead>
        <tbody>
          {zeilen.map((z) => (
            <tr key={z.id}>
              <td style={zelle}>
                <a href={`/admin/collections/dealer-accounts/${z.id}`}>{z.name}</a>
              </td>
              <td style={rechts}>{z.unterhaendler}</td>
              <td style={rechts}>{euro.format(z.laufend)}</td>
              <td style={rechts}>{euro.format(z.vorjahr)}</td>
              <td style={{ ...zelle, opacity: z.abgerechnet ? 1 : 0.55 }}>{z.abgerechnet ?? 'noch nicht'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
