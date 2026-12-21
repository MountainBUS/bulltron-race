import type { Payload } from 'payload'
import { euroAusCent } from './haendlerpreis'
import { toCents } from './format'
import { istBezahlt } from './unterhaendler'
import type { UnterhaendlerZeile } from '../components/HaendlerUnterhaendler'

/**
 * Das aufgelaufene Cashback eines Händlers im laufenden Jahr, samt seiner
 * Unterhändler.
 *
 * WARUM AN EINER STELLE. Die Startseite zeigt die Summe gross, die Seite
 * „Unterhändler" dieselbe Zahl aufgeschlüsselt. Zweimal gerechnet wären es
 * früher oder später zwei verschiedene Zahlen.
 *
 * GERECHNET WIRD AUS DEN BETRÄGEN, DIE AN DEN BESTELLUNGEN STEHEN, nicht aus
 * dem heute geltenden Satz: Jede Bestellung behält den Satz, der bei ihr galt.
 * Nur bezahlte Bestellungen zählen — Provision auf Geld, das noch nicht da
 * ist, wäre ein Vorschuss.
 */

export type CashbackStand = {
  jahr: number
  /** Summe in Cent, damit die Anzeige nicht noch einmal rundet. */
  summeCent: number
  summe: string
  anzahlBestellungen: number
  unterhaendler: UnterhaendlerZeile[]
}

export const cashbackStand = async (
  payload: Payload,
  kontoId: number | string,
  jahr = new Date().getFullYear(),
): Promise<CashbackStand> => {
  const konten = await payload.find({
    collection: 'dealer-accounts',
    where: { parentAccount: { equals: kontoId } },
    limit: 200,
    sort: 'companyName',
    depth: 0,
    overrideAccess: true,
  })

  const bestellungen = await payload.find({
    collection: 'orders',
    where: {
      commissionParent: { equals: kontoId },
      createdAt: { greater_than_equal: `${jahr}-01-01T00:00:00.000Z` },
    },
    limit: 2000,
    depth: 0,
    overrideAccess: true,
  })

  const summe = new Map<number, { betrag: number; anzahl: number }>()
  let gesamt = 0
  let gezaehlt = 0

  for (const roh of bestellungen.docs as Record<string, any>[]) {
    if (!istBezahlt(roh.status)) continue
    const wessen = typeof roh.dealerAccount === 'object' ? roh.dealerAccount?.id : roh.dealerAccount
    if (!wessen) continue
    const betrag = Number(roh.commissionAmount ?? 0)
    const bisher = summe.get(Number(wessen)) ?? { betrag: 0, anzahl: 0 }
    summe.set(Number(wessen), { betrag: bisher.betrag + betrag, anzahl: bisher.anzahl + 1 })
    gesamt += betrag
    gezaehlt += 1
  }

  const unterhaendler: UnterhaendlerZeile[] = (konten.docs as Record<string, any>[]).map((k) => {
    const eintrag = summe.get(Number(k.id)) ?? { betrag: 0, anzahl: 0 }
    return {
      id: Number(k.id),
      companyName: String(k.companyName ?? ''),
      email: String(k.email ?? ''),
      approval: String(k.approval ?? 'angefragt'),
      commissionPercent: Number(k.commissionPercent ?? 0),
      jahrBetrag: euroAusCent(toCents(eintrag.betrag)),
      jahrBestellungen: eintrag.anzahl,
    }
  })

  return {
    jahr,
    summeCent: toCents(gesamt),
    summe: euroAusCent(toCents(gesamt)),
    anzahlBestellungen: gezaehlt,
    unterhaendler,
  }
}
