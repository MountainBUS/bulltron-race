import type { Payload } from 'payload'
import { angemeldetesKonto } from './haendler-sitzung'
import { getPayloadClient, getSiteSettings } from './payload'

/**
 * Der Zugang zum Händlerbereich — einmal geprüft, für alle Seiten darin.
 *
 * WARUM NICHT IN EINEM LAYOUT. Die Anmeldeseite liegt selbst unter
 * `/haendlerbereich`. Ein Layout, das die Anmeldung erzwingt, müsste sich
 * also selbst ausnehmen. Stattdessen holt jede Seite hier ihren Zustand und
 * zeigt bei „anmeldung" oder „gesperrt" die passende Vorschaltseite.
 *
 * Drei Zustände, mehr gibt es nicht:
 *   anmeldung — niemand angemeldet
 *   gesperrt  — angemeldet, aber nicht freigegeben
 *   ok        — angemeldet und freigegeben
 */

export type HaendlerZugang =
  | { art: 'anmeldung' }
  | { art: 'gesperrt'; konto: Record<string, any> }
  | {
      art: 'ok'
      konto: Record<string, any>
      einstellungen: Record<string, any>
      payload: Payload
      /* Ein Unterhändler kann selbst keine anlegen — es gibt genau eine Ebene. */
      istUnterhaendler: boolean
      cashbackSatz: number
    }

export const haendlerZugang = async (): Promise<HaendlerZugang> => {
  const konto = (await angemeldetesKonto()) as Record<string, any> | null
  if (!konto) return { art: 'anmeldung' }
  if (konto.approval !== 'freigegeben') return { art: 'gesperrt', konto }

  const payload = await getPayloadClient()
  const einstellungen = (await getSiteSettings()) as Record<string, any>

  return {
    art: 'ok',
    konto,
    einstellungen,
    payload,
    istUnterhaendler: Boolean(konto.parentAccount),
    cashbackSatz: Number(einstellungen.commissionPercent ?? 0),
  }
}

export const STATUS_TEXT: Record<string, string> = {
  angefragt:
    'Deine Anmeldung liegt uns vor. Wir prüfen sie von Hand und melden uns per E-Mail, sobald der Zugang freigeschaltet ist.',
  abgelehnt: 'Dieser Zugang wurde nicht freigegeben. Wenn das ein Versehen ist, ruf uns an — wir klären das.',
  gesperrt: 'Dieser Zugang ist derzeit gesperrt. Bitte wende dich an uns.',
}

export const datumKurz = (wert?: string | null): string =>
  wert
    ? new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'Europe/Berlin' }).format(new Date(wert))
    : ''

export const BESTELLSTATUS: Record<string, string> = {
  enquiry: 'Anfrage',
  open: 'Offen',
  paid: 'Bezahlt',
  processing: 'In Bearbeitung',
  shipped: 'Versendet',
  cancelled: 'Storniert',
  refunded: 'Erstattet',
}
