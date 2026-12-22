/**
 * Eine Vorlage für die Mails, die weder Bestellung noch Angebot sind:
 * Einladung in den Händlerbereich, Passwort-Link, Eingangsbestätigung einer
 * Anfrage und die Meldungen ans Haus.
 *
 * WARUM EINE VORLAGE. Diese Mails unterscheiden sich fast nur im Text. Jede
 * einzeln zu gestalten hieße, dieselbe Tabellenstruktur acht Mal zu schreiben
 * und sie beim nächsten Umbau acht Mal zu ändern. Hier wird einmal beschrieben,
 * was eine Mail enthalten kann; jede Mail füllt davon aus, was sie braucht.
 *
 * HTML UND TEXT AUS DERSELBEN BESCHREIBUNG. Beide Fassungen entstehen aus
 * demselben Objekt. Damit kann nicht passieren, was in diesem Projekt schon
 * vorkam: ein Inhalt, der nur im HTML steht und jedem fehlt, dessen Client
 * reinen Text anzeigt.
 */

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

export type Vorlage = {
  /** Steht im <title> der Mail. */
  titel: string
  /** Die große Zeile im Kopf. */
  ueberschrift: string
  /** Die kleine rote Zeile darüber. */
  unterzeile: string
  anrede?: string | null
  /** Fließtext, ein Eintrag je Absatz. */
  absaetze?: string[]
  /** Eine Aufzählung unter den Absätzen. */
  punkte?: string[]
  /** Knopf mit Ziel. Die Adresse steht darunter zusätzlich als Text. */
  knopf?: { text: string; url: string; adresseZeigen?: boolean } | null
  /** Hervorgehobener Kasten mit roter Kante. */
  kasten?: { titel: string; text: string } | null
  /** Abgesetzte Blöcke, etwa eine Anschrift. */
  bloecke?: Array<{ titel: string; zeilen: string[] }>
  /** Positionen mit Summenzeilen. */
  posten?: { titel: string; zeilen: Posten[]; summen: Array<{ bezeichnung: string; betrag: string; stark?: boolean }> } | null
  /** Text unter allem, vor dem Fuß. */
  schluss?: string[]
  /** AGB, Datenschutz, Impressum — nur für Mails, die nach außen gehen. */
  rechtslinks?: boolean
}

const aufzaehlung = (punkte: string[]): string => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px">
  ${punkte
    .map(
      (p) => `<tr>
    <td width="18" style="font-family:${SCHRIFT};font-size:15px;line-height:25px;color:${FARBE.rot};vertical-align:top">&bull;</td>
    <td style="font-family:${SCHRIFT};font-size:15px;line-height:25px;color:${FARBE.text};vertical-align:top;padding-bottom:4px">${sicher(p)}</td>
  </tr>`,
    )
    .join('')}
</table>`

export const vorlageHtml = (
  v: Vorlage,
  e: Einstellungen,
  basis: string,
  logo: Anhang | null,
): string => {
  const recht = rechtsangaben(e)
  const rechtslinks = v.rechtslinks
    ? [
        recht.termsUrl ? { text: 'AGB und Widerruf', url: `${basis}${recht.termsUrl}` } : null,
        recht.privacyUrl ? { text: 'Datenschutz', url: `${basis}${recht.privacyUrl}` } : null,
        recht.imprintUrl ? { text: 'Impressum', url: `${basis}${recht.imprintUrl}` } : null,
      ].filter((l): l is { text: string; url: string } => Boolean(l))
    : []

  const einleitung = [
    v.anrede ? absatz(sicher(v.anrede)) : '',
    ...(v.absaetze ?? []).map((a, i) => absatz(sicher(a), i === 0 && !v.anrede ? 0 : 14)),
    v.punkte && v.punkte.length > 0 ? aufzaehlung(v.punkte) : '',
  ]
    .filter(Boolean)
    .join('\n')

  return rahmen(
    v.titel,
    `
  ${kopfbereich(logo, v.ueberschrift, v.unterzeile)}

  ${einleitung ? bereich(einleitung) : ''}

  ${
    v.knopf
      ? bereich(
          `<div style="text-align:center">${knopf(v.knopf.text, v.knopf.url)}</div>${
            v.knopf.adresseZeigen === false
              ? ''
              : `<div style="font-family:${SCHRIFT};font-size:12px;line-height:19px;color:${FARBE.gedaempft};margin-top:14px;text-align:center;word-break:break-all">${sicher(v.knopf.url)}</div>`
          }`,
          '28px 32px 0 32px',
        )
      : ''
  }

  ${v.kasten ? hinweis(v.kasten.titel, v.kasten.text) : ''}

  ${
    v.posten
      ? bereich(
          `${abschnittsTitel(v.posten.titel)}
           <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
             ${v.posten.zeilen.map((p, i) => postenZeile(p, i === v.posten!.zeilen.length - 1)).join('')}
           </table>
           ${
             v.posten.summen.length > 0
               ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px">
                    ${v.posten.summen.map((s) => summenZeile(s.bezeichnung, s.betrag, s.stark)).join('')}
                  </table>`
               : ''
           }`,
          '32px 32px 0 32px',
        )
      : ''
  }

  ${(v.bloecke ?? []).map((b) => panel(b.titel, b.zeilen.map(sicher).join('<br />'))).join('')}

  ${(v.schluss ?? []).length > 0 ? bereich((v.schluss ?? []).map((s, i) => absatz(sicher(s), i === 0 ? 0 : 14)).join('\n'), '30px 32px 14px 32px') : ''}

  ${fussbereich(e, rechtslinks)}`,
  )
}

export const vorlageText = (v: Vorlage, e: Einstellungen, basis: string): string => {
  const recht = rechtsangaben(e)
  return [
    v.anrede ?? '',
    v.anrede ? '' : null,
    ...(v.absaetze ?? []).flatMap((a) => [a, '']),
    ...(v.punkte ?? []).map((p) => `  - ${p}`),
    (v.punkte ?? []).length > 0 ? '' : null,
    v.knopf ? `${v.knopf.text}:` : null,
    v.knopf ? v.knopf.url : null,
    v.knopf ? '' : null,
    v.kasten ? v.kasten.titel.toUpperCase() : null,
    v.kasten ? v.kasten.text : null,
    v.kasten ? '' : null,
    v.posten ? v.posten.titel.toUpperCase() : null,
    ...(v.posten ? postenText(v.posten.zeilen) : []),
    ...(v.posten ? v.posten.summen.map((s) => `${s.bezeichnung}: ${s.betrag}`) : []),
    v.posten ? '' : null,
    ...(v.bloecke ?? []).flatMap((b) => [b.titel.toUpperCase(), ...b.zeilen, '']),
    ...(v.schluss ?? []).flatMap((s) => [s, '']),
    /* Die Überschrift nur, wenn auch ein Link darunter steht: Sind in den
       Einstellungen keine Rechtstexte hinterlegt, stünde sonst eine leere
       Rubrik in der Mail. */
    ...(v.rechtslinks && (recht.termsUrl || recht.privacyUrl || recht.imprintUrl)
      ? [
          'RECHTLICHE HINWEISE',
          recht.termsUrl ? `AGB und Widerruf: ${basis}${recht.termsUrl}` : '',
          recht.privacyUrl ? `Datenschutz: ${basis}${recht.privacyUrl}` : '',
          recht.imprintUrl ? `Impressum: ${basis}${recht.imprintUrl}` : '',
          '',
        ]
      : []),
    ...absenderZeilen(e),
  ]
    .filter((zeile): zeile is string => zeile !== null)
    .filter((zeile, index, alle) => !(zeile === '' && (index === 0 || alle[index - 1] === '')))
    .join('\n')
}
