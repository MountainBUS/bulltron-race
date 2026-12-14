import type { Payload } from 'payload'

/**
 * Die Mail, mit der ein Händler sein Passwort setzt.
 *
 * Zwei Anlässe, derselbe Weg: die Einladung an einen Betrieb, der schon im
 * System steht, und „Passwort vergessen". Unterschiedlich ist nur die Anrede —
 * deshalb steht der Text an einer Stelle und nicht zweimal.
 *
 * SCHLICHTER TEXT, KEIN HTML-GERÜST. Die Bestellbestätigung hat ihren
 * aufwendigen Aufbau, weil sie Positionen und Beträge zeigt. Hier steht ein
 * Link. Eine Textmail kommt durch jeden Filter, in jedem Programm.
 */

export const passwortLink = (token: string): string => {
  const basis = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'
  return new URL(`/haendlerbereich/passwort?token=${encodeURIComponent(token)}`, basis).toString()
}

export const einladungsMail = async (
  payload: Payload,
  angaben: { an: string; firma: string; token: string; art: 'einladung' | 'vergessen' },
): Promise<void> => {
  const link = passwortLink(angaben.token)
  const anrede = angaben.firma ? `Hallo ${angaben.firma},` : 'Hallo,'

  const text =
    angaben.art === 'einladung'
      ? [
          anrede,
          '',
          'ab sofort gibt es für euch einen eigenen Zugang zu unserem Händlerbereich.',
          '',
          'Dort könnt ihr:',
          '  - eure Kontaktdaten auf der Händlerkarte selbst pflegen — Anschrift,',
          '    Telefon, Webseite und eure Kanäle in den sozialen Netzwerken,',
          '  - Preisliste, Produktbilder und Unterlagen herunterladen,',
          '  - zu euren Konditionen bestellen.',
          '',
          'Setzt über diesen Link euer Passwort:',
          link,
          '',
          'Der Link gilt sieben Tage. Ist er abgelaufen, fordert über dieselbe Seite',
          'einfach einen neuen an.',
          '',
          'Bei Fragen meldet euch.',
        ].join('\n')
      : [
          anrede,
          '',
          'über diesen Link setzt du ein neues Passwort für den Händlerbereich:',
          link,
          '',
          'Der Link gilt sieben Tage und lässt sich nur einmal verwenden.',
          '',
          'Hast du kein neues Passwort angefordert, kannst du diese Mail übergehen —',
          'dein bisheriges gilt dann unverändert weiter.',
        ].join('\n')

  await payload.sendEmail({
    to: angaben.an,
    subject: angaben.art === 'einladung' ? 'Euer Zugang zum Händlerbereich' : 'Neues Passwort für den Händlerbereich',
    text,
  })
}
