/**
 * Die Vorlagen der Meldungen, die aus den Routen verschickt werden.
 *
 * WARUM NICHT IN DER ROUTE SELBST. Dann ließe sich keine davon ansehen, ohne
 * sie auszulösen — eine Registrierung anlegen, um zu sehen, wie die Mail
 * aussieht. Hier stehen sie als reine Funktionen: Daten rein, Vorlage raus.
 * `scripts/mail-vorschau.mts` rendert damit genau das, was auch verschickt
 * wird, und nicht eine nachgebaute Fassung, die beim nächsten Umbau still von
 * der echten abweicht.
 */

import type { Posten } from './mail-bausteine'
import type { Vorlage } from './mail-vorlage'

export type { Vorlage }

/* ------------------------------------------------- Anfrage Auslandsversand */

export type AnfrageAngaben = {
  nummer: string
  name: string
  email: string
  telefon?: string | null
  anmerkung?: string | null
  land: string
  anschrift: string[]
  positionen: Posten[]
  warenwert: string
  /** Gesetzt, wenn ein Händlerkonto angefragt hat — dann sind die Preise netto. */
  haendler?: { firma: string; rabatt: number } | null
  shopName: string
}

export const anfrageShopVorlage = (a: AnfrageAngaben): Vorlage => ({
  titel: `Versandanfrage ${a.nummer}`,
  ueberschrift: `Lieferung nach ${a.land}`,
  unterzeile: `Anfrage ${a.nummer}`,
  absaetze: [
    `${a.name} fragt eine Lieferung nach ${a.land} an.`,
    a.haendler
      ? `Händlerkonto: ${a.haendler.firma} (${a.haendler.rabatt} % Rabatt, Preise netto)`
      : 'Endkunde, Preise brutto',
  ],
  posten: {
    titel: 'Positionen',
    zeilen: a.positionen,
    summen: [
      { bezeichnung: `Warenwert ${a.haendler ? 'netto' : 'brutto'}`, betrag: a.warenwert },
      { bezeichnung: 'Versand', betrag: 'noch offen' },
    ],
  },
  bloecke: [
    { titel: 'Lieferanschrift', zeilen: a.anschrift },
    { titel: 'Kontakt', zeilen: [a.email, a.telefon ? `Telefon: ${a.telefon}` : ''].filter(Boolean) },
  ],
  kasten: a.anmerkung ? { titel: 'Anmerkung', text: a.anmerkung } : null,
  schluss: [
    `Im Backend unter Bestellungen: ${a.nummer}. Versand und Besteuerung von Hand ergänzen, dann die Rechnung stellen.`,
  ],
})

export const anfrageKundeVorlage = (a: AnfrageAngaben): Vorlage => ({
  titel: `Anfrage ${a.nummer}`,
  ueberschrift: 'Deine Anfrage ist angekommen',
  unterzeile: `Anfrage ${a.nummer}`,
  anrede: `Hallo ${a.name},`,
  absaetze: [
    'danke für deine Anfrage. Weil die Versandkosten ins Ausland vom Land und vom Gewicht abhängen — Batterien sind Gefahrgut — rechnen wir sie von Hand aus und melden uns mit dem Gesamtpreis.',
  ],
  kasten: {
    titel: 'Noch nichts bestellt',
    text: 'Es wurde nichts abgebucht und es ist noch nichts verbindlich bestellt.',
  },
  posten: {
    titel: 'Deine Positionen',
    zeilen: a.positionen,
    summen: [
      { bezeichnung: 'Warenwert', betrag: a.warenwert },
      { bezeichnung: 'Versand', betrag: 'rechnen wir aus' },
    ],
  },
  bloecke: [{ titel: 'Lieferanschrift', zeilen: a.anschrift }],
  schluss: ['Viele Grüße', a.shopName],
  rechtslinks: true,
})

/* -------------------------------------------------------- Händleranmeldung */

export type AnmeldungAngaben = {
  firma: string
  email: string
  ansprechpartner?: string | null
  telefon?: string | null
  ustId?: string | null
  webseite?: string | null
  nachricht?: string | null
  anschrift: string[]
}

export const anmeldungVorlage = (a: AnmeldungAngaben): Vorlage => ({
  titel: `Händleranmeldung ${a.firma}`,
  ueberschrift: a.firma,
  unterzeile: 'Neue Händleranmeldung',
  absaetze: [`${a.firma} hat sich für den Händlerbereich angemeldet.`],
  bloecke: [
    {
      titel: 'Betrieb',
      zeilen: [
        a.ansprechpartner ? `Ansprechpartner: ${a.ansprechpartner}` : '',
        `E-Mail: ${a.email}`,
        a.telefon ? `Telefon: ${a.telefon}` : '',
        a.ustId ? `USt-IdNr.: ${a.ustId}` : '',
        a.webseite ? `Website: ${a.webseite}` : '',
      ].filter(Boolean),
    },
    { titel: 'Rechnungsanschrift', zeilen: a.anschrift },
  ],
  kasten: a.nachricht ? { titel: 'Nachricht', text: a.nachricht } : null,
  schluss: ['Das Konto ist noch nicht freigegeben. Freigabe im Backend unter Shop → Händlerkonten.'],
})

/* ------------------------------------------------- Händler ändert Eintrag */

export const eintragVorlage = (a: { name: string; firma: string; aenderungen: string[] }): Vorlage => ({
  titel: `Eintrag geändert: ${a.name}`,
  ueberschrift: a.name,
  unterzeile: 'Eintrag geändert',
  absaetze: [
    `${a.firma} hat den eigenen Eintrag auf der Händlerkarte geändert. Die Änderung steht bereits auf der Website.`,
  ],
  bloecke: a.aenderungen.length > 0 ? [{ titel: 'Geändert', zeilen: a.aenderungen }] : [],
  schluss: [`Im Backend: Shop → Händler → ${a.name}`],
})

/* ----------------------------------------------------------- Dublettenmeldung */

export const dublettenVorlage = (a: { headline: string; grund: string; wert: string }): Vorlage => ({
  titel: 'Dublettenmeldung',
  ueberschrift: 'Ein Unterhändler gibt es womöglich doppelt',
  unterzeile: 'Dublettenmeldung',
  absaetze: [a.headline],
  bloecke: [
    {
      titel: 'Befund',
      zeilen: [`Erkannt an: ${a.grund}`, `Übereinstimmender Wert: ${a.wert}`],
    },
  ],
  kasten: {
    titel: 'Zugang gesperrt',
    text: 'Solange die Meldung offen steht, ist der neue Zugang nicht freigegeben.',
  },
  schluss: ['Im Backend: Shop → Dublettenmeldungen'],
})
