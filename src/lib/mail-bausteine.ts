/**
 * Die Bausteine, aus denen jede Mail dieses Shops gebaut ist.
 *
 * WARUM HIER. Bestellbestätigung und Shop-Benachrichtigung waren die ersten
 * gestalteten Mails; alles danach ging als reiner Text raus und sah daneben
 * entsprechend aus. Statt die Gestaltung ein zweites Mal zu schreiben, liegen
 * Kopf, Fuß, Absatz, Posten, Summen und Kästen jetzt hier — wer eine neue Mail
 * baut, setzt sie aus diesen Teilen zusammen und bekommt dasselbe Bild.
 *
 * ZWEI REGELN, die beim ersten Entwurf Geld gekostet haben und hier deshalb
 * fest eingebaut sind:
 *
 * 1. Farben stehen als feste Werte im `style`-Attribut. CSS-Variablen und
 *    `<style>`-Blöcke überleben den Weg durch die Mailclients nicht, und
 *    `bgcolor` steht zusätzlich an jeder Fläche, weil Outlook unter Windows
 *    Hintergrundfarben aus CSS teilweise ignoriert.
 *
 * 2. Die Mail ist von vornherein dunkel gehalten. Outlook rechnet eine helle
 *    Vorlage im Dunkelmodus selbsttätig um und macht aus Weiß ein Grau und aus
 *    Schwarz ein helles Grau — das trifft jede helle Mail und lässt sich nicht
 *    zuverlässig unterbinden. Dunkel gebaut bleibt sie in hellem wie dunklem
 *    Client unverändert.
 *
 * Bilder hängen als Anhang mit Content-ID an der Mail, nicht als Verweis auf
 * die Seite: Die Dev-Instanz liegt hinter einem Passwortschutz, und viele
 * Clients laden entfernte Bilder ohnehin erst nach Zustimmung.
 */

import fs from 'fs/promises'
import path from 'path'
import sharp from 'sharp'
import { formatPrice } from './format'

export type Anhang = { filename: string; content: Buffer; cid: string; contentType: string }

export type Posten = {
  title?: string | null
  sku?: string | null
  quantity?: number | null
  unitPrice?: number | null
  lineTotal?: number | null
}

export type Einstellungen = Record<string, any>

/* ------------------------------------------------------------------ Farben */

export const FARBE = {
  grund: '#0d1113',
  karte: '#151b1f',
  panel: '#1b2226',
  rot: '#e03e51',
  text: '#d7dee2',
  hell: '#ffffff',
  gedaempft: '#7d888e',
  linie: '#242c31',
  kante: '#2a3338',
  weiss: '#ffffff',
}

export const SCHRIFT = "'Helvetica Neue', Helvetica, Arial, sans-serif"

export const laender: Record<string, string> = { DE: 'Deutschland', AT: 'Österreich', CH: 'Schweiz' }

/** Alles, was aus Daten in die Mail wandert, geht hier durch. */
export const sicher = (wert: unknown): string =>
  String(wert ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** Die Absenderangaben für den Fuß — aus den Website-Einstellungen. */
export const absenderZeilen = (e: Einstellungen): string[] =>
  [
    e.companyName,
    e.street,
    [e.postalCode, e.city].filter(Boolean).join(' '),
    e.phone ? `Telefon: ${e.phone}` : null,
    e.email ? `E-Mail: ${e.email}` : null,
  ].filter((zeile): zeile is string => Boolean(zeile && zeile.trim()))

/**
 * Preishinweis und Rechtsverweise aus den Einstellungen.
 *
 * ACHTUNG, HIER LAG EIN FEHLER. Diese vier Angaben stehen in der Gruppe
 * `legal` der Website-Einstellungen, nicht auf der obersten Ebene. Die Mails
 * lasen sie als `e.termsUrl` statt `e.legal.termsUrl` — und zwar seit der
 * ersten Bestellbestätigung am 15.09.2026. Dadurch ging JEDE Mail des Shops
 * ohne Verweis auf AGB, Datenschutz und Impressum und ohne Preishinweis
 * raus, obwohl alle vier Werte gepflegt sind. Aufgefallen am 22.12.2026, als
 * die Verweise in der Händlereinladung fehlten.
 *
 * Die oberste Ebene bleibt als Rückfall stehen: Sie kostet nichts und fängt
 * den Fall ab, dass die Werte eines Tages umziehen.
 */
export const rechtsangaben = (e: Einstellungen): {
  priceNote: string | null
  termsUrl: string | null
  privacyUrl: string | null
  imprintUrl: string | null
} => {
  const l = (e?.legal ?? {}) as Record<string, any>
  const nimm = (a: unknown, b: unknown): string | null => {
    const wert = String(a ?? b ?? '').trim()
    return wert === '' ? null : wert
  }
  return {
    priceNote: nimm(l.priceNote, e?.priceNote),
    termsUrl: nimm(l.termsUrl, e?.termsUrl),
    privacyUrl: nimm(l.privacyUrl, e?.privacyUrl),
    imprintUrl: nimm(l.imprintUrl, e?.imprintUrl),
  }
}

/* ------------------------------------------------------------------ Bilder */

/* ------------------------------------------------------------------ Bilder */

export const bildAnhang = async (
  dateipfad: string,
  cid: string,
  breite: number,
  hoehe: number,
  passend: 'contain' | 'cover',
): Promise<Anhang | null> => {
  try {
    const roh = await fs.readFile(dateipfad)
    const content = await sharp(roh)
      .resize(breite, hoehe, { fit: passend, background: { r: 255, g: 255, b: 255, alpha: 1 } })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 82, progressive: true })
      .toBuffer()
    return { filename: `${cid}.jpg`, content, cid, contentType: 'image/jpeg' }
  } catch {
    return null
  }
}

/**
 * Logo für die Mail.
 *
 * `logo-mail.png` ist freigestellt — es hat keinen eigenen Hintergrund, sondern
 * einen durchsichtigen. Das ist hier wichtiger als es klingt: Die erste Fassung
 * legte das Logo auf eine feste dunkle Fläche, und weil Outlook im Dunkelmodus
 * die Hintergrundfarben der Mail nachträglich aufhellt, die Farben in einem
 * Bild aber unangetastet lässt, stand das Logo danach in einem schwarzen
 * Kasten auf grauem Grund. Mit Transparenz kann das nicht mehr passieren,
 * egal was der Client mit dem Untergrund macht.
 *
 * Deshalb auch kein `flatten` und PNG statt JPEG — JPEG kennt keine
 * Transparenz. `logo.png` bleibt als Rückfallebene: es ist die Fassung mit
 * fester Fläche und wird nur genommen, wenn die freigestellte Datei fehlt.
 */
export const logoAnhang = async (): Promise<Anhang | null> => {
  const verzeichnis = path.join(process.cwd(), 'public', 'admin')

  try {
    const roh = await fs.readFile(path.join(verzeichnis, 'logo-mail.png'))
    const content = await sharp(roh).resize(520, undefined, { fit: 'inside' }).png().toBuffer()
    return { filename: 'logo.png', content, cid: 'bt-logo', contentType: 'image/png' }
  } catch {
    // Rückfallebene
  }

  try {
    const roh = await fs.readFile(path.join(verzeichnis, 'logo.png'))
    const content = await sharp(roh)
      .resize(480, undefined, { fit: 'inside' })
      .flatten({ background: FARBE.karte })
      .png()
      .toBuffer()
    return { filename: 'logo.png', content, cid: 'bt-logo', contentType: 'image/png' }
  } catch {
    return null
  }
}

/* ----------------------------------------------------------------- Bausteine */

export const kopfbereich = (logo: Anhang | null, ueberschrift: string, unterzeile: string): string => `
<tr>
  <td class="bt-rand" align="center" bgcolor="${FARBE.karte}" style="background-color:${FARBE.karte};padding:44px 32px 34px 32px;text-align:center">
    ${
      /* DREI DINGE ZUGLEICH, weil jedes für sich in irgendeinem Client
         ausfällt: `align="center"` als Attribut an der Zelle (Outlook unter
         Windows wertet CSS dort teilweise nicht aus), `margin:0 auto` am
         Bild (ein `display:block`-Bild steht sonst links — `text-align` des
         Elternelements wirkt auf ein Blockelement nicht; genau daran stand
         das Logo am 22.12.2026 links), und `text-align:center` für alles
         Übrige in der Zelle.

         Breite 190 statt 230 — als zu gross empfunden —, darunter 38 Punkt
         Luft statt 26, damit die rote Zeile nicht am Schriftzug klebt. */
      logo
        ? `<img src="cid:${logo.cid}" width="190" alt="BULLTRON RACE" style="display:block;margin:0 auto 38px auto;width:190px;max-width:62%;height:auto;border:0" />`
        : `<div style="font-family:${SCHRIFT};font-size:22px;font-weight:bold;letter-spacing:4px;color:${FARBE.weiss};margin-bottom:38px">BULLTRON RACE</div>`
    }
    <div style="font-family:${SCHRIFT};font-size:11px;font-weight:bold;letter-spacing:2.5px;text-transform:uppercase;color:${FARBE.rot}">${sicher(unterzeile)}</div>
    <div style="font-family:${SCHRIFT};font-size:27px;line-height:34px;font-weight:bold;color:${FARBE.hell};margin-top:12px">${sicher(ueberschrift)}</div>
  </td>
</tr>
<tr>
  <td bgcolor="${FARBE.rot}" style="background-color:${FARBE.rot};font-size:0;line-height:0;height:3px">&nbsp;</td>
</tr>`

export const absatz = (inhalt: string, oben = 0): string =>
  `<p style="font-family:${SCHRIFT};font-size:15px;line-height:25px;color:${FARBE.text};margin:${oben}px 0 0 0">${inhalt}</p>`

export const abschnittsTitel = (text: string): string =>
  `<div style="font-family:${SCHRIFT};font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:${FARBE.gedaempft};margin:0 0 16px 0">${sicher(text)}</div>`

/** Eine Position mit Produktbild. Ohne Bild steht dort eine graue Fläche. */
export const positionsZeile = (position: Posten, bild: Anhang | null, letzte: boolean): string => {
  const menge = position.quantity ?? 1
  const rand = letzte ? '' : `border-bottom:1px solid ${FARBE.linie};`
  return `
<tr>
  <td width="88" style="${rand}padding:18px 18px 18px 0;vertical-align:top">
    ${
      bild
        ? `<img src="cid:${bild.cid}" width="88" height="88" alt="" style="display:block;width:88px;height:88px;border:0;background-color:${FARBE.weiss}" />`
        : `<div style="width:88px;height:88px;background-color:${FARBE.panel}"></div>`
    }
  </td>
  <td style="${rand}padding:18px 12px 18px 0;vertical-align:top">
    <div style="font-family:${SCHRIFT};font-size:16px;font-weight:bold;line-height:22px;color:${FARBE.hell}">${sicher(position.title)}</div>
    ${position.sku ? `<div style="font-family:${SCHRIFT};font-size:12px;line-height:18px;color:${FARBE.gedaempft};margin-top:4px">Artikelnummer ${sicher(position.sku)}</div>` : ''}
    <div style="font-family:${SCHRIFT};font-size:13px;line-height:19px;color:${FARBE.gedaempft};margin-top:8px">Menge ${menge} &nbsp;·&nbsp; je ${formatPrice(position.unitPrice ?? 0)}</div>
  </td>
  <td style="${rand}padding:18px 0;vertical-align:top;text-align:right;white-space:nowrap">
    <div style="font-family:${SCHRIFT};font-size:16px;font-weight:bold;line-height:22px;color:${FARBE.hell}">${formatPrice(position.lineTotal ?? 0)}</div>
  </td>
</tr>`
}

export const summenZeile = (bezeichnung: string, betrag: string, stark = false): string => `
<tr>
  <td style="font-family:${SCHRIFT};font-size:${stark ? '16' : '14'}px;line-height:${stark ? '26' : '22'}px;${stark ? 'font-weight:bold;' : ''}color:${stark ? FARBE.hell : FARBE.gedaempft};padding:${stark ? '14' : '5'}px 0 ${stark ? '0' : '5'}px 0;${stark ? `border-top:2px solid ${FARBE.kante};` : ''}">${sicher(bezeichnung)}</td>
  <td style="font-family:${SCHRIFT};font-size:${stark ? '21' : '14'}px;line-height:${stark ? '26' : '22'}px;font-weight:bold;color:${stark ? FARBE.rot : FARBE.text};padding:${stark ? '14' : '5'}px 0 ${stark ? '0' : '5'}px 0;text-align:right;white-space:nowrap;${stark ? `border-top:2px solid ${FARBE.kante};` : ''}">${sicher(betrag)}</td>
</tr>`

/** Ein abgesetzter Kasten mit Überschrift — Lieferadresse, Kunde, Anschrift. */
export const panel = (titel: string, zeilen: string): string => `
<tr>
  <td class="bt-rand" style="padding:34px 32px 38px 32px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${FARBE.panel}" style="background-color:${FARBE.panel}">
      <tr>
        <td style="padding:24px 26px">
          ${abschnittsTitel(titel)}
          <div style="font-family:${SCHRIFT};font-size:15px;line-height:24px;color:${FARBE.text}">${zeilen}</div>
        </td>
      </tr>
    </table>
  </td>
</tr>`

/** Der Fuß: Rechtslinks und die Absenderangaben. */
export const fussbereich = (e: Einstellungen, rechtslinks: Array<{ text: string; url: string }>): string => `
<tr>
  <td class="bt-rand" bgcolor="${FARBE.grund}" style="background-color:${FARBE.grund};padding:30px 32px;border-top:1px solid ${FARBE.linie}">
    ${
      rechtslinks.length > 0
        ? `<div style="font-family:${SCHRIFT};font-size:13px;line-height:22px;margin:0 0 18px 0">${rechtslinks
            .map((l) => `<a href="${sicher(l.url)}" style="color:${FARBE.hell};text-decoration:underline">${sicher(l.text)}</a>`)
            .join(`<span style="color:${FARBE.gedaempft}"> &nbsp;·&nbsp; </span>`)}</div>`
        : ''
    }
    <div style="font-family:${SCHRIFT};font-size:12px;line-height:20px;color:${FARBE.gedaempft}">
      ${absenderZeilen(e).map(sicher).join('<br />')}
    </div>
  </td>
</tr>`

export const rahmen = (titel: string, inhalt: string): string => `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>${sicher(titel)}</title>
<style>
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media only screen and (max-width: 620px) {
  .bt-rand { padding-left: 20px !important; padding-right: 20px !important; }
}
</style>
</head>
<body bgcolor="${FARBE.grund}" style="margin:0;padding:0;background-color:${FARBE.grund}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${FARBE.grund}" style="background-color:${FARBE.grund}">
  <tr>
    <td align="center" style="padding:30px 12px">
      <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${FARBE.karte}" style="width:100%;max-width:600px;background-color:${FARBE.karte}">
        ${inhalt}
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td>
  </tr>
</table>
</body>
</html>`

/** Ein Inhaltsbereich zwischen Kopf und Fuß. */
export const bereich = (inhalt: string, polsterung = '42px 32px 0 32px'): string => `
<tr>
  <td class="bt-rand" style="padding:${polsterung}">
    ${inhalt}
  </td>
</tr>`

/**
 * Eine Position ohne Produktbild — für Angebot und Erinnerung.
 *
 * Die Bestellbestätigung zeigt Bilder, weil der Kunde dort wiedererkennen
 * soll, was er gekauft hat. Ein Angebot trägt seine Positionen ohnehin im
 * PDF; die Mail soll den Betrag auf einen Blick zeigen und nicht erst 40 KB
 * Anhänge laden.
 */
export const postenZeile = (posten: Posten, letzte: boolean): string => {
  const menge = posten.quantity ?? 1
  const rand = letzte ? '' : `border-bottom:1px solid ${FARBE.linie};`
  return `
<tr>
  <td style="${rand}padding:14px 12px 14px 0;vertical-align:top">
    <div style="font-family:${SCHRIFT};font-size:15px;font-weight:bold;line-height:21px;color:${FARBE.hell}">${sicher(posten.title)}</div>
    ${posten.sku ? `<div style="font-family:${SCHRIFT};font-size:12px;line-height:18px;color:${FARBE.gedaempft};margin-top:3px">Artikelnummer ${sicher(posten.sku)}</div>` : ''}
    <div style="font-family:${SCHRIFT};font-size:13px;line-height:19px;color:${FARBE.gedaempft};margin-top:6px">Menge ${menge} &nbsp;·&nbsp; je ${formatPrice(posten.unitPrice ?? 0)}</div>
  </td>
  <td style="${rand}padding:14px 0;vertical-align:top;text-align:right;white-space:nowrap">
    <div style="font-family:${SCHRIFT};font-size:15px;font-weight:bold;line-height:21px;color:${FARBE.hell}">${formatPrice(posten.lineTotal ?? 0)}</div>
  </td>
</tr>`
}

/**
 * Ein hervorgehobener Kasten mit roter Kante links.
 *
 * Linke Kante in der Primärfarbe statt eines Warntons: auffallen ja, nach
 * Fehler aussehen nein.
 */
export const hinweis = (titel: string, text: string): string => {
  const t = titel.trim()
  const i = text.trim()
  if (!t && !i) return ''

  return `
<tr>
  <td class="bt-rand" style="padding:30px 32px 0 32px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${FARBE.panel}" style="background-color:${FARBE.panel};border-left:3px solid ${FARBE.rot}">
      <tr>
        <td style="padding:20px 24px">
          ${t ? `<div style="font-family:${SCHRIFT};font-size:13px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:${FARBE.hell}">${sicher(t)}</div>` : ''}
          ${i ? `<div style="font-family:${SCHRIFT};font-size:14px;line-height:22px;color:${FARBE.text};margin-top:${t ? '8' : '0'}px">${sicher(i)}</div>` : ''}
        </td>
      </tr>
    </table>
  </td>
</tr>`
}

/**
 * Ein Knopf.
 *
 * Als Tabelle mit `bgcolor` gebaut, nicht als gestaltetes `<a>`: Outlook unter
 * Windows füllt den Hintergrund eines Links nicht. Die Adresse steht in jeder
 * Mail zusätzlich als Text darunter — ein Knopf, den ein Client verschluckt,
 * darf den einzigen Weg nicht mitnehmen.
 */
export const knopf = (text: string, url: string): string => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto">
  <tr>
    <td bgcolor="${FARBE.rot}" style="background-color:${FARBE.rot};padding:14px 30px;text-align:center">
      <a href="${sicher(url)}" style="font-family:${SCHRIFT};font-size:15px;font-weight:bold;line-height:20px;color:${FARBE.weiss};text-decoration:none;display:inline-block">${sicher(text)}</a>
    </td>
  </tr>
</table>`

/** Dieselbe Zeile in Kurzform, für die Textfassung einer Mail. */
export const postenText = (posten: Posten[]): string[] =>
  posten.map((p) => {
    const menge = p.quantity ?? 1
    const bezeichnung = [p.title, p.sku ? `(${p.sku})` : null].filter(Boolean).join(' ')
    return `  ${menge} x ${bezeichnung} — ${formatPrice(p.lineTotal ?? 0)}`
  })
