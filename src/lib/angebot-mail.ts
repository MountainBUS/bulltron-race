/**
 * Die beiden Mails rund um ein Angebot: die an den Kunden und die Erinnerung
 * ans Nachfassen.
 *
 * Beide als HTML und als reiner Text, und beide Fassungen tragen denselben
 * Inhalt. Das ist keine Förmlichkeit: In diesem Projekt fehlte die Rabattzeile
 * einmal nur in der Textfassung, und aufgefallen ist es erst bei einem echten
 * Kauf.
 *
 * KEINE PRODUKTBILDER. Die Bestellbestätigung zeigt sie, weil der Kunde dort
 * wiedererkennen soll, was er gekauft hat. Ein Angebot trägt seine Positionen
 * ohnehin im PDF; die Mail soll den Betrag auf einen Blick zeigen, statt erst
 * 40 KB Anhänge zu laden.
 */

import { formatPrice } from './format'
import {
  FARBE,
  SCHRIFT,
  abschnittsTitel,
  absatz,
  absenderZeilen,
  bereich,
  fussbereich,
  hinweis,
  knopf,
  kopfbereich,
  laender,
  panel,
  postenText,
  postenZeile,
  rahmen,
  rechtsangaben,
  sicher,
  summenZeile,
  type Anhang,
  type Einstellungen,
  type Posten,
} from './mail-bausteine'

export type MailAngebot = {
  quoteNumber: string
  company?: string | null
  customerName?: string | null
  email?: string | null
  phone?: string | null
  street?: string | null
  postalCode?: string | null
  city?: string | null
  country?: string | null
  items: Posten[]
  itemsGross: number
  shipping: number
  grossTotal: number
  validUntil?: Date | null
  sentAt?: Date | null
  intro?: string | null
  outro?: string | null
  internalNote?: string | null
}

const STANDARD_INTRO =
  'vielen Dank für Ihr Interesse. Gern unterbreiten wir Ihnen das folgende Angebot. Alle Einzelheiten stehen im PDF im Anhang.'

const STANDARD_OUTRO =
  'Alle Preise verstehen sich inklusive der gesetzlichen Umsatzsteuer. Dieses Angebot ist freibleibend; ein Vertrag kommt erst mit unserer Auftragsbestätigung zustande.'

const tagFormat = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'long' })

/** Die Anschrift des Kunden, so wie sie am Angebot steht. */
export const kundenZeilen = (a: MailAngebot): string[] =>
  [
    a.company,
    a.customerName,
    a.street,
    [a.postalCode, a.city].filter(Boolean).join(' '),
    a.country && String(a.country).toUpperCase() !== 'DE'
      ? (laender[String(a.country).toUpperCase()] ?? a.country)
      : null,
  ].filter((zeile): zeile is string => Boolean(zeile && String(zeile).trim()))

/** Nur Ziffern und ein führendes Plus — alles andere bricht den tel:-Verweis. */
const waehlbar = (telefon: string): string => telefon.replace(/[^+0-9]/g, '')

const summenTabelle = (a: MailAngebot, preisnotiz?: string | null): string => `
${abschnittsTitel('Positionen')}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
  ${a.items.map((p, i) => postenZeile(p, i === a.items.length - 1)).join('')}
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px">
  ${summenZeile('Zwischensumme', formatPrice(a.itemsGross))}
  ${a.shipping !== 0 ? summenZeile('Versand', formatPrice(a.shipping)) : ''}
  ${summenZeile('Gesamtbetrag', formatPrice(a.grossTotal), true)}
</table>
${
  preisnotiz
    ? `<div style="font-family:${SCHRIFT};font-size:12px;line-height:18px;color:${FARBE.gedaempft};margin-top:12px;text-align:right">${sicher(preisnotiz)}</div>`
    : ''
}`

/* ------------------------------------------------------- Angebot an den Kunden */

export const angebotHtml = (
  a: MailAngebot,
  e: Einstellungen,
  basis: string,
  logo: Anhang | null,
): string => {
  const recht = rechtsangaben(e)
  const rechtslinks = [
    recht.termsUrl ? { text: 'AGB und Widerruf', url: `${basis}${recht.termsUrl}` } : null,
    recht.privacyUrl ? { text: 'Datenschutz', url: `${basis}${recht.privacyUrl}` } : null,
    recht.imprintUrl ? { text: 'Impressum', url: `${basis}${recht.imprintUrl}` } : null,
  ].filter((l): l is { text: string; url: string } => Boolean(l))

  const anrede = a.customerName ? `Guten Tag ${sicher(a.customerName)},` : 'Guten Tag,'

  return rahmen(
    `Angebot ${a.quoteNumber}`,
    `
  ${kopfbereich(logo, 'Ihr Angebot', `Angebot ${a.quoteNumber}`)}

  ${bereich(`
      ${absatz(anrede)}
      ${absatz(sicher(a.intro?.trim() || STANDARD_INTRO), 14)}
  `)}

  ${
    a.validUntil
      ? hinweis('Gültig bis', `Dieses Angebot gilt bis zum ${tagFormat.format(a.validUntil)}.`)
      : ''
  }

  ${bereich(summenTabelle(a, recht.priceNote), '32px 32px 0 32px')}

  ${bereich(absatz(sicher(a.outro?.trim() || STANDARD_OUTRO)), '28px 32px 0 32px')}

  ${
    e.phone
      ? bereich(
          `<div style="text-align:center">${knopf('Rückfragen? Jetzt anrufen', `tel:${waehlbar(String(e.phone))}`)}</div>
           <div style="font-family:${SCHRIFT};font-size:13px;line-height:20px;color:${FARBE.gedaempft};margin-top:12px;text-align:center">${sicher(e.phone)}</div>`,
          '30px 32px 0 32px',
        )
      : ''
  }

  ${panel('Angebot für', kundenZeilen(a).map(sicher).join('<br />'))}

  ${fussbereich(e, rechtslinks)}`,
  )
}

export const angebotText = (a: MailAngebot, e: Einstellungen, basis: string): string => {
  const recht = rechtsangaben(e)
  return [
    a.customerName ? `Guten Tag ${a.customerName},` : 'Guten Tag,',
    '',
    a.intro?.trim() || STANDARD_INTRO,
    '',
    `Angebotsnummer: ${a.quoteNumber}`,
    a.validUntil ? `Gültig bis: ${tagFormat.format(a.validUntil)}` : '',
    '',
    'POSITIONEN',
    ...postenText(a.items),
    '',
    `Zwischensumme: ${formatPrice(a.itemsGross)}`,
    a.shipping !== 0 ? `Versand: ${formatPrice(a.shipping)}` : '',
    `Gesamtbetrag: ${formatPrice(a.grossTotal)}`,
    recht.priceNote ?? '',
    '',
    a.outro?.trim() || STANDARD_OUTRO,
    '',
    'ANGEBOT FÜR',
    ...kundenZeilen(a),
    '',
    'RECHTLICHE HINWEISE',
    recht.termsUrl ? `AGB und Widerruf: ${basis}${recht.termsUrl}` : '',
    recht.privacyUrl ? `Datenschutz: ${basis}${recht.privacyUrl}` : '',
    recht.imprintUrl ? `Impressum: ${basis}${recht.imprintUrl}` : '',
    '',
    ...absenderZeilen(e),
  ]
    .filter((zeile, index, alle) => !(zeile === '' && alle[index - 1] === ''))
    .join('\n')
}

/* ------------------------------------------------- Erinnerung ans Nachfassen */

/**
 * Die Erinnerung geht an Roberto, nicht an den Kunden.
 *
 * Sie wird auf dem Handy gelesen, und der Zweck ist ein Anruf. Deshalb steht
 * die Telefonnummer als Knopf ganz oben, vor den Zahlen — wer die Mail öffnet,
 * soll mit einem Antippen wählen können, ohne zu scrollen. Die Nummer steht
 * zusätzlich als Text darunter, falls ein Client den Knopf verschluckt.
 */
export const erinnerungHtml = (
  a: MailAngebot,
  e: Einstellungen,
  basis: string,
  logo: Anhang | null,
  tage: number,
): string => {
  const kunde = [
    ...kundenZeilen(a).map(sicher),
    a.phone ? `Telefon: ${sicher(a.phone)}` : null,
    a.email
      ? `<a href="mailto:${sicher(a.email)}" style="color:${FARBE.hell};text-decoration:underline">${sicher(a.email)}</a>`
      : null,
  ]
    .filter(Boolean)
    .join('<br />')

  const wer = a.company || a.customerName || 'Kunde'
  const backend = basis ? `${basis}/admin/collections/quotes` : ''

  return rahmen(
    `Nachfassen: ${a.quoteNumber}`,
    `
  ${kopfbereich(logo, `${a.quoteNumber} ist seit ${tage} Tagen offen`, 'Nachfassen')}

  ${bereich(absatz(`${sicher(wer)} hat sich noch nicht gemeldet. Das Angebot hängt als PDF an dieser Mail.`))}

  ${
    a.phone
      ? bereich(
          `<div style="text-align:center">${knopf(`${wer} anrufen`, `tel:${waehlbar(String(a.phone))}`)}</div>
           <div style="font-family:${SCHRIFT};font-size:15px;line-height:22px;color:${FARBE.text};margin-top:12px;text-align:center">${sicher(a.phone)}</div>`,
          '26px 32px 0 32px',
        )
      : bereich(
          `<div style="font-family:${SCHRIFT};font-size:15px;line-height:22px;color:${FARBE.rot};text-align:center">Keine Telefonnummer hinterlegt.</div>`,
          '26px 32px 0 32px',
        )
  }

  ${panel('Kunde', kunde)}

  ${bereich(summenTabelle(a), '6px 32px 0 32px')}

  ${bereich(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
       ${summenZeile('Versendet am', a.sentAt ? tagFormat.format(a.sentAt) : '—')}
       ${a.validUntil ? summenZeile('Gültig bis', tagFormat.format(a.validUntil)) : ''}
     </table>`,
    '20px 32px 0 32px',
  )}

  ${a.internalNote ? hinweis('Notiz', String(a.internalNote)) : ''}

  ${
    backend
      ? bereich(
          `<div style="text-align:center">${knopf('Im Backend öffnen', backend)}</div>`,
          '30px 32px 0 32px',
        )
      : ''
  }

  ${fussbereich(e, [])}`,
  )
}

export const erinnerungText = (a: MailAngebot, basis: string, tage: number): string =>
  [
    `${a.quoteNumber} ist seit ${tage} Tagen raus und noch offen.`,
    '',
    'ANRUFEN:',
    ...kundenZeilen(a).map((z) => `  ${z}`),
    a.phone ? `  Telefon: ${a.phone}` : '  Telefon: nicht hinterlegt',
    a.phone ? `  Direkt wählen: tel:${waehlbar(String(a.phone))}` : '',
    a.email ? `  E-Mail: ${a.email}` : '',
    '',
    'ANGEBOT:',
    a.sentAt ? `  Versendet am ${tagFormat.format(a.sentAt)}` : '',
    a.validUntil ? `  Gültig bis ${tagFormat.format(a.validUntil)}` : '',
    ...postenText(a.items),
    a.shipping !== 0 ? `  Versand — ${formatPrice(a.shipping)}` : '',
    `  Gesamt: ${formatPrice(a.grossTotal)}`,
    a.internalNote ? '' : '',
    a.internalNote ? 'NOTIZ:' : '',
    a.internalNote ? `  ${String(a.internalNote).split('\n').join('\n  ')}` : '',
    '',
    'Das Angebot hängt als PDF an dieser Mail.',
    '',
    basis ? `Im Backend: ${basis}/admin/collections/quotes` : `Im Backend: Shop → Angebote → ${a.quoteNumber}`,
  ]
    .filter((zeile, index, alle) => !(zeile === '' && alle[index - 1] === ''))
    .join('\n')
