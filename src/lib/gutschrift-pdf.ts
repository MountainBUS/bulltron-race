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
} from './pdf-bausteine'

/**
 * Das PDF der Gutschrift über das Jahres-Cashback eines Händlers.
 *
 * WARUM EINE GUTSCHRIFT UND KEINE RECHNUNG. Das Cashback ist eine Leistung des
 * Händlers an den Shop — er hat den Unterhändler vermittelt und betreut. Üblich
 * ist, dass nicht der Händler eine Rechnung schreibt, sondern der Shop über
 * dessen Leistung abrechnet: eine Gutschrift nach § 14 Abs. 2 UStG. Deshalb
 * steht das Wort „Gutschrift" auf dem Dokument, und deshalb steht unter der
 * Anschrift die Umsatzsteuer-Identifikationsnummer des HÄNDLERS: Er ist der
 * Leistungserbringer.
 *
 * KEINE BERECHNUNG HIER. Diese Datei setzt nur, was ihr übergeben wird.
 */

export type GutschriftZeile = {
  subName: string
  orderCount: number
  base: number
  percent: number
  amount: number
}

export type PdfGutschrift = {
  creditNumber: string
  creditDate: Date
  year: number
  zeilen: GutschriftZeile[]
  netTotal: number
  taxRate: number
  taxTotal: number
  grossTotal: number
}

export const gutschriftPdf = async (
  gutschrift: PdfGutschrift,
  aussteller: PdfAussteller,
  empfaenger: PdfEmpfaenger,
): Promise<Buffer> => {
  const logo = await logoLesen()

  const blatt = dokumentOeffnen({
    titel: `Gutschrift ${gutschrift.creditNumber}`,
    autor: aussteller.companyName,
    betreff: `Jahres-Cashback ${gutschrift.year}`,
  })
  const { doc, fertig, links, rechts, breite } = blatt

  kopfZeichnen(blatt, logo, aussteller)
  anschriftZeichnen(blatt, aussteller, empfaenger)
  eckdatenZeichnen(blatt, [
    ['Gutschriftnummer', gutschrift.creditNumber],
    ['Gutschriftdatum', datum(gutschrift.creditDate)],
    ['Abrechnungsjahr', String(gutschrift.year)],
  ])

  doc.font('Helvetica-Bold').fontSize(18).fillColor('#000000')
  doc.text('Gutschrift', links, 240)

  doc.font('Helvetica').fontSize(9).fillColor('#555555')
  doc.text(
    `Jahres-Cashback für vermittelte Unterhändler, Abrechnungsjahr ${gutschrift.year}. ` +
      /* Geschütztes Leerzeichen: Sonst bricht die Zeile zwischen dem
         Paragrafenzeichen und der Ziffer um. */
      'Abgerechnet wird im Gutschriftverfahren nach §\u00A014 Abs. 2 UStG.',
    links,
    266,
    { width: breite },
  )

  /* --- Positionen --------------------------------------------------------- */
  const spalte = {
    name: links,
    anzahl: rechts - 290,
    grundlage: rechts - 230,
    satz: rechts - 130,
    betrag: rechts - 80,
  }

  const fussZeilen = fussZeilenBauen(aussteller)
  const FUSS = fussHoehe(fussZeilen)
  const unterkante = () => doc.page.height - doc.page.margins.bottom - FUSS

  let zeile = 300

  const tabellenkopf = (oben: number): number => {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000000')
    doc.text('Unterhändler', spalte.name, oben)
    doc.text('Best.', spalte.anzahl, oben, { width: 50, align: 'right' })
    doc.text('Nettoeinkauf', spalte.grundlage, oben, { width: 90, align: 'right' })
    doc.text('Satz', spalte.satz, oben, { width: 40, align: 'right' })
    doc.text('Cashback', spalte.betrag, oben, { width: 80, align: 'right' })
    const naechste = oben + 14
    doc.moveTo(links, naechste).lineTo(rechts, naechste).lineWidth(0.7).strokeColor('#000000').stroke()
    return naechste + 10
  }

  const platz = (hoehe: number, mitTabellenkopf = false) => {
    if (zeile + hoehe <= unterkante()) return
    doc.addPage()
    zeile = doc.page.margins.top
    doc.font('Helvetica').fontSize(8).fillColor('#777777')
    doc.text(`Gutschrift ${gutschrift.creditNumber} · ${datum(gutschrift.creditDate)}`, links, zeile, {
      width: breite,
    })
    zeile += 20
    if (mitTabellenkopf) zeile = tabellenkopf(zeile)
  }

  zeile = tabellenkopf(zeile)

  for (const z of gutschrift.zeilen) {
    platz(26, true)
    doc.font('Helvetica').fontSize(9.5).fillColor('#000000')
    doc.text(z.subName, spalte.name, zeile, { width: spalte.anzahl - spalte.name - 12 })
    doc.text(String(z.orderCount), spalte.anzahl, zeile, { width: 50, align: 'right' })
    doc.text(euro(z.base), spalte.grundlage, zeile, { width: 90, align: 'right' })
    doc.text(`${satzFormat.format(z.percent)} %`, spalte.satz, zeile, { width: 40, align: 'right' })
    doc.text(euro(z.amount), spalte.betrag, zeile, { width: 80, align: 'right' })
    zeile = Math.max(doc.y, zeile + 14) + 6
  }

  /* --- Beträge ------------------------------------------------------------ */
  platz(74)
  doc.moveTo(spalte.grundlage, zeile).lineTo(rechts, zeile).lineWidth(0.5).strokeColor('#cccccc').stroke()
  zeile += 10

  const betrag = (bezeichnung: string, wert: string, fett = false) => {
    doc.font(fett ? 'Helvetica-Bold' : 'Helvetica').fontSize(fett ? 11 : 9.5).fillColor('#000000')
    doc.text(bezeichnung, spalte.grundlage - 120, zeile, { width: 210, align: 'right' })
    doc.text(wert, spalte.betrag - 10, zeile, { width: 90, align: 'right' })
    zeile += fett ? 20 : 15
  }

  betrag('Nettobetrag', euro(gutschrift.netTotal))
  betrag(`zzgl. ${satzFormat.format(gutschrift.taxRate)} % Umsatzsteuer`, euro(gutschrift.taxTotal))
  betrag('Gutschriftbetrag', euro(gutschrift.grossTotal), true)

  /* --- Schlusstext -------------------------------------------------------- */
  const schluss = [
    'Die Umsatzsteuer wird vom Leistungserbringer geschuldet.',
    'Widerspricht der Leistungserbringer dieser Gutschrift, verliert sie ihre Wirkung als Rechnung.',
    'Der Betrag wird auf das uns bekannte Konto überwiesen.',
  ].join('\n')

  const hoehe = doc.heightOfString(schluss, { width: breite, lineGap: 2 })
  platz(hoehe + 18)
  doc.moveTo(links, zeile).lineTo(rechts, zeile).lineWidth(0.5).strokeColor('#cccccc').stroke()
  zeile += 10
  doc.font('Helvetica').fontSize(9).fillColor('#555555')
  doc.text(schluss, links, zeile, { width: breite, lineGap: 2 })

  fussSetzen(blatt, fussZeilen)

  doc.end()
  return fertig
}
