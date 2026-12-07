import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { getPayloadClient } from '../../../../../../lib/payload'

export const dynamic = 'force-dynamic'

/**
 * Der Händler pflegt seine eigenen Rechnungsdaten.
 *
 * WARUM NICHT DIE PAYLOAD-SCHNITTSTELLE: `PATCH /api/dealer-accounts/:id`
 * verlangte, dass der Browser die eigene Kennung kennt und mitschickt. Hier
 * wird sie aus der Sitzung genommen — eine fremde Kennung kann gar nicht erst
 * geschickt werden. Rabattsatz, Freigabe und Zahlungsweg stehen ohnehin nicht
 * in der Liste der übernommenen Felder und wären zusätzlich durch die
 * Feldrechte der Sammlung geschützt.
 */

type Eingang = Record<string, unknown>

const text = (wert: unknown, max = 200): string | null => {
  if (typeof wert !== 'string') return null
  const sauber = wert.trim().slice(0, max)
  return sauber.length > 0 ? sauber : null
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
  const payload = await getPayloadClient()
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || user.collection !== 'dealer-accounts') {
    return NextResponse.json({ error: 'Nicht angemeldet.' }, { status: 401 })
  }

  let body: Eingang
  try {
    body = (await request.json()) as Eingang
  } catch {
    return NextResponse.json({ error: 'Ungültige Anfrage.' }, { status: 400 })
  }

  const companyName = text(body.companyName, 160)
  const rechnung = anschriftAus(body.billingAddress)
  if (!companyName || !rechnung.line1 || !rechnung.postalCode || !rechnung.city) {
    return NextResponse.json(
      { error: 'Firma, Straße, Postleitzahl und Ort sind für die Rechnung nötig.' },
      { status: 400 },
    )
  }

  const eigeneLieferanschrift = body.shippingSameAsBilling === false

  await payload.update({
    collection: 'dealer-accounts',
    id: user.id,
    overrideAccess: true,
    data: {
      companyName,
      contactPerson: text(body.contactPerson, 120),
      phone: text(body.phone, 60),
      vatId: text(body.vatId, 40),
      website: text(body.website, 200),
      billingAddress: rechnung,
      shippingSameAsBilling: !eigeneLieferanschrift,
      shippingAddress: eigeneLieferanschrift ? anschriftAus(body.shippingAddress) : undefined,
    } as never,
  })

  return NextResponse.json({ ok: true, hinweis: 'Gespeichert.' })
}
