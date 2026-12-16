import {
  anschriftZeichnen,
  datum,
  dokumentOeffnen,
  eckdatenZeichnen,
  euro,
  fussHoehe,
  fussSetzen,
  fussZeilenBauen,
  geld,
  kopfZeichnen,
  logoLesen,
  satz,
  type PdfAussteller,
  type PdfEmpfaenger,
  type PdfPosition,
} from './pdf-bausteine'

/**
 * Erzeugt das Rechnungs-PDF.
 *
 * Kopf, Anschrift, Fuß und die Formate stehen in `pdf-bausteine.ts` — sie sind
 * bei Rechnung, Gutschrift und Angebot dieselben. Hier steht, was die Rechnung
 * ausmacht: Positionen, Beträge, Steuerausweis und der Zahlungsblock.
 *
 * KEINE BERECHNUNG HIER. Diese Datei setzt nur, was ihr übergeben wird. Was
 * gerechnet wird, steht in `src/lib/rechnung.ts` — sonst gäbe es zwei Stellen,
 * an denen sich eine Rundung ändern könnte.
 */

/* Weiterhin von hier beziehbar: Andere Dateien importieren diese Typen seit
   jeher aus `rechnung-pdf`. */
export type { PdfAussteller, PdfEmpfaenger, PdfPosition }

export type PdfRechnung = {
  storno: boolean
  /**
   * Händlerrechnung: Die Positionen sind Nettobeträge, die Umsatzsteuer kommt
   * obendrauf. Ohne das Kennzeichen enthalten die Preise die Steuer und sie
   * wird unter dem Gesamtbetrag nur ausgewiesen.
   */
  netto?: boolean
  /** Zahlungsziel beim Kauf auf Rechnung. Fehlt, wenn schon bezahlt wurde. */
  dueDate?: Date | null
  invoiceNumber: string
  invoiceDate: Date
  paidAt?: Date | null
  orderNumber?: string | null
  /** Bei einer Stornorechnung: die Nummer der stornierten Rechnung. */
  storniert?: string | null
  cancellationReason?: string | null
  items: PdfPosition[]
  couponCode?: string | null
  discountGross: number
  shippingGross: number
  itemsGross: number
  netTotal: number
  taxRate: number
  taxTotal: number
  grossTotal: number
}

export const rechnungPdf = async (
  rechnung: PdfRechnung,
  aussteller: PdfAussteller,
  empfaenger: PdfEmpfaenger,
): Promise<Buffer> => {
  const logo = await logoLesen()

  const blatt = dokumentOeffnen({
    titel: `${rechnung.storno ? 'Stornorechnung' : 'Rechnung'} ${rechnung.invoiceNumber}`,
    autor: aussteller.companyName,
    betreff: rechnung.orderNumber ? `Bestellung ${rechnung.orderNumber}` : null,
  })
  const { doc, fertig, links, rechts, breite } = blatt

  /* --- Kopf --------------------------------------------------------------- */
  kopfZeichnen(blatt, logo, aussteller)

  /* --- Anschrift des Empfängers ------------------------------------------- */
  anschriftZeichnen(blatt, aussteller, empfaenger)

  /* --- Titel und Eckdaten ------------------------------------------------- */
  doc.font('Helvetica').fontSize(9).fillColor('#000000')
  const eckdaten: [string, string][] = [
    ['Rechnungsnummer', rechnung.invoiceNumber],
    ['Rechnungsdatum', datum(rechnung.invoiceDate)],
    ['Leistungsdatum', datum(rechnung.paidAt ?? rechnung.invoiceDate)],
  ]
  /* Beim Kauf auf Rechnung steht hier, bis wann zu zahlen ist. Bei einer
     sofort bezahlten Bestellung gibt es kein Zahlungsziel. */
  if (rechnung.dueDate) eckdaten.push(['Zahlbar bis', datum(rechnung.dueDate)])
  if (rechnung.orderNumber) eckdaten.push(['Bestellnummer', rechnung.orderNumber])
  if (rechnung.storno && rechnung.storniert) eckdaten.push(['Storniert wird', rechnung.storniert])

  eckdatenZeichnen(blatt, eckdaten)

  doc.font('Helvetica-Bold').fontSize(18).fillColor('#000000')
  doc.text(rechnung.storno ? 'Stornorechnung' : 'Rechnung', links, 240)

  if (rechnung.storno) {
    doc.font('Helvetica').fontSize(9).fillColor('#555555')
    doc.text(
      `Diese Stornorechnung hebt die Rechnung ${rechnung.storniert ?? ''} vollständig auf.${
        rechnung.cancellationReason ? ` Grund: ${rechnung.cancellationReason}` : ''
      }`,
      links,
      266,
      { width: breite },
    )
  }

  /* --- Positionen ---------------------------------------------------------
     Spalten und Umbruch. Der Fuß braucht am Seitenende Platz; `unterkante`
     ist die Linie, ab der nichts mehr gesetzt werden darf. Jeder Block —
     Position, Betragszeile, Schlusstext — fragt vorher `platz()`, nicht nur
     die Positionsschleife wie zuvor. Sonst schob sich der Betragsblock über
     die Fußzeile, sobald eine Rechnung mehr als etwa sechs Posten hatte. */
  const spalte = {
    menge: links,
    bezeichnung: links + 40,
    einzel: rechts - 190,
    summe: rechts - 95,
  }
  const breiteBezeichnung = spalte.einzel - spalte.bezeichnung - 12

  /* Die Zeilen des Fußes stehen hier oben, obwohl sie erst ganz am Ende
     gesetzt werden: Ihre Anzahl bestimmt, wie viel Platz am Seitenende frei
     bleiben muss. */
  const fussZeilen = fussZeilenBauen(aussteller)
  const FUSS = fussHoehe(fussZeilen)
  const unterkante = () => doc.page.height - doc.page.margins.bottom - FUSS

  let zeile = rechnung.storno ? 300 : 282

  /** Zeichnet die Spaltenköpfe und gibt die Zeile darunter zurück. */
  const tabellenkopf = (oben: number): number => {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000000')
    doc.text('Menge', spalte.menge, oben)
    doc.text('Bezeichnung', spalte.bezeichnung, oben)
    doc.text(rechnung.netto ? 'Einzelpreis netto' : 'Einzelpreis', spalte.einzel, oben, { width: 85, align: 'right' })
    doc.text('Gesamt', spalte.summe, oben, { width: 95, align: 'right' })
    let naechste = oben + 14
    doc.moveTo(links, naechste).lineTo(rechts, naechste).lineWidth(0.7).strokeColor('#000000').stroke()
    return naechste + 10
  }

  /**
   * Sorgt dafür, dass `hoehe` Punkte noch auf die Seite passen.
   *
   * Reicht der Platz nicht, beginnt eine neue Seite. Die bekommt einen kurzen
   * Kopf mit der Rechnungsnummer — ein lose abgelegtes zweites Blatt wäre
   * sonst niemandem zuzuordnen, und Nummer wie Aussteller stünden nur auf
   * Blatt eins. Mit `mitTabellenkopf` werden auch die Spaltenüberschriften
   * wiederholt.
   */
  const platz = (hoehe: number, mitTabellenkopf = false) => {
    if (zeile + hoehe <= unterkante()) return
    doc.addPage()
    zeile = doc.page.margins.top
    doc.font('Helvetica').fontSize(8).fillColor('#777777')
    doc.text(
      `${rechnung.storno ? 'Stornorechnung' : 'Rechnung'} ${rechnung.invoiceNumber} · ${datum(rechnung.invoiceDate)}`,
      links,
      zeile,
      { width: breite },
    )
    zeile += 20
    if (mitTabellenkopf) zeile = tabellenkopf(zeile)
  }

  zeile = tabellenkopf(zeile)

  doc.font('Helvetica').fontSize(9.5)
  for (const posten of rechnung.items) {
    const bezeichnung = posten.sku ? `${posten.title}\nArt.-Nr. ${posten.sku}` : posten.title
    const hoehe = doc.heightOfString(bezeichnung, { width: breiteBezeichnung })
    platz(Math.max(hoehe, 12) + 8, true)

    doc.font('Helvetica').fontSize(9.5).fillColor('#000000')
    doc.text(String(posten.quantity), spalte.menge, zeile, { width: 36 })
    doc.text(bezeichnung, spalte.bezeichnung, zeile, { width: breiteBezeichnung })
    doc.text(euro(posten.unitPrice), spalte.einzel, zeile, { width: 85, align: 'right' })
    doc.text(euro(posten.lineTotal), spalte.summe, zeile, { width: 95, align: 'right' })
    zeile += Math.max(hoehe, 12) + 8
  }

  /* --- Beträge ------------------------------------------------------------
     Der ganze Block gehört zusammen; er wird am Stück umbrochen, damit die
     Gesamtsumme nicht allein auf der nächsten Seite steht. */
  const betragsZeilen = 2 + (rechnung.discountGross !== 0 ? 1 : 0)
  platz(betragsZeilen * 15 + 20 + 26 + 12, true)

  doc.moveTo(links, zeile).lineTo(rechts, zeile).lineWidth(0.5).strokeColor('#bbbbbb').stroke()
  zeile += 10

  const betrag = (bezeichnung: string, wert: string, fett = false) => {
    doc.font(fett ? 'Helvetica-Bold' : 'Helvetica').fontSize(fett ? 11 : 9.5).fillColor('#000000')
    doc.text(bezeichnung, spalte.einzel - 120, zeile, { width: 205, align: 'right' })
    doc.text(wert, spalte.summe, zeile, { width: 95, align: 'right' })
    zeile += fett ? 20 : 15
  }

  betrag(rechnung.netto ? 'Zwischensumme netto' : 'Zwischensumme', euro(rechnung.itemsGross))
  if (rechnung.discountGross !== 0) {
    /* Der Rabatt wird abgezogen, steht also mit umgekehrtem Vorzeichen in der
       Spalte. Auf der Stornorechnung sind alle Beträge negativ — dort gibt der
       Rabatt entsprechend etwas zurück und bekommt ein Plus. Ohne diese
       Umkehrung ginge die Spalte nicht auf. */
    const abzug = -rechnung.discountGross
    betrag(
      rechnung.couponCode ? `Rabatt (${rechnung.couponCode})` : 'Rabatt',
      abzug > 0 ? `+${euro(abzug)}` : euro(abzug),
    )
  }
  betrag(rechnung.netto ? 'Versand netto' : 'Versand', euro(rechnung.shippingGross))

  if (rechnung.netto) {
    /* Händlerrechnung: Die Steuer kommt als eigene Zeile obendrauf. Sie unter
       dem Gesamtbetrag nur auszuweisen, wäre hier falsch — in den Positionen
       steckt sie ja nicht drin. */
    betrag('Nettobetrag', euro(rechnung.netTotal))
    betrag(`zzgl. ${satz.format(rechnung.taxRate)} % Umsatzsteuer`, euro(rechnung.taxTotal))
    zeile += 2
    betrag('Gesamtbetrag', euro(rechnung.grossTotal), true)
    zeile += 12
  } else {
    zeile += 2
    betrag('Gesamtbetrag', euro(rechnung.grossTotal), true)

    /* Die Steuerzeile bekommt die volle Satzbreite. Vorher war sie auf 315
       Punkt begrenzt und brach bei negativen Beträgen — also auf jeder
       Stornorechnung — mitten im Nettobetrag um. */
    doc.font('Helvetica').fontSize(8.5).fillColor('#555555')
    doc.text(
      `darin enthalten ${satz.format(rechnung.taxRate)} % Umsatzsteuer: ${euro(
        rechnung.taxTotal,
      )}  ·  Nettobetrag: ${euro(rechnung.netTotal)}`,
      links,
      zeile,
      { width: breite, align: 'right' },
    )
    zeile += 26
  }

  /* --- Schlusstext --------------------------------------------------------
     Nicht auf der Stornorechnung: Dort stünde sonst, der Betrag sei bezahlt
     und die Ware komme in zwei bis vier Werktagen. */
  if (aussteller.invoiceNote && !rechnung.storno) {
    const hoehe = doc.heightOfString(aussteller.invoiceNote, { width: breite })
    platz(hoehe + 6)
    doc.font('Helvetica').fontSize(9.5).fillColor('#000000')
    doc.text(aussteller.invoiceNote, links, zeile, { width: breite })
    zeile = doc.y + 10
  }

  /* --- Bankverbindung -----------------------------------------------------
     Nur, wenn auf Rechnung gekauft wurde: Dann muss der Empfänger wissen,
     wohin er überweist. Bei einer bereits bezahlten Rechnung stünde die
     Kontonummer ohne Anlass da und lüde zu einer zweiten Zahlung ein. */
  if (rechnung.dueDate && !rechnung.storno && aussteller.iban) {
    const zeilen = [
      `Zahlbar bis ${datum(rechnung.dueDate)} ohne Abzug.`,
      [
        aussteller.bankAccountHolder ? `Kontoinhaber: ${aussteller.bankAccountHolder}` : null,
        aussteller.bankName ? `Bank: ${aussteller.bankName}` : null,
      ]
        .filter(Boolean)
        .join('  ·  '),
      [`IBAN: ${aussteller.iban}`, aussteller.bic ? `BIC: ${aussteller.bic}` : null].filter(Boolean).join('  ·  '),
      `Verwendungszweck: ${rechnung.invoiceNumber}`,
    ].filter((eintrag) => eintrag.length > 0)

    const text = zeilen.join('\n')
    const hoehe = doc.heightOfString(text, { width: breite, lineGap: 2 })
    platz(hoehe + 18)
    doc
      .moveTo(links, zeile)
      .lineTo(rechts, zeile)
      .lineWidth(0.5)
      .strokeColor('#cccccc')
      .stroke()
    zeile += 10
    doc.font('Helvetica').fontSize(9.5).fillColor('#000000')
    doc.text(text, links, zeile, { width: breite, lineGap: 2 })
  }

  /* --- Fuß auf jede Seite -------------------------------------------------
     Gesetzt wird er erst jetzt, wo feststeht, wie viele Seiten es geworden
     sind — berechnet wurde er weiter oben, weil der Seitenumbruch seine Höhe
     kennen muss. */

  fussSetzen(blatt, fussZeilen)

  doc.end()
  return fertig
}
