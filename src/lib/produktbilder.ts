import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import sharp from 'sharp'
import type { Payload } from 'payload'

/**
 * Die Produktbilder für den Downloadbereich der Händler.
 *
 * WARUM NICHT ALS DATEIEN ABGELEGT. Die Bilder liegen bereits als Medien im
 * System. Sie ein zweites Mal als Händlerdateien zu speichern hiesse: doppelter
 * Platz, und nach jedem neuen Produkt müsste jemand daran denken, ein Skript
 * laufen zu lassen. Diese Liste entsteht stattdessen bei jedem Aufruf aus dem
 * Sortiment — ein neues Produkt mit Bild steht sofort darin.
 *
 * WARUM UMGEWANDELT WIRD. Im Shop liegen alle Bilder als WebP, weil das die
 * Seite schnell macht. Ein Händler kann damit wenig anfangen: Word,
 * PowerPoint, viele Shopsysteme und die meisten Druckereien nehmen kein WebP.
 * Deshalb gibt es jedes Bild als PNG und als JPEG.
 *
 *   PNG  — behält den freigestellten Hintergrund. Für eigene Hintergründe,
 *          Flyer, Messewände.
 *   JPEG — auf weissem Grund, Qualität 92. Für alles, was kein PNG mag.
 *
 * EHRLICH DAZU: Die Medien werden beim Hochladen nach WebP gewandelt
 * (`formatOptions` in `collections/Media.ts`), ein verlustfreies Original liegt
 * im System nicht mehr. Das PNG ist deshalb nicht besser als das WebP, nur
 * breiter lesbar — und deutlich grösser, weil es die Kompressionsspuren des
 * WebP verlustfrei mitspeichert.
 *
 * ZWISCHENSPEICHER. Eine Umwandlung von 2000 × 2000 dauert spürbar lange. Jede
 * fertige Datei wird deshalb auf die Platte gelegt, unter einem Namen, der das
 * Änderungsdatum des Mediums enthält. Wird ein Produktbild ausgetauscht,
 * ändert sich der Name und die alte Fassung wird nicht mehr gefunden.
 */

export type Bildformat = 'png' | 'jpg'

export type Produktbild = {
  /** Die Kennung des Mediums — damit wird die Datei abgerufen. */
  id: number | string
  /** Dateiname ohne Endung, aus dem Medium übernommen. */
  name: string
  breite: number | null
  hoehe: number | null
  /** Produkte, die dieses Bild verwenden. Ein Bild kann zu mehreren gehören. */
  produkte: string[]
  /** Für den Zwischenspeicher. */
  stand: string
}

const verzeichnis = (): string => {
  const medien = process.env.MEDIA_DIR
  if (medien) {
    const teile = path.normalize(medien).split(path.sep)
    if (!teile.includes('public')) return path.join(medien, 'haendler-bilder')
  }
  return path.join(process.cwd(), '.haendler-bilder')
}

const medienVerzeichnis = (): string => process.env.MEDIA_DIR || path.join(process.cwd(), 'public', 'media')

/** Endung weg, damit `bild.webp` als `bild.png` herauskommt. */
const ohneEndung = (dateiname: string): string => dateiname.replace(/\.[^.]+$/, '')

/**
 * Alle Produktbilder, jedes genau einmal.
 *
 * Mehrere Produkte teilen sich Bilder — die Varianten einer Baugrösse zeigen
 * dasselbe Gehäuse. Die Liste fasst sie zusammen und nennt bei jedem Bild, zu
 * welchen Produkten es gehört. Sonst stünde dieselbe Datei viermal da.
 */
export const produktbilderSammeln = async (payload: Payload): Promise<Produktbild[]> => {
  const produkte = await payload.find({
    collection: 'products',
    limit: 500,
    depth: 1,
    sort: 'sortOrder',
    overrideAccess: true,
  })

  const gefunden = new Map<string, Produktbild>()

  const aufnehmen = (medium: unknown, produkt: string): void => {
    const m = medium as Record<string, any> | null
    if (!m || typeof m !== 'object' || !m.filename || !m.id) return

    const schluessel = String(m.id)
    const vorhanden = gefunden.get(schluessel)
    if (vorhanden) {
      if (!vorhanden.produkte.includes(produkt)) vorhanden.produkte.push(produkt)
      return
    }

    gefunden.set(schluessel, {
      id: m.id,
      name: ohneEndung(String(m.filename)),
      breite: typeof m.width === 'number' ? m.width : null,
      hoehe: typeof m.height === 'number' ? m.height : null,
      produkte: [produkt],
      stand: String(m.updatedAt ?? ''),
    })
  }

  for (const p of produkte.docs as Record<string, any>[]) {
    const titel = String(p.title ?? `Produkt ${p.id}`)
    aufnehmen(p.mainImage, titel)
    for (const eintrag of (p.gallery ?? []) as Record<string, any>[]) aufnehmen(eintrag?.image, titel)
  }

  for (const bild of gefunden.values()) bild.produkte.sort((a, b) => a.localeCompare(b, 'de'))
  return [...gefunden.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'))
}

/** Ein Bild aus der Liste holen — oder nichts, wenn es die Kennung nicht gibt. */
export const produktbildFinden = async (
  payload: Payload,
  id: string | number,
): Promise<Produktbild | null> => {
  const alle = await produktbilderSammeln(payload)
  return alle.find((b) => String(b.id) === String(id)) ?? null
}

const cacheName = (bild: Produktbild, format: Bildformat): string => {
  const kennung = crypto.createHash('sha1').update(`${bild.id}|${bild.stand}`).digest('hex').slice(0, 12)
  return `${bild.name}-${kennung}.${format}`
}

const wandeln = async (quelle: Buffer, format: Bildformat): Promise<Buffer> =>
  format === 'png'
    ? /* Freistellung bleibt erhalten — kein flatten. */
      await sharp(quelle).png({ compressionLevel: 9 }).toBuffer()
    : /* JPEG kennt keine Transparenz; ohne weissen Grund würde sie schwarz. */
      await sharp(quelle).flatten({ background: '#ffffff' }).jpeg({ quality: 92, progressive: true }).toBuffer()

/**
 * Die fertige Datei in einem Format, aus dem Zwischenspeicher oder frisch
 * gewandelt. Gibt `null` zurück, wenn die Quelldatei fehlt.
 */
export const produktbildDatei = async (
  bild: Produktbild,
  format: Bildformat,
): Promise<{ inhalt: Buffer; dateiname: string } | null> => {
  const dateiname = `${bild.name}.${format}`
  const ablage = verzeichnis()
  const ziel = path.join(ablage, cacheName(bild, format))

  try {
    return { inhalt: await fs.readFile(ziel), dateiname }
  } catch {
    /* Noch nicht gewandelt. */
  }

  let quelle: Buffer
  try {
    quelle = await fs.readFile(path.join(medienVerzeichnis(), `${bild.name}.webp`))
  } catch {
    /* Der Dateiname im Medium trägt seine eigene Endung — probiere ihn direkt. */
    try {
      const verzeichnisInhalt = await fs.readdir(medienVerzeichnis())
      const treffer = verzeichnisInhalt.find((d) => ohneEndung(d) === bild.name)
      if (!treffer) return null
      quelle = await fs.readFile(path.join(medienVerzeichnis(), treffer))
    } catch {
      return null
    }
  }

  const inhalt = await wandeln(quelle, format)

  try {
    await fs.mkdir(ablage, { recursive: true })
    await fs.writeFile(ziel, inhalt)
  } catch {
    /* Ohne Zwischenspeicher dauert der nächste Aufruf wieder — mehr nicht. */
  }

  return { inhalt, dateiname }
}
