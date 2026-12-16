import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { getPayloadClient, getSiteSettings } from '../../../../../../lib/payload'
import { mailVersandBereit } from '../../../../../../lib/mail'
import { GRUND_TEXT, dublettenFinden, type Konto } from '../../../../../../lib/unterhaendler'
import { KONFLIKT_GRUND } from '../../../../../../collections/CommissionConflicts'

export const dynamic = 'force-dynamic'

/**
 * Ein Händler legt einen Unterhändler an und setzt dessen Provisionssatz.
 *
 * NUR EINE EBENE. Ein Unterhändler kann selbst keine Unterhändler anlegen. Das
 * ist eine bewusste Grenze, keine Auslassung: Mehrstufige Provisionen würden
 * sich über die Ebenen aufaddieren, und ein Vertrieb, bei dem jeder an jedem
 * unter ihm verdient, ist etwas anderes als ein Händlernetz. Lässt sich
 * später öffnen, sollte aber eine eigene Entscheidung sein.
 *
 * DER SATZ GILT BIS ZUR OBERGRENZE. Die steht in den Einstellungen unter
 * „Händler". Bis dahin setzt der Händler selbst, ohne Rückfrage; darüber nimmt
 * die Route nichts an. Steht die Grenze auf 0, lässt sich kein Unterhändler
 * anlegen.
 *
 * DER ZUGANG IST NICHT SOFORT NUTZBAR. Er entsteht mit „angefragt" — anmelden
 * und bestellen kann der Unterhändler erst, wenn der Shop ihn freigibt. Zwei
 * Gründe: Der Rabattsatz, zu dem er einkauft, ist eine Entscheidung des Shops
 * und nicht des Händlers; und eine Dublettenmeldung soll geprüft sein, bevor
 * Umsatz entsteht, auf den zwei Händler Anspruch erheben.
 *
 * DUBLETTEN. Geprüft wird gegen alle bestehenden Konten nach E-Mail-Adresse,
 * USt-IdNr. und Firmenname mit Postleitzahl. Bei einem Treffer entsteht eine
 * Meldung, die im Dashboard des Backends steht. Eine schon vergebene
 * E-Mail-Adresse verhindert die Anlage ganz — sie ist in der Sammlung
 * eindeutig; die Meldung entsteht trotzdem.
 */

type Eingang = Record<string, unknown>

const text = (wert: unknown, max = 200): string | null => {
  if (typeof wert !== 'string') return null
  const sauber = wert.trim().slice(0, max)
  return sauber.length > 0 ? sauber : null
}

const zahl = (wert: unknown): number | null => {
  const n = typeof wert === 'number' ? wert : Number(String(wert ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Das angemeldete Konto, frisch aus der Datenbank und freigegeben. */
const anmelder = async (payload: Awaited<ReturnType<typeof getPayloadClient>>) => {
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || user.collection !== 'dealer-accounts') return { fehler: 'Nicht angemeldet.', status: 401 } as const
  const konto = (await payload.findByID({
    collection: 'dealer-accounts',
    id: user.id,
    depth: 0,
    overrideAccess: true,
  })) as Record<string, any>
  if (konto.approval !== 'freigegeben') return { fehler: 'Dieser Zugang ist nicht freigegeben.', status: 403 } as const
  if (konto.parentAccount) {
    return {
      fehler: 'Unterhändler können selbst keine weiteren Unterhändler anlegen.',
      status: 403,
    } as const
  }
  return { konto } as const
}

/* ------------------------------------------------------------ Anlegen --- */

export async function POST(request: Request) {
  const payload = await getPayloadClient()
  const wer = await anmelder(payload)
  if ('fehler' in wer) return NextResponse.json({ error: wer.fehler }, { status: wer.status })
  const konto = wer.konto

  const einstellungen = (await getSiteSettings()) as Record<string, any>
  const grenze = Number(einstellungen.commissionMaxPercent ?? 0)
  if (!(grenze > 0)) {
    return NextResponse.json(
      { error: 'Unterhändler sind derzeit nicht freigeschaltet. Melde dich bei uns, dann klären wir das.' },
      { status: 409 },
    )
  }

  let body: Eingang
  try {
    body = (await request.json()) as Eingang
  } catch {
    return NextResponse.json({ error: 'Ungültige Anfrage.' }, { status: 400 })
  }

  const companyName = text(body.companyName, 160)
  const email = text(body.email, 160)?.toLowerCase() ?? null
  const satz = zahl(body.commissionPercent) ?? 0

  if (!companyName || !email || !email.includes('@')) {
    return NextResponse.json({ error: 'Firma und E-Mail-Adresse werden gebraucht.' }, { status: 400 })
  }
  if (satz < 0 || satz > grenze) {
    return NextResponse.json(
      { error: `Der Provisionssatz muss zwischen 0 und ${String(grenze).replace('.', ',')} Prozent liegen.` },
      { status: 400 },
    )
  }
  if (email === String(konto.email).toLowerCase()) {
    return NextResponse.json({ error: 'Das ist deine eigene Adresse.' }, { status: 400 })
  }

  const kandidat = {
    email,
    vatId: text(body.vatId, 40),
    companyName,
    postalCode: text(body.postalCode, 12),
  }

  /* Alle Konten, gegen die geprüft wird. Bei dieser Größenordnung ist das
     Auslesen in den Speicher der einfachste Weg; sollten es einmal Tausende
     werden, gehört die Prüfung in drei gezielte Abfragen. */
  const alle = await payload.find({
    collection: 'dealer-accounts',
    limit: 2000,
    depth: 0,
    overrideAccess: true,
  })
  const bestand = (alle.docs as Record<string, any>[]).map((k) => ({
    id: k.id,
    email: k.email,
    vatId: k.vatId,
    companyName: k.companyName,
    postalCode: k.billingAddress?.postalCode,
    parentAccount: k.parentAccount,
  })) as Konto[]

  const treffer = dublettenFinden(kandidat, bestand)
  const mailTreffer = treffer.find((t) => t.reason === 'email')

  /* --- Fall 1: Die Adresse gibt es schon. Kein Konto, aber eine Meldung. - */
  if (mailTreffer) {
    await meldungAnlegen(payload, {
      reason: 'email',
      headline: `${companyName} kann nicht angelegt werden — die Adresse ${email} gehört bereits zu einem Konto`,
      newAccount: null,
      existingAccount: mailTreffer.konto.id,
      newParent: konto.id,
      existingParent: mailTreffer.konto.parentAccount ?? null,
      matchValue: email,
      einstellungen,
    })
    return NextResponse.json(
      {
        ok: true,
        gemeldet: true,
        hinweis:
          'Diesen Betrieb kennen wir bereits. Wir haben den Fall aufgenommen und melden uns — angelegt wurde noch nichts.',
      },
      { status: 200 },
    )
  }

  /* --- Fall 2: Konto anlegen, offene Meldungen notieren. ---------------- */
  let neu: Record<string, any>
  try {
    neu = (await payload.create({
      collection: 'dealer-accounts',
      overrideAccess: true,
      data: {
        email,
        /* Nirgends ausgegeben. Der Unterhändler setzt sein eigenes über den
           Einladungslink, sobald der Shop ihn freigegeben hat. */
        password: crypto.randomBytes(24).toString('base64url'),
        companyName,
        contactPerson: text(body.contactPerson, 120),
        phone: text(body.phone, 60),
        vatId: kandidat.vatId,
        website: text(body.website, 200),
        approval: 'angefragt',
        parentAccount: konto.id,
        commissionPercent: satz,
        billingAddress: {
          line1: text(body.street, 160),
          postalCode: kandidat.postalCode,
          city: text(body.city, 80),
          country: ['DE', 'AT', 'CH', 'SE'].includes(String(body.country)) ? String(body.country) : 'DE',
        },
        applicationNote: `Als Unterhändler angelegt von ${konto.companyName} (Konto ${konto.id}).`,
      } as never,
    })) as Record<string, any>
  } catch (fehler) {
    const meldung = fehler instanceof Error ? fehler.message : 'unbekannt'
    return NextResponse.json({ error: `Konnte nicht angelegt werden: ${meldung}` }, { status: 500 })
  }

  for (const t of treffer) {
    await meldungAnlegen(payload, {
      reason: t.reason,
      headline: `${companyName} (${konto.companyName}) hat ${GRUND_TEXT[t.reason]} wie ein bestehendes Konto`,
      newAccount: neu.id,
      existingAccount: t.konto.id,
      newParent: konto.id,
      existingParent: (t.konto as Record<string, any>).parentAccount ?? null,
      matchValue: t.wert,
      einstellungen,
    })
  }

  return NextResponse.json({
    ok: true,
    gemeldet: treffer.length > 0,
    hinweis:
      treffer.length > 0
        ? 'Angelegt. Dieser Betrieb ähnelt einem, den wir schon kennen — wir prüfen das, bevor der Zugang freigeschaltet wird.'
        : 'Angelegt. Wir prüfen den Zugang und schalten ihn frei; danach bekommt der Betrieb eine Einladung per E-Mail.',
  })
}

/* ------------------------------------------------------ Satz ändern --- */

export async function PATCH(request: Request) {
  const payload = await getPayloadClient()
  const wer = await anmelder(payload)
  if ('fehler' in wer) return NextResponse.json({ error: wer.fehler }, { status: wer.status })
  const konto = wer.konto

  const einstellungen = (await getSiteSettings()) as Record<string, any>
  const grenze = Number(einstellungen.commissionMaxPercent ?? 0)

  let body: Eingang
  try {
    body = (await request.json()) as Eingang
  } catch {
    return NextResponse.json({ error: 'Ungültige Anfrage.' }, { status: 400 })
  }

  const id = zahl(body.id)
  const satz = zahl(body.commissionPercent)
  if (id === null || satz === null) {
    return NextResponse.json({ error: 'Unvollständige Anfrage.' }, { status: 400 })
  }
  if (satz < 0 || satz > grenze) {
    return NextResponse.json(
      { error: `Der Provisionssatz muss zwischen 0 und ${String(grenze).replace('.', ',')} Prozent liegen.` },
      { status: 400 },
    )
  }

  /* Die Prüfung, die zählt: Gehört dieser Unterhändler überhaupt zu mir? Ohne
     sie könnte jeder Händler den Satz eines fremden Unterhändlers setzen. */
  const ziel = (await payload
    .findByID({ collection: 'dealer-accounts', id, depth: 0, overrideAccess: true })
    .catch(() => null)) as Record<string, any> | null
  const gehoertZu = ziel && (typeof ziel.parentAccount === 'object' ? ziel.parentAccount?.id : ziel.parentAccount)
  if (!ziel || Number(gehoertZu) !== Number(konto.id)) {
    return NextResponse.json({ error: 'Dieser Unterhändler gehört nicht zu deinem Konto.' }, { status: 403 })
  }

  await payload.update({
    collection: 'dealer-accounts',
    id,
    overrideAccess: true,
    data: { commissionPercent: satz } as never,
  })

  return NextResponse.json({
    ok: true,
    hinweis:
      'Gespeichert. Der neue Satz gilt ab der nächsten Bestellung — bereits erfasste Bestellungen behalten ihren Satz.',
  })
}

/* ---------------------------------------------------------- Meldung --- */

const meldungAnlegen = async (
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  angaben: {
    reason: 'email' | 'vatId' | 'name'
    headline: string
    newAccount: number | null
    existingAccount: number | string
    newParent: number | string
    existingParent: unknown
    matchValue: string
    einstellungen: Record<string, any>
  },
) => {
  const bestehenderElter =
    typeof angaben.existingParent === 'object' && angaben.existingParent !== null
      ? (angaben.existingParent as Record<string, any>).id
      : angaben.existingParent

  try {
    await payload.create({
      collection: 'commission-conflicts',
      overrideAccess: true,
      data: {
        status: 'offen',
        reason: angaben.reason,
        headline: angaben.headline.slice(0, 250),
        newAccount: angaben.newAccount ?? undefined,
        existingAccount: angaben.existingAccount,
        newParent: angaben.newParent,
        existingParent: bestehenderElter ?? undefined,
        matchValue: angaben.matchValue.slice(0, 200),
      } as never,
    })
  } catch (fehler) {
    payload.logger.error({ err: fehler }, 'Dublettenmeldung konnte nicht angelegt werden')
    return
  }

  /* Zusätzlich eine Mail. Das Dashboard sieht nur, wer das Backend öffnet. */
  if (!mailVersandBereit()) return
  try {
    const an = angaben.einstellungen.email
    if (!an) return
    await payload.sendEmail({
      to: an,
      subject: 'Dublettenmeldung: Unterhändler',
      text: [
        angaben.headline,
        '',
        `Erkannt an: ${KONFLIKT_GRUND.find((g) => g.value === angaben.reason)?.label ?? angaben.reason}`,
        `Übereinstimmender Wert: ${angaben.matchValue}`,
        '',
        'Solange die Meldung offen steht, ist der neue Zugang nicht freigegeben.',
        'Im Backend: Shop → Dublettenmeldungen',
      ].join('\n'),
    })
  } catch (fehler) {
    payload.logger.error({ err: fehler }, 'Mail zur Dublettenmeldung nicht versendet')
  }
}
