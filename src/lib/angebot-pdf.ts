import {
  anschriftZeichnen,
  datum,
  dokumentOeffnen,
  eckdatenZeichnen,
  euro,
  fussHoehe,
  fussSetzen,
  fussZeilenBauen,
  kopfZeichnen,
  logoLesen,
  satz as satzFormat,
  type PdfAussteller,
  type PdfEmpfaenger,
  type PdfPosition,
} from './pdf-bausteine'

/**
 * Das PDF eines Angebots.
 *
 * EIN ANGEBOT IST KEINE RECHNUNG. Es nennt keinen Leistungszeitpunkt, keine
 * Zahlungsfrist und kein Konto; es weist die Umsatzsteuer nur nachrichtlich
 * aus. Deshalb ein eigenes Dokument und kein weiterer Schalter an der
 * Rechnung — Kopf, Anschrift und Fuß kommen aus denselben Bausteinen.
 *
 * KEINE BERECHNUNG HIER. Was gerechnet wird, steht im Haken der Sammlung
 * `Quotes`; hier wird gesetzt.
 */

export type PdfAngebot = {
  quoteNumber: string
  quoteDate: Date
  validUntil?: Date | null
  items: PdfPosition[]
  itemsGross: number
  shipping: number
  grossTotal: number
  taxRate: number
  intro?: string | null
  outro?: string | null
}

const STANDARD_INTRO =
  'vielen Dank für Ihr Interesse. Gern unterbreiten wir Ihnen das folgende Angebot.'

const STANDARD_OUTRO =
  'Alle Preise verstehen sich inklusive der gesetzlichen Umsatzsteuer. Dieses Angebot ist freibleibend; ein Vertrag kommt erst mit unserer Auftragsbestätigung zustande.'

export const angebotPdf = async (
  angebot: PdfAngebot,
  aussteller: PdfAussteller,
  empfaenger: PdfEmpfaenger,
): Promise<Buffer> => {
  const logo = await logoLesen()

  const blatt = dokumentOeffnen({
    titel: `Angebot ${angebot.quoteNumber}`,
    autor: aussteller.companyName,
    betreff: empfaenger.name ? `Angebot für ${empfaenger.name}` : null,
  })
  const { doc, fertig, links, rechts, breite } = blatt

  kopfZeichnen(blatt, logo, aussteller)
  anschriftZeichnen(blatt, aussteller, empfaenger)

  const eckdaten: [string, string][] = [
    ['Angebotsnummer', angebot.quoteNumber],
    ['Angebotsdatum', datum(angebot.quoteDate)],
  ]
  if (angebot.validUntil) eckdaten.push(['Gültig bis', datum(angebot.validUntil)])
  eckdatenZeichnen(blatt, eckdaten)

  doc.font('Helvetica-Bold').fontSize(18).fillColor('#000000')
  doc.text('Angebot', links, 240)

  doc.font('Helvetica').fontSize(9.5).fillColor('#000000')
  const einleitung = (angebot.intro ?? '').trim() || `Sehr geehrte Damen und Herren,\n\n${STANDARD_INTRO}`
  doc.text(einleitung, links, 268, { width: breite, lineGap: 2 })

  /* --- Positionen --------------------------------------------------------- */
  const spalte = {
    menge: links,
    bezeichnung: links + 40,
    einzel: rechts - 190,
    summe: rechts - 95,
  }

  const fussZeilen = fussZeilenBauen(aussteller)
  const FUSS = fussHoehe(fussZeilen)
  const unterkante = () => doc.page.height - doc.page.margins.bottom - FUSS

  let zeile = Math.max(doc.y + 18, 300)

  const tabellenkopf = (oben: number): number => {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000000')
    doc.text('Menge', spalte.menge, oben)
    doc.text('Bezeichnung', spalte.bezeichnung, oben)
    doc.text('Einzelpreis', spalte.einzel, oben, { width: 85, align: 'right' })
    doc.text('Gesamt', spalte.summe, oben, { width: 95, align: 'right' })
    const naechste = oben + 14
    doc.moveTo(links, naechste).lineTo(rechts, naechste).lineWidth(0.7).strokeColor('#000000').stroke()
    return naechste + 10
  }

  const platz = (hoehe: number, mitTabellenkopf = false) => {
    if (zeile + hoehe <= unterkante()) return
    doc.addPage()
    zeile = doc.page.margins.top
    doc.font('Helvetica').fontSize(8).fillColor('#777777')
    doc.text(`Angebot ${angebot.quoteNumber} · ${datum(angebot.quoteDate)}`, links, zeile, { width: breite })
    zeile += 20
    if (mitTabellenkopf) zeile = tabellenkopf(zeile)
  }

  zeile = tabellenkopf(zeile)

  for (const posten of angebot.items) {
    platz(30, true)
    doc.font('Helvetica').fontSize(9.5).fillColor('#000000')
    doc.text(String(posten.quantity), spalte.menge, zeile, { width: 36 })
    doc.text(posten.title, spalte.bezeichnung, zeile, { width: spalte.einzel - spalte.bezeichnung - 12 })
    const nachTitel = doc.y
    if (posten.sku) {
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
      doc.text(`Art.-Nr. ${posten.sku}`, spalte.bezeichnung, nachTitel + 1, {
        width: spalte.einzel - spalte.bezeichnung - 12,
      })
    }
    doc.font('Helvetica').fontSize(9.5).fillColor('#000000')
    doc.text(euro(posten.unitPrice), spalte.einzel, zeile, { width: 85, align: 'right' })
    doc.text(euro(posten.lineTotal), spalte.summe, zeile, { width: 95, align: 'right' })
    zeile = Math.max(doc.y, zeile + 14) + 8
  }

  /* --- Beträge ------------------------------------------------------------ */
  platz(78)
  doc.moveTo(spalte.einzel, zeile).lineTo(rechts, zeile).lineWidth(0.5).strokeColor('#cccccc').stroke()
  zeile += 10

  const betrag = (bezeichnung: string, wert: string, fett = false) => {
    doc.font(fett ? 'Helvetica-Bold' : 'Helvetica').fontSize(fett ? 11 : 9.5).fillColor('#000000')
    doc.text(bezeichnung, spalte.einzel - 150, zeile, { width: 235, align: 'right' })
    doc.text(wert, spalte.summe, zeile, { width: 95, align: 'right' })
    zeile += fett ? 20 : 15
  }

  betrag('Zwischensumme', euro(angebot.itemsGross))
  if (angebot.shipping !== 0) betrag('Versand', euro(angebot.shipping))
  betrag('Gesamtbetrag', euro(angebot.grossTotal), true)

  /* Nachrichtlich: In den Beträgen steckt die Umsatzsteuer schon drin. */
  const enthalten = angebot.grossTotal - angebot.grossTotal / (1 + angebot.taxRate / 100)
  doc.font('Helvetica').fontSize(8.5).fillColor('#555555')
  doc.text(
    `darin enthalten ${satzFormat.format(angebot.taxRate)} % Umsatzsteuer: ${euro(Math.round(enthalten * 100) / 100)}`,
    spalte.einzel - 150,
    zeile,
    { width: 330, align: 'right' },
  )
  zeile += 22

  /* --- Schlusstext -------------------------------------------------------- */
  const schluss = (angebot.outro ?? '').trim() || STANDARD_OUTRO
  const hoehe = doc.heightOfString(schluss, { width: breite, lineGap: 2 })
  platz(hoehe + 18)
  doc.moveTo(links, zeile).lineTo(rechts, zeile).lineWidth(0.5).strokeColor('#cccccc').stroke()
  zeile += 10
  doc.font('Helvetica').fontSize(9.5).fillColor('#000000')
  doc.text(schluss, links, zeile, { width: breite, lineGap: 2 })

  fussSetzen(blatt, fussZeilen)

  doc.end()
  return fertig
}
