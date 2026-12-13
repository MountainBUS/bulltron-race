import { getPayload } from 'payload'
import config from '../payload.config'
import { kurzfassung } from '../lib/kurzfassung'

/**
 * Repariert abgeschnittene Meta-Beschreibungen.
 *
 * DER BEFUND. Die Saat hat die Meta-Beschreibungen mit `text.slice(0, 175)`
 * erzeugt — ein harter Schnitt nach Zeichen, mitten im Wort. Im Livebestand
 * endet die Beschreibung der Motorsportbatterien dadurch auf „zwischen
 * Boxenstopp und Startaufstellung ke". Das steht so in der Trefferliste bei
 * Google, also genau an der Stelle, an der jemand entscheidet, ob er klickt.
 * Nachgemessen am 13.12.2026 im Livebestand: betroffen sind alle Kategorien
 * und Produkte, deren Quelltext länger als 175 Zeichen ist.
 *
 * WAS DAS SKRIPT ÄNDERT. Nur Einträge, deren gespeicherte Beschreibung genau
 * der harte Schnitt der Quelle ist. Eine von Hand geschriebene Beschreibung
 * sieht anders aus und bleibt unangetastet — auch dann, wenn sie kürzer oder
 * länger ist als das, was der Helfer errechnen würde.
 *
 * Mehrfach ausführbar: Beim zweiten Lauf stimmt der gespeicherte Wert nicht
 * mehr mit dem harten Schnitt überein, also wird nichts mehr angefasst.
 */

const payload = await getPayload({ config })

/** Der alte, fehlerhafte Schnitt — daran wird ein betroffener Eintrag erkannt. */
const harterSchnitt = (text: string) => text.slice(0, 175)

let geaendert = 0
let unberuehrt = 0
let ohneQuelle = 0

const pruefen = async (
  collection: 'categories' | 'products',
  quelleVon: (doc: any) => string | null | undefined,
) => {
  const res = await payload.find({ collection, limit: 500, depth: 0, overrideAccess: true })

  for (const doc of res.docs as any[]) {
    const quelle = (quelleVon(doc) ?? '').trim()
    const gespeichert = (doc.seo?.description ?? '').trim()

    if (!quelle) {
      ohneQuelle += 1
      continue
    }
    if (!gespeichert) {
      unberuehrt += 1
      continue
    }
    if (gespeichert !== harterSchnitt(quelle)) {
      unberuehrt += 1
      continue
    }
    /* Quelle kürzer als die Grenze: Dann ist der harte Schnitt die Quelle
       selbst, da war nie etwas abgeschnitten. */
    if (quelle.length <= 175) {
      unberuehrt += 1
      continue
    }

    const neu = kurzfassung(quelle)
    await payload.update({
      collection,
      id: doc.id,
      data: { seo: { ...(doc.seo ?? {}), description: neu } },
      overrideAccess: true,
    })
    geaendert += 1
    payload.logger.info(`${collection}/${doc.slug}`)
    payload.logger.info(`  vorher (${gespeichert.length}): …${gespeichert.slice(-48)}`)
    payload.logger.info(`  jetzt  (${neu.length}): …${neu.slice(-48)}`)
  }
}

await pruefen('categories', (doc) => doc.subline)
await pruefen('products', (doc) => doc.shortDescription)

payload.logger.info('')
payload.logger.info(`Geändert: ${geaendert} · unberührt: ${unberuehrt} · ohne Quelltext: ${ohneQuelle}`)
if (geaendert === 0) {
  payload.logger.info('Nichts zu tun — entweder schon repariert oder die Beschreibungen sind von Hand gesetzt.')
}

process.exit(0)
