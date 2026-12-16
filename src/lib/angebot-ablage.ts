import fs from 'node:fs/promises'
import path from 'node:path'

/**
 * Wo die verschickten Angebots-PDFs liegen.
 *
 * WARUM ÜBERHAUPT ABGELEGT. Die Erinnerung nach drei und sieben Tagen hängt
 * das Angebot an. Würde es dafür neu gerechnet, bekäme Roberto womöglich eine
 * andere Fassung als der Kunde — jemand könnte das Angebot zwischendurch
 * geändert haben. Angehängt wird deshalb genau die Datei, die rausging.
 *
 * Dieselbe Regel wie bei den Rechnungen: ausserhalb von `public/`, im Betrieb
 * auf dem Volume unter MEDIA_DIR und damit in der nächtlichen Sicherung.
 */
export const angebotVerzeichnis = (): string =>
  process.env.QUOTE_DIR ||
  (process.env.MEDIA_DIR ? path.join(process.env.MEDIA_DIR, 'angebote') : 'private/angebote')

export const angebotAblegen = async (dateiname: string, pdf: Buffer): Promise<void> => {
  const ordner = angebotVerzeichnis()
  await fs.mkdir(ordner, { recursive: true })
  await fs.writeFile(path.join(ordner, dateiname), pdf)
}

export const angebotLesen = async (dateiname: string): Promise<Buffer | null> => {
  try {
    return await fs.readFile(path.join(angebotVerzeichnis(), dateiname))
  } catch {
    return null
  }
}
