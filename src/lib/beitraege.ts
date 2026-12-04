import type { Post, Product } from '../payload-types'

/**
 * Helfer für den Blog. Alles, was sowohl die Übersicht als auch die
 * Beitragsseite braucht, steht hier an einer Stelle — sonst entscheiden zwei
 * Dateien dasselbe unterschiedlich.
 */

/** Beschriftung der Beitragsarten. Muss zu BEITRAGSART_OPTIONEN passen. */
export const ART_LABEL: Record<string, string> = {
  ratgeber: 'Ratgeber',
  technik: 'Technik',
  unternehmen: 'Aus dem Unternehmen',
}

/* Zeitzone UTC, weil das Datumsfeld tagesgenau gespeichert wird. Ohne die
   Vorgabe rutscht ein Beitrag in westlichen Zeitzonen auf den Vortag. */
const langesDatum = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

export const beitragsDatum = (wert?: string | null): string => {
  if (!wert) return ''
  const d = new Date(wert)
  return Number.isNaN(d.getTime()) ? '' : langesDatum.format(d)
}

/** Für das datetime-Attribut: nur der Tag, ohne Uhrzeit. */
export const datumMaschine = (wert?: string | null): string => (wert ? String(wert).slice(0, 10) : '')

/** Die Zeile unter dem Titel: Datum, Art und — falls gesetzt — der Verfasser. */
export const herkunftsZeile = (beitrag: Post): string =>
  [beitragsDatum(beitrag.publishedAt), ART_LABEL[beitrag.kind ?? 'ratgeber'], beitrag.author]
    .filter(Boolean)
    .join(' · ')

/**
 * Die verknüpften Produkte als echte Datensätze.
 *
 * Mit `depth: 2` liefert Payload Objekte; ohne Tiefe wären es Zahlen. Beides
 * kann vorkommen — etwa wenn jemand die Abfrage später ändert —, deshalb
 * fallen bloße Verweise hier heraus statt die Seite zu zerlegen.
 */
export const verknuepfteProdukte = (beitrag: Post): Product[] =>
  ((beitrag.relatedProducts ?? []) as Array<number | Product>).filter(
    (p): p is Product => typeof p === 'object' && p !== null && 'slug' in p,
  )
