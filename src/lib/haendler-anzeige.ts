import { cache } from 'react'
import { getSiteSettings } from './payload'
import { angemeldeterHaendler } from './haendler-sitzung'
import { haendlerSicht, type HaendlerSicht } from './haendlerpreis'

/**
 * Was jede Seite braucht, die Preise zeigt: ob ein Händler angemeldet ist und
 * mit welchem Steuersatz gerechnet wird.
 *
 * An einer Stelle und mit `cache` umhüllt, damit eine Produktliste mit zwölf
 * Kacheln nicht zwölfmal dieselbe Prüfung macht.
 */
export const preisSicht = cache(
  async (): Promise<{ haendler: HaendlerSicht | null; steuersatz: number }> => {
    const einstellungen = (await getSiteSettings()) as Record<string, any>
    const steuersatz = Number(einstellungen.taxRate ?? 19)
    const konto = await angemeldeterHaendler()
    return { haendler: konto ? haendlerSicht(konto) : null, steuersatz }
  },
)
