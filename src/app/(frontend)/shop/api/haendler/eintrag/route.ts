import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { getPayloadClient, getSiteSettings } from '../../../../../../lib/payload'
import { mailVersandBereit } from '../../../../../../lib/mail'

export const dynamic = 'force-dynamic'

/**
 * Der Händler pflegt seinen eigenen Eintrag auf der Händlerkarte.
 *
 * WOHER DIE KENNUNG DES EINTRAGS KOMMT: aus dem angemeldeten Konto, nicht aus
 * der Anfrage. Der Browser schickt nur Werte, keine Kennung — eine fremde
 * könnte also gar nicht erst mitgeschickt werden. Das ist derselbe Gedanke wie
 * bei den Rechnungsdaten in ../konto/route.ts.
 *
 * WAS ÜBERNOMMEN WIRD, steht in FELDER weiter unten. Alles andere — Status,
 * Leistungen, Kurzbeschreibung, Logo, der Haken „auf der Website anzeigen",
 * die interne Notiz — fällt hier heraus, auch wenn es mitgeschickt wird. Es
 * sind Zusagen an Kunden und Aussagen über die Marke; die setzt der Shop.
 *
 * KOORDINATEN: Werden nicht gesetzt. Der beforeChange-Haken der Sammlung
 * rechnet sie aus der Postleitzahl, sobald sie sich ändert — es sei denn,
 * im Backend steht „Koordinaten von Hand setzen". Dann bleibt der Punkt, wo
 * er ist.
 *
 * ADRESSEN: Webseite und soziale Netzwerke werden ebenfalls vom Haken der
 * Sammlung vervollständigt. Die Antwort gibt den gespeicherten Stand zurück,
 * damit im Formular steht, was wirklich in der Datenbank liegt.
 */

type Eingang = Record<string, unknown>

const text = (wert: unknown, max = 200): string | null => {
  if (typeof wert !== 'string') return null
  const sauber = wert.trim().slice(0, max)
  return sauber.length > 0 ? sauber : null
}

const LAENDER = ['DE', 'AT', 'CH', 'SE']

export async function POST(request: Request) {
  const payload = await getPayloadClient()
  const { user } = await payload.auth({ headers: await headers() })

  if (!user || user.collection !== 'dealer-accounts') {
    return NextResponse.json({ error: 'Nicht angemeldet.' }, { status: 401 })
  }
  if ((user as Record<string, any>).approval !== 'freigegeben') {
    return NextResponse.json({ error: 'Dieser Zugang ist nicht freigegeben.' }, { status: 403 })
  }

  /* Die Verknüpfung frisch aus der Datenbank, nicht aus dem Sitzungsobjekt:
     Hat das Backend sie eben erst gesetzt oder entfernt, gilt der neue Stand. */
  const konto = (await payload.findByID({
    collection: 'dealer-accounts',
    id: user.id,
    depth: 0,
    overrideAccess: true,
  })) as Record<string, any>

  const eintragId = typeof konto.dealer === 'object' ? konto.dealer?.id : konto.dealer
  if (!eintragId) {
    return NextResponse.json(
      { error: 'Mit diesem Zugang ist kein Eintrag auf der Händlerkarte verknüpft. Melde dich bei uns, dann stellen wir das her.' },
      { status: 409 },
    )
  }

  let body: Eingang
  try {
    body = (await request.json()) as Eingang
  } catch {
    return NextResponse.json({ error: 'Ungültige Anfrage.' }, { status: 400 })
  }

  const name = text(body.name, 160)
  const street = text(body.street, 160)
  const postalCode = text(body.postalCode, 12)
  const city = text(body.city, 80)
  if (!name || !street || !postalCode || !city) {
    return NextResponse.json(
      { error: 'Name, Straße, Postleitzahl und Ort werden auf der Karte gebraucht.' },
      { status: 400 },
    )
  }

  const vorher = (await payload.findByID({
    collection: 'dealers',
    id: eintragId,
    depth: 0,
    overrideAccess: true,
  })) as Record<string, any>

  const neu = {
    name,
    contactPerson: text(body.contactPerson, 120),
    street,
    postalCode,
    city,
    country: LAENDER.includes(String(body.country)) ? String(body.country) : 'DE',
    phone: text(body.phone, 60),
    email: text(body.email, 160),
    website: text(body.website, 200),
    openingHours: text(body.openingHours, 600),
    social: {
      instagram: text(body.instagram, 200),
      facebook: text(body.facebook, 200),
      youtube: text(body.youtube, 200),
      tiktok: text(body.tiktok, 200),
      linkedin: text(body.linkedin, 200),
    },
  }

  const gespeichert = (await payload.update({
    collection: 'dealers',
    id: eintragId,
    overrideAccess: true,
    data: neu as never,
  })) as Record<string, any>

  /* Zur Kenntnis an den Shop. Scheitert der Versand, ist das kein Grund, die
     Änderung zurückzunehmen — sie steht bereits auf der Karte. */
  if (mailVersandBereit()) {
    try {
      const einstellungen = (await getSiteSettings()) as Record<string, any>
      const an = einstellungen.email
      if (an) {
        await payload.sendEmail({
          to: an,
          subject: `Händler hat seinen Eintrag geändert: ${gespeichert.name}`,
          text: [
            `${konto.companyName ?? gespeichert.name} hat den eigenen Eintrag auf der Händlerkarte geändert.`,
            'Die Änderung steht bereits auf der Website.',
            '',
            ...aenderungen(vorher, gespeichert),
            '',
            `Im Backend: Shop → Händler → ${gespeichert.name}`,
          ].join('\n'),
        })
      }
    } catch (fehler) {
      payload.logger.error({ err: fehler }, 'Mail über die Änderung am Händlereintrag nicht versendet')
    }
  }

  return NextResponse.json({
    ok: true,
    hinweis: 'Gespeichert. Die Änderung steht jetzt auf der Händlerkarte.',
    daten: {
      name: gespeichert.name ?? '',
      contactPerson: gespeichert.contactPerson ?? '',
      street: gespeichert.street ?? '',
      postalCode: gespeichert.postalCode ?? '',
      city: gespeichert.city ?? '',
      country: gespeichert.country ?? 'DE',
      phone: gespeichert.phone ?? '',
      email: gespeichert.email ?? '',
      website: gespeichert.website ?? '',
      openingHours: gespeichert.openingHours ?? '',
      instagram: gespeichert.social?.instagram ?? '',
      facebook: gespeichert.social?.facebook ?? '',
      youtube: gespeichert.social?.youtube ?? '',
      tiktok: gespeichert.social?.tiktok ?? '',
      linkedin: gespeichert.social?.linkedin ?? '',
    },
  })
}

/** Was sich geändert hat, Zeile für Zeile — damit die Mail etwas aussagt. */
const aenderungen = (vorher: Record<string, any>, nachher: Record<string, any>): string[] => {
  const felder: [string, string][] = [
    ['name', 'Name'],
    ['contactPerson', 'Ansprechpartner'],
    ['street', 'Straße'],
    ['postalCode', 'PLZ'],
    ['city', 'Ort'],
    ['country', 'Land'],
    ['phone', 'Telefon'],
    ['email', 'E-Mail'],
    ['website', 'Webseite'],
    ['openingHours', 'Öffnungszeiten'],
  ]
  const sozial: [string, string][] = [
    ['instagram', 'Instagram'],
    ['facebook', 'Facebook'],
    ['youtube', 'YouTube'],
    ['tiktok', 'TikTok'],
    ['linkedin', 'LinkedIn'],
  ]

  const zeilen: string[] = []
  const vergleich = (label: string, alt: unknown, neu: unknown) => {
    const a = String(alt ?? '').trim()
    const n = String(neu ?? '').trim()
    if (a === n) return
    zeilen.push(`${label}: ${a || '(leer)'}  ->  ${n || '(leer)'}`)
  }

  for (const [feld, label] of felder) vergleich(label, vorher[feld], nachher[feld])
  for (const [feld, label] of sozial) vergleich(label, vorher.social?.[feld], nachher.social?.[feld])

  return zeilen.length > 0 ? zeilen : ['Keine inhaltliche Änderung erkennbar.']
}
