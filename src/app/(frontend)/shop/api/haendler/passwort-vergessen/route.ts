import { NextResponse } from 'next/server'
import { getPayloadClient } from '../../../../../../lib/payload'
import { mailVersandBereit } from '../../../../../../lib/mail'
import { einladungsMail } from '../../../../../../lib/haendler-einladung'

export const dynamic = 'force-dynamic'

/**
 * „Passwort vergessen" für Händlerkonten.
 *
 * EIGENE ROUTE STATT `POST /api/dealer-accounts/forgot-password`: Payloads
 * Standardmail ist englisch und zeigt auf das Backend. Hier wird derselbe
 * Token erzeugt (`disableEmail: true` unterdrückt nur den Versand), die Mail
 * aber selbst geschrieben — dieselbe, die auch die Einladung verschickt, nur
 * mit anderer Anrede.
 *
 * DIE ANTWORT IST IMMER DIESELBE. Ob es zu der Adresse ein Konto gibt, steht
 * nicht in der Antwort — sonst ließe sich über dieses Formular herausfinden,
 * welche Betriebe einen Zugang haben.
 */
export async function POST(request: Request) {
  let email = ''
  try {
    const body = (await request.json()) as Record<string, unknown>
    email = String(body.email ?? '').trim().toLowerCase()
  } catch {
    return NextResponse.json({ ok: true })
  }

  if (!email || !email.includes('@')) return NextResponse.json({ ok: true })

  const payload = await getPayloadClient()

  try {
    const treffer = await payload.find({
      collection: 'dealer-accounts',
      where: { email: { equals: email } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const konto = treffer.docs[0] as Record<string, any> | undefined
    if (!konto) return NextResponse.json({ ok: true })

    const token = await payload.forgotPassword({
      collection: 'dealer-accounts',
      data: { email },
      disableEmail: true,
    })

    if (mailVersandBereit() && typeof token === 'string') {
      await einladungsMail(payload, {
        an: email,
        firma: String(konto.companyName ?? ''),
        token,
        art: 'vergessen',
      })
    }
  } catch (fehler) {
    payload.logger.error({ err: fehler }, 'Passwort-vergessen für ein Händlerkonto fehlgeschlagen')
  }

  return NextResponse.json({ ok: true })
}
