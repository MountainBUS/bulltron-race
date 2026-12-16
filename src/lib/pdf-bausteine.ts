import fs from 'fs/promises'
import path from 'path'
import PDFDocument from 'pdfkit'

/**
 * Die gemeinsamen Teile aller Geschäftsdokumente: Rechnung, Stornorechnung,
 * Gutschrift und Angebot.
 *
 * WARUM AUSGELAGERT. Alle vier tragen denselben Kopf, dieselbe Anschriftzeile,
 * denselben Fuß mit Registerdaten und Bankverbindung. Lägen sie je Dokument
 * eigens da, liefen sie auseinander: Eine neue Bankverbindung stünde auf der
 * Rechnung und nicht auf der Gutschrift, und niemandem fiele es auf.
 *
 * SCHRIFT: Die eingebauten Standardschriften von PDFKit, nicht die Hausschrift.
 * Barlow liegt im Projekt nur als woff und woff2 vor, und beides kann PDFKit
 * nicht einbetten. Helvetica deckt Umlaute, ß und das Euro-Zeichen ab; für ein
 * Dokument, das gelesen und abgeheftet wird, ist Lesbarkeit wichtiger als die
 * Hausschrift.
 *
 * KEINE BERECHNUNG HIER. Diese Datei setzt nur, was ihr übergeben wird.
 */

/* ------------------------------------------------------------- Formate --- */

export const geld = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/* Der Steuersatz soll als „19 %" erscheinen, nicht als „19,00 %". */
export const satz = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
export const euro = (wert: number): string => `${geld.format(wert)} EUR`

/* Ausdrücklich deutsche Zeit: Der Container läuft in UTC. Ein Vorgang am
   1. Januar um 00:30 deutscher Zeit bekäme sonst eine Nummer aus dem neuen
   Jahr, auf dem Papier aber den 31. Dezember. */
export const datum = (wert: Date): string =>
  new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(wert)

/* --------------------------------------------------------------- Typen --- */

export type PdfPosition = {
  title: string
  sku?: string | null
  quantity: number
  unitPrice: number
  lineTotal: number
}

export type PdfAussteller = {
  companyName: string
  street: string
  postalCode: string
  city: string
  phone?: string | null
  email?: string | null
  vatId?: string | null
  taxNumber?: string | null
  registerCourt?: string | null
  registerNumber?: string | null
  managingDirector?: string | null
  invoiceNote?: string | null
  /* Bankverbindung — nur nötig, wenn auf Rechnung gekauft wurde. */
  bankAccountHolder?: string | null
  bankName?: string | null
  iban?: string | null
  bic?: string | null
}

export type PdfEmpfaenger = {
  name?: string | null
  /** USt-IdNr. des Empfängers. Nur bei Händlerrechnungen gefüllt. */
  vatId?: string | null
  line1?: string | null
  line2?: string | null
  postalCode?: string | null
  city?: string | null
  country?: string | null
}

/* ----------------------------------------------------------------- Logo --- */

/**
 * Das Logo für den Kopf. Fehlt es, bleibt der Kopf eben ohne Bild.
 *
 * `logo-hell.png` ist die Fassung für hellen Grund — gemessene mittlere
 * Helligkeit der sichtbaren Pixel 61 gegenüber 202 bei `logo.png` und
 * `logo-mail.png`. Die beiden hellen Fassungen sind für den dunklen
 * Seiten- und Mailhintergrund gemacht; auf weißem Papier verschwindet der
 * Schriftzug „RACE" darin fast vollständig.
 */
export const logoLesen = async (): Promise<Buffer | null> => {
  for (const name of ['logo-hell.png', 'logo.png']) {
    try {
      return await fs.readFile(path.join(process.cwd(), 'public', 'admin', name))
    } catch {
      /* nächster Versuch */
    }
  }
  return null
}

/* ------------------------------------------------------------- Dokument --- */

/* Der Typ des PDFKit-Dokuments. `PDFKit.PDFDocument` ist ein globaler
   Namensraum, den die Typen dieses Projekts nicht bereitstellen; der Weg über
   den Rückgabewert des Konstruktors kommt ohne ihn aus. */
type PdfDoc = InstanceType<typeof PDFDocument>

export type Dokument = {
  doc: PdfDoc
  fertig: Promise<Buffer>
  links: number
  rechts: number
  breite: number
}

/**
 * Öffnet ein A4-Dokument im Hausmaß und sammelt die Ausgabe in einem Puffer.
 *
 * `info` darf keinen Schlüssel mit dem Wert undefined enthalten: PDFKit ruft
 * beim Erzeugen der Datei-Kennung auf jedem Wert `.valueOf()` auf und bricht
 * sonst ab. Deshalb nimmt diese Funktion nur gefüllte Werte entgegen und
 * lässt leere weg.
 */
export const dokumentOeffnen = (angaben: { titel: string; autor: string; betreff?: string | null }): Dokument => {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 50, bottom: 60, left: 55, right: 55 },
    /* Seiten werden gepuffert, damit der Fuß erst am Schluss auf JEDE Seite
       gesetzt werden kann — samt „Seite 1 von 3". Ohne Puffer wüsste die erste
       Seite nicht, wie viele noch folgen. */
    bufferPages: true,
    info: {
      Title: angaben.titel,
      Author: angaben.autor,
      ...(angaben.betreff ? { Subject: angaben.betreff } : {}),
    },
  })

  const teile: Buffer[] = []
  doc.on('data', (stueck: Buffer) => teile.push(stueck))
  const fertig = new Promise<Buffer>((loesen) => doc.on('end', () => loesen(Buffer.concat(teile))))

  const links = doc.page.margins.left
  const rechts = doc.page.width - doc.page.margins.right

  return { doc, fertig, links, rechts, breite: rechts - links }
}

/* ------------------------------------------------------------------ Kopf --- */

/** Logo links, Absenderanschrift rechts. */
export const kopfZeichnen = (
  { doc, links, rechts }: Pick<Dokument, 'doc' | 'links' | 'rechts'>,
  logo: Buffer | null,
  aussteller: PdfAussteller,
): void => {
  if (logo) {
    try {
      doc.image(logo, links, 46, { fit: [150, 34] })
    } catch {
      /* Beschädigtes Bild soll kein Dokument verhindern. */
    }
  }

  doc.font('Helvetica').fontSize(8).fillColor('#555555')
  doc.text(
    [aussteller.companyName, `${aussteller.street}`, `${aussteller.postalCode} ${aussteller.city}`]
      .filter(Boolean)
      .join('\n'),
    rechts - 200,
    46,
    { width: 200, align: 'right' },
  )
}

/**
 * Die Anschrift des Empfängers samt der kleinen Absenderzeile darüber.
 *
 * Der Kasten ist bewusst schmal: Rechts daneben stehen ab 309 Punkt die
 * Eckdaten. Mit 60 Prozent der Satzbreite reichte die Anschrift bis 346 Punkt
 * und schob sich bei langen Firmennamen in die Nummer.
 *
 * `vatIdLabel` steht unter der Anschrift. Auf einer Rechnung an ein
 * Unternehmen ist das dessen USt-IdNr.; auf einer Gutschrift ist es die des
 * Leistungserbringers und gehört dort ebenso hin.
 */
export const anschriftZeichnen = (
  { doc, links, breite }: Pick<Dokument, 'doc' | 'links' | 'breite'>,
  aussteller: PdfAussteller,
  empfaenger: PdfEmpfaenger,
): void => {
  const anschriftBreite = breite * 0.46

  doc.fontSize(7).fillColor('#777777')
  doc.text(
    `${aussteller.companyName} · ${aussteller.street} · ${aussteller.postalCode} ${aussteller.city}`,
    links,
    120,
    { width: anschriftBreite },
  )

  doc.font('Helvetica').fontSize(11).fillColor('#000000')
  doc.text(
    [
      empfaenger.name,
      empfaenger.line1,
      empfaenger.line2,
      [empfaenger.postalCode, empfaenger.city].filter(Boolean).join(' '),
      empfaenger.country && empfaenger.country.toUpperCase() !== 'DE' ? empfaenger.country : null,
    ]
      .filter(Boolean)
      .join('\n'),
    links,
    136,
    { width: anschriftBreite, lineGap: 2 },
  )

  if (empfaenger.vatId) {
    doc.font('Helvetica').fontSize(8.5).fillColor('#555555')
    doc.text(`USt-IdNr. ${empfaenger.vatId}`, links, doc.y + 4, { width: anschriftBreite })
    doc.fillColor('#000000')
  }
}

/** Die Eckdaten rechts neben der Anschrift: Bezeichnung links, Wert fett rechts. */
export const eckdatenZeichnen = (
  { doc, rechts }: Pick<Dokument, 'doc' | 'rechts'>,
  eintraege: [string, string][],
  oben = 136,
): void => {
  doc.font('Helvetica').fontSize(9).fillColor('#000000')
  let y = oben
  for (const [bezeichnung, wert] of eintraege) {
    doc.font('Helvetica').fillColor('#555555').text(bezeichnung, rechts - 230, y, { width: 110 })
    doc.font('Helvetica-Bold').fillColor('#000000').text(wert, rechts - 115, y, { width: 115, align: 'right' })
    y += 14
  }
}

/* ------------------------------------------------------------------ Fuß --- */

/**
 * Die Zeilen des Fußes.
 *
 * Sie werden gebraucht, bevor sie gesetzt werden: Ihre Anzahl bestimmt, wie
 * viel Platz am Seitenende frei bleiben muss. Vorher stand dafür eine feste
 * Zahl im Code — als die Bankverbindung als vierte Zeile dazukam, reichte sie
 * nicht mehr, und der Trennstrich lief auf einer vollen Seite in die letzte
 * Position.
 *
 * BANKVERBINDUNG AUF JEDEM DOKUMENT, auch auf einem bezahlten: So steht sie
 * dort, wo sie auf einem Geschäftsbrief üblicherweise steht, und ist bei
 * Rückfragen zur Hand.
 */
export const fussZeilenBauen = (aussteller: PdfAussteller): string[] =>
  [
    [aussteller.companyName, aussteller.street, `${aussteller.postalCode} ${aussteller.city}`]
      .filter(Boolean)
      .join(' · '),
    [
      aussteller.phone ? `Telefon ${aussteller.phone}` : null,
      aussteller.email ? aussteller.email : null,
      aussteller.managingDirector ? `Geschäftsführung: ${aussteller.managingDirector}` : null,
    ]
      .filter(Boolean)
      .join(' · '),
    [
      aussteller.vatId ? `USt-IdNr. ${aussteller.vatId}` : null,
      !aussteller.vatId && aussteller.taxNumber ? `Steuernummer ${aussteller.taxNumber}` : null,
      aussteller.registerCourt && aussteller.registerNumber
        ? `${aussteller.registerCourt}, ${aussteller.registerNumber}`
        : null,
    ]
      .filter(Boolean)
      .join(' · '),
    [
      aussteller.bankName ? aussteller.bankName : null,
      aussteller.iban ? `IBAN ${aussteller.iban}` : null,
      aussteller.bic ? `BIC ${aussteller.bic}` : null,
    ]
      .filter(Boolean)
      .join(' · '),
  ].filter((z) => z.length > 0)

/**
 * Höhe, die der Fuß am unteren Rand beansprucht: die Zeilen selbst, der
 * Abstand darüber und der Trennstrich zehn Punkt höher, plus etwas Luft.
 */
export const fussHoehe = (fussZeilen: string[]): number => fussZeilen.length * 11 + 8 + 10 + 6

/**
 * Setzt den Fuß auf jede Seite.
 *
 * Erst jetzt, wo feststeht, wie viele Seiten es geworden sind — berechnet
 * wurde seine Höhe vorher, weil der Seitenumbruch sie kennen muss.
 */
export const fussSetzen = (
  { doc, links, rechts, breite }: Pick<Dokument, 'doc' | 'links' | 'rechts' | 'breite'>,
  fussZeilen: string[],
): void => {
  const bereich = doc.bufferedPageRange()
  for (let seite = 0; seite < bereich.count; seite += 1) {
    doc.switchToPage(bereich.start + seite)
    const fussOben = doc.page.height - doc.page.margins.bottom - fussZeilen.length * 11 - 8
    doc.moveTo(links, fussOben - 10).lineTo(rechts, fussOben - 10).lineWidth(0.5).strokeColor('#dddddd').stroke()
    doc.font('Helvetica').fontSize(7.5).fillColor('#777777')
    doc.text(fussZeilen.join('\n'), links, fussOben, { width: breite, align: 'center', lineGap: 2 })
    if (bereich.count > 1) {
      doc.text(`Seite ${seite + 1} von ${bereich.count}`, links, fussOben - 24, { width: breite, align: 'right' })
    }
  }
}
