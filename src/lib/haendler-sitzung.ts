import { cache } from 'react'
import { headers } from 'next/headers'
import type { DealerAccount } from '../payload-types'
import { getPayloadClient } from './payload'

/**
 * Das angemeldete Händlerkonto, serverseitig aus dem Cookie gelesen.
 *
 * `payload.auth` prüft das Token und liefert den Datensatz. Zwei Dinge werden
 * danach noch geprüft:
 *
 *   1. DIE SAMMLUNG. Ein angemeldeter Backend-Benutzer ist ebenfalls
 *      `req.user`. Ohne diese Prüfung bekäme er im Shop Händlerpreise zu sehen,
 *      nur weil er im Backend angemeldet ist.
 *   2. DIE FREIGABE. Ein Konto kann nach der Anmeldung gesperrt werden; das
 *      Token gilt dann weiter. Erst diese Prüfung beendet die Wirkung sofort.
 *
 * Mit `cache` umhüllt: Innerhalb einer Anfrage fragen Kopfzeile, Produktliste
 * und Warenkorb unabhängig voneinander — das soll trotzdem eine Prüfung sein.
 */
export const angemeldeterHaendler = cache(async (): Promise<DealerAccount | null> => {
  try {
    const payload = await getPayloadClient()
    const kopfzeilen = await headers()
    const { user } = await payload.auth({ headers: kopfzeilen })
    if (!user || user.collection !== 'dealer-accounts') return null
    const konto = user as unknown as DealerAccount
    if (konto.approval !== 'freigegeben') return null
    return konto
  } catch {
    /* Ein ungültiges oder abgelaufenes Token darf keine Seite zerlegen —
       dann eben ohne Händlerpreise. */
    return null
  }
})

/**
 * Das Konto, egal ob freigegeben: für den Händlerbereich selbst, der einem
 * wartenden Betrieb sagen können muss, dass die Freigabe noch aussteht.
 */
export const angemeldetesKonto = cache(async (): Promise<DealerAccount | null> => {
  try {
    const payload = await getPayloadClient()
    const kopfzeilen = await headers()
    const { user } = await payload.auth({ headers: kopfzeilen })
    if (!user || user.collection !== 'dealer-accounts') return null
    return user as unknown as DealerAccount
  } catch {
    return null
  }
})
