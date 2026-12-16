import { NextResponse } from 'next/server'
import { getPayloadClient, getSiteSettings } from '../../../../../../lib/payload'
import { mailVersandBereit } from '../../../../../../lib/mail'
import { vorlageVersenden } from '../../../../../../lib/mail-versand'
import { anmeldungVorlage } from '../../../../../../lib/mail-meldungen'

export const dynamic = 'force-dynamic'

/**
 * Registrierung eines Händlerkontos.
 *
 * EIGENE ROUTE STATT DER PAYLOAD-SCHNITTSTELLE. Ein offenes `POST /api/
 * dealer-accounts` nähme jedes Feld entgegen, das die Sammlung kennt. Die
 * Feldrechte fangen das zwar ab, aber hier wird von vornherein nur das
 * weitergereicht, was zur Anmeldung gehört — und die Pflichtangaben für die
 * Rechnung werden geprüft, bevor überhaupt ein Konto entsteht.
 *
 * DAS KONTO IST DANACH NICHT BRAUCHBAR. `approval` steht auf „angefragt", und
 * der beforeLogin-Haken der Sammlung weist die Anmeldung ab, bis jemand im
 * Backend freigibt. Genau so hat Marco es vorgegeben.
 *
 * ANTWORT IMMER GLEICH. Ob es die E-Mail schon gibt oder nicht, steht nicht in
 * der Antwort — sonst ließe sich über das Formular abfragen, welche Betriebe
 * ein Konto haben. Angelegt wird in dem Fall nichts.
 */

type Eingang = Record<string, unknown>

const text = (wert: unknown, max = 200): string | undefined => {
  if (typeof wert !== 'string') return undefined
  const sauber = wert.trim().slice(0, max)
  return sauber.length > 0 ? sauber : undefined
}

const anschriftAus = (wert: unknown) => {
  const q = (wert ?? {}) as Eingang
  return {
    line1: text(q.line1),
    line2: text(q.line2),
    postalCode: text(q.postalCode, 12),
    city: text(q.city, 80),
    country: ['DE', 'AT', 'CH', 'SE'].includes(String(q.country)) ? String(q.country) : 'DE',
  }
}

export async function POST(request: Request) {
  let body: Eingang
  try {
    body = (await request.json()) as Eingang
  } catch {
    return NextResponse.json({ error: 'Ungültige Anfrage.' }, { status: 400 })
  }

  const email = text(body.email, 120)?.toLowerCase()
  const passwort = typeof body.password === 'string' ? body.password : ''
  const companyName = text(body.companyName, 160)
  const rechnung = anschriftAus(body.billingAddress)

  const fehlt: string[] = []
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fehlt.push('eine gültige E-Mail-Adresse')
  if (passwort.length < 8) fehlt.push('ein Passwort mit mindestens 8 Zeichen')
  if (!companyName) fehlt.push('den Namen des Betriebs')
  if (!rechnung.line1) fehlt.push('die Straße der Rechnungsanschrift')
  if (!rechnung.postalCode) fehlt.push('die Postleitzahl')
  if (!rechnung.city) fehlt.push('den Ort')
  if (fehlt.length > 0) {
    return NextResponse.json(
      { error: `Bitte ergänze ${fehlt.join(', ').replace(/, ([^,]*)$/, ' und $1')}.` },
      { status: 400 },
    )
  }

  const payload = await getPayloadClient()

  const vorhanden = await payload.find({
    collection: 'dealer-accounts',
    where: { email: { equals: email } },
    limit: 1,
    overrideAccess: true,
  })

  if (vorhanden.docs.length === 0) {
    const eigeneLieferanschrift = body.shippingSameAsBilling === false
    await payload.create({
      collection: 'dealer-accounts',
      overrideAccess: true,
      data: {
        email,
        password: passwort,
        companyName,
        contactPerson: text(body.contactPerson, 120),
        phone: text(body.phone, 60),
        vatId: text(body.vatId, 40),
        website: text(body.website, 200),
        billingAddress: rechnung,
        shippingSameAsBilling: !eigeneLieferanschrift,
        shippingAddress: eigeneLieferanschrift ? anschriftAus(body.shippingAddress) : undefined,
        applicationNote: text(body.applicationNote, 2000),
        /* Ausdrücklich gesetzt, nicht dem Vorgabewert überlassen: Hier steht
           schwarz auf weiß, dass eine Registrierung nichts freigibt. */
        approval: 'angefragt',
      } as never,
    })

    /* Benachrichtigung an den Shop. Scheitert sie, ist das kein Grund, die
       Registrierung abzulehnen — das Konto steht im Backend und wartet dort. */
    if (mailVersandBereit()) {
      const einstellungen = (await getSiteSettings()) as Record<string, any>
      const an = einstellungen.email
      if (an) {
        const ansprechpartner = text(body.contactPerson, 120)
        const telefon = text(body.phone, 60)
        const ustId = text(body.vatId, 40)
        const webseite = text(body.website, 200)
        const nachricht = text(body.applicationNote, 2000)

        await vorlageVersenden(payload, {
          an,
          betreff: `Neue Händleranmeldung: ${companyName}`,
          einstellungen,
          vorlage: anmeldungVorlage({
            firma: companyName,
            email,
            ansprechpartner,
            telefon,
            ustId,
            webseite,
            nachricht,
            anschrift: [rechnung.line1, `${rechnung.postalCode} ${rechnung.city}`, rechnung.country].filter(
              (zeile): zeile is string => Boolean(zeile && String(zeile).trim()),
            ),
          }),
        })
      }
    }
  }

  return NextResponse.json({
    ok: true,
    hinweis:
      'Danke. Wir prüfen die Anmeldung von Hand und melden uns per E-Mail, sobald der Zugang freigeschaltet ist.',
  })
}
