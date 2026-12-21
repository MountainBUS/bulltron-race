import type { DealerAccount } from '../payload-types'
import { formatPrice, toCents } from './format'

/**
 * Preise für angemeldete Händler.
 *
 * GERECHNET WIRD IN CENT, an genau dieser Stelle. Produktkachel, Produktseite,
 * Warenkorb, Kasse und die Bestellung müssen auf denselben Betrag kommen —
 * rechnete jede Seite für sich, liefen sie früher oder später um einen Cent
 * auseinander, und der Händler sähe im Warenkorb etwas anderes als auf der
 * Rechnung.
 *
 * DER WEG VOM LISTENPREIS ZUM HÄNDLERPREIS. In der Datenbank steht die
 * unverbindliche Preisempfehlung als Bruttobetrag, also einschließlich
 * Umsatzsteuer. Der Händler sieht netto:
 *
 *     netto = brutto / (1 + Steuersatz/100) × (1 − Rabatt/100)
 *
 * EINMAL gerundet, am Ende. Zweimal zu runden — erst die Steuer heraus, dann
 * den Rabatt — kann einen Cent kosten, und zwar unterschiedlich je nach Preis.
 *
 * Ob man den Rabatt vom Brutto- oder vom Nettobetrag abzieht, ist dabei egal:
 * Eine Multiplikation mit demselben Faktor führt zum selben Ergebnis.
 *
 * KEINE GUTSCHEINE FÜR HÄNDLER. Ein Gutscheincode ist für Endkunden gedacht.
 * Zusammen mit dem Händlerrabatt wäre er doppelt, und die Prüfung der
 * Mindestbestellwerte rechnete mit Bruttopreisen, die der Händler gar nicht
 * sieht. Warenkorb und Kasse lassen den Code für Händler deshalb aus.
 */

/** Was die Oberfläche vom angemeldeten Händler wissen muss. */
export type HaendlerSicht = {
  id: number
  companyName: string
  discountPercent: number
  paymentOnAccount: boolean
}

export const haendlerSicht = (konto: DealerAccount): HaendlerSicht => ({
  id: konto.id,
  companyName: konto.companyName,
  discountPercent: Number(konto.discountPercent ?? 0),
  /* „Nur wenn ausdrücklich erlaubt" — ein Konto, an dem das Feld nie gesetzt
     wurde, bekommt den Kauf auf Rechnung nicht. Siehe DealerAccounts. */
  paymentOnAccount: konto.paymentOnAccount === true,
})

/**
 * Der Nettopreis einer Einheit in Cent.
 *
 * `bruttoPreis` ist die UVP in Euro, so wie sie am Produkt steht.
 */
export const nettoCent = (bruttoPreis: number, rabattProzent: number, steuersatz: number): number => {
  const brutto = toCents(Number(bruttoPreis) || 0)
  const rabatt = Math.min(Math.max(Number(rabattProzent) || 0, 0), 100)
  const satz = Number(steuersatz) || 0
  return Math.round((brutto / (1 + satz / 100)) * (1 - rabatt / 100))
}

/** Der Nettobetrag eines Bruttobetrags — für Versand und Schwellen. */
export const nettoAusBrutto = (bruttoEuro: number, steuersatz: number): number =>
  Math.round(toCents(Number(bruttoEuro) || 0) / (1 + (Number(steuersatz) || 0) / 100))

export type HaendlerPosten = { nettoCent: number; menge: number }

export type HaendlerSummen = {
  warenNettoCent: number
  versandNettoCent: number
  nettoCent: number
  steuerCent: number
  bruttoCent: number
}

/**
 * Die Summen eines Händlerwarenkorbs.
 *
 * Die Steuer wird EINMAL auf die Gesamtsumme gerechnet, nicht je Position.
 * Position für Position gerundet käme ein anderer Betrag heraus als der, den
 * das Finanzamt erwartet — und als der, den Stripe einzieht.
 */
export const haendlerSummen = (
  posten: HaendlerPosten[],
  versandNettoCent: number,
  steuersatz: number,
): HaendlerSummen => {
  const waren = posten.reduce((summe, p) => summe + p.nettoCent * p.menge, 0)
  const netto = waren + versandNettoCent
  const steuer = Math.round((netto * (Number(steuersatz) || 0)) / 100)
  return {
    warenNettoCent: waren,
    versandNettoCent,
    nettoCent: netto,
    steuerCent: steuer,
    bruttoCent: netto + steuer,
  }
}

/**
 * Versandkosten netto, mit derselben Freigrenze wie im übrigen Shop.
 *
 * Kosten und Freigrenze stehen in den Einstellungen als Bruttobeträge — sie
 * gelten für den Endkundenshop. Für den Vergleich wird deshalb auch die
 * Freigrenze in einen Nettobetrag umgerechnet, sonst griffe sie beim Händler
 * erst bei einem um die Steuer höheren Warenwert.
 */
export const versandNetto = (
  warenNettoCent: number,
  einstellungen: { shippingCost?: number | null; freeShippingFrom?: number | null },
  steuersatz: number,
): number => {
  const grenze = Number(einstellungen.freeShippingFrom ?? 0)
  if (grenze > 0 && warenNettoCent >= nettoAusBrutto(grenze, steuersatz)) return 0
  return nettoAusBrutto(Number(einstellungen.shippingCost ?? 0), steuersatz)
}

/** Centbetrag als Euro-Zeichenkette, wie überall sonst im Shop. */
export const euroAusCent = (cent: number): string => formatPrice(cent / 100)

/* ------------------------------------------------------- Dropshipping ---- */

/** Steht so auf Rechnung, Beleg und in der Stripe-Sitzung. */
export const DROPSHIP_TITEL = 'Dropshipping-Zuschlag'

export type Anschrift = {
  line1?: string | null
  line2?: string | null
  postalCode?: string | null
  city?: string | null
  country?: string | null
}

/** Vergleichbar machen: Gross- und Kleinschreibung und Leerraum zählen nicht. */
const schluessel = (a: Anschrift | null | undefined): string =>
  [a?.line1, a?.postalCode, a?.city, a?.country ?? 'DE']
    .map((teil) => String(teil ?? '').trim().toLowerCase().replace(/\s+/g, ' '))
    .join('|')

/**
 * Weicht die Lieferanschrift von der Rechnungsanschrift ab?
 *
 * DAS ENTSCHEIDET ÜBER DEN ZUSCHLAG, und zwar auf dem Server. Ein Kennzeichen
 * aus dem Browser wäre eine Bitte, keine Feststellung — wer den Zuschlag
 * sparen wollte, müsste es nur weglassen. Verglichen werden Strasse,
 * Postleitzahl, Ort und Land; der Adresszusatz bleibt aussen vor, damit ein
 * ergänztes „Hinterhof" keine Gebühr auslöst.
 */
export const abweichendeAnschrift = (rechnung: Anschrift | null | undefined, lieferung: Anschrift | null | undefined): boolean => {
  if (!lieferung || !lieferung.line1) return false
  return schluessel(rechnung) !== schluessel(lieferung)
}

/**
 * Der Zuschlag in Cent, netto.
 *
 * NUR FÜR HÄNDLER. Marco am 08.12.2026: „Endverbraucher B2C keine Gebühren."
 * Die Entscheidung steht deshalb hier und nicht an vier Aufrufstellen.
 */
export const dropshipCent = (
  /* Es zählt nur, OB ein Händler bestellt — nicht, welcher. Deshalb genügt
     hier irgendein Wahrheitswert; die Aufrufer reichen mal die Sicht, mal den
     Datensatz durch. */
  haendler: unknown,
  abweichend: boolean,
  einstellungen: { dropshipFee?: number | null },
): number => {
  if (!haendler || !abweichend) return 0
  const gebuehr = Number(einstellungen.dropshipFee ?? 0)
  return gebuehr > 0 ? toCents(gebuehr) : 0
}

/** Liegt die Lieferung ausserhalb Deutschlands? Dann Versand nur auf Anfrage. */
export const istAusland = (lieferung: Anschrift | null | undefined): boolean =>
  Boolean(lieferung?.country && lieferung.country.toUpperCase() !== 'DE')
