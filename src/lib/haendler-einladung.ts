import type { Payload } from 'payload'
import { logoAnhang } from './mail'
import { vorlageHtml, vorlageText, type Vorlage } from './mail-vorlage'

/**
 * Die Mail, mit der ein Händler sein Passwort setzt.
 *
 * Zwei Anlässe, derselbe Weg: die Einladung an einen Betrieb, der schon im
 * System steht, und „Passwort vergessen". Unterschiedlich ist nur der Text —
 * deshalb steht er an einer Stelle und nicht zweimal.
 *
 * DER LINK STEHT ZWEIMAL: als Knopf und als Adresse darunter. Ein Knopf, den
 * ein Client verschluckt oder den ein Filter umschreibt, darf nicht der
 * einzige Weg sein — ohne den Link kommt der Händler nicht in sein Konto.
 */

export const passwortLink = (token: string): string => {
  const basis = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'
  return new URL(`/haendlerbereich/passwort?token=${encodeURIComponent(token)}`, basis).toString()
}

export const einladungsVorlage = (angaben: { firma: string; link: string; art: 'einladung' | 'vergessen' }): Vorlage =>
  angaben.art === 'einladung'
    ? {
        titel: 'Euer Zugang zum Händlerbereich',
        ueberschrift: 'Euer Zugang ist da',
        unterzeile: 'Händlerbereich',
        anrede: angaben.firma ? `Hallo ${angaben.firma},` : 'Hallo,',
        absaetze: ['ab sofort gibt es für euch einen eigenen Zugang zu unserem Händlerbereich. Dort könnt ihr:'],
        punkte: [
          'eure Kontaktdaten auf der Händlerkarte selbst pflegen — Anschrift, Telefon, Webseite und eure Kanäle in den sozialen Netzwerken',
          'Preisliste, Produktbilder und Unterlagen herunterladen',
          'zu euren Konditionen bestellen',
        ],
        knopf: { text: 'Passwort setzen', url: angaben.link },
        kasten: {
          titel: 'Der Link gilt sieben Tage',
          text: 'Ist er abgelaufen, fordert über dieselbe Seite einfach einen neuen an.',
        },
        schluss: ['Bei Fragen meldet euch, euer Robert.'],
        rechtslinks: true,
      }
    : {
        titel: 'Neues Passwort für den Händlerbereich',
        ueberschrift: 'Neues Passwort setzen',
        unterzeile: 'Händlerbereich',
        anrede: angaben.firma ? `Hallo ${angaben.firma},` : 'Hallo,',
        absaetze: ['über den Knopf setzt du ein neues Passwort für den Händlerbereich.'],
        knopf: { text: 'Neues Passwort setzen', url: angaben.link },
        kasten: {
          titel: 'Sieben Tage, einmal verwendbar',
          text:
            'Hast du kein neues Passwort angefordert, kannst du diese Mail übergehen — dein bisheriges gilt dann unverändert weiter.',
        },
        rechtslinks: true,
      }

export const einladungsMail = async (
  payload: Payload,
  angaben: { an: string; firma: string; token: string; art: 'einladung' | 'vergessen' },
): Promise<void> => {
  const link = passwortLink(angaben.token)
  const vorlage = einladungsVorlage({ firma: angaben.firma, link, art: angaben.art })

  const einstellungen = (await payload.findGlobal({ slug: 'site-settings', depth: 0 })) as Record<string, any>
  const basis = (process.env.NEXT_PUBLIC_SERVER_URL || '').replace(/\/$/, '')
  const logo = await logoAnhang()

  await payload.sendEmail({
    to: angaben.an,
    subject: vorlage.titel,
    text: vorlageText(vorlage, einstellungen, basis),
    html: vorlageHtml(vorlage, einstellungen, basis, logo),
    ...(logo
      ? { attachments: [{ filename: logo.filename, content: logo.content, cid: logo.cid, contentType: logo.contentType }] }
      : {}),
  })
}
