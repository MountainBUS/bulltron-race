import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import JSZip from 'jszip'
import { getPayloadClient } from '../../../../../../lib/payload'
import { produktbildDatei, produktbilderSammeln } from '../../../../../../lib/produktbilder'

export const dynamic = 'force-dynamic'

/**
 * Alle Produktbilder in einem Paket — PNG und JPEG, in getrennten Ordnern.
 *
 * Für Händler, die ihren eigenen Shop neu bestücken und nicht jede Datei
 * einzeln holen wollen. Gerechnet wird aus dem Zwischenspeicher der
 * Einzeldateien; der erste Aufruf nach einem Bildwechsel dauert deshalb
 * länger als die folgenden.
 *
 * Eine Liste der Zuordnung liegt dem Paket bei: Welche Datei zu welchen
 * Produkten gehört, sieht man den Dateinamen sonst nicht an — mehrere
 * Varianten teilen sich dasselbe Gehäusefoto.
 */
export async function GET() {
  const payload = await getPayloadClient()
  const { user } = await payload.auth({ headers: await headers() })

  const erlaubt =
    user?.collection === 'users' ||
    (user?.collection === 'dealer-accounts' && (user as Record<string, any>).approval === 'freigegeben')
  if (!erlaubt) return NextResponse.json({ error: 'Nicht angemeldet.' }, { status: 403 })

  const bilder = await produktbilderSammeln(payload)
  if (bilder.length === 0) {
    return NextResponse.json({ error: 'Es sind keine Produktbilder hinterlegt.' }, { status: 404 })
  }

  const zip = new JSZip()
  const liste: string[] = ['Produktbilder BULLTRON RACE', '']
  let aufgenommen = 0

  for (const bild of bilder) {
    const zeilen: string[] = []
    for (const format of ['png', 'jpg'] as const) {
      const datei = await produktbildDatei(bild, format)
      if (!datei) continue
      zip.file(`${format}/${datei.dateiname}`, datei.inhalt)
      zeilen.push(`${format}/${datei.dateiname}`)
    }
    if (zeilen.length === 0) {
      payload.logger.warn(`Produktbild ${bild.name} fehlt im Medienverzeichnis und bleibt aus dem Paket.`)
      continue
    }
    aufgenommen += 1
    liste.push(`${bild.name}`)
    liste.push(`  Produkte: ${bild.produkte.join(', ')}`)
    if (bild.breite && bild.hoehe) liste.push(`  Masse: ${bild.breite} x ${bild.hoehe} Punkt`)
    liste.push(`  Dateien: ${zeilen.join(', ')}`)
    liste.push('')
  }

  if (aufgenommen === 0) {
    return NextResponse.json({ error: 'Keine der Bilddateien war lesbar.' }, { status: 404 })
  }

  liste.push('PNG behält den freigestellten Hintergrund, JPEG steht auf Weiss.')
  zip.file('bilder.txt', liste.join('\n'))

  const inhalt = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })

  return new Response(new Uint8Array(inhalt), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Length': String(inhalt.length),
      'Content-Disposition': 'attachment; filename="bulltron-race-produktbilder.zip"',
      'Cache-Control': 'private, max-age=600',
    },
  })
}
