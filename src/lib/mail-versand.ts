import type { Payload } from 'payload'
import { logoAnhang } from './mail'
import { vorlageHtml, vorlageText, type Vorlage } from './mail-vorlage'

/**
 * Verschickt eine Mail aus einer Vorlage — mit HTML, Textfassung und dem Logo
 * als Anhang.
 *
 * WARUM NICHT IN JEDER ROUTE EINZELN. Jede dieser Mails bräuchte sonst
 * dieselben vier Zeilen: Einstellungen holen, Basisadresse bauen, Logo laden,
 * beide Fassungen erzeugen. Vier Zeilen, die man an einer Stelle vergisst —
 * und dort geht die Mail dann ohne Logo oder ohne Textfassung raus.
 *
 * WIRFT NIE. Alle Aufrufer sind Routen, die etwas Wichtigeres tun als diese
 * Mail: eine Registrierung speichern, eine Anfrage anlegen, einen Eintrag
 * ändern. Ein Mailproblem darf das nicht zurückdrehen. Was schiefgeht, steht
 * im Protokoll, und die Rückgabe sagt es dem Aufrufer.
 */
export const vorlageVersenden = async (
  payload: Payload,
  angaben: {
    an: string
    betreff: string
    vorlage: Vorlage
    /** Schon geladene Einstellungen weiterreichen, spart die Abfrage. */
    einstellungen?: Record<string, any>
    anhaenge?: Array<{ filename: string; content: Buffer; contentType: string }>
  },
): Promise<boolean> => {
  try {
    const einstellungen =
      angaben.einstellungen ??
      ((await payload.findGlobal({ slug: 'site-settings', depth: 0 })) as Record<string, any>)
    const basis = (process.env.NEXT_PUBLIC_SERVER_URL || '').replace(/\/$/, '')
    const logo = await logoAnhang()

    const anhaenge = [
      ...(angaben.anhaenge ?? []),
      ...(logo ? [{ filename: logo.filename, content: logo.content, cid: logo.cid, contentType: logo.contentType }] : []),
    ]

    await payload.sendEmail({
      to: angaben.an,
      subject: angaben.betreff,
      text: vorlageText(angaben.vorlage, einstellungen, basis),
      html: vorlageHtml(angaben.vorlage, einstellungen, basis, logo),
      ...(anhaenge.length > 0 ? { attachments: anhaenge } : {}),
    })
    return true
  } catch (fehler) {
    payload.logger.error({ err: fehler }, `Mail „${angaben.betreff}" an ${angaben.an} nicht versendet`)
    return false
  }
}
