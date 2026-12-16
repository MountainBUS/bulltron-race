/**
 * Die Rechnung hinter einem Angebot — einmal, für beide Seiten.
 *
 * WARUM HIER. Der Haken in `collections/Quotes.ts` rechnet beim Speichern,
 * die Vorschau im Backend rechnet beim Tippen. Stünden das zweimal
 * geschrieben da, liefen sie früher oder später auseinander, und auf dem
 * Bildschirm stünde ein anderer Preis als auf dem PDF. Deshalb rechnet
 * beides durch dieselben Funktionen.
 *
 * Diese Datei darf nichts aus Payload holen und nichts laden: Sie läuft
 * auch im Browser. Den Listenpreis bekommt sie übergeben.
 */

export type PositionEingabe = {
  listPrice?: number | null
  quantity?: number | null
  discountPercent?: number | null
  unitPriceOverride?: number | null
}

export type PositionErgebnis = {
  quantity: number
  listPrice: number
  discountPercent: number
  unitPrice: number
  lineTotal: number
  /** Woher der Einzelpreis stammt — die Vorschau sagt es dazu. */
  herkunft: 'liste' | 'rabatt' | 'hand'
}

const zahl = (wert: unknown): number => {
  const n = Number(wert)
  return Number.isFinite(n) ? n : 0
}

/**
 * Eine Position rechnen.
 *
 * Preis von Hand schlägt den Prozentsatz: Er ist die ausdrücklichere Angabe.
 * Gerechnet wird in Cent und einmal gerundet — der Einzelpreis ist der
 * gerundete Wert, die Zeilensumme sein Vielfaches. Andersherum (Zeilensumme
 * rechnen, dann durch die Menge teilen) stünde auf dem Angebot ein
 * Einzelpreis, der mit der Menge multipliziert eine andere Summe ergibt als
 * die gedruckte.
 *
 * `listePreis` ist der Preis aus der Produktdatenbank. Fehlt er (Produkt
 * gelöscht, noch nicht geladen), gilt der Wert, der an der Position steht.
 */
export const positionRechnen = (
  position: PositionEingabe,
  listePreis?: number | null,
): PositionErgebnis => {
  const liste = listePreis === null || listePreis === undefined ? zahl(position.listPrice) : zahl(listePreis)
  const menge = Math.max(1, Math.round(zahl(position.quantity) || 1))
  const vonHand = zahl(position.unitPriceOverride)
  const prozent = Math.min(Math.max(zahl(position.discountPercent), 0), 100)

  const einzelCent =
    vonHand > 0 ? Math.round(vonHand * 100) : Math.round(((liste * (100 - prozent)) / 100) * 100)

  return {
    quantity: menge,
    listPrice: liste,
    discountPercent: prozent,
    unitPrice: einzelCent / 100,
    lineTotal: (einzelCent * menge) / 100,
    herkunft: vonHand > 0 ? 'hand' : prozent > 0 ? 'rabatt' : 'liste',
  }
}

/** Warenwert und Gesamtbetrag aus den gerechneten Zeilen und dem Versand. */
export const summenRechnen = (
  zeilen: Pick<PositionErgebnis, 'lineTotal'>[],
  versand?: number | null,
): { itemsGross: number; shipping: number; grossTotal: number } => {
  const warenwert = zeilen.reduce((summe, zeile) => summe + zahl(zeile.lineTotal), 0)
  const fracht = zahl(versand)
  return {
    itemsGross: Math.round(warenwert * 100) / 100,
    shipping: fracht,
    grossTotal: Math.round((warenwert + fracht) * 100) / 100,
  }
}

/**
 * Die im Bruttobetrag enthaltene Umsatzsteuer — nachrichtlich, wie auf dem
 * PDF. Angebote werden brutto gerechnet; die Steuer steckt schon drin.
 */
export const enthalteneUst = (brutto: number, satz: number): number => {
  const prozent = zahl(satz)
  if (prozent <= 0) return 0
  const betrag = zahl(brutto)
  return Math.round((betrag - betrag / (1 + prozent / 100)) * 100) / 100
}
