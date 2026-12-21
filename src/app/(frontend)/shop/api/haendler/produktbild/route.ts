import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { getPayloadClient } from '../../../../../../lib/payload'
import { produktbildDatei, produktbildFinden, type Bildformat } from '../../../../../../lib/produktbilder'

export const dynamic = 'force-dynamic'

/**
 * Ein einzelnes Produktbild als PNG oder JPEG, für den Downloadbereich.
 *
 * NUR FÜR FREIGEGEBENE HÄNDLER und für das Backend. Die Bilder stehen zwar als
 * WebP ohnehin öffentlich auf der Website — der Downloadbereich ist trotzdem
 * ein geschützter Bereich, und was dort liegt, soll sich nicht über eine
 * weitergereichte Adresse abgreifen lassen.
 *
 * `Content-Disposition: attachment` sorgt dafür, dass der Browser die Datei
 * speichert statt sie anzuzeigen — mit dem sprechenden Namen aus dem Medium
 * und nicht mit dem der Route.
 */
export async function GET(request: Request) {
  const payload = await getPayloadClient()
  const { user } = await payload.auth({ headers: await headers() })

  const erlaubt =
    user?.collection === 'users' ||
    (user?.collection === 'dealer-accounts' && (user as Record<string, any>).approval === 'freigegeben')
  if (!erlaubt) return NextResponse.json({ error: 'Nicht angemeldet.' }, { status: 403 })

  const adresse = new URL(request.url)
  const id = adresse.searchParams.get('id')
  const roh = adresse.searchParams.get('format')
  const format: Bildformat = roh === 'jpg' ? 'jpg' : 'png'
  if (!id) return NextResponse.json({ error: 'Kein Bild angegeben.' }, { status: 400 })

  const bild = await produktbildFinden(payload, id)
  if (!bild) return NextResponse.json({ error: 'Dieses Bild gehört zu keinem Produkt.' }, { status: 404 })

  const datei = await produktbildDatei(bild, format)
  if (!datei) {
    payload.logger.error(`Produktbild ${bild.name} liegt nicht im Medienverzeichnis.`)
    return NextResponse.json({ error: 'Die Datei wurde nicht gefunden.' }, { status: 404 })
  }

  return new Response(new Uint8Array(datei.inhalt), {
    headers: {
      'Content-Type': format === 'png' ? 'image/png' : 'image/jpeg',
      'Content-Length': String(datei.inhalt.length),
      'Content-Disposition': `attachment; filename="${datei.dateiname}"`,
      'Cache-Control': 'private, max-age=3600',
    },
  })
}
