import type { PayloadRequest } from 'payload'

/**
 * Nur Benutzer des Backends.
 *
 * `req.user` allein genügt NICHT: Ein angemeldeter Händler ist ebenfalls
 * `req.user`. Ohne diese Prüfung könnte er jedes Angebot herunterladen und
 * erneut an dessen Kunden verschicken. Nachgemessen am 16.12.2026.
 */
const nurBackend = (req: PayloadRequest): boolean => req.user?.collection === 'users'

/**
 * Endpunkt hinter dem Knopf „Angebot versenden".
 *
 * Erzeugt das PDF, schickt es dem Kunden und vermerkt den Versand. Alles
 * Weitere steht in `angebot-versenden.ts`; hier wird nur geprüft, wer fragt.
 */
export const angebotHandler = async (req: PayloadRequest): Promise<Response> => {
  if (!nurBackend(req)) return Response.json({ error: 'Nicht angemeldet.' }, { status: 403 })

  const id = (req.routeParams as Record<string, unknown> | undefined)?.id
  if (!id) return Response.json({ error: 'Kein Angebot angegeben.' }, { status: 400 })

  try {
    const { angebotVersenden } = await import('./angebot-versenden')
    const { angebot } = await angebotVersenden(req.payload, String(id))
    return Response.json({ ok: true, angebot: angebot.quoteNumber })
  } catch (fehler) {
    const meldung = fehler instanceof Error ? fehler.message : 'Unbekannter Fehler.'
    req.payload.logger.error({ err: fehler }, 'Angebot konnte nicht versendet werden')
    return Response.json({ error: meldung }, { status: 400 })
  }
}

/**
 * Lädt das zuletzt verschickte PDF eines Angebots herunter.
 *
 * Nur für angemeldete Backend-Benutzer. Gedacht zum Nachsehen, was der Kunde
 * bekommen hat — regeneriert wird nichts, es kommt genau die abgelegte Datei.
 */
export const angebotPdfHandler = async (req: PayloadRequest): Promise<Response> => {
  if (!nurBackend(req)) return Response.json({ error: 'Nicht angemeldet.' }, { status: 403 })

  const id = (req.routeParams as Record<string, unknown> | undefined)?.id
  if (!id) return Response.json({ error: 'Kein Angebot angegeben.' }, { status: 400 })

  try {
    const angebot = (await req.payload.findByID({
      collection: 'quotes',
      id: String(id),
      depth: 0,
      overrideAccess: true,
    })) as Record<string, any>

    if (!angebot.pdfFile) {
      return Response.json({ error: 'Zu diesem Angebot ist noch kein PDF abgelegt.' }, { status: 404 })
    }

    const { angebotLesen } = await import('./angebot-ablage')
    const pdf = await angebotLesen(String(angebot.pdfFile))
    if (!pdf) return Response.json({ error: 'Die abgelegte Datei ist nicht mehr auffindbar.' }, { status: 404 })

    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${String(angebot.pdfFile)}"`,
      },
    })
  } catch (fehler) {
    const meldung = fehler instanceof Error ? fehler.message : 'Unbekannter Fehler.'
    return Response.json({ error: meldung }, { status: 400 })
  }
}
